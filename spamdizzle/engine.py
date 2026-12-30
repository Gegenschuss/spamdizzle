"""Ablauf: aus den Ordnern lernen, neue Mails beurteilen, Spam verschieben.

Zwei Maschinen dürfen dasselbe Postfach gleichzeitig bearbeiten. Was schon beurteilt ist,
steht als Markierung (IMAP-Keyword) an der Mail selbst und gilt damit für beide:

  sf-ham, sf-unsure   geprüft und im Posteingang gelassen, oder vom Nutzer zurückgeholt
  sf-claim            eine Maschine hat sie zum Verschieben reserviert
  sf-spam             kommt im Spamordner dazu, sobald das Verschieben geklappt hat
  sf-maybe            ersetzt sf-claim im Ordner für unsichere Mails, sofern es ihn gibt (maybe_folder)
  sf-news             im Ordner für Newsletter (news_folder): mit sf-ham hat der Filter sie hingelegt, sonst der Nutzer

Daraus folgt, wer was getan hat:

  im Spamordner ohne sf-claim oder mit sf-ham   der Nutzer oder Anbieter hat sie dorthin gelegt
  im Posteingang mit sf-spam oder sf-maybe      der Nutzer hat sie zurückgeholt
  im Posteingang nur mit sf-claim               das Verschieben ist steckengeblieben
  im Posteingang mit sf-claim und sf-maybe      eine Maschine hat sie zurückgelegt, weil sie doch unverdächtig ist
  im Posteingang mit sf-news ohne sf-claim      der Nutzer hat sie aus dem Newsletter-Ordner geholt, das gilt für den Absender

Ungelesene Mails, bei denen sie schwankte, beurteilt eine Maschine noch einmal, sobald sie dazugelernt hat.

Zusätzlich merkt sich jede Maschine, welche Mails unter welcher UID im Spamordner lagen. Taucht dieselbe
Zustellung im Posteingang auf und ist dort verschwunden, hat der Nutzer sie zurückgeholt. Das klappt auch
bei Mails, die der Anbieter aussortiert hatte, und notfalls ganz ohne Markierungen.
"""

import collections
import datetime
import errno
import fcntl
import imaplib
import logging
import os
import random
import re
import select
import socket
import sqlite3
import ssl
import threading
import time
from dataclasses import dataclass, field, replace

from . import addressbook, bayes, flood, language, mascot, model, report, tokenizer
from .config import FULL, ConfigError, disk_full, no_entry
from .imapbox import LoginError, Mailbox, MailboxError, imap_date, imap_day, pause, when_received
from .store import CORPUS, damaged

LOG = logging.getLogger("spamdizzle")
SIGNATURE = "%d:%d:%d" % (tokenizer.VERSION, tokenizer.MAX_BYTES, tokenizer.MAX_TEXT)

HAM, UNSURE, CLAIM, SPAM, MAYBE, NEWS = MARKS = ("sf-ham", "sf-unsure", "sf-claim", "sf-spam", "sf-maybe", "sf-news")
STUCK_SECONDS = 120    # so alt muss eine Reservierung sein, bis sie als steckengeblieben gilt
SAMPLE = 20            # so viele der neuesten Mails sieht sich inspect an
TWIN_SECONDS = 10      # so schnell holt niemand eine Mail zurück: dann ist es eine zweite Zustellung
GIVE_UP_SECONDS = 2 * 86400   # so lange darf der Server eine Mail verweigern, bis sie übersprungen wird
DAY = 86400
WAVERED = 0.05   # ab diesem Wert lohnt ein zweiter Blick, sobald er mehr weiß. Darunter lag er so gut wie nie falsch
WHOLE = "BODY.PEEK[]"
CONTACT_FIELDS = "BODY.PEEK[HEADER.FIELDS (FROM TO CC BCC)]"
NO_MARKS_SECONDS = 30 * DAY   # so lange geht es ohne Markierungen weiter, wenn der Server sie ablehnt
KEY_FIELDS = "BODY.PEEK[HEADER.FIELDS (MESSAGE-ID DATE FROM SUBJECT)]"
ERRORS = (MailboxError, ConfigError, OSError, imaplib.IMAP4.error, sqlite3.Error)


@dataclass
class Verdict:
    label: str                 # 'spam', 'unsure', 'ham'
    score: float
    reason: str
    clues: list = field(default_factory=list)
    stranger: bool = False     # von dieser Domain kam noch nie etwas Erwünschtes


@dataclass
class Judged:
    uid: int
    key: str
    received: str
    state: tuple
    address: str
    title: str
    verdict: Verdict
    news: bool = False         # erwünscht, gehört aber in den Ordner für Newsletter


def clean(text, limit=80):
    """Für Protokoll und Terminal: keine Steuerzeichen aus fremden Mails durchlassen."""
    text = re.sub("[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+", " ", text)
    text = text.encode("utf-8", "replace").decode("utf-8")
    return text if len(text) <= limit else text[:limit - 1] + "…"


def trouble(e):
    """Eine Störung in Worten, mit denen man etwas anfangen kann"""
    if disk_full(e):
        return FULL
    if damaged(e):
        return "Die Lerndaten auf der Platte sind beschädigt. Beim nächsten Start holt der Filter sie aus der Sicherung."
    for kind, text in ((socket.gaierror, "Server nicht gefunden. Stimmt der Name, und ist das Netz da?"),
                       (ConnectionRefusedError, "Der Server nimmt auf diesem Port keine Verbindung an."),
                       ((socket.timeout, TimeoutError), "Der Server antwortet nicht. Stimmen Port und Verschlüsselung?"),
                       (ssl.SSLCertVerificationError, "Das Zertifikat gehört nicht zu diesem Servernamen, oder ihm ist nicht zu trauen. "
                                                     "Ein selbst ausgestelltes gehört als ca_file in die Konfigurationsdatei."),
                       (ssl.SSLError, "Keine verschlüsselte Verbindung möglich. Passt die Verschlüsselung zum Port?"),
                       ((ConnectionError, imaplib.IMAP4.abort), "Die Verbindung zum Server ist abgerissen.")):
        if isinstance(e, kind):
            return text
    if getattr(e, "errno", None) in (errno.EHOSTUNREACH, errno.ENETUNREACH, errno.EHOSTDOWN, errno.ENETDOWN):
        return "Es gibt gerade keinen Weg zum Server. Ist er an, und ist das Netz da?"
    return no_entry(e) or str(e) or type(e).__name__


def on_list(entries, address):
    domain = tokenizer.domain_of(address)
    for entry in entries:
        entry = entry.lower().lstrip("@")
        if not entry or not address:
            continue
        if entry == address or ("@" not in entry and (domain == entry or domain.endswith("." + entry))):
            return True
    return False


class Stop:
    """Stoppsignal, das auch ein laufendes select() weckt."""

    def __init__(self):
        self.stopped = False
        self.fd, self._write = os.pipe()
        os.set_blocking(self._write, False)

    def __call__(self, *_):
        self.stopped = True
        self.wake()

    def is_set(self):
        return self.stopped

    def wake(self):
        """Nur aufwecken, nicht anhalten"""
        try:
            os.write(self._write, b"x")
        except BlockingIOError:   # so voll, dass er ohnehin aufwacht
            pass

    def drain(self):
        """Nach dem Aufwachen: sonst käme jedes weitere Warten sofort zurück. Ein Stopp bleibt stehen."""
        if not self.stopped and select.select([self.fd], [], [], 0)[0]:
            os.read(self.fd, 65536)
        if self.stopped:   # er kann eben dazwischengekommen sein
            self.wake()

    def __del__(self):
        for fd in (self.fd, self._write):
            os.close(fd)


def lock(state, name="lock"):
    """Nur ein laufender Filter pro Maschine. Das Betriebssystem löst die Sperre auch nach Abstürzen."""
    f = open(os.path.join(state, name), "w")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        f.close()
        return None
    return f


class Filter:
    """Alles, was zu einem Konto gehört. box ist eine offene Verbindung."""

    def __init__(self, cfg, account, store, stop=None):
        self.cfg = replace(cfg, active=cfg.active and account.active)
        self.account, self.store = account, store
        self.stop = stop or Stop()
        self.log = logging.LoggerAdapter(LOG, {})
        self.log.process = lambda msg, kw: ("[%s] %s" % (account.name, msg), kw)
        self.own = {a for one in [account] + cfg.accounts for a in one.own_addresses()}
        self.hush = account.hushed()
        self.marks = False
        self.warned_untrained = False
        self.surveyed = None               # wie der Posteingang zuletzt aussah: (validity, nächste UID, Anzahl), siehe survey
        self.came = self.judged_now = ()   # was seitdem hineinkam, und was davon check beurteilt hat
        self.robbed = False                # hat seitdem jemand anderes etwas herausgenommen?
        self.junk_uids = set()   # was beim letzten Nachsehen im Spamordner lag
        self.refused = False     # der Server gibt gerade nichts heraus (z. B. Tageslimit erreicht)
        self.waiting = False     # hier liegt eine Reservierung, die vielleicht steckengeblieben ist
        self.trash = None
        self.maybe_folder = self.maybe_name = None   # der Ordner für unsichere Mails, und wie er heißen soll
        self.news_folder = self.news_name = None     # und der für Newsletter
        self.flood = flood.Watch(store, account.name)
        self.looked = {}         # Stand des Gelernten beim letzten Blick dort hinein

    # --- Vorbereitung ---

    def prepare(self, box):
        account, listing = self.account, box.folders()
        names = {name: flags for flags, name in listing}
        own = box.own_folders(listing)
        self.folders = sorted(name for flags, name in own if rb"\noselect" not in flags)

        def resolve(setting, kind):
            if setting.lower() == "auto":
                return box.find_special(kind, own)
            if setting not in names:
                raise MailboxError("Ordner %r gibt es nicht. Vorhanden: %s" % (setting, ", ".join(sorted(names))))
            return setting

        self.spam_folder = resolve(account.spam_folder, "junk")
        self.sent_folder = resolve(account.sent_folder, "sent")
        self.archive = resolve("auto", "archive")
        self.ham_folders = [f for f in (resolve(s, "archive") for s in account.ham_folders) if f]
        if not self.spam_folder:
            raise MailboxError("Kein Spamordner gefunden, bitte spam_folder setzen. Vorhanden: %s"
                               % ", ".join(sorted(names)))
        if self.spam_folder in self.ham_folders + [account.inbox]:
            raise MailboxError("spam_folder darf nicht zugleich Posteingang oder ham_folder sein")
        if account.inbox in self.ham_folders:   # dort gälte auch Ungelesenes sofort als erwünscht
            raise MailboxError("ham_folders darf den Posteingang nicht enthalten, aus ihm wird ohnehin gelernt")
        # Ob dort nur Erwünschtes liegt, weiß nur der Nutzer. check zeigt sie an.
        special = {f for kind in ("junk", "sent", "trash", "drafts") for f in [box.find_special(kind, own)] if f}
        views = {rb"\noselect", rb"\all", rb"\flagged", rb"\important"}
        self.unused_folders = sorted({name for flags, name in own if not views.intersection(flags)} - special
                                     - {self.spam_folder, self.sent_folder, account.inbox} - set(self.ham_folders))
        for folder in self.ham_folders:
            if rb"\all" in names[folder]:   # Gmail: „Alle Nachrichten“ enthält auch Ungelesenes
                raise MailboxError("%s enthält auch den Posteingang und taugt nicht für ham_folders" % folder)
        self.trash = box.find_special("trash", own)
        self.maybe_name = account.maybe_folder and box.beside(self.spam_folder, account.maybe_folder)
        self.news_name = account.news_folder and box.beside(self.spam_folder, account.news_folder)
        self.find_own(names)
        taken = special.union([self.spam_folder, self.sent_folder, account.inbox], self.ham_folders)
        if self.maybe_folder and self.maybe_folder in taken:
            raise MailboxError("maybe_folder muss ein eigener Ordner sein, %s dient schon einem anderen Zweck" % self.maybe_folder)
        if self.news_folder and self.news_folder in taken | {self.maybe_folder}:
            raise MailboxError("news_folder muss ein eigener Ordner sein, %s dient schon einem anderen Zweck" % self.news_folder)
        self.unused_folders = [f for f in self.unused_folders if f not in (self.maybe_folder, self.news_folder)]
        self.marks = time.time() - float(self.store.get("nomarks:" + account.name, 0)) > NO_MARKS_SECONDS
        # Nur schreibbar geöffnet nennt der Server, ob es geht. Das löscht allenfalls das veraltete \Recent.
        for folder in (self.spam_folder, account.inbox):
            box.select(folder, readonly=False)
            self.marks = self.marks and box.can_mark
        return self

    def find_own(self, names):
        """Inzwischen kann sie die andere Maschine angelegt haben oder der Nutzer gelöscht"""
        self.maybe_folder = next((f for f in (self.account.maybe_folder, self.maybe_name) if self.maybe_name and f in names), None)
        self.news_folder = next((f for f in (self.account.news_folder, self.news_name) if self.news_name and f in names), None)

    def mark(self, box, uids, add="", remove=""):
        try:
            box.mark(uids, add, remove)
        except MailboxError as e:
            self.do_without_marks(e)

    def do_without_marks(self, error):
        """Der Server bietet eigene Markierungen an, nimmt aber keine mehr (Cyrus: höchstens 128 je Ordner).
        Dann lieber ohne weiterarbeiten als gar nicht. Vorübergehende Störungen zählen nicht."""
        if re.search(r"INUSE|UNAVAILABLE|SERVERBUG|QUOTA|EXPUNGEISSUED|try again|later", str(error), re.I):
            raise error
        self.log.warning("Server lehnt Markierungen ab, es geht ohne sie weiter: %s", error)
        self.marks = False
        self.store.set("nomarks:" + self.account.name, time.time())

    def load(self, box, uids, item, purpose, size=0, step=25):
        """Lädt stapelweise und liefert (uids, mails).

        Einzelne Mails, die der Server nicht herausrückt, dürfen nicht das ganze Konto aufhalten: der
        Stapel gilt dann als verdächtig und wird einzeln und zuletzt geladen. Trennt der Server dabei
        wieder die Verbindung, ist es diese Mail. Antwortet er nur mit einem Fehler, kann das auch ein
        Tageslimit sein; dann wird erst nach zwei Tagen aufgegeben und bis dahin nicht nachgebohrt.
        """
        where = self.account.name, box.folder, box.validity
        suspects = self.store.handled("suspect", *where)
        healthy = [u for u in uids if u not in suspects]
        batches = [healthy[i:i + step] for i in range(0, len(healthy), step)] + [[u] for u in uids if u in suspects]
        refusals = 0
        for batch in batches:
            if self.stop.is_set():
                return
            try:
                messages = list(box.fetch(batch, item, size))
            except (imaplib.IMAP4.abort, OSError):
                if len(batch) == 1 and batch[0] in suspects:
                    self.log.warning("Mail %d in %s lässt sich nicht laden und wird übersprungen", batch[0], box.folder)
                    self.store.mark_handled(purpose, *where, batch)
                else:
                    self.store.mark_handled("suspect", *where, batch)
                raise
            except (MailboxError, imaplib.IMAP4.error) as e:
                self.store.mark_handled("suspect", *where, batch)
                if len(batch) > 1:
                    batches += [[u] for u in batch]
                elif time.time() - suspects.get(batch[0], time.time()) > GIVE_UP_SECONDS:
                    self.log.warning("Mail %d in %s wird übersprungen: %s", batch[0], box.folder, e)
                    self.store.mark_handled(purpose, *where, batch)
                    continue
                refusals += 1
                if refusals >= 3:
                    self.log.warning("Server gibt in %s gerade keine Mails heraus: %s", box.folder, e)
                    self.refused = True
                    return
                continue
            refusals, self.refused = 0, False
            if batch[0] in suspects:
                self.store.unmark_handled("suspect", *where, batch)
            yield batch, messages

    def read(self, message, folder):
        """(schlüssel, tokens, msg) oder None. Eine unlesbare Mail darf nie das ganze Konto aufhalten."""
        try:
            msg = tokenizer.parse(message.raw)
            if report.is_report(msg):   # der eigene Wochenbericht: weder beurteilen noch daraus lernen
                return None
            return tokenizer.message_key(msg), tokenizer.tokenize(msg, self.account.auth_server), msg
        except Exception:
            self.log.exception("Mail %d in %s ist nicht auswertbar und bleibt unberührt", message.uid, folder)
            return None

    # --- Lernen ---

    def training_sets(self, box):
        """[(ordner, 'spam'|'ham', suchkriterien)]"""
        cfg = self.cfg
        # Selbst verschobene Mails zählen erst, wenn sie eine Weile unwidersprochen im Spamordner lagen:
        # sonst würde der Filter seine eigenen Fehler lernen. Das Datum ist das der Zustellung.
        unopposed = ("BEFORE", imap_date(cfg.confirm_days + cfg.max_age_days))
        yield self.spam_folder, "spam", ("UNDELETED",) + (
            ("OR", "KEYWORD", HAM, "OR", "UNKEYWORD", CLAIM) if self.marks else ()) + unopposed
        for folder in filter(None, (self.news_folder, self.account.inbox)):   # auch ein Newsletter gilt erst, wenn er gelesen ist
            yield folder, "ham", ("UNDELETED", "SEEN", "BEFORE", imap_date(cfg.ham_days)) + (
                ("OR", "UNKEYWORD", CLAIM, "KEYWORD", SPAM) if self.marks else ())
        for folder in self.ham_folders:
            yield folder, "ham", ("UNDELETED",)

    def learn(self, box):
        name, inbox = self.account.name, self.account.inbox
        done = {"spam": 0, "ham": 0}
        self.refused = self.waiting = False
        self.store.admit(self.account)
        if self.store.get("signature") != self.store.signature:
            self.log.warning("das Programm wurde aktualisiert, dieser ältere Prozess beendet sich")
            self.stop()
            return done
        if self.maybe_name or self.news_name:
            self.find_own({name for _, name in box.folders()})
        self.learn_contacts(box)
        later = None
        for folder, label, criteria in self.training_sets(box):
            if self.stop.is_set():
                break
            writable = self.cfg.active and self.marks and folder in (self.spam_folder, inbox, self.news_folder)
            box.select(folder, readonly=not writable)
            present, passive, decided = box.search("ALL"), set(), set()
            boot = "boot:%s:%s:%d" % (name, folder, box.validity)
            first = self.store.get(boot) is None
            if folder == self.spam_folder:
                self.confirm_moves(box)
                self.remember_junked(box, present)
                if self.marks:
                    passive = set(box.search("KEYWORD", CLAIM, "UNKEYWORD", HAM))
                    decided = set(box.search("KEYWORD", HAM))
            elif folder in (inbox, self.news_folder):
                if self.marks and self.news_name:
                    self.watch_habits(box)
                rescued = self.find_rescued(box, first)
                done["ham"] += self.learn_messages(box, rescued, "ham")
                if writable:
                    if folder == inbox:   # im Ordner für Newsletter hieße sf-ham, der Filter hätte sie hergelegt
                        learned, brought = self.store.handled("learn", name, folder, box.validity), box.search("KEYWORD", NEWS, "UNKEYWORD", CLAIM)
                        self.mark(box, [u for u in rescued if u in learned and u not in brought], add=HAM)
                        self.confirm_back(box)
                    self.release_stuck(box)
            uids = box.search(*criteria)
            if folder in (inbox, self.news_folder):
                uids = self.long_read(box, uids, first)
            elif folder == self.spam_folder:   # auch eigene Funde, sobald sie lange genug unwidersprochen dort lagen
                rested = self.store.rested(name, box.validity, time.time() - self.cfg.confirm_days * DAY).difference(uids)
                uids = sorted(rested.intersection(box.search("UNDELETED")).union(uids)) if rested else uids
            known = self.store.handled("learn", name, folder, box.validity)
            if folder == self.spam_folder:   # eigene Funde, die erst später jemand bestätigt hat: jetzt ganz lernen
                confirmed = {u for u, here in self.store.half_learned(name, box.validity).items() if here or u in decided}
                decided |= confirmed
                known = known.keys() - confirmed
            uids = [u for u in uids[-self.cfg.learn_max:] if u not in known]
            if folder == self.spam_folder:   # eigene Funde erst nach allem, was sicher ist
                own = self.own_finds(box) - decided
                later, uids = (box.validity, [u for u in uids if u in own], passive), [u for u in uids if u not in own]
            done[label] += self.learn_messages(box, uids, label, passive, decided)
            self.store.forget_handled(name, folder, box.validity, present)
            if first and not self.stop.is_set() and not self.refused:
                self.store.set(boot, 1)
        if later and later[1] and not self.stop.is_set():
            box.select(self.spam_folder)
            if box.validity == later[0]:
                done["spam"] += self.learn_messages(box, later[1], "spam", later[2], own=True)
        if self.maybe_folder and self.cfg.active and self.marks and not self.stop.is_set():
            box.select(self.maybe_folder, readonly=False)
            self.confirm_maybe(box)
            self.release_stuck(box)
            self.store.forget_handled(name, box.folder, box.validity, box.search("ALL"))
        if not self.stop.is_set():
            self.store.renew_model()
        if self.marks and self.trained() and not self.stop.is_set():
            self.catch_up(box)
        if any(done.values()):
            self.log.info("gelernt: %d Spam, %d erwünscht (gesamt %d / %d)",
                          done["spam"], done["ham"], *self.store.totals())
        return done

    def catch_up(self, box):
        """Verzeichnet auch, was die andere Maschine beurteilt hat. Sonst zeigten status und Weboberfläche nur die Hälfte."""
        name, recent = self.account.name, ("UNDELETED", "SINCE", imap_date(self.cfg.max_age_days))
        # sf-spam und sf-maybe im Posteingang hat der Nutzer zurückgeholt und sf-spam ohne sf-claim im Spamordner hat er
        # selbst dorthin gelegt, das sind keine Urteile der anderen Maschine.
        fetched = "UNKEYWORD", SPAM, "UNKEYWORD", MAYBE
        for folder, marks in ((self.account.inbox, {HAM: ("ham", *fetched), UNSURE: ("unsure", *fetched)}),
                              (self.maybe_folder, {MAYBE: ("unsure",)}), (self.news_folder, {HAM: ("ham", "KEYWORD", NEWS)}), (self.spam_folder, {SPAM: ("spam", "KEYWORD", CLAIM)})):
            if not folder:
                continue
            box.select(folder)
            labels = {uid: label for mark, (label, *more) in marks.items() for uid in box.search(*recent, "KEYWORD", mark, *more)}
            done = set(self.store.handled("check", name, folder, box.validity))
            if folder == self.spam_folder:
                done |= self.store.just_moved(name, box.validity, 0)
            for batch, messages in self.load(box, sorted(set(labels) - done), WHOLE, "check", tokenizer.MAX_BYTES):
                mails = []
                for message in messages:
                    parsed = self.read(message, folder)
                    before = parsed and self.store.verdict_label(name, parsed[0], message.received)
                    changed = before != labels[message.uid] and (folder == self.spam_folder or before == "unsure")
                    if parsed and (not before or changed):   # sie hat sich umentschieden
                        self.store.forget_verdicts(name, [(parsed[0], message.received)])
                        verdict = self.classify(parsed[2], parsed[1])
                        verdict.label = labels[message.uid]
                        mails.append(self.judged(message, parsed, verdict))
                self.store.add_verdicts(name, mails, "andere Maschine", self.hush)
                self.store.mark_handled("check", name, folder, box.validity, batch)

    def learn_messages(self, box, uids, label, passive=(), decided=(), own=False):
        """passive: vom Filter verschoben und bloß unwidersprochen, also ein schwächerer Hinweis.
        decided: hat der Nutzer als Spam bestätigt, auch wenn der Filter sie verschoben hatte.
        own: lauter eigene Funde, siehe store.learn_all"""
        name, count = self.account.name, 0
        if label == "spam":
            # Selbst verschoben, aber der Server hat die Markierung dabei verloren: noch abwarten.
            waiting = self.store.just_moved(name, box.validity, time.time() - self.cfg.confirm_days * DAY)
            uids = [u for u in uids if u in passive or u in decided or u not in waiting]
        for batch, messages in self.load(box, uids, WHOLE, "learn", tokenizer.MAX_BYTES):
            ready = []
            for message in messages:
                parsed = self.read(message, box.folder)
                if not parsed:
                    continue
                known = self.store.learned_as(parsed[0]) if message.uid in passive else None
                if known and known[0] == "ham" and known[1] != CORPUS:
                    continue   # eine zweite Zustellung derselben Mail wurde zurückgeholt, das zählt mehr
                ready.append((parsed[0], parsed[1], label))
            count += sum(result != "same" for result in self.store.learn_all(ready, own=own))
            if label == "ham":   # auch, was schon aus einem Import bekannt ist
                self.store.add_wanted(name, [key for key, _, _ in ready])
            self.store.mark_handled("learn", name, box.folder, box.validity, batch)
        return count

    def own_finds(self, box):
        """UIDs im offenen Spamordner, die der Filter selbst dorthin verschoben und die noch niemand bestätigt hat"""
        claimed, decided = (set(box.search("KEYWORD", mark)) if self.marks else set() for mark in (CLAIM, HAM))
        return (claimed | self.store.just_moved(self.account.name, box.validity, 0)) - decided

    def confirm_moves(self, box, moved=()):
        """Im Spamordner angekommen: aus der Reservierung wird das endgültige sf-spam.
        moved: eben verschobene (uidvalidity, uid), falls die Reservierung unterwegs verloren ging."""
        if self.marks and self.cfg.active:
            arrived = box.search("KEYWORD", CLAIM, "UNKEYWORD", SPAM)
            lost = sorted({uid for validity, uid in moved if uid and validity == box.validity} - set(arrived))
            if lost:   # sonst hielte die andere Maschine sie für vom Nutzer einsortiert
                self.mark(box, box.search("UID", ",".join(map(str, lost)), "UNKEYWORD", CLAIM), add=CLAIM + " " + SPAM)
            # Hielt die andere Maschine die Mail im selben Moment für erwünscht, hat sie das noch vor dem
            # Verschieben vermerkt. Hier sähe es so aus, als hätte der Nutzer die Mail hergelegt.
            self.mark(box, arrived, remove="%s %s" % (HAM, UNSURE))
            if self.marks:
                self.mark(box, arrived, add=SPAM)

    def confirm_maybe(self, box, moved=()):
        """Im Ordner für unsichere Mails angekommen. Ohne sf-claim zählt, was von dort in den Spamordner wandert, als
        Entscheidung des Nutzers, und mit sf-maybe, was in den Posteingang kommt."""
        # Steht beides daran, ist gerade eine Maschine dabei, sie von hier in den Spamordner zu holen.
        arrived = set(box.search("KEYWORD", CLAIM, "UNKEYWORD", MAYBE)) | {uid for validity, uid in moved if uid and validity == box.validity}
        self.mark(box, sorted(arrived), add="%s %s" % (UNSURE, MAYBE), remove="%s %s" % (CLAIM, HAM))

    def confirm_news(self, box, moved=()):
        """Im Ordner für Newsletter angekommen. Mit sf-news hat der Filter sie hergelegt, sofern auch sf-ham daransteht."""
        arrived = set(box.search("KEYWORD", CLAIM, "UNKEYWORD", NEWS, "UNKEYWORD", SPAM)) | {uid for validity, uid in moved if uid and validity == box.validity}
        self.mark(box, sorted(arrived), add="%s %s" % (HAM, NEWS), remove="%s %s" % (CLAIM, UNSURE))

    def watch_habits(self, box):
        """Was der Nutzer selbst in den Ordner für Newsletter gezogen hat oder von dort in den Posteingang, gilt künftig für diesen
        Absender. Was er bewegt hat, trägt danach sf-news ohne sf-ham: So sieht es auch die andere Maschine, und zieht er es
        wieder zurück, gilt das ebenso."""
        name, news = self.account.name, box.folder == self.news_folder
        where, writable = (name, box.folder, box.validity), not box.readonly
        if news:
            if writable:
                self.confirm_news(box)
            fresh = set(box.search("UNDELETED", "UNKEYWORD", NEWS, "OR", "UNKEYWORD", CLAIM, "KEYWORD", SPAM))
            uids = fresh | set(box.search("UNDELETED", "KEYWORD", NEWS, "UNKEYWORD", HAM, "UNKEYWORD", CLAIM))
        else:
            uids = box.search("UNDELETED", "KEYWORD", NEWS, "UNKEYWORD", CLAIM)
        known = self.store.handled("habit", *where)
        for batch, messages in self.load(box, sorted(u for u in uids if u not in known)[-self.cfg.learn_max:], KEY_FIELDS, "habit", step=500):
            self.store.learn_habits(name, {tokenizer.sender(tokenizer.parse(m.raw))[1] for m in messages}, news)
            self.store.mark_handled("habit", *where, batch)
            if writable:
                self.brought(box, [u for u in batch if not news or u in fresh], news)
        if news and writable:   # im Probelauf hineingelegt, da durfte noch nichts daran
            self.brought(box, sorted(fresh & known.keys()), news)

    def brought(self, box, uids, news):
        """Vom Nutzer bewegt. sf-news kommt zuletzt: Risse die Verbindung vorher ab und sf-ham stünde noch daran, sähe es für
        die andere Maschine so aus, als hätte der Filter sie hergelegt."""
        self.mark(box, uids, remove="%s %s" % (HAM, CLAIM))
        if news and self.marks:
            self.mark(box, uids, add=NEWS)

    def confirm_back(self, box, moved=()):
        """Aus dem Ordner für unsichere Mails wieder im Posteingang angekommen, ohne Zutun des Nutzers"""
        arrived = set(box.search("KEYWORD", CLAIM, "KEYWORD", MAYBE, "UNKEYWORD", SPAM)) | {uid for validity, uid in moved if uid and validity == box.validity}
        self.mark(box, sorted(arrived), add=HAM, remove="%s %s %s" % (CLAIM, MAYBE, UNSURE))

    def release_stuck(self, box):
        """Reservierungen lösen, deren Verschieben nie stattfand. Danach wird neu beurteilt."""
        name = self.account.name
        where = name, box.folder, box.validity
        stuck = box.search("KEYWORD", CLAIM, "UNKEYWORD", SPAM)
        since = self.store.handled("stuck", *where)
        old = [u for u in stuck if time.time() - since.get(u, time.time()) >= STUCK_SECONDS]
        self.unclaim(box, old)
        self.store.unmark_handled("stuck", *where, (set(since) - set(stuck)).union(old))
        self.store.mark_handled("stuck", *where, set(stuck) - set(old))
        self.waiting = self.waiting or len(stuck) > len(old)

    def unclaim(self, box, uids):
        """Doch nicht verschoben. Im Ordner für Newsletter hieße es ohne sf-ham, der Nutzer hätte sie hergelegt."""
        self.mark(box, uids, add=HAM if box.folder == self.news_folder else "", remove=CLAIM)

    def remember_junked(self, box, present):
        name = self.account.name
        self.junk_uids = {(box.validity, u) for u in present}
        known = self.store.handled("key", name, box.folder, box.validity)
        for batch, messages in self.load(box, [u for u in present if u not in known], KEY_FIELDS, "key", step=500):
            self.store.add_junked(name, box.validity, [
                (tokenizer.message_key(tokenizer.parse(m.raw)), m.received, m.uid) for m in messages])
            self.store.mark_handled("key", name, box.folder, box.validity, batch)

    def find_rescued(self, box, first):
        """Mails im Posteingang, die der Nutzer aus dem Spamordner oder dem für unsichere zurückgeholt hat und die noch zu
        lernen sind."""
        where = self.account.name, box.folder, box.validity
        learned = self.store.handled("learn", *where)
        rescued = set(box.search("UNDELETED", "OR", "KEYWORD", SPAM, "(KEYWORD %s UNKEYWORD %s)" % (MAYBE, CLAIM))) if self.marks else set()
        known = self.store.handled("key", *where)
        new = [u for u in box.search("UNDELETED") if u not in known]
        if first:   # nicht den ganzen Altbestand laden. In einen neuen Ordner für Newsletter kam vielleicht gerade etwas aus dem Spamordner.
            old = new[:-self.cfg.learn_max] if box.folder == self.news_folder else new
            self.store.mark_handled("key", *where, old)
            new = new[len(old):]
        for batch, messages in self.load(box, new, KEY_FIELDS, "key", step=500):
            # Was im Spamordner lag, erst abhaken, wenn es auch gelernt ist: Dazwischen kann alles abbrechen. Und kam die Mail erst
            # zurück, nachdem der Spamordner schon durchgesehen war, scheint sie noch dort zu liegen.
            keys = {m.uid: tokenizer.message_key(tokenizer.parse(m.raw)) for m in messages}
            junked = [m for m in messages if self.store.junked(self.account.name, keys[m.uid], m.received)]
            rescued |= {m.uid for m in junked if self.was_junked(keys[m.uid], m.received)}
            self.store.mark_handled("key", *where, set(batch) - ({m.uid for m in junked} - learned.keys()))
            self.part_twins(box, {m.uid: (keys[m.uid], m.received) for m in junked if m.uid not in rescued and m.uid not in learned})
        return sorted(u for u in rescued if u not in learned)

    def part_twins(self, box, mails):
        """Diese Zustellungen {uid: (key, received)} liegen hier und im Spamordner. Ist das beim nächsten Nachsehen noch genauso, waren es
        von Anfang an zwei. Wer dann den Spamordner leert, holt damit nichts zurück."""
        where = self.account.name, box.folder, box.validity
        since = self.store.handled("twin", *where) if mails else {}
        self.store.mark_handled("twin", *where, [u for u in mails if u not in since])
        again = [u for u in mails if u in since and time.time() - since[u] > TWIN_SECONDS]
        if again:
            folder, readonly = box.folder, box.readonly
            box.select(self.spam_folder)
            there = {(box.validity, u) for u in box.search("UNDELETED")}   # manche Programme holen zurück, indem sie kopieren und hier nur durchstreichen
            box.select(folder, readonly)
            self.store.mark_handled("key", *where, [u for u in again if not there.isdisjoint(self.store.junked(self.account.name, *mails[u]))])

    def was_junked(self, key, received, box=None):
        """Lag diese Zustellung im Spamordner und ist dort jetzt weg? Dann hat der Nutzer sie zurückgeholt.
        Mit box wird vorher nachgesehen, was gerade im Spamordner liegt."""
        entries = self.store.junked(self.account.name, key, received)
        if not entries:
            return False
        if box:
            folder, readonly = box.folder, box.readonly
            box.select(self.spam_folder)
            present = box.search("ALL")
            self.junk_uids = {(box.validity, u) for u in present}
            if any(not uid for _, uid in entries):   # der Server hat die neue UID nicht genannt: selbst suchen
                self.remember_junked(box, present)
                entries = self.store.junked(self.account.name, key, received)
            box.select(folder, readonly)
        return any(place not in self.junk_uids if place[1] else time.time() - since > TWIN_SECONDS
                   for place, (_, since) in entries.items())

    def long_read(self, box, uids, first):
        """Nur, was schon länger als ham_days gelesen ist: spät geöffneter Spam soll nicht sofort als
        erwünscht gelten. Beim allerersten Mal ist das nicht bekannt, da zählt das Alter der Mail."""
        where = self.account.name, box.folder, box.validity
        since = self.store.handled("read", *where)
        self.store.mark_handled("read", *where, [u for u in box.search("UNDELETED", "SEEN") if u not in since])
        limit = time.time() - self.cfg.ham_days * DAY
        return uids if first else [u for u in uids if since.get(u, limit + 1) <= limit]

    def learn_contacts(self, box):
        """Wem ich selbst schreibe, der ist kein Spammer."""
        if not self.sent_folder:
            return
        name = self.account.name
        box.select(self.sent_folder)
        known = self.store.handled("contacts", name, self.sent_folder, box.validity)
        present = box.search("UNDELETED")
        for batch, messages in self.load(box, [u for u in present[-20000:] if u not in known],
                                         CONTACT_FIELDS, "contacts", step=500):
            found = set()
            for message in messages:
                msg = tokenizer.parse(message.raw)
                # Kopie an sich selbst: die eigene Adresse ist kein Kontakt.
                found |= tokenizer.recipients(msg) - {tokenizer.sender(msg)[1]}
            self.store.add_contacts(found)
            self.store.mark_handled("contacts", name, self.sent_folder, box.validity, batch)
        self.store.forget_handled(name, self.sent_folder, box.validity, present)

    # --- Beurteilen ---

    def trained(self):
        """Genug gelernt, und auch genug Erwünschtes aus diesem Postfach? Ein neu hinzugekommenes kennt der
        Filter sonst nur aus dessen Spamordner, dann spricht schon die Empfängeradresse gegen jede Mail."""
        return (min(self.store.totals()) >= self.cfg.min_trained
                and self.store.wanted(self.account.name) >= self.cfg.min_wanted)

    def classify(self, msg, tokens=None):
        cfg, account = self.cfg, self.account
        address = tokenizer.sender(msg)[1]
        auth = tokenizer.auth_verdict(msg, account.auth_server)
        # Ausnahmen gelten nur, wenn der Absender nicht nachweislich gefälscht ist. Die eigene
        # Adresse wird gern gefälscht: für sie zählt nur ein Nachweis vom ausdrücklich benannten Server.
        if address in self.own:
            genuine = auth == "pass" and bool(account.auth_server)
        else:
            genuine = auth != "fail"
        # Eine einzelne freigegebene Adresse sticht ihre gesperrte Domain, sonst geht die Sperre vor.
        if on_list(cfg.block, address) and not (genuine and address in cfg.allow and address not in cfg.block):
            return Verdict("spam", 1.0, "Sperrliste")
        if genuine and on_list(cfg.allow, address):
            return Verdict("ham", 0.0, "Freigabeliste")
        tokens = tokenizer.tokenize(msg, account.auth_server) if tokens is None else tokens
        counts = self.store.counts(tokens)
        spam, ham = counts.get("from:" + address, (0, 0))
        # Ein Kontakt bleibt einer, bis der Nutzer mehr von ihm aussortiert als behalten hat. Ein einzelner
        # Spam reicht nicht: der kann in seinem Namen gefälscht gewesen sein.
        if genuine and spam <= ham and self.store.is_contact(address):
            return Verdict("ham", 0.0, "bekannter Kontakt")
        known = self.store.model(tokens)   # fehlt nur vor dem ersten Lernen
        value, clues = model.judge(known, tokens, counts, *self.store.totals()) if known else bayes.score(counts, *self.store.totals())
        if genuine and bayes.familiar(counts, tokens, address, value):
            if value < cfg.spam_threshold:
                return Verdict("ham", 0.0, "bekannter Absender")
            # Vertrauen lässt sich mit zwei harmlosen Mails erschleichen. Verschoben wird trotzdem nichts, aber es fällt auf.
            return Verdict("unsure", cfg.unsure_threshold, "bekannt, aber verdächtig", clues)
        if known and address not in self.own and value < cfg.spam_threshold \
                and bayes.notorious(counts, address, value, model.proven_spam(known, tokens, address)):
            return Verdict("spam", 1.0, "bekannter Spam-Absender")
        label = "spam" if value >= cfg.spam_threshold else "unsure" if value >= cfg.unsure_threshold else "ham"
        host = tokenizer.domain_of(address)
        stranger = not counts.get("from:@" + tokenizer.base_domain(host), (0, 0))[1]
        twin = "" if label == "spam" or not stranger else tokenizer.lookalike(
            host, self.store.familiar_domains() | {tokenizer.base_domain(tokenizer.domain_of(a)) for a in self.own if "@" in a})
        if twin:   # selten, aber teuer: Die Mail sieht aus wie immer, nur die Rechnung kommt von jemand anderem
            shown = "" if self.store.private() else twin   # die Kontakte gelten für alle Postfächer, gehören aber nicht allen
            return Verdict("unsure", max(value, cfg.unsure_threshold), "Doppelgänger", [("+twin:" + shown, 1.0)] + clues, True)
        return Verdict(label, value, "gelernt", clues, stranger)

    def untouched(self):
        return ["UNDELETED", "UNSEEN", "UNFLAGGED", "UNANSWERED", "SINCE", imap_date(self.cfg.max_age_days)]

    def check(self, box):
        """Beurteilt neue, ungelesene Mails im Posteingang. -> Anzahl"""
        self.survey(box)
        if not self.trained():
            if not self.warned_untrained:
                self.log.warning("noch zu wenig gelernt (%d Spam / %d erwünscht, nötig je %d; davon %d erwünscht aus "
                                 "diesem Postfach, nötig %d): filtere noch nicht", *self.store.totals(),
                                 self.cfg.min_trained, self.store.wanted(self.account.name),
                                 self.cfg.min_wanted)
                self.warned_untrained = True
            return 0
        name, inbox = self.account.name, self.account.inbox
        criteria = self.untouched()
        if self.marks:
            for keyword in MARKS:
                criteria += ["UNKEYWORD", keyword]
        where, waiting = (name, inbox, box.validity), box.search(*criteria)
        trial = self.store.handled("trial", *where) if self.cfg.active else {}
        if trial:   # eben erst eingeschaltet: Was er im Probelauf beurteilt hat und noch ungelesen ist, gilt wieder als neu
            self.store.mark_handled("tried", *where, trial.keys() & set(waiting))
            self.store.unmark_handled("check", *where, trial.keys() & set(waiting))
            self.store.unmark_handled("trial", *where, trial)
        known, tried = self.store.handled("check", *where), self.store.handled("tried", *where)
        uids = self.judged_now = [u for u in waiting if u not in known]
        if uids and self.cfg.active and not (self.marks and "CONDSTORE" in box.caps):
            # Beide Maschinen werden im selben Moment geweckt. Ohne unteilbares Reservieren hilft nur Versatz.
            pause(random.uniform(0, 3), self.stop.fd)
        moved, unsure, news = [], [], []
        item = "FLAGS MODSEQ " + WHOLE if self.cfg.active and self.marks and "CONDSTORE" in box.caps else WHOLE
        for batch, messages in self.load(box, uids, item, "check", tokenizer.MAX_BYTES, step=10):
            judged = [j for j in (self.judge(box, message) for message in messages) if j]
            decided = [j for j in judged if j.uid in tried and self.store.learned_as(j.key)]
            if decided:   # was der Nutzer während des Probelaufs selbst entschieden hat, bleibt, wo es ist
                self.store.mark_handled("check", *where, [j.uid for j in decided])
                judged = [j for j in judged if j not in decided]
            self.watch_flood(judged)
            aside = [j for j in judged if self.wants_aside(j)]
            unsure += aside
            news += [j for j in judged if j.news]
            # Erst alles, was bleibt, mit einem Befehl markieren: das gilt sofort auch für die andere Maschine.
            self.keep(box, [j for j in judged if j not in aside and not j.news and (j.verdict.label != "spam" or not self.cfg.active)])
            if self.cfg.active:
                moved += self.remove(box, [j for j in judged if j.verdict.label == "spam"], self.spam_folder)
        moved += self.reconsider(box)
        for mails, kind in ((unsure, "maybe"), (news, "news")):
            if mails and not self.stop.is_set():
                self.set_aside(box, mails, kind)
        moved = [place for place in moved + self.reconsider_aside(box) if place]
        if moved and self.marks:
            box.select(self.spam_folder, readonly=False)
            self.confirm_moves(box, moved)
        return len(uids)

    def survey(self, box):
        """Öffnet den Posteingang und vergleicht ihn mit dem letzten Mal. Auf die Meldungen des Servers allein ist kein Verlass:
        Solange ein anderer Ordner offen ist, etwa beim Lernen, kommt keine."""
        inbox, before = self.account.inbox, self.surveyed
        if not before or box.folder != inbox or box.readonly == self.cfg.active:
            box.select(inbox, readonly=not self.cfg.active)
        else:
            box.noop()   # sonst zeigt der Server neue Mails in einem schon offenen Ordner evtl. nicht
        if not before or before[0] != box.validity:
            before = box.validity, box.next_uid(), None
        validity, first, count = before
        came, now = box.survey(first)
        taken = box.taken.pop(inbox, 0)
        self.surveyed = validity, max(came, default=first - 1) + 1, now
        self.came, self.judged_now, self.robbed = came, (), count is not None and count + len(came) - taken > now

    def disturbed(self):
        """Nahm bis zum letzten check jemand anderes etwas aus dem Posteingang, oder kam etwas hinein, das nicht neu war?"""
        old = set(self.came).difference(self.judged_now)
        return self.robbed or bool(old and old.difference(self.store.handled("check", self.account.name, self.account.inbox, self.surveyed[0])))

    def watch_flood(self, mails):
        """In einer Mailbombe gilt alles von Fremden als unsicher, außer es könnte die eine Mail sein, um die es dabei geht."""
        strangers = [m for m in mails if m.verdict.stranger and m.verdict.label != "spam"]
        if self.flood.see([(when_received(m.received), tokenizer.base_domain(tokenizer.domain_of(m.address))) for m in strangers]):
            for m in strangers:
                m.news = False
                if m.verdict.reason == "gelernt" and not tokenizer.precious(m.title):
                    m.verdict = replace(m.verdict, label="unsure", score=max(m.verdict.score, self.cfg.unsure_threshold), reason="Mailflut")

    def wants_aside(self, mail):
        return bool(self.maybe_name and self.cfg.active and self.marks and mail.verdict.label == "unsure" and mail.verdict.stranger)

    def is_news(self, address, msg, verdict):
        """Erwünscht, aber ein Newsletter? Kontakte, Freigegebenes und Zurückgeholtes bleiben immer im Posteingang."""
        if not (self.news_name and self.cfg.active and self.marks and verdict.label == "ham" and verdict.reason in ("gelernt", "bekannter Absender")):
            return False
        habit = self.store.habit(self.account.name, address)
        return tokenizer.newsletter(msg) if habit is None else habit and not tokenizer.personal(msg)

    def open_aside(self, box, kind):
        """Der Ordner für unsichere Mails oder der für Newsletter entsteht erst, wenn er gebraucht wird. -> geöffnet und brauchbar?"""
        name = getattr(self, kind + "_name")
        try:
            if not getattr(self, kind + "_folder"):
                box.create(name)
                setattr(self, kind + "_folder", name)
                self.log.info("Ordner %s angelegt", name)
            box.select(getattr(self, kind + "_folder"), readonly=False)
            if box.can_mark:   # sonst wüsste später niemand, wer eine Mail von dort weggelegt hat
                return True
            why = MailboxError("der Server speichert dort keine Markierungen")
        except imaplib.IMAP4.abort:
            raise
        except (MailboxError, imaplib.IMAP4.error) as e:
            why = e
        self.log.warning("Ordner %s ist nicht nutzbar, alles bleibt im Posteingang: %s", name, why)
        setattr(self, kind + "_folder", None)   # bis zur nächsten Verbindung
        setattr(self, kind + "_name", None)
        return False

    def set_aside(self, box, mails, kind):
        """Legt unsichere Mails von Unbekannten oder Newsletter auf Wunsch in einen eigenen Ordner statt in den Posteingang."""
        usable = self.open_aside(box, kind)
        folder = getattr(self, kind + "_folder")
        box.select(self.account.inbox, readonly=False)
        if not usable:
            return self.keep(box, mails)
        places = [place for i in range(0, len(mails), 10) if self.marks for place in self.remove(box, mails[i:i + 10], folder)]
        if any(places) and self.marks:
            box.select(folder, readonly=False)
            (self.confirm_maybe if kind == "maybe" else self.confirm_news)(box, [place for place in places if place])
            arrived = {}
            for place, mail in zip(places, mails):
                if place and place[1] and place[0] == box.validity:
                    arrived[place[1]] = mail
                elif place and not place[1]:   # der Server verriet nicht, wohin: ohne das bekäme sie nie einen zweiten Blick
                    try:
                        arrived.update(dict.fromkeys(self.locate(box, mail.key, mail.received), mail))
                    except imaplib.IMAP4.abort:
                        raise
                    except (MailboxError, imaplib.IMAP4.error) as e:   # vielleicht stört eine Mail daneben: Dafür nicht alles anhalten
                        self.log.warning("Eine beiseitegelegte Mail bekommt keinen zweiten Blick: %s", e)
            self.store.mark_handled("check", self.account.name, folder, box.validity, arrived)
            self.store.mark_handled("again", self.account.name, folder, box.validity, [
                u for u, mail in arrived.items() if mail.verdict.score >= WAVERED and mail.verdict.reason != "Mailflut"])   # die gälte danach als erwünscht

    def reconsider_aside(self, box):
        """Der zweite Blick auch auf das Beiseitegelegte. Was inzwischen unverdächtig ist, kommt in den Posteingang. Nach drei
        Tagen betraf das im Test 9 von 15 erwünschten und 1 von 95 Spam-Mails. Newsletter bleiben, wenn sie kein Spam sind."""
        since, moved = self.store.model_time(), []
        for folder in filter(None, (self.maybe_folder, self.news_folder)):
            if self.cfg.active and self.marks and self.looked.get(folder) != since and not self.stop.is_set():
                box.select(folder, readonly=False)
                moved += self.reconsider(box)
                self.looked[folder] = since
        return moved

    def reconsider(self, box):
        """Beurteilt noch ungelesene Mails, bei denen er schwankte, noch einmal, sobald er dazugelernt hat: Oft ist inzwischen
        Ähnliches als Spam bekannt. An elf Monaten echter Post steigt die Erkennung damit von 84 auf 87 %, ohne einen
        Irrtum mehr. Weil die Mail schon im Posteingang zu sehen war, liegt die Hürde höher, und was einmal gelesen war
        oder worüber jemand entschieden hat, bleibt liegen. -> [(uidvalidity, uid) im Spamordner oder None]"""
        where = self.account.name, box.folder, box.validity
        waiting = self.store.handled("again", *where)
        if not waiting:
            return []
        decided = (SPAM,) if box.folder == self.maybe_folder else (SPAM, MAYBE)
        untouched = set(box.search(*self.untouched(), *([w for mark in decided for w in ("UNKEYWORD", mark)] if self.marks else ())))
        self.store.unmark_handled("again", *where, set(waiting) - untouched)
        # Reserviert heißt: Jemand ist gerade dran, oder es blieb stecken und löst sich noch.
        blocked = set(self.store.handled("unreadable", *where)).union(box.search("KEYWORD", CLAIM) if self.marks else ())
        since, hurdle, moved, back = self.store.model_time(), (1 + self.cfg.spam_threshold) / 2, [], []
        due = sorted(u for u, ts in waiting.items() if u in untouched - blocked and ts < since)
        item = "FLAGS MODSEQ " + WHOLE if self.cfg.active and self.marks and "CONDSTORE" in box.caps else WHOLE
        for batch, messages in self.load(box, due, item, "unreadable", tokenizer.MAX_BYTES, step=10):
            still = []
            for message in messages:
                mail, target = self.judge(box, message), None
                if mail and not self.store.learned_as(mail.key):
                    if box.folder == self.maybe_folder and mail.verdict.label == "ham":
                        target = self.account.inbox
                    elif mail.verdict.label == "spam" and mail.verdict.score >= hurdle:
                        target = self.spam_folder
                    if not target or self.stop.is_set():
                        still.append(message.uid)
                        continue
                    # Reißt die Verbindung beim Verschieben ab, kommt sie noch einmal dran, aber nur einmal.
                    if message.uid in self.store.handled("unmovable", *where):
                        self.store.unmark_handled("again", *where, [message.uid])
                    if mail.verdict.reason == "gelernt" and target == self.spam_folder:
                        mail.verdict.reason = "nachträglich"
                    if self.cfg.active:
                        (moved if target == self.spam_folder else back).extend(self.remove(box, [mail], target, again=True))
                    else:
                        self.record(box, [mail], "Probelauf", again=True)
                self.store.unmark_handled("again", *where, [message.uid])
            self.store.unmark_handled("again", *where, still)
            self.store.mark_handled("again", *where, still)
        if any(back) and self.marks:
            box.select(self.account.inbox, readonly=False)
            self.confirm_back(box, [place for place in back if place])
        return moved

    def judge(self, box, message):
        """-> Judged oder None, wenn die Mail nicht auswertbar ist"""
        name, uid = self.account.name, message.uid
        parsed = self.read(message, box.folder)
        if not parsed:
            self.store.mark_handled("check", name, box.folder, box.validity, [uid])
            return None
        key, tokens, msg = parsed
        if self.was_junked(key, message.received, box):
            self.store.learn(key, tokens, "ham")
            self.store.add_wanted(name, [key])
            self.store.mark_handled("learn", name, box.folder, box.validity, [uid])
            verdict = Verdict("ham", 0.0, "zurückgeholt")
        else:
            verdict = self.classify(msg, tokens)
        mail = self.judged(message, parsed, verdict)
        mail.news = box.folder == self.account.inbox and self.is_news(tokenizer.sender(msg)[1], msg, verdict)
        return mail

    @staticmethod
    def judged(message, parsed, verdict):
        key, _, msg = parsed
        return Judged(message.uid, key, message.received, message.state,
                      clean(tokenizer.sender(msg)[1]), clean(tokenizer.subject(msg)), verdict)

    def record(self, box, mails, action, again=False):
        """Entscheidungen festhalten und die Mails als erledigt merken. again: ersetzt das frühere Urteil"""
        if again:
            self.store.forget_verdicts(self.account.name, [(m.key, m.received) for m in mails])
        self.store.add_verdicts(self.account.name, mails, action, self.hush)
        for purpose in ("check", "trial") if action == "Probelauf" else ("check",):
            self.store.mark_handled(purpose, self.account.name, box.folder, box.validity, [m.uid for m in mails])
        self.store.mark_handled("again", self.account.name, box.folder, box.validity, [
            m.uid for m in mails if m.verdict.label != "spam" and m.verdict.reason in ("gelernt", "Doppelgänger", "bekannt, aber verdächtig") and m.verdict.score >= WAVERED])
        for m in mails:
            self.log.log(logging.INFO if m.verdict.label != "ham" else logging.DEBUG, "%s %.3f (%s) %s: %s | %s",
                         m.verdict.label, m.verdict.score, m.verdict.reason, action,
                         *(("diskret", "") if self.account.private else (m.address, m.title)))

    def keep(self, box, mails):
        if self.cfg.active and self.marks:
            for label, keyword in (("ham", HAM), ("unsure", UNSURE)):
                if self.marks:
                    self.mark(box, [m.uid for m in mails if m.verdict.label == label], add=keyword)
        if mails:
            self.record(box, mails, "behalten" if self.cfg.active else "Probelauf")

    def claim(self, box, mail, again=False):
        """again: Er hat sie selbst schon beurteilt und im Posteingang gelassen, das spricht jetzt nicht mehr dagegen."""
        try:
            won = box.claim(mail.uid, CLAIM, (CLAIM, SPAM) if again else MARKS, mail.state)
            if won and again:   # im Spamordner hieße es sonst, der Nutzer hätte sie hergelegt
                box.mark([mail.uid], remove="%s %s" % (HAM, UNSURE))
            return won
        except MailboxError as e:
            self.do_without_marks(e)
            return True

    def remove(self, box, mails, folder, again=False):
        """Verschiebt in den Spamordner, in den für unsichere Mails oder für Newsletter oder von dort zurück, wenn es geht alle mit einem Befehl.
        Bei welchen schon einmal die Verbindung abriss, die kommen einzeln und zuletzt. -> [(uidvalidity, uid) am Ziel oder None]"""
        risky, places = self.store.handled("unmovable", self.account.name, box.folder, box.validity), {}
        for group in [[m for m in mails if m.uid not in risky]] + [[m] for m in mails if m.uid in risky]:
            places.update(self.remove_group(box, group, folder, again))
        return [places.get(mail.uid) for mail in mails]

    def remove_group(self, box, mails, folder, again):
        name, mine = self.account.name, []
        for mail in mails:
            if self.stop.is_set():
                break
            if not self.marks or self.claim(box, mail, again):
                mine.append(mail)
                continue
            # Nicht als erledigt merken: bleibt die Reservierung stecken, wird später neu beurteilt.
            if again:
                self.store.forget_verdicts(name, [(mail.key, mail.received)])
            self.store.add_verdicts(name, [mail], "andere Maschine", self.hush)
        places, kept = {}, []
        for group in ([mine] if len(mine) > 1 else []) + [[m] for m in mine]:
            if self.stop.is_set() and not again:   # etwa zurück in den Probelauf: ab sofort wandert nichts mehr
                kept = [m.uid for m in mine if m.uid not in places]
                break
            if group[0].uid not in places:
                places.update(self.transfer(box, group, folder, again))
        if self.marks:
            self.mark(box, kept, remove=CLAIM)
        return places

    def transfer(self, box, mails, folder, again):
        """Ein Befehl zum Verschieben samt Buchführung. -> {uid: Ort am Ziel oder None}. Wer darin fehlt, ist einzeln dran."""
        name, uids = self.account.name, [m.uid for m in mails]
        where = name, box.folder, box.validity
        try:
            places = box.move_all(uids, folder) if len(uids) > 1 else {uids[0]: box.move(uids[0], folder)}
        except MailboxError as e:   # z. B. Speicherplatz voll: die übrigen Mails trotzdem prüfen
            if len(uids) > 1:   # vielleicht stört nur eine von ihnen
                return {}
            self.log.warning("Verschieben abgelehnt: %s", e)
            if self.marks:
                self.unclaim(box, uids)
            self.record(box, mails, "nicht verschiebbar", again)
            return {uids[0]: None}
        except (imaplib.IMAP4.abort, OSError):
            # Beim nächsten Mal zuletzt versuchen, und einzeln. Reißt die Verbindung wieder bei dieser Mail ab: lassen.
            tried = self.store.handled("unmovable", *where)
            self.store.mark_handled("check", *where, [u for u in uids if u in tried])
            self.store.mark_handled("unmovable", *where, [u for u in uids if u not in tried])
            self.store.mark_handled("suspect", *where, uids)
            raise
        there = [m for m in mails if places.get(m.uid)]
        if folder == self.spam_folder:
            for validity in {places[m.uid][0] for m in there}:
                self.store.add_junked(name, validity, [(m.key, m.received, places[m.uid][1]) for m in there
                                                       if places[m.uid][0] == validity], moved=True)
        self.record(box, there, "verschoben" if folder == self.spam_folder else
                    "zurückgelegt" if folder == self.account.inbox else "einsortiert" if folder == self.news_folder else "beiseitegelegt", again)
        self.record(box, [m for m in mails if m.uid in places and not places[m.uid]], "war schon weg", again)
        return places

    # --- Wochenbericht ---

    def report(self, box):
        """Legt auf Wunsch einmal in der Woche einen Bericht in den Posteingang, auch bei zwei Maschinen nur einen."""
        account, monday = self.account, report.week()
        done, who = "report:" + account.name, account.name if account.web_password else ""
        if not account.report or not self.cfg.active or self.store.get(done) == str(monday):
            return
        self.store.set(done, monday)   # schon vorher: Geht dabei etwas schief, soll das nicht bei jedem Versuch passieren
        try:
            span = report.span(monday)
            raw = report.write(account, language.catalog(account.report), self.cfg.web.serious, monday, self.store.period(account.name, *span),
                               mascot.load(self.store, who)["name"], mascot.photo(self.store, who), mascot.standing(self.store, who, self.cfg.min_trained, *span))
        except Exception:   # am Bericht darf das Filtern nicht scheitern
            self.log.exception("Wochenbericht misslungen, nächste Woche wieder")
            return
        there = not raw or self.reported(box, monday)
        if self.stop.is_set():
            self.store.set(done, "")
            return
        if there:
            return
        try:
            box.put(account.inbox, raw)
            box.select(account.inbox, readonly=False)
            for uid in self.find_report(box, monday, "UNDELETED")[1:]:   # beide im selben Moment: der erste bleibt
                box.drop(uid)
            self.log.info("Wochenbericht abgelegt")
        except imaplib.IMAP4.abort:
            raise
        except (MailboxError, imaplib.IMAP4.error) as e:   # z. B. Postfach voll: nächste Woche wieder
            self.log.warning("Wochenbericht abgelehnt: %s", e)

    def find_report(self, box, monday, *criteria):
        """Nur, was nie verschickt wurde: Die Kennung ließe sich erraten, und eine fremde Mail damit hielte den Bericht auf"""
        found = box.search(*criteria, "HEADER", "Message-ID", '"%s"' % report.message_id(self.account, monday))
        return [m.uid for m in box.fetch(found, "BODY.PEEK[HEADER.FIELDS (MESSAGE-ID RECEIVED)]") if report.is_report(tokenizer.parse(m.raw))]

    def reported(self, box, monday):
        """Hat die andere Maschine ihn schon abgelegt? Auch gelöscht oder weggeräumt gilt das."""
        since = report.span(monday)[1]
        if time.time() - since > DAY and self.store.helped(self.account.name, since):
            return True   # sie war die ganze Woche da, und wo der Nutzer ihn inzwischen hingelegt hat, ist egal
        pause(random.uniform(0, 3), self.stop.fd)   # beide wachen mit derselben Mail auf
        for folder in [f for f in [self.trash, self.spam_folder] + self.ham_folders if f] + [self.account.inbox]:
            try:
                box.select(folder)
                if self.find_report(box, monday):
                    return True
            except imaplib.IMAP4.abort:
                raise
            except (MailboxError, imaplib.IMAP4.error) as e:   # dieser Ordner lässt sich nicht durchsuchen
                self.log.info("%s beim Wochenbericht übergangen: %s", folder, e)
        return False

    # --- Vom Nutzer in der Weboberfläche entschieden ---

    def correct(self, box, key, received, spam):
        """Legt eine Mail dorthin, wo sie hingehört, wie es der Nutzer im Mailprogramm täte. Gelernt wird daraus beim
        nächsten Durchgang, auf jeder Maschine. -> 'moved', 'there' (lag schon richtig) oder 'gone'"""
        places = [self.account.inbox, self.news_folder, self.maybe_folder, self.spam_folder]   # am Ziel zuletzt
        target = places[-1] if spam else places[0]
        for folder in filter(None, places if spam else reversed(places)):
            box.select(folder, readonly=False)
            uids = self.locate(box, key, received)
            if uids:
                break
        else:
            return "gone"
        if folder == self.news_folder and not spam:   # liegt schon bei Erwünschtem
            return "there"
        if self.marks:   # Die Regeln oben gelten auch hier: sf-ham im Spamordner und sf-spam im Posteingang ist der Nutzer.
            self.mark(box, uids, add=HAM if spam else SPAM)
        if folder == target:
            return "there"
        return "moved" if [place for place in [box.move(uid, target) for uid in uids] if place] else "gone"

    def look_up(self, box, key, received="", sender=""):
        """Holt eine Mail zum Lesen. An ihr ändert sich dabei nichts, auch nicht, ob sie als gelesen gilt. -> ihr Rohtext, leer, wenn sie
        nirgends mehr liegt. received und sender, soweit bekannt: Damit muss der Server nicht den ganzen Ordner durchgehen"""
        near = [self.account.inbox, self.spam_folder, self.maybe_folder, self.news_folder]
        ways = [lambda: self.locate(box, key, received)] if received else []
        if re.fullmatch(r"[^\s\"\\\x7f-\U0010ffff]+@[^\s\"\\\x7f-\U0010ffff]+", sender):
            ways.insert(0, lambda: self.locate(box, key, received, sender))
        for way, places in zip(ways, (near + self.ham_folders + [self.archive], near)):
            for folder in dict.fromkeys(filter(None, places)):
                box.select(folder)
                for message in box.fetch(way()[:1], WHOLE, tokenizer.MAX_BYTES):
                    return message.raw
        return b""

    def locate(self, box, key, received, sender=""):
        """UIDs dieser Zustellung im offenen Ordner. Mit sender genügt jede Kopie, auch eine später einsortierte"""
        if sender:
            near = box.search("UNDELETED", "FROM", '"%s"' % sender)[-2000:]
        else:
            day = datetime.datetime(*(imaplib.Internaldate2tuple(b'INTERNALDATE "%s"' % received.encode("ascii"))
                                      or time.localtime())[:3])
            near = box.search("UNDELETED", "SINCE", imap_day(day - datetime.timedelta(days=2)),
                              "BEFORE", imap_day(day + datetime.timedelta(days=3)))
        return [m.uid for i in range(0, len(near), 500) for m in box.fetch(near[i:i + 500], KEY_FIELDS)
                if (sender or m.received == received) and tokenizer.message_key(tokenizer.parse(m.raw)) == key]


def auth_advice(names, configured):
    """names: von wem je Mail die oberste Prüfung stammt. Steht nicht über jeder Mail derselbe Server, kann der
    Name auch von einem Verteiler oder vom Absender kommen: dann nicht zum Eintragen empfehlen.
    -> (Name zum Eintragen oder "", Erklärung)"""
    if configured:
        hits = sum(tokenizer.same_server(n, configured.lower()) for n in names)
        return "", "auth_server steht über %d der letzten %d Mails" % (hits, len(names))
    if not any(names):
        return "", "Server liefert keine Authentication-Results"
    name, count = collections.Counter(names).most_common(1)[0]
    if name and len(names) >= 5 and all(tokenizer.same_server(n, name) for n in names):
        return clean(name), "%s  (als auth_server eintragbar)" % clean(name)
    return "", "nicht eindeutig (%s über %d von %d Mails), auth_server besser leer lassen" % (
        clean(name) or "-", count, len(names))


def inspect(worker, box):
    """Was check und die Weboberfläche über ein vorbereitetes Postfach zeigen"""
    account, material = worker.account, []
    for folder, label, criteria in worker.training_sets(box):
        box.select(folder)
        material.append([len(box.search(*criteria)), label, folder])
    box.select(account.inbox)
    try:
        names = [tokenizer.auth_server_of(tokenizer.parse(message.raw))
                 for message in box.fetch(box.search("ALL")[-SAMPLE:], "BODY.PEEK[HEADER]", 50_000)]
    except (MailboxError, OSError, imaplib.IMAP4.error):   # eine beschädigte Mail: Der Rat ist das Hinzufügen nicht wert
        names = []
    entry, text = auth_advice(names, account.auth_server)
    return {"folders": worker.folders, "spam": worker.spam_folder, "sent": worker.sent_folder, "ham": worker.ham_folders, "archive": worker.archive,
            "unused": worker.unused_folders, "maybe": worker.maybe_folder or worker.maybe_name, "news": worker.news_folder or worker.news_name, "marks": worker.marks, "move": "MOVE" in box.caps, "idle": "IDLE" in box.caps,
            "material": material, "auth": entry, "auth_text": text}


class Worker(threading.Thread):
    """Hält ein Konto dauerhaft offen und verbindet sich nach Störungen neu."""

    def __init__(self, cfg, account, store, stop=None):
        super().__init__(name=account.name, daemon=True)
        self.basis = cfg
        self.account, self.stop = account, stop or Stop()
        self.filter = Filter(cfg, account, store, self.stop)
        self.store = store
        self.healthy = False
        self.box = None       # die offene Verbindung, vorher ist noch nichts angefasst
        self.problem = ""     # was gerade nicht geht, in Worten für die Weboberfläche
        self.due = False      # gleich lernen, nicht erst beim nächsten Mal
        self.hurry = False    # gleich neu verbinden, ohne zu warten
        self.patience = 0.0   # bis dahin gilt er nicht als gestört, nur weil er noch nicht verbunden ist

    def learn_soon(self):
        self.due = True
        self.stop.wake()

    def awake(self):
        """Der Rechner hat geschlafen: Die Verbindung ist vermutlich tot, und auf den nächsten Versuch wurde lange genug gewartet."""
        self.delay, self.hurry = self.RETRY, True
        box = self.box
        if box:
            box.cut()
        self.learn_soon()   # vor dem Lernen fällt auch auf, dass die Verbindung nicht mehr steht

    def finish(self, seconds):
        """Anhalten und bis zu seconds warten. -> False, wenn er noch am Postfach arbeitet

        Wer sich gerade erst verbindet, darf zurückbleiben: Danach sieht er das Stoppsignal und fasst nichts an."""
        self.stop()
        end = time.monotonic() + seconds
        while self.is_alive() and time.monotonic() < end:
            box = self.box
            if not box:
                return True
            if time.monotonic() > end - seconds * 0.8:   # antwortet der Server nicht, kommt er so aus dem Warten heraus
                box.cut()
            self.join(0.2)
        return not self.is_alive()

    AFTERLOOK = 30
    SETTLE, PAUSE = 5, 60   # so lange nach einem Handgriff im Posteingang wird gelernt, aber höchstens einmal je Minute
    RETRY, PATIENCE = 10, 300   # Sekunden bis zum ersten neuen Versuch, danach jeweils doppelt so lang, höchstens aber so lang

    def run(self):
        self.delay = self.RETRY
        fine = bool(self.store.get("ok:" + self.account.name))   # ging es zuletzt?
        while not self.stop.is_set():
            box, self.hurry = None, False
            try:
                box = Mailbox(self.account)
                self.box = box
                if not self.stop.is_set():
                    self.session(box)
                break
            except LoginError as e:
                self.filter.log.error("%s", e)
                self.problem = str(e)
                delay = 1800   # nicht weiter anklopfen, sonst sperrt der Anbieter
            except ERRORS as e:
                self.store.broken = self.store.broken or damaged(e)
                if self.healthy:
                    self.delay = self.RETRY
                delay = self.delay
                said = trouble(e)   # im Protokoll dazu, was genau kam: Danach sucht, wer im Netz nachliest
                if said == str(e):
                    self.filter.log.warning("Neuer Versuch in %d s: %s", delay, MailboxError(said))
                else:
                    self.filter.log.warning("Neuer Versuch in %d s: %s (%s: %s)", delay, MailboxError(said), type(e).__name__, e)
                # Ruhende Verbindungen kappt so mancher Server. Davon erzählt wird erst, wenn auch der neue Versuch scheitert.
                torn = (fine or self.healthy) and isinstance(e, (ConnectionError, socket.timeout, TimeoutError, imaplib.IMAP4.abort))
                self.problem = "" if torn else said
            except Exception as e:
                self.filter.log.exception("unerwarteter Fehler; neuer Versuch in 15 min")
                self.problem = "Unerwarteter Fehler (%s), Einzelheiten stehen im Protokoll" % type(e).__name__
                delay = 900
            finally:
                if box:
                    box.close()
                self.box = None
            self.healthy = fine = False
            self.delay = min(delay * 2, self.PATIENCE)
            if not self.hurry:   # das Wecken allein genügt nicht, es kann noch in die letzte Runde gefallen sein
                pause(delay, self.stop.fd)
            self.stop.drain()

    def session(self, box):
        cfg, worker = self.basis, self.filter
        worker.prepare(box)
        next_learn = learned = 0.0
        again = hasty = 0
        quiet = False
        inbox = self.account.inbox

        def soon():
            """Jemand hat Mails verschoben, vielleicht in den Spamordner oder zurück: bald daraus lernen, nicht erst in einer Viertelstunde"""
            return min(next_learn, max(time.monotonic() + self.SETTLE, learned + self.PAUSE))
        while not self.stop.is_set():
            if self.due or time.monotonic() >= next_learn:
                self.due = False
                worker.survey(box)   # was bis hierher geschah, sieht das Lernen selbst
                worker.learn(box)
                learned = time.monotonic()
                # Riss vorhin beim Verschieben die Verbindung ab, soll die Mail nicht bis zum nächsten Lernen liegen bleiben
                next_learn = time.monotonic() + (min(cfg.learn_interval, STUCK_SECONDS + 1) if worker.waiting else cfg.learn_interval)
            found = worker.check(box)
            if worker.disturbed():
                next_learn = soon()
            self.healthy = not worker.refused
            self.problem = "" if self.healthy else "Der Server gibt gerade keine Mails heraus"
            if self.healthy:
                self.store.set("ok:" + self.account.name, time.time())
                worker.report(box)
            # Während der Arbeit tat sich etwas, oder ein anderer Ordner war offen, und so lange meldet der Server nichts:
            # gleich noch einmal nachsehen.
            again += 1
            busy = box.imap.stirred or box.folder != inbox
            self.stop.drain()
            if self.due:
                continue
            if busy and again < 5:
                continue
            again = 0
            # Was genau in dem Augenblick geschieht, in dem das Warten beginnt, meldet mancher Server nicht (Dovecot auf dem Mac etwa jedes
            # vierzigste Mal). Deshalb kommt nach jeder Bewegung eine Nachschau schon nach AFTERLOOK Sekunden, erst dann wird lange gewartet.
            wait = max(1.0, min(5 if busy else cfg.check_interval, cfg.check_interval if quiet and not found else self.AFTERLOOK, next_learn - time.monotonic()))
            told = "IDLE" in box.caps and box.folder == inbox and hasty < 5   # meldet der Server von sich aus, wenn sich etwas tut?
            if not told:
                wait = min(wait, 60 if hasty < 5 else 10)
            started = time.monotonic()
            (box.idle if told else pause)(wait, self.stop.fd)
            hasty = hasty + 1 if not found and time.monotonic() - started < 1 else 0
            quiet = time.monotonic() - started > max(wait, self.AFTERLOOK) - 1


def run_once(cfg, store):
    failed = sum(bool(addressbook.sync(store, book, trouble)) for book in addressbook.due(cfg, store))
    store.follow(cfg.accounts)
    for account in cfg.accounts:
        box = None
        worker = Filter(cfg, account, store)
        try:
            box = Mailbox(account)
            worker.prepare(box)
            worker.learn(box)
            worker.check(box)
            if worker.refused:
                failed += 1
            else:
                store.set("ok:" + account.name, time.time())
                worker.report(box)
        except ERRORS as e:
            worker.log.error("%s", e)
            failed += 1
        finally:
            if box:
                box.close()
    return 1 if failed else 0
