"""Adressbücher über CardDAV abonnieren: Wer darin steht, gilt als bekannter Kontakt.

Nur lesend, einmal am Tag. Behalten werden allein die Mailadressen, weder Namen noch sonst etwas.
"""

import base64
import http.client
import ipaddress
import logging
import re
import sqlite3
import ssl
import time
import xml.etree.ElementTree as ElementTree
from urllib.parse import quote, urljoin, urlsplit

from . import tokenizer
from .config import ConfigError

LOG = logging.getLogger("spamdizzle")
SYNC_SECONDS = 86400
RETRY_SECONDS = 3600    # nach einer Störung
TIMEOUT = 30
MAX_BYTES = 64 * 2**20   # je Antwort, Karten können Fotos enthalten
BATCH = 50               # Karten je Anfrage
DAV, CARD = "{DAV:}", "{urn:ietf:params:xml:ns:carddav}"

_ASK = ('<?xml version="1.0" encoding="utf-8"?><D:propfind xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:carddav"><D:prop>'
        "<D:resourcetype/><D:getetag/><D:current-user-principal/><C:addressbook-home-set/></D:prop></D:propfind>")
_CARDS = ('<?xml version="1.0" encoding="utf-8"?><C:addressbook-multiget xmlns:D="DAV:" '
          'xmlns:C="urn:ietf:params:xml:ns:carddav"><D:prop><C:address-data/></D:prop>%s</C:addressbook-multiget>')


class BookError(Exception):
    def __init__(self, text, status=0):
        super().__init__(text)
        self.status = status


ERRORS = (BookError, ConfigError, OSError, sqlite3.Error)


def local(host):
    try:
        return host == "localhost" or ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def _site(host):
    """Bis hierhin gehört ein Server zum selben Anbieter: Umleitungen darüber hinaus bekämen sonst das Passwort."""
    try:
        return str(ipaddress.ip_address(host))
    except ValueError:
        return tokenizer.base_domain(host)


class Client:
    def __init__(self, book):
        self.site = _site(urlsplit(book.url).hostname or "")
        self.login = "Basic " + base64.b64encode(("%s:%s" % (book.user, book.secret())).encode("utf-8")).decode("ascii")
        self.context = ssl.create_default_context(cafile=book.ca_file or None)

    def ask(self, method, url, body, depth):
        """-> (Adresse nach allen Umleitungen, [(adresse, eigenschaften)])"""
        try:
            return self._ask(method, url, body, depth)
        except ValueError as e:   # unmöglicher Port, unmöglicher Name
            if isinstance(e, OSError):   # ein Zertifikat, dem nicht zu trauen ist, zählt in Python zu beidem
                raise
            raise BookError("Diese Adresse ist ungültig.") from None
        except http.client.HTTPException as e:
            if isinstance(e, OSError):   # abgerissen
                raise
            raise BookError("Die Antwort des Servers ist unverständlich.") from None

    def _ask(self, method, url, body, depth):
        for _ in range(6):
            at = urlsplit(url)
            host = at.hostname or ""
            if _site(host) != self.site or not (at.scheme == "https" or at.scheme == "http" and local(host)):
                raise BookError("Der Server leitet an eine fremde oder unverschlüsselte Adresse weiter: %s" % host[:100])
            if at.scheme == "https":
                line = http.client.HTTPSConnection(host, at.port, timeout=TIMEOUT, context=self.context)
            else:
                line = http.client.HTTPConnection(host, at.port, timeout=TIMEOUT)
            try:
                target = quote(at.path or "/", safe="/%@!$&'()*+,;=:~") + ("?" + at.query if at.query else "")
                line.request(method, target, body.encode("utf-8"), {
                    "Authorization": self.login, "Depth": depth, "Content-Type": "application/xml; charset=utf-8",
                    "User-Agent": "spamdizzle", "Accept-Encoding": "identity"})
                answer = line.getresponse()
                if answer.status in (301, 302, 303, 307, 308) and answer.getheader("Location"):
                    url = urljoin(url, answer.getheader("Location"))
                    continue
                if answer.status in (401, 403):
                    raise BookError("Anmeldung abgelehnt. Stimmen Benutzer und Passwort? Manche Anbieter, etwa iCloud, "
                                    "verlangen ein app-spezifisches Passwort.", answer.status)
                if answer.status != 207:
                    raise BookError("Unter dieser Adresse antwortet kein Adressbuch (Status %d)." % answer.status, answer.status)
                data = answer.read(MAX_BYTES + 1)
            finally:
                line.close()
            if len(data) > MAX_BYTES:
                raise BookError("Die Antwort des Servers ist zu groß.")
            return url, _parse(data)
        raise BookError("Der Server leitet im Kreis weiter.")


def _parse(data):
    try:
        text = data.decode("utf-8")
        if re.search(r"<!(DOCTYPE|ENTITY)", text):   # braucht hier niemand, außer um den Speicher zu sprengen
            raise ValueError
        root = ElementTree.fromstring(text)
    except (ValueError, ElementTree.ParseError):
        raise BookError("Die Antwort des Servers ist unverständlich.") from None
    out = []
    for item in root.findall(DAV + "response"):
        props = {p.tag: p for block in item.findall(DAV + "propstat") if " 200" in (block.findtext(DAV + "status") or " 200")
                 for prop in block.findall(DAV + "prop") for p in prop}
        out.append(((item.findtext(DAV + "href") or "").strip(), props))
    return out


def _is_book(props):
    kind = props.get(DAV + "resourcetype")
    return kind is not None and kind.find(CARD + "addressbook") is not None


def _link(props, name):
    return ((props[name].findtext(DAV + "href") if name in props else "") or "").strip()


def _find(client, url):
    """Die Adressen aller Adressbücher. Es genügt die des Servers, den Rest verrät er selbst (RFC 6764)."""
    for start in (url, urljoin(url, "/.well-known/carddav")):
        try:
            at, answers = client.ask("PROPFIND", start, _ASK, "0")
        except BookError as e:
            if e.status in (0, 401, 403) or start != url:
                raise
            continue
        props = answers[0][1] if answers else {}
        if _is_book(props):
            return [at]
        home, person = _link(props, CARD + "addressbook-home-set"), _link(props, DAV + "current-user-principal")
        if not home and person:
            at, answers = client.ask("PROPFIND", urljoin(at, person), _ASK, "0")
            home = _link(answers[0][1], CARD + "addressbook-home-set") if answers else ""
        if home:
            at, answers = client.ask("PROPFIND", urljoin(at, home), _ASK, "1")
            found = [urljoin(at, href) for href, props in answers if _is_book(props)]
            if found:
                return found
    raise BookError("Unter dieser Adresse ist kein Adressbuch zu finden.")


def emails(card):
    """Alle Mailadressen einer vCard, klein geschrieben"""
    card = re.sub(r"\r?\n[ \t]", "", card)   # lange Zeilen sind umbrochen
    out = set()
    for value in re.findall(r'(?im)^(?:[\w-]+\.)?EMAIL(?:;(?:"[^"\r\n]*"|[^":\r\n])*)?:([^\r\n]*)', card):
        value = re.sub(r"(?i)^mailto:", "", value.strip()).replace("\\", "").lower()
        if re.fullmatch(r"[^\s@,;<>]+@[^\s@,;<>]+", value):
            out.add(value)
    return out


def fetch(book):
    """Holt alle Mailadressen eines Abos"""
    try:
        return _collect(Client(book), book.url)
    except ValueError as e:   # auch UnicodeError: aus dem, was der Server nennt, wird keine Adresse
        if isinstance(e, OSError):   # das Zertifikat
            raise
        raise BookError("Der Server nennt eine unbrauchbare Adresse.") from None


def _collect(client, start):
    out = set()
    for url in _find(client, start):
        at, answers = client.ask("PROPFIND", url, _ASK, "1")
        cards = [href for href, props in answers if href and not (
            DAV + "resourcetype" in props and props[DAV + "resourcetype"].find(DAV + "collection") is not None)]
        for i in range(0, len(cards), BATCH):
            wanted = "".join("<D:href>%s</D:href>" % h.replace("&", "&amp;").replace("<", "&lt;") for h in cards[i:i + BATCH])
            for _, props in client.ask("REPORT", at, _CARDS % wanted, "0")[1]:
                if CARD + "address-data" in props:
                    out |= emails(props[CARD + "address-data"].text or "")
    return out


def sync(store, book, describe=str):
    """Gleicht ein Abo ab. Bei einer Störung gelten die bisherigen Adressen weiter. -> Störung in Worten oder leer"""
    try:
        found = fetch(book)
        if not found and store.book_count(book.name):
            raise BookError("Das Adressbuch ist plötzlich leer, es gilt weiter der bisherige Stand.")
    except ERRORS as e:
        problem = describe(e)
        if problem != (store.books().get(book.name) or {}).get("problem"):
            LOG.warning("Adressbuch %s: %s", book.name, BookError(problem))
        store.set_book(book.name, book.source(), None, problem)
        return problem
    store.set_book(book.name, book.source(), found, "")
    LOG.info("Adressbuch %s: %d Adressen", book.name, len(found))
    return ""


def due(cfg, store):
    """Abos, die an der Reihe sind. Was nicht mehr in der Konfiguration steht, wird vergessen."""
    known, now = store.books(), time.time()
    for name in set(known) - {b.name for b in cfg.books}:
        store.drop_book(name)
    out = []
    for book in cfg.books:
        state = known.get(book.name)
        pause = RETRY_SECONDS if state and state["problem"] else SYNC_SECONDS
        if not state or state["source"] != book.source() or not 0 <= now - state["tried"] < pause:
            out.append(book)
    return out
