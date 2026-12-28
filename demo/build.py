#!/usr/bin/env python3
"""Stellt die Demoseiten zusammen, die ohne Server auskommen, etwa für GitHub Pages.

    demo/build.py ZIEL [--base https://...] [--imprint "Name|Anschrift|Mailadresse"]
    python3 -m http.server -d ZIEL        # zum Ansehen, dann http://localhost:8000

In ZIEL liegt danach die Oberfläche mit erfundenen Mails (Ordner app), in ZIEL/game das Spiel Dosenrausch. Beide kommen aus
spamdizzle/static, kopiert wird nur, was sie brauchen. --base ist die Adresse, unter der alles stehen wird: Damit gibt es ein Bild,
wenn jemand den Link teilt. --imprint sind die Zeilen des Impressums, ohne sie gibt es keines."""

import argparse
import html
import json
import os
import re
import shutil
import sys
import tempfile
from urllib.parse import urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STATIC = os.path.join(ROOT, "spamdizzle", "static")
APP = os.path.join(HERE, "app")
sys.path[:0] = [ROOT, APP]

import stand

OWN = dict.fromkeys(("index.html", "start.js", "page.js", "saves.js", "install.js", "demo.css", "symbol.png"), HERE)
OWN_APP = dict({"saves.js": HERE, "install.js": HERE}, **dict.fromkeys(("start.js", "answers.js", "palette.js", "game.js", "demo.css"), APP))
NEEDS = {".js": r'(?:\bfrom|\bimport|\bimport\()\s*"\./([\w-]+\.js)"', ".css": r"url\(([\w-]+\.\w+)\)", ".html": r'(?:href|src)="([\w-]+\.(?:js|css|svg|png))"'}
LICENSES = "barlow-OFL.txt", "shrikhand-OFL.txt"
LANGUAGES = {"de": "Deutsch", "en": "English", "es": "Español", "fr": "Français", "pt": "Português"}
CARD = '<meta property="og:title" content="%s">\n<meta property="og:image" content="%s">\n<meta name="twitter:card" content="summary_large_image">'
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'")
FOOT = ("Keine Cookies, keine Zählung, kein Konto. Ausgeliefert wird die Seite von GitHub.", "Datenschutz bei GitHub")   # übersetzt in texts.json des Spiels
PRIVACY = "https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement"
# Was in den Skripten des Programms auf den Server zeigt. Mit einem eigenen Zugang meldet sich hier niemand an, und das Impressum aus den Einstellungen bekäme niemand zu sehen.
MOVED = {'"/farbe.css': '"farbe.css', '"/hilfe#gast"': '"#uebersicht"', '"/impressum"': '"#einstellungen"'}

# Was oben steht, wo „Erfundene Mails“ nicht passt
NOTES = {"datenschutz": "Diese Seite gehört zum Programm und beschreibt den Filter, nicht die Demo.", "impressum": "Dieses Impressum ist echt und gilt für die Demo und das Spiel."}


def read(folder, name):
    with open(os.path.join(folder, name), encoding="utf-8") as f:
        return f.read()


def write(folder, name, text):
    with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
        f.write(text)


def needed(own, waiting):
    """Alles, worauf waiting verweist, und worauf das wieder verweist. own: {Datei der Demo: Ordner}, sie gehen vor"""
    seen, waiting = set(), list(waiting)
    while waiting:
        name = waiting.pop()
        if name in seen:
            continue
        seen.add(name)
        pattern = NEEDS.get(os.path.splitext(name)[1])
        if pattern:
            waiting += re.findall(pattern, read(own.get(name, STATIC), name))
    return sorted(seen - set(own)) + list(LICENSES)


def words(code, scripts, own):
    """Von den Texten des Programms nur, was hier vorkommt, dazu die der Seite selbst"""
    page = json.loads(read(STATIC, code + ".json"))["page"]
    return dict({text: new for text, new in page.items() if json.dumps(text, ensure_ascii=False)[1:-1] in scripts}, **own)


def replaced(files, changes):
    """Die Skripte des Programms mit anderen Stellen darin. Gibt es eine davon nicht mehr, soll das auffallen."""
    for old, new in changes.items():
        if not any(old in text for text in files.values()):
            raise SystemExit("Im Programm steht nicht mehr: " + old)
        files = {name: text.replace(old, new) for name, text in files.items()}
    return files


def copy(target, parts, changes):
    os.makedirs(target, exist_ok=True)
    for name in parts:
        shutil.copyfile(os.path.join(STATIC, name), os.path.join(target, name))
    for name, text in replaced({name: read(STATIC, name) for name in parts if name.endswith(".js")}, changes).items():
        write(target, name, text)
    shutil.copyfile(os.path.join(ROOT, "LICENSE"), os.path.join(target, "LICENSE.txt"))


def card(target, base, title, picture):
    """Was zu sehen ist, wenn jemand den Link teilt"""
    if not base:
        return ""
    shutil.copyfile(os.path.join(ROOT, "docs", picture), os.path.join(target, "preview.png"))
    return CARD % (html.escape(title), html.escape(base.rstrip("/") + "/preview.png"))



def manifest(target, name, like, base, start, code, title, short):
    """Damit lässt sich die Seite installieren. like: das Manifest des Programms, von dem Farben und Symbole kommen"""
    one = json.loads(read(STATIC, like))
    one.update(name=title, short_name=short, start_url=start, scope="./", lang=code)
    for icon in one["icons"]:
        icon["src"] = icon["src"].lstrip("/")
    del one["id"]
    if base:   # in jeder Sprache dieselbe App
        one["id"] = urlsplit(base).path.rstrip("/") + "/"
    write(target, name, json.dumps(one, ensure_ascii=False, indent=1))


def game(target, base="", imprint=""):
    """Das Spiel. Anders als im Programm sind allein die Sätze, die vom echten Filter handeln: Sie stehen unter "instead" in texts.json."""
    parts, texts = needed(OWN, OWN), json.loads(read(HERE, "texts.json"))
    copy(target, parts, texts.pop("instead"))
    page = read(HERE, "index.html").replace("<!--dieter-->", read(STATIC, "dieter.html"))
    page = page.replace("<!--vorschau-->", card(target, base, "Dosenrausch / Tin Frenzy", "tin-frenzy.png"))
    if imprint:
        page = page.replace("<!--impressum-->", '\n  <a id="imprint" href="../%s" data-t>Impressum</a>' % page_name("impressum", "en", True))
    page = re.sub(r"\n?<!--[a-z]+-->", "", page)
    for name in OWN:
        shutil.copyfile(os.path.join(HERE, name), os.path.join(target, name))
    write(target, "index.html", page)
    scripts = page + "".join(read(target, name) for name in list(OWN) + parts if name.endswith(".js"))
    for code, own in texts.items():
        write(target, code + ".json", json.dumps({"page": words(code, scripts, own)}, ensure_ascii=False, separators=(",", ":")))
    for code in LANGUAGES:
        title = "Dosenrausch" if code == "de" else json.loads(read(target, code + ".json"))["page"]["Dosenrausch"]
        manifest(target, "app-%s.webmanifest" % code, "app.webmanifest", base, "./?lang=" + code, code, title, title)


def page_name(part, code, serious):
    """Je Sprache und Aussehen eine Datei, denn im Programm macht der Server daraus verschiedene Seiten. start.js kennt dieselbe Regel."""
    if (part, code, serious) == ("index", "en", True):
        return "index.html"
    return ("" if part == "index" else part + "-") + code + ("" if serious else "-morespam") + ".html"



def manifest_name(code, serious):
    return "app-" + page_name("", code, serious)[1:].replace(".html", ".webmanifest")


def app(target, base="", imprint=""):
    """Die Oberfläche. Ihre Seiten baut das Programm selbst, den Rest erledigen die Skripte im Ordner app."""
    own, games = json.loads(read(APP, "texts.json")), json.loads(read(HERE, "texts.json"))
    pages = {}
    for code in LANGUAGES:
        start = stand.stand(code)
        say = lambda text, code=code: own.get(code, {}).get(text) or games.get(code, {}).get(text) or text
        start["says"].update({text: say(text) for text in ("Das geht in der Demo nicht, dahinter steckt hier kein echter Filter.", "„{0}“ ist keine Adresse oder Domain.")})
        with tempfile.TemporaryDirectory() as folder:
            site = stand.opened(code, folder)
            site.cfg.web.imprint = imprint
            legal = site.imprint(site.words[code])
            for part in ("index", "hilfe", "datenschutz", "impressum") if imprint else ("index", "hilfe", "datenschutz"):
                for serious in (True, False):
                    pages[page_name(part, code, serious)] = dressed(site.page(part, code, serious).replace(stand.web.NAME, b"Dieter").replace(b"<!--impressum-->", legal).decode(), part, code, serious, say, site.words[code].page_words, imprint)
            site.store.close()
        os.makedirs(target, exist_ok=True)
        write(target, "stand-%s.json" % code, json.dumps(start, ensure_ascii=False, separators=(",", ":")))
    linked = {name for page in pages.values() for name in re.findall(NEEDS[".html"], page)} - {"farbe.css"}
    copy(target, needed(OWN_APP, linked | set(OWN_APP)), MOVED)
    for name, folder in OWN_APP.items():
        shutil.copyfile(os.path.join(folder, name), os.path.join(target, name))
    write(target, "farbe.css", "/* Die Farben rechnet palette.js aus. */\n")
    for code in LANGUAGES:
        if code != "de":
            shutil.copyfile(os.path.join(STATIC, code + ".json"), os.path.join(target, code + ".json"))
        for serious, like in (True, "app-schlicht.webmanifest"), (False, "app.webmanifest"):
            start = page_name("index", code, serious)
            manifest(target, manifest_name(code, serious), like, base, start + "?lang=en" * (start == "index.html"), code, "spamdizzle Demo", "Spam-Demo")
    for name, page in pages.items():
        write(target, name, page.replace("<!--vorschau-->", card(target, base, "spamdizzle", "overview.png")))


def dressed(page, part, code, serious, say, catalog, imprint):
    """Aus einer Seite des Programms eine, die ohne Server auskommt: Verweise zeigen auf Dateien, oben sagt eine Leiste, dass es eine Demo ist"""
    page = re.sub(r'(<link rel="manifest" href=")[^"]*', r"\1" + manifest_name(code, serious), page)
    if not imprint:
        page = re.sub(r'(?s)<(nav id="nav"|footer).*?</(nav|footer)>', lambda m: re.sub(r'\s*<a href="/impressum">[^<]*</a>', "", m[0]), page)
        page = re.sub(r'<a href="/impressum">([^<]*)</a>', r"\1", page)   # mitten in einem Satz
    page = re.sub(r'href="/(hilfe|datenschutz|impressum)?(#[\w-]+)?"', lambda m: 'href="%s%s"' % (page_name(m[1] or "index", code, serious), m[2] or ""), page)
    page = page.replace('href="/api/export" download', 'href="#einstellungen"').replace('<script type="module" src="/app.js"></script>\n', "")
    page = re.sub(r'\b(href|src)="/([\w-]+\.\w+)"', r'\1="\2"', page)
    head = ('<meta http-equiv="Content-Security-Policy" content="%s">\n<meta name="description" content="%s">\n<!--vorschau-->\n<link rel="stylesheet" href="demo.css">\n'
            '<script type="module" src="start.js"></script>\n</head>') % (CSP, html.escape(say("Ein lernender Spamfilter für IMAP-Postfächer, zum Ausprobieren mit erfundenen Mails.")))
    tongues = "".join('<a href="%s" lang="%s" title="%s"%s>%s</a>' % (page_name(part, one, serious), one, name, ' aria-current="page"' if one == code else "", one.upper()) for one, name in LANGUAGES.items())
    bar = read(APP, "bar.html").replace("<!--sprachen-->", tongues).replace("<!--andere-->", page_name(part, code, not serious)).replace("<!--fassung-->", say("Alberne Fassung" if serious else "Schlichte Fassung"))
    bar = bar.replace('aria-label="Sprache"', 'aria-label="%s"' % catalog.get("Sprache", "Sprache"))
    if part in NOTES:
        bar = re.sub(r"</strong> [^<]*<", "</strong> %s<" % NOTES[part], bar)
    bar = re.sub(r">(\s*)([^<>]*\w[^<>]*)<", lambda m: ">" + m[1] + say(m[2]) + "<", bar)
    foot = '<span>%s</span><a href="%s">%s</a>' % (say(FOOT[0]), PRIVACY, say(FOOT[1]))
    if '<footer class="wrap foot">' in page:
        page = page.replace("</footer>", foot + "</footer>", 1)
    else:
        page = page.replace("</body>", '<footer class="wrap foot">%s</footer>\n</body>' % foot, 1)
    return page.replace("<html ", '<html data-part="%s" ' % part, 1).replace("</head>", head, 1).replace("<body>\n", "<body>\n" + bar, 1)


def build(target, base="", imprint=""):
    app(target, base, imprint)
    game(os.path.join(target, "game"), base and base.rstrip("/") + "/game", imprint)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument("target", metavar="ZIEL")
    cli.add_argument("--base", default="")
    cli.add_argument("--imprint", default="")
    options = cli.parse_args()
    build(options.target, options.base, options.imprint)
    files = [os.path.join(folder, name) for folder, _, names in os.walk(options.target) for name in names]
    print("%s: %d Dateien, %d KB" % (options.target, len(files), sum(map(os.path.getsize, files)) // 1024))
