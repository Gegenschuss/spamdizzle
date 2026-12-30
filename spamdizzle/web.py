"""Weboberfläche: Entscheidungen ansehen, begründen und korrigieren.

Sie läuft im selben Prozess wie die Postfächer (service.py). Korrekturen laufen über das Postfach, genau wie im
Mailprogramm, und werden dort von allen Maschinen gelernt.

Betreffzeilen und Absender stammen von Fremden. Der Server liefert sie nur als JSON, die Skripte setzen sie als
Text ein, und die Content-Security-Policy verbietet dem Browser alles, was nicht aus diesem Programm kommt.
"""

import base64
import contextlib
import dataclasses
import gzip
import hashlib
import hmac
import html
import imaplib
import json
import logging
import os
import re
import secrets
import socket
import shutil
import socketserver
import sqlite3
import struct
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

from . import __version__, addressbook, alarm, config, corpus, engine, flood, language, mascot, palette, tokenizer, transfer
from .imapbox import Mailbox, reach
from .store import CORPUS, DONE, damaged

LOG = logging.getLogger("spamdizzle")
STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
TYPES = {"html": "text/html; charset=utf-8", "css": "text/css; charset=utf-8", "js": "text/javascript; charset=utf-8",
         "woff2": "font/woff2", "svg": "image/svg+xml", "png": "image/png", "webmanifest": "application/manifest+json", "json": "application/json; charset=utf-8"}
HEADERS = {
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; "
                               "connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
}
SESSION_SECONDS = 30 * 86400
MAX_BODY = 10_000
MAX_PHOTO = 90_000
NAME = "\ue000".encode()   # steht in fertigen Seiten, wo der Name des Maskottchens hinkommt
MAX_CLIENTS = 64
MOST_LOOKS = 40
DAYS = 30


PAGES = {"index": "", "hilfe": "Hilfe", "datenschutz": "Datenschutz", "impressum": "Impressum"}


WORD = re.compile(r"[^\W\d_]{4,18}")   # was sich im Bild der gelernten Wörter lesen lässt
LOOKED_AT, WORDS, FEW_MAILS = 1500, 60, 50   # dafür zählen so viele der neuesten Mails je Sorte, so viele Wörter je Sorte kommen vor, und mit weniger Mails wäre es Zufall
LETTER, GIST = 20_000, 60   # so viele Zeichen einer Mail zeigt die Oberfläche höchstens, und so viele Wörter, wenn es den Text nicht mehr gibt
READER_RESTS = 90   # Sekunden ohne Nachfrage, dann trennt sich die Verbindung zum Lesen wieder
NO_IMPRINT = ("Hier ist kein Impressum hinterlegt. Wer den Filter nur für sich selbst betreibt, braucht auch keines. Ist diese Seite für andere erreichbar und "
              "wird geschäftsmäßig betrieben, verlangt § 5 des Digitale-Dienste-Gesetzes Name, Anschrift und eine schnelle elektronische "
              "Kontaktmöglichkeit. Eintragen lässt sich das unter <a href=\"/#einstellungen\">Einstellungen</a>.")


def _remembered(tokens):
    """(Absender, Betreff) einer gelernten Mail, soweit sie sich aus den Merkmalen wieder zusammensetzen lassen"""
    sender = next((address for kind, _, address in (t.partition(":") for t in sorted(tokens)) if kind in ("from", "forged") and "@" in address[1:]), "")
    after = {}
    for pair in sorted(t[3:] for t in tokens if t.startswith("s2:")):
        first, _, second = pair.partition("_")
        after.setdefault(first, []).append(second)
    follows = {word for words in after.values() for word in words}
    left, out = {t[2:] for t in tokens if t.startswith("s:") and t[2:3] != "!"}, []
    for start in sorted(left, key=lambda word: (word in follows, word)):
        word = start
        while word in left:
            left.discard(word)
            out.append(word)
            word = next((w for w in after.get(word, ()) if w in left), None)
    return sender, " ".join(out)


def _dress(page, serious):
    """In den Seiten steht {{lustig|schlicht}}, wo sich die beiden Fassungen unterscheiden."""
    return re.sub(rb"\{\{(.*?)\|(.*?)\}\}", lambda m: m.group(2 if serious else 1), page, flags=re.S)


def _tag(body):
    return '"%s"' % hashlib.sha256(body).hexdigest()[:20]


class Problem(Exception):
    """Antwort an den Browser, die kein Erfolg ist"""

    def __init__(self, status, text):
        super().__init__(text)
        self.status = status


# --- Merkmale in Worten ---

_FIXED = {
    "+twin:": "Absender sieht einer bekannten Domain zum Verwechseln ähnlich", "like:spam": "ähnelt gelerntem Spam", "like:ham": "ähnelt gelernten erwünschten Mails",
    "s:!empty": "Betreff fehlt", "s:!caps": "Betreff in Großbuchstaben", "s:!symbol": "Symbol oder Emoji im Betreff",
    "s:!mixed-script": "gemischte Schriften in einem Wort des Betreffs", "name:!mixed-script": "gemischte Schriften im Absendernamen",
    "name:!other-address": "Absendername nennt eine fremde Adresse", "from:missing": "Absender fehlt",
    "replyto:same": "Antworten gehen an dieselbe Domain", "replyto:other": "Antworten gehen an eine andere Domain",
    "rpath:same": "Rücksendeadresse passt zum Absender", "rpath:other": "Rücksendeadresse passt nicht zum Absender",
    "to:none": "kein Empfänger genannt", "to:1": "genau ein Empfänger", "to:few": "wenige Empfänger",
    "to:many": "viele Empfänger", "auth:pass": "Absender nachweislich echt", "auth:fail": "Absender nachweislich falsch",
    "auth:none": "Echtheit des Absenders unklar", "auth:missing": "Echtheit nicht geprüft",
    "mid:missing": "Mail-Kennung fehlt", "mid:same": "Mail-Kennung passt zum Absender",
    "mid:other": "Mail-Kennung von anderer Domain", "date:missing": "Datum fehlt", "date:zone:none": "Zeitzone fehlt",
    "relay:unknown": "kam über einen unbekannten Server", "mime:html-only": "nur HTML, kein Text",
    "mime:no-text": "kein lesbarer Text", "body:empty": "leere Mail", "html:hidden-text": "versteckter Text",
    "html:script": "enthält ein Skript", "html:form": "enthält ein Formular", "html:image-only": "besteht nur aus Bildern",
    "html:link-mismatch": "Link führt woandershin als angezeigt", "att:double-extension": "Anhang mit doppelter Endung",
    "att:none": "Anhang ohne Endung", "text:zero-width": "unsichtbare Zeichen im Text",
    "text:mixed-script": "gemischte Schriften in einem Wort", "text:crypto-wallet": "Adresse einer Krypto-Geldbörse",
    "url:!ip-address": "Link auf eine nackte IP-Adresse", "url:!punycode": "Link mit verschleierter Domain",
    "url:!port": "Link mit ungewöhnlichem Port", "hdr:list-unsubscribe": "hat einen Abmeldelink für Verteiler",
    "+re:own-name": "gibt sich mit deinem Namen als Absender aus", "+re:own-address": "deine Adresse steht im Betreff",
    "+re:thread": "Antwort in einem laufenden Gespräch", "+re:thread-only": "gehört zu einem Gespräch, ohne sich Antwort zu nennen",
    "+re:fake-reply": "nennt sich Antwort, bezieht sich aber auf nichts",
    "+re:fake-forward": "nennt sich weitergeleitet, bezieht sich aber auf nichts",
    "+re:unsubscribe-click": "Abmelden mit einem Klick möglich", "+re:unsubscribe-old": "Abmelden nur auf die alte Art",
    "+re:unsubscribe-text": "Abmelden nur im Text erwähnt", "+re:phone-only": "Telefonnummer, aber kein Link",
    "+an:name0": "dein Name kommt im Text nicht vor", "+an:name1": "dein Name kommt im Text vor",
    "+an:firm0": "deine Domain kommt im Text nicht vor", "+an:firm1": "deine Domain kommt im Text vor",
    "+an:phone0": "keine Telefonnummer im Text", "+an:phone1": "Telefonnummer im Text", "+an:start:": "kein Text am Anfang",
    "+an:start2:": "kein Text am Anfang", "+an:ask0": "keine Fragezeichen", "+an:shout0": "keine Ausrufezeichen", "+an:links1": "keine Links",
}
_PATTERNS = [(re.compile(p, re.S), text) for p, text in (
    (r"\+twin:(.*)", "sieht aus wie %s, ist es aber nicht"), (r"\+ho:\^>(.*)", "Kopfzeilen beginnen mit %s"), (r"\+ho:(.*)>\$", "Kopfzeilen enden mit %s"), (r"\+ho:(.*)>(.*)", "Reihenfolge der Kopfzeilen: %s vor %s"), (r"\+st:class:(.*)", "Baustein „%s“ in der Vorlage"),
    (r"\+st:color:(.*)", "Farbe %s"), (r"\+st:font:(.*)", "Schrift „%s“"), (r"\+li:host:(.*)", "Links auf Server namens „%s“"),
    (r"\+li:path:(.*)", "Bauart der Links: %s"), (r"\+li:first:(.*)", "Links beginnen mit „/%s“"),
    (r"\+li:query:(.*)", "Links tragen die Angabe „%s“"), (r"\+an:start2?:(.*)", "Text beginnt mit „%s“"),
    (r"\+an:long(.*)", "Wörter im Text: %s"), (r"\+an:ask(.*)", "Fragezeichen im Text: %s"),
    (r"\+an:shout(.*)", "Ausrufezeichen im Text: %s"), (r"\+an:links(.*)", "Links im Text: %s"),
    (r"s2:([^_]*)_(.*)", "Betreff: „%s %s“"), (r"s:(.*)", "Betreff: „%s“"), (r"name:(.*)", "Absendername: „%s“"),
    (r"from:@(.*)", "Absender-Domain %s"), (r"from:tld:(.*)", "Absender-Domain endet auf .%s"),
    (r"from:local:(.*)", "Adresse beginnt mit „%s“"), (r"from:labels:(.*)", "Absender-Domain aus %s Teilen"),
    (r"from:(.*)", "Absender %s"), (r"forged:@(.*)", "gefälscht im Namen von %s"), (r"forged:(.*)", "gefälscht im Namen von %s"), (r"to:(.*)", "Empfänger %s"), (r"replyto:@(.*)", "Antworten gehen an %s"),
    (r"rpath:@(.*)", "Rücksendeadresse bei %s"), (r"auth:(\w+)=(.*)", "Echtheitsprüfung %s: %s"),
    (r"list:(.*)", "Verteiler %s"), (r"hdr:(.*)", "Kopfzeile %s"), (r"mailer:(.*)", "Versandprogramm „%s“"),
    (r"mid:form:(.*)", "Bauart der Mail-Kennung: %s"), (r"date:zone:(.*)", "Zeitzone %s"),
    (r"hops:(.*)", "%s Stationen unterwegs"), (r"relay:(.*)", "kam über %s"), (r"ip:(.*)", "aus dem Netz %s"),
    (r"mime:form:(.*)", "Bauart der Mail: %s"), (r"mime:(.*)", "Format %s"), (r"att:type:(.*)", "Anhang vom Typ %s"),
    (r"att:(.*)", "Anhang .%s"), (r"charset:(.*)", "Zeichensatz %s"), (r"url:tld:(.*)", "Link auf eine .%s-Domain"),
    (r"url:(.*)", "Link zu %s"), (r"img:tld:(.*)", "Bild von einer .%s-Domain"), (r"img:(.*)", "Bild von %s"),
    (r"mail:@(.*)", "Mailadresse bei %s im Text"), (r"text:amount:(.*)", "Betrag in %s"),
    (r"text:(.)\1", "Zeichenfolge „%s“ mehrfach"), (r"long:(.):(.*)", "sehr langes Wort mit %s (ab %s Zeichen)"),
    (r"(x-[^:]*|[^:]*spam[^:]*):(.*)", "Prüfvermerk %s: %s"),
    (r"(.*)", "„%s“"))]   # sonst ein Wort aus dem Text


def _amount(kind, step):
    """Gezählt wird in Stufen: Aus "links", 3 wird 3–6"""
    if kind in ("ask", "shout"):
        return ("≥ %d" if step == {"ask": 3, "shout": 4}[kind] else "%d") % step
    first, last = 2 ** (step - 1) - 1, 2 ** step - 2
    return "≥ %d" % first if kind == "links" and step == 7 else "%d" % first if first == last else "%d–%d" % (first, last)


def describe(token, words=language.Catalog()):
    """Ein Merkmal, wie es ein Mensch nennen würde"""
    if token in _FIXED:
        return words.say(_FIXED[token])
    for pattern, text in _PATTERNS:
        m = pattern.fullmatch(token)
        if m:
            counted = re.fullmatch(r"\+an:(long|links|ask|shout)([0-9]{1,2})", token)
            return words.fill(text, [_amount(counted.group(1), int(counted.group(2)))] if counted else m.groups())


# --- Was die Oberfläche kann ---

# Über den Browser nicht änderbar: listen und port (wer sich vertippt, sperrt sich aus) und password_command, denn
# damit könnte jeder mit dem Passwort der Oberfläche beliebige Programme starten.
GENERAL = ("active", "spam_threshold", "unsure_threshold", "min_trained", "max_age_days", "confirm_days", "ham_days",
           "learn_max", "check_interval", "learn_interval", "allow", "block", "alert")
CONNECTION = ("host", "port", "security", "user")
FOLDERS = ("spam_folder", "sent_folder", "ham_folders", "maybe_folder", "news_folder")
EVERY = ("ham", "unsure", "spam")
MAILBOX = CONNECTION + FOLDERS + ("addresses", "auth_server", "active", "private", "report")


def _text(cls, key, value):
    """Ein Wert aus dem Browser, wie er in der Konfiguration stünde"""
    kind = cls.__dataclass_fields__[key].type
    if kind is bool and isinstance(value, bool):
        return "yes" if value else "no"
    if kind is list and isinstance(value, list) and all(isinstance(v, str) for v in value):
        if any("," in v or "\n" in v for v in value):
            raise Problem(400, "Ein Komma im Namen geht hier nicht: %s" % ", ".join(v for v in value if "," in v))
        return ", ".join(v.strip() for v in value if v.strip())
    if kind is int and isinstance(value, int) and not isinstance(value, bool):
        return str(value)
    if kind is float and isinstance(value, (int, float)) and not isinstance(value, bool):
        return "%g" % value
    if kind is str and isinstance(value, str):
        return value.strip()
    raise Problem(400, "Ungültiger Wert für %s." % key)


def _look(value):
    """Ein Aussehen von Dieter: {"hat": "crown#f7c232", "extras": ["bow#2f4a80", ...], ...}"""
    part = lambda one: isinstance(one, str) and re.fullmatch(r"[a-z]{0,20}(#[0-9a-f]{6})?", one)
    if not (isinstance(value, dict) and len(value) <= 30 and all(re.fullmatch(r"[a-z]{1,12}", slot) and (
            all(map(part, one)) if isinstance(one, list) and len(one) <= 10 else part(one)) for slot, one in value.items())):
        raise Problem(400, "Das ist kein Kostüm.")
    return value


def _called(name, most=40):
    name = " ".join(name.split()) if isinstance(name, str) else ""
    if not 1 <= len(name) <= most or not name.isprintable():
        raise Problem(400, "Bitte einen Namen mit höchstens %d Zeichen eingeben." % most)
    return name


def _photo(text):
    """Ein kleines PNG in base64, wie es wardrobe.js für den Wochenbericht macht"""
    try:
        raw = base64.b64decode(text, validate=True)
    except (TypeError, ValueError):
        raw = b""
    if raw[:16] != b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR" or len(raw) > 60_000 or max(struct.unpack(">II", raw[16:24].ljust(8, b"\xff"))) > 480:
        raise Problem(400, "Das ist kein brauchbares Bild.")
    return text


def telling(mails, most):
    """Die Wörter, die Spam und Erwünschtes am deutlichsten trennen, je Sorte höchstens most.
    mails: [(ist es Spam?, merkmale)] -> ([gezählter Spam, gezählte erwünschte], [[wort, in so viel Spam, in so vielen erwünschten]])"""
    total, counts = [0, 0], {}
    for is_spam, tokens in mails:
        total[not is_spam] += 1
        for word in {t[2:] if t.startswith("s:") else t for t in tokens}:   # im Betreff oder im Text, das ist hier gleich
            if WORD.fullmatch(word):
                counts.setdefault(word, [0, 0])[not is_spam] += 1
    spam, ham = total
    if min(total) < FEW_MAILS:
        return total, []
    lead = {}
    for word, n in counts.items():
        if sum(n) >= max(5, (spam + ham) / 200):   # Seltenes sagt wenig, und es verriete eher etwas über eine einzelne Mail
            here, there = n[0] / spam, n[1] / ham
            lead[word] = (here - there) ** 3 / (here + there) ** 2   # häufig allein genügt nicht, sonst stünden da lauter „und“ und „nicht“
    ranked = sorted(lead, key=lambda word: (lead[word], word))
    return total, [[word, *counts[word]] for word in dict.fromkeys(ranked[:most] + ranked[-most:])]


def gist(tokens, counts, mails):
    """Wovon eine gelernte Mail handelt, wenn ihr Text nicht mehr da ist: Wörter daraus, die häufigen zuerst, ohne solche, die überall stehen.
    counts: {merkmal: (in so viel Spam, in so vielen erwünschten)}, mails: so viele sind insgesamt gelernt"""
    often = {}
    for token in tokens:
        word = token[2:] if token.startswith("s:") else token
        if WORD.fullmatch(word):
            often[word] = max(often.get(word, 0), sum(counts.get(token, (0, 0))))
    return sorted((word for word, n in often.items() if n <= max(5, mails / 12)), key=lambda word: (-often[word], word))[:GIST]


class Reader:
    """Holt Mails eines Postfachs zum Lesen. Die Verbindung bleibt danach kurz offen, denn wer eine Mail ansieht, sieht meist gleich die nächste an."""

    def __init__(self):
        self.lock, self.timer = threading.Lock(), None
        self.account = self.box = self.worker = None

    def fetch(self, connect, cfg, account, store, *mail):
        """connect: öffnet ein Postfach, mail: siehe look_up in engine.py"""
        with self.lock:
            if self.timer:
                self.timer.cancel()
            if self.account != account:   # inzwischen anders eingestellt
                self.close()
            try:
                if self.box:
                    try:
                        return self.worker.look_up(self.box, *mail)
                    except (imaplib.IMAP4.error, engine.MailboxError, OSError):   # in der Pause getrennt, oder ein Ordner heißt jetzt anders
                        self.close()
                self.account, self.box = account, connect(account)
                self.worker = engine.Filter(cfg, account, store).prepare(self.box)
                return self.worker.look_up(self.box, *mail)
            except BaseException:
                self.close()
                raise
            finally:
                if self.box:
                    self.timer = threading.Timer(READER_RESTS, self.rest)
                    self.timer.daemon = True
                    self.timer.start()

    def rest(self):
        with self.lock:
            if self.timer is threading.current_thread():   # sonst kam gerade noch jemand
                self.close()

    def close(self):
        box, self.account, self.box, self.worker = self.box, None, None, None
        if box:
            box.close()


class Site:
    def __init__(self, service):
        self.service, self.store = service, service.store
        # Anmeldeversuche von einem Rechner nacheinander, sonst hülfe die Wartezeit nichts. Von verschiedenen halten sie sich nicht auf.
        self.guessing = [(threading.Lock(), threading.BoundedSemaphore(4)) for _ in range(32)]
        self.ended = {mark: until for mark, until in json.loads(self.store.get("ended") or "{}").items() if until > time.time()}   # abgemeldet, obwohl das Cookie noch gälte
        self.moving = threading.Lock()
        self.saving = threading.Lock()
        self.dressing = threading.Lock()
        self.playing = threading.Lock()
        self.reading = threading.Lock()
        self.readers = {}   # {postfach: Reader}
        self.vocabularies = {}   # {(wer, was er nicht sehen darf): (seit wann, Antwort)}
        self.secret = self.store.get("web-secret")
        if not self.secret:
            self.secret = secrets.token_hex(32)
            self.store.set("web-secret", self.secret)
        self.files = {}
        for name in os.listdir(STATIC):
            kind = TYPES.get(name.rpartition(".")[2])
            if kind:
                with open(os.path.join(STATIC, name), "rb") as f:
                    body = f.read()
                self.files["/" + name] = kind, body, _tag(body)
        self.build = _tag("".join(self.files[name][2] for name in sorted(self.files)).encode()).strip('"')   # welche Fassung der Seite das ist
        self.words = language.load(STATIC)
        self.parts = {name[1:-5]: self.files.pop(name)[1] for name in list(self.files) if name.endswith(".html")}
        self.pages = {}   # {(name, sprache, schlicht): fertige Seite}, entstehen beim ersten Aufruf
        colors = [palette.defaults(self.files[name][1].decode()) for name in ("/app.css", "/dieter.css")]
        self.colors = tuple(dict(a, **b) for a, b in zip(*colors)), colors[0]

    @property
    def cfg(self):
        return self.service.cfg

    def page(self, name, code="de", serious=False):
        """Zusammengesetzt aus den Teilen in static/, in einer der Sprachen und Fassungen"""
        key = name, code, serious
        if key not in self.pages:
            words, page = self.words[code], _dress(self.parts["seite" if PAGES[name] else "index"], serious)
            page = words.page(page.decode(), code).encode()
            if PAGES[name]:
                link = b'href="/%s"' % name.encode()
                text = _dress(self.parts.get("%s.%s" % (name, code), self.parts[name]), serious)
                title = words.page_words.get(PAGES[name], PAGES[name])
                page = page.replace(link, link + b' aria-current="page"').replace(b"<!--titel-->", title.encode()).replace(b"<!--inhalt-->", text)
            try:
                with open(os.path.join(os.path.dirname(os.path.dirname(STATIC)), "LICENSE"), "rb") as f:
                    license_ = f.read().strip()
            except OSError:
                license_ = b"MIT"
            page = page.replace(b"Dieter", NAME)
            for mark, part in ((b"dieter", self.parts["dieter"]), (b"version", __version__.encode()), (b"lizenz", license_)):
                page = page.replace(b"<!--%s-->" % mark, part)
            self.pages[key] = page
        return self.pages[key]

    def spoken(self, header):
        """Welche Sprache ein Browser bekommt, der das im Kopf mitschickt"""
        wanted = self.cfg.web.language
        return language.preferred(header) if wanted == "auto" else wanted

    def file(self, path, query="", code="de", who=""):
        """-> (Typ, Inhalt, Kennung) oder None. Nichts davon ist geheim, es kommt auch ohne Anmeldung.
        who: wer angemeldet ist, bei dem kann das Maskottchen anders heißen"""
        name = "index" if path == "/" else path[1:]
        if name in PAGES and path != "/index":
            called = html.escape(mascot.load(self.store, who)["name"]).encode()
            body = self.page(name, code, self.cfg.web.serious)
            if not self.cfg.web.game:
                body = body.replace(b" data-name=", b' class="gameless" data-name=', 1)
            body = body.replace(NAME, called).replace(b"<!--impressum-->", self.imprint(self.words[code]))
            return TYPES["html"], body, _tag(body)
        if path == "/dieter.json":   # was es trägt, sieht man schon an der Tür
            body = json.dumps(mascot.load(self.store)["on"]).encode()
            return TYPES["json"], body, _tag(body)
        if path == "/farbe.css":
            body = self.paint(parse_qs(query)).encode()
            return TYPES["css"], body, _tag(body)
        return self.files.get(path)

    def imprint(self, words):
        lines = [html.escape(line.strip()) for line in self.cfg.web.imprint.split("|")]
        if not any(lines):
            return ("<p>%s</p>" % words.say(NO_IMPRINT)).encode()
        return ("<p>%s</p>" % "<br>\n".join(re.sub(r"[^\s@<>&;:]+@[^\s@<>&;:]+\.\w+", r'<a href="mailto:\g<0>">\g<0></a>', line) for line in lines)).encode()

    def paint(self, query):
        """Die gewählten Farben. Mit ?color=...&theme=... zur Probe, bevor sie gespeichert sind."""
        web = self.cfg.web
        color, theme = (query.get(key, [getattr(web, key)])[0] for key in ("color", "theme"))
        if "color" not in query and "theme" in query:
            color = ""
        if color and not palette.HEX.fullmatch(color) or theme not in palette.THEMES:
            color, theme = web.color, web.theme
        return palette.stylesheet(self.colors[web.serious], color, theme, web.serious)

    def account(self, name):
        account = next((a for a in self.cfg.accounts if a.name == name), None)
        if not account:
            raise Problem(404, "Das Postfach %s steht nicht mehr in der Konfiguration." % name)
        return account

    # --- Anmeldung ---
    #
    # Zwei Sorten Zugang: Das Passwort der Oberfläche öffnet alles (wer = ""), das eigene eines Postfachs nur dieses
    # (wer = sein Name). Was der eine vom Postfach des anderen sieht, entscheidet sich allein hier auf dem Server.

    def _keys(self):
        """[(passwort, wer)]"""
        return [(self.cfg.web.password, "")] * bool(self.cfg.web.password) + [(a.web_password, a.name) for a in self.cfg.accounts if a.web_password]

    def _sign(self, until, password):
        text = "%d\n%s" % (until, password)   # ein neues Passwort beendet alle Anmeldungen
        return "%d.%s" % (until, hmac.new(self.secret.encode(), text.encode("utf-8"), hashlib.sha256).hexdigest())

    @contextlib.contextmanager
    def _turn(self, place):
        near = place.startswith(("127.", "::1"))   # den Rest hat vielleicht der Anfragende selbst geschrieben, siehe place: Mehr als vier Versuche zugleich bringt ihm das nicht
        turn, queue = self.guessing[hash(place) % (4 if near else len(self.guessing))]
        if not queue.acquire(blocking=False):
            raise Problem(429, "Zu viele Versuche auf einmal. Bitte gleich noch einmal.")
        try:
            with turn:
                yield
        finally:
            queue.release()

    def _check(self, password, place):
        """-> wer. Falsche Versuche dauern. place: woher der Versuch kommt"""
        with self._turn(place):
            given = password.encode("utf-8", "replace") if isinstance(password, str) else b""
            found = [who for key, who in self._keys() if hmac.compare_digest(given, key.encode("utf-8"))]
            if not found:
                time.sleep(1)
                LOG.warning("Weboberfläche: falsches Passwort")
                raise Problem(403, "Das Passwort stimmt nicht.")
            return found[0]

    def login(self, password, place=""):
        self._check(password, place)
        return self._sign(int(time.time()) + SESSION_SECONDS, password)

    def logout(self, session):
        """Beendet genau diese Anmeldung, auch für jemanden, der das Cookie kopiert hat. Andere Geräte bleiben angemeldet."""
        until, _, mark = session.partition(".")
        with self.saving:
            self.ended = dict({one: end for one, end in self.ended.items() if end > time.time()}, **{mark: int(until)})
            self.store.set("ended", json.dumps(self.ended))
        return ""

    def known(self, session):
        """-> wer, oder None"""
        until, _, mark = session.partition(".")
        if re.fullmatch(r"[0-9]{1,12}", until) and int(until) > time.time() and mark not in self.ended:
            for password, who in self._keys():
                if hmac.compare_digest(session.encode(), self._sign(int(until), password).encode()):
                    return who
        return None

    def _hidden(self, who):
        """Postfächer, deren Absender und Betreffzeilen wer nicht sehen darf"""
        here = {a.name: a.private for a in self.cfg.accounts}
        if who:
            return [name for name in here if name != who]
        return [name for name, private in here.items() if private] + sorted(self.store.private() - set(here))

    # --- Auskünfte ---

    def _flood(self, name):
        found = flood.last(self.store, name)
        return {key: found[key] for key in ("from", "mails")} if found and time.time() - found["until"] < flood.SHOWN else None

    def _repaired(self):
        """Eine Woche lang erfährt es, wer den Filter betreibt: Von wann ist die Sicherung, die seitdem gilt? 0: Es gab keine."""
        then, since = map(float, (self.store.get("repaired") or "0 0").split())
        return since if time.time() - then < 7 * 86400 else None

    def overview(self, who=""):
        cfg, store = self.cfg, self.store
        tally = store.tally(who)
        spam, ham = store.totals()
        accounts = []
        for account in cfg.accounts:
            if who not in ("", account.name):
                continue
            last, worker = store.get("ok:" + account.name), self.service.worker(account.name)
            accounts.append({"name": account.name, "user": account.user, "active": account.active, "private": account.private,
                             "flood": self._flood(account.name), "ok": float(last) if last else None, "wanted": store.wanted(account.name),
                             "problem": worker.problem if worker else "", "locked": bool(worker and worker.problem.startswith("Anmeldung abgelehnt")), "healthy": bool(worker and worker.healthy)})
        return {
            "who": who, "version": __version__, "build": self.build, "machine": "" if who else socket.gethostname().partition(".")[0], "days": DAYS,
            "greet": bool(who) and store.get("met:" + who) != "1",
            "active": cfg.active, "spam_from": cfg.spam_threshold, "unsure_from": cfg.unsure_threshold,
            "need": cfg.min_trained, "need_wanted": cfg.min_wanted, "ham_days": cfg.ham_days, "error": "" if who else self.service.watch.error, "repaired": None if who else self._repaired(),
            "learned": {"spam": spam, "ham": ham, "contacts": None if who else store.contact_count()}, "accounts": accounts,
            "total": {what: tally.get(what, 0) for what in ("eaten", "kept", "days")},   # über das Protokoll hinaus, siehe store.py
            "years": store.years(who),
            "doubts": 0 if who else len(self._doubts()), "medals": [] if cfg.web.serious else self.medals(who),
            "belly": 0 if cfg.web.serious or not cfg.web.game else mascot.belly(store, who, tally.get("eaten", 0)),
            # Ändert sich dieser Wert, holt der Browser Punkte und Liste neu.
            "stamp": "%d %d %d %d %d" % (*store.newest(DAYS, who), spam, ham),
        }

    def dots(self, who=""):
        """Je Mail nur, was die Übersicht zum Zeichnen und Zählen braucht. dry: im Probelauf beurteilt, learned: nach dem
        Wert und nicht nach einer Liste, daran rechnen die Regler in den Einstellungen vor. hidden: gehört jemand anderem"""
        hidden = self._hidden(who)
        return [{"id": id_, "score": round(score, 4), "label": label, "truth": truth, "ts": int(ts), "account": account,
                 "dry": action == "Probelauf", "moved": label == "spam" and action in DONE, "learned": reason == "gelernt", "hidden": account in hidden,
                 "from": tokenizer.base_domain(tokenizer.domain_of(sender)) if "spam" in (label, truth) and account not in hidden else ""}
                for id_, score, label, truth, action, ts, account, sender, reason in self.store.outcomes(DAYS) if who in ("", account)]

    def vocabulary(self, who=""):
        """Das Gelernte fürs Auge, einmal in der Stunde neu gezählt. others: Post aus Postfächern von jemand anderem fehlt darin"""
        hidden = self._hidden(who)
        mark = who, *hidden
        with self.reading:   # wer gleichzeitig fragt, wartet auf dieselbe Zählung
            then, answer = self.vocabularies.get(mark, (0, None))
            if not 0 <= time.time() - then < 3600:
                (spam, ham), found = telling(self.store.vocabulary(LOOKED_AT, hidden, who), WORDS)
                answer = {"spam": spam, "ham": ham, "words": found, "others": bool(hidden)}
                self.vocabularies = {**({} if len(self.vocabularies) > 50 else self.vocabularies), mark: (time.time(), answer)}
        return answer

    def mails(self, query, who=""):
        kind, before = query.get("kind", "all"), query.get("before", "")
        if kind not in self.store.KINDS or not re.fullmatch(r"[0-9]{0,15}", before):
            raise Problem(400, "Unbekannte Auswahl.")
        mails = self.store.mails(kind, query.get("text", "")[:100], int(before) if before else None,
                                 account=who or query.get("account", ""), without=self._hidden(who))
        return [dict(mail, hushed=self._hushed(mail)) for mail in mails]

    # --- Zweifel an Gelerntem ---

    def _doubts(self, tokens=False):
        """Ohne Mails, die zu einem Postfach von jemand anderem gehören oder gehören könnten"""
        hidden = set(self._hidden(""))
        return [d for d in self.store.doubts(tokens) if not hidden & set(d["places"]) and (d["places"] or d["layer"] == CORPUS or not hidden)]

    def doubts(self):
        out = []
        for doubt in self._doubts(tokens=True):
            sender, subject = _remembered(doubt["tokens"])
            out.append({"key": doubt["key"], "label": doubt["label"], "sender": doubt["sender"] or sender,
                        "subject": doubt["subject"] or subject, "ts": doubt["ts"]})
        return out

    def settle(self, data):
        """-> 'kept', 'moved', 'there', 'gone' oder 'learned' (nur umgelernt, wo die Mail liegt, ist nicht bekannt)"""
        doubt = next((d for d in self._doubts() if d["key"] == data.get("key")), None)
        if not doubt or not isinstance(data.get("spam"), bool):
            raise Problem(404, "Diese Entscheidung ist nicht mehr gespeichert.")
        label, result = "spam" if data["spam"] else "ham", "kept"
        if label != doubt["label"]:
            result, names = "learned", [a.name for a in self.cfg.accounts]
            for name, received in doubt["places"].items():
                if received and name in names:
                    result = self._move(self.account(name), doubt["key"], received, data["spam"])
            if doubt["id"]:
                self.store.fix(doubt["id"], label)
        self.store.settle_doubt(doubt["key"], label)
        LOG.info("Weboberfläche: Gelernte Mail bestätigt oder umgelernt (%s)", result)
        return {"result": result}

    @staticmethod
    def _hushed(mail):
        """Absender und Betreff stehen absichtlich nicht im Protokoll"""
        return not mail["sender"] and not mail["subject"]

    def _mail(self, id_, who):
        mail = self.store.mail(id_)
        if not mail or who not in ("", mail["account"]):
            raise Problem(404, "Diese Entscheidung ist nicht mehr gespeichert.")
        if mail["account"] in self._hidden(who):
            raise Problem(403, "Dieses Postfach gehört jemand anderem. Du siehst davon nur Zahlen.")
        return mail

    def mail(self, id_, who="", words=language.Catalog()):
        mail = self._mail(id_, who)
        mail["hushed"] = self._hushed(mail)
        mail["clues"] = [[describe(engine.clean(token), words), p] for token, p in mail["clues"]]
        for private in ("key", "received"):
            del mail[private]
        return mail

    # --- Der Text einer Mail. Er bleibt beim Mailserver, wird jedes Mal frisch geholt und nirgends gespeichert ---

    def letter(self, id_, who=""):
        mail = self._mail(id_, who)
        if self._hushed(mail):   # Absender und Betreff stehen aus gutem Grund nirgends, also auch der Text nicht
            raise Problem(403, "Von dieser Mail stehen Absender und Betreff nicht im Protokoll. Deshalb zeigt der Filter auch ihren Text nicht.")
        return self._letter(mail["key"], {mail["account"]: mail["received"]}, mail["sender"], who)

    def doubted(self, key):
        """Dasselbe für eine gelernte Mail, an der gezweifelt wird"""
        doubt = next((d for d in self._doubts(tokens=True) if d["key"] == key), None)
        if not doubt:
            raise Problem(404, "Diese Entscheidung ist nicht mehr gespeichert.")
        return self._letter(key, doubt["places"], doubt["sender"] or _remembered(doubt["tokens"])[0])

    def _letter(self, key, places, sender, who=""):
        """here: Die Mail liegt noch im Postfach. Sonst bleiben nur die Wörter, die der Filter aus ihr gelernt hat"""
        for name, received in places.items():
            if any(a.name == name for a in self.cfg.accounts):
                try:
                    raw = self._raw(self.account(name), key, received or "", sender)
                except engine.ERRORS as e:
                    LOG.warning("Weboberfläche: [%s] Text einer Mail nicht geholt: %s", name, e)
                    raise Problem(502, "Der Text ließ sich gerade nicht holen, dein Postfach ist nicht erreichbar." if who else "Der Text ließ sich gerade nicht holen. %s" % engine.trouble(e)) from None
                if raw:
                    text, links, files = tokenizer.readable(tokenizer.parse(raw))
                    return {"here": True, "text": text[:LETTER], "cut": len(text) > LETTER or len(raw) >= tokenizer.MAX_BYTES, "links": links[:50],
                            "files": [engine.clean(name) for name in files[:20]], "words": []}
        tokens = self.store.learned_tokens(key)
        return {"here": False, "text": "", "cut": False, "links": tokenizer.link_domains(tokens)[:50], "files": [], "words": gist(tokens, self.store.counts(tokens), sum(self.store.totals()))}

    def _raw(self, account, *mail):
        return self.readers.setdefault(account.name, Reader()).fetch(self.open, self.cfg, account, self.store, *mail)

    def sniff(self, raw, account, words=language.Catalog()):
        """Beurteilt eine eingeworfene Mail. Sie wird weder gespeichert noch gelernt."""
        worker, msg = engine.Filter(self.cfg, self.account(account), self.store), tokenizer.parse(corpus.emlx(raw).lstrip())
        if not (msg["From"] or msg["Subject"]):
            raise Problem(400, "Das ist keine vollständige Mail. Gebraucht wird ihr Quelltext mitsamt den Kopfzeilen.")
        if not worker.trained():
            raise Problem(409, "Für ein Urteil hat der Filter in diesem Postfach noch zu wenig gelernt.")
        verdict = worker.classify(msg)
        return {"label": verdict.label, "score": verdict.score, "reason": verdict.reason, "account": account,
                "sender": engine.clean(tokenizer.sender(msg)[1]), "subject": engine.clean(tokenizer.subject(msg)),
                "clues": [[describe(engine.clean(token), words), p] for token, p in verdict.clues[:25]]}

    def settings(self, who=""):
        """Alles Einstellbare. Passwörter bleiben hier, der Browser erfährt nur, dass es eines gibt."""
        cfg = self.cfg
        if who:   # nur, was zum Anzeigen nötig ist
            return {"general": {"allow": [], "block": [], "serious": cfg.web.serious, "theme": cfg.web.theme, "color": cfg.web.color}, "accounts": [], "books": [],
                    "moving": {"accounts": [], "books": []}, "dieter": self.wardrobe(who), "report": self.account(who).report}
        return {
            "general": dict({key: getattr(cfg, key) for key in GENERAL}, serious=cfg.web.serious, game=cfg.web.game, theme=cfg.web.theme,
                            language=cfg.web.language, color=cfg.web.color, imprint="\n".join(line.strip() for line in cfg.web.imprint.split("|"))),
            "accounts": [dict({key: getattr(a, key) for key in ("name", "inbox") + MAILBOX},
                              command=bool(a.password_command), access=bool(a.web_password)) for a in cfg.accounts],
            "books": self.books(), "moving": self.brought(), "dieter": self.wardrobe(),
            "address": "%s Port %d" % (cfg.web.listen, cfg.web.port), "file": self.service.path,
        }

    @staticmethod
    def open(account):
        try:
            return Mailbox(account)
        except imaplib.IMAP4.abort:   # unter Last lässt mancher Server eine Verbindung gleich wieder fallen
            return Mailbox(account)

    # --- Mails umsortieren ---

    def correct(self, id_, spam, who=""):
        mail = self._mail(id_, who)
        try:
            result = self._move(self.account(mail["account"]), mail["key"], mail["received"], spam)
        except Problem as e:
            if not who or e.status != 502:
                raise
            raise Problem(502, "Nicht umsortiert, dein Postfach ist gerade nicht erreichbar. Zieh die Mail solange im Mailprogramm in den richtigen Ordner.") from None
        self.store.fix(id_, "spam" if spam else "ham")
        LOG.info("Weboberfläche: Mail %d ist %s (%s)", id_, "Spam" if spam else "erwünscht", result)
        return {"result": result}

    def _move(self, account, key, received, spam):
        box = None
        try:
            with self.moving:
                box = self.open(account)
                result = engine.Filter(self.cfg, account, self.store).prepare(box).correct(box, key, received, spam)
        except engine.ERRORS as e:
            LOG.warning("Weboberfläche: [%s] Mail nicht umsortiert: %s", account.name, e)
            raise Problem(502, "Nicht umsortiert. %s" % engine.trouble(e)) from None
        finally:
            if box:
                box.close()
        running = self.service.worker(account.name)
        if running:
            running.learn_soon()
        return result

    # --- Einstellungen ---

    def save(self, changes):
        try:
            self.service.edit(changes)
        except config.ConfigError as e:
            raise Problem(400, str(e)) from None

    def save_general(self, data):
        unknown = set(data) - set(GENERAL) - set(transfer.LOOKS)
        if unknown or not data:
            raise Problem(400, "Unbekannte Einstellung: %s" % ", ".join(sorted(unknown)))
        with self.saving:
            values, web = {}, {}
            for key, value in data.items():
                if key in transfer.LOOKS:
                    web[key] = _text(config.Web, key, value)
                    if key == "imprint":
                        web[key] = " | ".join(line.strip() for line in web[key].replace("|", "/").splitlines())
                    continue
                if key in ("allow", "block"):   # nur, was sich ändert: Ein anderes Gerät kann die Liste ergänzt haben
                    value = self._merged(key, value)
                values[key] = _text(config.Config, key, value)
            self.save({section: part for section, part in (("filter", values), ("web", web)) if part})
        LOG.info("Weboberfläche: geändert: %s", ", ".join(sorted(data)))
        return self.settings()

    def try_alert(self, data):
        """Schickt eine Probe dorthin, noch bevor es gespeichert ist"""
        cfg = dataclasses.replace(self.cfg, alert=_text(config.Config, "alert", data.get("alert")))
        if not cfg.alert:
            raise Problem(400, "Bitte erst auswählen, wohin die Nachricht gehen soll.")
        try:
            config.check_alert(cfg.alert)
            to = alarm.send(cfg, self.service.workers, *alarm.message(cfg, self.store, []))
        except (config.ConfigError, alarm.AlarmError) as e:
            raise Problem(400, str(e)) from None
        except engine.ERRORS as e:
            raise Problem(502, engine.trouble(e)) from None
        return {"to": to}

    def _merged(self, key, change):
        parts = [change.get(k, []) if isinstance(change, dict) else None for k in ("add", "remove")]
        if any(not isinstance(p, list) or not all(isinstance(v, str) for v in p) for p in parts):
            raise Problem(400, "Ungültiger Wert für %s." % key)
        for value in parts[0]:
            if not config.entry(value.strip()):
                raise Problem(400, "„%s“ ist keine Adresse oder Domain." % value)
        kept = [v for v in getattr(self.cfg, key) if v not in parts[1]]
        return kept + [v for v in dict.fromkeys(p.strip() for p in parts[0]) if v not in kept]

    def sort_sender(self, id_, listed):
        """Den Absender einer Mail auf die Sperr- oder Freigabeliste setzen und von der anderen nehmen. listed leer: von beiden"""
        address = self._mail(id_, "")["sender"].lower()
        if not re.fullmatch(r"[^\s@*,…]+@[^\s@*,…]+", address):
            raise Problem(400, "Diese Mail hat keine brauchbare Absenderadresse.")
        with self.saving:
            lists = {key: [e for e in getattr(self.cfg, key) if e != address] for key in ("allow", "block")}
            if listed:
                lists[listed].append(address)
            self.save({"filter": {key: ", ".join(entries) for key, entries in lists.items()}})
        LOG.info("Weboberfläche: Absender auf die Liste %s gesetzt", listed or "keiner")
        return {"address": address}

    # --- Garderobe ---
    #
    # Hier zählt nur, ob etwas die Form eines Aussehens hat. Welche Teile es gibt, weiß static/parts.js und lässt alles
    # andere weg.

    def wardrobe(self, who=""):
        """photo: Gibt es ein Bild für den Wochenbericht? Fehlt es, zeichnet der Browser eins. Wer nichts Eigenes anhat, braucht keins."""
        return dict(mascot.load(self.store, who), names=mascot.NAMES, photo=mascot.photo(self.store, who) is not None)

    def medals(self, who=""):
        return mascot.medals(self.store, who, self.cfg.min_trained)

    def game(self, who=""):
        """Der eigene Spielstand, und zwar der letzte von dreien. tin: welcher das ist, tins: je Spielstand das, was
        haul() in feats.js auch ausrechnet, oder None.
        Wer seinen Rekord zeigt, sieht auch die der anderen, die das tun: [[Name, Kalorien, Level, Sterne, ist es der eigene?]]"""
        far = lambda game: (game["level"], sum(map(int, game["stars"])))
        shelf = lambda one: [mascot.game(self.store, one, tin) for tin in range(len(mascot.TINS))]
        runs = lambda firm: int(firm["runs"]) if isinstance(firm.get("runs"), (int, float)) else 0   # geprüft ist nur, dass es Zahlen oder Listen davon sind
        haul = lambda game: (*far(game), game["day"], game["stars"].count("3"), len(game.get("lore", ())), len(game["mails"]), max([row[0] for row in game["best"]] or [0]), game["ways"], game["endless"],
                             *(sum(low < n < high for n in game.get("poems", ())) for low, high in ((39, 100), (9, 40))), runs(game.get("firm") or {}))
        shows = lambda one: self.store.get("show:" + one) == "1"   # gilt für den ganzen Zugang, nicht je Spielstand
        tins, tin = shelf(who), mascot.playing(self.store, who)
        left = mascot.version(self.store, who, tin)
        stand = dict(tins[tin] or ({"rev": left} if left else {}), who=who, open=shows(who), tin=tin, tins=[haul(game) if game else None for game in tins])
        if not stand["open"]:
            return stand
        rows = []
        for one in {one for _, one in self._keys()}:
            games = [game for game in shelf(one) if game]
            if games and shows(one):
                rows.append([mascot.load(self.store, one)["name"], max([row[0] for game in games for row in game["best"]] or [0]), *max(map(far, games)), one == who])
        return dict(stand, table=sorted(rows, key=lambda row: -row[1]))

    def play(self, data, who=""):
        """Merkt sich, wie weit jemand im Spiel ist. Geprüft wird die Form, nicht ob es stimmt: Zu gewinnen gibt es nichts.
        {"pick": n, "who": …}: ab jetzt wird in dieser Dose gespielt. {"drop": n, "who": …}: wegwerfen.
        {"open": ja oder nein, "who": …}: mit den anderen vergleichen. Alles drei -> wie game()"""
        whole = lambda n, most: isinstance(n, int) and not isinstance(n, bool) and 0 <= n <= most
        tin = data.get("pick", data.get("drop", data.get("tin", 0)))   # eine Seite von vor der Aktualisierung kennt nur die erste Dose
        if not whole(tin, len(mascot.TINS) - 1):
            raise Problem(400, "Das ist kein Spielstand.")
        if "level" not in data:
            wish = [key for key in ("pick", "drop", "open") if key in data]
            if len(wish) != 1 or "open" in data and not isinstance(data["open"], bool):
                raise Problem(400, "Das ist kein Spielstand.")
            with self.playing:
                if data.get("who") == who:   # sonst ist inzwischen jemand anderes angemeldet, und das merkt die Seite an der Antwort
                    self.store.set(*{"pick": ("tin:" + who, tin), "drop": (mascot.TINS[tin] + who, mascot.empty(self.store, who, tin)), "open": ("show:" + who, int(data["open"] is True) if "open" in data else 0)}[wish[0]])
            return self.game(who)
        kept = mascot.game(self.store, who, tin)
        late = {"plain": False, "seen": 0, "wins": 0, "pig": 0, "wheel": 0, "season": 0, "meat": 0, "gold": False, "lore": [], "poems": [], "dish": [], "firm": None}
        data = {**{key: kept.get(key, start) for key, start in late.items()}, **data}   # nach einer Aktualisierung kennt eine offene Seite die neuesten Felder noch nicht
        try:
            data = mascot.chapters(data)   # und eine von vor den Kapiteln weiß auch davon nichts
        except (TypeError, ValueError, AttributeError):
            raise Problem(400, "Das ist kein Spielstand.") from None
        level, stars, mails, spells, best = (data.get(key) for key in ("level", "stars", "mails", "spells", "best"))
        row = lambda key, *most: isinstance(data.get(key), list) and len(data[key]) == len(most) and all(map(whole, data[key], most))   # je Kapitel eine Zahl
        if not (whole(level, 999) and level and isinstance(stars, str) and re.fullmatch(r"[0-3]{0,120}", stars)
                and all(isinstance(some, list) and len(some) < 100 and all(whole(n, 99) for n in some) for some in (mails, data["lore"], data["poems"]))
                and isinstance(data["dish"], list) and len(data["dish"]) < 13 and all(whole(n, 10 ** 7) for n in data["dish"])   # das Tagesgericht: Tag, Sterne, Kalorien, Stempel
                and isinstance(spells, dict) and len(spells) < 20 and all(re.fullmatch(r"[a-z]{1,10}", name) and whole(n, 99) for name, n in spells.items())
                and all(whole(data.get(key), most) for key, most in (("moves", 99), ("counted", 10 ** 9), ("spent", 10 ** 15), ("day", 10 ** 6), ("streak", 9999), ("seen", 999), ("wins", 999), ("pig", 99), ("wheel", 10 ** 6), ("season", 10 ** 5), ("meat", 9999)))
                and whole(data.get("mark", 0), 10 ** 9)   # daran erkennt die Seite ihr eigenes Speichern wieder, wenn die Antwort unterwegs verloren ging
                and row("ways", 36, 36, 36, 12) and row("told", *[999] * 5) and row("fails", *[99] * 4) and row("endless", *[999] * 4) and data.get("chapter") in (-1, 0, 1, 2, 3) and type(data["chapter"]) is int
                and level == sum(data["ways"]) + 1 and (data["chapter"] < 3 or data["ways"][:3] == [36] * 3) and all(ways == most or not rounds for ways, most, rounds in zip(data["ways"], (36, 36, 36, 12), data["endless"]))
                and isinstance(best, list) and len(best) <= 10 and all(isinstance(row, list) and len(row) == 3 and all(map(whole, row, (10 ** 7, 120, 10 ** 6))) and row[1] for row in best)
                and all(isinstance(data.get(key), bool) for key in ("sound", "music", "plain", "gold")) and mascot.firm(data["firm"])):
            raise Problem(400, "Das ist kein Spielstand.")
        with self.playing:
            rev, marks = mascot.version(self.store, who, tin), mascot.game(self.store, who, tin).get("marks", [])
            if data.get("mark"):
                marks = [*marks, data["mark"]][-12:]
            if (data.get("who"), data.get("rev")) != (who, rev):   # ein alter Tab, ein zweites Gerät, oder inzwischen ist jemand anderes angemeldet
                raise Problem(409, "Inzwischen wurde anderswo gespielt.")
            if tin != mascot.playing(self.store, who):
                self.store.set("tin:" + who, tin)
            self.store.set(mascot.TINS[tin] + who, json.dumps(dict({key: data[key] for key in ("sound", "music", "ways", "told", "fails", "endless", "chapter", "moves", "counted", "spent", "day", "streak", "best", *late)}, level=level, stars=stars, mails=sorted(set(mails)), spells=spells, rev=rev + 1, **{"marks": marks} if marks else {})))
        return {"rev": rev + 1}

    def dress(self, data, who=""):
        """Taufen: {"name": Name}. Anziehen: {"on": Aussehen}, danach das Bild davon: {"photo": PNG in base64}.
        Weghängen: {"keep": Name, "look": Aussehen}. Umbenennen: {"rename": Name, "to": Name}. Wegwerfen: {"drop": Name}
        Gefeiert: {"cheered": [Kostüm]}"""
        with self.dressing:
            if "cheered" in data:
                reached = [costume for costume, _, goal, have, _ in self.medals(who) if have >= goal]
                mascot.cheer(self.store, who, [one for one in reached if isinstance(data["cheered"], list) and one in data["cheered"]])
                return {}
            if "photo" in data:
                self.store.set("dieter-photo:" + who, _photo(data["photo"]))
                return {}
            kept = mascot.load(self.store, who)
            looks, name = dict(kept["looks"]), next((data[key] for key in ("keep", "rename", "drop") if key in data), "")
            if "name" in data:
                kept["name"] = _called(data["name"], 24)
            elif "on" in data:
                kept["on"] = _look(data["on"])
                self.store.set("dieter-photo:" + who, "")
            elif "keep" in data:
                looks[_called(name)] = _look(data.get("look"))
                if len(looks) > MOST_LOOKS:
                    raise Problem(400, "Der Schrank ist voll. Wirf erst ein altes Kostüm weg.")
            elif not isinstance(name, str) or name not in looks:
                raise Problem(404, "Dieses Kostüm hängt nicht mehr im Schrank.")
            elif "drop" in data:
                del looks[name]
            else:
                new = _called(data.get("to"))
                if new != name and new in looks:
                    raise Problem(409, "Ein Kostüm mit diesem Namen gibt es schon.")
                looks = {new if one == name else one: look for one, look in looks.items()}
            kept["looks"] = [list(pair) for pair in looks.items()]
            mascot.save(self.store, kept, who)
        return self.wardrobe(who)

    def _mailbox(self, data):
        """-> (bisheriges Konto oder None, neues Konto, was sich daran ändert). "rename" ist die neue Bezeichnung."""
        name = data.get("name")
        old = next((a for a in self.cfg.accounts if a.name == name), None)
        section = "account:%s" % name
        waiting = {} if old else transfer.waiting(self.store, self.cfg)   # beim Umzug mitgebracht
        packed = waiting.get(section, {})
        title = data.get("rename", name) if old else name
        if title != name if old else section not in waiting:
            if not (isinstance(title, str) and re.fullmatch(r"[^\W_][\w .@+-]{0,39}", title) and title == title.strip()):
                raise Problem(400, "Die Bezeichnung darf aus Buchstaben, Ziffern, Leerzeichen und . - _ @ + bestehen.")
        base = old or config.unpack(section, packed)
        texts = {key: _text(config.Account, key, data[key]) for key in MAILBOX if key in data}
        changed = {key: value for key, value in texts.items()
                   if value != _text(config.Account, key, getattr(base, key))}
        changed = dict(packed, **changed)
        if not old or "security" in changed:   # sonst nähme die Datei den üblichen Port, nicht den geprüften
            changed["port"] = texts.get("port") or packed.get("port") or ("993" if texts.get("security", base.security) == "ssl" else "143")
        password = data.get("password") or ""
        if not isinstance(password, str):
            raise Problem(400, "Ungültiges Passwort.")
        if password:
            changed.update(password=password, password_command=None)
        elif old is None:
            raise Problem(400, "Bitte das Passwort eingeben.")
        elif set(changed) & set(CONNECTION):   # sonst ließe sich das gespeicherte an einen fremden Server schicken
            raise Problem(400, "Server oder Benutzer sind neu. Bitte dazu das Passwort eingeben.")
        values = {"port": int(changed["port"])} if "port" in changed else {}
        for key in (set(changed) & set(texts)) - {"port"}:
            value = data[key]
            values[key] = (value.strip() if isinstance(value, str) else
                           [v.strip() for v in value if v.strip()] if isinstance(value, list) else value)
        account = dataclasses.replace(base, **values)
        if password:
            account = dataclasses.replace(account, password=password, password_command="")
        if old and old.web_password and account.owner() != old.owner():   # sonst öffnete der bisherige Zugang ein fremdes Postfach
            changed["web_password"] = None
            account = dataclasses.replace(account, web_password="")
        if not account.host or not account.user:
            raise Problem(400, "Bitte Server und Benutzer angeben.")
        if old and title != name:
            account = dataclasses.replace(account, name=title, section="account:" + title)
            self._free(account)
        return old, account, changed

    def _free(self, account):
        """Trägt noch kein anderes Postfach diese Bezeichnung, auch keins, das vom Umzug her wartet?"""
        if any(a.name == account.name for a in self.cfg.accounts) or account.section in transfer.waiting(self.store, self.cfg):
            raise Problem(400, "Ein Postfach mit dieser Bezeichnung gibt es schon.")

    def look(self, account):
        """Verbindet sich und berichtet, was der Filter dort vorfindet. Ändert nichts."""
        box = None
        try:
            reach(account)
            box = self.open(account)
            folders = sorted(name for flags, name in box.own_folders(box.folders()) if rb"\noselect" not in flags)
            try:
                worker = engine.Filter(self.cfg, account, self.store).prepare(box)
            except engine.MailboxError as e:   # etwa kein Spamordner gefunden: dann muss man ihn auswählen können
                return {"folders": folders, "problem": str(e)}
            return dict(engine.inspect(worker, box), problem="")
        except engine.ERRORS as e:
            raise Problem(502, engine.trouble(e)) from None
        finally:
            if box:
                box.close()

    def check_account(self, data):
        return self.look(self._mailbox(data)[1])

    def save_account(self, data):
        old, account, changed = self._mailbox(data)
        if data.get("new") and old:
            raise Problem(400, "Ein Postfach mit dieser Bezeichnung gibt es schon.")
        if not data.get("new") and not old:
            raise Problem(404, "Dieses Postfach gibt es nicht mehr.")
        if set(changed) & set(CONNECTION + FOLDERS + ("password",)):   # kann dauern, darf solange nichts aufhalten
            found = self.look(account)
            if found["problem"]:
                raise Problem(400, found["problem"])
        with self.saving:
            before = old or account
            if next((a for a in self.cfg.accounts if a.name == before.name), None) != old:
                raise Problem(409, "Das Postfach wurde gerade anderswo geändert. Bitte noch einmal speichern.")
            changes = {account.section: changed} if changed else {}
            if before.name != account.name:   # was darüber vermerkt ist, zieht um, sobald der bisherige Worker beendet ist: store.follow
                self._free(account)
                changes = dict({old.section: account.section}, **changes)
                if self.cfg.alert == old.name:
                    changes["filter"] = {"alert": account.name}
            if changes:
                self.save(changes)
            if old and old.private and not account.private:   # was bis hierher kam, war nur für den eigenen Zugang bestimmt
                self.store.hush(old.name, EVERY)
            transfer.forget(self.store, account.section)
        LOG.info("Weboberfläche: Postfach %s gespeichert", account.name)
        return self.settings()

    def delete_account(self, data):
        with self.saving:
            packed = "account:%s" % data.get("name")
            if packed in transfer.waiting(self.store, self.cfg):   # mitgebracht, soll aber nicht einziehen
                transfer.forget(self.store, packed)
                return self.settings()
            account = self.account(data.get("name"))
            self.save(dict({account.section: None}, **{"filter": {"alert": None}} if self.cfg.alert == account.name else {}))
            self.store.part(account.name)
        LOG.info("Weboberfläche: Postfach %s aus der Konfiguration entfernt", account.name)
        return self.settings()

    def access(self, data):
        """Eigenen Zugang zu einem Postfach anlegen oder entziehen. Das Passwort erscheint nur dieses eine Mal."""
        with self.saving:
            account = self.account(data.get("name"))
            password = secrets.token_urlsafe(9) if data.get("on") is True else None
            if password and not account.web_password:
                self.store.set("met:" + account.name, 0)   # ein neuer Mensch, dem sich der Filter erst vorstellt
            self.save({account.section: {"web_password": password}})
            if account.private and account.web_password:   # wer es erzeugt, könnte sich damit anmelden und nachlesen
                self.store.hush(account.name, EVERY)
        LOG.info("Weboberfläche: eigener Zugang zu %s %s", account.name, "angelegt" if password else "entzogen")
        return dict(self.settings(), password=password)

    def met(self, who):
        """Die Begrüßung ist gelesen"""
        if who:
            self.store.set("met:" + who, 1)
        return {}

    def weekly(self, data, who):
        """Den Wochenbericht bestellt und kündigt auch, wer nur das eine Postfach sieht"""
        report = data.get("report")
        if report not in ("",) + language.LANGUAGES:
            raise Problem(400, "Ungültiger Wert für %s." % "report")
        with self.saving:
            self.save({self.account(who).section: {"report": report or None}})
        return self.settings(who)

    # --- Adressbücher ---

    def books(self):
        known = self.store.books()
        return [dict({"ok": None, "problem": ""}, **{k: v for k, v in known.get(b.name, {}).items() if k in ("ok", "problem")},
                     name=b.name, url=b.url, user=b.user, count=self.store.book_count(b.name)) for b in self.cfg.books]

    def add_book(self, data):
        url, user, password = (data.get(k) for k in ("url", "user", "password"))
        if not all(isinstance(v, str) and v.strip() for v in (url, user, password)):
            raise Problem(400, "Bitte Adresse, Benutzer und Passwort angeben.")
        url = re.sub(r"^carddavs?://|^(?!https?://)", "https://", url.strip())
        host = re.sub(r"[^\w.-]", "", urlsplit(url).netloc.rpartition("@")[2].partition(":")[0]) or "Adressbuch"
        taken = {b.name for b in self.cfg.books}
        name = next(n for n in [host] + ["%s %d" % (host, i) for i in range(2, len(taken) + 3)] if n not in taken)
        book = config.Book(name=name, url=url, user=user.strip(), password=password)
        try:
            config.check_book(book)
        except config.ConfigError as e:
            raise Problem(400, str(e).partition("] ")[2]) from None
        if any(b.source() == book.source() for b in self.cfg.books):
            raise Problem(400, "Dieses Adressbuch ist schon abonniert.")
        found = self.fetch(book)   # kann dauern, darf solange nichts aufhalten
        with self.saving:
            if name in {b.name for b in self.cfg.books}:
                raise Problem(409, "Gerade wurde anderswo ein Adressbuch abonniert. Bitte noch einmal versuchen.")
            self.store.set_book(name, book.source(), found, "")
            self.save({"addressbook:" + name: {"url": book.url, "user": book.user, "password": password}})
            for section, values in transfer.waiting(self.store, self.cfg).items():
                if (values.get("url"), values.get("user")) == (book.url, book.user):
                    transfer.forget(self.store, section)
        LOG.info("Weboberfläche: Adressbuch %s abonniert, %d Adressen", name, len(found))
        return self.settings()

    @staticmethod
    def fetch(book):
        try:
            return addressbook.fetch(book)
        except addressbook.ERRORS as e:
            raise Problem(502, engine.trouble(e)) from None

    def _book(self, data):
        book = next((b for b in self.cfg.books if b.name == data.get("name")), None)
        if not book:
            raise Problem(404, "Dieses Adressbuch gibt es nicht mehr.")
        return book

    def sync_book(self, data):
        problem = addressbook.sync(self.store, self._book(data), engine.trouble)
        if problem:
            raise Problem(502, problem)
        return self.settings()

    def delete_book(self, data):
        with self.saving:
            book = self._book(data)
            self.save({"addressbook:" + book.name: None})
            self.store.drop_book(book.name)
        LOG.info("Weboberfläche: Adressbuch %s abbestellt", book.name)
        return self.settings()

    # --- Umzug ---

    def brought(self):
        """Mitgebrachte Postfächer und Adressbücher, denen noch das Passwort fehlt"""
        out = {"accounts": [], "books": []}
        for section, values in sorted(transfer.waiting(self.store, self.cfg).items()):
            try:
                one = config.unpack(section, values)
            except config.ConfigError:
                continue
            keys = ("name",) + MAILBOX if section.startswith("account:") else ("name", "url", "user")
            out["accounts" if section.startswith("account:") else "books"].append({key: getattr(one, key) for key in keys})
        return out

    def temporary(self):
        return tempfile.TemporaryDirectory(prefix=".umzug-", dir=os.path.dirname(self.store.path))

    def restore(self, path):
        try:
            with self.saving:
                report = transfer.restore(self.store, self.service.path, path, lambda _, changes: self.save(changes))
        except transfer.TransferError as e:
            raise Problem(400, str(e)) from None
        self.service.renew()
        LOG.info("Weboberfläche: Umzugsdatei eingespielt")
        return dict(report, learned=dict(zip(("spam", "ham"), self.store.totals())), settings=self.settings())

    def new_password(self, data, who="", place=""):
        password = data.get("new")
        if self._check(data.get("old"), place) != who:
            raise Problem(403, "Das Passwort stimmt nicht.")
        if not isinstance(password, str) or len(password) < 8:
            raise Problem(400, "Das neue Passwort muss mindestens 8 Zeichen haben.")
        with self._turn(place):
            if any(password == key and one != who for key, one in self._keys()):
                time.sleep(1)   # sonst ließen sich hier fremde Passwörter durchprobieren
                raise Problem(400, "Bitte ein anderes Passwort wählen.")
        with self.saving:
            self.save({self.account(who).section: {"web_password": password}} if who else {"web": {"password": password}})
        LOG.info("Weboberfläche: neues Passwort")
        return self.login(password, place)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version, sys_version = "spamdizzle", ""
    timeout = 60

    def log_message(self, text, *args):
        LOG.debug("Weboberfläche: " + text, *args)

    @property
    def spoken(self):
        return self.server.site.spoken(self.headers.get("Accept-Language", ""))

    def translate(self, body):
        """Störungen kommen auf Deutsch hierher, auch die in den Listen"""
        if isinstance(body, dict):
            say = self.server.site.words[self.spoken].say
            for one in [body] + body.get("accounts", []) + body.get("books", []):
                one.update({key: say(one[key]) for key in ("error", "problem") if one.get(key)})
            self.translate(body.get("settings"))

    def reply(self, status, body, kind="application/json; charset=utf-8", pack=False, **headers):
        """pack: gepackt, wenn der Browser das mag. Nicht für Listen mit Betreffzeilen: Wer die Größe der Antworten
        beobachten kann und selbst Mails schickt, könnte sonst erraten, was noch darin steht."""
        size = None
        if hasattr(body, "fileno"):   # eine offene Datei
            size = os.fstat(body.fileno()).st_size
        elif not isinstance(body, bytes):
            self.translate(body)
            body = json.dumps(body, ensure_ascii=False).encode("utf-8", "replace")
        if pack and len(body) > 1400 and "gzip" in self.headers.get("Accept-Encoding", ""):   # so viel passt ohnehin in ein Paket
            body, headers["Content_Encoding"] = gzip.compress(body, 4), "gzip"
        self.send_response(status)
        for name, value in dict(HEADERS, **{k.replace("_", "-"): v for k, v in headers.items()}).items():
            self.send_header(name, value)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body) if size is None else size))
        self.end_headers()
        if size is None:
            self.wfile.write(body)
        else:
            shutil.copyfileobj(body, self.wfile, 2**20)

    def refuse(self, status, text):
        """Lehnt ab, ohne auf den Inhalt zu warten. Etwas davon wird danach noch gelesen und verworfen, sonst reißt die
        Verbindung ab, bevor der Browser die Antwort gesehen hat."""
        self.close_connection = True
        self.reply(status, {"error": text})
        length = self.headers.get("Content-Length", "")
        left = min(int(length), 2**22) if re.fullmatch(r"[0-9]{1,15}", length) else 0
        while left > 0:
            part = self.rfile.read(min(left, 2**16))
            left -= len(part) or left

    def session(self):
        m = re.search(r"(?:^|;\s*)spamdizzle=([0-9a-f.]{1,100})(?:;|$)", self.headers.get("Cookie", ""))
        return m.group(1) if m else ""

    @property
    def place(self):
        """Woher die Anfrage kommt. Vor einem Webserver auf derselben Maschine sagt das nur er."""
        address = self.client_address[0]
        return address if not address.startswith(("127.", "::1")) else address + self.headers.get("X-Forwarded-For", "").rpartition(",")[2].strip()

    def answer(self, work, pack=False):
        try:
            with self.server.working(self.connection):
                body = work()
            self.reply(200, body, pack=pack)
        except Problem as e:
            self.reply(e.status, {"error": str(e)})
        except ConnectionError:
            self.close_connection = True
        except Exception as e:
            if config.disk_full(e):
                LOG.error("Weboberfläche: %s", config.FULL)
                return self.reply(507, {"error": config.FULL})
            if damaged(e):
                self.server.site.store.broken = True
            LOG.exception("Weboberfläche: unerwarteter Fehler")
            self.reply(500, {"error": "Unerwarteter Fehler, Einzelheiten stehen im Protokoll."})

    def do_GET(self):
        site, url = self.server.site, urlsplit(self.path)
        found = site.file(url.path, url.query, self.spoken, site.known(self.session()) or "")
        if found:
            kind, body, tag = found
            fresh = self.headers.get("If-None-Match") == tag
            # Der Browser fragt jedes Mal nach, ob sich etwas geändert hat: Nach einem Update passt alles zusammen.
            return self.reply(304 if fresh else 200, b"" if fresh else body, kind, not kind.startswith(("font", "image/png")), ETag=tag, Cache_Control="no-cache",
                              Vary="Accept-Language, Accept-Encoding, Cookie")
        if not url.path.startswith("/api/"):
            if "text/html" in self.headers.get("Accept", ""):   # vertippt: lieber zur nächsten richtigen Seite als vor eine Zeile JSON
                near = url.path.rstrip("/").lower()
                return self.reply(303, b"", "text/plain", Location=near if near[1:] in PAGES and near != "/index" else "/")
            return self.reply(404, {"error": "Diese Seite gibt es nicht."})
        who = site.known(self.session())
        if who is None:
            return self.reply(401, {"error": "Bitte anmelden."})
        if url.path == "/api/export" and not who:
            return self.export()
        query = {k: v[0] for k, v in parse_qs(url.query).items()}
        text = re.fullmatch(r"/api/(?:mails/([0-9]{1,15})|doubts/([0-9a-f]{40}))/text", url.path)
        if text and not (who and text.group(2)):
            return self.answer(lambda: site.letter(int(text.group(1)), who) if text.group(1) else site.doubted(text.group(2)))
        one = re.fullmatch(r"/api/mails/([0-9]{1,15})", url.path)
        work = {"/api/overview": lambda: site.overview(who), "/api/dots": lambda: site.dots(who), "/api/settings": lambda: site.settings(who), "/api/game": lambda: site.game(who),
                "/api/mails": lambda: site.mails(query, who), "/api/doubts": lambda: [] if who else site.doubts(), "/api/words": lambda: site.vocabulary(who)}.get(url.path) or (one and (lambda: site.mail(int(one.group(1)), who, site.words[self.spoken])))
        return self.answer(work, url.path == "/api/dots") if work else self.reply(404, {"error": "Diese Seite gibt es nicht."})

    def export(self):
        site = self.server.site
        try:
            with self.server.working(self.connection), site.temporary() as folder:
                path = os.path.join(folder, "umzug.zip")
                transfer.export(site.store, site.service.path, path)
                with open(path, "rb") as f:
                    self.reply(200, f, "application/zip", Content_Disposition='attachment; filename="spamdizzle-umzug-%s.zip"'
                               % time.strftime("%Y-%m-%d"))
        except ConnectionError:
            self.close_connection = True
        except (OSError, sqlite3.Error) as e:
            LOG.error("Weboberfläche: Export gescheitert: %s", e)
            self.reply(500, {"error": "Export gescheitert: %s" % (config.FULL if config.disk_full(e) else getattr(e, "strerror", None) or e)})

    def restore(self, length):
        """Nimmt eine Umzugsdatei entgegen. Sie darf groß sein und landet deshalb auf der Platte, nicht im Speicher."""
        site = self.server.site

        def work():
            if length > transfer.MAX_BYTES:
                raise Problem(413, "Die Datei ist zu groß.")
            with site.temporary() as folder:
                path, left = os.path.join(folder, "umzug.zip"), length
                with open(path, "wb") as f:
                    while left:
                        part = self.rfile.read(min(left, 2**20))
                        if not part:
                            raise ConnectionError
                        f.write(part)
                        left -= len(part)
                return site.restore(path)
        self.close_connection = True   # bei einem Fehler steht der Rest der Datei noch in der Leitung
        return self.answer(work)

    def do_POST(self):
        site, length = self.server.site, self.headers.get("Content-Length", "")
        if self.path == "/api/restore" and re.fullmatch(r"[0-9]{1,12}", length):
            # Auch diesen Inhaltstyp schickt der Browser für fremde Seiten nicht ungefragt
            if self.headers.get("Content-Type") == "application/zip" and site.known(self.session()) == "":
                return self.restore(int(length))
            return self.refuse(401, "Bitte anmelden.")
        url = urlsplit(self.path)
        mail = url.path == "/api/sniff" and self.headers.get("Content-Type") == "message/rfc822"
        if mail and site.known(self.session()) != "":
            return self.refuse(401, "Bitte anmelden.")
        if not re.fullmatch(r"[0-9]{1,6}", length) or int(length) > (tokenizer.MAX_BYTES if mail else MAX_PHOTO if self.path == "/api/dieter" else MAX_BODY):
            return self.refuse(413, "Die Anfrage ist zu groß.")
        body = self.rfile.read(int(length))
        if mail:
            account = parse_qs(url.query).get("account", [""])[0]
            return self.answer(lambda: site.sniff(body, account, site.words[self.spoken]))
        # Fremde Seiten können kein JSON schicken, ohne dass der Browser vorher hier fragt, und das lehnt der Server ab.
        if self.headers.get("Content-Type", "").partition(";")[0].strip().lower() != "application/json":
            return self.reply(415, {"error": "Nur JSON."})
        try:
            data = json.loads(body.decode("utf-8"))
        except (ValueError, RecursionError):   # auch zehntausend Klammern auf sind kein JSON von hier
            data = None
        if not isinstance(data, dict):
            return self.reply(400, {"error": "Kein gültiges JSON."})
        if self.path == "/api/login":
            return self.enter(lambda: site.login(data.get("password"), self.place))
        who = site.known(self.session())
        if who is None:
            return self.reply(401, {"error": "Bitte anmelden."})
        if self.path == "/api/logout":
            return self.enter(lambda: site.logout(self.session()))
        if self.path == "/api/password":
            return self.enter(lambda: site.new_password(data, who, self.place))
        if self.path == "/api/dieter":
            return self.answer(lambda: site.dress(data, who))
        if self.path == "/api/game":
            return self.answer(lambda: site.play(data, who))
        if self.path == "/api/met":
            return self.answer(lambda: site.met(who))
        if self.path == "/api/report" and who:
            return self.answer(lambda: site.weekly(data, who))
        one = re.fullmatch(r"/api/mails/([0-9]{1,15})(/sender)?", self.path)
        if one and not one.group(2) and isinstance(data.get("spam"), bool):
            return self.answer(lambda: site.correct(int(one.group(1)), data["spam"], who))
        if who:   # ab hier geht es um den ganzen Filter
            return self.reply(403, {"error": "Das darf nur, wer den Filter betreibt."})
        if one and one.group(2) and data.get("list") in ("allow", "block", ""):
            return self.answer(lambda: site.sort_sender(int(one.group(1)), data["list"]))
        work = {"/api/settings": site.save_general, "/api/alert": site.try_alert, "/api/accounts": site.save_account,
                "/api/accounts/check": site.check_account, "/api/accounts/delete": site.delete_account,
                "/api/accounts/access": site.access, "/api/doubts": site.settle,
                "/api/books": site.add_book, "/api/books/sync": site.sync_book, "/api/books/delete": site.delete_book}.get(self.path)
        return self.answer(lambda: work(data)) if work else self.reply(400, {"error": "Unbekannte Anfrage."})

    def enter(self, work):
        """Antwortet mit einem neuen Anmelde-Cookie, einem leeren zum Abmelden"""
        try:
            session = work()
        except Problem as e:
            return self.reply(e.status, {"error": str(e)})
        secure = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
        self.reply(200, {}, Set_Cookie="spamdizzle=%s; Max-Age=%d; Path=/; HttpOnly; SameSite=Strict%s"
                   % (session, SESSION_SECONDS if session else 0, secure))


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, site, listen, port):
        self.site, self.slots = site, threading.BoundedSemaphore(MAX_CLIENTS)
        self.waiting, self.guard = {}, threading.Lock()   # Verbindungen, auf deren Anfrage gewartet wird, die älteste zuerst
        self.address_family = socket.AF_INET6 if ":" in listen else socket.AF_INET
        super().__init__((listen, port), Handler)

    def server_bind(self):   # HTTPServer fragte hier das DNS nach dem eigenen Namen, das kann dauern
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]

    def process_request(self, request, client_address):
        if not self.slots.acquire(blocking=False) and not self.make_room():
            return self.shutdown_request(request)
        with self.guard:
            self.waiting[request] = None
        super().process_request(request, client_address)

    def make_room(self):
        """Alles belegt, und oft nur von Verbindungen, die nichts fragen. Dann muss die gehen, die am längsten schweigt: Sonst sperrte ein
        einziger Rechner alle anderen aus."""
        with self.guard:
            oldest = next(iter(self.waiting), None)
            self.waiting.pop(oldest, None)
        if not oldest:
            return False
        try:
            oldest.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass   # schon weg
        return self.slots.acquire(timeout=1)

    @contextlib.contextmanager
    def working(self, request):
        """Solange die Antwort entsteht, bleibt die Verbindung"""
        with self.guard:
            self.waiting.pop(request, None)
        try:
            yield
        finally:
            with self.guard:
                self.waiting[request] = None

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            with self.guard:
                self.waiting.pop(request, None)
            self.slots.release()

    def handle_error(self, request, client_address):
        LOG.debug("Weboberfläche: Verbindung abgebrochen", exc_info=True)
