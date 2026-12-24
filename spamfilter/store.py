"""Lokaler Speicher (SQLite): gelernte Tokens, Kontakte, Protokoll der Entscheidungen.

Jede Maschine hat ihren eigenen. Abgeglichen wird nichts: beide lernen aus denselben
Ordnern auf dem Server und kommen so zum gleichen Stand.
"""

import json
import os
import sqlite3
import threading
import time
import zlib
from contextlib import contextmanager

LIVE = 0     # aus den eigenen Postfächern gelernt
CORPUS = 1   # importierter Fremdbestand, einzeln ersetz- und löschbar

_SCHEMA = """
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS tokens(token TEXT, layer INT, spam INT NOT NULL, ham INT NOT NULL,
    PRIMARY KEY(token, layer)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS totals(layer INT PRIMARY KEY, spam INT NOT NULL, ham INT NOT NULL);
CREATE TABLE IF NOT EXISTS learned(key TEXT PRIMARY KEY, label TEXT NOT NULL, layer INT NOT NULL, tokens BLOB);
CREATE TABLE IF NOT EXISTS junked(account TEXT, key TEXT, received TEXT, validity INT, uid INT, moved INT, ts REAL,
    PRIMARY KEY(account, key, received, validity, uid)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS handled(purpose TEXT, account TEXT, folder TEXT, validity INT, uid INT, ts REAL,
    PRIMARY KEY(purpose, account, folder, validity, uid)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS contacts(address TEXT PRIMARY KEY) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS verdicts(id INTEGER PRIMARY KEY, ts REAL, account TEXT,
    sender TEXT, subject TEXT, label TEXT, score REAL, reason TEXT, action TEXT, clues TEXT);
"""


class Store:
    def __init__(self, path, signature):
        os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
        self.lock = threading.RLock()
        self.db = sqlite3.connect(path, timeout=60, isolation_level=None, check_same_thread=False)
        os.chmod(path, 0o600)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=NORMAL")
        self.db.executescript(_SCHEMA)
        self.relearn = False
        old = self.get("signature")
        if old != signature:
            if old is not None:
                self.reset(LIVE)
                self.relearn = True
            self.set("signature", signature)

    def close(self):
        with self.lock:
            self.db.close()

    @contextmanager
    def transaction(self):
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                yield self.db
            except BaseException:
                self.db.execute("ROLLBACK")
                raise
            self.db.execute("COMMIT")

    def _rows(self, sql, args=()):
        with self.lock:
            return self.db.execute(sql, args).fetchall()

    def get(self, key, default=None):
        rows = self._rows("SELECT value FROM meta WHERE key=?", (key,))
        return rows[0][0] if rows else default

    def set(self, key, value):
        with self.transaction() as db:
            db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)", (key, str(value)))

    # --- Lernen ---

    def totals(self, layer=None):
        where, args = ("", ()) if layer is None else (" WHERE layer=?", (layer,))
        spam, ham = self._rows("SELECT sum(spam), sum(ham) FROM totals" + where, args)[0]
        return spam or 0, ham or 0

    def counts(self, tokens):
        out, tokens = {}, list(tokens)
        for i in range(0, len(tokens), 500):
            part = tokens[i:i + 500]
            marks = ",".join("?" * len(part))
            for token, spam, ham in self._rows(
                    "SELECT token, sum(spam), sum(ham) FROM tokens WHERE token IN (%s) GROUP BY token" % marks, part):
                out[token] = (spam, ham)
        return out

    def _bump(self, db, tokens, label, layer, sign):
        spam, ham = (sign, 0) if label == "spam" else (0, sign)
        if sign > 0:
            db.executemany("INSERT INTO tokens VALUES(?,?,?,?) ON CONFLICT(token, layer) "
                           "DO UPDATE SET spam=spam+excluded.spam, ham=ham+excluded.ham",
                           [(t, layer, spam, ham) for t in tokens])
        else:
            db.executemany("UPDATE tokens SET spam=max(0,spam+?), ham=max(0,ham+?) WHERE token=? AND layer=?",
                           [(spam, ham, t, layer) for t in tokens])
            db.executemany("DELETE FROM tokens WHERE token=? AND layer=? AND spam=0 AND ham=0",
                           [(t, layer) for t in tokens])
        db.execute("INSERT INTO totals VALUES(?,?,?) ON CONFLICT(layer) DO UPDATE SET "
                   "spam=max(0,spam+?), ham=max(0,ham+?)", (layer, max(0, spam), max(0, ham), spam, ham))

    def learn(self, key, tokens, label, layer=LIVE):
        """-> 'new', 'same' oder 'changed' (war bisher andersherum gelernt).

        Die Tokens werden mitgespeichert, damit Umlernen genau das zurücknimmt, was gezählt wurde.
        """
        with self.transaction() as db:
            row = db.execute("SELECT label, layer, tokens FROM learned WHERE key=?", (key,)).fetchone()
            if row and row[0] == label and (row[1] == layer or layer == CORPUS):
                return "same"
            if row:   # auch bei gleichem Urteil: Import wird zu selbst Gelerntem und übersteht dessen Austausch
                self._bump(db, json.loads(zlib.decompress(row[2]).decode("utf-8")), row[0], row[1], -1)
            self._bump(db, tokens, label, layer, +1)
            blob = zlib.compress(json.dumps(sorted(tokens), ensure_ascii=False).encode("utf-8"))
            db.execute("INSERT OR REPLACE INTO learned VALUES(?,?,?,?)", (key, label, layer, blob))
            return "new" if not row else "same" if row[0] == label else "changed"

    def learned_as(self, key):
        """(label, layer) oder None"""
        rows = self._rows("SELECT label, layer FROM learned WHERE key=?", (key,))
        return rows[0] if rows else None

    def reset(self, layer):
        with self.transaction() as db:
            for table in ("tokens", "totals", "learned"):
                db.execute("DELETE FROM %s WHERE layer=?" % table, (layer,))
            if layer == LIVE:
                db.execute("DELETE FROM handled WHERE purpose='learn'")
                db.execute("DELETE FROM meta WHERE key LIKE 'boot:%'")

    # --- Welche Nachrichten sind schon erledigt? ---

    def handled(self, purpose, account, folder, validity):
        """{uid: Zeitpunkt}"""
        return dict(self._rows("SELECT uid, ts FROM handled WHERE purpose=? AND account=? AND folder=? AND validity=?",
                               (purpose, account, folder, validity)))

    def mark_handled(self, purpose, account, folder, validity, uids):
        now = time.time()
        with self.transaction() as db:
            db.executemany("INSERT OR IGNORE INTO handled VALUES(?,?,?,?,?,?)",
                           [(purpose, account, folder, validity, u, now) for u in uids])

    def unmark_handled(self, purpose, account, folder, validity, uids):
        with self.transaction() as db:
            db.executemany("DELETE FROM handled WHERE purpose=? AND account=? AND folder=? AND validity=? AND uid=?",
                           [(purpose, account, folder, validity, u) for u in uids])

    def forget_handled(self, account, folder, validity, keep):
        """Vergisst UIDs, die es im Ordner nicht mehr gibt, und alte UIDVALIDITY-Stände."""
        keep, newest = set(keep), max(keep, default=0)
        with self.transaction() as db:
            db.execute("DELETE FROM handled WHERE account=? AND folder=? AND validity<>?", (account, folder, validity))
            gone = {r[0] for r in db.execute("SELECT DISTINCT uid FROM handled WHERE account=? AND folder=?",
                                             (account, folder)) if r[0] <= newest or not keep} - keep
            db.executemany("DELETE FROM handled WHERE account=? AND folder=? AND uid=?",
                           [(account, folder, u) for u in gone])

    # --- Was lag schon einmal im Spamordner? ---

    def add_junked(self, account, validity, deliveries, moved=False):
        """deliveries: [(key, received, uid im Spamordner)]. moved: dieser Filter hat sie dorthin verschoben.
        uid 0 heißt: verschoben, aber der Server hat die neue UID nicht genannt."""
        now = time.time()
        with self.transaction() as db:
            for key, received, uid in deliveries:
                flag, since = int(moved), now
                if uid:   # ersetzt den Platzhalter und Angaben aus einem früheren Stand des Ordners
                    where = " FROM junked WHERE account=? AND key=? AND received=? AND (uid=0 OR validity<>?)"
                    which = (account, key, received, validity)
                    row = db.execute("SELECT moved, ts" + where, which).fetchone()
                    if row:
                        flag, since = row
                        db.execute("DELETE" + where, which)
                db.execute("INSERT OR IGNORE INTO junked VALUES(?,?,?,?,?,?,?)",
                           (account, key, received, validity, uid, flag, since))
            db.execute("DELETE FROM junked WHERE ts<?", (now - 180 * 86400,))

    def junked(self, account, key, received):
        """{(uidvalidity, uid) im Spamordner: (vom Filter verschoben, Zeitpunkt)} für diese Zustellung"""
        return {(validity, uid): (moved, ts) for validity, uid, moved, ts in self._rows(
            "SELECT validity, uid, moved, ts FROM junked WHERE account=? AND key=? AND received=?",
            (account, key, received))}

    # --- Kontakte und Protokoll ---

    def add_contacts(self, addresses):
        with self.transaction() as db:
            db.executemany("INSERT OR IGNORE INTO contacts VALUES(?)", [(a,) for a in addresses])

    def is_contact(self, address):
        return bool(self._rows("SELECT 1 FROM contacts WHERE address=?", (address,)))

    def contact_count(self):
        return self._rows("SELECT count(*) FROM contacts")[0][0]

    def add_verdict(self, account, sender, subject, verdict, action):
        with self.transaction() as db:
            db.execute("INSERT INTO verdicts(ts,account,sender,subject,label,score,reason,action,clues) "
                       "VALUES(?,?,?,?,?,?,?,?,?)",
                       (time.time(), account, sender, subject[:300], verdict.label, verdict.score,
                        verdict.reason, action, json.dumps(verdict.clues[:25], ensure_ascii=False)))
            db.execute("DELETE FROM verdicts WHERE ts<?", (time.time() - 90 * 86400,))

    def verdicts(self, limit=20, only=None):
        where, args = ("WHERE id=?", (only,)) if only is not None else ("", ())
        return self._rows("SELECT id,ts,account,sender,subject,label,score,reason,action,clues FROM verdicts "
                          + where + " ORDER BY id DESC LIMIT ?", args + (limit,))

    def verdict_summary(self, days=30):
        return self._rows("SELECT label, action, count(*) FROM verdicts WHERE ts>? GROUP BY label, action ORDER BY 3 DESC",
                          (time.time() - days * 86400,))
