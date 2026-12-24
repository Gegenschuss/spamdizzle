"""Kommandozeile."""

import argparse
import collections
import dataclasses
import json
import logging
import logging.handlers
import os
import re
import sys
import time

from . import __version__, config, corpus, engine, evaluate, tokenizer, web
from .imapbox import Mailbox
from .store import CORPUS, FORMER, LIVE, Store

LOG = logging.getLogger("spamfilter")
SAMPLE = 20   # so viele der neuesten Mails sieht sich check an


def _accounts(cfg, name):
    chosen = [a for a in cfg.accounts if name in (None, a.name)]
    if not chosen:
        raise config.ConfigError("Kein Konto %r. Vorhanden: %s" % (name, ", ".join(a.name for a in cfg.accounts)))
    return chosen


def _open(cfg, account, store):
    box = Mailbox(account)
    try:
        return box, engine.Filter(cfg, account, store).prepare(box)
    except BaseException:
        box.close()
        raise


def _each(cfg, args, store, work):
    """work(worker, box) für jedes Konto. Ein gestörtes hält die anderen nicht auf. -> Anzahl gestörter"""
    failed = 0
    for account in _accounts(cfg, args.account):
        try:
            box, worker = _open(cfg, account, store)
            try:
                work(worker, box)
            finally:
                box.close()
        except engine.ERRORS as e:
            print("FEHLER bei %s: %s" % (account.name, e))
            failed += 1
    return failed


def _auth_advice(names, configured):
    """names: von wem je Mail die oberste Prüfung stammt. Steht nicht über jeder Mail derselbe Server, kann der
    Name auch von einem Verteiler oder vom Absender kommen: dann nicht zum Eintragen empfehlen."""
    if configured:
        hits = sum(tokenizer.same_server(n, configured.lower()) for n in names)
        return "auth_server steht über %d der letzten %d Mails" % (hits, len(names))
    if not any(names):
        return "Server liefert keine Authentication-Results"
    name, count = collections.Counter(names).most_common(1)[0]
    if name and len(names) >= 5 and all(tokenizer.same_server(n, name) for n in names):
        return "%s  (als auth_server eintragbar)" % engine.clean(name)
    return "nicht eindeutig (%s über %d von %d Mails), auth_server besser leer lassen" % (
        engine.clean(name) or "keine", count, len(names))


def cmd_check(args, cfg, store):
    failed = 0
    for account in _accounts(cfg, args.account):
        print("== %s (%s @ %s)" % (account.name, account.user, account.host))
        try:
            box, worker = _open(cfg, account, store)
        except engine.ERRORS as e:
            print("   FEHLER: %s" % e)
            failed += 1
            continue
        try:
            print("   Spamordner:      %s" % worker.spam_folder)
            print("   Gesendet:        %s" % (worker.sent_folder or "nicht gefunden (Kontakte werden nicht erkannt)"))
            print("   Erwünscht aus:   %s" % ", ".join([account.inbox + " (gelesen)"] + worker.ham_folders))
            if worker.unused_folders:
                print("   Nicht genutzt:   %s  (liegt dort nur Erwünschtes: als ham_folders eintragen)"
                      % engine.clean(", ".join(worker.unused_folders), 2000))
            print("   Markierungen:    %s" % ("ja" if worker.marks else "nein (jede Maschine merkt sich selbst, was erledigt ist)"))
            print("   Eigene Adressen: %s" % (", ".join(sorted(account.own_addresses())) or
                                              "keine bekannt, bitte addresses setzen (Schutz vor Fälschungen)"))
            print("   MOVE / IDLE:     %s / %s" % tuple("ja" if c in box.caps else "nein" for c in ("MOVE", "IDLE")))
            for folder, label, criteria in worker.training_sets(box):
                box.select(folder)
                print("   Lernmaterial:    %5d %s in %s" % (len(box.search(*criteria)),
                                                           "Spam" if label == "spam" else "erwünscht", folder))
            box.select(account.inbox)
            names = [tokenizer.auth_server_of(tokenizer.parse(message.raw))
                     for message in box.fetch(box.search("ALL")[-SAMPLE:], "BODY.PEEK[HEADER]", 50_000)]
            print("   Echtheitsprüfung: %s" % _auth_advice(names, account.auth_server))
        except engine.ERRORS as e:
            print("   FEHLER: %s" % e)
            failed += 1
        finally:
            box.close()
    return 1 if failed else 0


def cmd_learn(args, cfg, store):
    cfg = dataclasses.replace(cfg, active=False)   # nur lesen, auch wenn der Filter schon aktiv ist
    short = []
    store.adopt()

    def work(worker, box):
        worker.learn(box)
        wanted = store.wanted(worker.account.name)
        if wanted < cfg.min_trained // 2:
            short.append("%s (%d)" % (worker.account.name, wanted))
    failed = _each(cfg, args, store, work)
    print("Gelernt: %d Spam, %d erwünscht, %d Kontakte" % (store.totals() + (store.contact_count(),)))
    if min(store.totals()) < cfg.min_trained:
        print("Der Filter greift erst ab je %d Mails (min_trained)." % cfg.min_trained)
    if short:
        print("Er wartet außerdem je Postfach auf %d erwünschte Mails von dort, noch zu wenige: %s"
              % (cfg.min_trained // 2, ", ".join(short)))
    return 1 if failed else 0


def cmd_evaluate(args, cfg, store):
    samples = []
    failed = _each(cfg, args, store, lambda worker, box: samples.extend(evaluate.collect(box, worker, args.max)))
    if min(sum(s[0] == label for s in samples) for label in ("spam", "ham")) < 20:
        print("Zu wenig Material: je mindestens 20 Mails nötig.")
        return 1
    results = evaluate.cross_validate(samples)
    print("Jede Mail wurde bewertet, ohne dass der Filter sie kannte (%d-fache Kreuzvalidierung)." % evaluate.FOLDS)
    print("%-22s %-24s %s" % ("Schwelle", "Spam erkannt", "Erwünschtes verschoben"))
    for threshold in sorted({0.8, 0.9, 0.95, 0.99, cfg.spam_threshold}):
        hit, spam, wrong, ham = evaluate.rates(results, threshold)
        print("%-22s %5d von %5d (%5.1f%%)   %3d von %5d (%.2f%%)" % (
            "%.3f%s" % (threshold, " <- eingestellt" if threshold == cfg.spam_threshold else ""),
            hit, spam, 100 * hit / spam, wrong, ham, 100 * wrong / ham))
    wrong = sorted((r for r in results if r[1] == "ham" and r[0] >= cfg.spam_threshold), reverse=True)
    if wrong:
        print("\nWürden fälschlich verschoben (Kontakte und Freigabeliste sind hier nicht berücksichtigt):")
        for value, _, address, title in wrong[:25]:
            print("  %.3f  %s | %s" % (value, engine.clean(address, 40), engine.clean(title)))
    return 1 if failed else 0


def cmd_run(args, cfg, store):
    lock = engine.lock(args.state)
    if not lock:
        LOG.info("läuft auf dieser Maschine bereits")
        return 0
    if store.outdated:
        LOG.warning("Mails werden mit dieser Version anders ausgewertet: lerne aus den Ordnern neu. Einen Import bitte "
                    "mit --replace wiederholen")
        store.adopt()
    return engine.run_once(cfg, store) if args.once else engine.run_forever(
        cfg, store, args.seconds, args.watch.changed)


def cmd_status(args, cfg, store):
    lock = engine.lock(args.state)
    if lock:
        lock.close()   # nur nachgesehen: solange die Ausgabe in einem Pager steht, soll "run" starten können
    print("Zustand:   %s, %s" % ("steht" if lock else "läuft", "aktiv" if cfg.active else "Probelauf (ändert nichts)"))
    print("Gelernt:   %d Spam, %d erwünscht aus den Ordnern" % store.totals(LIVE))
    if any(store.totals(FORMER)):
        print("           %d Spam, %d erwünscht aus der Zeit vor der letzten Aktualisierung" % store.totals(FORMER))
    if any(store.totals(CORPUS)):
        print("           %d Spam, %d erwünscht aus dem Import" % store.totals(CORPUS))
    if min(store.totals()) < cfg.min_trained:
        print("           filtert noch nicht: nötig sind je %d (min_trained)" % cfg.min_trained)
    if store.outdated:
        print("           wird mit dieser Version beim nächsten Lauf neu gelernt")
    print("Kontakte:  %d" % store.contact_count())
    for account in cfg.accounts:
        last = store.get("ok:" + account.name)
        print("Konto:     %s, zuletzt in Ordnung: %s" % (
            account.name, time.strftime("%d.%m.%Y %H:%M", time.localtime(float(last))) if last else "noch nie"))
        if store.wanted(account.name) < cfg.min_trained // 2:
            print("           filtert noch nicht: erst %d von %d erwünschten Mails aus diesem Postfach gelernt"
                  % (store.wanted(account.name), cfg.min_trained // 2))
    for label, action, count in store.verdict_summary():
        print("30 Tage:   %5d x %s, %s" % (count, label, action))
    rows = store.verdicts(args.last)
    if rows:
        print("\n%6s  %-11s  %-6s %-5s  %s" % ("Nr.", "Zeit", "Urteil", "Wert", "Mail"))
    for id_, ts, _, address, title, label, value, reason, action, _ in rows:
        print("%6d  %s  %-6s %.3f  %s | %s [%s, %s]" % (
            id_, time.strftime("%d.%m. %H:%M", time.localtime(ts)), label, value, address, title, reason, action))
    return 0


def cmd_web(args, cfg, store):
    lock = engine.lock(args.state, "web.lock")
    if not lock:
        LOG.info("Weboberfläche läuft auf dieser Maschine bereits")
        return 0
    return web.serve(args.config, args.state, store, args.seconds)


def _print_clues(clues):
    for token, p in clues:
        print("  %5.1f%%  %s" % (100 * p, engine.clean(token)))


def cmd_explain(args, cfg, store):
    if re.fullmatch(r"[0-9]{1,15}", args.what) and not os.path.exists(args.what):
        rows = store.verdicts(1, int(args.what))
        if not rows:
            print("Keine Entscheidung Nr. %s (siehe status)" % args.what)
            return 1
        _, _, _, address, title, label, value, reason, action, clues = rows[0]
        print("%s | %s\n%s (%.3f), %s, %s" % (address, title, label, value, reason, action))
        _print_clues(json.loads(clues))
        return 0
    try:
        with (sys.stdin.buffer if args.what == "-" else open(args.what, "rb")) as f:
            msg = tokenizer.parse(f.read(tokenizer.MAX_BYTES))
    except OSError as e:
        print("Nicht lesbar: %s" % e)
        return 1
    for account in _accounts(cfg, args.account)[:1]:
        verdict = engine.Filter(cfg, account, store).classify(msg)
        print("%s (%.3f), %s, gerechnet für Konto %s" % (verdict.label, verdict.score, verdict.reason, account.name))
        _print_clues(verdict.clues[:25])
    return 0


def cmd_import(args, cfg, store):
    if not (args.spam or args.ham or args.senders or args.replace):
        print("Nichts zu tun: --spam, --ham oder --senders angeben")
        return 1
    report = corpus.import_corpus(store, args.spam, args.ham, args.replace, args.dry_run, args.senders)
    print("Probelauf, nichts gespeichert." if args.dry_run else "Importiert.")
    for key, count in report.items():
        print("  %6d %s" % (count, key))
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(prog="imap-spamfilter", description="Lernender Spamfilter für IMAP-Postfächer")
    parser.add_argument("--version", action="version", version=__version__)
    parser.add_argument("--config", default=config.default_config_path(), help="Konfigurationsdatei (%(default)s)")
    parser.add_argument("--state", default=config.default_state_dir(), help="Ordner für Lerndaten (%(default)s)")
    parser.add_argument("--log", help="zusätzlich in diese Datei protokollieren (rotiert bei 1 MB)")
    parser.add_argument("-v", "--verbose", action="store_true", help="auch erwünschte Mails protokollieren")
    sub = parser.add_subparsers(dest="command", metavar="BEFEHL")
    sub.required = True

    def command(name, func, text, account=True):
        p = sub.add_parser(name, help=text, description=text)
        p.set_defaults(func=func)
        if account:
            p.add_argument("--account", help="nur dieses Konto")
        return p

    command("check", cmd_check, "Verbindung, Ordner und Serverfähigkeiten prüfen (ändert nichts)")
    command("learn", cmd_learn, "aus den vorhandenen Ordnern lernen (ändert nichts am Postfach)")
    p = command("evaluate", cmd_evaluate, "Trefferquote an den eigenen Mails messen (ändert nichts)")
    p.add_argument("--max", type=int, default=1500, help="höchstens so viele Mails je Klasse und Konto (%(default)s)")
    p = command("run", cmd_run, "filtern und laufend dazulernen", account=False)
    group = p.add_mutually_exclusive_group()
    group.add_argument("--once", action="store_true", help="ein Durchgang, dann Ende")
    group.add_argument("--for", dest="seconds", type=float, metavar="SEKUNDEN", help="nach dieser Zeit sauber beenden")
    p = command("status", cmd_status, "Lernstand und letzte Entscheidungen", account=False)
    p.add_argument("--last", type=int, default=20, metavar="N", help="so viele Entscheidungen zeigen (%(default)s)")
    p = command("web", cmd_web, "Weboberfläche starten (Adresse und Passwort unter [web] in der Konfiguration)", account=False)
    p.add_argument("--for", dest="seconds", type=float, metavar="SEKUNDEN", help="nach dieser Zeit sauber beenden")
    p = command("explain", cmd_explain, "Entscheidung begründen: Nummer aus status, .eml-Datei oder - für stdin")
    p.add_argument("what", metavar="NR|DATEI")
    p = command("import", cmd_import, "Rohmails als Startbestand einlernen (.eml, .emlx, mbox, Maildir)", account=False)
    p.add_argument("--spam", action="append", default=[], metavar="PFAD")
    p.add_argument("--ham", action="append", default=[], metavar="PFAD")
    p.add_argument("--senders", action="append", default=[], metavar="DATEI",
                   help="Textdatei mit erwünschten Absendern, eine Adresse je Zeile")
    p.add_argument("--replace", action="store_true", help="früheren Import vorher entfernen")
    p.add_argument("--dry-run", action="store_true", help="nur zählen")
    args = parser.parse_args(argv)

    os.umask(0o077)   # Lerndaten und Protokoll enthalten Absender und Betreffzeilen
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")   # auf dem NAS ist die Locale oft C
    handlers = [logging.StreamHandler()]
    try:
        if args.log:
            handlers.append(logging.handlers.RotatingFileHandler(args.log, maxBytes=1_000_000, backupCount=3, encoding="utf-8"))
    except OSError as e:
        print("Fehler: Protokoll nicht schreibbar: %s" % e, file=sys.stderr)
        return 2
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO, handlers=handlers,
                        format="%(asctime)s %(levelname)s %(message)s")
    store = None
    try:
        args.watch = config.Watch(args.config)
        cfg = config.load(args.config)
        store = Store(os.path.join(args.state, "spamfilter.db"), engine.SIGNATURE)
        code = args.func(args, cfg, store)
        sys.stdout.flush()
        return code
    except BrokenPipeError:   # z. B. "status | head"
        os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())
        return 0
    except config.ConfigError as e:
        print("Fehler: %s" % e, file=sys.stderr)
        return 2   # hilft kein Neustart; der systemd-Dienst bleibt dann stehen
    except (corpus.CorpusError,) + engine.ERRORS as e:
        print("Fehler: %s" % e, file=sys.stderr)
        return 1
    finally:
        if store:
            store.close()
