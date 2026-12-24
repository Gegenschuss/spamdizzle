"""Weboberfläche: Entscheidungen ansehen, begründen und korrigieren.

Ein eigener Prozess neben "run": Fällt er aus, filtert der Filter weiter. Beide teilen sich nur die Datenbank.
Korrekturen laufen über das Postfach, genau wie im Mailprogramm, und werden dort von allen Maschinen gelernt.

Betreffzeilen und Absender stammen von Fremden. Der Server liefert sie nur als JSON, app.js setzt sie als Text
ein, und die Content-Security-Policy verbietet dem Browser alles, was nicht aus diesem Programm kommt.
"""

import errno
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import socket
import socketserver
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

from . import __version__, config, engine
from .imapbox import Mailbox

LOG = logging.getLogger("spamfilter")
STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
TYPES = {"html": "text/html; charset=utf-8", "css": "text/css; charset=utf-8", "js": "text/javascript; charset=utf-8",
         "woff2": "font/woff2", "svg": "image/svg+xml"}
HEADERS = {
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; "
                               "connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
}
SESSION_SECONDS = 30 * 86400
MAX_BODY = 10_000
MAX_CLIENTS = 64
DAYS = 30


class Problem(Exception):
    """Antwort an den Browser, die kein Erfolg ist"""

    def __init__(self, status, text):
        super().__init__(text)
        self.status = status


# --- Merkmale in Worten ---

_FIXED = {
    "s:!empty": "Betreff fehlt", "s:!caps": "Betreff in Großbuchstaben", "s:!symbol": "Symbol oder Emoji im Betreff",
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
}
_PATTERNS = [(re.compile(p, re.S), text) for p, text in (
    (r"s2:([^_]*)_(.*)", "Betreff: „%s %s“"), (r"s:(.*)", "Betreff: „%s“"), (r"name:(.*)", "Absendername: „%s“"),
    (r"from:@(.*)", "Absender-Domain %s"), (r"from:tld:(.*)", "Absender-Domain endet auf .%s"),
    (r"from:local:(.*)", "Adresse beginnt mit „%s“"), (r"from:labels:(.*)", "Absender-Domain aus %s Teilen"),
    (r"from:(.*)", "Absender %s"), (r"to:(.*)", "Empfänger %s"), (r"replyto:@(.*)", "Antworten gehen an %s"),
    (r"rpath:@(.*)", "Rücksendeadresse bei %s"), (r"auth:(\w+)=(.*)", "Echtheitsprüfung %s: %s"),
    (r"list:(.*)", "Verteiler %s"), (r"hdr:(.*)", "Kopfzeile %s"), (r"mailer:(.*)", "Versandprogramm „%s“"),
    (r"mid:form:(.*)", "Bauart der Mail-Kennung: %s"), (r"date:zone:(.*)", "Zeitzone %s"),
    (r"hops:(.*)", "%s Stationen unterwegs"), (r"relay:(.*)", "kam über %s"), (r"ip:(.*)", "aus dem Netz %s"),
    (r"mime:form:(.*)", "Bauart der Mail: %s"), (r"mime:(.*)", "Format %s"), (r"att:type:(.*)", "Anhang vom Typ %s"),
    (r"att:(.*)", "Anhang .%s"), (r"charset:(.*)", "Zeichensatz %s"), (r"url:tld:(.*)", "Link auf eine .%s-Domain"),
    (r"url:(.*)", "Link zu %s"), (r"img:tld:(.*)", "Bild von einer .%s-Domain"), (r"img:(.*)", "Bild von %s"),
    (r"mail:@(.*)", "Mailadresse bei %s im Text"), (r"text:amount:(.*)", "Betrag in %s"),
    (r"text:(.)\1", "Zeichenfolge „%s“ mehrfach"), (r"long:(.):(.*)", "sehr langes Wort mit %s (ab %s Zeichen)"),
    (r"(x-[^:]*|[^:]*spam[^:]*):(.*)", "Prüfvermerk %s: %s"))]


def describe(token):
    """Ein Merkmal, wie es ein Mensch nennen würde"""
    if token in _FIXED:
        return _FIXED[token]
    for pattern, text in _PATTERNS:
        m = pattern.fullmatch(token)
        if m:
            return text % m.groups()
    return "„%s“" % token


# --- Was die Oberfläche kann ---

class Site:
    def __init__(self, path, state, store):
        self.path, self.state, self.store = path, state, store
        self.cfg = config.load(path)
        self.error = ""
        self.guessing = threading.Lock()   # Anmeldeversuche nacheinander, sonst hülfe die Wartezeit nichts
        self.moving = threading.Lock()
        self.secret = store.get("web-secret")
        if not self.secret:
            self.secret = secrets.token_hex(32)
            store.set("web-secret", self.secret)
        self.files = {}
        for name in os.listdir(STATIC):
            kind = TYPES.get(name.rpartition(".")[2])
            if kind:
                with open(os.path.join(STATIC, name), "rb") as f:
                    body = f.read()
                self.files["/" + name] = kind, body, '"%s"' % hashlib.sha256(body).hexdigest()[:20]
        self.files["/"] = self.files["/index.html"]

    def refresh(self):
        """Die Konfiguration gilt ohne Neustart. Ist sie fehlerhaft, bleibt die letzte gute in Kraft."""
        try:
            self.cfg, self.error = config.load(self.path), ""
        except config.ConfigError as e:
            self.error = str(e)
        return self.cfg

    # --- Anmeldung ---

    def _sign(self, until):
        text = "%d\n%s" % (until, self.cfg.web.password)   # ein neues Passwort beendet alle Anmeldungen
        return "%d.%s" % (until, hmac.new(self.secret.encode(), text.encode("utf-8"), hashlib.sha256).hexdigest())

    def login(self, password):
        self.refresh()
        with self.guessing:
            good = bool(self.cfg.web.password) and hmac.compare_digest(
                password.encode("utf-8", "replace"), self.cfg.web.password.encode("utf-8"))
            if not good:
                time.sleep(1)
                LOG.warning("Weboberfläche: falsches Passwort")
                raise Problem(403, "Das Passwort stimmt nicht.")
        return self._sign(int(time.time()) + SESSION_SECONDS)

    def known(self, session):
        until = session.partition(".")[0]
        return (bool(self.cfg.web.password) and re.fullmatch(r"[0-9]{1,12}", until) is not None
                and int(until) > time.time() and hmac.compare_digest(session.encode(), self._sign(int(until)).encode()))

    # --- Auskünfte ---

    def running(self):
        lock = engine.lock(self.state)
        if lock:
            lock.close()
        return not lock

    def overview(self):
        cfg, store = self.refresh(), self.store
        rows = store.outcomes(DAYS)
        real = [r for r in rows if (r[4] == "Probelauf") != cfg.active]   # nicht vermischen, was wäre und was war
        spam, ham = store.totals()
        accounts = []
        for account in cfg.accounts:
            last = store.get("ok:" + account.name)
            accounts.append({"name": account.name, "user": account.user, "ok": float(last) if last else None,
                             "wanted": store.wanted(account.name)})
        return {
            "version": __version__, "machine": socket.gethostname().partition(".")[0], "active": cfg.active,
            "running": self.running(), "error": self.error, "days": DAYS,
            "spam_from": cfg.spam_threshold, "unsure_from": cfg.unsure_threshold,
            "need": cfg.min_trained, "need_wanted": cfg.min_trained // 2,
            "learned": {"spam": spam, "ham": ham, "contacts": store.contact_count()}, "accounts": accounts,
            "total": len(real), "spam": sum(r[2] == "spam" for r in real),
            "open": sum(r[2] == "unsure" and r[3] is None for r in rows),
            "wrong": sum(r[2] != "unsure" and r[3] not in (None, r[2]) for r in rows),
            # Ändert sich dieser Wert, holt der Browser Punkte und Liste neu.
            "stamp": "%s %d %d" % (rows[-1][0] if rows else 0, spam, ham),
        }

    def dots(self):
        return [[id_, round(score, 4), label, truth] for id_, score, label, truth, _ in self.store.outcomes(DAYS)]

    def mails(self, query):
        kind, before = query.get("kind", "all"), query.get("before", "")
        if kind not in self.store.KINDS or not re.fullmatch(r"[0-9]{0,15}", before):
            raise Problem(400, "Unbekannte Auswahl.")
        return self.store.mails(kind, query.get("text", "")[:100], int(before) if before else None)

    def mail(self, id_):
        mail = self.store.mail(id_)
        if not mail:
            raise Problem(404, "Diese Entscheidung ist nicht mehr gespeichert.")
        mail["clues"] = [[describe(engine.clean(token)), p] for token, p in mail["clues"]]
        for private in ("key", "received"):
            del mail[private]
        return mail

    # --- Änderungen ---

    def correct(self, id_, spam):
        mail = self.store.mail(id_)
        if not mail:
            raise Problem(404, "Diese Entscheidung ist nicht mehr gespeichert.")
        cfg = self.refresh()
        account = next((a for a in cfg.accounts if a.name == mail["account"]), None)
        if not account:
            raise Problem(404, "Das Postfach %s steht nicht mehr in der Konfiguration." % mail["account"])
        box = None
        try:
            with self.moving:
                box = Mailbox(account)
                worker = engine.Filter(cfg, account, self.store).prepare(box)
                result = worker.correct(box, mail["key"], mail["received"], spam)
        except engine.ERRORS as e:
            LOG.warning("Weboberfläche: Mail %d nicht umsortiert: %s", id_, e)
            raise Problem(502, "Der Mailserver hat abgelehnt: %s" % e)
        finally:
            if box:
                box.close()
        self.store.fix(id_, "spam" if spam else "ham")
        LOG.info("Weboberfläche: Mail %d ist %s (%s)", id_, "Spam" if spam else "erwünscht", result)
        return {"result": result}

    def activate(self, active):
        try:
            config.set_active(self.path, active)
        except (config.ConfigError, OSError) as e:
            raise Problem(500, "Die Konfiguration ließ sich nicht ändern: %s" % e)
        LOG.info("Weboberfläche: %s", "Filter aktiviert" if active else "zurück in den Probelauf")
        return self.overview()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version, sys_version = "imap-spamfilter", ""
    timeout = 60

    def log_message(self, text, *args):
        LOG.debug("Weboberfläche: " + text, *args)

    def reply(self, status, body, kind="application/json; charset=utf-8", **headers):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode("utf-8", "replace")
        self.send_response(status)
        for name, value in dict(HEADERS, **{k.replace("_", "-"): v for k, v in headers.items()}).items():
            self.send_header(name, value)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def session(self):
        m = re.search(r"(?:^|;\s*)spamfilter=([0-9a-f.]{1,100})(?:;|$)", self.headers.get("Cookie", ""))
        return m.group(1) if m else ""

    def answer(self, work):
        try:
            self.reply(200, work())
        except Problem as e:
            self.reply(e.status, {"error": str(e)})
        except ConnectionError:
            self.close_connection = True
        except Exception:
            LOG.exception("Weboberfläche: unerwarteter Fehler")
            self.reply(500, {"error": "Unerwarteter Fehler, Einzelheiten stehen im Protokoll."})

    def do_GET(self):
        site, url = self.server.site, urlsplit(self.path)
        if url.path in site.files:
            kind, body, tag = site.files[url.path]
            fresh = self.headers.get("If-None-Match") == tag
            # Der Browser fragt jedes Mal nach, ob sich etwas geändert hat: Nach einem Update passt alles zusammen.
            return self.reply(304 if fresh else 200, b"" if fresh else body, kind, ETag=tag, Cache_Control="no-cache")
        if not url.path.startswith("/api/"):
            return self.reply(404, {"error": "Diese Seite gibt es nicht."})
        if not site.known(self.session()):
            return self.reply(401, {"error": "Bitte anmelden."})
        query = {k: v[0] for k, v in parse_qs(url.query).items()}
        one = re.fullmatch(r"/api/mails/([0-9]{1,15})", url.path)
        work = {"/api/overview": site.overview, "/api/dots": site.dots,
                "/api/mails": lambda: site.mails(query)}.get(url.path) or (one and (lambda: site.mail(int(one.group(1)))))
        return self.answer(work) if work else self.reply(404, {"error": "Diese Seite gibt es nicht."})

    def do_POST(self):
        site, length = self.server.site, self.headers.get("Content-Length", "")
        if not re.fullmatch(r"[0-9]{1,6}", length) or int(length) > MAX_BODY:
            self.close_connection = True
            return self.reply(413, {"error": "Die Anfrage ist zu groß."})
        body = self.rfile.read(int(length))
        # Fremde Seiten können kein JSON schicken, ohne dass der Browser vorher hier fragt, und das lehnt der Server ab.
        if self.headers.get("Content-Type", "").partition(";")[0].strip().lower() != "application/json":
            return self.reply(415, {"error": "Nur JSON."})
        try:
            data = json.loads(body.decode("utf-8"))
        except ValueError:
            data = None
        if not isinstance(data, dict):
            return self.reply(400, {"error": "Kein gültiges JSON."})
        if self.path == "/api/login":
            try:
                session = site.login(str(data.get("password", "")))
            except Problem as e:
                return self.reply(e.status, {"error": str(e)})
            return self.enter(session, SESSION_SECONDS)
        if not site.known(self.session()):
            return self.reply(401, {"error": "Bitte anmelden."})
        if self.path == "/api/logout":
            return self.enter("", 0)
        one = re.fullmatch(r"/api/mails/([0-9]{1,15})", self.path)
        if one and isinstance(data.get("spam"), bool):
            return self.answer(lambda: site.correct(int(one.group(1)), data["spam"]))
        if self.path == "/api/active" and isinstance(data.get("active"), bool):
            return self.answer(lambda: site.activate(data["active"]))
        return self.reply(400, {"error": "Unbekannte Anfrage."})

    def enter(self, session, seconds):
        secure = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
        self.reply(200, {}, Set_Cookie="spamfilter=%s; Max-Age=%d; Path=/; HttpOnly; SameSite=Strict%s"
                   % (session, seconds, secure))


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, site, listen, port):
        self.site, self.slots = site, threading.BoundedSemaphore(MAX_CLIENTS)
        self.address_family = socket.AF_INET6 if ":" in listen else socket.AF_INET
        super().__init__((listen, port), Handler)

    def server_bind(self):   # HTTPServer fragte hier das DNS nach dem eigenen Namen, das kann dauern
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]

    def process_request(self, request, client_address):
        if self.slots.acquire(blocking=False):
            super().process_request(request, client_address)
        else:
            self.shutdown_request(request)

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()

    def handle_error(self, request, client_address):
        LOG.debug("Weboberfläche: Verbindung abgebrochen", exc_info=True)


def serve(path, state, store, seconds=None):
    """Läuft bis SIGTERM/SIGINT oder seconds."""
    site = Site(path, state, store)
    web = site.cfg.web
    if not web.password:
        raise config.ConfigError("Für die Weboberfläche fehlt ein Passwort: in %s unter [web] password eintragen" % path)
    try:
        server = Server(site, web.listen, web.port)
    except OSError as e:
        reason = "der Port ist schon belegt" if e.errno == errno.EADDRINUSE else str(e)
        raise config.ConfigError("Weboberfläche startet nicht auf %s Port %d: %s" % (web.listen, web.port, reason))
    stop = engine.Stop().on_signals()
    threading.Thread(target=server.serve_forever, daemon=True).start()
    shown = "[%s]" % web.listen if ":" in web.listen else web.listen
    LOG.info("Weboberfläche: http://%s:%d/", {"0.0.0.0": socket.gethostname(), "[::]": socket.gethostname()}.get(shown, shown),
             web.port)
    stop.event.wait(seconds)
    server.shutdown()
    server.server_close()
    LOG.info("Weboberfläche beendet")
    return 0
