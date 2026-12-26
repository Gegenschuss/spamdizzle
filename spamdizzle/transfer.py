"""Umzug auf eine andere Maschine: alles Gelernte und die Einstellungen in einer Datei.

Passwörter stehen nur darin, wenn es ausdrücklich verlangt wird. Sonst fragt die neue Maschine danach.
"""

import json
import os
import re
import sqlite3
import tempfile
import time
import zipfile
import zlib

from . import __version__, config
from .store import BEFORE

LOOKS = ("serious", "game", "theme", "color", "imprint", "language")   # Adresse, Port und Passwort der Weboberfläche gehören zur Maschine
LEARNED, ABOUT = "gelernt.db", "umzug.json"
MAX_BYTES = 2**30


class TransferError(Exception):
    pass


def _sections(path):
    try:
        with open(path, encoding="utf-8-sig") as f:
            sections = config.raw(f.read())
    except (OSError, UnicodeError) as e:
        raise TransferError("Konfiguration nicht lesbar: %s" % (config.no_entry(e) or e)) from None
    except config.ConfigError as e:
        raise TransferError(str(e)) from None
    # Listen dürfen über mehrere Zeilen gehen, übertragen werden sie in einer
    return {name: {key: ", ".join(line.strip(" \t,") for line in value.splitlines() if line.strip(" \t,")) if "\n" in value else value
                   for key, value in values.items()} for name, values in sections.items()}


def export(store, config_path, target, secrets=False):
    """Schreibt die Umzugsdatei nach target, auch während der Filter läuft"""
    sections = _sections(config_path)
    sections["web"] = {k: v for k, v in sections.get("web", {}).items() if k in LOOKS}
    for values in sections.values():
        values.pop("password_command", None)   # gilt nur auf dieser Maschine, und aus einer Datei kommt kein Befehl
        if not secrets:
            values.pop("password", None)
            values.pop("web_password", None)
            if "://" in values.get("alert", ""):   # wer das Thema kennt, liest mit
                del values["alert"]
    about = {"version": __version__, "signature": store.get("signature"), "created": time.time(), "sections": sections}
    folder = os.path.dirname(os.path.abspath(target))
    try:
        fd, copy = tempfile.mkstemp(prefix=".umzug-", dir=folder)
    except OSError as e:
        e.filename = folder   # die Zwischendatei kennt niemand
        raise
    os.close(fd)
    part = copy + ".zip"
    try:
        store.copy_to(copy)
        with open(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as f:
            with zipfile.ZipFile(f, "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr(ABOUT, json.dumps(about, ensure_ascii=False, indent=1))
                z.write(copy, LEARNED)
        os.replace(part, target)
    finally:
        for name in (copy, part):
            if os.path.exists(name):
                os.unlink(name)


def _read(source, folder):
    """-> (Angaben, Pfad der entpackten Lerndaten)"""
    try:
        with zipfile.ZipFile(source) as z:
            if z.getinfo(ABOUT).file_size > 2**24 or z.getinfo(LEARNED).file_size > MAX_BYTES:
                raise TransferError("Die Datei ist zu groß.")
            about = json.loads(z.read(ABOUT).decode("utf-8"))
            learned = os.path.join(folder, LEARNED)
            with z.open(LEARNED) as f, open(learned, "wb") as out:
                left = MAX_BYTES
                while True:
                    part = f.read(2**20)
                    left -= len(part)
                    if left < 0:
                        raise TransferError("Die Datei ist zu groß.")
                    if not part:
                        break
                    out.write(part)
        sections = about["sections"]
        if not all(isinstance(k, str) and isinstance(v, str) for values in sections.values() for k, v in values.items()):
            raise ValueError
    except TransferError:
        raise
    except (OSError, zipfile.BadZipFile, zlib.error, KeyError, ValueError, TypeError, AttributeError, RuntimeError, EOFError) as e:
        if config.disk_full(e):
            raise TransferError(config.FULL) from None
        raise TransferError("Das ist keine Umzugsdatei von spamdizzle, oder sie ist beschädigt.") from None
    return about, learned


def restore(store, config_path, source, edit=config.edit):
    """Übernimmt Lerndaten und Einstellungen. Was hier gelernt war, wird ersetzt und vorher beiseitegelegt; Postfächer, die
    es hier schon gibt, bleiben. -> {"added": neue Abschnitte, "missing": [Abschnitte, denen noch das Passwort fehlt]}"""
    folder = os.path.dirname(store.path)
    with tempfile.TemporaryDirectory(prefix=".umzug-", dir=folder) as temp:
        about, learned = _read(source, temp)
        if about.get("signature") != store.signature:
            raise TransferError("Die Datei stammt von einer Version, die Mails anders auswertet (%s, hier %s). Bitte beide "
                                "Maschinen auf denselben Stand bringen und neu exportieren." % (str(about.get("version"))[:20], __version__))
        here, changes, missing = _sections(config_path), {}, {}
        for name, values in about["sections"].items():
            if name in ("filter", "web"):
                values = {k: v for k, v in values.items() if name == "filter" or k in LOOKS}
                # Ob gefiltert wird, entscheidet jede Maschine selbst, sonst ginge es sofort ohne Probelauf los
                values.pop("active", None)
                if values:
                    changes[name] = values
            elif re.match(r"(account|addressbook):.", name) and name not in here:
                values = {k: v for k, v in values.items() if k != "password_command"}
                (changes if values.get("password") else missing)[name] = values
        backup = os.path.join(folder, BEFORE)
        store.copy_to(backup)
        try:
            store.take(learned)
            store.set("kept", 0)   # die nächste Sicherung gleich, nicht erst einen Tag nach der letzten der alten Maschine
        except (sqlite3.Error, ValueError) as e:   # auch schon die Fehlermeldung kann unlesbar sein
            if config.disk_full(e):
                raise
            raise TransferError("Die Lerndaten in der Datei sind beschädigt. Hier hat sich nichts geändert.") from None
        try:
            if changes:
                edit(config_path, changes)
        except Exception:
            store.take(backup)
            raise
        store.set("moving", json.dumps(missing, ensure_ascii=False))
    return {"added": sorted(n for n in changes if ":" in n), "missing": sorted(missing)}


def waiting(store, cfg):
    """{abschnitt: werte} mitgebrachter Postfächer und Adressbücher, denen noch das Passwort fehlt"""
    try:
        there = {"account:" + a.name for a in cfg.accounts} | {"addressbook:" + b.name for b in cfg.books}
        return {name: values for name, values in json.loads(store.get("moving") or "{}").items() if name not in there}
    except (ValueError, AttributeError):
        return {}


def forget(store, name):
    left = json.loads(store.get("moving") or "{}")
    if left.pop(name, None) is not None:
        store.set("moving", json.dumps(left, ensure_ascii=False))
