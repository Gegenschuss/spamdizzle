"""Kommandozeile."""

import argparse
import contextlib
import dataclasses
import ipaddress
import json
import logging
import logging.handlers
import os
import re
import secrets
import socket
import sys
import time

from . import __version__, addressbook, config, corpus, engine, evaluate, language, service, tokenizer, transfer
from .imapbox import Mailbox
from .store import CORPUS, FORMER, LIVE, Store, repair

LOG = logging.getLogger("spamdizzle")
TAILNET = {4: ipaddress.ip_network("100.64.0.0/10"), 6: ipaddress.ip_network("fd7a:115c:a1e0::/48")}   # dort ist der Weg schon verschlüsselt
SPARE_SECONDS = 30   # so viel muss einem wartenden "run --for" noch bleiben, sonst lohnt sich das Ablösen nicht


class Voice:
    """In welcher Sprache die Befehle antworten"""
    words = language.Catalog()


def word(text, *values):
    return Voice.words.tell(text, *values)


def say(text="", *values):
    print(word(text, *values))


def explain(error):
    """Eine Fehlermeldung oder ein Ergebnis des Filters in der Sprache des Terminals"""
    return Voice.words.say(engine.trouble(error) if isinstance(error, Exception) else error)


def _accounts(cfg, name):
    chosen = [a for a in cfg.accounts if name in (None, a.name)]
    if not cfg.accounts:
        raise config.ConfigError("Noch kein Postfach eingerichtet: in der Weboberfläche oder als [account:NAME] in der "
                                 "Konfiguration")
    if not chosen:
        raise config.ConfigError("Kein Konto %r. Vorhanden: %s" % (name, ", ".join(a.name for a in cfg.accounts)))
    return chosen


def _path(args):
    return os.path.join(args.state, "spamdizzle.db")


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
            say("FEHLER bei %s: %s", account.name, explain(e))
            failed += 1
    return failed


def cmd_check(args, cfg, store):
    failed = 0
    for account in _accounts(cfg, args.account):
        print("== %s (%s @ %s)" % (account.name, account.user, account.host))
        try:
            box, worker = _open(cfg, account, store)
        except engine.ERRORS as e:
            say("   FEHLER: %s", explain(e))
            failed += 1
            continue
        try:
            found = engine.inspect(worker, box)
            say("   Spamordner:      %s", found["spam"])
            say("   Gesendet:        %s", found["sent"] or word("nicht gefunden (Kontakte werden nicht erkannt)"))
            if found["maybe"]:
                say("   Unsicheres nach: %s", found["maybe"] if found["marks"] else word("%s (geht hier nicht, dafür sind Markierungen nötig)", found["maybe"]))
            if found["news"]:
                say("   Newsletter nach: %s", found["news"] if found["marks"] else word("%s (geht hier nicht, dafür sind Markierungen nötig)", found["news"]))
            say("   Erwünscht aus:   %s", ", ".join([word("%s (gelesen)", account.inbox)] + found["ham"]))
            if found["unused"]:
                say("   Nicht genutzt:   %s  (liegt dort nur Erwünschtes: als ham_folders eintragen)",
                    engine.clean(", ".join(found["unused"]), 2000))
            say("   Markierungen:    %s", word("ja") if found["marks"] else word("nein (jede Maschine merkt sich selbst, was erledigt ist)"))
            say("   Eigene Adressen: %s", ", ".join(sorted(account.own_addresses())) or
                word("keine bekannt, bitte addresses setzen (Schutz vor Fälschungen)"))
            say("   MOVE / IDLE:     %s / %s", *(word("ja") if found[c] else word("nein") for c in ("move", "idle")))
            for count, label, folder in found["material"]:
                say("   Lernmaterial:    %5d %s in %s", count, word("Spam") if label == "spam" else word("erwünscht"), folder)
            say("   Echtheitsprüfung: %s", explain(found["auth_text"]))
        except engine.ERRORS as e:
            say("   FEHLER: %s", explain(e))
            failed += 1
        finally:
            box.close()
    for book in cfg.books if args.account is None else []:
        say("== Adressbuch %s (%s)", book.name, book.user)
        say("   Einstellungen:   %s", book.url)
        try:
            say("   Mailadressen:    %5d", len(addressbook.fetch(book)))
        except addressbook.ERRORS as e:
            say("   FEHLER: %s", explain(e))
            failed += 1
    return 1 if failed else 0


def cmd_learn(args, cfg, store):
    cfg = dataclasses.replace(cfg, active=False)   # nur lesen, auch wenn der Filter schon aktiv ist
    short = []
    store.adopt()

    def work(worker, box):
        worker.learn(box)
        wanted = store.wanted(worker.account.name)
        if wanted < cfg.min_wanted:
            short.append("%s (%d)" % (worker.account.name, wanted))
    failed = _each(cfg, args, store, work)
    say("Gelernt: %d Spam, %d erwünscht, %d Kontakte", *store.totals(), store.contact_count())
    if min(store.totals()) < cfg.min_trained:
        say("Der Filter greift erst ab je %d Mails (min_trained).", cfg.min_trained)
    if short:
        say("Er wartet außerdem je Postfach auf %d erwünschte Mails von dort, noch zu wenige: %s", cfg.min_wanted, ", ".join(short))
    return 1 if failed else 0


def cmd_evaluate(args, cfg, store):
    samples = []
    failed = _each(cfg, args, store, lambda worker, box: samples.extend(evaluate.collect(box, worker, args.max)))
    if min(sum(s[0] == label for s in samples) for label in ("spam", "ham")) < 20:
        say("Zu wenig Material: je mindestens 20 Mails nötig.")
        return 1
    results, together = evaluate.rehearse(samples, cfg.spam_threshold)
    say("Beurteilt wurden die jüngeren Mails, jede nur mit dem, was der Filter bis dahin gelernt hätte." if together else
        "Spam und Erwünschtes haben keine gemeinsame Zeitachse. Beurteilt wurde deshalb von beidem die jüngere Hälfte, jede Sorte in ihrer eigenen Reihenfolge.")
    print("%-22s %-24s %s" % (word("Schwelle"), word("Spam erkannt"), word("Erwünschtes verschoben")))
    for threshold in sorted({0.8, 0.9, 0.95, 0.99, cfg.spam_threshold}):
        hit, spam, wrong, ham = evaluate.rates(results, threshold)
        say("%-22s %5d von %5d (%5.1f%%)   %3d von %5d (%.2f%%)", word("%.3f <- eingestellt", threshold) if threshold == cfg.spam_threshold else
            "%.3f" % threshold, hit, spam, 100 * hit / spam, wrong, ham, 100 * wrong / ham)
    wrong, ham = evaluate.rates(results, cfg.spam_threshold)[2:]
    say("Aus %d erwünschten Mails folgt mit 95%% Sicherheit nur: Auf Dauer trifft es höchstens %.2f%% davon.", ham, 100 * evaluate.ceiling(wrong, ham))
    hit, shown = evaluate.rates([r for r in results if not r[5]], cfg.spam_threshold)[:2]
    if any(r[5] for r in results) and shown:
        say("%d Spammails hatte der Filter selbst verschoben. Von den übrigen, die jemand von Hand oder der Anbieter dorthin gelegt hat, erkennt er %d von %d (%.1f%%).",
            sum(r[5] for r in results), hit, shown, 100 * hit / shown)
    say("Erwünschtes, das unbemerkt im Spamordner liegt, zählt hier als Spam, und Gelöschtes fehlt.")
    aside = [r[1] for r in results if r[4] and cfg.unsure_threshold <= r[0] < cfg.spam_threshold]
    say("Unsicher und von Unbekannten: %d Spam, %d Erwünschte. Mit maybe_folder kämen sie in einen eigenen Ordner.",
        aside.count("spam"), aside.count("ham"))
    wrong = sorted((r for r in results if r[1] == "ham" and r[0] >= cfg.spam_threshold), reverse=True)
    if wrong:
        print()
        say("Würden fälschlich verschoben (Kontakte und Freigabeliste sind hier nicht berücksichtigt):")
        for value, _, address, title, *_ in wrong[:25]:
            print("  %.3f  %s | %s" % (value, engine.clean(address, 40), engine.clean(title) or ("" if address else word("(diskret)"))))
    return 1 if failed else 0


def cmd_run(args, cfg, _):
    os.makedirs(args.state, mode=0o700, exist_ok=True)
    lock, began = engine.lock(args.state), time.monotonic()
    while not lock and args.seconds and time.monotonic() - began < args.seconds - SPARE_SECONDS:
        time.sleep(0.5)   # auf dem NAS löst ein Lauf den vorigen ab, und der darf mitten in der Viertelstunde begonnen haben
        lock = engine.lock(args.state)
    if not lock:
        LOG.info("läuft auf dieser Maschine bereits")
        return 0
    path = _path(args)
    since = repair(path)
    store = Store(path, engine.SIGNATURE)
    try:
        if since:
            LOG.error("die Lerndaten waren beschädigt, es gilt wieder die Sicherung vom %s", time.strftime("%Y-%m-%d %H:%M", time.localtime(since)))
        elif since is not None:
            LOG.error("die Lerndaten waren beschädigt, und es gab keine Sicherung: lerne aus den Ordnern neu")
        if since is not None:
            store.set("repaired", "%f %f" % (time.time(), since))
        return _run(args, cfg, store, began)
    finally:
        store.close()


def _run(args, cfg, store, began):
    if store.outdated:
        LOG.warning("Mails werden mit dieser Version anders ausgewertet: lerne aus den Ordnern neu. Einen Import bitte "
                    "mit --replace wiederholen")
        store.adopt()
    store.renew_model(update=True)   # sonst urteilte die neue Version bis zur nächsten gelernten Mail mit dem Modell der alten
    if args.once:
        _accounts(cfg, None)
        code = engine.run_once(cfg, store)
        if store.due():
            service.keep(store)
        return code
    return service.Service(args.config, store).run(args.seconds and args.seconds - (time.monotonic() - began))


def _scold(args):
    """Der Aufgabenplaner startet auch einen Filter, der nicht starten kann, alle 15 Minuten neu"""
    try:
        os.makedirs(args.state, mode=0o700, exist_ok=True)
        with contextlib.closing(Store(_path(args), engine.SIGNATURE)) as store:
            return service.scold(store)
    except engine.ERRORS:
        return True


def cmd_status(args, cfg, store):
    lock = engine.lock(args.state)
    if lock:
        lock.close()   # nur nachgesehen: solange die Ausgabe in einem Pager steht, soll "run" starten können
    say("Zustand:   %s, %s", word("steht") if lock else word("läuft"), word("aktiv") if cfg.active else word("Probelauf (ändert nichts)"))
    say("Gelernt:   %d Spam, %d erwünscht aus den Ordnern", *store.totals(LIVE))
    if any(store.totals(FORMER)):
        say("           %d Spam, %d erwünscht aus der Zeit vor der letzten Aktualisierung", *store.totals(FORMER))
    if any(store.totals(CORPUS)):
        say("           %d Spam, %d erwünscht aus dem Import", *store.totals(CORPUS))
    if min(store.totals()) < cfg.min_trained:
        say("           filtert noch nicht: nötig sind je %d (min_trained)", cfg.min_trained)
    if store.outdated:
        say("           wird mit dieser Version beim nächsten Lauf neu gelernt")
    say("Kontakte:  %d", store.contact_count())
    when = lambda ts: time.strftime(word("%d.%m.%Y %H:%M"), time.localtime(float(ts)))
    known = store.books()
    for book in cfg.books:
        state = known.get(book.name) or {}
        say("Adressbuch: %s, %d Adressen, %s", book.name, store.book_count(book.name), explain(state["problem"]) if state.get("problem") else
            word("zuletzt abgeglichen: %s", when(state["ok"])) if state.get("ok") else word("noch nie abgeglichen"))
    for account in cfg.accounts:
        last = store.get("ok:" + account.name)
        say("Konto:     %s, zuletzt in Ordnung: %s", account.name, when(last) if last else word("noch nie"))
        if cfg.active and not account.active:
            say("           bleibt im Probelauf (active = no in diesem Abschnitt)")
        if store.wanted(account.name) < cfg.min_wanted:
            say("           filtert noch nicht: erst %d von %d erwünschten Mails aus diesem Postfach gelernt",
                store.wanted(account.name), cfg.min_wanted)
    for label, action, count in store.verdict_summary():
        say("30 Tage:   %5d x %s, %s", count, label, word(action))
    rows = store.verdicts(args.last)
    if rows:
        print("\n%6s  %-11s  %-6s %-5s  %s" % tuple(map(word, ("Nr.", "Zeit", "Urteil", "Wert", "Mail"))))
    private = store.private()
    for id_, ts, account, address, title, label, value, reason, action, _ in rows:
        address, title = ("", "") if account in private else (address, title)
        print("%6d  %s  %-6s %.3f  %s | %s [%s, %s]" % (
            id_, time.strftime(word("%d.%m. %H:%M"), time.localtime(ts)), label, value, address, title or ("" if address else word("(diskret)")), word(reason), word(action)))
    return 0


def cmd_password(args, cfg, store):
    password = secrets.token_urlsafe(9)
    say("Weboberfläche: %s", service.address(config.edit(args.config, {"web": {"password": password}}).web))
    say("Passwort:      %s", password)
    return 0


def cmd_listen(args, cfg, store):
    try:
        where = ipaddress.ip_address(args.address)
        with socket.socket(socket.AF_INET6 if where.version == 6 else socket.AF_INET) as probe:
            probe.bind((args.address, 0))
    except (ValueError, OSError):
        say("%s ist keine Adresse dieser Maschine, es bleibt alles beim Alten.", args.address)
        return 1
    say("Weboberfläche: %s", service.address(config.edit(args.config, {"web": {"listen": args.address}}).web))
    if not where.is_loopback and not where.is_link_local and where not in TAILNET[where.version]:
        say("Das Passwort geht dann unverschlüsselt durchs Netz, also nur im eigenen Heimnetz.")
    return 0


def _print_clues(clues):
    if clues:
        say("  + spricht für Spam, - für erwünscht, das stärkste Merkmal zählt 100")
    for token, p in clues:
        print("  %+5.0f  %s" % (200 * (p - 0.5) / 0.98, engine.clean(token)))


def cmd_explain(args, cfg, store):
    if re.fullmatch(r"[0-9]{1,15}", args.what) and not os.path.exists(args.what):
        rows = store.verdicts(1, int(args.what))
        if not rows:
            say("Keine Entscheidung Nr. %s (siehe status)", args.what)
            return 1
        _, _, _, address, title, label, value, reason, action, clues = rows[0]
        print("%s | %s\n%s (%.3f), %s, %s" % (address, title, label, value, word(reason), word(action)))
        _print_clues(json.loads(clues))
        return 0
    try:
        with (sys.stdin.buffer if args.what == "-" else open(args.what, "rb")) as f:
            msg = tokenizer.parse(f.read(tokenizer.MAX_BYTES))
    except OSError as e:
        say("Nicht lesbar: %s", e)
        return 1
    for account in _accounts(cfg, args.account)[:1]:
        verdict = engine.Filter(cfg, account, store).classify(msg)
        say("%s (%.3f), %s, gerechnet für Konto %s", verdict.label, verdict.score, word(verdict.reason), account.name)
        _print_clues(verdict.clues[:25])
    return 0


def cmd_import(args, cfg, store):
    if not (args.spam or args.ham or args.senders or args.replace):
        say("Nichts zu tun: --spam, --ham oder --senders angeben")
        return 1
    report = corpus.import_corpus(store, args.spam, args.ham, args.replace, args.dry_run, args.senders)
    say("Probelauf, nichts gespeichert." if args.dry_run else "Importiert.")
    for key, count in report.items():
        print("  %6d %s" % (count, word({"spam": "Spam", "ham": "erwünscht"}.get(key, key))))
    return 0


def cmd_export(args, cfg, store):
    transfer.export(store, args.config, args.file, args.with_passwords)
    say("Geschrieben: %s (%.1f MB)", args.file, os.path.getsize(args.file) / 1e6)
    say("Darin: alles Gelernte, die Einstellungen und das Protokoll mit Absendern und Betreffzeilen.")
    say("Und die Passwörter deiner Postfächer. Die Datei nach dem Umzug löschen." if args.with_passwords else
        "Passwörter und die ntfy-Adresse fehlen: Nach den Passwörtern fragt die neue Maschine, die Adresse dort neu eintragen.")
    return 0


def cmd_restore(args, cfg, store):
    lock = engine.lock(args.state)
    if not lock:
        say("Der Filter läuft gerade. Bitte zuerst anhalten, oder die Datei in der Weboberfläche einspielen.")
        return 1
    report = transfer.restore(store, args.config, args.file)
    say("Übernommen: %d Spam, %d erwünscht, %d Kontakte", *store.totals(), store.contact_count())
    if report["added"]:
        say("Eingerichtet: %s", ", ".join(report["added"]))
    if report["missing"]:
        say("Es fehlt noch das Passwort, in der Weboberfläche unter Postfächer eingeben: %s", ", ".join(report["missing"]))
    say("Der Filter steht hier auf Probelauf, bis du ihn aktivierst." if not cfg.active else "Der Filter ist hier aktiv.")
    return 0


def main(argv=None):
    Voice.words = language.catalog(language.of_terminal())
    parser = argparse.ArgumentParser(prog="spamdizzle", description=word("Lernender Spamfilter für IMAP-Postfächer"))
    parser.add_argument("--version", action="version", version=__version__)
    parser.add_argument("--config", default=config.default_config_path(), metavar=word("DATEI"), help=word("Konfigurationsdatei (%(default)s)"))
    parser.add_argument("--state", default=config.default_state_dir(), metavar=word("ORDNER"), help=word("Ordner für Lerndaten (%(default)s)"))
    parser.add_argument("--log", metavar=word("DATEI"), help=word("zusätzlich in diese Datei protokollieren (rotiert bei 1 MB)"))
    parser.add_argument("-v", "--verbose", action="store_true", help=word("auch erwünschte Mails protokollieren"))
    sub = parser.add_subparsers(dest="command", metavar=word("BEFEHL"))
    sub.required = True

    def command(name, func, text, account=True):
        p = sub.add_parser(name, help=word(text), description=word(text))
        p.set_defaults(func=func)
        if account:
            p.add_argument("--account", metavar="NAME", help=word("nur dieses Konto"))
        return p

    command("check", cmd_check, "Verbindung, Ordner und Serverfähigkeiten prüfen (ändert nichts)")
    command("learn", cmd_learn, "aus den vorhandenen Ordnern lernen (ändert nichts am Postfach)")
    p = command("evaluate", cmd_evaluate, "Trefferquote an den eigenen Mails messen (ändert nichts)")
    p.add_argument("--max", type=int, default=1500, metavar="N", help=word("höchstens so viele Mails je Klasse und Konto (%(default)s)"))
    p = command("run", cmd_run, "filtern und laufend dazulernen", account=False)
    group = p.add_mutually_exclusive_group()
    group.add_argument("--once", action="store_true", help=word("ein Durchgang, dann Ende"))
    group.add_argument("--for", dest="seconds", type=float, metavar=word("SEKUNDEN"), help=word("nach dieser Zeit sauber beenden"))
    p = command("status", cmd_status, "Lernstand und letzte Entscheidungen", account=False)
    p.add_argument("--last", type=int, default=20, metavar="N", help=word("so viele Entscheidungen zeigen (%(default)s)"))
    command("password", cmd_password, "neues Passwort für die Weboberfläche setzen und anzeigen", account=False)
    p = command("listen", cmd_listen, "festlegen, unter welcher Adresse die Weboberfläche antwortet", account=False)
    p.add_argument("address", metavar=word("ADRESSE"), help=word("die dieser Maschine im Heimnetz oder Tailnet, 127.0.0.1 für nur hier"))
    p = command("explain", cmd_explain, "Entscheidung begründen: Nummer aus status, .eml-Datei oder - für stdin")
    p.add_argument("what", metavar=word("NR|DATEI"))
    p = command("import", cmd_import, "Rohmails als Startbestand einlernen (.eml, .emlx, mbox, Maildir)", account=False)
    p.add_argument("--spam", action="append", default=[], metavar=word("PFAD"), help=word("Ordner oder Datei mit Spam, mehrfach möglich"))
    p.add_argument("--ham", action="append", default=[], metavar=word("PFAD"), help=word("Ordner oder Datei mit Erwünschtem, mehrfach möglich"))
    p.add_argument("--senders", action="append", default=[], metavar=word("DATEI"),
                   help=word("Textdatei mit erwünschten Absendern, eine Adresse je Zeile"))
    p.add_argument("--replace", action="store_true", help=word("früheren Import vorher entfernen"))
    p.add_argument("--dry-run", action="store_true", help=word("nur zählen"))
    p = command("export", cmd_export, "alles Gelernte, die Einstellungen und das Protokoll für einen Umzug in eine Datei schreiben", account=False)
    p.add_argument("file", metavar=word("DATEI"))
    p.add_argument("--with-passwords", action="store_true", help=word("auch die Passwörter der Postfächer mitnehmen"))
    p = command("restore", cmd_restore, "eine solche Datei hier einspielen; ersetzt, was hier gelernt ist", account=False)
    p.add_argument("file", metavar=word("DATEI"))
    args = parser.parse_args(argv)

    os.umask(0o077)   # Lerndaten und Protokoll enthalten Absender und Betreffzeilen
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")   # auf dem NAS ist die Locale oft C
    handlers = [logging.StreamHandler()]
    try:
        if args.log:
            os.makedirs(os.path.dirname(os.path.abspath(args.log)), mode=0o700, exist_ok=True)
            handlers.append(logging.handlers.RotatingFileHandler(args.log, maxBytes=1_000_000, backupCount=3, encoding="utf-8"))
    except OSError as e:
        print(word("Fehler: %s", word("Protokoll nicht schreibbar: %s", explain(e))), file=sys.stderr)
        return 2
    formatter = language.Formatter(Voice.words, "%(asctime)s %(levelname)s %(message)s")
    for handler in handlers:
        handler.setFormatter(formatter)
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO, handlers=handlers)
    store = None
    try:
        cfg = config.load(args.config)
        if cfg.web.language != "auto":   # wer die Oberfläche festlegt, meint auch das Terminal
            Voice.words = formatter.words = language.catalog(cfg.web.language)
        if args.func is not cmd_run:   # der prüft den Bestand vorher, und das darf nur einer zur Zeit
            store = Store(_path(args), engine.SIGNATURE)
        code = args.func(args, cfg, store)
        sys.stdout.flush()
        return code
    except BrokenPipeError:   # z. B. "status | head"
        os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())
        return 0
    except config.ConfigError as e:
        if args.func is cmd_run and args.log:   # auf dem NAS sucht man den Grund dort, und das Terminal bekommt es auch
            LOG.error("startet nicht: %s", explain(e))
        else:
            print(word("Fehler: %s", explain(e)), file=sys.stderr)
        return 2 if args.func is not cmd_run or not args.seconds or _scold(args) else 0   # hilft kein Neustart; der systemd-Dienst bleibt dann stehen
    except (corpus.CorpusError, transfer.TransferError) + engine.ERRORS as e:
        print(word("Fehler: %s", explain(e)), file=sys.stderr)
        return 1
    finally:
        if store:
            store.close()
