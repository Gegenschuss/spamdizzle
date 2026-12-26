#!/usr/bin/env python3
"""Stellt Dosenrausch als Seite zusammen, die ohne Server auskommt, etwa für GitHub Pages.

    demo/build.py ZIEL [--base https://...] [--imprint https://...]
    python3 -m http.server -d ZIEL        # zum Ansehen, dann http://localhost:8000

Das Spiel kommt aus spamdizzle/static, kopiert wird nur, was es braucht. Anders sind allein die Sätze, die vom echten Filter
handeln: Sie stehen unter "instead" in texts.json. --base ist die Adresse, unter der die
Seite stehen wird: Damit gibt es ein Bild, wenn jemand den Link teilt. --imprint verlinkt ein Impressum."""

import argparse
import html
import json
import os
import re
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(os.path.dirname(HERE), "spamdizzle", "static")
OWN = ("index.html", "start.js", "page.js", "saves.js", "demo.css")
NEEDS = {".js": r'(?:\bfrom|\bimport|\bimport\()\s*"\./([\w-]+\.js)"', ".css": r"url\(([\w-]+\.\w+)\)", ".html": r'(?:href|src)="([\w-]+\.(?:js|css|svg|png))"'}
LICENSES = "barlow-OFL.txt", "shrikhand-OFL.txt"


def read(folder, name):
    with open(os.path.join(folder, name), encoding="utf-8") as f:
        return f.read()


def needed():
    """Alles, worauf die eigenen Dateien verweisen, und worauf das wieder verweist"""
    seen, waiting = [], list(OWN)
    while waiting:
        name = waiting.pop()
        if name in seen:
            continue
        seen.append(name)
        pattern = NEEDS.get(os.path.splitext(name)[1])
        if pattern:
            waiting += re.findall(pattern, read(HERE if name in OWN else STATIC, name))
    return sorted(set(seen) - set(OWN)) + list(LICENSES)


def words(code, scripts, own):
    """Von den Texten des Programms nur, was hier vorkommt, dazu die der Seite selbst"""
    page = json.loads(read(STATIC, code + ".json"))["page"]
    return dict({text: new for text, new in page.items() if json.dumps(text, ensure_ascii=False)[1:-1] in scripts}, **own)


def build(target, base="", imprint=""):
    os.makedirs(target, exist_ok=True)
    parts = needed()
    for name in parts:
        shutil.copyfile(os.path.join(STATIC, name), os.path.join(target, name))
    texts = json.loads(read(HERE, "texts.json"))
    files = {name: read(STATIC, name) for name in parts if name.endswith(".js")}
    for old, new in texts.pop("instead").items():
        if not any(old in text for text in files.values()):
            raise SystemExit("Das Spiel sagt nicht mehr: " + old)
        files = {name: text.replace(old, new) for name, text in files.items()}
    for name, text in files.items():
        with open(os.path.join(target, name), "w", encoding="utf-8") as f:
            f.write(text)
    page = read(HERE, "index.html").replace("<!--dieter-->", read(STATIC, "dieter.html"))
    if base:
        picture = html.escape(base.rstrip("/") + "/preview.png")
        page = page.replace("<!--vorschau-->", '<meta property="og:title" content="Dosenrausch / Tin Frenzy">\n<meta property="og:image" content="%s">\n<meta name="twitter:card" content="summary_large_image">' % picture)
        shutil.copyfile(os.path.join(os.path.dirname(HERE), "docs", "tin-frenzy.png"), os.path.join(target, "preview.png"))
    if imprint:
        page = page.replace("<!--impressum-->", '\n  <a href="%s" data-t>Impressum</a>' % html.escape(imprint))
    page = re.sub(r"\n?<!--[a-z]+-->", "", page)
    for name in OWN:
        with open(os.path.join(target, name), "w", encoding="utf-8") as f:
            f.write(page if name == "index.html" else read(HERE, name))
    scripts = page + "".join(read(target, name) for name in list(OWN) + parts if name.endswith(".js"))
    for code, own in texts.items():
        with open(os.path.join(target, code + ".json"), "w", encoding="utf-8") as f:
            json.dump({"page": words(code, scripts, own)}, f, ensure_ascii=False, separators=(",", ":"))
    shutil.copyfile(os.path.join(os.path.dirname(HERE), "LICENSE"), os.path.join(target, "LICENSE.txt"))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument("target", metavar="ZIEL")
    cli.add_argument("--base", default="")
    cli.add_argument("--imprint", default="")
    options = cli.parse_args()
    build(options.target, options.base, options.imprint)
    size = sum(os.path.getsize(os.path.join(options.target, name)) for name in os.listdir(options.target))
    print("%s: %d Dateien, %d KB" % (options.target, len(os.listdir(options.target)), size // 1024))
