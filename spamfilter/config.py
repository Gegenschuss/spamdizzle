"""Liest die Konfiguration (INI, weil Python 3.8 noch kein TOML mitbringt)."""

import configparser
import dataclasses
import logging
import os
import re
import shlex
import subprocess
import tempfile
from dataclasses import dataclass, field


LOG = logging.getLogger("spamfilter")


class ConfigError(Exception):
    pass


def default_config_path():
    return os.path.expanduser("~/.config/imap-spamfilter/config.ini")


def default_state_dir():
    return os.path.expanduser("~/.local/state/imap-spamfilter")


@dataclass
class Account:
    name: str
    host: str
    user: str
    port: int = 993
    security: str = "ssl"
    password: str = ""
    password_command: str = ""
    ca_file: str = ""
    inbox: str = "INBOX"
    spam_folder: str = "auto"
    sent_folder: str = "auto"
    ham_folders: list = field(default_factory=lambda: ["auto"])
    addresses: list = field(default_factory=list)
    auth_server: str = ""

    def secret(self):
        if not self.password_command:
            return self.password
        try:
            out = subprocess.run(shlex.split(self.password_command), stdout=subprocess.PIPE, check=True, timeout=30)
            return out.stdout.decode("utf-8").rstrip("\r\n")
        except (OSError, ValueError, subprocess.SubprocessError) as e:
            raise ConfigError("[account:%s] password_command fehlgeschlagen: %s" % (self.name, e))

    def own_addresses(self):
        return {a.lower() for a in self.addresses + [self.user] if "@" in a}


@dataclass
class Web:
    listen: str = "127.0.0.1"
    port: int = 8377
    password: str = ""


@dataclass
class Config:
    active: bool = False
    spam_threshold: float = 0.9
    unsure_threshold: float = 0.5
    min_trained: int = 200
    max_age_days: int = 3
    confirm_days: int = 7
    ham_days: int = 3
    learn_max: int = 3000
    check_interval: int = 300
    learn_interval: int = 900
    allow: list = field(default_factory=list)
    block: list = field(default_factory=list)
    accounts: list = field(default_factory=list)
    web: Web = field(default_factory=Web)


def _split(value):
    return [v.strip() for v in value.replace("\n", ",").split(",") if v.strip()]


def _entries(where, key, values):
    """Adressen und Domains; '*@kunde.de' und '@kunde.de' meinen dasselbe wie 'kunde.de'."""
    out = [re.sub(r"^(\*@|@|\*\.)", "", v.lower()) for v in values]
    for value in out:
        if not re.fullmatch(r"([^\s@*]+@)?[^\s@*]+", value):
            raise ConfigError("[%s] %s: %r ist keine Adresse oder Domain (mehrere durch Komma trennen, "
                              "Kommentare in eine eigene Zeile)" % (where, key, value))
    return out


def _fill(section, cls, skip=()):
    """Übernimmt bekannte Schlüssel typgerecht; unbekannte sind Tippfehler und ein Fehler."""
    out = {}
    fields = {name: f.type for name, f in cls.__dataclass_fields__.items() if name not in skip}
    for key in section:
        if key not in fields:
            raise ConfigError("[%s] unbekannte Einstellung: %s" % (section.name, key))
        kind = fields[key]
        try:
            if kind is bool:
                out[key] = section.getboolean(key)
            elif kind is int:
                out[key] = section.getint(key)
            elif kind is float:
                out[key] = section.getfloat(key)
            elif kind is list:
                out[key] = _split(section[key])
            else:
                out[key] = section[key].strip()
        except ValueError:
            raise ConfigError("[%s] %s: ungültiger Wert %r" % (section.name, key, section[key]))
    return out


class Watch:
    """Wurde die Konfiguration seit dem Start geändert? Ein laufender Filter merkte sonst nichts von active = no."""

    def __init__(self, path):
        self.path, self.known, self.fresh = path, self.stamp(path), None

    @staticmethod
    def stamp(path):
        try:
            s = os.stat(path)
            return s.st_mtime_ns, s.st_size, s.st_ino
        except OSError:
            return None   # mancher Editor ersetzt die Datei, dann fehlt sie kurz

    def changed(self):
        now = self.stamp(self.path)
        if now in (None, self.known):
            self.fresh = None
            return False
        if now != self.fresh:   # vielleicht wird noch gespeichert, beim nächsten Mal noch einmal hinsehen
            self.fresh = now
            return False
        self.known = now
        try:
            load(self.path)
            return True
        except ConfigError as e:
            LOG.error("geänderte Konfiguration ist fehlerhaft, bis zum nächsten Start gilt die bisherige: %s", e)
            return False


def load(path):
    parser = configparser.ConfigParser(interpolation=None)
    try:
        with open(path, encoding="utf-8-sig") as f:
            parser.read_file(f)
            mode = os.fstat(f.fileno()).st_mode
    except FileNotFoundError:
        raise ConfigError("Keine Konfiguration unter %s (Vorlage: config.example.ini)" % path)
    except (OSError, UnicodeDecodeError, configparser.Error) as e:
        raise ConfigError("Konfiguration nicht lesbar: %s" % e)

    cfg = Config(**_fill(parser["filter"], Config, skip=("accounts", "web"))) if parser.has_section("filter") else Config()
    if parser.has_section("web"):
        cfg.web = Web(**_fill(parser["web"], Web))
        if cfg.web.password and len(cfg.web.password) < 8:
            raise ConfigError("[web] password muss mindestens 8 Zeichen haben")
        if not 1 <= cfg.web.port <= 65535:
            raise ConfigError("[web] port muss zwischen 1 und 65535 liegen")
    for name in parser.sections():
        if name in ("filter", "web"):
            continue
        if not name.startswith("account:") or not name[8:].strip():
            raise ConfigError("Unbekannter Abschnitt [%s]; erwartet [filter], [web] oder [account:NAME]" % name)
        values = _fill(parser[name], Account, skip=("name",))
        for key in ("host", "user"):
            if not values.get(key):
                raise ConfigError("[%s] %s fehlt" % (name, key))
        account = Account(name=name[8:].strip(), **values)
        if not account.password and not account.password_command:
            raise ConfigError("[%s] password oder password_command fehlt" % name)
        account.addresses = _entries(name, "addresses", account.addresses)
        if re.search(r"\s", account.auth_server):
            raise ConfigError("[%s] auth_server darf keine Leerzeichen enthalten" % name)
        if account.security == "starttls" and "port" not in values:
            account.port = 143
        if account.security not in ("ssl", "starttls"):
            raise ConfigError("[%s] security muss ssl oder starttls sein" % name)
        cfg.accounts.append(account)

    if not cfg.accounts:
        raise ConfigError("Kein [account:NAME] in %s" % path)
    if (cfg.web.password or any(a.password for a in cfg.accounts)) and mode & 0o077:
        raise ConfigError("%s enthält Passwörter und ist für andere lesbar. Bitte: chmod 600 %s" % (path, path))
    cfg.allow, cfg.block = _entries("filter", "allow", cfg.allow), _entries("filter", "block", cfg.block)
    if not 0.5 <= cfg.unsure_threshold <= cfg.spam_threshold <= 1:
        raise ConfigError("[filter] es muss gelten: 0.5 <= unsure_threshold <= spam_threshold <= 1")
    for key, most in (("min_trained", 10**6), ("max_age_days", 3650), ("confirm_days", 3650), ("ham_days", 3650),
                      ("learn_max", 10**6), ("check_interval", 1500), ("learn_interval", 86400)):
        if not 1 <= getattr(cfg, key) <= most:   # IDLE muss vor Ablauf von 29 Minuten erneuert werden
            raise ConfigError("[filter] %s muss zwischen 1 und %d liegen" % (key, most))
    return cfg


def set_active(path, active):
    """Schaltet active um und lässt alles andere in der Datei, wie es ist. Ersetzt wird sie erst, wenn die neue
    Fassung geprüft ist, und in einem Schritt: Ein laufender Filter liest nie eine halbe."""
    path = os.path.realpath(path)
    before = load(path)
    with open(path, encoding="utf-8", newline="") as f:
        lines = f.read().split("\n")
    word, section, place = "yes" if active else "no", None, None
    for i, line in enumerate(lines):
        header = re.match(r"\ufeff?\s*\[(.+)\]", line)
        section = header.group(1) if header else section
        if header and section == "filter":
            place = i
        elif section == "filter" and re.match(r"\s*active\s*[=:]", line, re.I):
            lines[i] = re.sub(r"([=:]\s*)[^\s]+", lambda m: m.group(1) + word, line, count=1)
            break
    else:
        lines[place + 1 if place is not None else 0:0] = ["active = " + word] if place is not None else \
            ["[filter]", "active = " + word, ""]
    fd, temp = tempfile.mkstemp(prefix=".config-", dir=os.path.dirname(path))
    try:
        with open(fd, "w", encoding="utf-8", newline="") as f:
            f.write("\n".join(lines))
            f.flush()
            os.fsync(f.fileno())
        if load(temp) != dataclasses.replace(before, active=active):
            raise ConfigError("active ließ sich nicht umschalten, bitte in der Datei selbst ändern")
        os.chmod(temp, os.stat(path).st_mode & 0o7777)
        os.replace(temp, path)
    except BaseException:
        os.unlink(temp)
        raise
