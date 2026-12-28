"""Dünne Schicht über imaplib: Ordnersuche, Teilabruf, Markieren, Verschieben, IDLE."""

import base64
import datetime
import imaplib
import re
import select
import socket
import ssl
import time
import unicodedata
from dataclasses import dataclass

from .config import trust

# imaplib bricht sonst bei Suchergebnissen aus sehr großen Ordnern ab.
imaplib._MAXLINE = max(imaplib._MAXLINE, 20_000_000)

TIMEOUT = 90
PATIENCE = 20   # so lange, wenn jemand davor sitzt und wartet
_MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
_SHORT = re.compile(rb'BODY\[[^\]]*\](?:<\d+>)? (?:NIL|"((?:\\.|[^"\\])*)")', re.S)   # Leeres und Kurzes kommt auch ohne Längenangabe
_LIST = re.compile(rb'\((?P<flags>[^)]*)\) (?:"(?:\\.|[^"])*"|NIL) (?P<name>.*)', re.S)

# NAMESPACE (("" "/")) (("Other Users/" "/")) NIL: eigene, fremde und gemeinsame Ordner
_NAMESPACES = re.compile(rb'NIL|\((?:\s*\((?:"(?:[^"\\]|\\.)*"|[^()"])*(?:\([^()]*\)[^()"]*)*\))+\s*\)', re.I)
_PREFIX = re.compile(rb'\(\s*"((?:[^"\\]|\\.)*)"\s+(?:"|NIL)', re.I)
# Nennt der Server den Zweck seiner Ordner nicht, bleiben nur die üblichen Namen, in allen Sprachen der Oberfläche
_SPECIAL = {
    "junk": (rb"\junk", ("junk", "spam", "junk e-mail", "junk-e-mail", "junk email", "spamverdacht", "bulk mail", "bulk",
                         "unerwünscht", "unerwünschte werbung", "correo no deseado", "correo basura", "no deseado",
                         "courrier indésirable", "indésirables", "indésirable", "pourriel", "pourriels", "lixo eletrônico",
                         "lixo eletrónico", "lixo electrónico")),
    "sent": (rb"\sent", ("sent", "sent items", "sent messages", "sent mail", "gesendet", "gesendete objekte",
                         "gesendete elemente", "gesendete nachrichten", "enviados", "elementos enviados", "mensajes enviados",
                         "correo enviado", "envoyés", "éléments envoyés", "messages envoyés", "courrier envoyé", "itens enviados",
                         "mensagens enviadas", "enviadas")),
    "archive": (rb"\archive", ("archive", "archiv", "archives", "archivo", "archivados", "arquivo", "arquivados")),
    "trash": (rb"\trash", ("trash", "papierkorb", "deleted items", "deleted messages", "gelöscht", "gelöschte objekte",
                           "gelöschte elemente", "papelera", "elementos eliminados", "eliminados", "corbeille",
                           "éléments supprimés", "messages supprimés", "lixeira", "lixo", "itens excluídos", "itens eliminados")),
    "drafts": (rb"\drafts", ("drafts", "entwürfe", "borradores", "brouillons", "rascunhos")),
}


class MailboxError(Exception):
    pass


class LoginError(MailboxError):
    pass


@dataclass
class Message:
    uid: int
    received: str
    raw: bytes
    state: tuple = (None, None)   # (Flags, MODSEQ) beim Laden, falls mit angefordert


def encode_folder(name):
    """Ordnername -> modifiziertes UTF-7 (RFC 3501, 5.1.3)."""
    out, buffer = [], []

    def flush():
        if buffer:
            data = base64.b64encode("".join(buffer).encode("utf-16-be")).rstrip(b"=").replace(b"/", b",")
            out.append("&" + data.decode("ascii") + "-")
            buffer.clear()

    for c in name:
        if " " <= c <= "~":
            flush()
            out.append("&-" if c == "&" else c)
        else:
            buffer.append(c)
    flush()
    return "".join(out)


def decode_folder(name):
    def repl(m):
        if not m.group(1):
            return "&"
        data = m.group(1).replace(",", "/")
        try:
            return base64.b64decode(data + "=" * (-len(data) % 4)).decode("utf-16-be")
        except ValueError:
            return m.group(0)
    return re.sub(r"&([A-Za-z0-9+,]*)-", repl, name)


def _quote(name):
    return '"' + encode_folder(name).replace("\\", "\\\\").replace('"', '\\"') + '"'


def imap_day(d):
    return "%d-%s-%d" % (d.day, _MONTHS[d.month - 1], d.year)


def imap_date(days_ago):
    return imap_day(datetime.date.today() - datetime.timedelta(days=days_ago))


def when_received(received):
    """Wann der Server die Mail bekam (INTERNALDATE), als Zeitstempel"""
    when = imaplib.Internaldate2tuple(b'INTERNALDATE "%s"' % received.encode("ascii", "replace"))
    try:
        return time.mktime(when) if when else time.time()
    except (OverflowError, ValueError):   # etwa aus dem Jahr 1
        return 0.0


def _number(raw):
    """Eine Zahl des Servers, nach RFC 3501 höchstens 32 Bit lang"""
    if not re.fullmatch(rb"[0-9]{1,10}", raw):
        raise MailboxError("Der Server antwortet Unverständliches: %s" % raw[:40].decode("ascii", "replace"))
    return int(raw)


def _ranges(uids):
    """[1,2,3,7] -> '1:3,7' (kurze Befehle, auch bei vielen Nachrichten)"""
    out, uids = [], sorted(uids)
    start = prev = uids[0]
    for u in uids[1:] + [None]:
        if u is not None and u == prev + 1:
            prev = u
            continue
        out.append(str(start) if start == prev else "%d:%d" % (start, prev))
        start = prev = u
    return ",".join(out)


def _numbers(text, most):
    """b'1:3,7' -> [1, 2, 3, 7], bei mehr als most Nummern leer: So viele waren gar nicht gefragt."""
    out = []
    for part in text.split(b","):
        low, high = sorted((int(n) for n in (part.split(b":") * 2)[:2]))
        if high - low >= most - len(out):
            return []
        out += range(low, high + 1)
    return out


def _known(host):
    """Einen Namen wie imap..example.de weist Python mit einem Fehler ab, der nicht nach Netzwerk aussieht"""
    try:
        host.encode("idna")
    except UnicodeError:
        raise socket.gaierror("kein Servername: %r" % host) from None


def reach(account):
    """Meldet sich dort überhaupt jemand? Mit falschem Port oder falscher Verschlüsselung schweigen manche Server nur."""
    _known(account.host)
    with socket.create_connection((account.host, account.port), PATIENCE) as line:
        if account.security == "ssl":
            with trust(account.ca_file).wrap_socket(line, server_hostname=account.host) as line:
                line.recv(1)
        else:
            line.recv(1)   # auch unverschlüsselt grüßt der Server von sich aus


class _Counting:
    """Zählt mit, wie viele Mails im offenen Ordner liegen. imaplib merkt sich Meldungen nur nach Art, nicht in ihrer Reihenfolge."""
    count, stirred = 0, False   # stirred: Seit das zuletzt gelöscht wurde, kam oder ging etwas, oder es wurde ein Ordner geöffnet

    def _append_untagged(self, typ, dat):
        self.tally(typ, dat)
        super()._append_untagged(typ, dat)

    def tally(self, typ, dat):
        before = self.count
        if typ == "EXPUNGE":
            self.count -= 1
        elif typ == "EXISTS" and re.fullmatch(rb"[0-9]{1,10}", dat):   # manche nennen die Anzahl bei jedem Befehl
            self.count = int(dat)
        self.stirred = self.stirred or self.count != before


class _Plain(_Counting, imaplib.IMAP4):
    pass


class _Secure(_Counting, imaplib.IMAP4_SSL):
    pass


class Mailbox:
    folder = None

    def __init__(self, account):
        _known(account.host)
        self.account = account
        self.taken = {}   # Ordner -> so viele Mails hat der Filter selbst von dort weggenommen, seit zuletzt danach gefragt wurde
        self.readonly = True
        self.validity = 0
        self.can_mark = False
        context = trust(account.ca_file)
        socket.setdefaulttimeout(TIMEOUT)  # IMAP4_SSL(timeout=) gibt es erst ab Python 3.9
        if account.security == "ssl":
            self.imap = _Secure(account.host, account.port, ssl_context=context)
        else:
            self.imap = _Plain(account.host, account.port)
        try:
            if account.security != "ssl":
                self.imap.starttls(context)
            self._login()
            # Viele Server nennen MOVE und IDLE erst nach der Anmeldung.
            data = self._ok(self.imap.capability(), "CAPABILITY")
            self.caps = set(b" ".join(data).decode("ascii", "replace").upper().split())
        except BaseException:
            self.close()
            raise

    def _login(self):
        user, password = self.account.user, self.account.secret()
        try:
            if user.isascii() and password.isascii():
                # imaplib setzt nur das Passwort in Anführungszeichen
                self.imap.login('"' + user.replace("\\", "\\\\").replace('"', '\\"') + '"', password)
            else:  # LOGIN kann keine Umlaute, AUTHENTICATE PLAIN schon
                blob = ("\0%s\0%s" % (user, password)).encode("utf-8")
                self.imap.authenticate("PLAIN", lambda _: blob)
        except imaplib.IMAP4.abort:
            raise
        except imaplib.IMAP4.error as e:
            text = e.args[0] if e.args else ""   # imaplib reicht die Antwort des Servers als bytes durch
            text = text.decode("utf-8", "replace") if isinstance(text, bytes) else str(text)
            if re.search(r"UNAVAILABLE|INUSE|LIMIT|SERVERBUG|too many|try again|BYE", text, re.I):
                raise MailboxError("Server nimmt gerade keine Anmeldung an: %s" % text) from None
            raise LoginError("Anmeldung abgelehnt. Stimmen Benutzer und Passwort? (%s)" % text) from None

    def cut(self):
        """Von einem anderen Thread aus: beendet jedes Warten auf den Server. Der Rest räumt sich dort selbst auf."""
        try:
            socket.socket.shutdown(self.imap.sock, socket.SHUT_RDWR)   # an TLS vorbei, das gehört dem anderen Thread
        except (OSError, AttributeError, TypeError):
            pass

    def close(self):
        try:
            self.imap.logout()
        except Exception:
            try:
                self.imap.shutdown()
            except Exception:
                pass

    @staticmethod
    def _ok(result, what):
        status, data = result
        if status != "OK":
            text = b" ".join(d for d in data if isinstance(d, bytes)).decode("utf-8", "replace")
            raise MailboxError("%s: %s" % (what, text or status))
        return [d for d in data if d is not None]

    # --- Ordner ---

    def folders(self):
        """[(attribute, name)]"""
        out = []
        for item in self._ok(self.imap.list(), "LIST"):
            literal = None
            if isinstance(item, tuple):   # Name als Literal übertragen
                item, literal = item
            m = _LIST.match(item)
            if not m:
                continue
            if literal is not None:
                name = literal
            else:
                name = m.group("name").strip()
                if name[:1] == b'"':
                    name = re.sub(rb"\\(.)", rb"\1", name[1:-1])
            out.append((m.group("flags").lower().split(), decode_folder(name.decode("utf-8", "replace"))))
        return out

    def own_folders(self, folders):
        """Ohne Ordner anderer Nutzer und Freigaben (RFC 2342): dort hat der Filter von sich aus nichts zu suchen."""
        if "NAMESPACE" not in self.caps:
            return folders
        try:
            groups = _NAMESPACES.findall(b" ".join(self._ok(self.imap.namespace(), "NAMESPACE")))
        except imaplib.IMAP4.abort:
            raise
        except (MailboxError, imaplib.IMAP4.error, TypeError):
            return folders
        own, other = ([decode_folder(re.sub(rb"\\(.)", rb"\1", p).decode("utf-8", "replace"))
                       for group in part for p in _PREFIX.findall(group)] for part in (groups[:1], groups[1:]))
        other = tuple(p for p in other if p and p not in own)
        return [f for f in folders if not f[1].startswith(other)] if other else folders

    def beside(self, folder, name):
        """Wie ein neuer Ordner heißen muss, damit er neben folder liegt: Manche Server wollen alles unterhalb von INBOX."""
        return folder[:6] + name if re.match(r"INBOX[/.\\]", folder, re.I) else name

    def create(self, folder):
        status, data = self.imap.create(_quote(folder))
        if status != "OK" and not re.search(rb"exist", data[-1] or b"", re.I):   # die andere Maschine war schneller
            self._ok((status, data), "Ordner %s anlegen" % folder)
        self.imap.subscribe(_quote(folder))   # sonst zeigen ihn manche Mailprogramme nicht. Klappt es nicht, ist das kein Fehler

    def find_special(self, kind, folders):
        """folders ohne fremde Postfächer (own_folders). Bei mehreren gewinnt der oberste."""
        flag, names = _SPECIAL[kind]
        usable = sorted(((flags, name) for flags, name in folders if rb"\noselect" not in flags),
                        key=lambda f: len(re.findall(r"[/.]", f[1])))
        for flags, name in usable:
            if flag in flags:
                return name
        for wanted in names:
            for _, name in usable:
                if unicodedata.normalize("NFC", re.split(r"[/.]", name)[-1]).lower() == wanted:
                    return name
        return None

    def select(self, folder, readonly=True):
        data = self._ok(self.imap.select(_quote(folder), readonly), "Ordner %s" % folder)
        self.folder, self.readonly = folder, readonly
        validity = self.imap.untagged_responses.get("UIDVALIDITY") or [b"0"]
        self.validity = _number(validity[-1] or b"0")
        permanent = b" ".join(x for x in self.imap.untagged_responses.get("PERMANENTFLAGS", []) if x)
        self.can_mark = rb"\*" in permanent
        self.imap.count = _number(data[-1] or b"0") if data else 0   # davor kann noch eine Meldung zum vorigen Ordner stehen
        self.imap.stirred = True
        return self.imap.count

    def survey(self, first):
        """Was im offenen Ordner ab der UID first liegt, und wie viele Mails es dort insgesamt sind. Beides muss zusammenpassen:
        Kommt oder geht gerade etwas, wird noch einmal gefragt."""
        for _ in range(3):
            self.imap.stirred = False
            count, uids = self.imap.count, self.search("UID", "%d:*" % first)
            if not self.imap.stirred:
                break
        return [u for u in uids if u >= first], count   # n:* nennt immer auch die letzte Mail

    def next_uid(self):
        """Welche UID die nächste neue Mail im eben geöffneten Ordner bekommt"""
        told = self.imap.untagged_responses.get("UIDNEXT") or [b""]
        return _number(told[-1]) or 1 if told[-1] else max(self.search("ALL"), default=0) + 1

    # --- Nachrichten ---

    def search(self, *criteria):
        data = self._ok(self.imap.uid("SEARCH", *criteria), "SEARCH")
        return sorted({_number(x) for part in data for x in part.split()})

    def fetch(self, uids, item, size=0):
        """Liefert Messages. item z. B. 'BODY.PEEK[]' (setzt kein Gelesen-Flag)."""
        if not uids:
            return
        partial = "<0.%d>" % size if size else ""

        def get(what):
            return self._ok(self.imap.uid("FETCH", _ranges(uids), "(UID INTERNALDATE %s%s)" % (what, partial)), "FETCH")
        plain = item.replace("FLAGS MODSEQ ", "")
        try:
            data = get(item if "CONDSTORE" in self.caps else plain)
        except imaplib.IMAP4.abort:
            raise
        except imaplib.IMAP4.error:
            if plain == item or "CONDSTORE" not in self.caps:
                raise
            # CONDSTORE angeboten, aber dieser Ordner führt kein MODSEQ (RFC 7162, 3.1.2.2)
            data = get(plain)
            self.caps.discard("CONDSTORE")
        wanted, current = set(uids), None
        records = []
        for part in data:
            if isinstance(part, tuple):
                current = [part[0], part[1]]
                records.append(current)
            elif re.match(rb"\d+ \(", part):
                short = _SHORT.search(part)
                if short:
                    records.append([part[:short.start()] + part[short.end():], re.sub(rb"\\(.)", rb"\1", short.group(1) or b"")])
            elif current is not None:
                current[0] += b" " + part   # Angaben, die der Server hinter dem Text liefert
        for meta, raw in records:
            uid = re.search(rb"\bUID (\d+)", meta)
            received = re.search(rb'INTERNALDATE "([^"]*)"', meta)
            if uid and int(uid.group(1)) in wanted:
                yield Message(int(uid.group(1)), received.group(1).decode("ascii", "replace") if received else "", raw,
                              self._state([meta], int(uid.group(1))))

    def mark(self, uids, add="", remove=""):
        if uids and self.can_mark:
            for sign, keyword in (("+", add), ("-", remove)):   # nie kurz ohne jede Markierung dastehen
                if keyword:
                    self._ok(self.imap.uid("STORE", _ranges(uids), sign + "FLAGS.SILENT", "(%s)" % keyword), "STORE")

    def claim(self, uid, keyword, others, state=(None, None)):
        """Reserviert eine Mail, indem sie die Markierung setzt. False: die andere Maschine war schneller.

        MOVE allein genügt nicht: verschieben zwei Verbindungen dieselbe Mail gleichzeitig, kopieren
        manche Server (z. B. Dovecot) sie zweimal. Bedingtes Setzen (CONDSTORE, RFC 7162) verhindert das.
        Ohne CONDSTORE bleibt ein kurzes Zeitfenster; schlimmstenfalls liegt ein Spam dann doppelt.
        In seltenen Fällen verlieren beide; die liegengebliebene Reservierung löst der Ablauf später.

        state ist der Stand vom Laden der Mail und erspart die Rückfrage. Dass er veraltet sein kann, macht
        nichts: hat sich seitdem etwas geändert, lehnt der Server ab und es wird frisch nachgesehen.
        """
        taken = {k.lower().encode("ascii") for k in others}
        atomic = "CONDSTORE" in self.caps
        flags, modseq = state
        early = atomic and flags is not None and bool(modseq)
        for _ in range(5):
            if not early:
                flags, modseq = self._look(uid, atomic)
            if flags is None or taken & flags:
                return False
            if not atomic or not modseq:
                self.mark([uid], add=keyword)
                return True
            self.imap.response("MODIFIED")
            self.imap.response("FETCH")
            # Bedingung und Befehl als eine Angabe: Neuere Fassungen von imaplib (gesehen in Python 3.14.11) nehmen bei STORE genau drei
            data = self._ok(self.imap.uid("STORE", str(uid), "(UNCHANGEDSINCE %d) +FLAGS.SILENT" % modseq, "(%s)" % keyword), "STORE")
            if self.imap.response("MODIFIED")[1] == [None]:
                # Dovecot lässt bei weniger als einer Millisekunde Abstand beide gewinnen, meldet dem
                # Zweiten aber trotz .SILENT die fremde Änderung: die Markierung war also schon da.
                reported = self._state(data, uid)
                if early and reported == (None, None):   # keine Bestätigung: gibt es die Mail überhaupt noch?
                    return self._look(uid, atomic)[0] is not None
                return keyword.lower().encode("ascii") not in (reported[0] or ())
            # Etwas hat sich inzwischen geändert (vielleicht nur "gelesen"): noch einmal nachsehen.
            early = False
        return False

    def _look(self, uid, atomic):
        self.imap.response("FETCH")
        return self._state(self._ok(self.imap.uid("FETCH", str(uid), "(FLAGS MODSEQ)" if atomic else "(FLAGS)"),
                                    "FETCH"), uid)

    @staticmethod
    def _state(data, uid):
        """Jüngster gemeldeter Stand einer Nachricht: (Flags in Kleinbuchstaben oder None, MODSEQ)"""
        flags = modseq = None
        for line in data:
            if isinstance(line, bytes) and re.search(rb"\bUID %d\b" % uid, line):
                m = re.search(rb"FLAGS \(([^)]*)\)", line)
                flags = set(m.group(1).lower().split()) if m else flags
                m = re.search(rb"MODSEQ \((\d+)\)", line)
                modseq = int(m.group(1)) if m else modseq
        return flags, modseq

    def move(self, uid, target):
        """Verschiebt. -> (uidvalidity, uid) am Ziel, (0, 0) wenn der Server das nicht verrät, oder
        None, wenn die Mail schon weg war (z. B. war die andere Maschine schneller)."""
        self.imap.response("COPYUID")
        self.imap.response("EXPUNGE")
        if "MOVE" in self.caps:
            self._ok(self.imap.uid("MOVE", str(uid), _quote(target)), "MOVE")
        else:
            if not self.search("UID", str(uid), "UNDELETED"):
                return None
            self._ok(self.imap.uid("COPY", str(uid), _quote(target)), "COPY")
            self._ok(self.imap.uid("STORE", str(uid), "+FLAGS.SILENT", r"(\Deleted)"), "STORE")
            self._expunge(uid)
        removed = self.imap.response("EXPUNGE")[1] != [None]
        copied = re.fullmatch(rb"(\d{1,10}) \d+ (\d{1,10})", self.imap.response("COPYUID")[1][-1] or b"")
        # COPYUID ist nur empfohlen (RFC 4315). Hat der Server dabei etwas entfernt, war die Mail noch da.
        gone = not copied and "MOVE" in self.caps and "UIDPLUS" in self.caps and not removed
        self._took(removed or not gone and "UIDPLUS" in self.caps)
        return (int(copied.group(1)), int(copied.group(2))) if copied else None if gone else (0, 0)

    def _took(self, number):
        self.taken[self.folder] = self.taken.get(self.folder, 0) + int(number)

    def move_all(self, uids, target):
        """Verschiebt mehrere mit einem Befehl. Manche Server lesen für jeden Befehl den ganzen Ordner neu ein: Bei 60.000 Mails
        dauerte das einzeln eine Sekunde je Mail, gemeinsam ein Zwanzigstel davon. -> {uid: Ergebnis wie bei move},
        leer, wenn der Server das nicht sicher kann"""
        if not {"MOVE", "UIDPLUS"} <= self.caps:
            return {}
        self.imap.response("COPYUID")
        self.imap.response("EXPUNGE")
        self._ok(self.imap.uid("MOVE", _ranges(uids), _quote(target)), "MOVE")
        places = self._places(uids)
        self._took(sum(map(bool, places.values())))
        return places

    def _places(self, uids):
        removed = self.imap.response("EXPUNGE")[1] != [None]
        told, places = [line for line in self.imap.response("COPYUID")[1] if line], {}
        for line in told:
            copied = re.fullmatch(rb"(\d{1,10}) (\d[\d:,]*) (\d[\d:,]*)", line)
            try:
                old, new = (_numbers(copied.group(n), len(uids)) for n in (2, 3)) if copied else ([], [])
            except ValueError:
                old = new = []
            if not old or len(old) != len(new):   # unverständlich: verschoben ist verschoben, nur wohin, ist unbekannt
                return dict.fromkeys(uids, (0, 0))
            places.update((o, (int(copied.group(1)), n)) for o, n in zip(old, new))
        if told or not removed:
            return {uid: places.get(uid) for uid in uids}
        return dict.fromkeys(uids, (0, 0))

    def _expunge(self, uid):
        """Ohne UIDPLUS bleibt sie als gelöscht markiert liegen: ein allgemeines EXPUNGE
        würde auch fremde, vom Nutzer nur vorgemerkte Mails endgültig löschen."""
        if "UIDPLUS" in self.caps:
            self._ok(self.imap.uid("EXPUNGE", str(uid)), "EXPUNGE")

    def put(self, folder, raw):
        """Legt eine selbst geschriebene Mail ab, ungelesen"""
        self._ok(self.imap.append(_quote(folder), None, None, raw), "APPEND")

    def drop(self, uid):
        """Löscht eine Mail endgültig, nur für selbst geschriebene"""
        self._ok(self.imap.uid("STORE", str(uid), "+FLAGS.SILENT", r"(\Deleted)"), "STORE")
        self._expunge(uid)
        self._took("UIDPLUS" in self.caps)

    # --- Warten auf neue Post ---

    def idle(self, seconds, wake_fd):
        """Wartet per IDLE auf neue Post. Kehrt zurück bei Meldung, Zeitablauf oder Wecksignal."""
        imap, heard = self.imap, []
        tag = imap._new_tag()
        imap.send(tag + b" IDLE\r\n")

        def hear(line):
            words = line.upper().split()[1:]
            if words[1:] in ([b"EXISTS"], [b"EXPUNGE"]):
                heard.append(words)
                imap.tally(words[1].decode("ascii"), words[0])
        while True:
            line = self._line()
            if line.startswith(b"+"):
                break
            if line.startswith(tag):   # angekündigt, aber abgelehnt: ab jetzt regelmäßig nachsehen
                self.caps.discard("IDLE")
                return
            hear(line)
        # Eine Meldung kann zusammen mit dem "+" angekommen sein und schon in Pythons Puffer liegen.
        if not heard and not self._buffered():
            select.select([imap.socket(), wake_fd], [], [], seconds)
        imap.send(b"DONE\r\n")
        while True:
            line = self._line()
            if line.startswith(tag):
                if b" OK" not in line.upper():
                    raise MailboxError("IDLE: %s" % line.decode("utf-8", "replace").strip())
                return
            hear(line)

    def _buffered(self):
        """Ist schon etwas empfangen, das select() nicht mehr melden würde?"""
        imap, sock = self.imap, self.imap.socket()
        if hasattr(sock, "pending") and sock.pending():
            return True
        if hasattr(imap, "_readbuf"):   # ab Python 3.14
            return any(imap._readbuf)
        timeout = sock.gettimeout()
        sock.settimeout(0)
        try:
            return bool(imap.file.peek(1))
        except (ssl.SSLWantReadError, BlockingIOError):
            return False
        finally:
            sock.settimeout(timeout)

    def _line(self):
        line = self.imap.readline()
        if not line:
            raise imaplib.IMAP4.abort("Verbindung vom Server beendet")
        return line

    def noop(self):
        self._ok(self.imap.noop(), "NOOP")


def pause(seconds, wake_fd):
    """Wie sleep, aber sofort beendet, wenn das Programm aufhören soll."""
    end = time.monotonic() + seconds
    while True:
        left = end - time.monotonic()
        if left <= 0 or select.select([wake_fd], [], [], left)[0]:
            return
