"""Übersetzungen: Ist alles übersetzt, und passt es zum deutschen Text?"""

import ast
import glob
import json
import logging
import os
import re
import sys
import tempfile
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from spamdizzle import config, language, web

STATIC = os.path.join(ROOT, "spamdizzle", "static")
TEXT = r'"(?:[^"\\]|\\.)*"'
RAISED = ("Problem", "ConfigError", "TransferError", "BookError", "MailboxError", "LoginError", "AlarmError", "CorpusError", "refuse", "abort")
# Was der Filter einträgt und das Terminal zeigt: Gründe, Folgen, Ergebnisse eines Imports
NOTED = {"gelernt", "Doppelgänger", "Mailflut", "Sperrliste", "Freigabeliste", "bekannter Kontakt", "bekannter Absender", "bekannt, aber verdächtig", "bekannter Spam-Absender", "zurückgeholt", "nachträglich",
         "verschoben", "behalten", "beiseitegelegt", "zurückgelegt", "einsortiert", "andere Maschine", "war schon weg", "nicht verschiebbar", "Probelauf", "diskret",
         "doppelt", "widersprüchlich", "unbrauchbar", "schon bekannt", "Absender"}
FOREIGN = [code for code in language.LANGUAGES if code != "de"]


def read(name):
    with open(os.path.join(STATIC, name), encoding="utf-8") as f:
        return f.read()


def page_texts():
    """Alles, was die Skripte und Seiten anzeigen"""
    out = set(title for title in web.PAGES.values() if title)
    for path in sorted(glob.glob(os.path.join(STATIC, "*.js"))):
        code = re.sub(r"^\s*//.*$", "", read(os.path.basename(path)), flags=re.M)
        for pattern in (r"\bt\((%s)" % TEXT, r"\btone\((%s)" % TEXT, r"\btone\(%s,\s*(%s)" % (TEXT, TEXT), r"\btone\(t\(%s[^\"]*?\),\s*(%s)" % (TEXT, TEXT),
                        r"\bplural\([^\"]*?, (%s)" % TEXT, r"\bplural\([^\"]*?, %s, (%s)" % (TEXT, TEXT)):
            out.update(json.loads(found) for found in re.findall(pattern, code))
    for name in ("index.html", "seite.html"):
        for serious in (False, True):
            page = web._dress(read(name).encode(), serious).decode()
            out.update(" ".join(part.split()) for part in language._TAG.split(page)[::2])
            out.update(text for _, text in language._SHOWN.findall(page))
    return {text for text in out if re.search(r"[^\W\d_]{2}", text) and text not in ("spamdizzle", "· spamdizzle", "contacts.icloud.com")}


def server_texts():
    """Alles, was der Filter melden kann und der Browser anzeigt"""
    out = {web.NO_IMPRINT, config.FULL} | set(web._FIXED.values()) | {text for _, text in web._PATTERNS}
    for name in [path[:-3] for path in sorted(os.listdir(os.path.join(ROOT, "spamdizzle"))) if path.endswith(".py")]:
        with open(os.path.join(ROOT, "spamdizzle", name + ".py"), encoding="utf-8") as f:
            tree = ast.parse(f.read())
        for node in ast.walk(tree):
            found = []
            if isinstance(node, ast.Call) and getattr(node.func, "id", getattr(node.func, "attr", "")) in RAISED:
                found = node.args
            elif isinstance(node, ast.Dict):   # {"error": ...}
                found = [v for k, v in zip(node.keys, node.values) if isinstance(k, ast.Constant) and k.value == "error"]
            elif isinstance(node, ast.Assign) and any(getattr(t, "attr", "") == "problem" for t in node.targets):
                found = [node.value]
            elif isinstance(node, ast.FunctionDef) and node.name in ("trouble", "_trouble", "no_entry", "auth_advice"):
                found = [n for n in ast.walk(node) if isinstance(n, ast.Constant)][1:]
            for value in found:
                for part in ast.walk(value):
                    if isinstance(part, ast.Constant) and isinstance(part.value, str) and " " in part.value and re.search(r"[^\W\d_]{3}", part.value):
                        out.add(part.value)
            if isinstance(node, ast.Call) and getattr(node.func, "id", "") == "tell":   # der Wochenbericht
                out.update(part.value for part in node.args[:2])
    return out - {"] "}


def terminal_texts():
    """Alles, was die Befehle ausgeben und im Protokoll steht"""
    out = set(NOTED)
    for path in glob.glob(os.path.join(ROOT, "spamdizzle", "*.py")):
        with open(path, encoding="utf-8") as f:
            tree = ast.parse(f.read())
        for node in ast.walk(tree):
            name = isinstance(node, ast.Call) and getattr(node.func, "id", getattr(node.func, "attr", ""))
            owner = getattr(getattr(node, "func", None), "value", None)
            found = []
            if name in ("say", "word") and path.endswith("cli.py") and node.args:
                found = node.args[:1]
            elif name == "command" and len(node.args) == 3:
                found = node.args[2:]
            elif name == "map" and getattr(node.args[0], "id", "") == "word":
                found = node.args[1:]
            elif name in ("info", "warning", "error", "exception") and getattr(owner, "attr", getattr(owner, "id", "")) in ("LOG", "log"):
                found = node.args
            for value in found:
                for part in [value.body, value.orelse] if isinstance(value, ast.IfExp) else value.elts if isinstance(value, ast.Tuple) else [value]:
                    if isinstance(part, ast.Constant) and isinstance(part.value, str) and (
                            "%H:%M" in part.value or re.search(r"[^\W\d_]{2}", re.sub(r"%[-\d.]*[sdrf]", "", part.value))):
                        out.add(part.value)
    return out


def tags(page):
    """Der Aufbau einer Seite, ohne das, was übersetzt gehört"""
    return [re.sub(r' aria-label="[^"]*"', "", tag) for tag in re.findall(r"<[^>]*>", page)]


class LanguageTest(unittest.TestCase):
    def test_configuration_errors_without_their_section(self):
        words = language.catalog("en")
        self.assertEqual(words.say("url muss mit https:// beginnen, sonst ginge das Passwort offen durchs Netz"),
                         "url must start with https://, otherwise the password would travel the network unprotected")
        self.assertEqual(words.say("host fehlt"), words.say("[account:x] host fehlt").partition("] ")[2])

    def test_no_sentence_escapes_translation(self):
        """Ein Satz in den Skripten, der an t(), tone() und plural() vorbei angezeigt würde"""
        for path in sorted(glob.glob(os.path.join(STATIC, "*.js"))):
            code = re.sub(r"^\s*//.*$", "", read(os.path.basename(path)), flags=re.M)
            texts = re.findall(r'(\b(?:t|tone)\(|, |: )?(%s|`[^`]*`)' % TEXT, code)
            known = page_texts()
            for _, text in texts:
                # Bloß klein geschriebene Wörter sind kein Satz, sondern eine Liste von Mails fürs Band
                if re.search(r"\w \w.*[.!?]$", text[1:-1]) and re.search(r"[A-ZÄÖÜ{]", text) and text[0] in '"`':
                    self.assertIn(text[1:-1] if text[0] == "`" else json.loads(text), known, os.path.basename(path))

    def test_every_reason_is_explained(self):
        """Zu jedem Grund, den der Filter ins Protokoll schreibt, sagt die Oberfläche einen ganzen Satz. Der Name allein erklärt nichts"""
        with open(os.path.join(ROOT, "spamdizzle", "engine.py"), encoding="utf-8") as f:
            code = f.read()
        written = {node.args[2].value for node in ast.walk(ast.parse(code)) if isinstance(node, ast.Call) and getattr(node.func, "id", "") == "Verdict"
                   and isinstance(node.args[2], ast.Constant)} | set(re.findall(r'\breason ?= ?"([^"]+)"', code))
        self.assertTrue({"gelernt", "Mailflut", "nachträglich", "bekannt, aber verdächtig"} <= written <= NOTED, written)
        brief, full = (dict(re.findall(r'"([^"]+)": t\("([^"]+)"\)', re.search(r"const %s = \{(.*?)\n\};" % name, read("mails.js"), re.S)[1])) for name in ("BRIEF", "REASONS"))
        self.assertEqual(set(brief), set(full))
        self.assertEqual(written - {"gelernt"} - set(full), set())
        self.assertEqual(full["bekannt, aber verdächtig"], "Der Absender ist bekannt, der Inhalt sieht aber nach Spam aus.")   # nicht bloß: Er ist bekannt

    def test_everything_is_translated(self):
        wanted = {"page": page_texts(), "server": server_texts(), "terminal": terminal_texts()}
        for code in FOREIGN:
            have = json.loads(read(code + ".json"))
            for part, texts in wanted.items():
                self.assertEqual((sorted(texts - set(have[part])), sorted(set(have[part]) - texts)), ([], []), (code, part, "fehlt, überflüssig"))

    def test_translations_fit(self):
        """Gleiche Platzhalter, gleiche Verweise, und in der schlichten Fassung bleibt Dieter draußen"""
        for code in FOREIGN:
            have = json.loads(read(code + ".json"))
            for part, hole in (("page", r"\{\d\}"), ("server", r"%[sdr]"), ("terminal", r"%\(\w+\)s|%[-\d.]*[sdrf]|%%")):
                for text, new in have[part].items():
                    order = sorted if part == "page" else list
                    self.assertTrue(new.strip(), (code, text))
                    if "%H:%M" not in text:   # das Datum steht in jeder Sprache anders herum
                        self.assertEqual(order(re.findall(hole, text)), order(re.findall(hole, new)), (code, text))
                    self.assertEqual(re.findall(r"<[^>]*>", text), re.findall(r"<[^>]*>", new), (code, text))
                    if "Dieter" not in text:
                        self.assertNotIn("Dieter", new, (code, text))

    def test_any_name_fits(self):
        """Das Maskottchen heißt, wie man will, und trägt, was man will. Also kein „er“, „ihm“ oder „o Dieter“, und im
        Französischen nichts, was sich vor einem Vokal verkürzt: „de Emma“ geht nicht."""
        gendered = {"de": r"\b(er|ihn|ihm|sein|seine[mnrs]?|Dieters)\b", "en": r"\b(he|him|his|himself)\b", "es": r"\b(él|el Dieter|del Dieter)\b",
                    "fr": r"\b(de|que|le|lorsque|jusque|puisque) Dieter\b|\blui\b", "pt": r"\b(o|do|ao|no|um|pelo|para o) Dieter\b|\bele\b"}
        other = r"wo er wohnt|auf der er läuft|em que ele roda|hat seine eigene Verbindung|où il habite|onde ele mora"
        for code in language.LANGUAGES:
            have = json.loads(read(code + ".json")) if code != "de" else {"page": dict(zip(page_texts(), page_texts())), "server": dict(zip(server_texts(), server_texts()))}
            texts = [new for part in ("page", "server") for new in have[part].values() if "Dieter" in new]
            for name in ("hilfe", "datenschutz", "impressum"):
                page = read(name + (".html" if code == "de" else ".%s.html" % code))
                texts += [funny for funny in re.findall(r"\{\{(.*?)\|", page, re.S) if "Dieter" in funny]
            self.assertGreater(len(texts), 45, code)
            for text in texts:
                self.assertNotRegex(re.sub(other, "", text), "(?i)" + gendered[code], code)

    def test_key_for_wanted(self):   # mails.js liest den Buchstaben aus der Übersetzung, die Hilfe nennt ihn
        for code, letter in (("en", "w"), ("es", "d"), ("fr", "l"), ("pt", "d")):
            text = json.loads(read(code + ".json"))["page"]["Taste e für „erwünscht“"]
            self.assertEqual(re.search(r" (\S) ", text).group(1), letter)
            self.assertIn("<kbd>%s</kbd>" % letter.upper(), read("hilfe.%s.html" % code))

    def test_long_pages_match(self):
        for name in (name for name, title in web.PAGES.items() if title):
            for serious in (False, True):
                german = tags(web._dress(read(name + ".html").encode(), serious).decode())
                for code in FOREIGN:
                    page = web._dress(read("%s.%s.html" % (name, code)).encode(), serious).decode()
                    self.assertEqual(tags(page), german, (name, code, serious))
                    self.assertNotRegex(page, r"\{\{|\}\}", (name, code))
                    if serious:
                        self.assertNotIn("Dieter", page, (name, code))

    def test_language_of_a_browser(self):
        for header, code in (("", "de"), ("de-DE,de;q=0.9,en;q=0.8", "de"), ("en-US,en;q=0.9", "en"), ("fr", "fr"), ("pt-BR", "pt"), ("en;q=0.3, es-MX;q=0.8", "es"),
                             ("it-IT,it;q=0.9,fr;q=0.5", "fr"), ("ja,zh;q=0.8", "en"), ("de;q=0,en", "en"), ("*", "en"), (";;;,,", "de"), ("en;q=abc", "en")):
            self.assertEqual(language.preferred(header), code, header)

    def test_language_of_a_terminal(self):
        for env, code in (({}, "de"), ({"LANG": "C.UTF-8"}, "de"), ({"LANG": "POSIX"}, "de"), ({"LANG": "de_AT.UTF-8"}, "de"), ({"LANG": "en_GB"}, "en"),
                          ({"LANG": "fr"}, "fr"), ({"LANG": "nl_NL.UTF-8"}, "en"), ({"LANG": "de_DE", "LC_MESSAGES": "es_ES@euro"}, "es"),
                          ({"LANG": "de_DE", "LC_ALL": "pt_BR.UTF-8"}, "pt"), ({"LANG": "fr_FR", "LC_ALL": ""}, "fr"), ({"LANG": ";;"}, "de")):
            self.assertEqual(language.of_terminal(env), code, env)

    def test_log(self):
        def line(code, text, *args):
            return language.Formatter(language.catalog(code), "%(levelname)s %(message)s").format(logging.LogRecord("x", logging.INFO, "", 0, text, args, None))
        self.assertEqual(line("de", "[büro] Ordner %s angelegt", "gelernt"), "INFO [büro] Ordner gelernt angelegt")
        self.assertEqual(line("en", "[büro] Ordner %s angelegt", "x"), "INFO [büro] folder x created")
        self.assertEqual(line("en", "[a] %s %.3f (%s) %s: %s | %s", "spam", 0.98, "gelernt", "verschoben", "a@b.example", "Hallo [x] 100%"),
                         "INFO [a] spam 0.980 (learned) moved: a@b.example | Hallo [x] 100%")
        self.assertEqual(line("en", "[a] Neuer Versuch in %d s: %s (%s: %s)", 5, ValueError("Die Verbindung zum Server ist abgerissen."), "abort", ValueError("EOF")),
                         "INFO [a] trying again in 5 s: The connection to the server was lost. (abort: EOF)")
        self.assertEqual(line("en", "[a] Neuer Versuch in %d s: %s", 5, ValueError("der Server speichert dort keine Markierungen")), "INFO [a] trying again in 5 s: the server does not store flags there")
        self.assertEqual(line("en", "etwas ganz anderes 100%"), "INFO etwas ganz anderes 100%")

    def test_messages(self):
        self.assertEqual(language.Catalog().say("leer"), "leer")
        server = {"Ordner %r gibt es nicht. Vorhanden: %s": "No folder %r. There is: %s", "Nicht umsortiert. %s": "Not moved. %s", "leer": "empty", "%s: %s": "%s: %s"}
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "xx.json")
            with open(path, "w", encoding="utf-8") as f:
                json.dump({"page": {"Hallo": "Hi & <b>", "Zu": "Close"}, "server": server}, f)
            words = language.Catalog(path)
        self.assertEqual(words.say("Nicht umsortiert. Ordner 'a b' gibt es nicht. Vorhanden: INBOX, x"), "Not moved. No folder 'a b'. There is: INBOX, x")
        self.assertEqual((words.say("leer"), words.say("unbekannt"), words.say("")), ("empty", "unbekannt", ""))
        self.assertEqual(words.page('<html lang="de"><p>\n  Hallo </p><b title="Zu" id="Zu">Welt</b>', "xx"),
                         '<html lang="xx"><p>\n  Hi &amp; &lt;b&gt; </p><b title="Close" id="Zu">Welt</b>')
        start = time.monotonic()
        for text in ("Nicht umsortiert. " * 300, "Ordner " * 3000, ": " * 5000, "Ordner " + "gibt es nicht. " * 260):   # was ein Mailserver sich ausdenkt
            words.say(text)
            words.say(text[:4000])
        self.assertLess(time.monotonic() - start, 2)


if __name__ == "__main__":   # welche Texte es gibt und welche einer Sprache noch fehlen: test_language.py [en]
    have = json.loads(read(sys.argv[1] + ".json")) if len(sys.argv) > 1 else {}
    print(json.dumps({part: sorted(texts() - set(have.get(part, {}))) for part, texts in (
        ("page", page_texts), ("server", server_texts), ("terminal", terminal_texts))}, ensure_ascii=False, indent=1))
