"""Lokaler Speicher (SQLite): gelernte Tokens, Kontakte, Protokoll der Entscheidungen.

Jede Maschine hat ihren eigenen. Abgeglichen wird nichts: beide lernen aus denselben
Ordnern auf dem Server und kommen so zu fast dem gleichen Stand.
"""

import collections
import json
import logging
import os
import re
import shutil
import sqlite3
import threading
import time
import zlib
from array import array
from contextlib import contextmanager

from . import bayes, model, tokenizer

LOG = logging.getLogger("spamdizzle")

KEPT, BROKEN, BEFORE = "sicherung.db", "beschaedigt.db", "vorher.db"   # neben dem Bestand; BEFORE: vor einem Umzug
KEEP_SECONDS, JOURNAL_SECONDS = 86400, 90 * 86400

LIVE = 0     # aus den eigenen Postfächern gelernt
PERSONAL = ("dieter:", "dieter-photo:", "game:", "game2:", "game3:", "tin:", "show:", "met:")   # was in meta nur dem Menschen hinter einem Postfach gehört
STATE = ("ok:", "nomarks:", "flood:", "strangers:", "recent:", "report:")   # und was der Filter dort über das Postfach selbst vermerkt
NOTES = ("wanted", "handled", "junked", "verdicts", "habits", "tally")   # Tabellen mit einer Spalte account
CORPUS = 1   # importierter Fremdbestand, einzeln ersetz- und löschbar
FORMER = 2   # aus den eigenen Postfächern, aber noch mit den Merkmalen einer früheren Version

_SCHEMA = """
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS tokens(token TEXT, layer INT, spam INT NOT NULL, ham INT NOT NULL,
    PRIMARY KEY(token, layer)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS totals(layer INT PRIMARY KEY, spam INT NOT NULL, ham INT NOT NULL);
CREATE TABLE IF NOT EXISTS learned(key TEXT PRIMARY KEY, label TEXT NOT NULL, layer INT NOT NULL, tokens BLOB);
CREATE TABLE IF NOT EXISTS partly(key TEXT PRIMARY KEY) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS rumours(token TEXT PRIMARY KEY, home TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS junked(account TEXT, key TEXT, received TEXT, validity INT, uid INT, moved INT, ts REAL,
    PRIMARY KEY(account, key, received, validity, uid)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS handled(purpose TEXT, account TEXT, folder TEXT, validity INT, uid INT, ts REAL,
    PRIMARY KEY(purpose, account, folder, validity, uid)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS wanted(account TEXT, key TEXT, PRIMARY KEY(account, key)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS habits(account TEXT, address TEXT, news INT NOT NULL, PRIMARY KEY(account, address)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS contacts(address TEXT PRIMARY KEY) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS book_contacts(address TEXT, book TEXT, PRIMARY KEY(address, book)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS books(name TEXT PRIMARY KEY, source TEXT, tried REAL, ok REAL, problem TEXT);
CREATE TABLE IF NOT EXISTS verdicts(id INTEGER PRIMARY KEY, ts REAL, account TEXT,
    sender TEXT, subject TEXT, label TEXT, score REAL, reason TEXT, action TEXT, clues TEXT,
    key TEXT, received TEXT, fixed TEXT);
CREATE TABLE IF NOT EXISTS tally(account TEXT, what TEXT, n INT NOT NULL, PRIMARY KEY(account, what)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS model(token TEXT PRIMARY KEY, weight REAL NOT NULL, mails BLOB NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS doubts(key TEXT PRIMARY KEY, label TEXT NOT NULL, doubt REAL NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS settled(key TEXT PRIMARY KEY, label TEXT) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS model_head(changes INT, ts REAL, seconds REAL, spam BLOB, norms BLOB);
"""

_CHUNK = 100   # immer gleich viele Platzhalter: so bereitet SQLite die Abfrage nur einmal vor
_COUNTS = "SELECT token, spam, ham FROM tokens WHERE token IN (%s)" % ",".join("?" * _CHUNK)
_HOMES = "SELECT token, home FROM rumours WHERE token IN (%s)" % ",".join("?" * _CHUNK)
_MODEL = "SELECT token, weight, mails FROM model WHERE token IN (%s)" % ",".join("?" * _CHUNK)
MODEL_MAILS = 10_000   # so viele der neuesten je Sorte gehen ins Modell ein, damit es auch auf dem NAS schnell bleibt
MODEL_PAUSE = 20       # Neu gerechnet wird höchstens ein Zwanzigstel der Zeit
DONE = ("verschoben", "andere Maschine")   # damit liegt Spam wirklich im Spamordner
FORGED = {"auth:fail", "name:!other-address", "+re:own-name"}   # Merkmale eines falschen Absenders
DOUBT = 0.9            # So sicher muss er sich sein, dass eine gelernte Mail zur anderen Sorte gehört, um nachzufragen
CHECKED, MODEL_DOUBTS = 150, 40   # so viele sieht er sich dafür genauer an, und nach so vielen fragt er höchstens


def _unpack(blob):
    """Die Merkmale einer gelernten Mail. Ist ein Eintrag auf der Platte verdorben, fällt nur er weg: Sonst ließe sich nie
    wieder ein Modell rechnen."""
    try:
        return json.loads(zlib.decompress(blob).decode("utf-8"))
    except (zlib.error, ValueError):
        return []


def damaged(e):
    """Liegt es an der Datei selbst und nicht etwa an einer vollen Platte?"""
    return isinstance(e, sqlite3.DatabaseError) and bool(re.search("malformed|not a database", str(e)))


def _check(db):
    if db.execute("PRAGMA quick_check(1)").fetchone() != ("ok",):
        raise sqlite3.DatabaseError("database disk image is malformed")


def _sound(path):
    db = sqlite3.connect(path, timeout=60)
    try:
        _check(db)
        return bool(db.execute("SELECT 1 FROM sqlite_master").fetchone())   # auch eine Datei der Länge null wäre gültig
    except sqlite3.DatabaseError as e:
        if not damaged(e):
            raise
        return False
    finally:
        db.close()


def repair(path):
    """Vor dem Start: Ist der Bestand beschädigt, etwa nach einem Stromausfall, kommt er beiseite, und die letzte Sicherung
    tritt an seine Stelle. Ohne sie lernt der Filter von vorn. -> None, wenn alles gut war, sonst das Alter der Sicherung
    als Zeitpunkt oder 0.0"""
    if not os.path.exists(path) or _sound(path):
        return None
    aside, kept = (os.path.join(os.path.dirname(path), name) for name in (BROKEN, KEPT))
    since = os.path.getmtime(kept) if os.path.exists(kept) and _sound(kept) else 0.0
    if since:
        shutil.copyfile(kept, path + ".neu")   # zuerst: Reicht der Platz nicht, bleibt alles, wie es ist
    for end in ("-wal", "-shm", ""):   # was hiervon übrig bliebe, spielte SQLite in den neuen Bestand ein
        if os.path.exists(path + end):
            os.replace(path + end, aside + end)
        elif os.path.exists(aside + end):
            os.unlink(aside + end)
    if since:
        os.replace(path + ".neu", path)
    return since


class Store:
    def __init__(self, path, signature):
        os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
        self.path, self.lock, self.training = path, threading.RLock(), threading.Lock()
        self.head = None   # Kopf des zuletzt gelesenen Modells
        self.friends = None   # (Zeitpunkt, Domains) für familiar_domains
        self.broken = False   # beim Arbeiten als beschädigt aufgefallen, nur ein Neustart hilft
        self.db = sqlite3.connect(path, timeout=60, isolation_level=None, check_same_thread=False)
        os.chmod(path, 0o600)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=NORMAL")
        self.db.execute("PRAGMA secure_delete=ON")   # was gelöscht ist, soll auch in der Datei nicht mehr stehen, siehe wipe
        self.db.executescript(_SCHEMA)
        self._complete("verdicts", "key", "received", "fixed")
        self._complete("settled", "label")
        self.db.execute("CREATE INDEX IF NOT EXISTS verdicts_key ON verdicts(key)")   # sonst läse jede Suche nach einer Mail das ganze Protokoll
        self.signature = signature
        if self.get("signature") is None:
            self.set("signature", signature)
        self.outdated = self.get("signature") != signature

    def _complete(self, table, *columns):
        """Spalten nachrüsten, die eine frühere Version noch nicht kannte"""
        have = {row[1] for row in self.db.execute("PRAGMA table_info(%s)" % table)}
        for column in columns:
            if column not in have:
                self.db.execute("ALTER TABLE %s ADD COLUMN %s TEXT" % (table, column))

    def close(self):
        with self.lock:
            self.db.close()

    @contextmanager
    def transaction(self):
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                yield self.db
                self.db.execute("COMMIT")
            except BaseException:
                if self.db.in_transaction:   # bei voller Platte hat SQLite schon selbst zurückgerollt
                    self.db.execute("ROLLBACK")
                raise

    def wipe(self):
        """Gelöschtes steht noch im Schreibprotokoll der Datenbank (x.db-wal). Hier wird es geleert."""
        with self.lock:
            self.db.execute("PRAGMA wal_checkpoint(TRUNCATE)")

    # --- Sicherung und Umzug ---

    def due(self):
        """Ist es wieder Zeit für keep?"""
        return not 0 <= time.time() - float(self.get("kept", 0)) < KEEP_SECONDS and any(self.totals())

    def keep(self):
        """Die tägliche Sicherung für repair. Ohne das Protokoll, das soll nicht länger aufbewahrt werden als versprochen,
        und ohne alles, was sich neu berechnen lässt."""
        self.set("kept", time.time())   # schon vorher: Misslingt es, dann nicht alle paar Sekunden
        target = os.path.join(os.path.dirname(self.path), KEPT)
        self.copy_to(target + ".neu", without=("verdicts", "model", "model_head", "doubts"))
        os.replace(target + ".neu", target)
        for name in (BROKEN, BEFORE):   # darin steht noch das Protokoll von damals
            for end in ("-wal", "-shm", ""):
                old = os.path.join(os.path.dirname(self.path), name)
                if os.path.exists(old + end) and time.time() - os.path.getmtime(old) > JOURNAL_SECONDS:
                    os.unlink(old + end)
        self.expire()   # auch wenn gerade keine Post kommt
        self.wipe()

    def copy_to(self, path, without=()):
        """Vollständige Kopie, auch im laufenden Betrieb. Ohne das Geheimnis der Weboberfläche: Anmeldungen ziehen nicht mit."""
        if os.path.exists(path):
            os.unlink(path)
        os.close(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600))
        source, copy = sqlite3.connect(self.path, timeout=60), sqlite3.connect(path, isolation_level=None)
        try:
            source.backup(copy)   # über eine eigene Verbindung: So wartet niemand darauf
            copy.execute("PRAGMA journal_mode=DELETE")
            _check(copy)
            copy.execute("DELETE FROM meta WHERE key IN ('web-secret', 'ended', 'moving', 'scolded')")
            for table in without:
                copy.execute("DELETE FROM " + table)
            copy.execute("VACUUM")
        except BaseException:   # eine halbe Kopie nützt niemandem und belegt nur Platz
            copy.close()
            os.unlink(path)
            raise
        finally:
            source.close()
            copy.close()
            for end in ("-wal", "-shm"):   # manches SQLite lässt sie liegen, zum Beispiel das von macOS
                if os.path.exists(path + end):
                    os.unlink(path + end)

    def take(self, path):
        """Ersetzt alles hier Gespeicherte durch eine solche Kopie, ganz oder gar nicht"""
        tables = re.findall(r"CREATE TABLE IF NOT EXISTS (\w+)", _SCHEMA)
        with self.training, self.lock:   # sonst schriebe eine laufende Berechnung ein Modell aus alten Daten dazwischen
            self.db.execute("ATTACH ? AS other", (path,))
            try:
                if self._rows("PRAGMA other.quick_check(1)") != [("ok",)]:
                    raise sqlite3.DatabaseError("beschädigt")
                there = dict(self._rows("SELECT name, sql FROM other.sqlite_master WHERE type='table'"))
                with self.transaction() as db:
                    for table in tables:
                        if table not in there:   # kannte die andere Version noch nicht
                            continue
                        if not there[table].startswith("CREATE TABLE"):
                            raise sqlite3.DatabaseError("unerwartete Tabelle")
                        theirs = {row[1] for row in db.execute("PRAGMA other.table_info(%s)" % table)}
                        columns = ",".join(row[1] for row in db.execute("PRAGMA main.table_info(%s)" % table) if row[1] in theirs)
                        # Was nur für eine Maschine gilt, bleibt hier und kommt nicht mit
                        keep = " WHERE key NOT IN ('web-secret', 'ended', 'moving', 'scolded', 'repaired') AND key NOT LIKE 'ok:%'" if table == "meta" else ""
                        db.execute("DELETE FROM main.%s%s" % (table, keep))
                        db.execute("INSERT INTO main.%s(%s) SELECT %s FROM other.%s%s" % (table, columns, columns, table, keep))
                self.head = None
            finally:
                self.db.execute("DETACH other")

    def _rows(self, sql, args=()):
        with self.lock:
            return self.db.execute(sql, args).fetchall()

    def get(self, key, default=None):
        rows = self._rows("SELECT value FROM meta WHERE key=?", (key,))
        return rows[0][0] if rows else default

    def set(self, key, value):
        with self.transaction() as db:
            db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)", (key, str(value)))

    def first(self, key, value):
        """Schreibt nur, wenn dort noch nichts steht. -> was jetzt dort steht"""
        with self.transaction() as db:
            db.execute("INSERT OR IGNORE INTO meta VALUES(?,?)", (key, str(value)))
        return self.get(key)

    def part(self, account):
        """Das Postfach ist entfernt. Was nur dem Menschen dahinter gehörte, geht mit: Maskottchen, Kostüme und Spielstände."""
        with self.transaction() as db:
            db.executemany("DELETE FROM meta WHERE key=?", [(kind + account,) for kind in PERSONAL])
        self.wipe()

    def settle(self, account, owner):
        """Steht unter dieser Bezeichnung jetzt ein anderes Postfach, gilt nichts mehr, was über das frühere vermerkt
        ist: Sonst hielte der Filter das neue für bekannt und sortierte sofort aus, und der neue Besitzer sähe die Mails
        des alten. Gelerntes bleibt."""
        before = self.get("owner:" + account)
        if before == owner:
            return
        with self.transaction() as db:
            if before is not None:
                for table in NOTES:
                    db.execute("DELETE FROM %s WHERE account=?" % table, (account,))
                boot = "boot:%s:" % account
                db.executemany("DELETE FROM meta WHERE key=?", [(kind + account,) for kind in PERSONAL + STATE])
                db.execute("DELETE FROM meta WHERE substr(key,1,?)=?", (len(boot), boot))
                db.execute("INSERT OR REPLACE INTO meta SELECT 'private:', '1' FROM meta WHERE key=? AND value='1'", ("private:" + account,))
            db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)", ("owner:" + account, owner))
        if before is not None:
            self.wipe()

    def follow(self, accounts):
        """Steht ein bekanntes Postfach nur noch unter einer anderen Bezeichnung in der Konfiguration, ist es umbenannt: Dann
        zieht alles mit um, was darüber vermerkt ist. Sonst finge der Filter dort von vorn an. Der bisherige Worker darf
        nicht mehr laufen."""
        here = {a.name: a.owner() for a in accounts}
        for account in accounts:
            new, owner = account.name, account.owner()
            if self.get("owner:" + new) == owner:
                continue
            gone = [name for name, in self._rows("SELECT substr(key,7) FROM meta WHERE substr(key,1,6)='owner:' AND value=?", (owner,)) if here.get(name) != owner]
            if not gone:
                continue
            old = max(gone, key=lambda name: float(self.get("ok:" + name) or 0))
            if self.get("private:" + old) == "1" and not account.private:   # was bis hierher kam, geht den Betreiber nichts an
                self.hush(old, ("ham", "unsure", "spam"))
            self.settle(new, owner)   # räumt weg, was ein anderes Postfach unter dieser Bezeichnung hinterlassen hat
            boot = "boot:%s:" % old
            with self.transaction() as db:
                for table in NOTES:
                    db.execute("UPDATE OR REPLACE %s SET account=? WHERE account=?" % table, (new, old))
                db.executemany("UPDATE OR REPLACE meta SET key=? WHERE key=?", [(kind + new, kind + old) for kind in PERSONAL + STATE + ("private:", "owner:")])
                db.execute("UPDATE OR REPLACE meta SET key=? || substr(key,?) WHERE substr(key,1,?)=?", ("boot:%s:" % new, len(boot) + 1, len(boot), boot))
            LOG.info("Postfach %s heißt jetzt %s", old, new)

    def admit(self, account):
        """Vor der Arbeit an einem Postfach: Wem gehört es, und was darf davon aufgeschrieben werden?"""
        self.settle(account.name, account.owner())
        self.hush(account.name, account.hushed())
        if self.get("private:" + account.name, "0") != str(int(account.private)):
            self.set("private:" + account.name, int(account.private))

    def private(self):
        """Bezeichnungen aller Postfächer, die jemand anderem gehören oder zuletzt gehörten, auch entfernter. Eine leere
        steht für frühere, deren Bezeichnung inzwischen ein anderes trägt."""
        return {key[8:] for key, in self._rows("SELECT key FROM meta WHERE substr(key,1,8)='private:' AND value='1'")}

    # --- Lernen ---

    def totals(self, layer=None):
        where, args = ("", ()) if layer is None else (" WHERE layer=?", (layer,))
        spam, ham = self._rows("SELECT sum(spam), sum(ham) FROM totals" + where, args)[0]
        return spam or 0, ham or 0

    def counts(self, tokens):
        out, tokens = {}, [t for t in tokens if t[0] != "+"]
        for i in range(0, len(tokens), _CHUNK):
            part = tokens[i:i + _CHUNK]
            for token, spam, ham in self._rows(_COUNTS, part + [None] * (_CHUNK - len(part))):
                other = out.get(token)   # dasselbe Merkmal in der anderen Schicht
                out[token] = (spam + other[0], ham + other[1]) if other else (spam, ham)
        return out

    def _count(self, db, counts, total, layer):
        """counts {token: [spam, ham]} und die Anzahl Mails total [spam, ham] dazuzählen und auf null setzen."""
        db.executemany("INSERT INTO tokens VALUES(?,?,?,?) ON CONFLICT(token, layer) "
                       "DO UPDATE SET spam=spam+excluded.spam, ham=ham+excluded.ham",
                       [(t, layer, n[0], n[1]) for t, n in counts.items()])
        db.execute("INSERT INTO totals VALUES(?,?,?) ON CONFLICT(layer) DO UPDATE SET "
                   "spam=spam+excluded.spam, ham=ham+excluded.ham", (layer, total[0], total[1]))
        counts.clear()
        total[:] = 0, 0

    def _uncount(self, db, tokens, label, layer):
        spam, ham = (1, 0) if label == "spam" else (0, 1)
        tokens = [t for t in tokens if t[0] != "+"]
        db.executemany("UPDATE tokens SET spam=max(0,spam-?), ham=max(0,ham-?) WHERE token=? AND layer=?",
                       [(spam, ham, t, layer) for t in tokens])
        db.executemany("DELETE FROM tokens WHERE token=? AND layer=? AND spam=0 AND ham=0",
                       [(t, layer) for t in tokens])
        db.execute("UPDATE totals SET spam=max(0,spam-?), ham=max(0,ham-?) WHERE layer=?", (spam, ham, layer))

    def learn(self, key, tokens, label, layer=LIVE):
        """-> 'new', 'same' oder 'changed' (war bisher andersherum gelernt)."""
        return self.learn_all([(key, tokens, label)], layer)[0]

    def _hearsay(self, db, tokens):
        """Was aus einem eigenen Fund zählt, siehe tokenizer.unconfirmed. Was er zum ersten Mal sieht, steht so lange in rumours."""
        known, homes = self.counts(tokens), {}
        new = [t for t in tokens if t[0] != "+" and t not in known]
        for i in range(0, len(new), _CHUNK):
            part = new[i:i + _CHUNK]
            homes.update(self._rows(_HOMES, part + [None] * (_CHUNK - len(part))))
        before = set(homes)
        kept = tokenizer.unconfirmed(tokens, known, homes)
        db.executemany("INSERT INTO rumours VALUES(?,?)", [(t, home) for t, home in homes.items() if t not in before])
        db.executemany("DELETE FROM rumours WHERE token=?", [(t,) for t in before & kept])
        return kept

    def learn_all(self, mails, layer=LIVE, own=False):
        """[(key, tokens, label)] ganz oder gar nicht lernen. -> je Mail 'new', 'same', 'changed' oder 'fuller'
        own: eigene Funde, denen bloß niemand widersprochen hat. Sie zählen nur zum Teil und stehen dann in partly, bis ein
        Mensch sie bestätigt.

        Ein Stapel geht viel schneller als einzelne Mails, weil sich die meisten Merkmale wiederholen.
        Die Tokens werden mitgespeichert, damit Umlernen genau das zurücknimmt, was gezählt wurde.
        """
        results, counts, total = [], {}, [0, 0]
        with self.transaction() as db:
            for key, tokens, label in mails:
                row = db.execute("SELECT label, layer, tokens FROM learned WHERE key=?", (key,)).fetchone()
                if layer == CORPUS or row and row[1] == FORMER:   # noch einmal gelernt: Was ein Mensch dazu entschieden hat, bleibt
                    label = next((said for said, in db.execute("SELECT label FROM settled WHERE key=? AND label IS NOT NULL", (key,))), label)
                thin = bool(row and db.execute("SELECT 1 FROM partly WHERE key=?", (key,)).fetchone())
                fuller = thin and not own and layer == LIVE and row[0] == label
                if row and row[0] == label and (row[1] == layer or layer == CORPUS) and not fuller:
                    results.append("same")
                    continue
                if row or own:
                    self._count(db, counts, total, layer)   # erst Gezähltes kann zurückgenommen werden
                if row:   # auch bei gleichem Urteil: Import wird zu selbst Gelerntem und übersteht dessen Austausch
                    self._uncount(db, _unpack(row[2]), row[0], row[1])
                if own:
                    whole, tokens = len(tokens), self._hearsay(db, tokens)
                    thin = len(tokens) < whole
                elif thin:   # umgelernt aus dem, was davon gespeichert ist: Der Rest fehlt immer noch
                    thin = sorted(tokens) == _unpack(row[2])
                column = 0 if label == "spam" else 1
                for token in tokens:
                    if token[0] == "+":   # Machart, zählt nur im Modell
                        continue
                    if token not in counts:
                        counts[token] = [0, 0]
                    counts[token][column] += 1
                total[column] += 1
                blob = zlib.compress(json.dumps(sorted(tokens), ensure_ascii=False).encode("utf-8"), 1)
                db.execute("INSERT OR REPLACE INTO learned VALUES(?,?,?,?)", (key, label, layer, blob))
                db.execute("INSERT OR IGNORE INTO partly VALUES(?)" if thin else "DELETE FROM partly WHERE key=?", (key,))
                results.append("new" if not row else "changed" if row[0] != label else "fuller" if fuller else "same")
                if results[-1] == "changed":   # die jüngste Entscheidung gilt
                    db.execute("UPDATE settled SET label=? WHERE key=?", (label, key))
                if results[-1] != "same" and layer == LIVE:
                    judged = db.execute("SELECT account, label FROM verdicts WHERE key=? ORDER BY id DESC LIMIT 1", (key,)).fetchone()
                    if judged and judged[1] != label:   # unsicher oder falsch beurteilt: Hier hatte ein Mensch das letzte Wort
                        self._count_up(db, judged[0], collections.Counter(decided=1))
            if any(total):
                self._count(db, counts, total, layer)
            if set(results) - {"same"}:
                self._changed(db)
        return results

    @staticmethod
    def _changed(db):
        db.execute("INSERT INTO meta VALUES('changes', 1) ON CONFLICT(key) DO UPDATE SET value=value+1")

    # --- Das Modell aus allem Gelernten ---

    def renew_model(self, update=False):
        """Neu rechnen, falls seither gelernt wurde oder eine frühere Version es gerechnet hat. update: nur dann. -> ob es neu ist"""
        if not self.training.acquire(blocking=False):   # ein anderer Worker rechnet schon
            return False
        try:
            changes, began = int(self.get("changes", 0)), time.time()
            last = self._rows("SELECT changes, ts, seconds FROM model_head")
            former = bool(last) and self.get("method") != model.METHOD
            if update and not former or last and not former and (last[0][0] == changes or 0 <= began - last[0][1] < MODEL_PAUSE * last[0][2]):
                return False
            rows = self._rows(" UNION ALL ".join(["SELECT * FROM (SELECT key, label, tokens FROM learned WHERE label=? ORDER BY rowid DESC LIMIT ?)"] * 2),
                              ("spam", MODEL_MAILS, "ham", MODEL_MAILS))   # in einem Zug, damit keine Mail in beiden Sorten steht
            rows.sort()
            new = model.train((label == "spam", _unpack(blob)) for _, label, blob in rows)
            with self.transaction() as db:
                db.execute("DELETE FROM model")
                db.execute("DELETE FROM model_head")
                db.execute("INSERT OR REPLACE INTO meta VALUES('method', ?)", (model.METHOD,))
                if new:
                    db.executemany("INSERT INTO model VALUES(?,?,?)",
                                   ((t, w, places.tobytes()) for t, (w, places) in sorted(new.rows.items())))
                    db.execute("INSERT INTO model_head VALUES(?,?,?,?,?)",
                               (changes, began, time.time() - began, new.spam, new.norms.tobytes()))
            if new:
                self._look_again(new, rows)
            return bool(new)
        finally:
            self.training.release()

    # --- Zweifel: gelernte Mails, die zur anderen Sorte zu gehören scheinen ---

    def _look_again(self, new, rows):
        """Welche Mails würde das neue Modell anders einordnen, wenn es sie nicht kennte? In Versuchen mit einem Prozent
        absichtlich vertauschter Mails stehen fast alle davon unter den 100 auffälligsten. Einmal am Tag genügt, und sobald
        viel dazugekommen ist."""
        then, _, size = self.get("doubts", "0 0").partition(" ")
        if 0 <= time.time() - float(then) < 86400 and abs(len(rows) - int(size)) * 10 <= len(rows):
            return
        spam, ham = self.totals()
        settled, found = {key for key, in self._rows("SELECT key FROM settled")}, []
        for number in model.misfits(new, CHECKED + len(settled)):
            key, label, blob = rows[number]
            if key in settled:
                continue
            tokens, own = _unpack(blob), (1, 0) if label == "spam" else (0, 1)
            counts = {t: (max(0, s - own[0]), max(0, h - own[1])) for t, (s, h) in self.counts(tokens).items()}
            estimate, _ = bayes.score({t: pair for t, pair in counts.items() if any(pair)}, max(0, spam - own[0]), max(0, ham - own[1]))
            value = model.second_look(new, number, tokens, estimate)
            doubt = 1 - value if label == "spam" else value
            if doubt >= DOUBT:
                found.append((key, label, doubt))
        found.sort(key=lambda one: -one[2])
        with self.transaction() as db:
            db.execute("DELETE FROM doubts")
            db.executemany("INSERT INTO doubts VALUES(?,?,?)", found[:MODEL_DOUBTS])
            db.execute("INSERT OR REPLACE INTO meta VALUES('doubts', ?)", ("%d %d" % (time.time(), len(rows)),))

    def doubts(self, tokens=False):
        """Offene Zweifel, die größten zuerst: [{key, label, layer, doubt, id, sender, subject, ts, places}]. id bis ts aus dem
        Protokoll, falls dort noch etwas steht; places: {postfach: received oder None}, soweit bekannt. tokens: auch die Merkmale"""
        found = self._rows(
            "SELECT d.key, d.label, l.layer, d.doubt, l.tokens FROM doubts d JOIN learned l ON l.key=d.key AND l.label=d.label "
            "WHERE d.key NOT IN (SELECT key FROM settled) AND NOT EXISTS (SELECT 1 FROM verdicts v WHERE v.key=d.key AND v.fixed IS NOT NULL) "
            "ORDER BY d.doubt DESC, d.key")
        if not found:
            return []
        # Alles in einem Zug statt für jede Mail einzeln: Rechnet nebenher das Modell, muss jede Abfrage darauf warten.
        logs, places = {}, {}
        for key, account in self._rows("SELECT key, account FROM wanted WHERE key IN (SELECT key FROM doubts)"):
            places.setdefault(key, {})[account] = None
        for key, account, received in self._rows("SELECT key, account, received FROM junked WHERE key IN (SELECT key FROM doubts) ORDER BY account, key, received"):
            places.setdefault(key, {})[account] = received
        for key, account, received, *log in self._rows(
                "SELECT key, account, received, id, sender, subject, ts FROM verdicts WHERE key IN (SELECT key FROM doubts) ORDER BY id DESC"):
            places.setdefault(key, {})[account] = received
            logs.setdefault(key, log)
        return [dict(zip(("id", "sender", "subject", "ts"), logs.get(key, (None, "", "", None))), key=key, label=label, layer=layer, doubt=doubt,
                     places=places.get(key, {}), **({"tokens": _unpack(blob)} if tokens else {})) for key, label, layer, doubt, blob in found]

    def learned_tokens(self, key):
        rows = self._rows("SELECT tokens FROM learned WHERE key=?", (key,))
        return _unpack(rows[0][0]) if rows else []

    def vocabulary(self, most, hidden=(), only=""):
        """Merkmale der neuesten gelernten Mails, höchstens most je Sorte: [(ist es Spam?, merkmale)], eine nach der anderen.
        hidden: Postfächer, aus denen nichts dabei sein darf. Dann fehlt auch, was zu ihnen gehören könnte. only: allein aus diesem"""
        places, chosen = {}, []
        if hidden or only:
            for key, account in self._rows("SELECT key, account FROM wanted UNION SELECT key, account FROM junked UNION SELECT key, account FROM verdicts"):
                places.setdefault(key, set()).add(account)
        for label in ("spam", "ham"):
            left = most
            for key, layer in self._rows("SELECT key, layer FROM learned WHERE label=? ORDER BY rowid DESC", (label,)):
                found = places.get(key, set())
                if found == {only} if only else not found & set(hidden) and (found or layer == CORPUS or not hidden):
                    chosen.append(key)
                    left -= 1
                    if not left:
                        break
        for i in range(0, len(chosen), _CHUNK):
            part = chosen[i:i + _CHUNK]
            for label, blob in self._rows("SELECT label, tokens FROM learned WHERE key IN (%s)" % ",".join("?" * len(part)), part):
                yield label == "spam", _unpack(blob)

    def settle_doubt(self, key, label):
        """Ein Mensch hat entschieden. Danach fragt der Filter bei dieser Mail nie wieder."""
        found = self.learned_as(key)
        if found and found[0] != label:
            self.learn(key, self.learned_tokens(key), label, found[1])
        with self.transaction() as db:
            db.execute("INSERT OR REPLACE INTO settled VALUES(?,?)", (key, label))
        if not self.doubts():   # alle beantwortet, also beim nächsten Rechnen gleich noch einmal nachsehen
            self.set("doubts", "0 0")

    def model_time(self):
        """Seit wann das jetzige Modell gilt"""
        rows = self._rows("SELECT ts + seconds FROM model_head")
        return rows[0][0] if rows else 0

    def model(self, tokens):
        """-> Model mit den Zeilen dieser Merkmale, oder None, solange es keines gibt"""
        rows, tokens = {}, list(tokens)
        with self.lock:
            self.db.execute("BEGIN")   # Kopf und Zeilen aus demselben Modell, auch wenn ein anderer Prozess gerade eines schreibt
            try:
                stamp = self.db.execute("SELECT ts, changes FROM model_head").fetchone()
                if not stamp:
                    return None
                if not self.head or self.head[0] != stamp:
                    spam, norms = self.db.execute("SELECT spam, norms FROM model_head").fetchone()
                    self.head = stamp, spam, array("f", norms)
                for i in range(0, len(tokens), _CHUNK):
                    part = tokens[i:i + _CHUNK]
                    for token, weight, mails in self.db.execute(_MODEL, part + [None] * (_CHUNK - len(part))):
                        rows[token] = weight, array("I", mails)
            finally:
                self.db.execute("COMMIT")
            return model.Model(self.head[1], self.head[2], rows)

    def add_senders(self, addresses):
        """Absender, von denen schon Erwünschtes kam, ohne die Mails dazu. Liegen in der Importschicht;
        was über einen Absender bereits gelernt ist, hat Vorrang. Sie zählen wie zwei Mails, weil eine einzige
        für bayes.familiar nicht immer genügt. -> Anzahl neuer"""
        with self.transaction() as db:
            before = db.total_changes
            db.executemany("INSERT OR IGNORE INTO tokens VALUES(?,?,0,2)",
                           [("from:" + a, CORPUS) for a in addresses if len(a) <= 115])
            return db.total_changes - before

    def add_wanted(self, account, keys):
        """Merken, aus welchem Postfach Erwünschtes kam. Jede Mail zählt je Postfach einmal, wo sie auch liegt."""
        with self.transaction() as db:
            db.executemany("INSERT OR IGNORE INTO wanted VALUES(?,?)", [(account, k) for k in keys])

    def wanted(self, account):
        return self._rows("SELECT count(*) FROM wanted WHERE account=?", (account,))[0][0]

    def learned_as(self, key):
        """(label, layer) oder None"""
        rows = self._rows("SELECT label, layer FROM learned WHERE key=?", (key,))
        return rows[0] if rows else None

    def adopt(self):
        """Nur für Befehle, die auch lernen: Sonst stünde nach einem bloßen "status" der neuen Version ihr Name
        an den Merkmalen, die ein noch laufender alter Prozess weiter einträgt."""
        if self.outdated:
            self.retire()
            self.set("signature", self.signature)
            self.outdated = False

    def retire(self):
        """Neue Merkmale: die Ordner noch einmal lernen, aber behalten, was dort nicht mehr liegt. Was wieder
        auftaucht, wechselt dabei aus FORMER zurück nach LIVE."""
        with self.transaction() as db:
            for table, key in (("tokens", "token, layer"), ("totals", "layer")):
                db.execute("INSERT INTO %s SELECT %s, spam, ham FROM %s WHERE layer=? ON CONFLICT(%s) DO UPDATE SET "
                           "spam=spam+excluded.spam, ham=ham+excluded.ham"
                           % (table, key.replace("layer", str(FORMER)), table, key), (LIVE,))
                db.execute("DELETE FROM %s WHERE layer=?" % table, (LIVE,))
            db.execute("UPDATE learned SET layer=? WHERE layer=?", (FORMER, LIVE))
            db.execute("DELETE FROM rumours")
            db.execute("DELETE FROM handled WHERE purpose='learn'")
            db.execute("DELETE FROM meta WHERE key LIKE 'boot:%'")

    def reset(self, layer):
        with self.transaction() as db:
            self._changed(db)
            for table in ("tokens", "totals", "learned"):
                db.execute("DELETE FROM %s WHERE layer=?" % table, (layer,))
            if layer == LIVE:
                db.execute("DELETE FROM partly")
                db.execute("DELETE FROM rumours")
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

    def rested(self, account, validity, before):
        """UIDs, die schon vor diesem Zeitpunkt im Spamordner lagen"""
        return {uid for uid, in self._rows("SELECT uid FROM junked WHERE account=? AND validity=? AND uid>0 AND ts<=?", (account, validity, before))}

    def just_moved(self, account, validity, since):
        """UIDs im Spamordner, die dieser Filter nach dem Zeitpunkt since selbst dorthin verschoben hat"""
        return {uid for uid, in self._rows(
            "SELECT uid FROM junked WHERE account=? AND validity=? AND moved=1 AND ts>?", (account, validity, since))}

    def half_learned(self, account, validity):
        """{uid im Spamordner: hat ein Mensch hier gesagt, dass es Spam ist?} für eigene Funde, die nur zum Teil gelernt sind"""
        return dict(self._rows("SELECT j.uid, EXISTS(SELECT 1 FROM settled s WHERE s.key=j.key AND s.label='spam') "
                               "OR EXISTS(SELECT 1 FROM verdicts v WHERE v.key=j.key AND v.fixed='spam') "
                               "FROM partly p JOIN junked j ON j.key=p.key WHERE j.account=? AND j.validity=? AND j.uid>0", (account, validity)))

    def junked(self, account, key, received):
        """{(uidvalidity, uid) im Spamordner: (vom Filter verschoben, Zeitpunkt)} für diese Zustellung"""
        return {(validity, uid): (moved, ts) for validity, uid, moved, ts in self._rows(
            "SELECT validity, uid, moved, ts FROM junked WHERE account=? AND key=? AND received=?",
            (account, key, received))}

    # --- Kontakte und Protokoll ---

    def add_contacts(self, addresses):
        with self.transaction() as db:
            db.executemany("INSERT OR IGNORE INTO contacts VALUES(?)", [(a,) for a in addresses])

    def learn_habits(self, account, addresses, news):
        """Wohin der Nutzer Mails dieser Absender gezogen hat: news = in den Ordner für Newsletter oder von dort zurück"""
        with self.transaction() as db:
            db.executemany("INSERT OR REPLACE INTO habits VALUES(?,?,?)", [(account, a, int(news)) for a in sorted(addresses) if a])

    def habit(self, account, address):
        """-> True: in den Ordner für Newsletter, False: in den Posteingang, None: Dazu hat er sich nie geäußert"""
        found = self._rows("SELECT news FROM habits WHERE account=? AND address=?", (account, address))
        return bool(found[0][0]) if found else None

    def is_contact(self, address):
        return bool(self._rows("SELECT 1 FROM contacts WHERE address=? UNION ALL "
                               "SELECT 1 FROM book_contacts WHERE address=? LIMIT 1", (address, address)))

    def familiar_domains(self):
        """Domains, von denen schon mehrfach Erwünschtes kam oder an die schon geschrieben wurde. Gilt zehn Minuten."""
        if not self.friends or time.monotonic() - self.friends[0] > 600:
            found = {tokenizer.base_domain(tokenizer.domain_of(a)) for a, in self._rows("SELECT address FROM contacts UNION SELECT address FROM book_contacts")}
            found.update(token[6:] for token, in self._rows("SELECT token FROM tokens WHERE token > 'from:@' AND token < 'from:A' GROUP BY token "
                                                            "HAVING sum(ham) > 1 AND sum(ham) > sum(spam)"))
            self.friends = time.monotonic(), found - {""}
        return self.friends[1]

    def contact_count(self):
        """Aus Gesendetem und Adressbüchern, jeder zählt einmal"""
        return self._rows("SELECT count(*) FROM (SELECT address FROM contacts UNION SELECT address FROM book_contacts)")[0][0]

    def books(self):
        """{name: Stand des Abos}"""
        rows = self._rows("SELECT name, source, tried, ok, problem FROM books")
        return {row[0]: dict(zip(("source", "tried", "ok", "problem"), row[1:])) for row in rows}

    def book_count(self, name):
        return self._rows("SELECT count(*) FROM book_contacts WHERE book=?", (name,))[0][0]

    def set_book(self, name, source, addresses, problem):
        """addresses: alle, die jetzt darin stehen, oder None, wenn die bisherigen weiter gelten"""
        now = time.time()
        with self.transaction() as db:
            before = db.execute("SELECT source, ok FROM books WHERE name=?", (name,)).fetchone()
            if addresses is not None or (before and before[0] != source):   # ein anderes Adressbuch unter altem Namen
                db.execute("DELETE FROM book_contacts WHERE book=?", (name,))
                db.executemany("INSERT INTO book_contacts VALUES(?,?)", [(a, name) for a in sorted(addresses or ())])
            db.execute("INSERT OR REPLACE INTO books VALUES(?,?,?,?,?)",
                       (name, source, now, now if addresses is not None else before[1] if before and before[0] == source else None, problem))

    def drop_book(self, name):
        with self.transaction() as db:
            db.execute("DELETE FROM book_contacts WHERE book=?", (name,))
            db.execute("DELETE FROM books WHERE name=?", (name,))

    def add_verdicts(self, account, mails, action, hush=()):
        """mails: [engine.Judged]. hush: bei diesen Urteilen Absender, Betreff und Gründe nicht aufschreiben"""
        with self.transaction() as db:
            # Aus dem Probelauf noch einmal an der Reihe: Dasselbe Urteil stünde sonst zweimal da
            db.executemany("DELETE FROM verdicts WHERE account=? AND key=? AND received=? AND action='Probelauf'",
                           [(account, m.key, m.received) for m in mails])
            db.executemany("INSERT INTO verdicts(ts,account,sender,subject,label,score,reason,action,clues,key,received) "
                           "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                           [(time.time(), account) + (("", "") if m.verdict.label in hush else (m.address, m.title[:300]))
                            + (m.verdict.label, m.verdict.score, m.verdict.reason, action,
                               json.dumps([] if m.verdict.label in hush else m.verdict.clues[:25], ensure_ascii=False),
                               m.key, m.received) for m in mails])
            if action != "Probelauf":
                found = self._deeds((m.verdict.label, action, time.time()) for m in mails)
                found["fakes"] = sum(m.verdict.label != "ham" and (m.verdict.reason == "Doppelgänger" or any(
                    token in FORGED and p > 0.5 for token, p in m.verdict.clues)) for m in mails)
                self._count_up(db, account, found)
        self.expire()

    # --- Mitzählen ---
    #
    # Das Protokoll wird nach 90 Tagen gelöscht, für die Medaillen aus mascot.py zählt aber, was der Filter je getan hat:
    # nur Zahlen, je Postfach und unter "" für alle zusammen.

    @staticmethod
    def _deeds(verdicts):
        """[(label, action, ts)] -> {"eaten": Spam weggeräumt, "night": davon nachts, "today": davon heute, "kept": Erwünschtes durchgelassen}"""
        found, today = collections.Counter(), time.localtime(time.time())[:3]
        for label, action, ts in verdicts:
            if label == "ham":
                found["kept"] += action != "Probelauf"
            elif label == "spam" and action in DONE:
                then = time.localtime(ts)
                found.update({"eaten": 1, "night": then.tm_hour < 5, "today": then[:3] == today})
        return found

    def _count_up(self, db, account, found, by=1):
        """days: an wie vielen Tagen er gearbeitet hat, feast: das meiste an einem Tag"""
        day = int(time.strftime("%Y%m%d", time.localtime(time.time())))
        for who in (account, ""):
            have, year = collections.Counter(self.tally(who)), collections.Counter(self.years(who).get(day // 10000))
            if by > 0 and have["day"] != day and (found["kept"] or found["eaten"]):
                have.update({"days": 1, "day": day - have["day"], "today": -have["today"]})
                year["days"] += 1
            for what, n in found.items():
                have[what] = max(0, have[what] + by * n)
                if what != "today":
                    year[what] = max(0, year[what] + by * n)
            have["feast"] = max(have["feast"], have["today"])
            if have["day"] == day and have["today"] > year["feast"]:
                year.update({"feast": have["today"] - year["feast"], "feastday": day - year["feastday"]})
            have.update({"%d:%s" % (day // 10000, what): n for what, n in year.items()})
            db.executemany("INSERT OR REPLACE INTO tally VALUES(?,?,?)", [(who, what, n) for what, n in have.items()])

    def tally(self, account):
        """{was: Anzahl}"""
        return dict(self._rows("SELECT what, CAST(n AS INT) FROM tally WHERE account=? AND what NOT GLOB '[0-9]*'", (account,)))

    def years(self, account):
        """Dasselbe je Jahr, für den Rückblick {2026: {was: Anzahl}}. feastday: der Tag, an dem es am meisten war"""
        found = {}
        for what, n in self._rows("SELECT what, CAST(n AS INT) FROM tally WHERE account=? AND what GLOB '[0-9]*:*'", (account,)):
            year, _, what = what.partition(":")
            found.setdefault(int(year), {})[what] = n
        return found

    def note_tally(self, account, whats, n):
        with self.transaction() as db:
            db.executemany("INSERT OR IGNORE INTO tally VALUES(?,?,?)", [(account, what, n) for what in whats])

    def expire(self):
        """Das Protokoll wird nicht länger aufbewahrt als versprochen"""
        with self.transaction() as db:
            db.execute("DELETE FROM verdicts WHERE ts<?", (time.time() - JOURNAL_SECONDS,))

    def hush(self, account, labels):
        """Vergisst Absender, Betreff und Gründe früherer Urteile"""
        with self.transaction() as db:
            changed = db.executemany("UPDATE verdicts SET sender='', subject='', clues='[]' WHERE account=? AND label=? "
                                     "AND (sender<>'' OR subject<>'')", [(account, label) for label in labels]).rowcount
        if changed > 0:
            self.wipe()

    def verdict_label(self, account, key, received):
        """Das letzte Urteil über diese Zustellung, oder None"""
        rows = self._rows("SELECT label FROM verdicts WHERE account=? AND key=? AND received=? ORDER BY id DESC LIMIT 1", (account, key, received))
        return rows[0][0] if rows else None

    def forget_verdicts(self, account, mails):
        """Über diese Zustellungen [(key, received)] gibt es gleich ein neues Urteil"""
        with self.transaction() as db:
            before = [row for mail in mails for row in db.execute("SELECT label, action, ts FROM verdicts WHERE account=? AND key=? AND received=?", (account, *mail))]
            self._count_up(db, account, self._deeds(before), -1)
            db.executemany("DELETE FROM verdicts WHERE account=? AND key=? AND received=?", [(account, *mail) for mail in mails])

    def verdicts(self, limit=20, only=None):
        where, args = ("WHERE id=?", (only,)) if only is not None else ("", ())
        return self._rows("SELECT id,ts,account,sender,subject,label,score,reason,action,clues FROM verdicts "
                          + where + " ORDER BY id DESC LIMIT ?", args + (limit,))

    # Für die Weboberfläche. truth: was die Mail wirklich war, soweit bekannt: dort entschieden oder seither gelernt.

    _MAILS = (" FROM (SELECT v.*, coalesce(v.fixed, l.label) AS truth FROM verdicts v "
              "LEFT JOIN learned l ON l.key=v.key) ")
    KINDS = {"all": "1", "spam": "label='spam'", "ham": "label='ham'", "open": "label='unsure' AND truth IS NULL",
              "wrong": "label IN ('spam', 'ham') AND truth <> label"}

    def mails(self, kind="all", text="", before=None, limit=50, account="", without=()):
        """Entscheidungen, neueste zuerst, als Wörterbücher. without: Postfächer, die nicht dazugehören"""
        # Jedes Wort muss irgendwo stehen, egal in welcher Reihenfolge. SQLite sieht nur bei a bis z über die Schreibweise hinweg.
        found, words = "", []
        for word in text.split()[:8]:
            likes = ["%" + re.sub(r"([\\%_])", r"\\\1", one) + "%" for one in dict.fromkeys((word, word.lower(), word.upper(), word.capitalize()))]
            found += " AND (" + " OR ".join(["sender LIKE ? ESCAPE '\\' OR subject LIKE ? ESCAPE '\\'"] * len(likes)) + ")"
            words += [one for one in likes for _ in "ab"]
        rows = self._rows("SELECT id, ts, account, sender, subject, label, score, reason, action, truth, fixed"
                          + self._MAILS + "WHERE " + self.KINDS[kind] + " AND id<?" + found + " AND ? IN ('', account) AND account NOT IN (%s) ORDER BY id DESC LIMIT ?"
                          % ",".join("?" * len(without)),
                          (2**62 if before is None else before, *words, account, *without, limit))
        names = "id ts account sender subject label score reason action truth fixed".split()
        return [dict(zip(names, row)) for row in rows]

    def mail(self, id_):
        """Eine Entscheidung mit allem, was zum Begründen und Wiederfinden nötig ist, oder None"""
        rows = self._rows("SELECT id, ts, account, sender, subject, label, score, reason, action, truth, fixed, clues, "
                          "key, received" + self._MAILS + "WHERE id=?", (id_,))
        names = "id ts account sender subject label score reason action truth fixed clues key received".split()
        return dict(zip(names, rows[0]), clues=json.loads(rows[0][11])) if rows else None

    def outcomes(self, days=30):
        """[(id, score, label, truth, action, ts, account, sender, reason)] der letzten Tage, älteste zuerst"""
        return self._rows("SELECT id, score, label, truth, action, ts, account, sender, reason"
                          + self._MAILS + "WHERE ts>? ORDER BY id",
                          (time.time() - days * 86400,))

    def newest(self, days=30, account=""):
        """(id der jüngsten Entscheidung, Anzahl, wie viele davon jemand selbst entschieden hat) der letzten Tage"""
        return self._rows("SELECT coalesce(max(id), 0), count(*), count(fixed) FROM verdicts WHERE ts>? AND ? IN ('', account)",
                          (time.time() - days * 86400, account))[0]

    def helped(self, account, since):
        """Hat seither auch eine andere Maschine Mails dieses Postfachs beurteilt?"""
        return bool(self._rows("SELECT 1 FROM verdicts WHERE account=? AND ts>=? AND action='andere Maschine' LIMIT 1", (account, since)))

    def period(self, account, start, end):
        """[(label, action, truth, score, sender, subject)] eines Postfachs in dieser Zeit"""
        return self._rows("SELECT label, action, truth, score, sender, subject" + self._MAILS + "WHERE account=? AND ts>=? AND ts<? ORDER BY id",
                          (account, start, end))

    def fix(self, id_, label):
        with self.transaction() as db:
            db.execute("UPDATE verdicts SET fixed=? WHERE id=?", (label, id_))

    def verdict_summary(self, days=30):
        return self._rows("SELECT label, action, count(*) FROM verdicts WHERE ts>? GROUP BY label, action ORDER BY 3 DESC",
                          (time.time() - days * 86400,))
