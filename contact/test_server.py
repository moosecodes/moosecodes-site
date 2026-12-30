"""Tests for the contact service: python3 -m unittest discover contact"""
import json
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import server

GOOD = {"name": "Ada Lovelace", "email": "ada@example.com", "message": "Hello there.", "website": "", "elapsed": 9000, "page": "/city/"}


class Fake:
    def __init__(self, fail=False):
        self.sent, self.fail = [], fail

    def __call__(self, email):
        if self.fail:
            raise OSError("down")
        self.sent.append(email)


def contact(send=None, **kw):
    return server.Contact("admin@example.org", "Form <contact@moosecodes.net>", send if send is not None else Fake(), **kw)


class Rules(unittest.TestCase):
    def test_a_good_message_goes_to_the_admin_inbox(self):
        send = Fake()
        status, code, _ = contact(send).handle(dict(GOOD), "1.2.3.4")
        self.assertEqual((status, code), (200, "sent"))
        (email,) = send.sent
        self.assertEqual(email["to"], ["admin@example.org"])
        self.assertEqual(email["reply_to"], "ada@example.com")
        self.assertEqual(email["from"], "Form <contact@moosecodes.net>")
        self.assertIn("Ada Lovelace", email["subject"])
        self.assertIn("Hello there.", email["text"])
        self.assertIn("https://moosecodes.net/city/", email["text"])

    def test_not_configured_sends_nothing(self):
        self.assertEqual(server.Contact("", "x", Fake()).handle(dict(GOOD), "ip")[0], 503)
        self.assertEqual(server.Contact("a@b.co", "x", None).handle(dict(GOOD), "ip")[0], 503)

    def test_a_filled_honeypot_or_a_too_quick_form_looks_sent_but_is_dropped(self):
        for extra in ({"website": "https://spam.example"}, {"elapsed": 400}, {"elapsed": "soon"}):
            send = Fake()
            self.assertEqual(contact(send).handle({**GOOD, **extra}, "ip")[:2], (200, "sent"), extra)
            self.assertEqual(send.sent, [], extra)

    def test_a_plain_form_post_has_no_timing(self):
        send = Fake()
        form = {k: v for k, v in GOOD.items() if k != "elapsed"}
        self.assertEqual(contact(send).handle(form, "ip")[0], 200)
        self.assertEqual(len(send.sent), 1)

    def test_bad_fields_are_explained(self):
        cases = [
            ({"name": "  "}, "name"),
            ({"name": "x" * 101}, "name"),
            ({"email": "not-an-email"}, "email"),
            ({"email": "a@b"}, "email"),
            ({"email": "a@b.co\nBcc: x@y.z"}, "email"),
            ({"message": ""}, "message"),
            ({"message": "x" * 5001}, "message"),
        ]
        for extra, word in cases:
            send = Fake()
            status, code, text = contact(send).handle({**GOOD, **extra}, "ip")
            self.assertEqual((status, code), (400, "invalid"), extra)
            self.assertIn(word, text, extra)
            self.assertEqual(send.sent, [])

    def test_newlines_in_the_name_cannot_reach_the_subject(self):
        send = Fake()
        contact(send).handle({**GOOD, "name": "Eve\r\nBcc: x@y.z"}, "ip")
        self.assertNotIn("\n", send.sent[0]["subject"])
        self.assertNotIn("\r", send.sent[0]["subject"])

    def test_each_visitor_and_the_whole_form_are_rate_limited(self):
        now = [0.0]
        clock = lambda: now[0]
        c = contact(per_visitor=server.RateLimit(3, 600, clock), overall=server.RateLimit(5, 3600, clock))
        self.assertEqual([c.handle(dict(GOOD), "a")[0] for _ in range(4)], [200, 200, 200, 429])
        self.assertEqual([c.handle(dict(GOOD), "b")[0] for _ in range(3)], [200, 200, 429])  # overall: 5
        now[0] = 4000
        self.assertEqual(c.handle(dict(GOOD), "a")[0], 200)

    def test_a_failed_send_is_reported(self):
        self.assertEqual(contact(Fake(fail=True)).handle(dict(GOOD), "ip")[:2], (502, "failed"))


class Http(unittest.TestCase):
    def setUp(self):
        self.send = Fake()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.handler_for(contact(self.send)))
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def post(self, path, body, kind):
        request = urllib.request.Request(self.base + path, data=body, headers={"Content-Type": kind, "X-Real-IP": "9.9.9.9"}, method="POST")
        try:
            with urllib.request.urlopen(request) as r:
                return r.status, r.headers["Content-Type"], r.read().decode()
        except urllib.error.HTTPError as e:
            return e.code, e.headers["Content-Type"], e.read().decode()

    def test_json_in_json_out(self):
        status, kind, body = self.post("/api/contact", json.dumps(GOOD).encode(), "application/json")
        self.assertEqual((status, kind), (200, "application/json"))
        self.assertEqual(json.loads(body)["status"], "sent")
        self.assertEqual(len(self.send.sent), 1)

    def test_a_plain_form_post_gets_a_page_with_a_way_back(self):
        body = "name=Ada&email=ada%40example.com&message=Hi&website=&page=%2Fsoundstage%2F"
        status, kind, page = self.post("/api/contact", body.encode(), "application/x-www-form-urlencoded")
        self.assertEqual(status, 200)
        self.assertTrue(kind.startswith("text/html"))
        self.assertIn("Message sent", page)
        self.assertIn('href="/soundstage/#contact"', page)

    def test_oversized_and_malformed_bodies_are_refused(self):
        self.assertEqual(self.post("/api/contact", b"x" * (server.MAX_BODY + 1), "application/json")[0], 413)
        self.assertEqual(self.post("/api/contact", b"[1, 2]", "application/json")[0], 400)
        self.assertEqual(self.post("/api/contact", b"{nope", "application/json")[0], 400)
        self.assertEqual(self.post("/elsewhere", b"{}", "application/json")[0], 404)
        self.assertEqual(self.send.sent, [])

    def test_health(self):
        with urllib.request.urlopen(self.base + "/health") as r:
            self.assertEqual(r.read(), b"ok")


if __name__ == "__main__":
    unittest.main()
