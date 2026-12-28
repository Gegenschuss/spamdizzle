"""Der Dauerbetrieb: ein Prozess je Maschine, darin ein Worker je Postfach und die Weboberfläche.

Alle Postfächer lernen in denselben Bestand, denn Spam sieht überall ähnlich aus. Eine geänderte Konfiguration
gilt nach wenigen Sekunden, ohne dass der Prozess endet: Betroffene Worker hören auf, neue fangen an.
"""

import dataclasses
import errno
import logging
import re
import signal
import socket
import sqlite3
import threading
import time

from . import addressbook, alarm, config, engine, web
from .store import damaged

LOG = logging.getLogger("spamdizzle")
WATCH_SECONDS = 5     # so oft nachsehen, ob die Konfiguration geändert wurde
STOP_SECONDS = 20     # so lange warten alle Postfächer zusammen auf hängende Verbindungen
SLEPT_SECONDS = 60    # stand das Programm länger still, hat der Rechner geschlafen
SETTLE_SECONDS = 60   # so lange nach einer Änderung gilt ein noch nicht verbundenes Postfach nicht als gestört


def scold(store):
    """Darf ein Lauf mit Fehlercode enden? Nur einmal am Tag, denn der Aufgabenplaner schickt dann jedes Mal eine E-Mail"""
    if abs(time.time() - float(store.get("scolded") or 0)) < 86400:
        return False
    store.set("scolded", time.time())
    return True


class Service:
    def __init__(self, path, store):
        self.path, self.store = path, store
        self.watch = config.Watch(path)
        self.signal = engine.Stop()
        self.workers = []
        self.server = self.bound = None
        self.trouble = ""       # warum die Weboberfläche nicht startet
        self.syncing = None     # gleicht gerade Adressbücher ab
        self.keeping = None     # legt gerade die Sicherung an
        self.alarm = alarm.Watch(store)
        self.telling = None     # verschickt gerade eine Nachricht über eine Störung
        self.saved = False      # die Weboberfläche hat gerade gespeichert
        self.clock = time.time() - time.monotonic()   # im Ruhezustand läuft nur die Uhrzeit weiter
        self.again = False      # alle Postfächer neu verbinden, weil sich die Lerndaten geändert haben

    @property
    def cfg(self):
        return self.watch.cfg

    def edit(self, changes):
        """Konfiguration ändern und gleich übernehmen"""
        self.watch.edit(changes)
        self.saved = True
        self.signal.wake()

    def renew(self):
        self.again = self.saved = True
        self.signal.wake()

    def worker(self, name):
        return next((w for w in self.workers if w.account.name == name), None)

    def run(self, seconds=None):
        """Läuft bis SIGTERM/SIGINT oder seconds. -> 1, wenn am Ende ein Postfach gestört war. Mit seconds nur
        einmal am Tag, denn der Aufgabenplaner schickt dann jedes Mal eine E-Mail"""
        for number in (signal.SIGTERM, signal.SIGINT):
            signal.signal(number, self.signal)
        end = float("inf") if seconds is None else time.monotonic() + seconds
        if not self.cfg.accounts and not self.cfg.web.password:
            raise config.ConfigError("Weder ein Postfach noch ein Passwort für die Weboberfläche in %s; \"spamdizzle password\" "
                                     "setzt eines" % self.path)
        self.adapt(patience=0)
        while self.wait(end):
            LOG.info("Konfiguration geändert, sie gilt ab jetzt")
            if not self.adapt(SETTLE_SECONDS):   # neben einem hängenden Worker darf kein zweiter fürs selbe Postfach laufen
                LOG.warning("eine Verbindung hängt, beende mich für einen Neustart")
                break
        healthy = all(w.healthy or (w.patience > time.monotonic() and not w.problem) for w in self.workers)
        self.finish(self.workers)
        self.close_web()
        for thread in (self.syncing, self.keeping, self.telling):
            if thread:
                thread.join(STOP_SECONDS)
        LOG.info("beendet")
        if healthy:
            if float(self.store.get("scolded") or 0):
                self.store.set("scolded", "0")
            return 0
        return 1 if seconds is None or scold(self.store) else 0

    def adapt(self, patience):
        """Gleicht die Worker an die Konfiguration an. Was sich nicht geändert hat, bleibt verbunden.
        -> False, wenn ein alter Worker hängt"""
        cfg = self.cfg

        def shared(c):   # die eigenen Adressen aller Postfächer kennt jeder Worker
            return dataclasses.replace(c, web=None, accounts=[], books=[], alert=""), {a for one in c.accounts for a in one.own_addresses()}
        keep = [w for w in self.workers if w.account in cfg.accounts and shared(w.basis) == shared(cfg) and not self.again]
        self.again = False
        while not self.finish([w for w in self.workers if w not in keep]):
            if not self.store.training.locked() or self.signal.is_set():   # sonst rechnet er nur noch zu Ende
                return False
        self.workers = keep
        for worker in keep:   # der Wochenbericht richtet sich nach dem Aussehen der Oberfläche
            worker.filter.cfg = dataclasses.replace(worker.filter.cfg, web=cfg.web)
        self.store.follow(cfg.accounts)
        for name in self.store.private() - {a.name for a in cfg.accounts} - {""}:
            self.store.hush(name, ("ham", "unsure", "spam"))   # ausgezogen: Den Betreiber gingen die Mails nie etwas an
        for account in cfg.accounts:
            if not self.worker(account.name):
                self.store.admit(account)
                worker = engine.Worker(cfg, account, self.store)
                worker.patience = time.monotonic() + patience
                self.workers.append(worker)
                worker.start()
        LOG.info("läuft: %d Konto/Konten, %s", len(self.workers), "aktiv" if cfg.active else "Probelauf (ändert nichts)")
        return True

    def wait(self, end):
        """-> True, sobald eine neue Konfiguration gilt, False am Ende"""
        while not self.signal.is_set() and time.monotonic() < end:
            self.open_web()
            self.sync_books()
            self.back_up()
            self.sound()
            engine.pause(max(0.0, min(WATCH_SECONDS, end - time.monotonic())), self.signal.fd)
            self.signal.drain()
            if self.signal.is_set():
                break
            self.wake_up()
            if self.saved or self.watch.changed():
                self.saved = False
                return True
            if self.store.broken:
                LOG.error("die Lerndaten sind beschädigt, beende mich für einen Neustart")
                break
            if self.store.get("signature") != self.store.signature:
                LOG.warning("das Programm wurde aktualisiert, dieser ältere Prozess beendet sich")
                break
        return False

    def wake_up(self):
        """War der Rechner im Ruhezustand, sind alle Verbindungen tot. Ohne das fiele es erst nach Minuten auf."""
        clock = time.time() - time.monotonic()
        slept, self.clock = clock - self.clock, clock
        if slept > SLEPT_SECONDS:
            LOG.info("der Rechner war vermutlich im Ruhezustand (%d min), verbinde neu", round(slept / 60))
            for worker in self.workers:
                worker.awake()

    @staticmethod
    def finish(workers):
        """Beendet diese Worker. -> False, wenn einer hängt"""
        for worker in workers:
            worker.stop()
        end = time.monotonic() + STOP_SECONDS
        return all([worker.finish(max(0.5, end - time.monotonic())) for worker in workers])

    def sync_books(self):
        """Startet den Abgleich, wenn einer fällig ist. Er läuft nebenher, ein lahmer Server hält nichts auf."""
        if self.syncing and self.syncing.is_alive():
            return
        books = addressbook.due(self.cfg, self.store)
        if books:
            self.syncing = threading.Thread(target=self._sync, args=(books,), daemon=True)
            self.syncing.start()

    def _sync(self, books):
        for book in books:
            if self.signal.is_set():
                return
            try:
                addressbook.sync(self.store, book, engine.trouble)
            except Exception:
                LOG.exception("Adressbuch %s: unerwarteter Fehler", book.name)

    def sound(self):
        """Ein Postfach geht seit Stunden nicht mehr oder jetzt wieder, oder es wird geflutet: Bescheid sagen, wenn das gewünscht ist"""
        if not self.cfg.alert:
            self.alarm.since.clear()   # wird es wieder eingeschaltet, zählt die Zeit von da an
        if not self.cfg.alert or self.telling and self.telling.is_alive():
            return
        news = self.alarm.look(self.workers)
        if any(news.values()):
            self.telling = threading.Thread(target=self.alarm.tell, args=(self.cfg, list(self.workers), news), name="Nachricht", daemon=True)
            self.telling.start()

    def back_up(self):
        """Einmal am Tag, nebenher"""
        if not (self.keeping and self.keeping.is_alive()) and self.store.due():
            self.keeping = threading.Thread(target=keep, args=(self.store,), daemon=True)
            self.keeping.start()

    # --- Weboberfläche ---

    def open_web(self):
        """Startet sie, sobald ein Passwort gesetzt ist. Geht das nicht, filtert der Filter trotzdem weiter."""
        settings = self.cfg.web
        wanted = (settings.listen, settings.port) if settings.password else None
        if wanted == self.bound:
            return
        self.close_web()
        if not wanted:
            return
        try:
            self.server = web.Server(web.Site(self), *wanted)
        except Exception as e:   # was auch immer in listen steht: gefiltert wird trotzdem
            trouble, port = "%s %s" % (wanted, e), re.fullmatch(r"(?:[^:]*|\[.*\]):([0-9]+)", settings.listen)
            if trouble == self.trouble:
                return
            self.trouble = trouble
            if getattr(e, "errno", None) == errno.EADDRINUSE:
                LOG.error("Weboberfläche startet nicht: Port %d ist schon belegt", settings.port)
            elif port:
                LOG.error("Weboberfläche startet nicht: Unter listen steht nur die Adresse, die %s gehört in die Zeile port", port.group(1))
            else:
                LOG.error("Weboberfläche startet nicht: listen = %s: %s", settings.listen, e)
            return
        self.bound, self.trouble = wanted, ""
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        LOG.info("Weboberfläche: %s", address(settings))

    def close_web(self):
        if self.server:
            self.server.shutdown()
            self.server.server_close()
        self.server = self.bound = None


def keep(store):
    try:
        store.keep()
        LOG.info("Sicherung der Lerndaten angelegt")
    except (OSError, sqlite3.Error) as e:
        store.broken = store.broken or damaged(e)
        LOG.warning("Sicherung misslungen: %s", engine.trouble(e))


def address(settings):
    """Die Adresse für den Browser"""
    host = socket.gethostname() if settings.listen in ("0.0.0.0", "::", "") else settings.listen
    return "http://%s:%d/" % ("[%s]" % host if ":" in host else host, settings.port)
