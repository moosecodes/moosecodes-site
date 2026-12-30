"""The contact form's backend: takes a message from the site and emails it, via Resend.

The site's Caddy forwards POST /api/contact here. Nothing else is exposed: the
container has no published port, and the inbox address is a server setting, never
sent to the page.

Settings (environment; on the droplet, /opt/moosecodes/contact.env):
    RESEND_API_KEY   Resend API key (sending access is enough)
    CONTACT_TO       the admin inbox that receives messages
    CONTACT_FROM     sender, on a domain verified in Resend
                     (default: "Moosecodes contact form <contact@moosecodes.net>")
Without RESEND_API_KEY or CONTACT_TO it answers 503 and sends nothing.

A request is a JSON body {name, email, message, website, elapsed, page} from the
page's script, or a plain form post when JavaScript is off. Spam is kept out by a
honeypot field (`website`), a minimum fill-in time (`elapsed`, set by the script),
and rate limits per visitor and overall. Standard library only.
"""
import collections
import html
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs

MAX_BODY = 16 * 1024
MAX_NAME = 100
MAX_EMAIL = 254
MAX_MESSAGE = 5000
MIN_ELAPSED_MS = 3000
EMAIL = re.compile(r"^[^\s@<>()\[\],;:\"]+@[^\s@<>()\[\],;:\"]+\.[A-Za-z]{2,}$")
CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


class RateLimit:
    """At most `limit` events per `window` seconds, per key."""

    def __init__(self, limit, window, clock=time.monotonic):
        self.limit, self.window, self.clock = limit, window, clock
        self.events = collections.defaultdict(collections.deque)
        self.lock = threading.Lock()

    def allow(self, key):
        now = self.clock()
        with self.lock:
            for k in [k for k, q in self.events.items() if q and q[-1] <= now - self.window]:
                del self.events[k]
            queue = self.events[key]
            while queue and queue[0] <= now - self.window:
                queue.popleft()
            if len(queue) >= self.limit:
                return False
            queue.append(now)
            return True


class Invalid(Exception):
    """A field the visitor can fix; the message says which."""


def clean(form):
    """The message's fields, checked and tidied, or Invalid."""
    name = CONTROL.sub("", " ".join(str(form.get("name", "")).split()))
    email = str(form.get("email", "")).strip()
    message = CONTROL.sub("", str(form.get("message", "")).replace("\r\n", "\n")).strip()
    if not name:
        raise Invalid("Please add your name.")
    if len(name) > MAX_NAME:
        raise Invalid(f"Please keep your name under {MAX_NAME} characters.")
    if len(email) > MAX_EMAIL or not EMAIL.match(email):
        raise Invalid("Please check your email address.")
    if not message:
        raise Invalid("Please write a message.")
    if len(message) > MAX_MESSAGE:
        raise Invalid(f"Please keep your message under {MAX_MESSAGE} characters.")
    page = re.sub(r"[^A-Za-z0-9/_#-]", "", str(form.get("page", "")))[:60]
    return {"name": name, "email": email, "message": message, "page": page}


def looks_automated(form):
    """True for a filled honeypot, or a form sent faster than a person types."""
    if str(form.get("website", "")).strip():
        return True
    elapsed = form.get("elapsed")
    if elapsed in (None, ""):
        return False  # a plain form post (no JavaScript): only the other checks apply
    try:
        return float(elapsed) < MIN_ELAPSED_MS
    except (TypeError, ValueError):
        return True


def resend_sender(api_key, url="https://api.resend.com/emails"):
    def send(email):
        request = urllib.request.Request(
            url,
            data=json.dumps(email).encode(),
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "User-Agent": "moosecodes-contact/1",
            },
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=10) as response:
            if response.status >= 300:
                raise OSError(f"Resend answered {response.status}")

    return send


class Contact:
    """The form's rules, apart from HTTP: easy to test with a fake `send`."""

    def __init__(self, to, sender, send, per_visitor=None, overall=None):
        self.to, self.sender, self.send = to, sender, send
        self.per_visitor = per_visitor or RateLimit(3, 600)
        self.overall = overall or RateLimit(30, 3600)

    def handle(self, form, visitor):
        """(status, code, text) for one submission."""
        if not self.send or not self.to:
            return 503, "unavailable", "The form isn't taking messages right now."
        if looks_automated(form):
            log("dropped", "automated")
            return 200, "sent", "Thanks! Your message is on its way."
        try:
            fields = clean(form)
        except Invalid as e:
            return 400, "invalid", str(e)
        if not self.per_visitor.allow(visitor) or not self.overall.allow("all"):
            log("refused", "rate limit")
            return 429, "busy", "That's a lot of messages. Please try again later."
        body = (
            f"From: {fields['name']} <{fields['email']}>\n"
            f"Page: https://moosecodes.net{fields['page'] or '/'}\n\n"
            f"{fields['message']}\n\n"
            "-- \nSent from the contact form on moosecodes.net. Reply to answer them.\n"
        )
        try:
            self.send({
                "from": self.sender,
                "to": [self.to],
                "reply_to": fields["email"],
                "subject": f"moosecodes.net: message from {fields['name']}",
                "text": body,
            })
        except (OSError, urllib.error.URLError, ValueError) as e:
            log("failed", type(e).__name__, getattr(e, "code", ""))
            return 502, "failed", "The message couldn't be sent. Please try again later."
        log("sent")
        return 200, "sent", "Thanks! Your message is on its way."


def log(*parts):
    print("contact:", *[p for p in parts if p != ""], flush=True)


PAGE = """<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title></head>
<body><main><h1>{title}</h1><p>{text}</p><p><a href="{back}">Back to the site</a></p></main></body>
</html>
"""


def handler_for(contact):
    class Handler(BaseHTTPRequestHandler):
        server_version = "contact"
        sys_version = ""

        def log_message(self, *args):
            pass

        def reply(self, status, body, kind):
            data = body.encode()
            self.send_response(status)
            self.send_header("Content-Type", kind)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if self.path == "/health":
                self.reply(200, "ok", "text/plain")
            else:
                self.reply(405, "Use POST.", "text/plain")

        def do_POST(self):
            if self.path.split("?")[0] != "/api/contact":
                return self.reply(404, "Not found.", "text/plain")
            try:
                length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                length = -1
            if length < 0 or length > MAX_BODY:
                return self.reply(413, '{"error":"too_large"}', "application/json")
            raw = self.rfile.read(length).decode("utf-8", "replace")
            as_json = self.headers.get("Content-Type", "").startswith("application/json")
            try:
                form = json.loads(raw) if as_json else {k: v[0] for k, v in parse_qs(raw).items()}
                if not isinstance(form, dict):
                    raise ValueError
            except ValueError:
                return self.reply(400, '{"error":"bad_request"}', "application/json")
            # The site's Caddy sets X-Real-IP to the visitor's address.
            visitor = self.headers.get("X-Real-IP") or self.client_address[0]
            status, code, text = contact.handle(form, visitor)
            if as_json:
                self.reply(status, json.dumps({"status": code, "message": text}), "application/json")
            else:
                back = "/" + clean_back(form.get("page", "")) + "#contact"
                title = "Message sent" if status == 200 else "Message not sent"
                self.reply(status, PAGE.format(title=title, text=html.escape(text), back=html.escape(back)), "text/html; charset=utf-8")

    return Handler


def clean_back(page):
    path = re.sub(r"[^A-Za-z0-9/_-]", "", str(page)).strip("/")
    return path + "/" if path else ""


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        # A client (or Caddy, refusing an oversized body) hanging up mid-reply is
        # routine: no traceback for that.
        import sys
        if not isinstance(sys.exc_info()[1], (BrokenPipeError, ConnectionResetError)):
            super().handle_error(request, client_address)


def main():
    key = os.environ.get("RESEND_API_KEY", "").strip()
    to = os.environ.get("CONTACT_TO", "").strip()
    sender = os.environ.get("CONTACT_FROM", "").strip() or "Moosecodes contact form <contact@moosecodes.net>"
    contact = Contact(to, sender, resend_sender(key) if key else None)
    port = int(os.environ.get("PORT", "8090"))
    log("listening on", port, "(ready)" if key and to else "(not configured: answering 503)")
    Server(("0.0.0.0", port), handler_for(contact)).serve_forever()


if __name__ == "__main__":
    main()
