"""Builds the site into dist/: the Organism (designs/organism), plus the contact form.

designs/organism/build.sh builds the design into its own dist/, which is copied to
dist/. Its page's `<!-- contact -->` marker becomes the contact form, served with
site/contact.css and site/contact.js; contact/server.py receives it at /api/contact.

    python3 site/assemble.py
"""
import pathlib
import shutil
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
DESIGN = ROOT / "designs" / "organism"

CONTACT_FORM = (
    '<form class="mc-contact" action="/api/contact" method="post">'
    '<p><label for="mc-name">Name</label>'
    '<input id="mc-name" name="name" autocomplete="name" maxlength="100" required></p>'
    '<p><label for="mc-email">Email</label>'
    '<input id="mc-email" name="email" type="email" autocomplete="email" maxlength="254" required></p>'
    '<p><label for="mc-message">Message</label>'
    '<textarea id="mc-message" name="message" rows="4" maxlength="5000" required></textarea></p>'
    '<p class="mc-contact-trap" aria-hidden="true"><label for="mc-website">Leave this empty</label>'
    '<input id="mc-website" name="website" tabindex="-1" autocomplete="off"></p>'
    '<input type="hidden" name="page" value="/">'
    '<p class="mc-contact-send"><button class="button" type="submit">Send message</button>'
    '<span class="mc-contact-status" role="status"></span></p>'
    "</form>"
)
CONTACT_ASSETS = '<link rel="stylesheet" href="/contact.css">\n<script src="/contact.js" defer></script>\n'


def main():
    print("Building organism", flush=True)
    subprocess.run(["./build.sh"], cwd=DESIGN, check=True, stdout=subprocess.DEVNULL)
    shutil.rmtree(DIST, ignore_errors=True)
    shutil.copytree(DESIGN / "dist", DIST)
    page = DIST / "index.html"
    text = page.read_text()
    if text.count("<!-- contact -->") != 1:
        raise SystemExit("designs/organism/web/index.html needs exactly one <!-- contact --> marker")
    text = text.replace("<!-- contact -->", CONTACT_FORM)
    head = text.lower().index("</head>")
    page.write_text(text[:head] + CONTACT_ASSETS + text[head:])
    for name in ("contact.css", "contact.js"):
        shutil.copy(ROOT / "site" / name, DIST / name)
    print("Built dist/")


if __name__ == "__main__":
    main()
