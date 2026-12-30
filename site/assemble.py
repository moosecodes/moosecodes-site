"""Builds every design and assembles one site in dist/.

Each design in site/designs.json is built by its own designs/<slug>/build.sh,
then copied to dist/<path>/ (the home design, with an empty path, to dist/
itself). With "switch": true every page gets the theme switch (site/switch.css).
A page's `<!-- designs -->` marker becomes the list of the other designs, and its
`<!-- contact -->` marker the contact form (`<!-- contact:collapsed -->`: the form
behind a "Send me a message" summary), with site/contact.css and site/contact.js.

    python3 site/assemble.py
"""
import html
import json
import pathlib
import shutil
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SITE = json.loads((ROOT / "site" / "designs.json").read_text())
DESIGNS = SITE["designs"]
SWITCH = SITE["switch"]


def url(design):
    return "/" + (design["path"] + "/" if design["path"] else "")


def switch(current):
    items = "".join(
        f'<li><a href="{url(d)}"{" aria-current=\"page\"" if d is current else ""}>{html.escape(d["name"])}</a></li>'
        for d in DESIGNS
    )
    return (
        f'<nav class="mc-switch" data-design="{current["slug"]}" aria-label="Themes">'
        f'<details><summary>Theme: {html.escape(current["name"])}</summary><ul>{items}</ul></details></nav>'
    )


def chooser(current):
    items = "".join(
        f'<li><a href="{url(d)}">{html.escape(d["name"])}</a><p>{html.escape(d["summary"])}</p></li>'
        for d in DESIGNS
        if d is not current
    )
    return f'<ul class="designs">{items}</ul>'


def contact_form(design, close=False):
    """The contact form; contact/server.py receives it at /api/contact."""
    return (
        '<form class="mc-contact" action="/api/contact" method="post">'
        '<p><label for="mc-name">Name</label>'
        '<input id="mc-name" name="name" autocomplete="name" maxlength="100" required></p>'
        '<p><label for="mc-email">Email</label>'
        '<input id="mc-email" name="email" type="email" autocomplete="email" maxlength="254" required></p>'
        '<p><label for="mc-message">Message</label>'
        '<textarea id="mc-message" name="message" rows="4" maxlength="5000" required></textarea></p>'
        '<p class="mc-contact-trap" aria-hidden="true"><label for="mc-website">Leave this empty</label>'
        '<input id="mc-website" name="website" tabindex="-1" autocomplete="off"></p>'
        f'<input type="hidden" name="page" value="{url(design)}">'
        '<p class="mc-contact-send"><button class="button" type="submit">Send message</button>'
        + ('<button class="mc-contact-close" type="button">Close</button>' if close else "")
        + '<span class="mc-contact-status" role="status"></span></p>'
        "</form>"
    )


CONTACT_ASSETS = '<link rel="stylesheet" href="/contact.css">\n<script src="/contact.js" defer></script>\n'


def finish(page, design):
    text = page.read_text()
    if SWITCH:
        head = text.lower().index("</head>")
        text = text[:head] + '<link rel="stylesheet" href="/switch.css">\n' + text[head:]
        body = text.lower().index("<body")
        open_end = text.index(">", body) + 1
        text = text[:open_end] + "\n" + switch(design) + text[open_end:]
    if "<!-- designs -->" in text:
        text = text.replace("<!-- designs -->", chooser(design))
    if "<!-- contact" in text:
        text = text.replace(
            "<!-- contact:collapsed -->",
            f'<details class="mc-contact-box"><summary>Send me a message</summary>{contact_form(design, close=True)}</details>',
        ).replace("<!-- contact -->", contact_form(design))
        head = text.lower().index("</head>")
        text = text[:head] + CONTACT_ASSETS + text[head:]
    page.write_text(text)


def main():
    shutil.rmtree(DIST, ignore_errors=True)
    DIST.mkdir()
    # The home design goes last: it is copied to the top of dist/, beside the others.
    for design in sorted(DESIGNS, key=lambda d: d["path"] == ""):
        folder = ROOT / "designs" / design["slug"]
        print(f"Building {design['slug']}", flush=True)
        subprocess.run(["./build.sh"], cwd=folder, check=True, stdout=subprocess.DEVNULL)
        target = DIST / design["path"] if design["path"] else DIST
        shutil.copytree(folder / "dist", target, dirs_exist_ok=True)
        finish(target / "index.html", design)
    if SWITCH:
        shutil.copy(ROOT / "site" / "switch.css", DIST / "switch.css")
    for name in ("contact.css", "contact.js"):
        shutil.copy(ROOT / "site" / name, DIST / name)
    print(f"Built dist/: {', '.join(url(d) for d in DESIGNS)}, theme switch {'on' if SWITCH else 'off'}")


if __name__ == "__main__":
    main()
