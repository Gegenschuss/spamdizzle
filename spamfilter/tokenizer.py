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
from email.parser import BytesParser
from email.policy import compat32

# Erhöhen, sobald sich die erzeugten Tokens ändern: der Speicher lernt dann neu.
VERSION = 2
MAX_BYTES = 200_000   # so viel wird pro Mail geladen, große Anhänge bleiben auf dem Server
MAX_TEXT = 40_000     # so viele Zeichen Text werden ausgewertet

_WORD = re.compile(r"[^\W_][\w'’-]*")
_URL = re.compile(r"\b(?:https?://|www\.)([^\s/\"'<>()?#,;]{1,255})", re.I)
_ADDR = re.compile(r"[^\s<>\"',;:()\[\]@]{1,64}@[^\s<>\"',;:()\[\]@]{1,253}")
_ANGLE = re.compile(r"<\s*([^\s<>@]{1,64}@[^\s<>@]{1,253})\s*>")
_DOMAIN_TEXT = re.compile(r"\b((?:[a-z0-9-]{1,63}\.){1,5}[a-z]{2,18})\b", re.I)
_IPV4 = re.compile(r"(?<![\d.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\d.])")
_BTC = re.compile(r"\b(?:bc1[a-z0-9]{25,60}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b")
_RUN = re.compile(r"([!?$€*])\1")
_AMOUNT = re.compile(r"([$€£])\s?\d|\d\s?([$€£%])")
_ZERO_WIDTH = re.compile("[\u00ad\u200b-\u200f\u2060-\u2064\ufeff]")
_QUOTED = re.compile(r'"(?:[^"\\]|\\.){0,300}"')
_COMMENT = re.compile(r"\([^()]{0,500}\)")

_COMMENT_END = re.compile(r"--!?>")
_TAG = re.compile(r"<(/?)([a-zA-Z][a-zA-Z0-9:]{0,20})([^<>]*)>|<[!?][^<>]*>")
_ATTR = re.compile(r"([a-zA-Z-]{1,30})\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s\"'>]+))")
_HIDDEN = re.compile(
    r"display:none|visibility:hidden|font-size:0(?![.\d])|max-height:0(?![.\d])|opacity:0(?![.\d])", re.I)
_AUTOCLOSE = frozenset("p li td th tr dt dd".split())
_VOID = frozenset("area base br col embed hr img input link meta source track wbr".split())
_INLINE = frozenset("a abbr b big code em font i s small span strike strong sub sup tt u wbr".split())
_SKIP = frozenset("style script title head".split())

_SECOND_LEVEL = frozenset("ac co com edu gov ne net or org".split())
_PROVIDER_HEADERS = ("x-spam", "x-spam-flag", "x-spam-status", "x-spamd-bar", "x-spam-level",
                     "x-rspamd-action", "x-gmx-antispam", "x-ui-filterresults")


def parse(raw):
    try:
        return BytesParser(policy=compat32).parsebytes(raw)
    except Exception:   # kaputte MIME-Parameter, endlose Verschachtelung
        return BytesParser(policy=compat32).parsebytes(raw, headersonly=True)


# --- Kopfzeilen -------------------------------------------------------------

def _text(value):
    """Rohe Kopfzeile -> str, auch wenn dort verbotenerweise 8-Bit-Zeichen stehen."""
    data = value.encode("ascii", "surrogateescape") if isinstance(value, str) else bytes(value)
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("latin-1")


def _storable(text):
    return text.encode("utf-8", "replace").decode("utf-8")


def raw_headers(msg, name):
    name = name.lower()
    out = []
    for key, value in msg.raw_items():
        if key.lower() == name:
            try:
                out.append(re.sub(r"[\r\n]+[ \t]*", " ", _text(value)).strip())
            except UnicodeEncodeError:
                out.append(_storable(re.sub(r"[\r\n]+[ \t]*", " ", str(value)).strip()))
    return out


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
    return [a.lower().rstrip(".") for a in _ADDR.findall(value)]


def sender(msg):
    """(Anzeigename, Adresse). Die Adresse wird vor dem Dekodieren gelesen, damit ein
    kodierter Anzeigename keine fremde Adresse unterschieben kann."""
    value = header(msg, "from")
    angle = _ANGLE.findall(value)
    if angle:
        name = value[:value.rfind("<")]
        return decoded(name.strip().strip('"')).strip().strip('"'), angle[-1].lower()
    found = addresses(value)
    return "", found[-1] if found else ""


def subject(msg):
    return _storable(decoded(header(msg, "subject")))


def domain_of(address):
    return address.rpartition("@")[2]


def base_domain(host):
    """Näherung an die registrierte Domain, ohne Public-Suffix-Liste."""
    labels = host.lower().strip(".").split(".")
    keep = 3 if len(labels) > 2 and len(labels[-1]) == 2 and labels[-2] in _SECOND_LEVEL else 2
    return ".".join(labels[-keep:])


def message_key(msg):
    """Wiedererkennung derselben Mail in anderen Ordnern und auf anderen Maschinen."""
    parts = [header(msg, h) for h in ("message-id", "date", "from", "subject")]
    return hashlib.sha1("\n".join(parts).encode("utf-8", "replace")).hexdigest()


def auth_results(msg, auth_server=""):
    """Methoden aus Authentication-Results als Liste (methode, ergebnis, text) oder None.

    Nur die oberste Zeile zählt: der empfangende Server setzt seine obenauf (RFC 8601, 4.1),
    alles darunter kann der Absender selbst hineingeschrieben haben.
    """
    out = top = None
    for value in raw_headers(msg, "authentication-results"):
        value = _COMMENT.sub(" ", _QUOTED.sub(lambda m: re.sub(r"[;()=\s]", "_", m.group()), value))
        server, *results = value.split(";")
        name = (server.split() or [""])[0].lower()
        if auth_server and name != auth_server.lower():
            continue
        first, top = top is None, top or name
        if not first and name != top:
            continue
        out = [] if first else out
        for item in results:
            m = re.match(r"\s*([a-z0-9-]{1,30})(?:/\d+)?\s*=\s*([a-z]{1,20})(.*)", item, re.I | re.S)
            # weiter unten kann der Absender selbst geschrieben haben: dort zählt nur Belastendes
            if m and (first or m.group(2).lower() in ("fail", "softfail")):
                out.append((m.group(1).lower(), m.group(2).lower(), m.group(3).lower()))
    return out


def _aligned(text, prop, from_domain):
    m = re.search(prop + r"\s*=\s*\"?([^\s;\"]+)", text)
    return bool(m) and bool(from_domain) and base_domain(domain_of(m.group(1))) == base_domain(from_domain)


def auth_verdict(msg, auth_server=""):
    """'pass', 'fail' oder 'none': gehört die Absenderadresse nachweislich zum Absender?"""
    results = auth_results(msg, auth_server)
    if not results:
        return "none"
    from_domain = domain_of(sender(msg)[1])
    dmarc = [(result, text) for method, result, text in results if method == "dmarc"]
    if any(result == "fail" for result, _ in dmarc):
        return "fail"
    for result, text in dmarc:
        if result == "pass" and "header.from" in text:
            return "pass" if _aligned(text, r"header\.from", from_domain) else "fail"
    bad = False
    for method, result, text in results:
        if method == "dkim" and result == "pass" and (
                _aligned(text, r"header\.d", from_domain) or _aligned(text, r"header\.i", from_domain)):
            return "pass"
        if method == "spf":
            if result == "pass" and _aligned(text, r"smtp\.mailfrom", from_domain):
                return "pass"
            bad = bad or result in ("fail", "softfail")
    return "fail" if bad else "none"


def _header_tokens(msg, auth_server):
    add = set()
    name, address = sender(msg)
    from_base = base_domain(domain_of(address)) if address else ""
    if address:
        add.add("from:" + address)
        add.add("from:@" + from_base)
    else:
        add.add("from:missing")
    for word in _words(name):
        add.add("name:" + word)
    shown = addresses(name)
    if shown and base_domain(domain_of(shown[-1])) != from_base:
        add.add("name:other-address")

    title = subject(msg)
    words = _words(title)
    add.update("s:" + w for w in words)
    add.update("s2:%s_%s" % pair for pair in zip(words, words[1:]))
    if not title.strip():
        add.add("s:empty")
    letters = [c for c in title if c.isalpha()]
    if len(letters) > 8 and sum(c.isupper() for c in letters) > 0.7 * len(letters):
        add.add("s:caps")
    if any(unicodedata.category(c) == "So" for c in title):
        add.add("s:symbol")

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
    add.add("auth:" + auth_verdict(msg, auth_server))

    for field in _PROVIDER_HEADERS:
        value = header(msg, field)
        if value:
            add.add("%s:%s" % (field, re.split(r"[\s,;:]", value.lower(), 1)[0][:20]))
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

    for value in raw_headers(msg, "received")[:4]:
        for m in _IPV4.finditer(value.split(" by ", 1)[0]):
            octets = [int(x) for x in m.groups()]
            if max(octets) > 255 or octets[0] in (0, 10, 127) or octets[:2] == [192, 168] \
                    or (octets[0] == 172 and 16 <= octets[1] <= 31) \
                    or (octets[0] == 100 and 64 <= octets[1] <= 127):
                continue
            add.add("ip:%d.%d.%d" % tuple(octets[:3]))
    return add


# --- Inhalt -----------------------------------------------------------------

def _words(text):
    out = []
    for word in _WORD.findall(unicodedata.normalize("NFKC", _ZERO_WIDTH.sub("", text)).casefold()):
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
        yield prefix + ":ip-address"
        return
    base = base_domain(name)
    yield "%s:%s" % (prefix, base)
    yield "%s:tld:%s" % (prefix, base.rpartition(".")[2])
    if name != base:
        yield "%s:%s" % (prefix, name[-80:])
    if "xn--" in name:
        yield prefix + ":punycode"
    if port and port not in ("80", "443"):
        yield prefix + ":port"


def _unescape(text):
    text = re.sub(r"(&#[xX]?)0+(?=[0-9a-fA-F])", r"\1", text)
    return html.unescape(re.sub(r"&#(?:[0-9]{8,}|[xX][0-9a-fA-F]{8,});?", "\ufffd", text))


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


def html_to_text(source):
    """-> (sichtbarer Text, Tokens über Aufbau und Links)."""
    source = _strip_comments(source)
    tokens, out = set(), []
    skip = hidden = None
    hidden_depth = images = 0
    hidden_by_size = False
    link_host, link_text = "", []
    pos = 0

    def text(chunk):
        if skip or not chunk:
            return
        if hidden:
            if chunk.strip():
                tokens.add("html:hidden-text")
            return
        out.append(chunk)
        if link_host:
            link_text.append(chunk)

    def end_link():
        nonlocal link_host, link_text
        shown = _DOMAIN_TEXT.search(_unescape("".join(link_text))[:300])
        if link_host and shown and base_domain(shown.group(1)) != base_domain(link_host):
            tokens.add("html:link-mismatch")
        link_host, link_text = "", []

    for m in _TAG.finditer(source):
        text(source[pos:m.start()])
        pos = m.end()
        if not m.group(2):
            continue
        closing, name, attrs = m.group(1), m.group(2).lower(), m.group(3)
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
        if hidden and not closing and hidden_by_size and re.search(r"font-size:\s*(?!0)[\d.]*[1-9a-z]", attrs, re.I):
            hidden = None    # innen wieder lesbar gross (MJML und viele Newsletter)
        if hidden and hidden in _AUTOCLOSE and not closing and name in (hidden, "div", "table"):
            hidden = None
        if hidden and name == hidden:
            hidden_depth += -1 if closing else 1
            if hidden_depth == 0:
                hidden = None
            continue
        if name not in _INLINE:
            text(" ")
        if closing:
            if name == "a":
                end_link()
            continue
        values = {k.lower(): re.sub(r"[\t\r\n]", "", _unescape(a or b or c)) for k, a, b, c in _ATTR.findall(attrs)}
        if not hidden and name not in _VOID and not attrs.endswith("/") \
                and _HIDDEN.search(re.sub(r"\s+", "", values.get("style", ""))):
            hidden, hidden_depth = name, 1
            hidden_by_size = _HIDDEN.search(re.sub(r"\s+", "", values["style"])).group().lower().startswith("font")
            continue
        if name == "a":
            end_link()
            url = _URL.match(values.get("href", "").strip())
            if url:
                link_host = url.group(1)
                tokens.update(_url_tokens(link_host))
        elif name == "img":
            images += 1
            url = _URL.match(values.get("src", "").strip())
            if url:
                tokens.update(_url_tokens(url.group(1), "img"))
        elif name == "form":
            tokens.add("html:form")
            url = _URL.match(values.get("action", "").strip())
            if url:
                tokens.update(_url_tokens(url.group(1)))
    text(source[pos:])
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
    data = re.sub(r"[^A-Za-z0-9+/=]", "", part.get_payload()).split("=")
    data = [d[:-1] if len(d) % 4 == 1 else d for d in data]
    return b"".join(base64.b64decode(d + "=" * (-len(d) % 4)) for d in data)


def _body_tokens(msg):
    add, texts = set(), []
    kinds = set()
    budget = MAX_TEXT
    for part in msg.walk():
        kind = part.get_content_type().split()[0]
        if part.is_multipart():
            continue
        try:
            filename = decoded(part.get_filename() or "")
        except Exception:
            filename = ""
        if (filename and kind not in ("text/plain", "text/html")) or "attachment" in str(part.get("content-disposition", "")).lower():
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
        try:
            charset = str(part.get_param("charset", "") or "").strip("'\" ").lower()
        except Exception:
            charset = ""
        if charset not in ("", "utf-8", "us-ascii", "iso-8859-1", "iso-8859-15", "windows-1252"):
            add.add("charset:" + charset[:20])
        text = _decode_bytes(data, charset if "\0" not in charset else "")
        if kind == "text/html":
            text, extra = html_to_text(text)
            add |= extra
        texts.append(text[:budget])
        budget -= len(texts[-1])
        if budget <= 0:
            break
    if kinds == {"text/html"}:
        add.add("mime:html-only")
    elif not kinds:
        add.add("mime:no-text")

    text = "\n".join(texts)
    if len(_ZERO_WIDTH.findall(text)) > 5:
        add.add("text:zero-width")
    add.update("text:" + run * 2 for run in _RUN.findall(text))
    add.update("text:amount:" + (a or b) for a, b in _AMOUNT.findall(text))
    if _BTC.search(text):
        add.add("text:crypto-wallet")
    for host in _URL.findall(text):
        add.update(_url_tokens(host))
    for address in addresses(text)[:50]:
        add.add("mail:@" + base_domain(domain_of(address)))
    words = set(_words(_URL.sub(" ", text)))
    for word in words:
        scripts = {unicodedata.name(c, "?").split()[0] for c in word if ord(c) > 127 and c.isalpha()}
        if scripts & {"CYRILLIC", "GREEK"} and any("a" <= c <= "z" for c in word):
            add.add("text:mixed-script")
            break
    return add | words


def tokenize(msg, auth_server=""):
    tokens = {t for t in _header_tokens(msg, auth_server) | _body_tokens(msg) if len(t) <= 120}
    try:
        "".join(tokens).encode("utf-8")
        return tokens
    except UnicodeEncodeError:   # halbe Zeichen aus kaputten Angaben kann SQLite nicht speichern
        return {_storable(t) for t in tokens}


def is_empty(msg):
    return not any(t for t in _body_tokens(msg) if not t.startswith("mime:"))
