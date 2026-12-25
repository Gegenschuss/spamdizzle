"""Sagt Bescheid, wenn ein Postfach seit Stunden nicht geht, je Störung einmal, und wenn es wieder läuft.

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

from . import language, mascot
from .imapbox import Mailbox, MailboxError

LOG = logging.getLogger("spamdizzle")
AFTER = 3 * 3600   # Sekunden. Kürzere Aussetzer hat jeder Anbieter
TIMEOUT = 20
_SAFE = "/%@!$&'()*+,;=:~"


class AlarmError(Exception):
    """Die Nachricht kam nicht an, in Worten für die Weboberfläche"""


class Watch:
    """Wie lange geht ein Postfach schon nicht? Gezählt wird nur, solange der Rechner wach ist."""

    def __init__(self, store):
        self.store, self.since = store, {}
        try:
            self.told = set(json.loads(store.get("alarm") or "[]"))   # auch nach einem Neustart nicht noch einmal
        except (sqlite3.Error, ValueError):
            self.told = set()

    def look(self, workers):
        """-> (seit Stunden gestört und noch nicht gemeldet, gemeldet und inzwischen wieder in Ordnung)"""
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
        return down, up

    def tell(self, cfg, workers, down, up):
        for some, back in ((up, True), (down, False)):
            if not some:
                continue
            names = [w.account.name for w in some]
            # Kommt die Nachricht nicht an, fehlt vielleicht nur gerade das Netz, und danach geht alles wieder. Deshalb zählt
            # die Zeit von vorn. Eine Entwarnung wird nicht nachgereicht.
            for name in names:
                self.since.pop(name, None)
            try:
                to = send(cfg, workers, *message(cfg, self.store, some, back))
            except (AlarmError, OSError, MailboxError, imaplib.IMAP4.error) as e:
                LOG.warning("Nachricht über %s kam nicht an: %s", ", ".join(names), e)
                if not back:
                    continue
            else:
                LOG.info("Nachricht über %s geschickt: %s", ", ".join(names), to)
            self.told = self.told - set(names) if back else self.told | set(names)
            try:
                self.store.set("alarm", json.dumps(sorted(self.told)))
            except sqlite3.Error:   # etwa weil genau das die Störung ist: Platte voll
                pass


def _words(cfg):
    """In der Sprache der Oberfläche. Wählt die der Browser, dann in der des Wochenberichts oder des Terminals."""
    wanted = cfg.web.language if cfg.web.language != "auto" else next((a.report for a in cfg.accounts if a.report), "")
    return language.catalog(wanted or language.of_terminal())


def message(cfg, store, some, back=False):
    """-> (Titel, Text, Kennung)"""
    words, name = _words(cfg), mascot.load(store)["name"]

    def tell(funny, plain, *values):
        return words.fill(plain if cfg.web.serious else funny, values, name)
    if not some:
        title = tell("Dieter übt Alarm", "Probe von spamdizzle")
        text = [tell("Nur eine Probe. Klemmt ein Postfach länger als drei Stunden, klingt es genauso.",
                     "Das ist eine Probe. So meldet sich der Filter, wenn ein Postfach länger als drei Stunden nicht erreichbar ist.")]
    elif back:
        names = ", ".join(w.account.name for w in some)
        title = tell("Dieter frisst wieder: %s", "Wieder erreichbar: %s", names)
        text = [tell("Alles wieder im Lot, neue Mails werden wieder geprüft.", "Neue Mails werden dort wieder geprüft.")]
    else:
        title = (tell("Dieter kommt nicht mehr an „%s“", "Postfach „%s“ ist nicht erreichbar", some[0].account.name) if len(some) == 1 else
                 tell("Dieter kommt an %d Postfächer nicht mehr heran", "%d Postfächer sind nicht erreichbar", len(some)))
        text = [tell("Seit über %d Stunden geht hier nichts mehr:", "Seit über %d Stunden gestört:", AFTER // 3600) + "\n" +
                # Was der Mailserver selbst dazu sagt, bleibt weg, darin steht oft die Mailadresse.
                "\n".join("%s: %s" % (w.account.name, re.split(r"\s*: ", words.say(w.problem))[0]) for w in some),
                tell("Solange bleibt Spam dort liegen. Nachsehen und ändern lässt sich das in der Weboberfläche unter „Postfächer“.",
                     "Solange wird dort kein Spam aussortiert. Ändern lässt sich das in der Weboberfläche unter „Postfächer“.")]
    text.append(tell("Gemeldet von %s", "Gemeldet von %s", socket.gethostname()))
    # Zwei Maschinen bemerken dieselbe Störung: Daran erkennt die zweite, dass schon eine Mail da ist.
    what = " ".join(sorted(w.account.owner() for w in some)) + str(back) if some else secrets.token_hex(8)
    return title, "\n\n".join(text), "<alarm.%s.%s@spamdizzle.invalid>" % (datetime.date.today().strftime("%Y%m%d"), hashlib.sha256(what.encode()).hexdigest()[:12])


def send(cfg, workers, title, text, key):
    """-> wohin, in Worten"""
    if "://" in cfg.alert:
        push(cfg.alert, title, text)
        return urlsplit(cfg.alert).hostname
    if not any(w.account.name == cfg.alert for w in workers):
        raise AlarmError("Das Postfach dafür gibt es nicht mehr.")
    # Geht genau dieses nicht, tut es ein anderes, aber keines, das jemand anderem gehört.
    fit = [w.account for w in workers if w.healthy and (w.account.name == cfg.alert or not w.account.private)]
    if not fit:
        raise AlarmError("Gerade ist kein Postfach erreichbar, in das die Nachricht könnte.")
    account = next((a for a in fit if a.name == cfg.alert), fit[0])
    put(account, title, text, key)
    return account.name


def put(account, title, text, key):
    msg = email.message.EmailMessage(policy=email.policy.SMTP.clone(cte_type="7bit"))
    msg["From"] = email.headerregistry.Address("spamdizzle", "spamdizzle", "spamdizzle.invalid")
    if re.fullmatch(r"[\x21-\x7e]+@[\w.-]+", account.user, re.A):
        msg["To"] = account.user
    msg["Subject"] = title
    msg["Date"] = datetime.datetime.now(datetime.timezone.utc)
    msg["Message-ID"] = key
    msg["Auto-Submitted"] = "auto-generated"
    msg.set_content(text + "\n")
    there = "UNDELETED", "HEADER", "Message-ID", '"%s"' % key
    box = Mailbox(account)
    try:
        box.select(account.inbox, readonly=False)
        if not box.search(*there):
            box.put(account.inbox, msg.as_bytes())
            box.select(account.inbox, readonly=False)
            for uid in box.search(*there)[1:]:   # beide Maschinen im selben Moment: die erste bleibt
                box.drop(uid)
    finally:
        box.close()


def push(url, title, text):
    """Der Text als Inhalt, der Titel in der Kopfzeile. Umleitungen folgt der Filter nicht, die Adresse muss stimmen."""
    at = urlsplit(url)
    try:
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
    except ValueError:   # unmöglicher Port, unmöglicher Name
        raise AlarmError("Diese Adresse ist ungültig.") from None
    if not 200 <= status < 300:
        raise AlarmError("Die Adresse hat die Nachricht abgelehnt (Status %d)." % status)
