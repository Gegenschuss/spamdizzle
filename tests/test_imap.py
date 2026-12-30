"""Tests gegen einen echten Dovecot 2.3:  DOVECOT=/usr/sbin/dovecot python3 -m unittest tests.test_imap"""

import contextlib
import datetime
import faulthandler
import email.policy
import http.client
import http.server
import imaplib
import io
import itertools
import json
import logging
import os
import random
import re
import signal
import socket
import sqlite3
import ssl
import tempfile
import threading
import time
import unittest
from unittest import mock

from spamdizzle import alarm, cli, config, engine, imapbox, language, mascot, model, report, service, tokenizer, web
from spamdizzle.config import Account, Config
from spamdizzle.store import Store
from tests.mails import mail

OLD = '"01-Dec-2025 10:00:00 +0100"'
SENT = "Gesendete Objekte"
servers = {}
users = itertools.count()


def server(**options):
    from tests.server import Dovecot
    key = tuple(sorted(options.items()))
    while key not in servers:
        try:
            servers[key] = Dovecot(**options)
        except RuntimeError as e:   # ein anderer Testlauf hat den Port im selben Moment genommen
            if "already in use" not in str(e):
                raise
    return servers[key]


def tearDownModule():
    while servers:
        servers.popitem()[1].stop()


@unittest.skipUnless(os.environ.get("DOVECOT"), "DOVECOT nicht gesetzt")
class ImapCase(unittest.TestCase):
    options = {}

    def setUp(self):
        self.server = server(**self.options)
        self.user = "u%d" % next(users)
        self.me = self.server.client(self.user)
        self.addCleanup(lambda: self.me.shutdown())
        self._dir = tempfile.TemporaryDirectory()
        self.addCleanup(self._dir.cleanup)
        self.number = itertools.count(1000)
        from tests.server import retry
        self.connect = lambda account: retry(lambda: imapbox.Mailbox(account))
        for module in (cli, engine, web):
            patch = mock.patch.object(module, "Mailbox", self.connect)
            patch.start()
            self.addCleanup(patch.stop)

    # --- Der Nutzer ---

    def put(self, folder, raw, flags="", when=None):
        status, data = self.me.append('"%s"' % folder, flags, when, raw)
        self.assertEqual(status, "OK", data)

    def train(self, n=30):
        for i in range(n):
            self.put("Junk", mail("spam", i), when=OLD)
            self.put("INBOX", mail("ham", i), r"(\Seen)", OLD)

    def new(self, kind, **options):
        n = next(self.number)
        self.put("INBOX", mail(kind, n, **options))
        return "%s-%d@" % (kind, n)

    def content(self, folder):
        """{Anfang der Message-ID: Flags}, doppelte fallen auf"""
        self.me.select('"%s"' % folder, readonly=True)
        _, data = self.me.uid("FETCH", "1:*", "(UID FLAGS BODY.PEEK[HEADER.FIELDS (MESSAGE-ID)])")
        out = []
        for part in data:
            if isinstance(part, tuple):
                flags = part[0].split(b"FLAGS (")[1].split(b")")[0].decode().split()
                out.append((part[1].split(b"<")[1].split(b"@")[0].decode() + "@", sorted(set(flags) - {r"\Recent"})))
        self.assertEqual(len(out), len(dict(out)), "doppelte Mail in " + folder)
        return dict(out)

    def user_move(self, start, source, target):
        self.me.select('"%s"' % source)
        _, data = self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", start)
        self.assertEqual(len(data[0].split()), 1)
        self.assertEqual(self.me.uid("MOVE", data[0], '"%s"' % target)[0], "OK")

    def wait(self, condition, seconds=45):
        """So lange, wie Dovecot auf einem ausgelasteten Mac direkt nach dem Start Verbindungen verlieren kann (siehe server.retry)."""
        end = time.time() + seconds
        while not condition():
            if time.time() > end:
                faulthandler.dump_traceback()   # zeigt, worauf der andere Thread gerade wartet
                self.fail("Zeit abgelaufen")
            time.sleep(0.05)

    # --- Der Filter ---

    def account(self, **options):
        values = dict(name="t", host="localhost", port=self.server.port, user=self.user, password="geheim",
                      ca_file=self.server.ca)
        values.update(options)
        return Account(**values)

    def machine(self, name="a", active=True, account=None, stop=None, **options):
        cfg = Config(active=active, min_trained=20, **options)
        store = Store(os.path.join(self._dir.name, name, "db"), engine.SIGNATURE)
        self.addCleanup(store.close)
        account = account or self.account()
        box = self.connect(account)
        self.addCleanup(box.close)
        worker = engine.Filter(cfg, account, store, stop)
        worker.prepare(box)
        return worker, box


class FlowTest(ImapCase):
    def test_moves_spam_keeps_ham_unread(self):
        self.train()
        worker, box = self.machine()
        self.assertEqual(worker.learn(box), {"spam": 30, "ham": 30})
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})
        spam, ham = self.new("spam"), self.new("ham")
        self.assertEqual(worker.check(box), 2)
        self.assertEqual(self.content("Junk")[spam], ["sf-claim", "sf-spam"])
        inbox = self.content("INBOX")
        self.assertNotIn(spam, inbox)
        self.assertEqual(inbox[ham], ["sf-ham"])
        self.assertEqual(worker.check(box), 0)
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})   # eigenes Urteil wird nicht sofort gelernt

    def test_dry_run_changes_nothing(self):
        self.train()
        worker, box = self.machine(active=False)
        worker.learn(box)
        for _ in range(3):
            self.new("spam"), self.new("ham")
        before = {f: self.content(f) for f in ("INBOX", "Junk", "Archive", SENT)}
        self.assertEqual(worker.check(box), 6)
        worker.learn(box)
        self.assertEqual(worker.check(box), 0)
        self.assertEqual(before, {f: self.content(f) for f in before})
        self.assertEqual({v[8] for v in worker.store.verdicts()}, {"Probelauf"})

    def test_activating_clears_what_the_trial_found(self):
        self.train()
        worker, box = self.machine(active=False)
        worker.learn(box)
        found, read, right, ham = self.new("spam"), self.new("spam"), self.new("spam"), self.new("ham")
        self.assertEqual(worker.check(box), 4)
        self.me.select("INBOX")
        self.me.uid("STORE", self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", read)[1][0], "+FLAGS", r"(\Seen)")
        mine = next(r for r in worker.store.mails(limit=9) if r["subject"] and worker.store.mail(r["id"])["key"] == tokenizer.message_key(
            tokenizer.parse(mail("spam", int(right[5:-1])))))
        worker.store.learn(worker.store.mail(mine["id"])["key"], {"x"}, "ham")   # „Erwünscht“ auf einem Server ohne Markierungen
        worker.cfg.active = True
        with self.assertRaises(imaplib.IMAP4.abort), mock.patch.object(box, "move", side_effect=imaplib.IMAP4.abort("abgerissen")):
            worker.check(box)
        with mock.patch.object(engine, "STUCK_SECONDS", -1):
            for _ in range(3):
                worker.learn(box)
                worker.check(box)
        self.assertEqual({m for m in self.content("Junk") if int(m[5:-1]) >= int(found[5:-1])}, {found})
        self.assertLessEqual({read, right, ham}, set(self.content("INBOX")))
        self.assertEqual(sorted((r["label"], r["action"]) for r in worker.store.mails(limit=99)),
                         [("ham", "behalten"), ("spam", "Probelauf"), ("spam", "Probelauf"), ("spam", "verschoben")])
        self.assertEqual(worker.store.handled("trial", "t", "INBOX", box.validity), {})
        self.assertEqual(worker.check(box), 0)

    def test_trial_mail_the_server_stumbles_over(self):
        """Reißt die Verbindung bei ihr jedes Mal ab, wird sie nach dem Einschalten so wenig endlos versucht wie jede andere."""
        self.train()
        worker, box = self.machine(active=False)
        worker.learn(box)
        self.new("spam")
        self.assertEqual(worker.check(box), 1)
        worker.cfg.active = True
        with mock.patch.object(engine, "STUCK_SECONDS", -1), mock.patch.object(box, "move", side_effect=imaplib.IMAP4.abort("abgerissen")) as move:
            for _ in range(5):
                try:
                    worker.learn(box)
                    worker.check(box)
                except imaplib.IMAP4.abort:
                    pass
        self.assertEqual(move.call_count, 2)

    def test_looking_never_writes(self):
        """Auch dann nicht, wenn Reservierungen, Treffer und Zurückgeholtes herumliegen."""
        self.train()
        for n, folder, flags in ((800, "INBOX", "sf-claim"), (801, "INBOX", "sf-claim sf-spam"), (802, "Junk", "sf-claim"),
                                 (803, "Junk", "sf-claim sf-ham"), (804, "Junk", "sf-claim sf-spam")):
            self.put(folder, mail("spam", n), "(%s)" % flags)
        before = {f: self.content(f) for f in ("INBOX", "Junk", "Archive", SENT)}
        worker, box = self.machine(active=False)
        box.mark = mock.Mock(side_effect=AssertionError("im Probelauf wird nichts markiert"))
        with mock.patch.object(engine, "STUCK_SECONDS", -1), mock.patch.object(box, "select", wraps=box.select) as select:
            for _ in range(2):
                worker.learn(box), worker.check(box)
        self.assertTrue(all(c[1].get("readonly", True) for c in select.call_args_list), select.call_args_list)
        self.assertEqual(before, {f: self.content(f) for f in before})

    def test_inbox_is_no_ham_folder(self):
        """Sonst gälte auch Ungelesenes sofort als erwünscht."""
        self.assertRaisesRegex(imapbox.MailboxError, "ham_folders", self.machine,
                               account=self.account(ham_folders=["auto", "INBOX"]))

    def test_folders_that_show_everything(self):
        """Gmail: „Alle Nachrichten“ enthält auch Ungelesenes und den Posteingang."""
        real = imapbox.Mailbox.folders
        more = [([rb"\all"], "Alles"), ([rb"\flagged"], "Markiert"), ([rb"\trash"], "Müll"), ([rb"\noselect"], "x"), ([], "Kunden")]
        with mock.patch.object(imapbox.Mailbox, "folders", lambda box: real(box) + more):
            self.assertEqual(self.machine()[0].unused_folders, ["Kunden"])
            self.assertRaisesRegex(imapbox.MailboxError, "Alles", self.machine, account=self.account(ham_folders=["Alles"]))

    def test_old_process_makes_room_after_an_update(self):
        """Es darf nichts mehr mit den Merkmalen der alten Version eintragen."""
        self.train()
        worker, box = self.machine()
        new = Store(os.path.join(self._dir.name, "a", "db"), "neu")
        self.addCleanup(new.close)
        self.assertTrue(new.outdated)
        new.adopt()
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})
        self.assertTrue(worker.stop.is_set())
        self.assertEqual(new.totals(), (0, 0))

    def test_what_is_not_learned(self):
        self.train()
        self.put("INBOX", mail("ham", 700), "", OLD)                      # ungelesen
        self.put("INBOX", mail("ham", 701), r"(\Seen)")                   # eben erst gekommen
        self.put("INBOX", mail("spam", 702), r"(\Seen sf-claim)", OLD)    # Verschieben steckengeblieben
        self.put("INBOX", mail("ham", 703), r"(\Seen \Deleted)", OLD)
        self.put("Junk", mail("ham", 704), r"(\Deleted)", OLD)
        worker, box = self.machine()
        self.assertEqual(worker.learn(box), {"spam": 30, "ham": 30})

    def test_new_mailbox_waits_until_it_is_known(self):
        """Aus dem neuen Postfach ist nur der Spamordner bekannt: dann spräche schon die Empfängeradresse gegen alles."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.assertTrue(worker.trained())   # genau genug
        fresh = engine.Filter(worker.cfg, self.account(name="neu"), worker.store)
        fresh.prepare(box)
        spam = self.new("spam")
        self.assertEqual(fresh.check(box), 0)
        self.assertIn(spam, self.content("INBOX"))
        fresh.learn(box)   # schon Bekanntes zählt für das neue Postfach ebenso
        self.assertEqual(fresh.store.wanted("neu"), 30)
        self.assertEqual(fresh.check(box), 1)
        self.assertIn(spam, self.content("Junk"))

    def test_other_mailbox_under_the_same_name_waits_too(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.assertTrue(worker.trained())   # genau genug
        other = self.server.client(self.user + "neu")
        self.addCleanup(other.shutdown)
        account = self.account(user=self.user + "neu")
        box = self.connect(account)
        self.addCleanup(box.close)
        worker = engine.Filter(worker.cfg, account, worker.store).prepare(box)
        self.assertTrue(worker.trained())   # nachsehen allein, etwa beim Prüfen in der Weboberfläche, vergisst nichts
        worker.learn(box)
        self.assertFalse(worker.trained())

    def test_stop_while_moving(self):
        """Zurück in den Probelauf heißt: ab sofort, nicht erst nach dem Rest des Stapels."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        spam, claim, tries = [self.new("spam") for _ in range(6)], box.claim, []

        def slow(*args):
            tries.append(args)
            if len(tries) == 3:
                worker.stop()
            return claim(*args)
        with mock.patch.object(box, "claim", slow):
            worker.check(box)
        inbox = self.content("INBOX")
        self.assertEqual({s: inbox.get(s) for s in spam}, dict.fromkeys(spam, []))   # auch nichts mehr reserviert
        # Der Server nimmt sie nur einzeln, und nach der ersten ist Schluss
        worker.stop, real = engine.Stop(), box.move
        with mock.patch.object(box, "move_all", return_value={}), \
                mock.patch.object(box, "move", side_effect=lambda *args: (real(*args), worker.stop())[0]):
            worker.check(box)
        inbox = self.content("INBOX")
        self.assertEqual([inbox.get(s, "weg") for s in spam], ["weg"] + [[]] * 5)
        worker.stop = engine.Stop()
        worker.check(box)
        self.assertEqual(sum(s in self.content("Junk") for s in spam), 6)

    def test_untrained_filter_does_nothing(self):
        spam = self.new("spam")
        worker, box = self.machine()
        worker.learn(box)
        self.assertEqual(worker.check(box), 0)
        self.assertEqual(self.content("INBOX"), {spam: []})

    def test_leaves_read_flagged_old_mail_alone(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.put("INBOX", mail("spam", 500), r"(\Seen)")
        self.put("INBOX", mail("spam", 501), r"(\Flagged)")
        self.put("INBOX", mail("spam", 502), r"(\Answered)")
        self.put("INBOX", mail("spam", 503), "", OLD)
        self.assertEqual(worker.check(box), 0)

    def test_user_corrections(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        ham, spam = self.new("ham"), self.new("spam")
        worker.check(box)
        self.user_move(ham, "INBOX", "Junk")       # Nutzer: doch Spam
        self.assertEqual(worker.learn(box), {"spam": 1, "ham": 0})
        self.user_move(spam, "Junk", "INBOX")      # Nutzer: doch erwünscht
        self.assertEqual(worker.check(box), 0)
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 1})
        self.assertIn("sf-ham", self.content("INBOX")[spam])
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})
        self.user_move(spam, "INBOX", "Junk")      # und wieder zurück
        self.assertEqual(worker.learn(box), {"spam": 1, "ham": 0})
        self.assertEqual(worker.store.totals(), (32, 30))

    def later(self, worker, table="junked", seconds=200):
        with worker.store.transaction() as db:
            db.execute("UPDATE %s SET ts=ts-%d" % (table, seconds))

    def test_mail_junked_by_provider_can_be_rescued(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.put("Junk", mail("spam", 950))
        self.assertEqual(worker.learn(box)["spam"], 1)
        self.later(worker)
        self.user_move("spam-950@", "Junk", "INBOX")   # noch ungelesen
        self.assertEqual(worker.check(box), 1)
        self.assertEqual(self.content("INBOX")["spam-950@"], ["sf-ham"])
        self.assertEqual(worker.store.totals(), (30, 31))

    def test_mail_dragged_to_junk_by_mistake(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        ham = self.new("ham")
        worker.check(box)
        self.user_move(ham, "INBOX", "Junk")
        worker.learn(box)
        self.assertEqual(worker.store.totals(), (31, 30))
        self.later(worker)
        self.user_move(ham, "Junk", "INBOX")
        worker.learn(box)
        self.assertEqual(worker.store.totals(), (30, 31))

    def test_lost_connection_while_moving(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        spam = self.new("spam")
        with mock.patch.object(box, "move", side_effect=imapbox.imaplib.IMAP4.abort("weg")):
            self.assertRaises(imapbox.imaplib.IMAP4.abort, worker.check, box)
        self.assertEqual(self.content("INBOX")[spam], ["sf-claim"])
        box = self.connect(worker.account)
        self.addCleanup(box.close)
        worker.prepare(box)
        self.assertEqual((worker.learn(box), worker.check(box)), ({"spam": 0, "ham": 0}, 0))   # könnte noch laufen
        self.later(worker, "handled")
        worker.learn(box)
        self.assertEqual(worker.check(box), 1)
        self.assertIn(spam, self.content("Junk"))

    def test_mail_that_always_kills_the_connection(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        spams = [self.new("spam") for _ in range(3)]
        for _ in range(4):
            box.select("INBOX", readonly=False)
            bad = box.search("HEADER", "MESSAGE-ID", spams[0])
            self.obstruct(box, bad, imapbox.imaplib.IMAP4.abort("weg"))
            try:
                worker.check(box)
            except engine.ERRORS:
                box = self.connect(worker.account)
                self.addCleanup(box.close)
                worker.prepare(box)
            self.later(worker, "handled")
            worker.learn(box)
            worker.learn(box)
        self.assertLessEqual(set(spams[1:]), set(self.content("Junk")))
        self.assertEqual(worker.check(box), 0)            # aufgegeben, bleibt im Posteingang
        self.assertIn(spams[0], self.content("INBOX"))
        self.assertFalse(set(spams[1:]) & set(self.content("INBOX")))

    def throttled(self, box):
        """Server gibt keine Mailinhalte heraus, wie bei einem Tageslimit. -> (Patch, Zähler)"""
        calls = []
        def fetch(uids, item, size=0):
            calls.append(uids)
            raise imapbox.MailboxError("FETCH: [LIMIT] zu viel geladen")
        return mock.patch.object(box, "fetch", fetch), calls

    def test_throttled_server_costs_nothing(self):
        self.train()
        worker, box = self.machine()
        patch, calls = self.throttled(box)
        with patch:
            for _ in range(3):
                self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})
                self.assertTrue(worker.refused)
        self.assertLessEqual(len(calls), 40)
        self.assertEqual(worker.learn(box), {"spam": 30, "ham": 30})     # Limit vorbei: nichts verloren
        self.assertFalse(worker.refused)
        spams = [self.new("spam") for _ in range(4)]
        with self.throttled(box)[0]:
            worker.check(box)
        worker.check(box)
        self.assertLessEqual(set(spams), set(self.content("Junk")))

    def test_unreadable_mail_is_given_up_eventually(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.new("ham")
        with self.throttled(box)[0]:
            worker.check(box)
            self.assertEqual(worker.check(box), 1)
            self.later(worker, "handled", 3 * 86400)
            worker.check(box)
            self.assertEqual(worker.check(box), 0)

    @mock.patch("spamdizzle.store.MODEL_PAUSE", 0)
    def test_quiet_rounds_load_nothing_and_leave_nothing_behind(self):
        self.train(20)
        self.put(SENT, mail("ham", 900).replace(b"To: ich@studio.example", b"To: kunde@firma.example"))
        worker, box = self.machine(account=self.account(maybe_folder="Vielleicht Spam", news_folder="Newsletter"))
        worker.learn(box)
        self.assertTrue(worker.trained())   # genau genug
        self.new("ham"), self.new("ham", subject="neues", headers="List-Unsubscribe: <https://shop.example/weg>\r\n"), self.new("spam"), self.new("ham", body="gewinn casino termin freigabe drehplan bonus projekt gratis")
        self.put("Junk", mail("spam", 77)), self.put("INBOX", b"kaputt")
        for _ in range(4):   # nach jedem Lernen darf er über Unsicheres noch einmal nachdenken
            worker.check(box), worker.learn(box)
        with mock.patch.object(box, "fetch", side_effect=AssertionError("schon wieder geladen")):
            for _ in range(2):
                worker.check(box), worker.learn(box)
        for folder in ("INBOX", "Junk", SENT):
            self.me.select('"%s"' % folder)
            self.me.store("1:*", "+FLAGS", r"(\Deleted)"), self.me.expunge()
        worker.learn(box)
        rows = worker.store._rows("SELECT purpose, folder, uid FROM handled WHERE folder IN ('INBOX', 'Junk', ?)", (SENT,))
        self.assertEqual(rows, [])

    def test_one_refused_mail_does_not_hold_up_the_rest(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        first = self.new("ham")
        others = [self.new("spam") for _ in range(3)]
        bad, uid, asked = [], box.imap.uid, []
        self.me.select("INBOX", readonly=True)
        bad += self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", first)[1][0].split()

        def refuse(command, *args):
            if command == "FETCH" and "BODY" in args[-1]:
                asked.append(args[0])
                numbers = {str(n) for part in args[0].split(",") for a, _, b in [part.partition(":")] for n in range(int(a), int(b or a) + 1)}
                if not bad or bad[0].decode() in numbers:
                    return "NO", [b"cannot be read"]
            return uid(command, *args)
        with mock.patch.object(box.imap, "uid", refuse), mock.patch.object(engine, "pause"):
            worker.check(box)
            self.assertFalse(worker.refused)
            self.assertLessEqual(set(others), set(self.content("Junk")))
            for _ in range(8):
                self.new("spam")
            bad.clear()   # jetzt gar nichts mehr, etwa ein Tageslimit: nicht weiter bohren
            asked.clear()
            worker.check(box)
            self.assertEqual((worker.refused, len(asked)), (True, 3))

    def test_interrupted_rescue_is_not_lost(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.put("Junk", mail("spam", 951))
        worker.learn(box)
        self.user_move("spam-951@", "Junk", "INBOX")
        learn_messages = worker.learn_messages

        def cut(box, uids, label, *more):   # erst beim Zurückgeholten, nicht schon im Spamordner
            if label == "ham" and uids:
                raise imaplib.IMAP4.abort("weg")
            return learn_messages(box, uids, label, *more)
        with mock.patch.object(worker, "learn_messages", cut):
            self.assertRaises(imaplib.IMAP4.abort, worker.learn, box)
        box = self.connect(worker.account)
        self.addCleanup(box.close)
        worker.prepare(box)
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 1})
        self.assertEqual(self.content("INBOX")["spam-951@"], ["sf-ham"])

    def test_deleted_original_is_no_rescue(self):
        """Manche Mailprogramme verschieben durch Kopieren und Löschmarkierung."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.put("INBOX", mail("spam", 952))
        self.me.select("INBOX")
        uid = self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", "spam-952@")[1][0]
        self.me.uid("COPY", uid, "Junk")
        self.me.uid("STORE", uid, "+FLAGS", r"(\Deleted)")
        self.assertEqual(worker.learn(box), {"spam": 1, "ham": 0})
        self.later(worker)
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})

    def test_twin_in_junk_is_no_rescue(self):
        """Dieselbe Zustellung liegt im Spamordner und im Posteingang: niemand hat etwas zurückgeholt."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        when = imapbox.imaplib.Time2Internaldate(time.time())
        self.put("Junk", mail("spam", 953), "", when)
        worker.learn(box)
        self.later(worker)
        self.put("INBOX", mail("spam", 953), "", when)
        worker.check(box)
        self.assertNotIn("spam-953@", self.content("INBOX"))
        self.assertEqual(worker.store.totals(), (31, 30))

    def test_emptying_junk_rescues_nothing(self):
        """Dieselbe Mail an zwei Adressen, dieselbe Sekunde: Der Anbieter legt eine in den Spamordner, die andere liegt gelesen im Posteingang."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        when = imapbox.imaplib.Time2Internaldate(time.time())
        for n, folder in ((953, "Junk"), (953, "INBOX"), (956, "Junk"), (956, "INBOX")):
            self.put(folder, mail("spam", n), r"(\Seen)", when)
        self.me.select("Junk")   # die zweite holt jemand zurück: kopiert, und das Original erst nur durchgestrichen
        self.me.uid("STORE", self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", "spam-956@")[1][0], "+FLAGS.SILENT", r"(\Deleted)")
        for _ in range(3):
            worker.learn(box)
            self.later(worker, "handled")
        total = worker.store.totals()
        self.me.select("Junk")
        self.me.uid("STORE", self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", "spam-953@")[1][0], "+FLAGS.SILENT", r"(\Deleted)")
        self.me.expunge()
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 1})
        self.assertEqual([worker.store.learned_as(tokenizer.message_key(tokenizer.parse(mail("spam", n)))) for n in (953, 956)], [("spam", 0), ("ham", 0)])
        self.assertEqual(worker.store.totals(), (total[0], total[1] + 1))   # durchgestrichen im Spamordner, das zählte nie als Spam

    def test_rescue_beats_unopposed_twin(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        old = imapbox.imaplib.Time2Internaldate(time.time() - 11 * 86400)
        self.put("INBOX", mail("spam", 954), "(sf-claim sf-spam)", old)   # zurückgeholt
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 1})
        self.put("Junk", mail("spam", 954), "(sf-claim sf-spam)", old)    # zweite Zustellung, unwidersprochen
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})
        self.assertEqual(worker.store.totals(), (30, 31))

    def test_junk_folder_renumbered(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.put("Junk", mail("spam", 955))
        worker.learn(box)
        self.me.create("Neu")
        self.me.select("Junk")
        self.me.uid("COPY", "1:*", "Neu")
        self.me.select("INBOX")
        self.me.delete("Junk")
        self.me.rename("Neu", "Junk")
        box = self.connect(worker.account)
        self.addCleanup(box.close)
        worker.prepare(box)
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})
        self.later(worker)
        self.user_move("spam-955@", "Junk", "INBOX")
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 1})

    def test_stuck_claim_of_a_dead_machine(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        spam = self.new("spam")
        self.me.select("INBOX")
        self.me.uid("STORE", self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", spam)[1][0], "+FLAGS", "(sf-claim)")
        for _ in range(2):   # könnte noch in Arbeit sein
            self.assertEqual((worker.check(box), worker.learn(box)), (0, {"spam": 0, "ham": 0}))
        self.later(worker, "handled")
        worker.learn(box)
        self.assertEqual(worker.check(box), 1)
        self.assertIn(spam, self.content("Junk"))
        self.assertEqual(worker.store.totals(), (30, 30))

    def test_refused_move_does_not_block_others(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        spams = [self.new("spam") for _ in range(3)]
        box.select("INBOX", readonly=False)
        tries = self.obstruct(box, box.search("HEADER", "MESSAGE-ID", spams[0]), ("NO", [b"[OVERQUOTA] voll"]))
        self.assertEqual(worker.check(box), 3)
        self.assertEqual([len(uids) for uids in tries], [3, 1, 1, 1])   # erst alle gemeinsam, dann jede für sich
        self.assertEqual(self.content("INBOX")[spams[0]], [])
        self.assertLessEqual(set(spams[1:]), set(self.content("Junk")))
        self.assertEqual(worker.check(box), 0)

    def obstruct(self, box, bad, answer=None):
        """Beim Verschieben dieser Mails kommt answer. -> Liste, was je Befehl verschoben werden sollte"""
        real, tries = box.imap.uid, []

        def uid(command, *args):
            if command == "MOVE":
                tries.append(imapbox._numbers(args[0].encode(), 1000))
                if set(bad) & set(tries[-1]):
                    if isinstance(answer, Exception):
                        raise answer
                    return answer
            return real(command, *args)
        box.imap.uid = uid
        return tries

    def test_spam_moves_together(self):
        """Ein Befehl je Schwung: In großen Postfächern lesen manche Server für jeden den ganzen Ordner neu ein."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        spams, tries = [self.new("spam") for _ in range(13)], self.obstruct(box, [])
        self.assertEqual(worker.check(box), 13)
        self.assertEqual([len(uids) for uids in tries], [10, 3])
        junk = self.content("Junk")
        self.assertEqual({tuple(junk[s]) for s in spams}, {("sf-claim", "sf-spam")})
        self.assertEqual([r[8] for r in worker.store.verdicts(20)], ["verschoben"] * 13)
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})   # er weiß, dass er sie selbst hingelegt hat

    def test_log_keeps_private_mailboxes_private(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        for private in (False, True):
            worker.account.private = private
            self.new("spam"), self.new("ham")
            with self.assertLogs("spamdizzle", "DEBUG") as log:
                self.assertEqual(worker.check(box), 2)
            told = "\n".join(log.output)
            self.assertEqual(told.count("diskret"), 2 * private, told)
            self.assertEqual("@" in told, not private, told)

    def test_one_of_them_is_already_gone(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        spams, real = [self.new("spam") for _ in range(3)], box.move_all

        def late(uids, target):
            self.me.select("INBOX")
            self.me.uid("STORE", str(uids[1]), "+FLAGS.SILENT", r"(\Deleted)")
            self.me.expunge()
            return real(uids, target)
        with mock.patch.object(box, "move_all", late):
            self.assertEqual(worker.check(box), 3)
        self.assertEqual(sorted(r[8] for r in worker.store.verdicts(3)), ["verschoben", "verschoben", "war schon weg"])
        self.assertEqual(len(set(spams) & set(self.content("Junk"))), 2)

    def test_mail_the_server_cannot_read(self):
        self.train()
        for n in range(3):
            self.put("Archive", mail("ham", 960 + n))
        folder = os.path.join(self.server.root, "mail", self.user, ".Archive")
        files = [os.path.join(r, f) for r, _, names in os.walk(folder) for f in names if os.path.basename(r) in ("new", "cur")]
        self.assertEqual(len(files), 3)
        os.chmod(sorted(files)[1], 0)
        worker, box = self.machine()
        for _ in range(4):   # Dovecot trennt bei so etwas die Verbindung
            try:
                worker.learn(box)
                break
            except engine.ERRORS:
                box = self.connect(worker.account)
                self.addCleanup(box.close)
                worker.prepare(box)
        self.assertEqual(worker.store.totals(), (30, 32))
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})

    def test_unreadable_mail_does_not_prevent_adding_the_mailbox(self):
        self.new("ham")
        for r, _, names in os.walk(os.path.join(self.server.root, "mail", self.user)):
            for f in names:
                if os.path.basename(r) in ("new", "cur"):
                    os.chmod(os.path.join(r, f), 0)
        worker, box = self.machine()
        found = engine.inspect(worker, box)
        self.assertEqual((found["spam"], found["auth"], found["archive"]), ("Junk", "", worker.archive))

    def test_spam_opened_late_is_not_ham_at_once(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.put("INBOX", mail("spam", 970), "", OLD)
        worker.learn(box)
        self.me.select("INBOX")
        self.me.uid("STORE", self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", "spam-970@")[1][0], "+FLAGS", r"(\Seen)")
        for _ in range(2):
            self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})
        self.later(worker, "handled", 4 * 86400)
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 1})

    def test_unconfirmed_moves_are_not_learned(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        for days, expected in ((2, 0), (5, 1)):
            when = imapbox.imaplib.Time2Internaldate(time.time() - days * 86400)
            self.put("Junk", mail("spam", 980 + days), "(sf-claim sf-spam)", when)
            self.assertEqual(worker.learn(box)["spam"], expected, days)
        self.later(worker, "junked", .9 * 86400)
        self.assertEqual(worker.learn(box)["spam"], 0)
        self.later(worker, "junked", .2 * 86400)   # seit gut einem Tag dort, und niemand hat widersprochen
        self.assertEqual(worker.learn(box)["spam"], 1)
        self.assertEqual(worker.learn(box)["spam"], 0)

    def test_own_finds_teach_less(self):
        """Hat der Filter eine Mail selbst verschoben und niemand widerspricht, lernt er daraus nichts gegen den Absender und nichts
        ganz Neues. Sonst schaukelte sich ein einziger Irrtum auf: Bald hielte er alles von dort für Spam."""
        self.train()
        worker, box = self.machine()
        headers = "Authentication-Results: mx; dmarc=pass header.from=partner.example\r\nReply-To: chefin@partnerpost.example\r\n"
        letter = lambda n, words="": mail("spam", n, sender="chefin@partner.example", headers=headers, body="casino gewinn bonus sommerfest " + words)
        for n in range(3):
            self.put("Junk", letter(990 + n), "(sf-claim sf-spam)", OLD)
        self.assertEqual(worker.learn(box)["spam"], 33)   # sie zählen mit, auch wenn sie als Erste an der Reihe wären
        ask = lambda *tokens: [worker.store.counts([t]).get(t, (0, 0))[0] for t in tokens]
        sender = "from:chefin@partner.example", "from:@partner.example", "replyto:@partnerpost.example"
        self.assertEqual(ask(*sender, "sommerfest"), [0, 0, 0, 0])
        self.assertGreater(ask("casino")[0], 3)
        verdict = worker.classify(tokenizer.parse(mail("ham", 993, sender="chefin@partner.example", headers=headers)))
        self.assertEqual((verdict.label, verdict.reason), ("ham", "gelernt"))
        self.put("Junk", letter(995), "(sf-claim sf-spam sf-ham)", OLD)   # diese hat ein Mensch bestätigt
        self.put("Junk", letter(996), "", OLD)                             # und diese einer hingelegt
        self.assertEqual(worker.learn(box)["spam"], 2)
        self.assertEqual(ask(*sender, "sommerfest"), [2, 2, 2, 2])
        self.assertEqual(worker.own_finds(box), set(box.search("KEYWORD", "sf-claim", "UNKEYWORD", "sf-ham")))

    def test_late_confirmation_counts_in_full(self):
        """Erst nur zum Teil gelernt, weil niemand widersprach. Sagt später doch noch ein Mensch, dass es Spam ist, zählt alles daran,
        egal auf welcher Maschine und auf welchem Weg er es sagt."""
        self.train()
        worker, box = self.machine()
        headers = "Authentication-Results: mx; dmarc=pass header.from=win.example\r\n"
        raws = [mail("spam", 990 + n, sender="pest%d@win.example" % n, headers=headers, body="casino gewinn bonus sommerfest") for n in range(5)]
        for raw in raws:
            self.put("Junk", raw, "(sf-claim sf-spam)", OLD)
        self.assertEqual(worker.learn(box)["spam"], 35)
        ask = lambda: [worker.store.counts([t]).get(t, (0, 0))[0] for t in ("from:@win.example", "sommerfest")]
        spam = worker.store.totals()[0]
        self.assertEqual((ask(), worker.learn(box)["spam"]), ([0, 0], 0))
        box.select("Junk", readonly=False)
        uids = {tokenizer.message_key(tokenizer.parse(raw)): uid for raw in raws for uid in box.search("FROM", tokenizer.sender(tokenizer.parse(raw))[1])}
        keys = list(uids)
        received = {m.uid: m.received for m in box.fetch(sorted(uids.values()), engine.KEY_FIELDS)}
        box.mark([uids[keys[0]]], add="sf-ham")                    # die andere Maschine meldet eine Bestätigung
        self.assertEqual((worker.learn(box)["spam"], ask()), (1, [1, 1]))
        self.assertEqual(worker.correct(box, keys[1], received[uids[keys[1]]], True), "there")   # hier in der Weboberfläche
        self.assertEqual((worker.learn(box)["spam"], ask()), (1, [2, 2]))
        worker.store.settle_doubt(keys[2], "spam")                 # als Antwort auf eine Nachfrage
        self.assertEqual((worker.learn(box)["spam"], ask()), (1, [3, 3]))
        worker.marks = False                                       # der Server kann keine Markierungen speichern
        worker.store.add_verdicts("t", [engine.Judged(uids[keys[3]], keys[3], received[uids[keys[3]]], (), "", "", engine.Verdict("spam", 1.0, "gelernt", []))], "verschoben")
        worker.store.fix(worker.store.verdicts(1)[0][0], "spam")
        self.assertEqual((worker.learn(box)["spam"], ask()), (1, [4, 4]))
        self.assertEqual((worker.learn(box)["spam"], worker.store.totals()[0]), (0, spam))   # und keine zweimal

    def test_contacts_and_lists(self):
        self.train()
        self.put(SENT, mail("ham", 900).replace(b"To: ich@studio.example", b'To: "Kunde, Der" <Kunde@firma.example>,\r\n b@x.example'))
        worker, box = self.machine(allow=["gut.example"], block=["schlecht.example"])
        worker.learn(box)
        fail = "Authentication-Results: mx; dmarc=fail\r\n"
        ok = "Authentication-Results: mx; dmarc=pass header.from=x.example\r\n"
        stay = [self.new("spam", sender="kunde@firma.example"), self.new("spam", sender="x@mail.gut.example"),
                self.new("spam", sender="b@x.example", headers=ok)]
        go = [self.new("spam", sender="kunde@firma.example", headers=fail), self.new("spam", sender="x@gut.example", headers=fail),
              self.new("ham", sender="y@schlecht.example")]
        worker.check(box)
        self.assertLessEqual(set(stay), set(self.content("INBOX")))
        self.assertLessEqual(set(go), set(self.content("Junk")))

    def test_own_address_needs_proof(self):
        self.train()
        self.put(SENT, mail("ham", 900).replace(b"To: ich@studio.example", b"To: ich@studio.example"))
        ok = "Authentication-Results: mx.me; dmarc=pass header.from=studio.example\r\n"
        account = self.account(addresses=["ich@studio.example"], auth_server="mx.me")
        worker, box = self.machine(account=account)
        worker.learn(box)
        real, forged = self.new("spam", sender="ich@studio.example", headers=ok), self.new("spam", sender="ich@studio.example")
        fake = self.new("spam", sender="ich@studio.example", headers=ok.replace("mx.me", "evil"))
        worker.check(box)
        self.assertIn(real, self.content("INBOX"))
        self.assertLessEqual({forged, fake}, set(self.content("Junk")))

    def test_unreadable_mail_blocks_nobody(self):
        self.train()
        self.put("Junk", mail("spam", 990, subject="Gift"), when=OLD)
        original = engine.tokenizer.tokenize

        def tokenize(msg, *args):
            if "Gift" in engine.tokenizer.subject(msg):
                raise ValueError("kaputt")
            return original(msg, *args)
        with mock.patch.object(engine.tokenizer, "tokenize", tokenize), self.assertLogs("spamdizzle", "ERROR"):
            worker, box = self.machine()
            self.assertEqual(worker.learn(box), {"spam": 30, "ham": 30})
            poison, spam = self.new("spam", subject="Gift"), self.new("spam")
            self.assertEqual(worker.check(box), 2)
            self.assertEqual(worker.check(box), 0)
        self.assertEqual(self.content("INBOX")[poison], [])
        self.assertIn(spam, self.content("Junk"))

    def test_same_mail_delivered_twice(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        for _ in range(2):
            self.put("INBOX", mail("spam", 700), "", imapbox.imaplib.Time2Internaldate(time.time()))
        self.assertEqual(worker.check(box), 2)
        self.me.select("Junk", readonly=True)
        self.assertEqual(len(self.me.uid("SEARCH", "KEYWORD", "sf-spam")[1][0].split()), 2)

    def test_large_mail_is_loaded_partially(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        big = mail("spam", 800).replace(b"Content-Type: text/plain; charset=utf-8\r\n\r\n", (
            b"MIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=B\r\n\r\n--B\r\nContent-Type: text/plain\r\n\r\n"))
        big += b"\r\n--B\r\nContent-Type: application/zip; name=a.zip\r\nContent-Transfer-Encoding: base64\r\n\r\n" + b"QUJD\r\n" * 900_000 + b"--B--\r\n"
        self.put("INBOX", big)
        start = time.time()
        worker.check(box)
        self.assertLess(time.time() - start, 2)
        self.assertIn("spam-800@", self.content("Junk"))

    def test_many_mails_and_odd_ones(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.put("INBOX", b"\r\n")
        self.put("INBOX", b"Subject: \xff\xfe {5}\r\n\r\n* BYE )\r\nA1 OK {12}\r\n")
        names = [self.new("spam" if i % 2 else "ham") for i in range(60)]
        self.assertEqual(worker.check(box), 62)
        self.assertEqual({n for n in names if n[:4] == "spam"}, {n for n in self.content("Junk") if int(n[5:-1]) >= 1000})


class FolderTest(ImapCase):
    options = {"special_use": False}

    def test_umlaut_folders(self):
        folder = "Kunden/Müll & Köder"
        self.me.create('"%s"' % imapbox.encode_folder(folder))
        for i in range(25):
            self.assertEqual(self.me.append('"%s"' % imapbox.encode_folder(folder), "", OLD, mail("spam", i))[0], "OK")
            self.put("Archive", mail("ham", i))
        worker, box = self.machine(account=self.account(spam_folder=folder))
        self.assertEqual((worker.sent_folder, worker.ham_folders), (SENT, ["Archive"]))
        self.assertEqual(worker.learn(box), {"spam": 25, "ham": 25})
        spam = self.new("spam")
        worker.check(box)
        self.assertIn(spam, self.content(imapbox.encode_folder(folder)))
        self.assertRaises(imapbox.MailboxError, self.machine, "b", account=self.account(spam_folder="Fehlt"))
        self.assertEqual(self.machine("c")[0].spam_folder, "Junk")


class TwoMachinesTest(ImapCase):
    def test_parallel_check_loses_and_duplicates_nothing(self):
        self.train()
        machines = [self.machine("a"), self.machine("b")]
        for worker, box in machines:
            worker.learn(box)
        for _ in range(12):
            names = [self.new(kind) for kind in ("spam", "ham") * 8]
            barrier, errors = threading.Barrier(2), []

            def go(worker, box):
                try:
                    barrier.wait()
                    worker.check(box)
                    worker.learn(box)
                except Exception as e:
                    errors.append(e)
            threads = [threading.Thread(target=go, args=m) for m in machines]
            [t.start() for t in threads]
            [t.join() for t in threads]
            self.assertEqual(errors, [])
            inbox, junk = self.content("INBOX"), self.content("Junk")
            for name in names:
                self.assertEqual((name in inbox, name in junk), (name[:3] == "ham", name[:4] == "spam"), name)
        for worker, box in machines:
            self.assertEqual(worker.store.totals(), (30, 30))
            self.assertEqual(worker.check(box), 0)

    def test_marks_lost_while_moving_are_restored(self):
        """Sonst hielte die andere Maschine die Mail für vom Nutzer einsortiert und lernte sie sofort."""
        self.train()
        (a, box), (b, other) = self.machine("a"), self.machine("b")
        a.learn(box), b.learn(other)
        spam, real = self.new("spam"), box.move

        def move(uid, folder):
            target = real(uid, folder)
            self.me.select(folder)
            self.me.uid("STORE", str(target[1]), "-FLAGS.SILENT", "(sf-claim)")
            return target
        with mock.patch.object(box, "move", move):
            self.assertEqual(a.check(box), 1)
        self.assertEqual(self.content("Junk")[spam], ["sf-claim", "sf-spam"])
        self.assertEqual([w.learn(x) for w, x in ((a, box), (b, other))], [{"spam": 0, "ham": 0}] * 2)

    def test_claim_is_exclusive(self):
        a, b = self.machine("a")[1], self.machine("b")[1]
        for box in (a, b):
            box.select("INBOX", readonly=False)
        for n in range(150):
            self.put("INBOX", mail("spam", 2000 + n))
        a.noop(), b.noop()
        uids, wins, barrier = a.search("ALL"), {"a": [], "b": []}, threading.Barrier(2)

        def go(name, box):
            for uid in uids:
                barrier.wait(10)
                if box.claim(uid, "sf-spam", ["sf-ham", "sf-spam"]):
                    wins[name].append(uid)
        threads = [threading.Thread(target=go, args=x) for x in (("a", a), ("b", b))]
        [t.start() for t in threads]
        [t.join() for t in threads]
        both = wins["a"] + wins["b"]
        self.assertEqual(len(both), len(set(both)))           # nie zwei Gewinner
        self.assertGreater(len(both), len(uids) - 5)          # selten keiner, das löst release_stuck

    def test_claim_with_outdated_state(self):
        """Der Stand vom Laden darf veraltet sein: was sich seitdem geändert hat, muss trotzdem auffallen."""
        a, b = self.machine("a")[1], self.machine("b")[1]
        for n in range(6):
            self.put("INBOX", mail("spam", 3000 + n))
        states = []
        for box in (a, b):
            box.select("INBOX", readonly=False)
            states.append({m.uid: m.state for m in box.fetch(box.search("ALL"), "FLAGS MODSEQ BODY.PEEK[]", 1000)})
        for flags, modseq in states[1].values():
            self.assertTrue(flags is not None and modseq)
        taken, moved, read, judged, removed, free = sorted(states[1])
        for uid in (taken, moved):
            self.assertTrue(a.claim(uid, engine.CLAIM, engine.MARKS, states[0][uid]))
        a.move(moved, "Junk")
        self.me.select("INBOX")
        self.me.uid("STORE", str(read), "+FLAGS", r"(\Seen)")
        a.mark([judged], add=engine.HAM)
        self.me.uid("MOVE", str(removed), "Junk")
        for uid, expected in ((taken, False), (judged, False), (read, True), (free, True)):
            self.assertEqual(b.claim(uid, engine.CLAIM, engine.MARKS, states[1][uid]), expected, uid)
        for uid in (moved, removed):   # schon weg: reservieren oder verschieben muss ins Leere gehen
            self.assertFalse(b.claim(uid, engine.CLAIM, engine.MARKS, states[1][uid]) and b.move(uid, "Junk"))
        self.assertEqual(len(self.content("Junk")), 2)
        self.assertEqual(len(self.content("INBOX")), 4)

    def test_disagreement_is_not_mistaken_for_the_user(self):
        """Eine Maschine hält die Mail für erwünscht, während die andere sie gerade verschiebt."""
        self.train()
        (a, box_a), (b, box_b) = self.machine("a"), self.machine("b")
        a.learn(box_a), b.learn(box_b)
        a.store.add_contacts(["neu@kunde.example"])
        name = self.new("spam", sender="neu@kunde.example")
        judged, claimed, marked = threading.Event(), threading.Event(), threading.Event()
        keep, move = a.keep, box_b.move

        def late_keep(box, mails):
            judged.set(), claimed.wait(10)
            keep(box, mails), marked.set()

        def late_move(uid, target):
            claimed.set(), marked.wait(10)
            return move(uid, target)
        a.keep, box_b.move = late_keep, late_move
        thread = threading.Thread(target=a.check, args=(box_a,))
        thread.start()
        judged.wait(10)
        b.check(box_b), thread.join()
        self.assertEqual(self.content("Junk")[name], ["sf-claim", "sf-spam"])
        a.learn(box_a), b.learn(box_b)
        self.assertEqual((a.store.totals(), b.store.totals()), ((30, 30), (30, 30)))   # erst nach confirm_days

    def test_server_refuses_more_markings(self):
        """Cyrus nimmt je Ordner nur eine begrenzte Zahl eigener Markierungen an."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        uid = box.imap.uid

        def refuse(command, *args):
            if command == "STORE" and "sf-" in args[-1]:
                return "NO", [answer]
            return uid(command, *args)
        spam, ham = self.new("spam"), self.new("ham")
        with mock.patch.object(box.imap, "uid", refuse), mock.patch.object(engine, "pause"):
            answer = b"[INUSE] try again"
            self.assertRaises(imapbox.MailboxError, worker.check, box)   # vorübergehend: später noch einmal
            self.assertTrue(worker.marks)
            answer = b"Too many user flags in mailbox"
            self.assertEqual(worker.check(box), 2)
            self.assertIn(spam, self.content("Junk"))
            self.assertIn(ham, self.content("INBOX"))
            self.assertEqual((worker.check(box), worker.learn(box)), (0, {"spam": 0, "ham": 0}))
        self.assertFalse(engine.Filter(worker.cfg, worker.account, worker.store).prepare(box).marks)   # auch nach Neustart
        self.user_move(spam, "Junk", "INBOX")
        self.assertEqual(worker.learn(box), {"spam": 0, "ham": 1})

    def test_no_more_markings_and_the_first_mail_is_spam(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        uid = box.imap.uid
        refuse = lambda command, *args: ("NO", [b"Too many user flags in mailbox"]) if command == "STORE" and "sf-" in args[-1] else uid(command, *args)
        spam = self.new("spam")
        with mock.patch.object(box.imap, "uid", refuse), mock.patch.object(engine, "pause"):
            self.assertEqual(worker.check(box), 1)
        self.assertIn(spam, self.content("Junk"))
        self.assertFalse(worker.marks)

    def test_marking_lost_while_moving(self):
        """Dann sieht es aus, als hätte der Nutzer sie hergelegt. Weder lernen noch dauernd neu laden."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        self.new("spam")
        worker.check(box)
        self.me.select("Junk")
        self.me.uid("STORE", "1:*", "-FLAGS.SILENT", "(sf-claim sf-spam)")
        with mock.patch.object(box, "fetch", wraps=box.fetch) as fetch:
            self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})
            self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})
        self.assertFalse([c for c in fetch.call_args_list if engine.WHOLE in c[0]])

    def test_server_hides_new_uid(self):
        """COPYUID ist nur empfohlen: verschoben ist trotzdem verschoben, und eine zweite Zustellung nicht zurückgeholt."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        real = box.imap.response

        def without_copyuid(code):
            answer = real(code)
            return (code, [None]) if code == "COPYUID" else answer
        when, raw = '"%s"' % time.strftime("%d-%b-%Y %H:%M:%S +0000", time.gmtime()), mail("spam", 4000)
        with mock.patch.object(box.imap, "response", without_copyuid), mock.patch.object(engine, "TWIN_SECONDS", 0):
            for _ in range(2):
                self.put("INBOX", raw, when=when)
                worker.check(box)
                self.assertEqual([r[8] for r in worker.store.verdicts(1)], ["verschoben"])
            self.assertEqual(worker.learn(box), {"spam": 0, "ham": 0})
        self.me.select("Junk")
        self.assertEqual(len(self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", "spam-4000@")[1][0].split()), 2)

    def test_emptied_junk_is_no_rescue(self):
        """Neue UID unbekannt, erste Zustellung schon gelöscht: die zweite kurz darauf ist trotzdem Spam."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        real, raw = box.imap.response, mail("spam", 4100)
        when = '"%s"' % time.strftime("%d-%b-%Y %H:%M:%S +0000", time.gmtime())
        with mock.patch.object(box.imap, "response", lambda c: (c, [None]) if c == "COPYUID" else real(c)):
            for _ in range(2):
                self.put("INBOX", raw, when=when)
                worker.check(box)
                self.assertEqual([r[8] for r in worker.store.verdicts(1)], ["verschoben"])
                self.me.select("Junk")
                self.me.uid("STORE", self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", "spam-4100@")[1][0],
                            "+FLAGS.SILENT", r"(\Deleted)")
                self.me.expunge()

    def test_copy_to_myself_makes_no_contact(self):
        self.put(SENT, b"From: Ich <ich@studio.example>\r\nTo: kunde@firma.example\r\nBcc: ich@studio.example\r\n\r\nHallo")
        worker, box = self.machine()
        worker.learn(box)
        self.assertTrue(worker.store.is_contact("kunde@firma.example"))
        self.assertFalse(worker.store.is_contact("ich@studio.example"))

    def test_folder_without_modseq(self):
        """RFC 7162, 3.1.2.2: Der Server kann CONDSTORE anbieten und es für einen Ordner trotzdem ablehnen."""
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        uid = box.imap.uid

        def refuse(command, *args):
            if any("MODSEQ" in str(a) or "UNCHANGEDSINCE" in str(a) for a in args):
                raise imaplib.IMAP4.error("UID command error: BAD [b'[NOMODSEQ]']")
            return uid(command, *args)
        spam, ham = self.new("spam"), self.new("ham")
        with mock.patch.object(box.imap, "uid", refuse), mock.patch.object(engine, "pause"):
            self.assertEqual(worker.check(box), 2)
        self.assertIn(spam, self.content("Junk"))
        self.assertIn(ham, self.content("INBOX"))
        self.assertFalse(worker.refused)

    def test_rescue_is_respected_by_both(self):
        self.train()
        a, b = self.machine("a"), self.machine("b")
        a[0].learn(a[1]), b[0].learn(b[1])
        spam = self.new("spam")
        a[0].check(a[1])
        self.user_move(spam, "Junk", "INBOX")
        for worker, box in (a, b, a, b):
            self.assertEqual(worker.check(box), 0)
            worker.learn(box)
        self.assertIn(spam, self.content("INBOX"))
        for worker, _ in (a, b):
            self.assertEqual(worker.store.totals(), (30, 31))   # beide haben die Korrektur gelernt


class SecondLookTest(ImapCase):
    """Schwankte der Filter, urteilt er noch einmal, sobald er Ähnliches gelernt hat"""
    WAVE = "webinar einladung dachsanierung foerderung hallenbau solarpark kontingent exklusiv rohschnitt termin bitte antwort"

    def setUp(self):
        super().setUp()
        patch = mock.patch("spamdizzle.store.MODEL_PAUSE", 0)
        patch.start()
        self.addCleanup(patch.stop)
        self.train()
        self.worker, self.box = self.machine()
        self.worker.learn(self.box)
        self.mail = self.new("ham", sender="info@neu.example", subject="einladung hallenbau", body=self.WAVE)
        self.worker.check(self.box)
        self.assertTrue(engine.WAVERED < self.row()["score"] < .9, self.row()["score"])
        self.assertIn("sf-ham" if self.row()["label"] == "ham" else "sf-unsure", self.content("INBOX")[self.mail])

    def row(self, worker=None):
        rows = [r for r in (worker or self.worker).store.mails(limit=99) if r["subject"] == "einladung hallenbau"]
        self.assertEqual(len(rows), 1)
        return rows[0]

    def more_of_it(self, worker=None, box=None):
        for i in range(6):
            self.put("Junk", mail("spam", 700 + i, sender="info@neu%d.example" % i, subject="einladung hallenbau", body=self.WAVE), when=OLD)
        (worker or self.worker).learn(box or self.box)

    def test_moved_once_it_knows_better(self):
        self.assertEqual(self.worker.check(self.box), 0)
        self.assertIn(self.mail, self.content("INBOX"))   # nichts Neues gelernt
        b, box_b = self.machine("b")
        b.learn(box_b)
        self.assertEqual(self.row(b)["action"], "andere Maschine")
        self.more_of_it()
        self.worker.check(self.box)
        self.assertNotIn(self.mail, self.content("INBOX"))
        self.assertEqual(self.content("Junk")[self.mail], ["sf-claim", "sf-spam"])
        self.assertEqual((self.row()["label"], self.row()["reason"], self.row()["action"]), ("spam", "nachträglich", "verschoben"))
        for worker, box in ((self.worker, self.box), (b, box_b)):   # der eigene Fund gilt noch nicht als bestätigt
            worker.learn(box)
            self.assertEqual(self.row(worker)["label"], "spam")
        before = [w.store.totals() for w in (self.worker, b)]
        self.user_move(self.mail, "Junk", "INBOX")
        for worker, box in ((self.worker, self.box), (b, box_b)) * 2:
            worker.learn(box)
            worker.check(box)
        self.assertIn(self.mail, self.content("INBOX"))
        self.assertEqual([w.store.totals()[1] - n[1] for w, n in zip((self.worker, b), before)], [1, 1])

    def test_lost_connection_is_no_reason_to_forget_it(self):
        self.more_of_it()
        with mock.patch.object(self.box, "move", side_effect=imaplib.IMAP4.abort("weg")):
            self.assertRaises(imaplib.IMAP4.abort, self.worker.check, self.box)
        self.assertIn(self.row()["label"], ("ham", "unsure"))   # steht weiter in der Liste
        self.assertEqual(self.content("INBOX")[self.mail], ["sf-claim"])
        with mock.patch.object(engine, "STUCK_SECONDS", -1):
            self.worker.learn(self.box)
        self.worker.store.learn("anderes", {"wort"}, "ham")
        self.worker.store.renew_model()
        self.worker.check(self.box)
        self.assertEqual(self.content("Junk")[self.mail], ["sf-claim", "sf-spam"])
        self.assertEqual((self.row()["label"], self.row()["action"]), ("spam", "verschoben"))

    def test_read_once_stays(self):
        self.me.select("INBOX")
        uid = self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", self.mail)[1][0]
        self.me.uid("STORE", uid, "+FLAGS", r"(\Seen)")
        self.worker.check(self.box)
        self.me.uid("STORE", uid, "-FLAGS", r"(\Seen)")   # als ungelesen gemerkt
        self.more_of_it()
        self.worker.check(self.box)
        self.assertIn(self.mail, self.content("INBOX"))

    def test_decided_or_flagged_stays(self):
        key = self.worker.store.mail(self.row()["id"])["key"]
        other = self.new("ham", sender="info@neu.example", subject="einladung hallenbau zwei", body=self.WAVE)
        self.worker.check(self.box)
        self.me.select("INBOX")
        self.me.uid("STORE", self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", other)[1][0], "+FLAGS", r"(\Flagged)")
        self.worker.store.learn(key, ["hallenbau"], "ham")
        self.more_of_it()
        self.worker.check(self.box)
        self.assertLessEqual({self.mail, other}, set(self.content("INBOX")))

    def test_trial_run_only_notes_it(self):
        worker, box = self.machine("probe", active=False)
        worker.learn(box)
        fresh = self.new("ham", sender="info@neu.example", subject="einladung hallenbau", body=self.WAVE)
        worker.check(box)
        noted = lambda: [(r["label"], r["reason"]) for r in worker.store.mails(limit=99) if r["action"] == "Probelauf"]
        self.assertNotEqual(noted()[0][0], "spam")
        self.more_of_it(worker, box)
        worker.check(box)
        self.assertEqual(self.content("INBOX")[fresh], [])
        self.assertEqual(noted(), [("spam", "nachträglich")])


class AsideTest(ImapCase):
    """Unsichere Mails von Unbekannten kommen auf Wunsch in einen eigenen Ordner"""
    NAME, WAVE = "Vielleicht Späm", SecondLookTest.WAVE

    def machine(self, name="a", active=True, folder=NAME, **options):
        return super().machine(name, active, self.account(maybe_folder=folder), unsure_threshold=engine.WAVERED, **options)

    def setUp(self):
        super().setUp()
        patch = mock.patch("spamdizzle.store.MODEL_PAUSE", 0)
        patch.start()
        self.addCleanup(patch.stop)
        self.train()
        (self.a, self.box_a), (self.b, self.box_b) = self.machine("a"), self.machine("b")
        self.both_learn()

    def both_learn(self):
        self.a.learn(self.box_a)
        self.b.learn(self.box_b)

    def odd(self, sender="info@neu.example"):
        return self.new("ham", sender=sender, subject="einladung hallenbau", body=self.WAVE)

    def content(self, folder):
        return super().content(imapbox.encode_folder(folder))

    def user_move(self, start, source, target):
        super().user_move(start, imapbox.encode_folder(source), imapbox.encode_folder(target))

    def exists(self):
        return any(imapbox.encode_folder(self.NAME).encode() in line for line in self.me.list()[1])

    def row(self, worker=None):
        rows = [r for r in (worker or self.a).store.mails(limit=99) if r["subject"] == "einladung hallenbau"]
        self.assertEqual(len(rows), 1)
        return rows[0]

    def learned(self):
        key = self.a.store.mail(self.row()["id"])["key"]
        return [(w.store.learned_as(key) or (None,))[0] for w in (self.a, self.b)]

    def rounds(self, n=2):
        for _ in range(n):
            for worker, box in ((self.a, self.box_a), (self.b, self.box_b)):
                worker.learn(box)
                worker.check(box)

    def test_set_aside_and_left_alone(self):
        self.assertFalse(self.exists())   # entsteht erst, wenn er gebraucht wird
        start, spam, ham = self.odd(), self.new("spam"), self.new("ham")
        self.a.check(self.box_a)
        self.assertEqual(self.content(self.NAME), {start: ["sf-maybe", "sf-unsure"]})
        self.assertIn(b"Vielleicht", b"".join(self.me.lsub()[1]))
        self.assertIn(spam, self.content("Junk"))
        self.assertIn(ham, self.content("INBOX"))
        self.assertEqual((self.row()["label"], self.row()["action"]), ("unsure", "beiseitegelegt"))
        self.rounds()
        self.assertEqual(self.content(self.NAME), {start: ["sf-maybe", "sf-unsure"]})
        self.assertEqual((self.row(self.b)["label"], self.row(self.b)["action"]), ("unsure", "andere Maschine"))
        self.assertEqual(self.learned(), [None, None])
        self.assertNotIn(self.NAME, self.machine("c")[0].unused_folders)

    def test_mail_bomb(self):
        """Ab der 25. Mail von lauter Fremden wandert der Rest beiseite, außer es könnte die eine sein, um die es geht"""
        confirm = lambda i, subject: self.new("ham", sender="hallo@liste%d.example" % i, subject=subject)
        early = [confirm(i, "projekt freigabe") for i in range(30)]
        self.a.check(self.box_a)   # der erste Stapel hat zehn, der dritte bringt es an den Tag
        self.assertEqual({s for s in early if s in self.content("INBOX")}, set(early[:20]))
        late, order, friend = confirm(100, "projekt freigabe"), confirm(101, "bestellung projekt"), self.new("ham")
        self.a.check(self.box_a)
        inbox = self.content("INBOX")
        self.assertEqual([s in inbox for s in (late, order, friend)], [False, True, True])
        rows = [r for r in self.a.store.mails(limit=99) if r["reason"] == "Mailflut"]
        self.assertEqual((len(rows), {(r["label"], r["action"]) for r in rows}), (11, {("unsure", "beiseitegelegt")}))
        # Danach holt der zweite Blick sie nicht zurück, und gelernt wird daraus nichts
        self.a.store.set("recent:t", "[]")
        self.a.store.learn("noch eine", {"wort"}, "ham")
        self.a.store.renew_model()
        self.rounds()
        self.assertEqual(len(self.content(self.NAME)), 11)
        self.assertTrue(all(w.store.learned_as(self.a.store.mail(r["id"])["key"]) is None for r in rows for w in (self.a, self.b)))

    def test_known_senders_stay(self):
        self.a.store.learn("frueher", {"from:@neu.example", "from:frau@neu.example"}, "ham")
        start = self.odd()
        self.a.check(self.box_a)
        self.assertEqual((self.row()["label"], self.row()["action"]), ("unsure", "behalten"))
        self.assertEqual(self.content("INBOX")[start], ["sf-unsure"])
        self.assertFalse(self.exists())

    def test_only_if_wanted_and_active(self):
        for name, options in (("aus", {"folder": ""}), ("probe", {"active": False})):
            worker, box = self.machine(name, **options)
            worker.learn(box)
            start = self.odd()
            worker.check(box)
            self.assertIn(start, self.content("INBOX"))
            self.assertEqual(self.new_folders(), [])

    def new_folders(self):
        return [n for _, n in self.box_a.folders() if n not in ("INBOX", "Junk", "Archive", SENT)]

    def decided(self, target, label):
        start = self.odd()
        self.a.check(self.box_a)
        self.b.learn(self.box_b)
        self.user_move(start, self.NAME, target)
        self.rounds()
        self.assertIn(start, self.content(target))
        self.assertEqual(self.learned(), [label, label])
        self.assertEqual([self.row(w)["label"] for w in (self.a, self.b)], ["unsure"] * 2)

    def test_dragged_to_the_inbox(self):
        self.decided("INBOX", "ham")

    def test_dragged_to_junk(self):
        self.decided("Junk", "spam")

    def test_user_decides_in_the_browser(self):
        start = self.odd()
        self.a.check(self.box_a)
        entry = self.a.store.mail(self.row()["id"])
        for spam, folder, label in ((True, "Junk", "spam"), (False, "INBOX", "ham")):
            self.assertEqual(self.a.correct(self.box_a, entry["key"], entry["received"], spam), "moved")
            self.rounds()
            self.assertIn(start, self.content(folder))
            self.assertEqual(self.learned(), [label, label])

    def test_fetched_from_there_in_the_browser(self):
        start = self.odd()
        self.a.check(self.box_a)
        entry = self.a.store.mail(self.row()["id"])
        self.assertEqual(self.a.correct(self.box_a, entry["key"], entry["received"], False), "moved")
        self.rounds()
        self.assertIn(start, self.content("INBOX"))
        self.assertEqual(self.learned(), ["ham", "ham"])
        self.assertEqual(self.content(self.NAME), {})

    def test_second_look(self):
        start = self.odd()
        self.a.check(self.box_a)
        self.b.learn(self.box_b)
        for i in range(6):
            self.put("Junk", mail("spam", 700 + i, sender="info@neu%d.example" % i, subject="einladung hallenbau", body=self.WAVE), when=OLD)
        self.rounds()
        self.assertEqual(self.content(self.NAME), {})
        self.assertLessEqual({"sf-claim", "sf-spam"}, set(self.content("Junk")[start]))
        self.assertEqual((self.row()["label"], self.row()["reason"], self.row()["action"]), ("spam", "nachträglich", "verschoben"))
        self.assertEqual(self.row(self.b)["label"], "spam")
        self.assertEqual(self.learned(), [None, None])   # der eigene Fund gilt noch nicht als bestätigt
        self.user_move(start, "Junk", "INBOX")
        self.rounds()
        self.assertIn(start, self.content("INBOX"))
        self.assertEqual(self.learned(), ["ham", "ham"])

    def test_comes_back_even_if_the_server_hides_new_uids(self):
        """COPYUID ist nur empfohlen, und mancher Server antwortet unverständlich"""
        real = imaplib.IMAP4.response

        def garbled(connection, code):
            answer = real(connection, code)
            return (code, [b"1798213374 31,31:32 1,1:2"]) if code == "COPYUID" and answer[1] != [None] else answer
        with mock.patch.object(imaplib.IMAP4, "response", garbled):
            self.test_comes_back_once_it_is_known()

    def test_an_unreadable_neighbour_does_not_stop_everything(self):
        """Der Server verrät nicht, wohin die Mail kam, und beim Suchen gibt er eine andere nicht heraus"""
        self.odd()
        self.a.check(self.box_a)
        response, uid, box = imaplib.IMAP4.response, imaplib.IMAP4.uid, self.box_a

        def refuse(connection, command, *args):
            if connection is box.imap and command == "FETCH" and box.folder == self.NAME and "HEADER.FIELDS" in args[1]:
                return "NO", [b"[SERVERBUG]"]
            return uid(connection, command, *args)
        with mock.patch.object(imaplib.IMAP4, "response", lambda c, code: (code, [None]) if code == "COPYUID" and response(c, code) else response(c, code)), \
                mock.patch.object(imaplib.IMAP4, "uid", refuse):
            start, spam = self.odd(), self.new("spam")
            self.assertEqual(self.a.check(box), 2)
        self.assertIn(start, self.content(self.NAME))
        self.assertIn("sf-spam", self.content("Junk")[spam])

    def test_comes_back_once_it_is_known(self):
        """Der Nutzer holt eine zurück, die übrigen vom selben Absender kommen von selbst, gelten aber nicht als seine Entscheidung"""
        first, second = self.odd(), self.new("ham", sender="info@neu.example", subject="dachsanierung", body=self.WAVE)
        self.a.check(self.box_a)
        self.assertEqual(set(self.content(self.NAME)), {first, second})
        self.b.learn(self.box_b)
        for i in range(8):   # von dort kommt nun öfter Erwünschtes
            self.put("Archive", mail("ham", 800 + i, sender="info@neu.example", subject="einladung hallenbau", body=self.WAVE), when=OLD)
        self.user_move(first, self.NAME, "INBOX")
        before = self.a.store.totals()[1]
        self.rounds()
        self.assertEqual(self.a.store.totals()[1], before + 9)
        self.assertEqual(self.content(self.NAME), {})
        self.assertEqual(self.content("INBOX")[second], ["sf-ham"])
        rows = [[(r["label"], r["action"]) for r in w.store.mails(limit=99) if r["subject"] == "dachsanierung"] for w in (self.a, self.b)]
        self.assertEqual(rows, [[("ham", "zurückgelegt")], [("ham", "andere Maschine")]])
        self.user_move(second, "INBOX", "Junk")   # doch Spam, sagt der Nutzer
        self.rounds()
        self.assertEqual(self.a.store.totals()[1], before + 9)
        self.assertIn(second, self.content("Junk"))

    def test_died_while_bringing_back(self):
        start = self.odd()
        self.a.check(self.box_a)
        self.b.learn(self.box_b)
        for i in range(8):
            self.put("Archive", mail("ham", 800 + i, sender="info@neu.example", subject="einladung hallenbau", body=self.WAVE), when=OLD)
        self.a.learn(self.box_a)
        with mock.patch.object(self.a, "confirm_back", side_effect=OSError), self.assertRaises(OSError):
            self.a.check(self.box_a)
        self.assertEqual(self.content("INBOX")[start], ["sf-claim", "sf-maybe"])
        self.b.learn(self.box_b)
        self.assertEqual(self.content("INBOX")[start], ["sf-ham"])
        self.assertEqual(self.learned(), [None, None])

    def test_read_there_stays_there(self):
        start = self.odd()
        self.a.check(self.box_a)
        self.me.select(imapbox.encode_folder('"%s"' % self.NAME))
        self.me.uid("STORE", "1:*", "+FLAGS", r"(\Seen)")
        for i in range(6):
            self.put("Junk", mail("spam", 700 + i, sender="info@neu%d.example" % i, subject="einladung hallenbau", body=self.WAVE), when=OLD)
        self.rounds()
        self.assertIn(start, self.content(self.NAME))

    def test_machine_died_in_between(self):
        start = self.odd()
        with mock.patch.object(self.a, "confirm_maybe", side_effect=OSError), self.assertRaises(OSError):
            self.a.check(self.box_a)
        self.assertEqual(self.content(self.NAME), {start: ["sf-claim"]})
        self.b.prepare(self.box_b)
        self.b.learn(self.box_b)
        self.assertEqual(self.content(self.NAME), {start: ["sf-maybe", "sf-unsure"]})
        # Beim zweiten Blick reserviert und nicht mehr dazu gekommen
        self.box_a.select(self.NAME, readonly=False)
        uid = self.box_a.search("ALL")
        self.box_a.mark(uid, add="sf-claim")
        self.b.learn(self.box_b)
        self.assertIn("sf-claim", self.content(self.NAME)[start])   # vielleicht ist die andere gerade dabei
        with mock.patch.object(engine, "STUCK_SECONDS", -1):
            self.b.learn(self.box_b)
        self.assertEqual(self.content(self.NAME)[start], ["sf-maybe", "sf-unsure"])
        self.user_move(start, self.NAME, "Junk")
        self.rounds(1)
        self.assertEqual((self.b.store.learned_as(self.b.store.mail(self.row(self.b)["id"])["key"]))[0], "spam")

    def test_folder_not_usable(self):
        start = self.odd()
        with mock.patch.object(self.box_a, "create", side_effect=imapbox.MailboxError("CREATE: Permission denied")), \
                self.assertLogs("spamdizzle", "WARNING"):
            self.a.check(self.box_a)
        self.assertEqual(self.content("INBOX")[start], ["sf-unsure"])
        self.assertEqual(self.row()["action"], "behalten")
        with self.assertRaisesRegex(imapbox.MailboxError, "eigener Ordner"):
            self.machine("d", folder="Archive")

    def test_deleted_folder_comes_back(self):
        self.odd()
        self.a.check(self.box_a)
        self.me.select("INBOX")
        self.me.delete(imapbox.encode_folder('"%s"' % self.NAME))
        self.a.learn(self.box_a)
        start = self.odd("info@anders.example")
        self.a.check(self.box_a)
        self.assertIn(start, self.content(self.NAME))

    def test_both_at_the_same_moment(self):
        starts = {self.odd("info@neu%d.example" % i) for i in range(12)}
        problems = []

        def go(worker, box):
            try:
                worker.check(box)
            except Exception as e:
                problems.append(e)
        with mock.patch("spamdizzle.engine.pause"):
            threads = [threading.Thread(target=go, args=one) for one in ((self.a, self.box_a), (self.b, self.box_b))]
            [t.start() for t in threads]
            [t.join() for t in threads]
        self.assertEqual(problems, [])
        # Sehr selten geben beide im selben Augenblick nach. Dann bleibt die Reservierung liegen, wie absichtlich hier:
        both = self.odd("info@beide.example")
        self.me.select("INBOX")
        self.me.uid("STORE", self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", both)[1][0], "+FLAGS", "(sf-claim)")
        self.rounds()
        self.assertEqual(self.content("INBOX")[both], ["sf-claim"])
        with mock.patch.object(engine, "STUCK_SECONDS", -1):
            self.rounds()
        starts.add(both)
        aside = self.content(self.NAME)
        self.assertEqual(set(aside), starts)
        self.assertEqual({tuple(m) for m in aside.values()}, {("sf-maybe", "sf-unsure")})


class NewsTest(ImapCase):
    """Erwünschte Newsletter kommen auf Wunsch in einen eigenen Ordner, und wer hineingehört, lernt er vom Nutzer"""
    NAME, OFF = "Newsletter", "List-Unsubscribe: <https://shop.example/weg>\r\n"

    def machine(self, name="a", active=True, folder=NAME, **options):
        return super().machine(name, active, self.account(news_folder=folder), **options)

    def setUp(self):
        super().setUp()
        patch = mock.patch("spamdizzle.store.MODEL_PAUSE", 0)
        patch.start()
        self.addCleanup(patch.stop)
        self.train()
        (self.a, self.box_a), (self.b, self.box_b) = self.machine("a"), self.machine("b")
        self.rounds(1)

    def rounds(self, n=2):
        for _ in range(n):
            for worker, box in ((self.a, self.box_a), (self.b, self.box_b)):
                worker.learn(box)
                worker.check(box)

    def news(self, sender="post@shop.example", subject="neues projekt storyboard", headers=OFF):
        return self.new("ham", sender=sender, subject=subject, headers=headers)

    def where(self, start):
        return next(folder for folder in (self.NAME, "INBOX", "Junk") if folder in self.folders() and start in self.content(folder))

    def folders(self):
        return [n for _, n in self.box_a.folders()]

    def test_newsletters_and_nothing_else(self):
        plain, spam = self.new("ham"), self.new("spam", headers=self.OFF)
        self.a.check(self.box_a)
        self.assertNotIn(self.NAME, self.folders())   # entsteht erst, wenn er gebraucht wird
        news, bill = self.news(), self.news(subject="Ihre Rechnung zum projekt")
        talk = self.news(headers=self.OFF + "List-Post: <mailto:liste@verein.example>\r\n")
        self.a.check(self.box_a)
        self.assertEqual(self.content(self.NAME), {news: ["sf-ham", "sf-news"]})
        self.assertLessEqual({plain, bill, talk}, set(self.content("INBOX")))
        self.assertIn(spam, self.content("Junk"))
        self.rounds()
        self.assertEqual(self.content(self.NAME), {news: ["sf-ham", "sf-news"]})
        actions = [[r["action"] for r in w.store.mails(limit=99) if r["subject"] == "neues projekt storyboard" and r["label"] == "ham"] for w in (self.a, self.b)]
        self.assertEqual([sorted(a)[-1] for a in actions], ["einsortiert", "andere Maschine"])
        self.assertEqual([w.store.habit("t", "post@shop.example") for w in (self.a, self.b)], [None, None])   # was er selbst hinlegt, sagt nichts
        self.assertNotIn(self.NAME, self.machine("c")[0].unused_folders)

    def test_dragged_back_stays_from_now_on(self):
        first = self.news()
        self.a.check(self.box_a)
        self.user_move(first, self.NAME, "INBOX")
        self.rounds()
        self.assertEqual(self.where(first), "INBOX")
        for worker, box in ((self.a, self.box_a), (self.b, self.box_b)):
            second, other = self.news(), self.news("post@anders%s.example" % worker.cfg.min_trained)
            worker.check(box)
            self.assertEqual((self.where(second), self.where(other)), ("INBOX", self.NAME))

    def test_dragged_there_brings_the_others_too(self):
        first = self.news("chef@verein.example", headers="")
        self.rounds()
        self.assertEqual(self.where(first), "INBOX")
        self.user_move(first, "INBOX", self.NAME) if self.NAME in self.folders() else (self.me.create(self.NAME), self.user_move(first, "INBOX", self.NAME))
        self.rounds()
        self.assertEqual(self.content(self.NAME), {first: ["sf-news"]})
        for worker, box in ((self.a, self.box_a), (self.b, self.box_b)):
            second, bill = self.news("chef@verein.example", headers=""), self.news("chef@verein.example", "Rechnung projekt", "")
            worker.check(box)
            self.assertEqual((self.where(second), self.where(bill)), (self.NAME, "INBOX"))
        self.user_move(first, self.NAME, "INBOX")   # doch nicht
        self.rounds()
        self.assertEqual([w.store.habit("t", "chef@verein.example") for w in (self.a, self.b)], [False, False])

    def habits(self, who="post@shop.example"):
        return [w.store.habit("t", who) for w in (self.a, self.b)]

    def test_there_and_back_again(self):
        """Hinaus und doch wieder hinein: Es gilt, was der Nutzer zuletzt getan hat"""
        first = self.news()
        self.a.check(self.box_a)
        for source, target, habit in ((self.NAME, "INBOX", False), ("INBOX", self.NAME, True), (self.NAME, "INBOX", False)):
            self.user_move(first, source, target)
            self.rounds()
            self.assertEqual((self.habits(), self.content(target)[first]), ([habit] * 2, ["sf-news"]))

    def test_out_of_junk_there_and_on_to_the_inbox(self):
        """Auch bei einer Mail, die der Filter zuerst für Spam hielt, zählt der letzte Schritt"""
        self.me.create(self.NAME)
        self.rounds()
        start, who = self.new("spam", sender="blatt@verein.example", headers=self.OFF), "blatt@verein.example"
        self.a.check(self.box_a)
        for source, target, habit in (("Junk", self.NAME, True), (self.NAME, "INBOX", False), ("INBOX", self.NAME, True)):
            self.user_move(start, source, target)
            self.rounds()
            self.assertEqual((self.habits(who), self.where(start)), ([habit] * 2, target))

    def test_cut_off_while_marking(self):
        """Reißt die Verbindung zwischen zwei Markierungen ab, weiß die andere Maschine trotzdem, dass es der Nutzer war"""
        self.me.create(self.NAME)
        self.rounds()
        for cut, who in enumerate(("eins@verein.example", "zwei@verein.example", "drei@verein.example")):
            start = self.new("ham", sender=who)
            self.a.check(self.box_a)
            self.assertEqual(self.content("INBOX")[start], ["sf-ham"])
            self.user_move(start, "INBOX", self.NAME)
            real, stores = self.box_a.imap.uid, []

            def uid(command, *args):
                if command == "STORE":
                    stores.append(args)
                    if len(stores) > cut:
                        raise imaplib.IMAP4.abort("weg")
                return real(command, *args)
            with mock.patch.object(self.box_a.imap, "uid", side_effect=uid), contextlib.suppress(imaplib.IMAP4.abort):
                self.a.learn(self.box_a)
            self.rounds()
            self.assertEqual((self.habits(who), self.content(self.NAME)[start]), ([True, True], ["sf-news"]), cut)

    def second_look(self):
        """Eine abgelegte Mail, die sich nachträglich als Spam herausstellt"""
        start = self.new("ham", sender="info@neu.example", subject="einladen hallenbau", body=SecondLookTest.WAVE, headers=self.OFF)
        self.a.check(self.box_a)
        self.assertEqual(self.content(self.NAME)[start], ["sf-ham", "sf-news"])
        for i in range(6):
            self.put("Junk", mail("spam", 700 + i, sender="info@neu%d.example" % i, subject="einladen hallenbau", body=SecondLookTest.WAVE), when=OLD)
        self.a.learn(self.box_a)
        return start

    def test_second_look_that_fails_is_no_habit(self):
        """Der Spamordner nimmt sie nicht, oder die Verbindung reißt ab: Das hat nicht der Nutzer entschieden"""
        start, real = self.second_look(), self.box_a.move

        def full(uid, target):
            if target == "Junk":
                raise imapbox.MailboxError("MOVE: [OVERQUOTA] Quota exceeded")
            return real(uid, target)
        with mock.patch.object(self.box_a, "move", side_effect=full) as move, mock.patch.object(self.box_a, "move_all", return_value={}):
            self.a.check(self.box_a)
        self.assertEqual((move.call_count, self.content(self.NAME)[start]), (1, ["sf-ham", "sf-news"]))
        self.rounds()
        self.assertEqual(self.habits("info@neu.example"), [None, None])

    def test_second_look_cut_off_is_no_habit(self):
        start = self.second_look()
        with mock.patch.object(self.box_a, "move", side_effect=imaplib.IMAP4.abort("weg")):
            self.assertRaises(imaplib.IMAP4.abort, self.a.check, self.box_a)
        with mock.patch.object(engine, "STUCK_SECONDS", -1):
            self.b.learn(self.box_b)
            self.b.learn(self.box_b)
        self.assertEqual((self.habits("info@neu.example"), self.content(self.NAME)[start]), ([None, None], ["sf-ham", "sf-news"]))

    def test_out_of_junk_into_a_new_folder(self):
        """Aus dem Spamordner gerettet, gleich in den eben erst angelegten Ordner"""
        raw = mail("ham", 900, sender="blatt@verein.example", headers=self.OFF)
        self.put("Junk", raw)
        self.rounds()
        key = tokenizer.message_key(tokenizer.parse(raw))
        self.assertEqual([w.store.learned_as(key)[0] for w in (self.a, self.b)], ["spam", "spam"])
        self.me.create(self.NAME)
        self.user_move("ham-900@", "Junk", self.NAME)
        self.rounds()
        self.assertEqual(([w.store.learned_as(key)[0] for w in (self.a, self.b)], self.habits("blatt@verein.example")), (["ham", "ham"], [True, True]))

    def test_own_find_out_of_junk(self):
        """Der Filter hielt sie für Spam, der Nutzer legt sie zu den Newslettern"""
        self.me.create(self.NAME)
        self.rounds()
        start = self.new("spam", sender="blatt@verein.example", headers=self.OFF)
        self.a.check(self.box_a)
        self.assertEqual(self.where(start), "Junk")
        self.user_move(start, "Junk", self.NAME)
        self.rounds(3)
        self.assertEqual((self.habits("blatt@verein.example"), self.where(start)), ([True, True], self.NAME))
        key = self.a.store.mails(limit=1)[0]["id"]
        self.assertEqual([w.store.learned_as(self.a.store.mail(key)["key"])[0] for w in (self.a, self.b)], ["ham", "ham"])

    def test_moved_during_the_trial(self):
        self.me.create(self.NAME)
        worker, box = self.machine("probe", active=False)
        worker.learn(box)
        first = self.new("ham", sender="chef@verein.example")
        self.user_move(first, "INBOX", self.NAME)
        worker.learn(box)
        self.assertEqual((worker.store.habit("t", "chef@verein.example"), self.content(self.NAME)[first]), (True, []))
        worker.cfg.active = True
        worker.learn(box)
        self.assertEqual(self.content(self.NAME)[first], ["sf-news"])
        self.user_move(first, self.NAME, "INBOX")
        worker.learn(box)
        self.assertIs(worker.store.habit("t", "chef@verein.example"), False)

    def test_the_one_mail_in_a_flood(self):
        """Worum es dem Betrüger geht, bleibt im Posteingang, auch wenn man sie abbestellen könnte"""
        self.a.flood.see([(time.time(), "x%d.example" % i) for i in range(40)])
        order = self.new("ham", sender="service@zahldienst.example", subject="Transaction projekt freigabe", headers=self.OFF)
        self.a.check(self.box_a)
        self.assertEqual(self.where(order), "INBOX")

    def test_a_folder_that_was_there_before(self):
        self.me.create(self.NAME)
        self.put(self.NAME, mail("ham", 800, sender="blatt@verein.example"), r"(\Seen)", OLD)
        self.put(self.NAME, mail("ham", 801, sender="ungelesen@verein.example"), "", OLD)
        worker, box = self.machine("neu")
        worker.learn(box)
        keys = [tokenizer.message_key(tokenizer.parse(mail("ham", n, sender=s))) for n, s in ((800, "blatt@verein.example"), (801, "ungelesen@verein.example"))]
        self.assertEqual([worker.store.learned_as(k) is not None for k in keys], [True, False])   # Ungelesenes kann noch Spam sein
        fresh = self.news("blatt@verein.example", headers="")
        worker.check(box)
        self.assertEqual(self.where(fresh), self.NAME)

    def test_contacts_and_allowed_senders_stay(self):
        self.a.store.add_contacts({"freund@shop.example"})
        self.a.cfg.allow = ["wichtig.example"]
        starts = [self.news(s) for s in ("freund@shop.example", "post@wichtig.example")]
        self.a.check(self.box_a)
        self.assertEqual([self.where(s) for s in starts], ["INBOX"] * 2)

    def test_dragged_from_there_to_junk_and_back(self):
        start = self.news()
        self.a.check(self.box_a)
        key = self.a.store.mail(next(r["id"] for r in self.a.store.mails(limit=99) if r["action"] == "einsortiert"))["key"]
        learned = lambda: [(w.store.learned_as(key) or (None,))[0] for w in (self.a, self.b)]
        self.user_move(start, self.NAME, "Junk")
        self.rounds()
        self.assertEqual(learned(), ["spam", "spam"])
        self.user_move(start, "Junk", self.NAME)
        self.rounds()
        self.assertEqual((learned(), self.where(start)), (["ham", "ham"], self.NAME))

    def test_found_spam_dragged_there_is_wanted(self):
        self.news()   # damit es den Ordner gibt
        start = self.new("spam")
        self.a.check(self.box_a)
        self.assertEqual(self.where(start), "Junk")
        key = self.a.store.mail(next(r["id"] for r in self.a.store.mails(limit=99) if r["label"] == "spam"))["key"]
        self.user_move(start, "Junk", self.NAME)
        self.rounds()
        self.assertEqual([w.store.learned_as(key)[0] for w in (self.a, self.b)], ["ham", "ham"])
        self.assertEqual(self.where(start), self.NAME)

    def test_only_if_wanted_active_and_possible(self):
        for name, options in (("aus", {"folder": ""}), ("probe", {"active": False})):
            worker, box = self.machine(name, **options)
            worker.learn(box)
            start = self.news()
            worker.check(box)
            self.assertIn(start, self.content("INBOX"))
        self.assertNotIn(self.NAME, self.folders())
        start = self.news()
        with mock.patch.object(self.box_a, "create", side_effect=imapbox.MailboxError("CREATE: Permission denied")), self.assertLogs("spamdizzle", "WARNING"):
            self.a.check(self.box_a)
        self.assertEqual(self.content("INBOX")[start], ["sf-ham"])
        with self.assertRaisesRegex(imapbox.MailboxError, "eigener Ordner"):
            self.machine("d", folder="Archive")

    def test_corrected_in_the_browser(self):
        start = self.news()
        self.a.check(self.box_a)
        entry = self.a.store.mail(next(r["id"] for r in self.a.store.mails(limit=99) if r["action"] == "einsortiert"))
        self.assertEqual(self.a.correct(self.box_a, entry["key"], entry["received"], False), "there")
        self.assertEqual(self.content(self.NAME), {start: ["sf-ham", "sf-news"]})
        self.assertEqual(self.a.correct(self.box_a, entry["key"], entry["received"], True), "moved")
        self.rounds()
        self.assertEqual([w.store.learned_as(entry["key"])[0] for w in (self.a, self.b)], ["spam", "spam"])
        self.assertEqual(self.where(start), "Junk")

    def test_machine_died_in_between(self):
        start = self.news()
        with mock.patch.object(self.a, "confirm_news", side_effect=OSError), self.assertRaises(OSError):
            self.a.check(self.box_a)
        self.assertEqual(self.content(self.NAME), {start: ["sf-claim"]})
        self.b.prepare(self.box_b)
        self.b.learn(self.box_b)
        self.assertEqual(self.content(self.NAME), {start: ["sf-ham", "sf-news"]})
        self.assertIsNone(self.b.store.habit("t", "post@shop.example"))

    def test_both_at_the_same_moment(self):
        starts, problems = {self.news("post@shop%d.example" % i) for i in range(12)}, []

        def go(worker, box):
            try:
                worker.check(box)
            except Exception as e:
                problems.append(e)
        with mock.patch("spamdizzle.engine.pause"):
            threads = [threading.Thread(target=go, args=one) for one in ((self.a, self.box_a), (self.b, self.box_b))]
            [t.start() for t in threads]
            [t.join() for t in threads]
        self.assertEqual(problems, [])
        with mock.patch.object(engine, "STUCK_SECONDS", -1):   # sehr selten geben beide im selben Augenblick nach
            self.rounds(3)
        self.assertEqual(self.content(self.NAME), {start: ["sf-ham", "sf-news"] for start in starts})

    def test_second_look(self):
        wave = SecondLookTest.WAVE
        start = self.new("ham", sender="info@neu.example", subject="einladen hallenbau", body=wave, headers=self.OFF)
        self.a.check(self.box_a)
        if self.where(start) == "INBOX":   # für die Prüfung hier zählt nur, dass er schwankte und sie dort liegt
            self.skipTest("gilt schon als unsicher")
        for i in range(6):
            self.put("Junk", mail("spam", 700 + i, sender="info@neu%d.example" % i, subject="einladung hallenbau", body=wave), when=OLD)
        self.rounds()
        self.assertEqual(self.where(start), "Junk")


class QuietTest(ImapCase):
    """Solange nichts Neues kommt, wird auch nichts noch einmal geladen: Sonst liefe die Leitung Tag und Nacht"""

    def test_first_start_leaves_old_mail_alone(self):
        """Im Posteingang liegen vielleicht Zehntausende: Ob etwas davon einmal im Spamordner lag, sieht er nicht nach"""
        self.train()
        worker, box = self.machine()
        looked, real = [], box.fetch

        def fetch(uids, item, size=0):
            if item == engine.KEY_FIELDS and box.folder == "INBOX":
                looked.append(len(uids))
            return real(uids, item, size)
        with mock.patch.object(box, "fetch", fetch):
            for _ in range(2):
                worker.learn(box)
                worker.check(box)
            self.assertEqual(looked, [])
            self.new("ham")
            worker.learn(box)
            self.assertEqual(looked, [1])

    def test_nothing_new_nothing_loaded(self):
        with mock.patch("spamdizzle.store.MODEL_PAUSE", 0):
            for i in range(60, 75):   # mehr, als er beim ersten Mal ansieht
                self.put("INBOX", mail("ham", i), "", OLD)
            self.train()
            own = self.account(news_folder="Newsletter", maybe_folder="Vielleicht Spam")
            machines = [self.machine(name, account=own, unsure_threshold=engine.WAVERED, learn_max=40) for name in "ab"]

            def rounds(n):
                for _ in range(n):
                    for worker, box in machines:
                        worker.learn(box)
                        worker.check(box)
            rounds(2)
            for i in range(3):
                self.new("spam")
                self.new("ham")
                self.new("ham", sender="post@shop%d.example" % i, subject="neues projekt storyboard", headers=NewsTest.OFF)
                self.new("ham", sender="info@neu%d.example" % i, subject="einladung hallenbau", body=SecondLookTest.WAVE)
            rounds(2)
            folders = {name for _, name in machines[0][1].folders()}
            self.assertLessEqual({"Newsletter", "Vielleicht Spam"}, folders)
            moved = next(iter(self.content("Newsletter")))
            self.user_move(moved, "Newsletter", "INBOX")
            self.user_move(next(iter(self.content("Vielleicht Spam"))), "Vielleicht Spam", "INBOX")
            rounds(3)
            before, again = {name: self.content(name) for name in folders}, []
            for worker, box in machines:
                with mock.patch.object(box, "fetch", side_effect=lambda uids, item, size=0: again.append((box.folder, item, uids)) or []), \
                        mock.patch.object(box, "mark", side_effect=lambda uids, add="", remove="": uids and again.append((box.folder, add, remove, uids))):
                    for _ in range(2):
                        worker.learn(box)
                        worker.check(box)
            self.assertEqual(again, [])
            self.assertEqual({name: self.content(name) for name in folders}, before)


class ChaosTest(AsideTest):
    """Zwei Maschinen und ein Nutzer in zufälliger Reihenfolge, dazu Verbindungen, die mitten in der Arbeit abreißen,
    eine volle Platte und Maschinen, die in den Probelauf wechseln und wieder zurück.
    CHAOS=100 python3 -m unittest tests.test_imap.ChaosTest  läuft entsprechend länger."""
    ROUNDS = 80

    def setUp(self):
        super().setUp()
        patch = mock.patch("spamdizzle.engine.pause")
        patch.start()
        self.addCleanup(patch.stop)

    NEWS = "Newsletter"

    def account(self, **options):
        return super().account(news_folder=self.NEWS, **options)

    def places(self):
        """{Message-ID: [(Ordner, UID, Markierungen)]}"""
        out = {}
        for folder in ("INBOX", "Junk", self.NAME, self.NEWS):
            if self.me.select(imapbox.encode_folder('"%s"' % folder), readonly=True)[0] != "OK":
                continue
            for part in self.me.uid("FETCH", "1:*", "(UID FLAGS BODY.PEEK[HEADER.FIELDS (MESSAGE-ID)])")[1]:
                if isinstance(part, tuple):
                    uid, flags = re.search(rb"UID (\d+)", part[0]).group(1), re.search(rb"FLAGS \(([^)]*)\)", part[0]).group(1)
                    out.setdefault(re.search(rb"<([^>]*)>", part[1]).group(1), []).append((folder, uid, set(flags.decode().split()) - {r"\Recent"}))
        return out

    def work(self, name, job, cut=None):
        """cut: beim wievielten Befehl die Verbindung abreißt, und ob er noch gewirkt hat. Oder None statt dessen: Von da
        an lässt sich nichts mehr speichern."""
        worker, box = getattr(self, name), getattr(self, "box_" + name)
        if cut and cut[1] is None:
            write, turns = worker.store.transaction, itertools.count(1)

            def transaction():
                if next(turns) < cut[0]:
                    return write()
                raise sqlite3.OperationalError("database or disk is full")
            worker.store.transaction = transaction
        elif cut:
            real, left = box.imap.uid, itertools.count(1)

            def uid(*args):
                if next(left) < cut[0]:
                    return real(*args)
                if cut[1]:
                    real(*args)
                box.imap.shutdown()
                raise imaplib.IMAP4.abort("abgerissen")
            box.imap.uid = uid
        try:
            getattr(worker, job)(box)
        except (imaplib.IMAP4.abort, OSError, imapbox.MailboxError, sqlite3.Error):
            worker.store.__dict__.pop("transaction", None)
            box.close()
            box = self.connect(worker.account)
            self.addCleanup(box.close)
            setattr(self, "box_" + name, box)
            worker.prepare(box)
        finally:
            box.imap.__dict__.pop("uid", None)
            worker.store.__dict__.pop("transaction", None)

    def switch(self, name, active=None):
        worker = getattr(self, name)
        worker.cfg.active = not worker.cfg.active if active is None else active
        worker.prepare(getattr(self, "box_" + name))

    def play(self, dice):
        keys, wishes, unseen, quiet = {}, {}, set(), set()
        for _ in range(self.ROUNDS):
            now = dice.random()
            if now < .35:   # neue Post
                n, kind = next(self.number), dice.choice(["spam", "ham", "news", "news", "odd", "odd", "odd"])
                raw = mail(kind, n) if kind in ("spam", "ham") else mail("ham", n, sender="post@shop%d.example" % dice.randrange(5), subject="neues",
                                                                         headers=NewsTest.OFF) if kind == "news" else mail("ham", n, sender="info@neu%d.example" % dice.randrange(9), subject="hallenbau %d" % n,
                                                                body=" ".join(dice.sample(self.WAVE.split(), dice.randrange(6, 12))))
                msg = tokenizer.parse(raw)
                keys[msg["Message-ID"].strip("<>").encode()] = tokenizer.message_key(msg)
                self.put("INBOX", raw)
            elif now < .5 and keys:   # der Nutzer verschiebt etwas
                id_, target = dice.choice(sorted(keys)), dice.choice(["INBOX", "INBOX", "Junk", "Junk", self.NEWS])
                (folder, uid, flags), = self.places()[id_]
                if folder != target and (folder == "Junk" or "sf-claim" not in flags):
                    self.me.select(imapbox.encode_folder('"%s"' % folder))
                    if self.me.uid("MOVE", uid, target)[0] != "OK":   # den für Newsletter gibt es noch nicht
                        continue
                    wishes[id_] = target
                    if target == self.NEWS or "sf-news" in flags:   # gelesen ist sie noch nicht, also lernt daraus auch niemand
                        (quiet.discard if flags & {"sf-spam", "sf-maybe"} else quiet.add)(id_)
                    else:
                        quiet.discard(id_)
                    # Hin und zurück, bevor eine Maschine nachsah: Davon kann sie nichts wissen.
                    (unseen.add if target == "INBOX" and not flags & {"sf-spam", "sf-maybe", "sf-news"} else unseen.discard)(id_)
            elif now < .55:   # eine Maschine geht in den Probelauf oder kommt wieder heraus
                self.switch(dice.choice("ab"))
            else:
                name = dice.choice("ab")
                before = not getattr(self, name).cfg.active and self.places()
                self.work(name, dice.choice(["check", "check", "learn"]),
                          dice.choice([None] * 6 + [(dice.randrange(1, 40), True), (dice.randrange(1, 40), False), (dice.randrange(1, 12), None)]))
                self.assertEqual(before, before and self.places())   # im Probelauf ändert sie nichts
        for name in "ab":
            self.switch(name, True)
        with mock.patch.object(engine, "STUCK_SECONDS", -1):
            for name, job in itertools.product("aabb" * 2, ("learn", "check")):
                self.work(name, job)
        for id_, key in keys.items():
            (folder, _, flags), = self.places()[id_]   # nichts verloren, nichts doppelt
            learned = {(w.store.learned_as(key) or (None,))[0] for w in (self.a, self.b)}
            if id_ in unseen:
                continue
            if id_ in quiet and wishes[id_] != "Junk":
                self.assertEqual(folder, wishes[id_])
            elif id_ in wishes:
                self.assertEqual((folder, learned), (wishes[id_], {"spam" if wishes[id_] == "Junk" else "ham"}))
            else:   # von selbst lernt so schnell niemand etwas
                self.assertEqual(learned, {None})
                due = {"INBOX": set(), "Junk": {"sf-claim", "sf-spam"}, self.NAME: {"sf-maybe"}, self.NEWS: {"sf-news"}}[folder]
                self.assertEqual(flags - {"sf-ham", "sf-unsure"} - ({"sf-maybe", "sf-news"} if folder == "Junk" else set()), due)

    def test_random_order(self):
        seed = random.randrange(10 ** 6)
        for n in range(int(os.environ.get("CHAOS", 2))):
            if n:
                self.doCleanups()
                self.setUp()
            with self.subTest(seed=seed + n):
                self.play(random.Random(seed + n))


for name in [n for n in dir(AsideTest) if n.startswith("test_")]:   # nur die eigenen
    setattr(ChaosTest, name, None)


class AlarmTest(ImapCase):
    """Die Nachricht über ein gestörtes Postfach liegt in einem anderen, auch bei zwei Maschinen nur einmal, und zählt nicht als Mail"""

    def setUp(self):
        super().setUp()
        patch = mock.patch.object(alarm, "Mailbox", self.connect)
        patch.start()
        self.addCleanup(patch.stop)

    def tell(self, worker, back=False):
        state = lambda name, healthy: mock.Mock(account=self.account(name=name), healthy=healthy, problem="" if healthy else "Der Server antwortet nicht.")
        cfg = Config(alert="t", web=config.Web(serious=True, language="de"))
        return alarm.send(cfg, [state("t", True), state("büro", back)], *alarm.message(cfg, worker.store, [state("büro", back)], "up" if back else "down"))

    def there(self):
        self.me.select("INBOX")
        return self.me.uid("SEARCH", "HEADER", "Message-ID", "<alarm.")[1][0].split()

    def test_a_stranger_cannot_silence_it(self):
        """Die Kennung lässt sich aus Adresse und Servername ausrechnen. Eine Mail damit hält die Warnung nicht auf."""
        worker, _ = self.machine()
        state = mock.Mock(account=self.account(name="büro"), healthy=False, problem="Der Server antwortet nicht.")
        key = alarm.message(Config(alert="t", web=config.Web(language="de")), worker.store, [state], "down")[2]
        self.put("INBOX", mail("ham", 1, headers="Received: from mx.fremd.example; Mon, 01 Dec 2025 10:00:00 +0100\r\n").replace(b"Message-ID: <ham-1@", b"Message-ID: <" + key.encode() + b"1@"))
        self.assertEqual(len(self.there()), 1)
        self.tell(worker)
        self.tell(worker)
        self.assertEqual(len(self.there()), 2)

    def test_one_message(self):
        self.train()
        (a, box_a), (b, _) = self.machine("a"), self.machine("b")
        a.learn(box_a)
        self.assertEqual([self.tell(a), self.tell(b)], ["t", "t"])
        self.assertEqual(len(self.there()), 1)
        _, data = self.me.uid("FETCH", self.there()[0], "(FLAGS BODY.PEEK[])")
        msg = email.message_from_bytes(data[0][1], policy=email.policy.default)
        self.assertEqual((msg["Subject"], msg["From"].addresses[0].addr_spec), ("Postfach „büro“ ist nicht erreichbar", "spamdizzle@spamdizzle.invalid"))
        self.assertIn("büro: Der Server antwortet nicht.", msg.get_content())
        self.assertNotIn(b"\\Seen", data[0][0])
        self.tell(a, back=True)
        self.assertEqual(len(self.there()), 2)
        before = a.store.totals()
        a.check(box_a)
        self.assertEqual((a.store.totals(), len(self.there()), a.store.mails(limit=9)), (before, 2, []))

    def test_twice_a_day(self):
        """Am selben Tag noch einmal gestört: Das ist eine neue Nachricht, auch wenn die erste noch da liegt"""
        a, _ = self.machine("a")
        for count, back in enumerate((False, True, False, True), 1):
            self.tell(a, back)
            self.tell(a, back)
            self.assertEqual(len(self.there()), count)
            for uid in self.there():   # drei Stunden vergehen
                raw = self.me.uid("FETCH", uid, "(BODY.PEEK[])")[1][0][1]
                self.me.append("INBOX", None, imaplib.Time2Internaldate(time.time() - alarm.AFTER - 60), raw)
                self.me.uid("STORE", uid, "+FLAGS", "(\\Deleted)")
            self.me.expunge()

    def test_the_other_was_a_blink_faster(self):
        """Zwischen Nachsehen und Ablegen kam ihre Mail an: Eine von beiden muss weg"""
        a, _ = self.machine("a")
        real = imapbox.Mailbox.put
        with mock.patch.object(imapbox.Mailbox, "put", lambda box, folder, raw: (real(box, folder, raw), real(box, folder, raw))):
            self.tell(a)
        self.assertEqual(len(self.there()), 1)
        self.me.select("INBOX")
        _, data = self.me.uid("FETCH", self.there()[0], "(BODY.PEEK[])")
        self.assertEqual(email.message_from_bytes(data[0][1], policy=email.policy.default)["To"], self.account().user if "@" in self.account().user else None)

    def test_both_at_once(self):
        (a, _), (b, _) = self.machine("a"), self.machine("b")
        ready, errors = threading.Barrier(2), []

        def tell(worker):
            try:
                ready.wait(10)
                self.tell(worker)
            except Exception as e:
                errors.append(e)
        threads = [threading.Thread(target=tell, args=(w,)) for w in (a, b)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(30)
        self.assertEqual(errors, [])
        self.assertEqual(len(self.there()), 1)


class ReportTest(ImapCase):
    """Der Wochenbericht: einer je Woche, auch bei zwei Maschinen, und er selbst zählt nicht als Mail"""

    def machine(self, *args, **options):
        worker, box = super().machine(*args, account=self.account(report="de", **options))
        week = report.span(report.week())
        with worker.store.transaction() as db:
            db.execute("INSERT INTO verdicts(ts,account,sender,subject,label,score,reason,action,clues,key,received) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                       (week[0] + 5000, "t", "a@shop.example", "Knapp daneben", "spam", .92, "gelernt", "verschoben", "[]", "k", "r"))
        return worker, box

    def setUp(self):
        super().setUp()
        patch = mock.patch.object(engine.random, "uniform", lambda *_: 0)
        patch.start()
        self.addCleanup(patch.stop)

    def reports(self, folder="INBOX"):
        self.me.select('"%s"' % folder)
        return self.me.uid("SEARCH", "HEADER", "Message-ID", "spamdizzle.invalid")[1][0].split()

    def test_a_stranger_cannot_silence_it(self):
        worker, box = self.machine()
        forged = report.message_id(self.account(), report.week()).encode()
        self.put("Junk", mail("spam", 1, headers="Received: from mx.fremd.example; Mon, 01 Dec 2025 10:00:00 +0100\r\n").replace(b"Message-ID: <spam-1@win-1.example>", b"Message-ID: " + forged))
        self.assertEqual(len(self.reports("Junk")), 1)
        worker.report(box)
        worker.report(box)
        self.assertEqual(len(self.reports()), 1)

    def test_one_a_week(self):
        (a, box_a), (b, box_b) = self.machine("a"), self.machine("b")
        mascot.save(a.store, {"name": "Klaus", "on": {}, "looks": []})
        a.cfg.web.serious = b.cfg.web.serious = False
        for worker, box in ((a, box_a), (b, box_b), (a, box_a), (b, box_b)):
            worker.report(box)
            self.assertEqual(len(self.reports()), 1)
        _, data = self.me.uid("FETCH", self.reports()[0], "(FLAGS BODY.PEEK[])")
        self.assertIn(b"Wochenbericht von Klaus", data[0][1])
        self.assertIn(b"From: Klaus <", data[0][1])
        self.assertNotIn(b"\\Seen", data[0][0])
        with mock.patch.object(report, "week", lambda: datetime.date(2020, 1, 6)):   # eine Woche, in der nichts war
            a.report(box_a)
        self.assertEqual(len(self.reports()), 1)

    def test_deleted_or_archived_is_no_reason_for_another(self):
        self.me.create("Trash")
        (a, box_a), (b, box_b) = self.machine("a"), self.machine("b")
        a.report(box_a)
        self.user_move("week.", "INBOX", "Trash")
        b.report(box_b)
        self.assertEqual((len(self.reports()), len(self.reports("Trash"))), (0, 1))

    def test_both_at_the_same_moment(self):
        (a, box_a), (b, box_b) = self.machine("a"), self.machine("b")
        with mock.patch.object(a, "reported", lambda *_: b.report(box_b)):   # die andere kommt nach dem Nachsehen dazwischen
            a.report(box_a)
        self.assertEqual(len(self.reports()), 1)

    def test_only_if_wanted_and_active(self):
        for active, wanted in ((False, "de"), (True, "")):
            worker, box = self.machine("a%d" % active, active)
            worker.account.report = wanted
            worker.report(box)
            self.assertEqual(self.reports(), [])

    def test_neither_judged_nor_learned(self):
        worker, box = self.machine()
        self.train()
        worker.learn(box)
        before = worker.store.totals()
        worker.report(box)
        self.assertEqual(worker.check(box), 1)
        self.assertEqual(worker.check(box), 0)
        self.assertEqual(len(self.reports()), 1)
        self.assertEqual(len(worker.store.verdicts()), 1)
        self.me.uid("STORE", self.reports()[0], "+FLAGS", r"(\Seen)")
        for folder in ("Archive", "Junk"):
            self.user_move("week.", "INBOX" if folder == "Archive" else "Archive", folder)
            worker.cfg.max_age_days = worker.cfg.confirm_days = 0
            worker.learn(box)
            self.assertEqual(worker.store.totals(), before)

    def test_failure_does_not_stop_the_filter(self):
        worker, box = self.machine()
        with mock.patch("spamdizzle.report.write", side_effect=FileNotFoundError("dieter.png")) as write, self.assertLogs("spamdizzle", "ERROR"):
            worker.report(box)
            worker.report(box)
        self.assertEqual((write.call_count, self.reports()), (1, []))

    def test_refused_or_cut_off_only_once(self):
        worker, box = self.machine()
        for trouble in (imapbox.MailboxError("Postfach voll"), imaplib.IMAP4.error("BAD")):
            worker.store.set("report:t", "")
            with mock.patch.object(box, "put", side_effect=trouble) as put:
                worker.report(box)
                worker.report(box)
            self.assertEqual(put.call_count, 1)
        worker.store.set("report:t", "")
        with mock.patch.object(box, "put", side_effect=imaplib.IMAP4.abort("weg")):
            self.assertRaises(imaplib.IMAP4.abort, worker.report, box)
        worker.report(box)
        self.assertEqual(self.reports(), [])

    def test_stopped_before_writing(self):
        worker, box = self.machine()
        with mock.patch.object(worker, "reported", lambda *_: worker.stop()):
            worker.report(box)
        self.assertEqual(self.reports(), [])
        self.assertFalse(worker.store.get("report:t"))

    def test_put_away_while_the_other_machine_was_off(self):
        def expunge():
            self.me.uid("STORE", self.reports()[0], "+FLAGS", r"(\Deleted)")
            self.me.expunge()
        self.me.create("Berichte")
        monday = report.span(report.week())[1]
        for n, act in enumerate((expunge, lambda: self.me.uid("STORE", self.reports()[0], "+FLAGS", r"(\Deleted)"),
                                 lambda: self.user_move("week.", "INBOX", "Junk"), lambda: self.user_move("week.", "INBOX", "Berichte"))):
            (a, box_a), (b, box_b) = self.machine("a%d" % n), self.machine("b%d" % n)
            b.store.add_verdicts("t", [engine.Judged(1, "k", "", (), "x@y.example", "z", engine.Verdict("ham", .1, "gelernt", []))], "andere Maschine")
            with mock.patch.object(engine.time, "time", lambda: monday + 8 * 3600):
                a.report(box_a)
            before = len(self.reports())
            self.assertEqual(before, 1, n)
            act()
            left = len(self.reports())
            with mock.patch.object(engine.time, "time", lambda: monday + 2.5 * 86400), mock.patch.object(b.store, "helped", lambda *_: n in (0, 3)):
                b.report(box_b)
            self.assertEqual(len(self.reports()), left, n)
            self.me.select("INBOX")
            for uid in self.reports():
                self.me.uid("STORE", uid, "+FLAGS", r"(\Deleted)")
            self.me.expunge()
            for folder in ("Junk", "Berichte"):
                for uid in self.reports(folder):
                    self.me.uid("STORE", uid, "+FLAGS", r"(\Deleted)")
                self.me.expunge()

    def test_folder_that_cannot_be_searched(self):
        self.me.create("Trash")
        real, tried = imapbox.Mailbox.search, []
        for error, lands in ((imapbox.MailboxError("SEARCH: NO"), 1), (socket.timeout("timed out"), 0)):
            worker, box = self.machine("s%d" % lands)

            def search(box, *criteria):
                if "HEADER" in criteria and box.folder != "INBOX":
                    tried.append(box.folder)
                    raise error
                return real(box, *criteria)
            with mock.patch.object(imapbox.Mailbox, "search", search):
                for _ in range(3):
                    try:
                        worker.report(box)
                    except OSError:
                        pass
            self.assertEqual(len(self.reports()), 1)
        self.assertEqual(len(tried), len({"Trash", "Junk", "Archive"}) + 1)

    def test_nothing_about_a_former_mailbox(self):
        worker, box = self.machine()
        worker.store.settle("t", "jemand anderes")
        worker.store.settle("t", "der Neue")
        worker.report(box)
        self.assertEqual(self.reports(), [])


class WebTest(ImapCase):
    """Korrekturen aus der Weboberfläche müssen auf beiden Maschinen dasselbe bewirken wie die im Mailprogramm."""

    def setUp(self):
        super().setUp()
        self.train()
        (self.a, self.box_a), (self.b, self.box_b) = self.machine("a"), self.machine("b")
        self.both_learn()

    def both_learn(self):
        self.a.learn(self.box_a)
        self.b.learn(self.box_b)

    def labels(self, start):
        """Wie haben beide Maschinen diese Mail gelernt?"""
        kind, n = start.rstrip("@").split("-")
        key = tokenizer.message_key(tokenizer.parse(mail(kind, int(n))))
        return [(worker.store.learned_as(key) or (None,))[0] for worker in (self.a, self.b)]

    @staticmethod
    def subject(start):
        kind, n = start.rstrip("@").split("-")
        return tokenizer.subject(tokenizer.parse(mail(kind, int(n))))

    def correct(self, start, spam):
        row = [r for r in self.a.store.mails(limit=99) if r["subject"] == self.subject(start)][0]
        entry = self.a.store.mail(row["id"])
        box = self.connect(self.account())
        try:
            return engine.Filter(self.a.cfg, self.a.account, self.a.store).prepare(box).correct(
                box, entry["key"], entry["received"], spam)
        finally:
            box.close()

    def test_false_alarm_comes_back_and_stays(self):
        start = self.new("spam")
        self.a.check(self.box_a)
        self.assertIn(start, self.content("Junk"))
        self.assertEqual(self.correct(start, spam=False), "moved")
        for _ in range(2):
            self.both_learn()
            self.a.check(self.box_a)
            self.b.check(self.box_b)
        self.assertIn(start, self.content("INBOX"))
        self.assertEqual(self.labels(start), ["ham", "ham"])
        self.assertEqual(self.correct(start, spam=False), "there")

    def test_missed_spam_is_learned_at_once(self):
        start = self.new("ham")
        self.a.check(self.box_a)
        self.assertEqual(self.correct(start, spam=True), "moved")
        self.both_learn()
        self.assertIn(start, self.content("Junk"))
        self.assertEqual(self.labels(start), ["spam", "spam"])
        self.assertEqual(self.correct(start, spam=False), "moved")   # Meinung geändert
        self.both_learn()
        self.assertIn(start, self.content("INBOX"))
        self.assertEqual(self.labels(start), ["ham", "ham"])

    def test_changing_ones_mind_is_no_verdict_of_the_other_machine(self):
        start = self.new("ham")
        self.a.check(self.box_a)
        self.b.learn(self.box_b)
        rows = lambda: [[(r["label"], r["action"]) for r in w.store.mails(limit=99) if r["subject"] == self.subject(start)] for w in (self.a, self.b)]
        before = rows()
        self.assertEqual((self.correct(start, spam=False), self.correct(start, spam=True)), ("there", "moved"))
        self.both_learn()
        self.assertIn(start, self.content("Junk"))
        self.assertEqual(self.labels(start), ["spam", "spam"])
        self.assertEqual(rows(), before)

    def test_confirming_teaches_without_moving(self):
        ham, spam = self.new("ham"), self.new("spam")
        self.a.check(self.box_a)
        self.both_learn()
        self.assertEqual(self.labels(ham) + self.labels(spam), [None] * 4)   # noch unbestätigt
        self.assertEqual((self.correct(ham, spam=False), self.correct(spam, spam=True)), ("there", "there"))
        self.both_learn()
        self.assertEqual(self.labels(ham) + self.labels(spam), ["ham", "ham", "spam", "spam"])
        self.assertIn(ham, self.content("INBOX"))
        self.assertIn(spam, self.content("Junk"))

    def test_mail_that_left(self):
        start = self.new("ham")
        self.a.check(self.box_a)
        self.user_move(start, "INBOX", "Archive")
        before = self.content("Archive")
        self.assertEqual(self.correct(start, spam=True), "gone")
        self.assertEqual(self.content("Archive"), before)

    def test_similar_mails_are_not_touched(self):
        """Dieselbe Mail ein zweites Mal zugestellt, und eine mit gleichem Betreff"""
        raw = mail("ham", 777)
        self.put("INBOX", raw, when='"20-Dec-2025 10:00:00 +0100"')
        self.put("INBOX", raw.replace(b"ham-777@", b"ham-778@"))
        self.a.cfg.max_age_days = 3000
        self.a.check(self.box_a)
        entry = [e for e in map(self.a.store.mail, (r["id"] for r in self.a.store.mails(limit=9))) if "Dec-2025" in e["received"]][0]
        self.assertEqual(self.a.correct(self.box_a, entry["key"], entry["received"], True), "moved")
        self.assertEqual(set(self.content("Junk")) - {"spam-%d@" % i for i in range(30)}, {"ham-777@"})
        self.assertIn("ham-778@", self.content("INBOX"))

    def test_both_machines_show_everything_once(self):
        ham, spam, back = self.new("ham"), self.new("spam"), self.new("spam")
        self.a.check(self.box_a)
        self.user_move(back, "Junk", "INBOX")
        self.both_learn()
        for _ in range(3):
            self.b.check(self.box_b)
            self.both_learn()
        for worker, action in ((self.a, {"behalten", "verschoben"}), (self.b, {"andere Maschine"})):
            rows = {r["subject"]: r for r in worker.store.mails(limit=99)}
            self.assertEqual(len(worker.store.mails(limit=99)), len(rows))
            self.assertEqual((rows[self.subject(ham)]["label"], rows[self.subject(spam)]["label"]), ("ham", "spam"))
            self.assertEqual({rows[self.subject(ham)]["action"], rows[self.subject(spam)]["action"]} & action, action)

    def test_through_the_browser(self):
        path = os.path.join(self._dir.name, "c.ini")
        with open(path, "w") as f:
            f.write("[web]\npassword = lang-genug\n[account:t]\nhost = localhost\nport = %d\nuser = %s\npassword = geheim\n"
                    "ca_file = %s\n" % (self.server.port, self.user, self.server.ca))
        os.chmod(path, 0o600)
        start = self.new("spam")
        self.a.check(self.box_a)
        site = web.Site(service.Service(path, self.a.store))
        self.assertEqual(site.correct(self.a.store.mails()[0]["id"], False), {"result": "moved"})
        self.assertEqual(self.a.store.mails("wrong")[0]["fixed"], "ham")
        self.assertIn(start, self.content("INBOX"))

        # Nachlesen: Die Mail bleibt ungelesen, und er findet sie auch, wenn sie inzwischen woanders liegt
        id_, words = self.a.store.mails()[0]["id"], lambda text: set(text["text"].split())
        self.me.select("INBOX")
        self.me.uid("STORE", "1:*", "-FLAGS", r"(\Seen)")
        before, first = self.content("INBOX"), site.letter(id_)
        self.assertTrue(first["here"] and len(words(first)) > 5, first)
        self.assertEqual(self.content("INBOX"), before)
        self.user_move(start, "INBOX", "Junk")
        self.assertEqual(site.letter(id_), first)
        reader, = site.readers.values()
        reader.box.imap.sock.shutdown(socket.SHUT_RDWR)   # getrennt, ohne dass es jemand gesagt hat
        self.assertEqual(site.letter(id_), first)
        entry = self.a.store.mail(id_)
        self.assertEqual(site._raw(site.account("t"), entry["key"], entry["received"], ""), site._raw(site.account("t"), entry["key"], "", entry["sender"]))
        self.assertEqual(site._raw(site.account("t"), "0" * 40, entry["received"], entry["sender"]), b"")
        self.me.create("Abgelegt")
        self.user_move(start, "Junk", "Abgelegt")
        self.assertFalse(site.letter(id_)["here"])
        self.user_move(start, "Abgelegt", "INBOX")
        self.addCleanup(reader.close)

        # Zweifel an Gelerntem: eine erwünschte Mail, die jemand in den Spamordner gelegt hat
        self.put("Junk", mail("ham", 700))
        self.both_learn()
        self.assertEqual(self.labels("ham-700@"), ["spam", "spam"])
        self.a.store.set("doubts", "0 0")
        with mock.patch("spamdizzle.store.MODEL_PAUSE", 0):
            self.a.store.learn("noch eine", {"wort"}, "ham")
            self.a.store.renew_model()
        doubt = [d for d in site.doubts() if d["label"] == "spam"][0]
        self.assertEqual(doubt["key"], tokenizer.message_key(tokenizer.parse(mail("ham", 700))))
        self.assertEqual(site.doubted(doubt["key"])["text"], tokenizer.readable(tokenizer.parse(mail("ham", 700)))[0])
        self.assertEqual(site.settle({"key": doubt["key"], "spam": False}), {"result": "moved"})
        self.assertIn("ham-700@", self.content("INBOX"))
        self.assertNotIn(doubt["key"], [d["key"] for d in site.doubts()])
        self.both_learn()
        self.assertEqual(self.labels("ham-700@"), ["ham", "ham"])


class NoMoveTest(ImapCase):
    options = {"capability": "IMAP4rev1 UIDPLUS IDLE"}

    def test_copy_fallback(self):
        self.train()
        worker, box = self.machine()
        self.assertNotIn("MOVE", box.caps)
        worker.learn(box)
        spam = self.new("spam")
        self.put("INBOX", mail("ham", 600), r"(\Seen \Deleted)")   # vom Nutzer nur vorgemerkt
        worker.check(box)
        self.assertIn(spam, self.content("Junk"))
        self.assertNotIn(spam, self.content("INBOX"))
        self.assertIn("ham-600@", self.content("INBOX"))
        box.select("INBOX", readonly=False)
        junk = len(self.content("Junk"))
        self.assertIsNone(box.move(box.search("DELETED")[0], "Junk"))   # war schon vergeben: nichts kopieren
        self.assertEqual(len(self.content("Junk")), junk)


class BareServerTest(ImapCase):
    options = {"capability": "IMAP4rev1"}

    def test_without_uidplus_nothing_else_is_expunged(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        spam = self.new("spam")
        self.put("INBOX", mail("ham", 600), r"(\Seen \Deleted)")
        worker.check(box)
        self.assertIn(spam, self.content("Junk"))
        self.assertIn(r"\Deleted", self.content("INBOX")[spam])
        self.assertIn("ham-600@", self.content("INBOX"))
        self.assertEqual(worker.check(box), 0)


class NoKeywordsTest(ImapCase):
    """Server ohne eigene Markierungen: jede Maschine merkt sich selbst, was erledigt ist."""

    def machine(self, name="a", **options):
        worker, box = super().machine(name, **options)
        worker.marks = False
        box.mark = mock.Mock(side_effect=AssertionError("Server kann keine Markierungen"))
        return worker, box

    def test_rescued_mail_stays(self):
        self.train()
        worker, box = self.machine()
        worker.learn(box)
        spam, ham = self.new("spam"), self.new("ham")
        self.assertEqual(worker.check(box), 2)
        self.assertEqual((self.content("Junk")[spam], self.content("INBOX")[ham]), ([], []))
        self.assertEqual(worker.check(box), 0)
        self.user_move(spam, "Junk", "INBOX")
        with worker.store.transaction() as db:
            db.execute("UPDATE junked SET ts=ts-200")
        self.assertEqual(worker.check(box), 1)
        self.assertIn(spam, self.content("INBOX"))
        self.assertEqual(worker.check(box), 0)
        self.assertEqual(worker.store.totals(), (30, 31))
        self.assertEqual(worker.store.wanted("t"), 31)

    def test_other_machine_respects_rescue(self):
        self.train()
        a, b = self.machine("a"), self.machine("b")
        a[0].learn(a[1]), b[0].learn(b[1])
        spam = self.new("spam")
        a[0].check(a[1])
        b[0].learn(b[1])                          # sieht die Mail im Spamordner liegen
        with b[0].store.transaction() as db:
            db.execute("UPDATE junked SET ts=ts-200")
        self.user_move(spam, "Junk", "INBOX")
        b[0].check(b[1])
        self.assertIn(spam, self.content("INBOX"))


class ConnectionTest(ImapCase):
    def test_only_the_right_certificate_is_accepted(self):
        for security, port in (("ssl", self.server.port), ("starttls", self.server.plain)):
            good = dict(security=security, port=port)
            self.connect(self.account(**good)).close()
            for wrong in ({"ca_file": ""}, {"host": "127.0.0.1"}):   # fremder Aussteller, falscher Name
                with self.assertRaises(ssl.SSLError):
                    self.connect(self.account(**dict(good, **wrong)))

    def test_names_and_passwords_with_special_letters(self):
        """LOGIN kann nur ASCII, für alles andere gibt es AUTHENTICATE PLAIN."""
        self.connect(self.account(user="a\\\"b")).close()
        self.connect(self.account(user="jörg")).close()
        for user, password in (("jörg", "falsch"), ("jorg", "größe"), ("jorg", 'a"b\\c')):
            with self.assertRaisesRegex(imapbox.LoginError, "abgelehnt"):
                imapbox.Mailbox(self.account(user=user, password=password))

    def test_trouble_in_words(self):
        refused = 1   # Dort lauscht nie jemand. Einen gerade frei gewordenen Port bekäme womöglich ein anderer Test.
        site = web.Site.__new__(web.Site)
        for options, text in (({"port": refused}, "keine Verbindung an"), ({"port": self.server.plain}, "Passt die Verschlüsselung"),
                              ({"ca_file": ""}, "Zertifikat"), ({"host": "gibt-es-nicht.invalid"}, "nicht gefunden"),
                              ({"host": "imap..example.de"}, "nicht gefunden"),
                              ({"password": "falsch"}, "Benutzer und Passwort? (["),
                              ({"security": "starttls"}, "antwortet nicht")):   # auf dem Port für SSL wartet auch der Server
            with mock.patch.object(web, "Mailbox", imapbox.Mailbox), mock.patch.object(imapbox, "PATIENCE", 1), self.assertRaises(web.Problem) as caught:
                site.look(self.account(**options))
            self.assertIn(text, str(caught.exception))
        with socket.socket() as mute:   # nimmt an und schweigt schon beim Verschlüsseln: das dauerte bis zu anderthalb Minuten
            mute.bind(("127.0.0.1", 0))
            mute.listen(4)
            start = time.monotonic()
            with mock.patch.object(web, "Mailbox", imapbox.Mailbox), mock.patch.object(imapbox, "PATIENCE", 1), self.assertRaises(web.Problem):
                site.look(self.account(port=mute.getsockname()[1]))
            self.assertLess(time.monotonic() - start, 5)


class DaemonTest(ImapCase):
    def start(self, account=None, **options):
        worker, _ = self.machine(**options)
        stop = engine.Stop()
        cfg = Config(active=True, min_trained=20)
        thread = engine.Worker(cfg, account or self.account(), worker.store, stop)
        thread.RETRY = 1
        thread.start()
        self.addCleanup(thread.join, 5)
        self.addCleanup(stop)
        self.wait(lambda: thread.healthy)
        return thread, stop

    def test_idle_reacts_at_once_and_stops_at_once(self):
        self.train()
        thread, stop = self.start()
        time.sleep(0.5)
        for _ in range(3):
            spam = self.new("spam")
            start = time.time()
            self.wait(lambda: spam in self.content("Junk"))
            self.assertLess(time.time() - start, 2)
        start = time.time()
        stop()
        thread.join(5)
        self.assertFalse(thread.is_alive())
        self.assertLess(time.time() - start, 1.5)

    def test_learns_soon_from_what_someone_moves(self):
        """In den Spamordner gezogen oder zurückgeholt: nicht erst beim nächsten Lernen in einer Viertelstunde"""
        self.train()
        with mock.patch.multiple(engine.Worker, SETTLE=.2, PAUSE=.5):
            thread, _ = self.start()
            store = thread.store
            missed, wrong = self.new("ham"), self.new("spam")
            self.wait(lambda: wrong in self.content("Junk") and len(store.mails("all")) >= 2)
            spam, ham = store.totals()
            time.sleep(1)   # auch das eigene Verschieben ist jetzt vorbei
            for start, source, target, expected in ((missed, "INBOX", "Junk", (spam + 1, ham)), (wrong, "Junk", "INBOX", (spam + 1, ham + 1))):
                self.user_move(start, source, target)
                # Meist in einer Sekunde. Dovecot auf dem Mac meldet aber manche Änderung nicht, dann fällt sie erst nach AFTERLOOK auf.
                self.wait(lambda: store.totals() == expected, 75)

    def test_a_change_the_server_keeps_to_itself(self):
        """Meldet der Server eine Änderung nicht, fällt sie bald nach der letzten Bewegung auf. Danach kehrt wieder Ruhe ein."""
        self.train()
        waits = []

        def deaf(_, seconds, wake_fd):
            waits.append(seconds)
            engine.pause(seconds, wake_fd)
        with mock.patch.object(imapbox.Mailbox, "idle", deaf), mock.patch.object(engine.Worker, "AFTERLOOK", 2):
            self.start()
            spam = self.new("spam")
            self.wait(lambda: spam in self.content("Junk"), 20)
            self.wait(lambda: waits[-1] > 60, 20)

    def test_a_move_during_the_work_is_not_missed(self):
        """Beim Lernen ist ein anderer Ordner offen, beim Prüfen wird nicht gewartet: Beides meldet der Server nicht von selbst"""
        self.train()
        for step in ("learn", "check"):
            with self.subTest(step), mock.patch.multiple(engine.Worker, SETTLE=.2, PAUSE=.5):
                thread, stop = self.start()
                store, missed = thread.store, self.new("ham")
                self.wait(lambda: len(store.mails("all")) >= 1)
                time.sleep(1)
                spam, work = store.totals()[0], getattr(thread.filter, step)

                def meanwhile(box, once=[missed]):
                    if once and step == "check":   # noch vor der ersten Frage: Die Antwort darauf bringt die Meldung mit
                        self.user_move(once.pop(), "INBOX", "Junk")
                    out = work(box)
                    if once:   # zu spät für diesen Lernlauf
                        self.user_move(once.pop(), "INBOX", "Junk")
                    return out
                with mock.patch.object(thread.filter, step, meanwhile):
                    if step == "learn":
                        thread.due = True
                        thread.stop.wake()
                    else:
                        self.new("ham")   # weckt ihn
                    self.wait(lambda: store.totals()[0] == spam + 1, 75)
                stop()
                thread.join(5)

    def test_a_mail_brought_back_during_the_check_is_not_missed(self):
        """Der Server erzählt davon erst auf eine Frage des Filters hin, und neu ist sie für ihn nicht"""
        self.train()
        with mock.patch.multiple(engine.Worker, SETTLE=.2, PAUSE=.5):
            thread, _ = self.start()
            store, wrong = thread.store, self.new("spam")
            self.wait(lambda: wrong in self.content("Junk"))
            time.sleep(1)
            ham, work = store.totals()[1], thread.filter.check

            def meanwhile(box, once=[wrong]):
                if once:
                    self.user_move(once.pop(), "Junk", "INBOX")
                return work(box)
            with mock.patch.object(thread.filter, "check", meanwhile):
                thread.stop.wake()
                self.wait(lambda: store.totals()[1] == ham + 1, 15)

    def meanwhile(self, thread, name, action, after=False):
        """Beim ersten Aufruf dieser Methode des Filters geschieht nebenher etwas"""
        real, once = getattr(thread.filter, name), [action]

        def work(*args, **options):
            if once and not after:
                once.pop()()
            out = real(*args, **options)
            if once:
                once.pop()()
            return out
        return mock.patch.object(thread.filter, name, work)

    def test_what_happens_during_the_check_is_not_missed(self):
        """Zurückgeholte Mails, während der Filter eine andere beurteilt oder verschiebt"""
        self.train()
        with mock.patch.multiple(engine.Worker, SETTLE=.2, PAUSE=.5):
            thread, _ = self.start()
            store = thread.store
            for kind in ("ham", "spam"):
                with self.subTest(kind):
                    wrong = self.new("spam")
                    self.wait(lambda: wrong in self.content("Junk"))
                    time.sleep(1.5)
                    ham = store.totals()[1]
                    with self.meanwhile(thread, "judge", lambda: self.user_move(wrong, "Junk", "INBOX")):
                        self.new(kind)
                        self.wait(lambda: store.totals()[1] == ham + 1, 15)

    def test_spam_arriving_while_another_folder_is_open_is_moved(self):
        """Eine vom Anbieter aussortierte Mail kommt zurück: Dafür sieht check kurz im Spamordner nach"""
        self.train()
        self.put("Junk", mail("ham", 777))
        thread, _ = self.start()
        time.sleep(1)
        late = []
        with self.meanwhile(thread, "was_junked", lambda: late.append(self.new("spam"))):
            self.user_move("ham-777@", "Junk", "INBOX")
            self.wait(lambda: late, 10)
            self.wait(lambda: late[0] in self.content("Junk"), 3)   # nach fünf Sekunden holte es das Lernen nach

    def test_learns_soon_even_if_the_server_never_calls(self):
        """Ohne IDLE sieht der Filter jede Minute nach, und dabei fällt auch auf, was jemand verschoben hat"""
        self.train()
        pause = engine.pause
        with mock.patch.multiple(engine.Worker, SETTLE=.2, PAUSE=.5), mock.patch.object(engine, "pause", lambda seconds, fd: pause(min(seconds, .5), fd)):
            thread, _ = self.start()
            thread.box.caps.discard("IDLE")
            thread.stop.wake()
            store, missed = thread.store, self.new("ham")
            self.wait(lambda: len(store.mails("all")) >= 1)
            time.sleep(1.5)
            spam, ham = store.totals()
            self.user_move(missed, "INBOX", "Junk")
            self.wait(lambda: store.totals() == (spam + 1, ham), 15)

    def test_a_mixed_return_is_learned_completely(self):
        """Eine hatte der Filter verschoben, die andere der Anbieter: Die zweite hält check für neu"""
        self.train()
        self.put("Junk", mail("ham", 777))
        with mock.patch.multiple(engine.Worker, SETTLE=.2, PAUSE=.5):
            thread, _ = self.start()
            wrong = self.new("spam")
            self.wait(lambda: wrong in self.content("Junk"))
            time.sleep(1.5)
            ham = thread.store.totals()[1]
            self.me.select("Junk")
            both = b",".join(self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", start)[1][0] for start in ("ham-777@", wrong))
            self.assertEqual(self.me.uid("MOVE", both.decode(), "INBOX")[0], "OK")
            self.wait(lambda: thread.store.totals()[1] == ham + 2, 15)

    def test_a_mail_brought_back_between_two_folders_is_not_missed(self):
        """Den Spamordner hat das Lernen schon durchgesehen, den Posteingang noch nicht: Sie scheint noch im Spamordner zu liegen"""
        self.train()
        self.put("Junk", mail("ham", 777), r"(\Seen)")
        key = tokenizer.message_key(tokenizer.parse(mail("ham", 777)))
        with mock.patch.multiple(engine.Worker, SETTLE=.2, PAUSE=.5):
            thread, _ = self.start()
            self.wait(lambda: thread.store.learned_as(key)[0] == "spam")
            with self.meanwhile(thread, "remember_junked", lambda: self.user_move("ham-777@", "Junk", "INBOX"), after=True):
                thread.learn_soon()
                self.wait(lambda: thread.store.learned_as(key)[0] == "ham", 15)

    def test_spam_arriving_with_the_weekly_report_is_moved(self):
        self.train()
        late, rows = [], [("spam", "verschoben", None, .92, "a@shop.example", "Knapp daneben")]
        worker, _ = self.machine()
        stop, account = engine.Stop(), self.account(report="de")
        thread = engine.Worker(Config(active=True, min_trained=20), account, worker.store, stop)
        self.addCleanup(thread.join, 5)
        self.addCleanup(stop)
        with mock.patch("spamdizzle.store.Store.period", lambda *_: rows), mock.patch.object(engine.random, "uniform", lambda *_: 0), \
                self.meanwhile(thread, "reported", lambda: late.append(self.new("spam")), after=True):
            thread.start()
            self.wait(lambda: late and late[0] in self.content("Junk"), 15)

    def test_ordinary_mail_during_learning_is_no_reason_to_learn(self):
        self.train()
        with mock.patch.multiple(engine.Worker, SETTLE=.1, PAUSE=.2):
            thread, _ = self.start()
            time.sleep(1)
            real, runs = thread.filter.learn, []

            def learn(box):
                runs.append(self.new("ham"))
                return real(box)
            with mock.patch.object(thread.filter, "learn", learn):
                thread.learn_soon()
                time.sleep(4)
        self.assertEqual(len(runs), 1)

    def test_mail_whose_move_was_cut_off_is_looked_at_again_soon(self):
        """Reservieren ging noch, beim Verschieben riss die Leitung ab: nicht bis zum nächsten Lernen (15 min) liegen lassen"""
        self.train()
        spam = self.new("spam")
        self.me.select("INBOX")
        self.me.uid("STORE", self.me.uid("SEARCH", "HEADER", "MESSAGE-ID", spam)[1][0], "+FLAGS", "(sf-claim)")
        with mock.patch.object(engine, "STUCK_SECONDS", 1):
            thread, _ = self.start()
            self.wait(lambda: spam in self.content("Junk"))
            self.assertFalse(thread.filter.waiting)

    def test_mail_arriving_right_before_idle(self):
        _, box = self.machine()
        stop = engine.Stop()
        for _ in range(5):
            box.select("INBOX", readonly=False)
            self.new("ham")
            start = time.time()
            box.idle(5, stop.fd)
            self.assertLess(time.time() - start, 1)
        box.noop()
        start = time.time()
        box.idle(1, stop.fd)
        self.assertGreater(time.time() - start, 0.8)

    def test_odd_user_names(self):
        for user in ("mit leer", 'quo"te', "back\\slash", "(klammer)"):
            try:
                self.connect(self.account(user=user)).close()
            except imapbox.LoginError as e:
                self.assertNotIn("Error in IMAP command", str(e))   # höchstens Dovecots eigene Zeichenregeln

    def test_reconnects(self):
        self.train()
        thread, _ = self.start(account=self.account(port=self.server.plain, security="starttls"))
        import subprocess
        admin = os.path.join(os.path.dirname(os.path.dirname(os.environ["DOVECOT"])), "bin", "doveadm")
        subprocess.run([admin, "-c", self.server.root + "/dovecot.conf", "kick", self.user], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.wait(lambda: not thread.healthy)
        self.assertEqual(thread.problem, "")
        self.wait(lambda: thread.healthy)
        self.me.shutdown()
        self.me = self.server.client(self.user)
        spam = self.new("spam")
        self.wait(lambda: spam in self.content("Junk"))


class Gate:
    """Leitung zum Testserver, die auf Wunsch nichts mehr durchlässt, ohne die Verbindung zu trennen"""

    def __init__(self, target):
        self.target, self.frozen, self.open = target, False, True
        self.listener = socket.create_server(("127.0.0.1", 0))
        self.port = self.listener.getsockname()[1]
        threading.Thread(target=self.accept, daemon=True).start()

    def accept(self):
        with contextlib.suppress(OSError):
            while True:
                near, far = self.listener.accept()[0], socket.create_connection(("127.0.0.1", self.target))
                for a, b in ((near, far), (far, near)):
                    threading.Thread(target=self.pump, args=(a, b), daemon=True).start()

    def pump(self, source, target):
        with contextlib.suppress(OSError):
            source.settimeout(None), target.settimeout(None)
            while True:
                data = source.recv(65536)
                while self.frozen and self.open:
                    time.sleep(.05)
                if not data:
                    break
                target.sendall(data)
        for s in (source, target):
            with contextlib.suppress(OSError):
                s.shutdown(socket.SHUT_RDWR)

    def close(self):
        self.open = False
        self.listener.close()


class ServiceTest(ImapCase):
    """Alles in einem Prozess, bedient nur über den Browser"""

    def ask(self, path, data=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        try:
            connection.request("GET" if data is None else "POST", "/api/" + path, data and json.dumps(data),
                               {"Content-Type": "application/json", "Cookie": self.cookie})
            answer = connection.getresponse()
            body = json.loads(answer.read().decode())
            self.assertEqual(answer.status, 200, (path, body))
            self.cookie = (answer.getheader("Set-Cookie") or self.cookie).partition(";")[0]
            return body
        finally:
            connection.close()

    def one(self, extra="", active="no"):
        path = os.path.join(self._dir.name, "eins.ini")
        with open(path, "w") as f:
            f.write("[filter]\nactive = %s\nmin_trained = 20\n[account:t]\nhost = localhost\nport = %d\nuser = %s\npassword = geheim\nca_file = %s\n%s"
                    % (active, self.server.port, self.user, self.server.ca, extra))
        os.chmod(path, 0o600)
        store = Store(os.path.join(self._dir.name, "eins", "x.db"), engine.SIGNATURE)
        self.addCleanup(store.close)
        one = service.Service(path, store)
        self.addCleanup(lambda: one.finish(one.workers))
        return one

    def test_damaged_data_ends_the_process(self):
        one = self.one()
        with mock.patch.object(service, "WATCH_SECONDS", 0.1), mock.patch("signal.signal"), self.assertLogs("spamdizzle", "ERROR") as log, \
                mock.patch.object(engine.Filter, "check", side_effect=sqlite3.DatabaseError("database disk image is malformed")):
            self.assertEqual(one.run(30), 1)
        self.assertIn("beende mich für einen Neustart", log.output[-1])

    def test_tells_when_a_mailbox_is_down_and_back(self):
        account = "[account:büro]\nhost = localhost\nport = %d\nuser = %s2\npassword = geheim\nca_file = %s\n"
        one = self.one(account % (1, self.user, self.server.ca))
        mascot.save(one.store, {"name": "Dieter", "on": {}, "looks": []})
        one.edit({"filter": {"alert": "t"}, "web": {"serious": "no"}})

        def titles():
            self.me.select("INBOX")
            uids = self.me.uid("SEARCH", "HEADER", "Message-ID", "<alarm.")[1][0].split()
            return [str(email.message_from_bytes(self.me.uid("FETCH", uid, "(BODY.PEEK[HEADER])")[1][0][1], policy=email.policy.default)["Subject"]) for uid in uids]

        def user():
            try:
                self.wait(titles)
                one.edit({"account:büro": {"port": str(self.server.port)}})   # repariert
                self.wait(lambda: len(titles()) == 2)
            finally:
                one.signal()
        with mock.patch.multiple(alarm, AFTER=0, Mailbox=self.connect), mock.patch.object(service, "WATCH_SECONDS", 0.1), mock.patch("signal.signal"), \
                mock.patch.object(language, "of_terminal", lambda: "de"):
            thread = threading.Thread(target=user)
            thread.start()
            one.run(40)
            thread.join(40)
        self.assertEqual(titles(), ["Dieter kommt nicht mehr an „büro“", "Dieter frisst wieder: büro"])
        self.assertEqual(one.store.get("alarm"), "[]")

    def test_settings_may_change_while_it_calculates(self):
        self.train()
        real, begun = model.train, threading.Event()

        def slow(mails):
            begun.set()
            time.sleep(2.5)
            return real(mails)
        with mock.patch.object(service, "STOP_SECONDS", 1), mock.patch.object(model, "train", slow):
            one = self.one()
            one.adapt(0)
            self.assertTrue(begun.wait(15))
            one.edit({"filter": {"spam_threshold": "0.95"}})
            self.assertTrue(one.adapt(60))
            self.assertEqual([w.basis.spam_threshold for w in one.workers], [.95])
            self.wait(lambda: not one.store.training.locked())

    def test_a_whole_day(self):
        """Alles, was nebenher läuft, stößt der Dienst selbst an, und zum Feierabend räumt er auf."""
        from tests.test_unit import FakeDav
        books = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeDav)
        threading.Thread(target=books.serve_forever, args=(0.05,), daemon=True).start()
        self.addCleanup(books.server_close), self.addCleanup(books.shutdown)
        FakeDav.moved, FakeDav.broken, FakeDav.seen, FakeDav.cards = "", None, [], {"/books/a%20b/1.vcf": "EMAIL:anna@kunde.example"}
        self.train()
        with socket.socket() as free:
            free.bind(("127.0.0.1", 0))
            port = free.getsockname()[1]
        one = self.one("[addressbook:b]\nurl = http://127.0.0.1:%d/\nuser = anna\npassword = schlüssel\n"
                       "[web]\nlisten = 127.0.0.1\nport = %d\npassword = vorfuehrung\n" % (books.server_port, port))
        store, seen = one.store, {}
        store.settle("t", "jemand anderes")
        store.mark_handled("check", "t", "INBOX", 1, [1])
        folder = os.path.dirname(store.path)

        def day():
            try:
                self.wait(lambda: store.is_contact("anna@kunde.example") and os.path.exists(os.path.join(folder, "sicherung.db")) and not store.due(), 30)
                self.wait(lambda: one.server and one.worker("t").healthy)
                seen["fremd"] = store.handled("check", "t", "INBOX", 1)
                before = one.worker("t")
                one.edit({"filter": {"active": "yes"}})
                self.wait(lambda: one.worker("t") not in (None, before) and one.worker("t").healthy)
                self.assertFalse(before.is_alive())
                box = one.worker("t").box
                one.clock -= 3600
                self.wait(lambda: one.worker("t").box not in (None, box) and one.worker("t").healthy)
                seen["fertig"] = True
            finally:
                os.kill(os.getpid(), signal.SIGTERM)
        thread, handlers = threading.Thread(target=day), {n: signal.getsignal(n) for n in (signal.SIGTERM, signal.SIGINT)}
        self.addCleanup(lambda: [signal.signal(*pair) for pair in handlers.items()])
        thread.start()
        with mock.patch.object(service, "WATCH_SECONDS", 0.1), self.assertLogs("spamdizzle", "INFO") as log:
            self.assertEqual(one.run(), 0)
        thread.join()
        self.assertEqual(seen, {"fremd": {}, "fertig": True})   # was unter dieser Bezeichnung früher erledigt war, gilt nicht mehr
        text = "\n".join(log.output)
        for said in ("Probelauf (ändert nichts)", "Sicherung der Lerndaten angelegt", "1 Konto/Konten, aktiv", "(60 min)", "beendet"):
            self.assertIn(said, text)
        self.assertFalse(any(worker.is_alive() for worker in one.workers))
        with socket.socket() as again:
            self.assertNotEqual(again.connect_ex(("127.0.0.1", port)), 0)

    @mock.patch.object(engine.Worker, "RETRY", 90)
    def test_after_sleeping_it_reconnects_at_once(self):
        one = self.one()
        one.adapt(0)
        worker = one.worker("t")
        self.wait(lambda: worker.healthy and worker.box)
        box = worker.box
        for slept in (0, 50):      # die Uhr wird auch einmal gestellt
            one.clock -= slept
            one.wake_up()
        self.assertIs(worker.box, box)
        one.clock -= 8 * 3600
        with self.assertLogs("spamdizzle", "INFO") as log:
            one.wake_up()
            self.wait(lambda: worker.box not in (None, box) and worker.healthy, worker.RETRY / 2)
        self.assertIn("(480 min)", log.output[0])
        with mock.patch.object(engine, "Mailbox", side_effect=OSError("kein Netz")) as missing:
            worker.box.cut()
            self.wait(lambda: missing.called or worker.learn_soon())   # ein einzelnes Wecken kann noch in die laufende Runde fallen
        worker.awake()             # auch wer gerade auf den nächsten Versuch wartet
        self.wait(lambda: worker.healthy, worker.RETRY / 2)

    def test_waking_up_in_the_middle_of_a_round(self):
        """Eben fertig geprüft und noch nicht am Warten: Auch dann wird sofort neu verbunden"""
        one = self.one()
        one.adapt(0)
        worker, boxes = one.worker("t"), []

        def report(box):
            boxes.append(box)
            if len(boxes) == 1:
                worker.awake()
        with mock.patch.object(worker.filter, "report", side_effect=report):
            worker.learn_soon()
            self.wait(lambda: boxes)
            self.wait(lambda: worker.box not in (None, boxes[0]) and worker.healthy, worker.RETRY / 2)

    def test_look_reaches_the_weekly_report_at_once(self):
        one = self.one("report = de\n")
        one.adapt(0)
        worker = one.worker("t")
        one.edit({"web": {"serious": "yes"}})
        one.adapt(60)
        self.assertIs(one.worker("t"), worker)
        self.assertTrue(worker.filter.cfg.web.serious)

    def test_frozen_server_does_not_stop_everything(self):
        """Der Server friert mitten in der Verbindung ein, und jemand ändert etwas: Der Dienst muss weiterlaufen."""
        path = os.path.join(self._dir.name, "c.ini")
        gate = Gate(self.server.port)
        self.addCleanup(gate.close)
        with open(path, "w") as f:
            f.write("[account:t]\nhost = localhost\nport = %d\nuser = %s\npassword = geheim\nca_file = %s\n"
                    % (gate.port, self.user, self.server.ca))
        os.chmod(path, 0o600)
        store, failed = Store(os.path.join(self._dir.name, "state", "b.db"), engine.SIGNATURE), []
        self.addCleanup(store.close)
        running = service.Service(path, store)

        def user():
            try:
                self.wait(lambda: getattr(running.worker("t"), "healthy", False))
                first = running.worker("t")
                gate.frozen = True
                running.edit({"filter": {"active": "yes"}})
                self.wait(lambda: running.worker("t") is not first)
                self.assertFalse(first.is_alive())
                second = running.worker("t")   # hängt jetzt schon beim Verbinden, auch das hält nichts auf
                running.edit({"filter": {"active": "no"}})
                self.wait(lambda: running.worker("t") is not second)
                gate.frozen = False
                self.wait(lambda: getattr(running.worker("t"), "healthy", False), 25)
            except BaseException as e:
                failed.append(e)
            finally:
                running.signal()

        with mock.patch.object(service, "STOP_SECONDS", 4), mock.patch.object(service, "WATCH_SECONDS", .1):
            thread = threading.Thread(target=user)
            thread.start()
            code = running.run(50)
            thread.join()
        if failed:
            raise failed[0]
        self.assertEqual(code, 0)

    def test_from_nothing_to_filtering(self):
        with socket.socket() as free:
            free.bind(("127.0.0.1", 0))
            self.port, self.cookie = free.getsockname()[1], ""
        path = os.path.join(self._dir.name, "c.ini")
        with open(path, "w") as f:
            f.write("# Kommentar\n[filter]\nmin_trained = 20\n[web]\npassword = lang-genug\nport = %d\n" % self.port)
        os.chmod(path, 0o600)
        self.train()
        store, failed = Store(os.path.join(self._dir.name, "state", "a.db"), engine.SIGNATURE), []
        self.addCleanup(store.close)
        running = service.Service(path, store)

        def user():
            try:
                self.wait(lambda: running.server)
                self.ask("login", {"password": "lang-genug"})
                self.assertEqual(self.ask("overview")["accounts"], [])
                new = {"name": "studio", "host": "localhost", "port": self.server.port, "user": self.user, "password": "geheim"}
                found = self.ask("accounts/check", new)
                self.assertEqual((found["spam"], found["marks"], found["move"], found["problem"]), ("Junk", True, True, ""))
                self.ask("accounts", dict(new, new=True))
                state = lambda name="studio": next(a for a in self.ask("overview")["accounts"] if a["name"] == name)
                self.wait(lambda: state()["healthy"])
                first = running.worker("studio")

                spam = self.new("spam")   # Probelauf
                self.wait(lambda: len(self.ask("mails")) == 1)
                self.assertIn(spam, self.content("INBOX"))
                self.ask("settings", {"active": True})
                self.wait(lambda: running.worker("studio") not in (None, first) and state()["healthy"])
                early, spam = spam, self.new("spam")
                self.wait(lambda: {early, spam} <= set(self.content("Junk")))   # auch, was im Probelauf noch liegen blieb

                second = running.worker("studio")   # ein zweites, gestörtes Postfach stört das erste nicht
                config.edit(path, {"account:kaputt": {"host": "localhost", "port": str(self.server.port), "user": "x", "password": "falsch"}})
                self.wait(lambda: running.worker("kaputt") and "Anmeldung" in state("kaputt")["problem"])
                self.assertIs(running.worker("studio"), second)
                self.ask("accounts/delete", {"name": "kaputt"})
                self.wait(lambda: not running.worker("kaputt"))

                def noted():   # umbenannt: Der Filter kennt es noch und liest nichts neu ein
                    return [store._rows("SELECT count(*) FROM %s" % table)[0][0] for table in ("wanted", "junked", "verdicts", "learned")]
                before = noted()
                self.ask("accounts", {"name": "studio", "rename": "Büro 2"})
                self.wait(lambda: running.worker("Büro 2") and state("Büro 2")["healthy"])
                self.assertEqual((noted(), {m["account"] for m in self.ask("mails")}, store.get("ok:studio")), (before, {"Büro 2"}, None))
                self.ask("accounts", {"name": "Büro 2", "rename": "studio"})
                self.wait(lambda: running.worker("studio") and state()["healthy"])
                self.assertEqual(noted(), before)
                second = running.worker("studio")

                mine = next(m["id"] for m in self.ask("mails?kind=spam"))   # eine Korrektur wird gleich gelernt, nicht erst in 15 min
                self.assertEqual(self.ask("mails/%d" % mine, {"spam": False}), {"result": "moved"})
                self.wait(lambda: self.ask("overview")["learned"]["ham"] == 31)
                self.assertIn(spam, self.content("INBOX"))

                self.ask("accounts", {"name": "studio", "active": False})   # nur dieses Postfach in den Probelauf
                self.wait(lambda: running.worker("studio") is not second and state()["healthy"])
                other = self.new("spam")
                self.wait(lambda: len(self.ask("mails?kind=spam")) == 3)
                self.assertIn(other, self.content("INBOX"))
            except BaseException as e:
                failed.append(e)
            finally:
                running.signal()

        with mock.patch.object(service, "WATCH_SECONDS", 0.1), mock.patch.dict(os.environ, SSL_CERT_FILE=self.server.ca):
            thread = threading.Thread(target=user)
            thread.start()
            code = running.run(60)
            thread.join()
        if failed:
            raise failed[0]
        self.assertEqual(code, 0)
        with open(path) as f:
            self.assertTrue(f.read().startswith("# Kommentar\n"))


class CliTest(ImapCase):
    def run_cli(self, *args, speak="de_DE.UTF-8"):
        out = io.StringIO()
        logging.getLogger().handlers.clear()   # sonst schreibt das Protokoll noch in den vorigen Aufruf
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out), mock.patch.dict(os.environ, LC_ALL=speak), \
                mock.patch.object(cli.Voice, "words", cli.Voice.words):
            code = cli.main(["--config", self.config, "--state", os.path.join(self._dir.name, "state")] + list(args))
        return code, out.getvalue()

    def write_config(self, password="geheim", active="yes"):
        self.config = os.path.join(self._dir.name, "config.ini")
        with open(self.config, "w") as f:
            f.write("[filter]\nactive = %s\nmin_trained = 20\n[account:t]\nhost = localhost\nport = %d\nuser = %s\n"
                    "password = %s\nca_file = %s\n" % (active, self.server.port, self.user, password, self.server.ca))
        os.chmod(self.config, 0o600)

    def test_damaged_data_is_replaced_by_the_copy(self):
        self.train()
        self.write_config()
        self.assertIn("Sicherung der Lerndaten angelegt", self.run_cli("run", "--once")[1])
        path = os.path.join(self._dir.name, "state", "spamdizzle.db")
        with open(path, "r+b") as f:
            size = f.seek(0, 2)
            f.seek(4096)
            f.write(os.urandom(size - 4096))
        spam = self.new("spam")
        self.assertIn("beschädigt. Beim nächsten Start", self.run_cli("status")[1])   # repariert wird nur, wo nur einer am Werk ist
        code, out = self.run_cli("run", "--once")
        self.assertEqual(code, 0)
        self.assertIn("es gilt wieder die Sicherung vom", out)
        self.assertIn(spam, self.content("Junk"))
        self.assertIn("30 Spam", self.run_cli("status")[1])

    def test_someone_elses_mail_is_not_shown(self):
        self.train()
        self.put("INBOX", mail("spam", 990, sender="praxis@arzt.example", subject="Gewinn Casino Befund"), r"(\Seen)", '"02-Dec-2025 10:00:00 +0100"')
        self.write_config()
        self.run_cli("learn")
        self.new("ham", sender="freund@privat.example", subject="Treffen heute")
        self.new("spam", sender="x@gewinn.example")
        self.run_cli("run", "--once")
        self.assertIn("freund@privat.example", self.run_cli("status")[1])
        self.assertIn("praxis@arzt.example", self.run_cli("evaluate")[1])
        with open(self.config, "a") as f:
            f.write("private = yes\nweb_password = nur-fuer-anna\n")
        self.run_cli("run", "--once")
        for command in ("status", "evaluate"):
            code, out = self.run_cli(command)
            self.assertEqual(code, 0)
            self.assertIn("(diskret)", out, command)
            for word in ("freund@", "praxis@", "x@gewinn", "Treffen", "Befund"):
                self.assertNotIn(word, out, command)

    def test_one_broken_account_and_no_changes(self):
        """learn und evaluate arbeiten die übrigen Konten ab, und learn ändert auch bei active = yes nichts."""
        self.train()
        self.write_config()
        with open(self.config) as f:
            text = f.read()
        with open(self.config, "w") as f:
            f.write(text.replace("[account:t]", "[account:kaputt]").replace("geheim", "falsch")
                    + text[text.index("[account:t]"):])
        self.put("Junk", mail("spam", 802), "(sf-claim)")
        self.put("INBOX", mail("spam", 801), "(sf-claim sf-spam)")
        before = {f: self.content(f) for f in ("INBOX", "Junk")}
        code, out = self.run_cli("learn")
        self.assertEqual(code, 1)
        self.assertIn("FEHLER bei kaputt", out)
        self.assertIn("30 Spam, 31 erwünscht", out)
        self.assertEqual(before, {f: self.content(f) for f in before})
        out = self.run_cli("status")[1]
        self.assertRegex(out, r"kaputt, zuletzt.*\n +filtert noch nicht: erst 0 von 20 .*\n.* t, zuletzt.*\n(?! +filtert)")
        code, out = self.run_cli("evaluate")
        self.assertEqual(code, 1)
        self.assertIn("eingestellt", out)

    def test_all_commands(self):
        self.train(60)
        self.write_config()
        self.me.create("Kunden"), self.me.create("Papierkorb")
        code, out = self.run_cli("check")
        self.assertRegex(out, r"Nicht genutzt: +Kunden  \(")
        self.assertRegex(out, r"^== t \(%s @ localhost\)\n +Spamordner: +Junk\n" % re.escape(self.user))
        self.assertRegex(out, r"Markierungen: +ja\n")
        self.assertRegex(out, r"60 Spam in Junk\n")
        self.assertEqual(code, 0, out)
        for text in ("Junk", SENT, "Archive", "60 Spam", "60 erwünscht", "ja / ja"):
            self.assertIn(text, out)
        code, out = self.run_cli("evaluate")
        self.assertEqual(code, 0, out)
        self.assertIn("eingestellt", out)
        out = self.run_cli("learn")[1]
        self.assertIn("60 Spam, 60 erwünscht", out)
        self.assertNotRegex(out, "wartet|greift erst")
        with mock.patch.object(engine, "SIGNATURE", "neu"):   # wie nach einer Aktualisierung
            for _ in range(2):   # nachsehen allein stellt noch nichts um
                self.assertIn("neu gelernt", self.run_cli("status")[1])
            self.assertIn("60 Spam, 60 erwünscht", self.run_cli("learn")[1])
            self.assertNotIn("neu gelernt", self.run_cli("status")[1])
        spam = self.new("spam")
        code, out = self.run_cli("run", "--once")
        self.assertEqual(code, 0, out)
        self.assertIn(spam, self.content("Junk"))
        code, out = self.run_cli("status")
        self.assertEqual(code, 0)
        self.assertIn("verschoben", out)
        code, out = self.run_cli("explain", "1")
        self.assertEqual(code, 0)
        self.assertRegex(out, r"\+\d+  casino")
        path = os.path.join(self._dir.name, "x.eml")
        with open(path, "wb") as f:
            f.write(mail("spam", 5))
        self.assertIn("spam (", self.run_cli("explain", path)[1])
        self.assertIn(0, (self.run_cli("run", "--for", seconds)[0] for seconds in ("5", "40")))   # Zeit genug auch auf ausgelasteten Rechnern
        change = threading.Timer(1, self.write_config, kwargs={"active": "no"})
        change.start()
        with mock.patch.object(service, "WATCH_SECONDS", 0.1):
            code, out = self.run_cli("run", "--for", "5")
        self.assertEqual((code, "Konto/Konten, aktiv" in out, "Konto/Konten, Probelauf" in out), (0, True, True), out)
        self.assertIn("Passwort: ", self.run_cli("password")[1])
        for command, text in (("password", "Password: "), ("status", "State:     stopped, trial mode"), ("check", "Spam folder:     Junk"),
                              ("evaluate", "the more recent half of each was judged"), ("learn", "60 spam, 60 wanted")):
            out = self.run_cli(command, speak="en_US.UTF-8")[1]
            self.assertIn(text, out)
            self.assertNotRegex(out, "[äöüß]|Ordner|Postfach|nicht", command)
        self.assertGreaterEqual(len(config.load(self.config).web.password), 12)
        for what in ("²", "9" * 30, "999"):
            self.assertEqual(self.run_cli("explain", what)[0], 1)
        self.assertEqual(self.run_cli("--log", "/gibt/es/nicht/x.log", "status")[0], 2)

    def test_a_young_mailbox_says_what_it_waits_for(self):
        self.train(7)
        self.write_config()
        log = os.path.join(self._dir.name, "protokoll.log")
        umask = os.umask(0o022)
        self.addCleanup(os.umask, umask)
        code, out = self.run_cli("--log", log, "learn")
        self.assertEqual(code, 0)
        self.assertRegex(out, r"greift erst ab je 20 Mails.*\n.*auf 20 erwünschte Mails von dort, noch zu wenige: t \(7\)")
        self.assertRegex(self.run_cli("status")[1], r"nötig sind je 20 [^\0]*erst 7 von 20")
        self.assertEqual(os.stat(log).st_mode & 0o777, 0o600)   # darin stehen Absender und Betreffzeilen
        with open(log, encoding="utf-8") as f:
            self.assertRegex(f.read(), r"^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d,\d+ INFO ")
        code, out = self.run_cli("evaluate")
        self.assertEqual((code, "mindestens 20" in out), (1, True))

    def test_errors_are_readable(self):
        self.write_config(password="falsch")
        for command in (["check"], ["learn"], ["run", "--once"]):
            code, out = self.run_cli(*command)
            self.assertEqual(code, 1)
            self.assertIn("Passwort? ([AUTH", out)
            self.assertNotIn("Traceback", out)
        self.config = "/gibt/es/nicht"
        self.assertEqual(self.run_cli("status")[0], 2)


if __name__ == "__main__":
    unittest.main()
