"""Zerlegt eine Mail in Merkmale ("Tokens"), mit denen der Klassifikator rechnet.

Es gibt keine von Hand gewichteten Regeln. Auffälligkeiten (fehlgeschlagenes DMARC,
versteckter Text, abweichendes Reply-To ...) werden zu Tokens, und wie verdächtig sie
sind, lernt der Filter aus den eigenen Mails.

Der HTML-Teil ist absichtlich selbst geschrieben: Tokens müssen auf dem NAS (Python 3.8)
und der Workstation (neueres Python) gleich ausfallen, und alle Muster müssen auch bei
böswillig gebauten Mails in linearer Zeit fertig werden.
"""

import base64
import codecs
import hashlib
import html
import re
import unicodedata
from email.header import decode_header
from email.feedparser import FeedParser
from email.parser import Parser
from email.policy import compat32

# Erhöhen, sobald sich die erzeugten Tokens ändern: der Speicher lernt dann neu.
VERSION = 13
MAX_BYTES = 200_000   # so viel wird pro Mail geladen, große Anhänge bleiben auf dem Server
MAX_TEXT = 40_000     # so viele Zeichen Text werden ausgewertet
MAX_SOURCE = 150_000  # so viel HTML-Quelltext wird auf seine Machart angesehen
MAX_FIELDS = 64       # so viele ungewöhnliche Kopfzeilen, mehr hat keine echte Mail
MAX_WORDS, MAX_KIND = 2000, 300   # so viele Wörter und so viele Merkmale jeder anderen Art: Sonst sprengt eine Handvoll
                                  # böswilliger Mails den Speicher. Echte haben fast immer unter 1000 zusammen
EMPTY = "body:empty"  # Merkmal einer Mail ohne Text, Anhang und Links

_WORD = re.compile(r"[^\W_][\w'’-]*")
# Die drei beginnen mit einer Zeichenauswahl und prüfen erst danach zurück, was davor steht. Das liest sich
# umständlicher als \b am Anfang, ist aber mehrfach schneller, weil Python dann direkt zu diesen Zeichen springt.
_URL = re.compile(r"[hHwW](?<!\w[hHwW])(?:(?<=[hH])[tT][tT][pP][sS\u017f]?://|(?<=[wW])[wW][wW]\.)"
                  r"([^\s/\"'<>()?#,;]{1,255})")
_AMOUNT = re.compile(r"([$€£\d])(?:(?<=\d)\s?([$€£%])|(?<=[$€£])\s?\d)")
_BTC = re.compile(r"[b13](?<!\w[b13])(?:(?<=b)c1[a-z0-9]{25,60}|(?<=[13])[a-km-zA-HJ-NP-Z1-9]{25,34})\b")
_ADDR = re.compile(r"[^\s<>\"',;:()\[\]@]{1,64}@[^\s<>\"',;:()\[\]@]{1,253}")
_ANGLE = re.compile(r"<\s*([^\s<>@]{1,64}@[^\s<>@]{1,253})\s*>")
_DOMAIN_TEXT = re.compile(r"\b((?:[a-z0-9-]{1,63}\.){1,5}[a-z]{2,18})\b", re.I)
_IPV4 = re.compile(r"(?<![\d.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\d.])")
_ZERO_WIDTH = re.compile("[\u00ad\u200b-\u200f\u2060-\u2064\ufeff]")
# Alles, was keine Mail anzeigt. Zwischen die Buchstaben gestreut, machte es aus jedem Wort ein unbekanntes.
_INVISIBLE = re.compile("[\u00ad\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f"
                        "\ufeff\uffa0\U000e0000-\U000e0fff]")
_PIECE = re.compile(r"""\\.|[\\"()]|[^\\"()]+""", re.S)
_GAP = "; \t\r\n"
# Hier begänne eine neue Angabe. "(client-ip=1.2.3.4; helo=mx.firma.de)" ist dagegen ein üblicher Kommentar.
_SWALLOWED = re.compile(r";\s*[\w-]+(?:/\d+)?\s*=\s*(?:none|pass|fail|softfail|hardfail|neutral|policy|temperror|permerror)\b"
                        r"|\s(?:header|smtp)\.[\w-]+\s*=", re.I)
_RESULT = re.compile(r";\s*[\w-]+(?:/\d+)?\s*=\s*[a-z]+\Z", re.I)
_ODD = re.compile(r"[^\S \t\r\n]|[\x00-\x08\x0e-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]")   # fast wie ein Leerzeichen

_COMMENT_END = re.compile(r"--!?>")
_TAG = re.compile(r"<(/?)([a-zA-Z][a-zA-Z0-9:]{0,20})([^<>]*)>|<[!?][^<>]*>")
_ATTR = re.compile(r"([a-zA-Z-]{1,30})\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s\"'>]+))")
_FOLD = re.compile(r"[\r\n]+[ \t]*")
_MAYBE_HIDDEN = ("display:none", "visibility:hidden", "size:0", "size:.", "size:1p", "height:0", "height:.", "width:0", "width:.", "opacity:0", "opacity:.", "transparent", ":-", "/*")
_NOTHING = r"(?:0(?![.\d])|0?\.\d+p[xt])"   # null oder weniger als ein Punkt
_HIDDEN = re.compile(r"display:none|visibility:hidden|font-size:1p[xt]|(?:font-size|max-height):" + _NOTHING + r"|opacity:(?:0(?![.\d])|0?\.0)|(?<![\w-])color:transparent"
                     r"|(?:left|top|text-indent):-\d{4}", re.I)
_FLAT = re.compile(r"(?<![\w-])(?:height|width):" + _NOTHING, re.I)
_HIDDEN_FLAG = re.compile(r"(?:^|\s)hidden(?=[\s/=]|$)")
_QUOTED = re.compile(r"\"[^\"]*\"|'[^']*'")
_SHOWN = re.compile(r"display:(?!none)|visibility:visible")
_ONE_NAME = re.compile(r"(?:[a-z][a-z0-9]*)?([.#][\w-]+)", re.I)
_AUTOCLOSE = frozenset("p li td th tr dt dd".split())
_VOID = frozenset("area base br col embed hr img input link meta source track wbr".split())
_INLINE = frozenset("a abbr b big code em font i s small span strike strong sub sup tt u wbr".split())
_SKIP = frozenset("style script title head".split())
# Wo beim Lesen eine neue Zeile beginnt. \1 steht für einen Kasten: Zehn ineinander ergeben trotzdem nur eine neue Zeile
_BREAKS = dict({name: "\1" for name in "div tr dt dd table".split()}, br="\n", li="\1• ", **{name: "\n\n" for name in "p h1 h2 h3 h4 h5 h6 ul ol blockquote pre hr".split()})
_CONTROL = re.compile("[\x00-\x08\x0e-\x1f\x7f-\x9f]")
_LONG_LINK = re.compile(r"(https?://[^\s/<>\"]{1,255}/)[^\s<>\"]{40,}", re.I)

_NOT_BASE64 = bytes(set(range(256)) - set(b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/="))
_SECOND_LEVEL = frozenset("ac co com edu gov ne net or org".split())
_SHARED = frozenset("""me.uk ltd.uk plc.uk sch.uk priv.at gv.at com.de co.com de.com eu.com uk.com us.com br.com cn.com gb.com
                       gr.com hu.com jpn.com kr.com no.com qc.com ru.com sa.com se.com za.com uk.net gb.net se.net jp.net
                       hu.net in.net us.org ae.org onmicrosoft.com myshopify.com asso.fr info.pl nhs.uk id.au gen.nz
                       """.split())   # sehen aus wie Firmen, sind aber Endungen
# Urteile, die der Anbieter in die Kopfzeilen schreibt (X-Spam-Flag, X-Spamd-Bar, X-SPF-Fail ...).
# Wie sie heißen und was sie taugen, ist überall anders: das lernt der Filter selbst.
_VERDICT_HEADER = re.compile(r"x-(?!.*(?:report|microsoft|exchange)).*(?:spam|spf|dkim|dmarc|virus|abuse|ui-filter)")
_COMMON_HEADERS = frozenset(
    "from to cc bcc subject date message-id received return-path delivered-to mime-version content-type "
    "content-transfer-encoding reply-to dkim-signature authentication-results list-id list-unsubscribe".split())


_HEAD_END = re.compile(r"\n\r?\n")
_CLEAN_HEAD = re.compile(r"(?:(?:[!-9;-~]+:|[ \t])[^\r\n]*\r?\n)*")
_FIELD = re.compile(r"([!-9;-~]+)[ \t]*:")


def _mend(text):
    """Server und Mailprogramme lesen den Kopf bis zur ersten Leerzeile, auch wenn dort „Name : Wert“ steht (RFC 5322, 4.5),
    ein Umlaut im Namen oder eine Zeile ohne Doppelpunkt. Pythons Parser hört an so einer Stelle auf: Alles danach, auch
    Absender und Betreff, bekäme der Filter nicht zu sehen."""
    if text.startswith(("\n", "\r\n")):
        return text
    end = _HEAD_END.search(text)
    head, rest = (text[:end.start() + 1], text[end.start() + 1:]) if end else (text, "")
    if _CLEAN_HEAD.fullmatch(head):
        return text
    fields, lost, good = [], [], False
    for line in head.replace("\r\n", "\n").replace("\r", " ").split("\n"):
        field = _FIELD.match(line)
        if field:
            line = field.group(1) + line[field.end() - 1:]
        if line[:1] not in (" ", "\t"):   # sonst gehört sie zur Zeile davor
            good = bool(field) or not fields and line.startswith("From ")   # so beginnen Mails aus mbox-Dateien
        (fields if good else lost).append(line)
    return "\n".join(fields) + "\n" + (rest or "\n" + "\n".join(lost))   # ganz ohne Leerzeile ist der Rest wohl der Text


def parse(raw, headers_only=False):
    try:
        text = _mend(raw.decode("ascii", "surrogateescape"))
        if headers_only:
            return Parser(policy=compat32).parsestr(text, headersonly=True)
        # Dasselbe wie Parser, nur ohne den Umweg über viele kleine Häppchen.
        parser = FeedParser(policy=compat32)
        parser.feed(text)
        return parser.close()
    except Exception:   # kaputte MIME-Parameter, endlose Verschachtelung
        return Parser(policy=compat32).parsestr(_mend(raw.decode("ascii", "surrogateescape")), headersonly=True)


# --- Kopfzeilen -------------------------------------------------------------

def _text(value):
    """Rohe Kopfzeile -> str, auch wenn dort verbotenerweise 8-Bit-Zeichen stehen."""
    if isinstance(value, str) and value.isascii():
        return value
    data = value.encode("ascii", "surrogateescape") if isinstance(value, str) else bytes(value)
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("latin-1")


def _storable(text):
    return text.encode("utf-8", "replace").decode("utf-8")


def raw_headers(msg, name):
    """Alle Werte einer Kopfzeile. Das Verzeichnis wird beim ersten Zugriff angelegt und an der Mail gemerkt."""
    index = getattr(msg, "header_index", None)
    if index is None:
        index = msg.header_index = {}
        for key, value in msg.raw_items():
            try:
                value = _text(value)
            except UnicodeEncodeError:
                value = _storable(str(value))
            if "\n" in value or "\r" in value:
                value = _FOLD.sub(" ", value)
            index.setdefault(key.lower(), []).append(value.strip())
    return index.get(name, [])


def header(msg, name):
    values = raw_headers(msg, name)
    return values[0] if values else ""


def decoded(value):
    """Löst =?utf-8?B?...?= auf; kaputte Kodierungen bleiben als Rohtext stehen."""
    if "=?" not in value:
        return value
    try:
        out = []
        for part, charset in decode_header(value):
            out.append(part if isinstance(part, str) else _decode_bytes(part, charset))
        return "".join(out)
    except Exception:  # decode_header wirft je nach Python-Version Verschiedenes
        return value


def _is_text_codec(name):
    try:
        info = codecs.lookup(name)
    except (LookupError, ValueError):
        return False
    return getattr(info, "_is_text_encoding", True) and info.name not in ("punycode", "idna", "undefined")


def _decode_bytes(data, charset):
    """Angegebener Zeichensatz, sonst UTF-8, sonst Latin-1.

    Beschädigte oder am Ladelimit abgeschnittene Texte behalten ihren Zeichensatz, solange
    mehr Zeichen gelingen als misslingen; eine falsche Angabe fällt dabei durch.
    """
    candidates = [c for c in (charset, "utf-8") if c and _is_text_codec(c)]
    for candidate in candidates:
        try:
            return codecs.getincrementaldecoder(candidate)("strict").decode(data)
        except (LookupError, UnicodeError, ValueError, TypeError, AttributeError):
            pass
    for candidate in candidates:
        try:
            text = data.decode(candidate, "replace")
        except (LookupError, UnicodeError, ValueError):
            continue
        broken = text.count("\ufffd")
        if sum(c > "\x7f" for c in text) > 2 * broken:
            return text.replace("\ufffd", " ")
    return data.decode("latin-1")


def addresses(value):
    if "@" not in value:
        return []
    return [a.lower().rstrip(".") for piece in value.split() if "@" in piece for a in _ADDR.findall(piece)]


def _without_remarks(value):
    """Ohne Texte in Anführungszeichen und Kommentare (RFC 5322); unverändert, wenn sie nicht aufgehen."""
    out, quoted, depth = [], False, 0
    for piece in _PIECE.findall(value):
        if piece == '"' and not depth:
            quoted = not quoted
        elif quoted:
            continue
        elif piece == "(":
            depth += 1
        elif piece == ")" and depth:
            depth -= 1
        elif not depth:
            out.append(piece)
    return value if quoted or depth else "".join(out)


def _authors(value):
    """(Adressen, die in dieser From-Zeile als Absender infrage kommen, ob es genau eine ist)"""
    found, clear = [], True
    for part in _without_remarks(value).split(","):
        here = [a.lower().rstrip(".") for a in _ANGLE.findall(part)]
        if here:
            clear = clear and part.count("<") == 1 and "@" not in part.rpartition(">")[2]
        elif "@" in part:   # nur allein stehend ist sie eindeutig: "k@firma.de <x @evil.de>" stammt von evil.de
            here = addresses(part)
            clear = clear and part.strip().lower().rstrip(".") == "".join(here)
        found += here
    return found, clear and len(set(found)) < 2


def sender(msg):
    """(Anzeigename, Adresse). Die Adresse wird vor dem Dekodieren gelesen, damit ein
    kodierter Anzeigename keine fremde Adresse unterschieben kann."""
    value = header(msg, "from")
    found = _authors(value)[0]
    if not found:
        return "", ""
    name = ""
    for m in _ANGLE.finditer(value):
        if m.group(1).lower().rstrip(".") == found[0]:
            name = value[:m.start()]
    return decoded(name.strip().strip('"')).strip().strip('"'), found[0]


def recipients(msg):
    """Adressen aus To, Cc und Bcc. Was im Anzeigenamen steht, zählt nicht."""
    return {a for field in ("to", "cc", "bcc") for value in raw_headers(msg, field) for a in _authors(value)[0]}


def ambiguous_sender(msg):
    """Mehrere From-Zeilen oder Adressen: jedes Programm könnte einen anderen Absender lesen."""
    values = raw_headers(msg, "from")
    return len(values) > 1 or not _authors(header(msg, "from"))[1]


def subject(msg):
    return _storable(decoded(header(msg, "subject")))


# Betreffwörter, bei denen eine Mail lieber im Posteingang bleibt, auch wenn man sie abbestellen könnte: Shops, Banken und
# Vereine verschicken Rechnungen, Termine und Codes oft über denselben Weg wie ihre Werbung.
_BUSINESS = re.compile(
    r"rechnung|bestell|versand|versend|liefer|zustell|paket|sendung|quittung|beleg|zahlung|bezahl|buchung|reservier|termin|passw|bestätig|sicherheit|"
    r"anmeld|konto\b|vertrag|kündig|mahnung|erstatt|rücksend|verläng|läuft .{0,80}\bab\b|einladung|erinnerung|nachricht|ticket|"
    r"invoice|receipt|payment|shipp|shipment|deliver|booking|reservation|appointment|confirm|verif|security|\b(sign|log)[ -]?in\b|account|contract|refund|"
    r"renew|expir|remind|invitation|message|purchase|\b(order|codes?|statement|terms|privacy)\b|"
    r"factura|pedido|envío|entrega|paquete|recibo|\bpagos?\b|reserva|\bcita\b|contraseña|c[óo]digo|seguridad|cuenta|contrato|reembolso|recordatorio|"
    r"invitación|mensaje|facture|commande|livraison|expédi|colis|\breçu\b|paiement|réservation|rendez-vous|mot de passe|vérifi|sécurité|connexion|"
    r"\bcompte\b|contrat|rembours|rappel|fatura|nota fiscal|\benvio\b|pacote|pagamento|\bsenha\b|segurança|\bconta\b|lembrete|convite|mensagem", re.I)


# Und worum es einem Betrüger gehen könnte, der sein Opfer mit Mails überschüttet (flood.py)
_PRECIOUS = re.compile(
    r"rechnung|bestellung|auftrag|zahlung|überweis|abbuch|lastschrift|kreditkarte|kontoauszug|passwor[dt]|sicherheit|warnung|\bbank|"
    r"\border\b|invoice|payment|purchase|transaction|transfer|credit card|security|alert|"
    r"factura|pedido|\bpago|transferencia|tarjeta|contraseña|seguridad|facture|commande|paiement|virement|\bcarte\b|mot de passe|sécurité|"
    r"fatura|pagamento|transferência|cartão|\bsenha\b|segurança", re.I)
_ENOUGH = 500   # Zeichen eines Betreffs. Länger ist keiner, der gelesen werden will


def precious(title):
    return bool(_PRECIOUS.search(title[:_ENOUGH]))


def personal(msg):
    """Antwort, Vorgang, Beleg oder Termin: gehört in den Posteingang, egal von wem"""
    title = subject(msg)
    if header(msg, "in-reply-to") or header(msg, "references") or _BUSINESS.search(title[:_ENOUGH]) or precious(title):
        return True
    for part in msg.walk():
        try:
            name = decoded(part.get_filename() or "").lower()
        except Exception:
            name = ""
        if part.get_content_type() in ("text/calendar", "application/pdf") or name.endswith((".pdf", ".ics", ".xml")):
            return True
    return False


def newsletter(msg):
    """Lässt sich abbestellen und ist weder Vorgang noch Diskussion: Werbung und Rundbriefe, gewollte wie ungewollte"""
    return bool(header(msg, "list-unsubscribe")) and not header(msg, "list-post") and not header(msg, "auto-submitted").lower().startswith("auto") and not personal(msg)


def domain_of(address):
    return address.rpartition("@")[2]


def base_domain(host):
    """Näherung an die registrierte Domain, ohne Public-Suffix-Liste. Umlaute in der Schreibweise xn--..."""
    host = host.lower().strip(".")
    if not host.isascii():
        try:
            host = host.encode("utf-8", "surrogateescape").decode("utf-8").encode("idna").decode("ascii")
        except UnicodeError:
            pass
    labels = host.split(".")
    keep = 3 if len(labels) > 2 and (len(labels[-1]) == 2 and labels[-2] in _SECOND_LEVEL
                                     or ".".join(labels[-2:]) in _SHARED) else 2
    return ".".join(labels[-keep:])


_ALIKE = str.maketrans("01i53", "ollse", "-")
_FOREIGN = str.maketrans("аеорсухіѕјԁһӏοανερικτυ", "aeopcyxisjdhloavepiktu")   # kyrillisch und griechisch, sieht aber aus wie das hier


def _glance(label):
    """Wie ein Name auf den ersten Blick aussieht: rnueller und mue11er sind dann dasselbe wie mueller"""
    if label.startswith("xn--"):
        try:
            label = label.encode("ascii").decode("idna")
        except UnicodeError:
            pass
    if not label.isascii():
        label = "".join(c for c in unicodedata.normalize("NFKD", label) if not unicodedata.combining(c)).lower().translate(_FOREIGN)
    return label.replace("rn", "m").replace("vv", "w").replace("cl", "d").translate(_ALIKE)


def _one_typo(a, b):
    """Ein Zeichen zu viel, zu wenig oder anders, oder zwei Nachbarn vertauscht"""
    if abs(len(a) - len(b)) > 1:
        return False
    i = next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
    return a[i + 1:] == b[i + 1:] or a[i:] == b[i + 1:] or a[i + 1:] == b[i:] or (a[i:i + 2] == b[i:i + 2][::-1] and a[i + 2:] == b[i + 2:])


def lookalike(host, known):
    """Welcher dieser Domains will die fremde zum Verwechseln ähnlich sehen? -> "" für keine

    Dieselbe Firma mit anderer Endung zählt nicht, ebenso wenig ein bekannter Name mit Zusatz: Beides ist bei echter
    Post üblich. Unter tausend erwünschten Domains fand sich so ein einziges Paar, das nur zufällig ähnlich ist.
    """
    domain = base_domain(host)
    label, front = domain.partition(".")[0], "." + host.lower()[:-len(domain)]
    if domain in known or len(label) < 4:
        return ""
    glance = _glance(label)
    for other in sorted(known):
        name = other.partition(".")[0]
        if name != label and len(name) >= 4 and (_glance(name) == glance or min(len(name), len(label)) >= 6 and _one_typo(name, label)) \
                or len(other) > 5 and "." + other + "." in front:
            return other
    return ""


def message_key(msg):
    """Wiedererkennung derselben Mail in anderen Ordnern und auf anderen Maschinen."""
    parts = [header(msg, h) for h in ("message-id", "date", "from", "subject")]
    return hashlib.sha1("\n".join(parts).encode("utf-8", "replace")).hexdigest()


def _bare_results(value):
    """(Authentication-Results ohne Kommentare und ohne Trennzeichen in Anführungszeichen, eindeutig?)

    Selektor, HELO und Umschlagabsender darin bestimmt der Absender, und nicht jeder Server maskiert sie:
    "a; dmarc=pass "@boese.example ist eine gültige Adresse, ein Selektor kann Klammern enthalten. Deshalb gilt
    nur als eindeutig, was sich auf eine einzige Art lesen lässt: Kommentare und Anführungszeichen stehen
    für sich, gehen auf und verschlucken keine Angaben. Sonst kommt der Text unverändert zurück."""
    if _ODD.search(value):
        return value, False
    out, quoted, depth, previous = [], False, 0, " "
    pieces = _PIECE.findall(value)
    for piece, following in zip(pieces, pieces[1:] + [" "]):
        empty, before, after = piece == previous == '"', previous[-1], following[0]
        previous = piece
        if (quoted or depth) and _SWALLOWED.search(piece):
            return value, False
        if piece == '"':
            if not depth and (empty or after not in _GAP + "@>," if quoted else before not in _GAP + "=<,"):
                return value, False   # auch bei "": so sähe es aus, wenn ein Server um "..."@boese.example nochmals welche setzt
            quoted = not quoted
        elif quoted:
            if depth and piece in "()":
                return value, False   # in Kommentaren sind Anführungszeichen eigentlich gewöhnlicher Text
            piece = re.sub(r'[;()=\s"]', "_", piece)
        elif piece == "(":
            if not depth and before not in _GAP and not (before.isalpha() and _RESULT.search(out[-1][-60:])):
                return value, False   # Yahoo schreibt dmarc=pass(p=REJECT), sonst gehört davor eine Lücke
            depth += 1
        elif piece == ")":
            depth -= 1
            if depth < 0 or not depth and after not in _GAP:
                return value, False
            continue
        elif piece[0] == "\\" and not depth:
            return value, False
        if not depth:
            out.append(piece)
    return ("".join(out), True) if not quoted and not depth else (value, False)


def same_server(name, other):
    """Große Anbieter haben viele Empfangsserver: mx01.anbieter.de und mx02.anbieter.de gelten als einer."""
    return name == other or "." in other and base_domain(name) == base_domain(other)


def auth_server_of(msg):
    """Wer die oberste Authentication-Results geschrieben hat, sonst "\""""
    for value in raw_headers(msg, "authentication-results"):
        name = (_bare_results(value)[0].split(";")[0].split() or [""])[0].lower()
        return "" if "=" in name else name
    return ""


def auth_results(msg, auth_server=""):
    """Methoden aus Authentication-Results als Liste (methode, ergebnis, text) oder None.

    Nur die oberste Zeile zählt: der empfangende Server setzt seine obenauf (RFC 8601, 4.1),
    alles darunter kann der Absender selbst hineingeschrieben haben. Mit auth_server zählt sie nur, wenn sie
    von dort stammt.
    """
    out, wanted, first = None, auth_server.lower(), True
    for value in raw_headers(msg, "authentication-results"):
        bare, closed = _bare_results(value)
        server, *results = bare.split(";")
        name = (server.split() or [""])[0].lower()
        if "=" in name:   # Microsoft lässt den Namen weg und beginnt gleich mit dem ersten Ergebnis
            name, results = "", [server] + results
        top, first = first, False
        wanted = wanted or name
        if not same_server(name, wanted):
            continue
        out = out or []
        for item in results:
            m = re.match(r"\s*([a-z0-9-]{1,30})(?:/\d+)?\s*=\s*([a-z]{1,20})(.*)", item, re.I | re.S)
            # Weiter unten, oder wenn der Text nicht eindeutig ist, kann es vom Absender stammen: dann zählt
            # nur Belastendes.
            if m and (top and closed or m.group(2).lower() in ("fail", "softfail")):
                out.append((m.group(1).lower(), m.group(2).lower(), m.group(3).lower()))
    return out


def _aligned(text, prop, from_domain):
    """Nennt die Angabe prop die Domain des Absenders? In "x@bank.de"@boese.example zählt der letzte Teil."""
    found = re.findall(r"(?<!\S)" + prop + r"\s*=\s*([^\s;]+)", text)
    return bool(found) and bool(from_domain) and \
        all(base_domain(domain_of(value).strip('<>"')) == base_domain(from_domain) for value in found)


def auth_verdict(msg, auth_server=""):
    """'pass', 'fail' oder 'none': gehört die Absenderadresse nachweislich zum Absender?"""
    if ambiguous_sender(msg):
        return "fail"
    results = auth_results(msg, auth_server)
    if not results:
        return "none"
    from_domain = domain_of(sender(msg)[1])
    dmarc = [(result, text) for method, result, text in results if method == "dmarc"]
    if any(result == "fail" for result, _ in dmarc):
        return "fail"
    named = [(result, text) for result, text in dmarc if "header.from" in text]
    if not all(_aligned(text, r"header\.from", from_domain) for _, text in named):
        return "fail"   # der Server hat einen anderen Absender geprüft als den, der hier gelesen wird
    if named and all(result == "pass" for result, _ in dmarc):   # ein Server urteilt nur einmal
        return "pass"
    bad = False
    for method, result, text in results:
        if method == "dkim" and result == "pass" and _aligned(text, r"header\.[di]", from_domain):
            return "pass"
        if method == "spf":
            if result == "pass" and _aligned(text, r"smtp\.mailfrom", from_domain):
                return "pass"
            bad = bad or result in ("fail", "softfail")
    return "fail" if bad else "none"


def _verdict_token(field, value):
    """"X-Spamd-Bar: ++++++" -> "x-spamd-bar:+2": Stufen statt Einzelwerte, sonst wiederholt sich nichts."""
    value = value.strip().lower()
    if re.fullmatch(r"([-+*/])\1*", value):
        value = "%s%d" % (value[0], min(len(value) // 3, 8))
    elif re.fullmatch(r"-?[0-9]{1,6}(?:\.[0-9]{1,6})?", value):
        value = "score%d" % max(-9, min(9, int(float(value)) // 3))
    elif len(value) < 60:
        value = re.sub(r"[0-9]+", "#", value)[:30]
    else:
        value = re.split(r"[\s,;:]", value, maxsplit=1)[0][:20]
    return "%s:%s" % (field, value)


def _shape(text, length):
    """Bauart einer Kennung: "20261224.AbC" -> "9.AaA". Versandprogramme verraten sich dadurch."""
    text = re.sub(r"[a-z]+", "a", re.sub(r"[A-Z]+", "A", re.sub(r"[0-9]+", "9", text[:200])))
    return re.sub(r"(.)\1+", r"\1", text)[:length]


def _origin_tokens(msg, address):
    """Woher und womit verschickt wurde."""
    add = set()
    fields = [f for f in {key.lower() for key in msg.keys()} - _COMMON_HEADERS if len(f) < 40]
    if len(fields) > MAX_FIELDS:   # sonst bläht eine einzige Mail die Datenbank mit Erfundenem auf
        fields = sorted(fields, key=lambda f: (not _VERDICT_HEADER.match(f), f))[:MAX_FIELDS]
    for field in fields:
        add.add("hdr:" + field)
        if _VERDICT_HEADER.match(field):
            add.add(_verdict_token(field, header(msg, field)))
    received = raw_headers(msg, "received")
    add.add("hops:%d" % min(len(received), 9))
    for value in received[:5]:
        source = value.split(" by ", 1)[0]
        add.update("relay:" + base_domain(host) for host in _DOMAIN_TEXT.findall(source)[:4])
        if "unknown" in source.lower():
            add.add("relay:unknown")
        for m in _IPV4.finditer(source):
            octets = [int(x) for x in m.groups()]
            if max(octets) > 255 or octets[0] in (0, 10, 127) or octets[:2] == [192, 168] \
                    or (octets[0] == 172 and 16 <= octets[1] <= 31) \
                    or (octets[0] == 100 and 64 <= octets[1] <= 127):
                continue
            add.add("ip:%d.%d.%d" % tuple(octets[:3]))
            add.add("ip:%d.%d" % tuple(octets[:2]))
    add.add("mid:form:" + _shape(header(msg, "message-id").strip("<> ").split("@")[0], 24))
    zone = re.search(r"([+-][0-9]{4})\s*(?:\(|$)", header(msg, "date"))
    add.add("date:zone:" + (zone.group(1) if zone else "none"))
    kind = header(msg, "content-type")
    add.add("mime:" + re.split(r"[\s;]", kind.lower() or "none", maxsplit=1)[0][:40])
    boundary = re.search(r"boundary\s*=\s*\"?([^\";\s]{1,80})", kind, re.I)
    if boundary:
        add.add("mime:form:" + _shape(boundary.group(1).lower(), 16))
    if address:
        local, _, host = address.rpartition("@")
        add.add("from:tld:" + host.rpartition(".")[2])
        add.add("from:local:" + re.sub(r"[0-9]+", "#", local)[:24])
        add.add("from:labels:%d" % min(host.count(".") + 1, 5))
    return add


def _header_tokens(msg, auth_server):
    add = set()
    name, address = sender(msg)
    from_base = base_domain(domain_of(address)) if address else ""
    verdict = auth_verdict(msg, auth_server)
    if address:   # was in seinem Namen gefälscht wurde, wird keinem Absender angerechnet
        kind = "forged:" if verdict == "fail" else "from:"
        add.add(kind + address)
        add.add(kind + "@" + from_base)
    else:
        add.add("from:missing")
    names = _words(name)
    add.update("name:" + word for word in names)
    if _mixed(names):
        add.add("name:!mixed-script")
    shown = addresses(name)
    if shown and base_domain(domain_of(shown[-1])) != from_base:
        add.add("name:!other-address")   # mit "!" beginnt kein Wort, ein Name kann es also nicht vortäuschen

    title = subject(msg)
    words = _words(title)
    add.update("s:" + w for w in words)
    add.update("s2:%s_%s" % pair for pair in zip(words, words[1:]))
    if _mixed(words):
        add.add("s:!mixed-script")
    if not title.strip():
        add.add("s:!empty")
    letters = [c for c in title if c.isalpha()]
    if len(letters) > 8 and sum(c.isupper() for c in letters) > 0.7 * len(letters):
        add.add("s:!caps")
    # Der feste Bereich, weil ältere Python-Versionen neue Emojis noch nicht kennen.
    if any(0x1F000 <= ord(c) < 0x1FC00 or unicodedata.category(c) == "So" for c in title):
        add.add("s:!symbol")

    for field, label in (("reply-to", "replyto"), ("return-path", "rpath")):
        found = addresses(header(msg, field))
        if found:
            base = base_domain(domain_of(found[0]))
            add.add("%s:%s" % (label, "same" if base == from_base else "other"))
            if base != from_base:
                add.add("%s:@%s" % (label, base))
    to = addresses(" , ".join(raw_headers(msg, "to") + raw_headers(msg, "cc")))
    add.add("to:%s" % ("none" if not to else "1" if len(to) == 1 else "few" if len(to) < 10 else "many"))
    add.update("to:" + a for a in to[:10])

    results = auth_results(msg, auth_server)
    if results is None:
        add.add("auth:missing")
    for method, result, _ in results or ():
        if method in ("spf", "dkim", "dmarc"):
            add.add("auth:%s=%s" % (method, result))
    add.add("auth:" + verdict)

    listid = header(msg, "list-id")
    if listid:
        found = _DOMAIN_TEXT.findall(listid)
        add.add("list:" + (found[-1].lower() if found else "other"))
    if header(msg, "list-unsubscribe"):
        add.add("hdr:list-unsubscribe")
    mailer = header(msg, "x-mailer") or header(msg, "user-agent")
    if mailer:
        add.add("mailer:" + (_words(mailer) or ["?"])[0])
    mid = header(msg, "message-id")
    mid_host = mid.rpartition("@")[2].strip("<> ").lower()
    add.add("mid:missing" if not mid else
            "mid:same" if from_base and base_domain(mid_host) == from_base else "mid:other")
    if not header(msg, "date"):
        add.add("date:missing")
    return add | _origin_tokens(msg, address)


def home(tokens):
    """Die Domain, von der eine Mail kommt"""
    return next((t.partition("@")[2] for t in tokens if t.startswith(("from:@", "forged:@"))), "")


def unconfirmed(tokens, known, homes):
    """Was der Filter aus einem eigenen Fund lernt, dem bloß niemand widersprochen hat: nichts gegen den Absender, und Neues erst,
    wenn es ihm schon anderswo begegnet ist (known) oder in eigenen Funden von einer zweiten Domain. homes: {merkmal: Domain, von
    der er es zuerst hatte}, wird hier ergänzt. Sonst schaukelt sich ein Irrtum auf, den im Urlaub niemand bemerkt: An echter Post
    nachgestellt, landeten nach zwei solchen 68 von 100 weiteren Mails desselben Absenders im Spamordner, so sind es 17."""
    here, kept = home(tokens), set()
    for token in tokens:
        if token.startswith(("from:@", "replyto:@", "rpath:@")) or token.startswith("from:") and "@" in token:
            continue
        if token[0] == "+" or token in known or here and homes.setdefault(token, here) != here:
            kept.add(token)
    return kept


# --- Inhalt -----------------------------------------------------------------

def _mixed(words):
    """Steht mitten in lateinischer Schrift ein kyrillisches oder griechisches Zeichen, das genauso aussieht?"""
    for word in words:
        if not word.isascii() and any("a" <= c <= "z" for c in word) \
                and {unicodedata.name(c, "?").split()[0] for c in word if ord(c) > 127 and c.isalpha()} & {"CYRILLIC", "GREEK"}:
            return True
    return False


def _words(text, unique=False):
    """Wörter in ihrer Reihenfolge; unique: jedes nur einmal, dafür ungeordnet und schneller."""
    if not text.isascii():
        text = unicodedata.normalize("NFKC", _INVISIBLE.sub("", text))
    out, found = [], _WORD.findall(text.casefold())
    for word in set(found) if unique else found:
        word = word.rstrip("'’-")
        if len(word) > 30:
            out.append("long:%s:%d" % (word[0], min(len(word) // 10, 20) * 10))
        elif len(word) >= 3 and not word.isdigit():
            out.append(word)
    return out


def _url_tokens(host, prefix="url"):
    host = host.lower().rpartition("@")[2]
    name, _, port = host.partition(":")
    name = name.strip(".")
    if not name:
        return
    if _IPV4.fullmatch(name):
        yield prefix + ":!ip-address"
        return
    base = base_domain(name)
    yield "%s:%s" % (prefix, base)
    yield "%s:tld:%s" % (prefix, base.rpartition(".")[2])
    if name != base:
        yield "%s:%s" % (prefix, name[-80:])
    if "xn--" in name:
        yield prefix + ":!punycode"
    if port and port not in ("80", "443"):
        yield prefix + ":!port"


def _unescape(text):
    if "&" not in text:
        return text
    if "&#" in text:
        text = re.sub(r"(&#[xX]?)0+(?=[0-9a-fA-F])", r"\1", text)
        text = re.sub(r"&#(?:[0-9]{8,}|[xX][0-9a-fA-F]{8,});?", "\ufffd", text)
    return html.unescape(text)


def _attributes(attrs):
    return {k.lower(): a or b or c for k, a, b, c in _ATTR.findall(attrs)}


def _value(values, name):
    return _unescape(values.get(name, "")).replace("\t", "").replace("\r", "").replace("\n", "")


def _uncommented(css):
    out, pos = [], 0
    while True:   # von Hand: Ein Muster bräuchte bei zehntausend Anfängen ohne Ende ewig
        start = css.find("/*", pos)
        if start < 0:
            return "".join(out) + css[pos:]
        out.append(css[pos:start])
        pos = css.find("*/", start + 2) + 2
        if pos < 2:
            return "".join(out)


def _styles(source):
    """[(Attribute, Regeln)] aller <style>"""
    lower, pos, out = source.lower(), 0, []
    while True:
        start = lower.find("<style", pos)
        opened, end = lower.find(">", start), lower.find("</style", start)
        if start < 0 or opened < 0 or end < 0:
            return out
        out.append((lower[start + 6:opened], source[opened + 1:end]))
        pos = end


def _hiding_names(source):
    """{".klasse", "#kennung"}, die ein <style> überall unsichtbar macht. Zeigt eine andere Regel dasselbe doch, etwa auf dem Handy
    oder beim Drucken, gilt es als sichtbar: Text, den jemand sieht, darf hier nicht verschwinden."""
    hiding, showing = set(), set()
    for attrs, css in _styles(source):
        outer, rule = int("media" in attrs), ""
        parts = re.split(r"([{}])", _uncommented(css))
        for text, brace in zip(parts[::2], parts[1::2]):
            if brace == "{":
                outer += bool(rule)   # ein @media um die eigentliche Regel
                rule = text.strip() or "?"
            elif rule:
                what = "".join(text.lower().split())
                if _SHOWN.search(what):
                    names = re.findall(r"[.#][\w-]+", rule)
                    if not names and "!important" in what:   # etwa div {display: block !important}
                        return set()
                    showing.update(names)
                elif not outer and ("display:none" in what or "visibility:hidden" in what):
                    hiding.update(m.group(1) for m in map(_ONE_NAME.fullmatch, map(str.strip, rule.split(","))) if m)
                rule = ""
            else:
                outer = max(0, outer - 1)
    return hiding - showing


def _hides(attrs, names=()):
    """Macht das style-Attribut den Inhalt unsichtbar, oder eine Klasse aus names? -> gefundene Angabe oder None

    Die Vorprüfung am rohen Text ist nur für die Geschwindigkeit da und darf nie etwas übersehen:
    bei Entities und Sonderzeichen wird deshalb immer genau nachgesehen.
    """
    lower = attrs.lower()
    if "hidden" in lower and _HIDDEN_FLAG.search(_QUOTED.sub("", lower)):
        return "hidden"
    if names and ("class" in lower or "id" in lower):
        values = _attributes(attrs)
        if not names.isdisjoint(["." + one for one in _value(values, "class").split()] + ["#" + _value(values, "id")]) and not _SHOWN.search("".join(_value(values, "style").lower().split())):
            return "class"
    if "style" not in lower:
        return None
    if attrs.isascii() and "&" not in attrs:
        packed = "".join(lower.split())
        for sign in _MAYBE_HIDDEN:
            if sign in packed:
                break
        else:
            return None
    style = re.sub(r"\s+", "", _uncommented(_value(_attributes(attrs), "style")))
    found = _HIDDEN.search(style) or "overflow:hidden" in style.lower() and _FLAT.search(style)
    return found.group().lower() if found else None


def _strip_comments(source):
    out, pos, last = [], 0, None
    while True:
        start = source.find("<!--", pos)
        if start < 0:
            out.append(source[pos:])
            return "".join(out)
        out.append(source[pos:start])
        m = _COMMENT_END.search(source, start + 4) if last is None or start < last else None
        if source.startswith((">", "->"), start + 4):
            pos = source.index(">", start) + 1
        elif m:
            pos = m.end()
        else:                # nie geschlossen: lieber zu viel lesen als alles verlieren
            pos, last = start + 4, -1


def html_to_text(source, breaks=None):
    """-> (sichtbarer Text, Tokens über Aufbau und Links). breaks: Zeilen wie im Mailprogramm, sonst steht alles hintereinander"""
    source = _strip_comments(source)
    tokens, out, hosts, harmless = set(), [], set(), set()
    skip = hidden = None
    hidden_depth = images = 0
    hidden_by_size = False
    link_host, link_text = "", []
    names = _hiding_names(source)

    def end_link():
        nonlocal link_host, link_text
        if link_host:
            shown = _DOMAIN_TEXT.search(_unescape("".join(link_text))[:300])
            if shown and base_domain(shown.group(1)) != base_domain(link_host):
                tokens.add("html:link-mismatch")
            link_host, link_text = "", []

    def link(attrs, name, prefix="url"):
        url = _URL.match(_value(_attributes(attrs), name).strip())
        if not url:
            return ""
        if (prefix, url.group(1)) not in hosts:   # Newsletter verlinken hundertmal denselben Server
            hosts.add((prefix, url.group(1)))
            tokens.update(_url_tokens(url.group(1), prefix))
        return url.group(1)

    pieces = _TAG.split(source)   # Text, "/" oder "", Name, Attribute, Text, ...
    for chunk, closing, name, attrs in zip(pieces[::4], pieces[1::4], pieces[2::4], pieces[3::4]):
        if chunk and not skip:
            if not hidden:
                out.append(re.sub(r"\s+", " ", chunk) if breaks else chunk)
                if link_host:
                    link_text.append(chunk)
            elif chunk.strip():
                tokens.add("html:hidden-text")
        if not name:
            continue
        name = name.lower()
        if skip:
            if closing and name == skip:
                skip = None
            continue
        if name in _SKIP:
            if name == "script":
                tokens.add("html:script")
            if not closing and name != "head" and not attrs.endswith("/"):
                skip = name
            continue
        if hidden:
            if not closing and hidden_by_size and re.search(r"font-size:\s*(?!0)[\d.]*[1-9a-z]", attrs, re.I):
                hidden = None    # innen wieder lesbar gross (MJML und viele Newsletter)
            if hidden in _AUTOCLOSE and not closing and name in (hidden, "div", "table"):
                hidden = None
            if name == hidden:
                hidden_depth += -1 if closing else 1
                if hidden_depth == 0:
                    hidden = None
                continue
        if not hidden and name not in _INLINE:
            out.append(breaks[name] if breaks and name in breaks and not (closing and name == "li") else " ")
            if link_host:
                link_text.append(" ")
        if closing:
            if name == "a":
                end_link()
            continue
        if not hidden and attrs not in harmless and name not in _VOID and not attrs.endswith("/"):
            sign = _hides(attrs, names)
            if sign:
                hidden, hidden_depth, hidden_by_size = name, 1, sign.startswith("font")
                continue
            harmless.add(attrs)
        if name == "a":
            end_link()
            link_host = link(attrs, "href")
        elif name == "img":
            images += 1
            link(attrs, "src", "img")
        elif name == "form":
            tokens.add("html:form")
            link(attrs, "action")
    chunk = pieces[-1]
    if chunk and not skip:
        if not hidden:
            out.append(chunk)
        elif chunk.strip():
            tokens.add("html:hidden-text")
    plain = _unescape("".join(out))
    if images and len(plain.split()) < 15:
        tokens.add("html:image-only")
    return plain, tokens


def _payload(part):
    """Dekodierter Inhalt. Base64 selbst, weil Python-Versionen beschädigtes verschieden lesen."""
    encoding = str(part.get("content-transfer-encoding", "")).strip().lower()
    if encoding != "base64":
        if encoding:
            part.replace_header("content-transfer-encoding", encoding)   # Leerzeichen dahinter stören Python
        return part.get_payload(decode=True) or b""
    data = part.get_payload().encode("ascii", "ignore").translate(None, _NOT_BASE64).split(b"=")
    data = [d[:-1] if len(d) % 4 == 1 else d for d in data]
    return b"".join(base64.b64decode(d + b"=" * (-len(d) % 4)) for d in data)


def _filename(part):
    try:
        return decoded(part.get_filename() or "")
    except Exception:
        return ""


def _charset(part):
    try:
        return str(part.get_param("charset", "") or "").strip("'\" ").lower()
    except Exception:
        return ""


def _attached(part, kind, filename):
    return bool(filename and kind not in ("text/plain", "text/html")) or "attachment" in str(part.get("content-disposition", "")).lower()


def _twins(parts):
    """Die Textfassungen, zu denen es dieselbe Mail noch einmal als HTML gibt. Die zeigt kein übliches Programm an."""
    found = set()
    for box in parts:
        if box.get_content_type() == "multipart/alternative" and box.is_multipart():
            before = []
            for part in box.get_payload():
                kinds = [p.get_content_type() for p in ([part] + part.get_payload() if part.is_multipart() else [part])]
                if kinds == ["text/plain"]:
                    before.append(id(part))
                elif "text/html" in kinds:
                    found.update(before)
    return found


def _visible(texts, twins):
    """Ohne die Textfassungen, die etwas ganz anderes sagen als das, was man sieht: Dort steht sonst gern harmloser Text,
    den nur der Filter zu lesen bekommt."""
    shown = [t for i, t in enumerate(texts) if i not in twins]
    seen, unseen = (set(_words(_URL.sub(" ", " ".join(some)), unique=True)) for some in (shown, [texts[i] for i in twins]))
    return shown if len(seen) >= 20 and len(unseen - seen) >= max(10, len(unseen) / 2) else texts


def link_domains(tokens):
    """Wohin die Links einer Mail führen, aus ihren Merkmalen"""
    return sorted({"IP" if t == "url:!ip-address" else base_domain(t[4:]) for t in tokens if t == "url:!ip-address" or t.startswith("url:") and "." in t and not t.startswith(("url:!", "url:tld:"))})


def _gap(m):
    """So viele Zeilen lässt auch ein Mailprogramm frei: eine nach einem Absatz und wo ein Kasten nur aus einem Umbruch besteht"""
    run = m.group().strip(" ")
    return "\n\n" if run.count("\n") > 1 or "\n" in run.strip("\1 ") and run[0] == run[-1] == "\1" else "\n"


def readable(msg):
    """-> (Text zum Lesen, Domains hinter den Links, Namen der Anhänge). Was man im Mailprogramm nicht sähe, fehlt auch hier: versteckter Text
    und die Textfassung einer HTML-Mail. Bilder und Links werden dafür nicht angefasst."""
    parts = list(msg.walk())
    twins, shown, spare, found, files = _twins(parts), [], [], set(), []
    for part in parts:
        kind, filename = part.get_content_type().split()[0], _filename(part)
        if part.is_multipart():
            continue
        if _attached(part, kind, filename):
            files.append(filename or kind)
        if _attached(part, kind, filename) or kind not in ("text/plain", "text/html"):
            continue
        try:
            text = _CONTROL.sub(" ", _decode_bytes(_payload(part), _charset(part).replace("\0", "")))
        except Exception:
            continue
        if kind == "text/html":
            text, tokens = html_to_text(text, _BREAKS)
            found |= tokens
        else:
            for url in _URL.finditer(text):
                found.update(_url_tokens(url.group(1)))
        (spare if id(part) in twins else shown).append(text)
    text = "\n\n".join(shown if re.search(r"[^\s\1]", _INVISIBLE.sub("", "".join(shown))) else spare)
    text = _LONG_LINK.sub(r"\1…", _INVISIBLE.sub("", text))
    text = re.sub("[ \n\1]*[\n\1][ \n\1]*", _gap, re.sub(r"[^\S\n]+", " ", text))
    return _storable(_CONTROL.sub(" ", text).strip()), link_domains(found), files


def _body_tokens(msg):
    """-> (Merkmale, Text, HTML-Quelltext)"""
    add, texts, sources = set(), [], []
    parts = list(msg.walk())
    kinds, twins, unseen = set(), _twins(parts), set()
    budget = MAX_TEXT
    for part in parts:
        kind = part.get_content_type().split()[0]
        if part.is_multipart():
            continue
        filename = _filename(part)
        if _attached(part, kind, filename):
            pieces = filename.lower().rsplit(".", 2)
            add.add("att:" + (pieces[-1][:10] if len(pieces) > 1 else "none"))
            if len(pieces) == 3 and 2 <= len(pieces[1]) <= 4 and pieces[1].isalpha():
                add.add("att:double-extension")
            add.add("att:type:" + kind[:60])
            continue
        if kind not in ("text/plain", "text/html"):
            continue
        kinds.add(kind)
        try:
            data = _payload(part)
        except Exception:
            continue
        charset = _charset(part)
        if charset not in ("", "utf-8", "us-ascii", "iso-8859-1", "iso-8859-15", "windows-1252"):
            add.add("charset:" + charset[:20])
        text = _decode_bytes(data, charset if "\0" not in charset else "")
        if kind == "text/html":
            sources.append(text[:MAX_SOURCE])
            text, extra = html_to_text(text)
            add |= extra
        texts.append(text[:budget])
        if id(part) in twins:   # zehrt nichts auf, sonst bliebe hinter einer langen die HTML-Fassung ungelesen
            unseen.add(len(texts) - 1)
            continue
        budget -= len(texts[-1])
        if budget <= 0:
            break
    if kinds == {"text/html"}:
        add.add("mime:html-only")
    elif not kinds:
        add.add("mime:no-text")

    text = "\n".join(_visible(texts, unseen) if unseen else texts)
    plain = text.isascii()
    if not plain and len(_ZERO_WIDTH.findall(text)) > 5:
        add.add("text:zero-width")
    if not plain:
        text = _INVISIBLE.sub("", text)
    add.update("text:" + c * 2 for c in "!?$€*" if c * 2 in text)
    if "€" in text or "$" in text or "%" in text or "£" in text:
        add.update("text:amount:" + (b or a) for a, b in set(_AMOUNT.findall(text)))
    if _BTC.search(text):
        add.add("text:crypto-wallet")
    hosts = set()
    without_links = _URL.sub(lambda m: hosts.add(m.group(1)) or " ", text)
    for host in hosts:
        add.update(_url_tokens(host))
    for address in addresses(text)[:50]:
        add.add("mail:@" + base_domain(domain_of(address)))
    words = set(_words(without_links, unique=True))
    if not plain and _mixed(words):
        add.add("text:mixed-script")
    add |= words
    if all(t.startswith("mime:") for t in add):
        add.add(EMPTY)
    return add, text, "".join(sources)[:MAX_SOURCE]


# --- Machart ----------------------------------------------------------------
#
# Wie eine Mail gemacht ist, unabhängig von dem, was sie sagt. Diese Merkmale beginnen mit "+" und dem Kürzel ihrer Gruppe.
# Sie stehen nur der Stützvektormaschine zur Verfügung (model.py): Die Wortstatistik nähme jedes für sich und zählte damit
# denselben Hinweis vielfach.

_STANDARD = frozenset(
    "from to cc subject date message-id mime-version content-type content-transfer-encoding reply-to sender references "
    "in-reply-to list-unsubscribe list-unsubscribe-post list-id list-help list-post precedence dkim-signature "
    "domainkey-signature x-mailer user-agent importance x-priority x-msmail-priority priority thread-index thread-topic "
    "feedback-id organization content-language accept-language auto-submitted return-path errors-to x-originating-ip "
    "x-mimeole bcc content-disposition disposition-notification-to ^ $".split())
_CLASS = re.compile(r"""\bclass\s*=\s*["']([^"']{1,80})["']""", re.I)
_COLOR = re.compile(r"#[0-9a-fA-F]{6}\b")
_FONT = re.compile(r"font-family\s*:\s*([^;\"'}]{2,40})", re.I)
_HREF = re.compile(r"""(?:href|src)\s*=\s*["']?https?://([^/"'\s>?#]+)([^"'\s>?#]*)(?:\?([^"'\s>#]*))?""", re.I)
_PHONE = re.compile(r"\+?[0-9][0-9 /()-]{8,}[0-9]")
_REPLY = re.compile(r"\s*(?:(re|aw|antw|sv|odp|res)|(fwd?|wg|tr|rv|enc)) ?(?:\[[0-9]{1,4}\])? ?:")
_LEAVE = re.compile(r"\b(?:unsubscribe|abmelden|abbestellen|austragen|opt.?out|dar[ms]e de baja|cancelar (?:la |tu |su )?suscripción|"
                    r"se désabonner|se désinscrire|désinscription|désabonnement|descadastrar|descadastre-se|cancelar (?:a |sua )?inscrição)\b")
_ROLES = frozenset("info mail kontakt contact office hello hallo team admin post service sales support".split())


def _build(msg):
    """Reihenfolge der Kopfzeilen, die der Absender geschrieben hat: Jedes Versandprogramm hat seine eigene."""
    names = [key.lower() for key in msg.keys()]
    start = max((i + 1 for i, name in enumerate(names) if name == "received"), default=0)
    names = ["^"] + [n for i, n in enumerate(names[start:start + 200]) if not i or n != names[start + i - 1]] + ["$"]
    return {"+ho:%s>%s" % pair for pair in zip(names, names[1:]) if _STANDARD.issuperset(pair)}


def _style(source):
    """Klassen, Farben und Schriften: die Vorlage, aus der die Mail stammt"""
    return ({"+st:class:" + name.lower() for names in _CLASS.findall(source)[:400] for name in names.split()[:4]}
            | {"+st:color:" + color.lower() for color in set(_COLOR.findall(source))}
            | {"+st:font:" + font.split(",")[0].strip().lower() for font in set(_FONT.findall(source))})


def _links(found):
    """Bauart der Links, ohne ihr Ziel"""
    add = set()
    for host, path, query in found[:300]:
        add.add("+li:host:" + host.split(".")[0].lower()[:16])
        add.add("+li:path:" + _shape(path, 18))
        first = next((part for part in path.split("/") if part), "")
        if first.isalpha():
            add.add("+li:first:" + first.lower()[:20])
        add.update("+li:query:" + part.split("=")[0].lower()[:20] for part in query.replace("&amp;", "&").split("&") if part)
    return add


def _manner(msg, text, links):
    """Wie sie den Empfänger anspricht, wie lang sie ist und ob sie vorgibt, was sie nicht ist"""
    name, address = sender(msg)
    text = " ".join(text.split())[:12000]
    lower, words = text.casefold(), _WORD.findall(text.casefold())
    own = [a for field in ("to", "delivered-to", "x-original-to", "envelope-to") for a in addresses(" , ".join(raw_headers(msg, field)))[:3]]
    locals_ = {a.split("@")[0] for a in own if a != address}
    firsts = {part.split(".")[0] for part in locals_}
    firms = {base_domain(domain_of(a)).split(".")[0] for a in own}
    add = {"+an:name%d" % any(n in lower for n in firsts if len(n) > 3), "+an:firm%d" % any(n in lower for n in firms if len(n) > 3),
           "+an:start:" + " ".join(words[:1]), "+an:start2:" + " ".join(words[:2]), "+an:long%d" % (len(words) + 1).bit_length(),
           "+an:ask%d" % min(3, text.count("?")), "+an:shout%d" % min(4, text.count("!")),
           "+an:links%d" % min(7, (len(links) + 1).bit_length()), "+an:phone%d" % bool(_PHONE.search(text))}

    title = subject(msg).casefold()
    plain = {re.sub("[^a-z0-9]", "", n) for n in locals_} - _ROLES - {""}
    if re.sub("[^a-z0-9]", "", name.casefold()) in {n for n in plain if len(n) > 3}:
        add.add("+re:own-name")
    if any(a in title for a in own):
        add.add("+re:own-address")
    reply = _REPLY.match(title)
    if header(msg, "in-reply-to") or header(msg, "references"):
        add.add("+re:thread" if reply else "+re:thread-only")
    elif reply:
        add.add("+re:fake-reply" if reply.group(1) else "+re:fake-forward")
    if header(msg, "list-unsubscribe"):
        add.add("+re:unsubscribe-click" if header(msg, "list-unsubscribe-post") else "+re:unsubscribe-old")
    elif _LEAVE.search(lower):
        add.add("+re:unsubscribe-text")
    if not links and "://" not in text and "+an:phone1" in add:
        add.add("+re:phone-only")
    return add


def _traits(msg, text, source):
    links = _HREF.findall(source)
    return _build(msg) | _style(source) | _links(links) | _manner(msg, text, links)


def _bounded(tokens):
    if len(tokens) <= 1000:
        return tokens
    kinds = {}
    for token in sorted(tokens):
        kinds.setdefault(":".join(token.split(":")[:2]) if token.startswith(("+st:", "+li:")) else token[:3] if token[0] == "+"
                         else token.partition(":")[0] if ":" in token else "", []).append(token)
    return {token for kind, group in kinds.items() for token in group[:MAX_KIND if kind else MAX_WORDS]}


def tokenize(msg, auth_server=""):
    body, text, source = _body_tokens(msg)
    tokens = _bounded({t for t in _header_tokens(msg, auth_server) | body | _traits(msg, text, source) if len(t) <= 120})
    try:
        "".join(tokens).encode("utf-8")
        return tokens
    except UnicodeEncodeError:   # halbe Zeichen aus kaputten Angaben kann SQLite nicht speichern
        return {_storable(t) for t in tokens}
