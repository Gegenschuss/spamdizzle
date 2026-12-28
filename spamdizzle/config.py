"""Liest die Konfiguration (INI, weil Python 3.8 noch kein TOML mitbringt)."""

import configparser
import errno
import ipaddress
import logging
import os
import re
import shlex
import sqlite3
import ssl
import subprocess
import tempfile
import threading
from dataclasses import dataclass, field

from . import language, palette

LOG = logging.getLogger("spamdizzle")


class ConfigError(Exception):
    pass


def trust(path):
    """Woran sich ein Server ausweisen muss. path: Datei mit einem selbst ausgestellten Zertifikat, leer heißt keines"""
    if not path:
        return ssl.create_default_context()
    try:
        return ssl.create_default_context(cafile=os.path.expanduser(path))
    except OSError:   # fehlt, ist gesperrt oder enthält kein Zertifikat. Python verrät nicht, um welche Datei es geht
        raise ConfigError("Die Zertifikatsdatei %s fehlt oder ist unbrauchbar. Ihr Pfad steht als ca_file in der Konfigurationsdatei." % path) from None


def default_config_path():
    return os.path.expanduser("~/.config/spamdizzle/config.ini")


def default_state_dir():
    return os.path.expanduser("~/.local/state/spamdizzle")


def _secret(section, password, command):
    if not command:
        return password
    try:
        out = subprocess.run(shlex.split(command), stdout=subprocess.PIPE, check=True, timeout=30)
        return out.stdout.decode("utf-8").rstrip("\r\n")
    except (OSError, ValueError, subprocess.SubprocessError) as e:   # ohne den Befehl, darin kann ein Zugang stehen
        why = ("Rückgabewert %d" % e.returncode if isinstance(e, subprocess.CalledProcessError) else
               "keine Antwort" if isinstance(e, subprocess.TimeoutExpired) else getattr(e, "strerror", None) or type(e).__name__)
        raise ConfigError("[%s] password_command fehlgeschlagen: %s" % (section, why)) from None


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
    section: str = ""     # sein Abschnitt in der Datei
    active: bool = True   # no: dieses Postfach bleibt im Probelauf, auch wenn der Filter aktiv ist
    private: bool = False   # gehört jemand anderem: Wer den Filter betreibt, sieht davon nur Zahlen
    web_password: str = ""  # eigener Zugang zur Weboberfläche, der nur dieses Postfach zeigt
    maybe_folder: str = ""  # hierhin kommen unsichere Mails von Unbekannten. Leer: Sie bleiben im Posteingang
    news_folder: str = ""   # hierhin kommen erwünschte Newsletter. Leer: Sie bleiben im Posteingang
    report: str = ""        # Sprache des Wochenberichts, der montags in den Posteingang kommt. Leer: keiner

    def secret(self):
        return _secret("account:" + self.name, self.password, self.password_command)

    def owner(self):
        """Woran sich erkennen lässt, ob unter derselben Bezeichnung noch dasselbe Postfach steht"""
        return "%s\n%s" % (self.user, self.host.lower())

    def hushed(self):
        """Urteile, zu denen Absender und Betreff nicht aufgeschrieben werden. Gibt es einen eigenen Zugang, braucht der
        dort Angemeldete die von Spam und Unsicherem, sonst sähe sie ohnehin niemand."""
        return () if not self.private else ("ham",) if self.web_password else ("ham", "unsure", "spam")

    def own_addresses(self):
        return {a.lower() for a in self.addresses + [self.user] if "@" in a}


@dataclass
class Book:
    """Ein abonniertes Adressbuch (CardDAV)"""
    name: str
    url: str
    user: str
    password: str = ""
    password_command: str = ""
    ca_file: str = ""

    def secret(self):
        return _secret("addressbook:" + self.name, self.password, self.password_command)

    def source(self):
        return "%s %s" % (self.user, self.url)


@dataclass
class Web:
    listen: str = "127.0.0.1"
    port: int = 8377
    password: str = ""
    serious: bool = True   # no: mit Dieter, der Dose
    game: bool = True
    theme: str = "auto"
    color: str = ""
    imprint: str = ""   # Zeilen mit | getrennt
    language: str = "auto"   # auto: was der Browser wünscht


@dataclass
class Config:
    active: bool = False
    spam_threshold: float = 0.9
    unsure_threshold: float = 0.5
    min_trained: int = 100
    max_age_days: int = 3
    confirm_days: int = 1
    ham_days: int = 3
    learn_max: int = 3000
    check_interval: int = 300
    learn_interval: int = 900
    allow: list = field(default_factory=list)
    block: list = field(default_factory=list)
    alert: str = ""   # wohin die Nachricht geht, wenn ein Postfach seit Stunden gestört ist: Name eines Postfachs oder Adresse
    accounts: list = field(default_factory=list)
    books: list = field(default_factory=list)
    web: Web = field(default_factory=Web)

    @property
    def min_wanted(self):
        """So viele erwünschte Mails müssen aus dem Postfach selbst stammen"""
        return min(self.min_trained, 100)


def _split(value):
    return [v.strip() for v in value.replace("\n", ",").split(",") if v.strip()]


def entry(value):
    """Adresse oder Domain, sonst None. '*@kunde.de' und '@kunde.de' meinen dasselbe wie 'kunde.de'."""
    value = re.sub(r"^(\*@|@|\*\.)", "", value.lower())
    return value if re.fullmatch(r"([^\s@*]+@)?[^\s@*]+", value) else None


def _entries(where, key, values):
    out = [entry(value) for value in values]
    for value, good in zip(values, out):
        if not good:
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
            raise ConfigError("[%s] %s: ungültiger Wert %r" % (section.name, key, section[key])) from None
    return out


class Watch:
    """Die gültige Konfiguration (cfg), und ob sich die Datei geändert hat."""

    def __init__(self, path):
        self.lock = threading.Lock()   # die Weboberfläche ändert aus einem anderen Thread
        self.path, self.known, self.fresh = path, self.stamp(path), None
        self.cfg, self.error = load(path), ""

    @staticmethod
    def stamp(path):
        try:
            s = os.stat(path)
            return s.st_mtime_ns, s.st_size, s.st_ino, s.st_mode
        except OSError:
            return None   # mancher Editor ersetzt die Datei, dann fehlt sie kurz

    def edit(self, changes):
        with self.lock:
            self.cfg, self.error = edit(self.path, changes), ""
            self.known, self.fresh = self.stamp(self.path), None

    def changed(self):
        with self.lock:
            return self._changed()

    def _changed(self):
        now = self.stamp(self.path)
        if now in (None, self.known):
            self.fresh = None
            return False
        if now != self.fresh:   # vielleicht wird noch gespeichert, beim nächsten Mal noch einmal hinsehen
            self.fresh = now
            return False
        self.known = now
        try:
            self.cfg, self.error = load(self.path), ""
            return True
        except ConfigError as e:
            self.error = str(e)
            LOG.error("geänderte Konfiguration ist fehlerhaft, es gilt weiter die bisherige: %s", e)
            return False


FULL = "Die Festplatte ist voll."


def disk_full(e):
    return getattr(e, "errno", None) in (errno.ENOSPC, errno.EDQUOT) or isinstance(e, sqlite3.Error) and "is full" in str(e)


def no_entry(e):
    """Was mit einer Datei nicht geht, in Worten, sonst leer. Am häufigsten: einmal mit sudo gestartet, und nun gehört alles root"""
    path = getattr(e, "filename", None)
    if path and isinstance(e, PermissionError):
        return "Kein Zugriff auf %s. Gehört das einem anderen Benutzer, etwa nach einem Start mit sudo?" % path
    if path and isinstance(e, (FileExistsError, NotADirectoryError)):
        return "%s ist eine Datei, gebraucht wird ein Ordner." % path
    if path and isinstance(e, IsADirectoryError):
        return "%s ist ein Ordner, gebraucht wird eine Datei." % path
    if path and isinstance(e, FileNotFoundError):
        return "%s gibt es nicht" % path
    if isinstance(e, sqlite3.OperationalError) and ("unable" in str(e) or "readonly" in str(e)):
        return "Die Lerndaten lassen sich nicht öffnen oder nicht beschreiben. Gehören sie einem anderen Benutzer, etwa nach einem Start mit sudo?"
    return ""


def _trouble(e):
    """Ohne den Inhalt der Zeile, denn in der kann ein Passwort stehen"""
    if disk_full(e):
        return FULL
    if isinstance(e, configparser.ParsingError):
        lines = [getattr(e, "lineno", None)] if hasattr(e, "lineno") else [n for n, _ in e.errors]
        return "Zeile %s ist unverständlich" % ", ".join(map(str, lines))
    if isinstance(e, (configparser.DuplicateOptionError, configparser.DuplicateSectionError)):
        return "Zeile %s: %s steht doppelt da" % (e.lineno, getattr(e, "option", "[%s]" % e.section))
    if isinstance(e, UnicodeDecodeError):
        return "Die Datei ist nicht als UTF-8 gespeichert."
    return no_entry(e) or str(e)


def _has_password(cfg):
    return bool(cfg.web.password or any(a.password for a in cfg.accounts + cfg.books))


def unpack(section, values):
    """Ein Postfach oder Adressbuch aus dem Text seiner Einstellungen, auch wenn noch etwas fehlt"""
    parser = configparser.ConfigParser(interpolation=None)
    parser.read_dict({section: values})
    kind, _, name = section.partition(":")
    if kind == "account":
        return Account(**dict({"name": name, "host": "", "user": "", "section": section},
                              **_fill(parser[section], Account, skip=("name", "section"))))
    return Book(**dict({"name": name, "url": "", "user": ""}, **_fill(parser[section], Book, skip=("name",))))


def _nearby(host):
    """Im eigenen Netz, dort darf es auch ohne Verschlüsselung gehen"""
    try:
        return not ipaddress.ip_address(host).is_global
    except ValueError:
        return "." not in host or host.endswith((".local", ".lan", ".internal", ".home.arpa", ".fritz.box"))


def _is_ipv6(text):
    try:
        return bool(ipaddress.IPv6Address(text))
    except ValueError:
        return False


def check_alert(value):
    if "://" not in value:   # der Name eines Postfachs. Gibt es das nicht mehr, ist das kein Grund, nicht zu filtern.
        return
    m = re.match(r"(https?)://([^/\s@:\[\]?#\\]+|\[[0-9a-fA-F:.]+\])(:[0-9]{1,5})?/[^\s/]\S*$", value)
    if not m or re.search(r"[^\x21-\x7e]", value) or m.group(2).startswith("[") and not _is_ipv6(m.group(2)[1:-1]):
        raise ConfigError("[filter] alert muss der Name eines Postfachs sein oder eine Adresse wie https://ntfy.example/thema")
    if m.group(1) == "http" and not _nearby(m.group(2).strip("[]")):
        raise ConfigError("[filter] alert muss mit https:// beginnen, unverschlüsselt geht es nur im eigenen Netz")


def check_book(book):
    name = "addressbook:" + book.name
    if not book.password and not book.password_command:
        raise ConfigError("[%s] password oder password_command fehlt" % name)
    if not re.match(r"https://[^/\s@?#\\]+(/\S*)?$|http://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(/\S*)?$", book.url):
        raise ConfigError("[%s] url muss mit https:// beginnen, sonst ginge das Passwort offen durchs Netz" % name)
    if re.search(r"[^\x21-\x7e]", re.sub(r"^https?://[^/]*", "", book.url)):
        raise ConfigError("[%s] url enthält Zeichen, die in einer Adresse nicht vorkommen" % name)


def _book(name, section, others):
    values = _fill(section, Book, skip=("name",))
    for key in ("url", "user"):
        if not values.get(key):
            raise ConfigError("[%s] %s fehlt" % (name, key))
    book = Book(name=name[12:].strip(), **values)
    if any(b.name == book.name for b in others):
        raise ConfigError("[%s] gibt es zweimal" % name)
    check_book(book)
    return book


def load(path):
    parser = configparser.ConfigParser(interpolation=None)
    try:
        with open(path, encoding="utf-8-sig") as f:
            parser.read_file(f)
            mode = os.fstat(f.fileno()).st_mode
    except FileNotFoundError:
        raise ConfigError("Keine Konfiguration unter %s (Vorlage: config.example.ini)" % path) from None
    except (OSError, UnicodeDecodeError, configparser.Error) as e:
        raise ConfigError("Konfiguration nicht lesbar: %s" % _trouble(e)) from None

    cfg = Config(**_fill(parser["filter"], Config, skip=("accounts", "books", "web"))) if parser.has_section("filter") else Config()
    check_alert(cfg.alert)
    if parser.has_section("web"):
        cfg.web = Web(**_fill(parser["web"], Web))
        if cfg.web.password and len(cfg.web.password) < 8:
            raise ConfigError("[web] password muss mindestens 8 Zeichen haben")
        if not 1 <= cfg.web.port <= 65535:
            raise ConfigError("[web] port muss zwischen 1 und 65535 liegen")
        cfg.web.color = cfg.web.color.lower()
        if cfg.web.color and not palette.HEX.fullmatch(cfg.web.color):
            raise ConfigError("[web] color muss eine Farbe wie #1c2b63 sein oder leer")
        if cfg.web.theme not in palette.THEMES:
            raise ConfigError("[web] theme muss auto, light oder dark sein")
        if cfg.web.language not in ("auto",) + language.LANGUAGES:
            raise ConfigError("[web] language muss auto oder eine dieser Sprachen sein: %s" % ", ".join(language.LANGUAGES))
    for name in parser.sections():
        if name in ("filter", "web"):
            continue
        if name.startswith("addressbook:") and name[12:].strip():
            cfg.books.append(_book(name, parser[name], cfg.books))
            continue
        if not name.startswith("account:") or not name[8:].strip():
            raise ConfigError("Unbekannter Abschnitt [%s]; erwartet [filter], [web], [account:NAME] oder [addressbook:NAME]" % name)
        values = _fill(parser[name], Account, skip=("name", "section"))
        for key in ("host", "user"):
            if not values.get(key):
                raise ConfigError("[%s] %s fehlt" % (name, key))
        account = Account(name=name[8:].strip(), section=name, **values)
        if any(a.name == account.name for a in cfg.accounts):
            raise ConfigError("[%s] gibt es zweimal" % name)
        if not account.password and not account.password_command:
            raise ConfigError("[%s] password oder password_command fehlt" % name)
        account.addresses = _entries(name, "addresses", account.addresses)
        if re.search(r"\s", account.auth_server):
            raise ConfigError("[%s] auth_server darf keine Leerzeichen enthalten" % name)
        if account.security == "starttls" and "port" not in values:
            account.port = 143
        if account.security not in ("ssl", "starttls"):
            raise ConfigError("[%s] security muss ssl oder starttls sein" % name)
        if account.report and account.report not in language.LANGUAGES:
            raise ConfigError("[%s] report muss leer sein oder eine dieser Sprachen: %s" % (name, ", ".join(language.LANGUAGES)))
        for key, folder in (("maybe_folder", account.maybe_folder), ("news_folder", account.news_folder)):
            if re.search(r"[\x00-\x1f\x7f]", folder) or len(folder) > 100 or folder.lower() == account.inbox.lower():
                raise ConfigError("[%s] %s ist kein brauchbarer Ordnername" % (name, key))
        if account.news_folder and account.news_folder.lower() == account.maybe_folder.lower():
            raise ConfigError("[%s] maybe_folder und news_folder müssen verschiedene Ordner sein" % name)
        if account.web_password and (len(account.web_password) < 8 or account.web_password in
                                     [cfg.web.password] + [a.web_password for a in cfg.accounts]):
            raise ConfigError("[%s] web_password muss mindestens 8 Zeichen haben und darf nur hier vorkommen" % name)
        cfg.accounts.append(account)

    if _has_password(cfg) and mode & 0o077:
        raise ConfigError("%s enthält Passwörter und ist für andere lesbar. Bitte: chmod 600 %s" % (path, path))
    cfg.allow, cfg.block = _entries("filter", "allow", cfg.allow), _entries("filter", "block", cfg.block)
    if not 0.5 <= cfg.unsure_threshold <= cfg.spam_threshold <= 1:
        raise ConfigError("[filter] es muss gelten: 0.5 <= unsure_threshold <= spam_threshold <= 1")
    for key, most in (("min_trained", 10**6), ("max_age_days", 3650), ("confirm_days", 3650), ("ham_days", 3650),
                      ("learn_max", 10**6), ("check_interval", 1500), ("learn_interval", 86400)):
        if not 1 <= getattr(cfg, key) <= most:   # IDLE muss vor Ablauf von 29 Minuten erneuert werden
            raise ConfigError("[filter] %s muss zwischen 1 und %d liegen" % (key, most))
    return cfg


# --- Ändern, ohne Kommentare und Unbeteiligtes anzufassen ---

def _outline(lines):
    """Zerlegt wie configparser: {abschnitt: [kopfzeile, {schlüssel: (erste zeile, hinter der letzten)}]}"""
    out, options, current, indent = {}, None, None, 0
    for i, line in enumerate(lines):
        text = line.lstrip("\ufeff").strip()
        if not text or text[0] in "#;":
            continue
        depth = len(line) - len(line.lstrip())
        if current and depth > indent:   # Fortsetzung des vorigen Werts
            options[current] = options[current][0], i + 1
            continue
        header = re.match(r"\[(.+)\]", text)
        if header:
            options, current = {}, None
            out[header.group(1)] = [i, options]
        elif options is not None:
            current, indent = re.split(r"\s*[=:]", text, maxsplit=1)[0].lower(), depth
            options[current] = i, i + 1
    return out


def _change(lines, section, values):
    outline = _outline(lines)
    if isinstance(values, str):
        start = outline[section][0]
        lines[start] = lines[start].replace("[%s]" % section, "[%s]" % values, 1)
        return
    if values is None:
        if section in outline:
            start, options = outline[section]
            end = max([start + 1] + [e for _, e in options.values()])
            while end < len(lines) and not lines[end].strip():
                end += 1
            del lines[start:end]
        return
    if section not in outline:
        while lines and not lines[-1].strip():
            lines.pop()
        lines += ([""] if lines else []) + ["[%s]" % section]
    for key, value in values.items():
        start, options = _outline(lines)[section]
        if key in options:
            first, end = options[key]
            lines[first:end] = [] if value is None else [re.match(r".*?[=:]", lines[first]).group() + " " + value]
        elif value is not None:
            end = max([start + 1] + [e for _, e in options.values()])
            hint = [i for i in range(start + 1, len(lines)) if re.match(r"#\s*%s\s*=" % re.escape(key), lines[i])]
            limit = next((i for i in range(start + 1, len(lines)) if re.match(r"[#;]?\s*\[", lines[i])), len(lines))
            place = hint[0] + 1 if hint and hint[0] < limit else end   # unter das auskommentierte Beispiel
            lines.insert(place, "%s = %s" % (key, value))


def raw(text):
    """{abschnitt: {schlüssel: text}}"""
    parser = configparser.ConfigParser(interpolation=None)
    try:
        parser.read_string(text.lstrip("\ufeff"))
    except configparser.Error as e:   # nicht durchreichen, in der Meldung stünde die ganze Zeile
        raise ConfigError("Konfiguration nicht lesbar: %s" % _trouble(e)) from None
    return {name: dict(parser[name]) for name in parser.sections()}


def edit(path, changes):
    """changes: {abschnitt: {schlüssel: text, None entfernt ihn}, None für den ganzen Abschnitt oder sein neuer Name}

    Ersetzt wird die Datei erst, wenn die neue Fassung genau das Gewünschte enthält und gültig ist, und in einem
    Schritt: Niemand liest je eine halbe."""
    path = os.path.realpath(path)
    try:
        with open(path, encoding="utf-8", newline="") as f:
            text = f.read()
        end = "\r\n" if "\r\n" in text else "\n"
        lines, wanted = text.replace("\r\n", "\n").split("\n"), raw(text)
        for section, values in changes.items():
            if re.search(r"[\[\]\x00-\x1f\x7f]", section + values if isinstance(values, str) else section):
                raise ConfigError("Eckige Klammern und Steuerzeichen gehen in einer Bezeichnung nicht")
            if isinstance(values, str):
                if section not in wanted or values in wanted:
                    raise ConfigError("Das lässt sich nicht automatisch eintragen, bitte in der Datei selbst ändern: %s" % path)
                _change(lines, section, values)
                wanted[values] = wanted.pop(section)
                continue
            for value in (values or {}).values():
                if value is not None and (value != value.strip() or re.search(r"[\x00-\x1f\x7f]", value)):
                    raise ConfigError("Leerzeichen am Rand und Steuerzeichen gehen in der Konfiguration nicht")
            _change(lines, section, values)
            if values is None:
                wanted.pop(section, None)
            else:
                wanted.setdefault(section, {}).update(values)
                wanted[section] = {k: v for k, v in wanted[section].items() if v is not None}
        text = "\n".join(lines).rstrip("\n") + "\n"
        if raw(text) != wanted:
            raise ConfigError("Das lässt sich nicht automatisch eintragen, bitte in der Datei selbst ändern: %s" % path)
        fd, temp = tempfile.mkstemp(prefix=".config-", dir=os.path.dirname(path))
        try:
            with open(fd, "w", encoding="utf-8", newline="") as f:
                f.write(text.replace("\n", end))
                f.flush()
                os.fsync(f.fileno())
            cfg = load(temp)
            os.chmod(temp, os.stat(path).st_mode & (0o700 if _has_password(cfg) else 0o777))
            os.replace(temp, path)
        except BaseException:
            os.unlink(temp)
            raise
        return cfg
    except (OSError, UnicodeError, configparser.Error) as e:
        raise ConfigError("Konfiguration nicht änderbar: %s" % _trouble(e)) from None
