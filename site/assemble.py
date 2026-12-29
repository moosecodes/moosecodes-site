"""Builds every design and assembles one site in dist/.

Each design in site/designs.json is built by its own designs/<slug>/build.sh,
then copied to dist/<path>/ (the home design, with an empty path, to dist/
itself). With "switch": true every page gets the theme switch (site/switch.css).
A page's `<!-- designs -->` marker becomes the list of the other designs.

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
    print(f"Built dist/: {', '.join(url(d) for d in DESIGNS)}, theme switch {'on' if SWITCH else 'off'}")


if __name__ == "__main__":
    main()
