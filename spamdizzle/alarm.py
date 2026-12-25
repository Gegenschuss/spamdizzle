"""Sagt Bescheid, wenn ein Postfach seit Stunden nicht geht, je Störung einmal, und wenn es wieder läuft. Und bei einer Mailbombe.

Entweder als Mail, die der Filter selbst in ein anderes Postfach legt: Davon erfährt niemand außer dem eigenen Mailserver.
Oder als kurze Nachricht an eine Adresse, wie sie ntfy versteht, dann klingelt das Telefon.
"""

import datetime
import email.header
import email.headerregistry
import email.message
import email.policy
import hashlib
import http.client
import imaplib
import json
import logging
import re
import secrets
import socket
import sqlite3
import ssl
import time
from urllib.parse import quote, urlsplit

from . import flood, language, mascot
from .config import ConfigError
from .imapbox import Mailbox, MailboxError, when_received

LOG = logging.getLogger("spamdizzle")
AFTER = 3 * 3600   # Sekunden. Kürzere Aussetzer hat jeder Anbieter, und so weit liegen zwei gleiche Meldungen mindestens auseinander
TIMEOUT = 20
_SAFE = "/%@!$&'()*+,;=:~"


class AlarmError(Exception):
    """Die Nachricht kam nicht an, in Worten für die Weboberfläche"""


class Watch:
    """Wie lange geht ein Postfach schon nicht? Gezählt wird nur, solange der Rechner wach ist."""

    def __init__(self, store):
        self.store, self.since, self.flooded = store, {}, {}
        try:
            self.told = set(json.loads(store.get("alarm") or "[]"))   # auch nach einem Neustart nicht noch einmal
        except (sqlite3.Error, ValueError):
            self.told = set()

    def look(self, workers):
        """-> {"down": seit Stunden gestört und noch nicht gemeldet, "up": gemeldet und inzwischen wieder in Ordnung,
        "flood": in einer Mailflut, von der noch niemand weiß}"""
        now, down, up = time.monotonic(), [], []
        names = {w.account.name for w in workers}
        self.told &= names   # entfernt: Kommt ein Postfach unter diesem Namen wieder, fängt es von vorn an
        self.since = {name: at for name, at in self.since.items() if name in names}
        for worker in workers:
            name = worker.account.name
            if worker.healthy:
                self.since.pop(name, None)
                if name in self.told:
                    up.append(worker)
            elif worker.problem and now - self.since.setdefault(name, now) >= AFTER and name not in self.told:
                down.append(worker)
        return {"up": up, "down": down, "flood": [w for w in workers if self.untold(w.account.name)]}

    def untold(self, name):
        try:
            now = flood.last(self.store, name)
        except sqlite3.Error:   # darum kümmert sich schon der Dienst
            return None
        return now if now and not now["told"] and self.flooded.get(name) != now["from"] and time.time() - now["until"] < flood.SAME else None

    def tell(self, cfg, workers, news):
        for kind, some in news.items():
            if not some:
                continue
            names = [w.account.name for w in some]
            # Kommt die Nachricht nicht an, fehlt vielleicht nur gerade das Netz, und danach geht alles wieder. Deshalb zählt
            # die Zeit von vorn. Eine Entwarnung wird nicht nachgereicht.
            for name in names:
                self.since.pop(name, None)
            if kind == "flood":   # auch wenn gleich das Speichern misslingt: einmal reicht
                self.flooded.update({name: now["from"] for name in names for now in [self.untold(name)] if now})
            try:
                to = send(cfg, workers, *message(cfg, self.store, some, kind))
            except Exception as e:   # was auch immer: Sonst versuchte er es alle paar Sekunden wieder
                usual = isinstance(e, (AlarmError, ConfigError, OSError, MailboxError, imaplib.IMAP4.error))
                LOG.warning("Nachricht über %s kam nicht an: %s", ", ".join(names), e, exc_info=not usual)
                if kind == "down":
                    continue
            else:
                LOG.info("Nachricht über %s geschickt: %s", ", ".join(names), to)
            if kind != "flood":
                self.told = self.told - set(names) if kind == "up" else self.told | set(names)
            try:
                for name in names if kind == "flood" else ():   # auch wenn sie nicht ankam: Die Warnung steht ohnehin in der Weboberfläche
                    flood.told(self.store, name)
                self.store.set("alarm", json.dumps(sorted(self.told)))
            except sqlite3.Error:   # etwa weil genau das die Störung ist: Platte voll
                pass


def _words(cfg):
    """In der Sprache der Oberfläche. Wählt die der Browser, dann in der des Wochenberichts oder des Terminals."""
    wanted = cfg.web.language if cfg.web.language != "auto" else next((a.report for a in cfg.accounts if a.report), "")
    return language.catalog(wanted or language.of_terminal())


def message(cfg, store, some, kind="down"):
    """-> (Titel, Text, Kennung)"""
    words, name = _words(cfg), mascot.load(store)["name"]

    def tell(funny, plain, *values):
        return words.fill(plain if cfg.web.serious else funny, values, name)
    if not some:
        title = tell("Dieter übt Alarm", "Probe von spamdizzle")
        text = [tell("Nur eine Probe. Klemmt ein Postfach länger als drei Stunden, klingt es genauso.",
                     "Das ist eine Probe. So meldet sich der Filter, wenn ein Postfach länger als drei Stunden nicht erreichbar ist.")]
    elif kind == "flood":
        names = ", ".join(w.account.name for w in some)
        title = tell("Jemand will Dieter mästen: %s", "Mailflut: %s", names)
        text = [tell("Hier kommen gerade massenhaft Mails von Fremden an. So wollen Betrüger eine einzelne Mail verstecken.",
                     "Hier kommen gerade ungewöhnlich viele Mails von unbekannten Absendern an. Betrüger verstecken so oft eine einzelne Mail."),
                tell("Such nach einer Mail von Bank, Shop oder Anbieter, die etwas bestätigt, das du nicht veranlasst hast.",
                     "Such nach einer Mail von Bank, Shop oder Anbieter, die etwas bestätigt, das du nicht veranlasst hast.")]
    elif kind == "up":
        names = ", ".join(w.account.name for w in some)
        title = tell("Dieter frisst wieder: %s", "Wieder erreichbar: %s", names)
        text = [tell("Alles wieder im Lot, neue Mails werden wieder geprüft.", "Neue Mails werden dort wieder geprüft.")]
    else:
        title = (tell("Dieter kommt nicht mehr an „%s“", "Postfach „%s“ ist nicht erreichbar", some[0].account.name) if len(some) == 1 else
                 tell("Dieter kommt an %d Postfächer nicht mehr heran", "%d Postfächer sind nicht erreichbar", len(some)))
        text = [tell("Seit über %d Stunden geht hier nichts mehr:", "Seit über %d Stunden gestört:", AFTER // 3600) + "\n" +
                # Was der Mailserver selbst dazu sagt, bleibt weg, darin steht oft die Mailadresse.
                "\n".join("%s: %s" % (w.account.name, re.split(r"\s*: | \(", words.say(w.problem))[0]) for w in some),
                tell("Solange bleibt Spam dort liegen. Nachsehen und ändern lässt sich das in der Weboberfläche unter „Postfächer“.",
                     "Solange wird dort kein Spam aussortiert. Ändern lässt sich das in der Weboberfläche unter „Postfächer“.")]
    text.append(tell("Gemeldet von %s", "Gemeldet von %s", socket.gethostname()))
    # Zwei Maschinen bemerken dieselbe Störung: Daran erkennt die zweite, dass schon eine Mail da ist.
    what = " ".join(sorted(w.account.owner() for w in some)) + kind if some else secrets.token_hex(8)
    return title, "\n\n".join(text), "alarm.%s." % hashlib.sha256(what.encode()).hexdigest()[:12]


def send(cfg, workers, title, text, key):
    """-> wohin, in Worten"""
    if "://" in cfg.alert:
        push(cfg.alert, title, text)
        return urlsplit(cfg.alert).hostname
    if not any(w.account.name == cfg.alert for w in workers):
        raise AlarmError("Das Postfach dafür gibt es nicht mehr.")
    # Geht genau dieses nicht, tut es ein anderes, aber keines, in das jemand anderes sieht.
    fit = [w.account for w in workers if w.healthy and (w.account.name == cfg.alert or not (w.account.private or w.account.web_password))]
    if not fit:
        raise AlarmError("Gerade ist kein Postfach erreichbar, in das die Nachricht könnte.")
    account = next((a for a in fit if a.name == cfg.alert), fit[0])
    put(account, title, text, key)
    return account.name


def put(account, title, text, key):
    """Liegt dort schon dieselbe Nachricht aus den letzten Stunden, war die andere Maschine schneller"""
    msg = email.message.EmailMessage(policy=email.policy.SMTP.clone(cte_type="7bit"))
    msg["From"] = email.headerregistry.Address("spamdizzle", "spamdizzle", "spamdizzle.invalid")
    if re.fullmatch(r"[\x21-\x7e]+@[\w.-]+", account.user, re.A):
        msg["To"] = account.user
    msg["Subject"] = title
    msg["Date"] = datetime.datetime.now(datetime.timezone.utc)
    msg["Message-ID"] = "<%s%s@spamdizzle.invalid>" % (key, datetime.datetime.now().strftime("%Y%m%d%H%M%S"))
    msg["Auto-Submitted"] = "auto-generated"
    msg.set_content(text + "\n")
    box = Mailbox(account)

    def there():
        found = box.search("UNDELETED", "HEADER", "Message-ID", '"%s"' % key)
        return sorted(m.uid for m in box.fetch(found, "BODY.PEEK[HEADER.FIELDS (RECEIVED)]")
                      if not m.raw.strip() and time.time() - when_received(m.received) < AFTER)   # verschickt hat sie niemand: Sonst könnte jeder die Warnung unterdrücken
    try:
        box.select(account.inbox, readonly=False)
        if not there():
            box.put(account.inbox, msg.as_bytes())
            box.select(account.inbox, readonly=False)
            for uid in there()[1:]:   # beide Maschinen im selben Moment: die erste bleibt
                box.drop(uid)
    finally:
        box.close()


def push(url, title, text):
    """Der Text als Inhalt, der Titel in der Kopfzeile. Umleitungen folgt der Filter nicht, die Adresse muss stimmen."""
    try:
        at = urlsplit(url)
        if at.scheme == "https":
            line = http.client.HTTPSConnection(at.hostname, at.port, timeout=TIMEOUT, context=ssl.create_default_context())
        else:
            line = http.client.HTTPConnection(at.hostname, at.port, timeout=TIMEOUT)
        try:
            line.request("POST", quote(at.path or "/", safe=_SAFE) + ("?" + quote(at.query, safe=_SAFE + "?") if at.query else ""), text.encode("utf-8"), {
                "Title": email.header.Header(title, "utf-8", maxlinelen=10_000).encode(), "Content-Type": "text/plain; charset=utf-8", "User-Agent": "spamdizzle"})
            status = line.getresponse().status
        finally:
            line.close()
    except http.client.HTTPException as e:
        if isinstance(e, OSError):   # abgerissen
            raise
        raise AlarmError("Unter dieser Adresse antwortet nichts Brauchbares.") from None
    except ValueError as e:   # unmöglicher Port, unmöglicher Name
        if isinstance(e, OSError):   # ein Zertifikat, dem nicht zu trauen ist, zählt in Python zu beidem
            raise
        raise AlarmError("Diese Adresse ist ungültig.") from None
    if not 200 <= status < 300:
        raise AlarmError("Die Adresse hat die Nachricht abgelehnt (Status %d)." % status)
