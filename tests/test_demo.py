"""Die Demoseiten: Ist alles dabei, sprechen sie alle Sprachen, und passt zum Programm, was dort im Browser statt auf dem Server geschieht?"""

import importlib.util
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from urllib.parse import parse_qsl, urlencode

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from spamdizzle import language, palette, service, store, web

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("demo_build", os.path.join(ROOT, "demo", "build.py"))
demo = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(demo)

STAND = dict(level=7, stars="321303", mails=[0, 5, 23], spells={"search": 2, "idle": 0}, sound=True, music=False, ways=[6, 0, 0, 0], told=[4, 0, 0, 0, 0], fails=[2, 0, 0, 0], endless=[0, 0, 0, 0], chapter=0, moves=99, counted=1234, spent=999999, day=20812, streak=3, plain=True, seen=6,
             wins=4, pig=30, wheel=20812, season=24323, meat=17, gold=True, lore=[0, 5], poems=[2, 12, 40, 41], firm=None, best=[[12340, 5, 20812]])

IMPRINT = "Muster & Söhne|Musterweg 1||post@muster.example"


def texts_in(folder):
    return {name: demo.read(folder, name) for name in os.listdir(folder) if name.endswith((".html", ".js", ".css", ".json", ".svg"))}


class DemoTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp()
        demo.game(cls.dir, "https://example.org/spiel/", IMPRINT)
        cls.texts = texts_in(cls.dir)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.dir)

    def test_everything_is_there(self):
        names = set(os.listdir(self.dir))
        for name, text in self.texts.items():
            for pattern in (r'(?:\bfrom|\bimport|\bimport\()\s*"\./([^"]+)"', r"url\(([^)#]+)\)", r'(?:href|src)="([^"#?:]+)"'):
                for found in set(re.findall(pattern, text)) - {"../", "../impressum-en.html"}:   # eins höher liegt der Spamfilter
                    self.assertIn(found, names, name)
        self.assertEqual(names & {"app.js", "book.js", "wardrobe.js", "medals.js", "hilfe.html", "seite.html"}, set())   # nur das Spiel, nicht das Programm
        for font in {re.split("[-.]", name)[0] for name in names if name.endswith(".woff2")}:   # ihre Lizenz verlangt, dass der Text dabei liegt
            self.assertIn("SIL OPEN FONT LICENSE", demo.read(self.dir, font + "-OFL.txt"), font)

    def test_nothing_from_outside(self):
        """Sie lädt nichts von anderen Servern und läuft in jedem Unterordner"""
        for name, text in self.texts.items():
            found = set(re.findall(r"https?://[^\s\"'`)<]+", text)) - {"http://www.w3.org/2000/svg"}
            self.assertEqual(found, {"https://github.com/Gegenschuss/spamdizzle", "https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement",
                                     "https://example.org/spiel/preview.png"} if name == "index.html" else set(), name)
            self.assertNotRegex(text, r'(?:href|src)="/|url\(/')
        self.assertEqual(re.findall("<!--.*?-->", self.texts["index.html"]), [])
        plain = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, plain)
        demo.game(plain)
        with open(os.path.join(plain, "index.html"), encoding="utf-8") as f:
            page = f.read()
        self.assertNotIn("Impressum", page)
        self.assertNotIn("og:image", page)
        self.assertNotIn("preview.png", os.listdir(plain))

    def test_every_language(self):
        quoted = r'"(?:[^"\\]|\\.)*"'
        said = set()
        for name, text in self.texts.items():
            if name.endswith(".js"):
                code = re.sub(r"^\s*//.*$", "", text, flags=re.M)
                for pattern in (r"\bt\((%s)" % quoted, r"\btone\((%s)" % quoted, r"\bplural\([^\"]*?, (%s)" % quoted, r"\bplural\([^\"]*?, %s, (%s)" % (quoted, quoted)):
                    said.update(json.loads(one) for one in re.findall(pattern, code))
        page = self.texts["index.html"]
        said.update(re.findall(r"data-t>([^<]+)<", page))
        said.update(text for text in re.findall(r'(?:title|aria-label)="([^"]+)"', page))
        said = {text for text in said if re.search(r"[^\W\d_]{2}", text)}
        self.assertGreater(len(said), 500)
        with open(os.path.join(ROOT, "demo", "texts.json"), encoding="utf-8") as f:
            own = json.load(f)
        self.assertEqual({new.rstrip('"') for new in own.pop("instead").values()} - said, set())
        self.assertEqual(set(own), set(language.LANGUAGES) - {"de"})
        for code, new in own.items():
            catalog = json.loads(self.texts[code + ".json"])["page"]
            self.assertEqual({text for text in said if text not in catalog}, set(), code)
            self.assertEqual(set(new) - said, set(), code)
            for text, other in new.items():
                self.assertEqual(sorted(re.findall(r"\{\d\}", text)), sorted(re.findall(r"\{\d\}", other)), other)
                self.assertNotRegex(other, r" [:;!?»%]", other)
                if code == "fr":
                    self.assertNotRegex(other, "[^\u00a0][:;!?»]", other)
        for text in own["en"]:   # Was es im Programm schon gibt, steht dort
            self.assertNotIn(text, json.loads(demo.read(demo.STATIC, "en.json"))["page"])

    @unittest.skipUnless(shutil.which("node"), "node fehlt")
    def test_the_save_game_fits_the_program(self):
        """Der Browser nimmt genau das an, was auch der Server annimmt"""
        odd = {"level": (0, 1, 7, 8, 1000, "7", True, None, 1.5), "stars": ("4", "3" * 120, "3" * 121, "3\n", "", 3, None), "mails": ([100], [-1], ["1"], [True], {"0": 1}, [0] * 100, [], None), "lore": ([100], [99], "x"),
               "spells": ({"SEARCH": 1}, {"a" * 11: 1}, {"idle": 100}, {"idle": -1}, {"idle": True}, {"idle": [1]}, {"<b>": 1}, {chr(97 + i): 1 for i in range(20)}, {}, [], None),
               "best": (None, {}, [], [[1, 1, 1]] * 11, [[1, 1]], [[10 ** 8, 1, 1]], [[10 ** 7, 120, 10 ** 6]], [[1, 121, 1]], [[1, 0, 1]], [["1", 1, 1]], [None], [[1, True, 1]], [[1, 1, 1, 1]])}
        odd.update({key: (1, 0, None, "", True, False) for key in ("sound", "music", "plain", "gold")})
        odd.update({key: [0, -1, .5, None, "5", True] + [10 ** n + d for n in range(1, 17) for d in (-1, 0, 1)]
                    for key in ("moves", "counted", "spent", "day", "streak", "seen", "wins", "pig", "wheel", "season", "meat")})
        odd.update({key: [None, 0, [], [0] * 3, [0] * 4, [0] * 5, [36, 36, 36, 12], [36, 36, 36, 13], [37, 0, 0, 0], [0, 0, 0, -1], [99] * 4, [100] * 4, [999] * 5, [999] * 4, [1000, 0, 0, 0], [1.5, 0, 0, 0], ["1", 0, 0, 0], [True, 0, 0, 0], {"0": 0}]
                    for key in ("ways", "told", "fails", "endless")}, chapter=[-2, -1, 0, 3, 4, None, "1", True, .5])
        firm = {"v": 1, "at": 1766700000000, "sum": 1.5e18, "have": [3, 0, 12.5], "done": False}
        odd["firm"] = [None, firm, [], "x", 0, True, {}, {"v": 1}, {"v": True, "sum": 1}, *(dict(firm, **more) for more in (
            {"sum": -1}, {"sum": 1e30}, {"sum": 1.1e30}, {"sum": "1"}, {"sum": None}, {"X": 1}, {"a" * 13: 1}, {"a1": 1}, {"a": {}}, {"a": None}, {"a": [[1]]}, {"a": [0] * 99}, {"a": [0] * 100}, {"a": [True, -1]}, {"a": []}, {"a": True},
            {chr(97 + i % 26) * (i // 26 + 6): 1 for i in range(35)}, {chr(97 + i % 26) * (i // 26 + 6): 1 for i in range(36)}))]
        stands = [STAND] + [dict(STAND, **{key: value}) for key, values in odd.items() for value in values]
        full = dict(STAND, ways=[36, 36, 36, 0], level=109, chapter=3)   # was nur zusammen stimmt
        stands += [full, dict(full, level=108), dict(full, ways=[36, 36, 35, 1]), dict(full, endless=[5, 0, 0, 0]), dict(full, endless=[0, 0, 0, 1]), dict(STAND, ways=[7, 0, 0, 0]), dict(STAND, ways=[0, 6, 0, 0]), dict(STAND, endless=[1, 0, 0, 0])]
        shutil.copy(os.path.join(ROOT, "package.json"), self.dir)
        done = subprocess.run(["node", os.path.join(HERE, "test_demo.mjs"), self.dir], input=json.dumps(stands), capture_output=True, text=True, encoding="utf-8", timeout=60)
        self.assertEqual((done.returncode, done.stderr), (0, ""))
        folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, folder)
        with open(os.path.join(folder, "c.ini"), "w", encoding="utf-8") as f:
            f.write("[filter]\nactive = no\n[web]\npassword = richtig-lang\n[account:t]\nhost = localhost\nuser = u@y.example\npassword = geheim\n")
        os.chmod(f.name, 0o600)
        db = store.Store(os.path.join(folder, "db"), "sig")
        self.addCleanup(db.close)
        site = web.Site(service.Service(f.name, db))
        for stand, taken in zip(stands, json.loads(done.stdout)):
            try:
                site.play(dict(stand, who="", rev=site.game().get("rev", 0)))
                there = True
            except web.Problem as e:
                self.assertEqual(e.status, 400)
                there = False
            self.assertEqual(taken, there, {key: stand[key] for key in stand if stand[key] != STAND[key]})


class AppDemoTest(unittest.TestCase):
    """Die Oberfläche ohne Server"""
    CANNOT = {"accounts/access", "alert", "books", "password", "report", "restore", "sniff"}   # dafür bräuchte es ein Postfach, ein Konto oder echte Mails

    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp()
        demo.build(cls.dir, "https://example.org/spam/", IMPRINT)
        cls.texts = texts_in(cls.dir)
        cls.made = int(time.time()) // 86400 * 86400 + 12 * 3600   # mittags: So rutscht keine der älteren Mails einen Tag nach hinten

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.dir)

    def run_browser(self, asks=(), colors=(), code="de"):
        shutil.copy(os.path.join(ROOT, "package.json"), self.dir)
        stand = demo.stand.stand(code, self.made)
        done = subprocess.run(["node", os.path.join(HERE, "test_app.mjs"), self.dir], input=json.dumps({"stand": stand, "now": self.made, "asks": asks, "colors": colors}), capture_output=True, text=True,
                              encoding="utf-8", timeout=60, env=dict(os.environ, TZ="UTC"))
        self.assertEqual((done.returncode, done.stderr), (0, ""))
        return json.loads(done.stdout)

    def test_everything_is_there(self):
        names = set(os.listdir(self.dir))
        self.assertTrue({"index.html", "de.html", "de-morespam.html", "en-morespam.html", "hilfe-fr.html", "datenschutz-pt-morespam.html", "preview.png", "game"} <= names)
        for name, text in self.texts.items():
            for pattern in (r'(?:\bfrom|\bimport|\bimport\()\s*"\./([^"]+)"', r"url\(([^)#]+)\)", r'(?:href|src)="([^"#?:]+)"'):
                for found in re.findall(pattern, text):
                    self.assertIn(found, names, name)
            self.assertNotRegex(text, r"""(?:href|src)="/|url\(/|href: "/|"/farbe""", name)   # sie liegt in einem Unterordner
        for name, text in self.texts.items():
            if name.endswith(".html"):
                self.assertEqual(re.findall("<!--.*?-->|{{|\ue000", text), [], name)
                self.assertEqual(set(re.findall(r'(?:href|src)="(https?://[^"]+)', text)), {"https://github.com/Gegenschuss/spamdizzle", demo.PRIVACY}, name)
                self.assertEqual(len(re.findall('<aside class="demo"', text)), 1, name)
                self.assertEqual(text.count('<script'), 1, name)
                for target, place in re.findall(r'href="([\w-]+\.html)#([\w-]+)"', text):
                    self.assertIn('id="%s"' % (place if place not in ("mails", "postfaecher", "einstellungen") else "view-" + place), self.texts[target], name)

    def test_imprint(self):
        for code in language.LANGUAGES:
            for name in "impressum-%s.html" % code, "impressum-%s-morespam.html" % code:
                self.assertIn('<p>Muster &amp; Söhne<br>\nMusterweg 1<br>\n<br>\n<a href="mailto:post@muster.example">post@muster.example</a></p>', self.texts[name])
            for page in demo.page_name("index", code, True), "hilfe-%s.html" % code, "datenschutz-%s.html" % code:
                self.assertIn('href="impressum-%s.html"' % code, self.texts[page].partition("</main>")[0 if page[0] in "dh" and "-" in page else 2], page)
        for name, text in self.texts.items():
            self.assertEqual("Muster &amp;" in text or "Muster &" in text, name.startswith("impressum-"), name)
        self.assertIn('href="../impressum-en.html"', demo.read(os.path.join(self.dir, "game"), "index.html"))

    def test_to_install(self):
        """Filter und Spiel sind zwei Apps, jede in allen Sprachen dieselbe"""
        for folder, base, pages in (self.dir, "/spam/", [demo.page_name("index", code, serious) for code in language.LANGUAGES for serious in (True, False)]), (os.path.join(self.dir, "game"), "/spam/game/", ["index.html"]):
            for page in pages:
                name, = re.findall(r'rel="manifest" href="([^"]+)"', demo.read(folder, page))
                about = json.loads(demo.read(folder, name))
                self.assertEqual((about["id"], about["scope"], about["display"]), (base, "./", "standalone"))
                self.assertIn(about["start_url"].partition("?")[0], (page, "./"))
                self.assertEqual({icon["src"] for icon in about["icons"]}, {"symbol.png"})
        with open(os.path.join(self.dir, "symbol.png"), "rb") as app, open(os.path.join(self.dir, "game", "symbol.png"), "rb") as game:
            self.assertNotEqual(app.read(), game.read())
        self.assertEqual(json.loads(demo.read(self.dir, "app-en.webmanifest"))["start_url"], "index.html?lang=en")   # ohne das ginge es in der Sprache des Browsers los
        self.assertEqual(json.loads(demo.read(os.path.join(self.dir, "game"), "app-en.webmanifest"))["name"], "Tin Frenzy")

    def test_without_an_imprint(self):
        plain = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, plain)
        demo.app(plain)
        self.assertNotIn("preview.png", os.listdir(plain))
        for name, text in texts_in(plain).items():
            if name.endswith(".html"):
                self.assertNotIn("og:image", text)
                self.assertNotIn("impressum-", text)
                self.assertNotIn("/impressum", text)
                self.assertNotRegex(text.partition("<footer")[2], "Impressum|Legal notice")
        self.assertIn("steht im Impressum, falls", texts_in(plain)["datenschutz-de.html"])   # mitten im Satz bleibt das Wort stehen

    def test_every_language(self):
        own = json.loads(demo.read(demo.APP, "texts.json"))
        self.assertEqual(set(own), set(language.LANGUAGES) - {"de"})
        self.assertEqual({tuple(texts) for texts in own.values()}, {tuple(own["en"])})
        for code, texts in own.items():
            shown = json.dumps(json.loads(self.texts["stand-%s.json" % code])["says"], ensure_ascii=False)
            shown = re.sub(r'"(?:[^"\\]|\\.)*": ', "", shown) + "".join(text for name, text in self.texts.items() if re.search(r"(^|-)%s(-morespam)?\.html" % code, name) or code == "en" and name == "index.html")
            for text, new in texts.items():
                self.assertEqual(sorted(re.findall(r"\{\d\}", text)), sorted(re.findall(r"\{\d\}", new)), new)
                self.assertNotIn(text, shown, code)
                self.assertIn(demo.html.escape(new) if "IMAP" in new else new, shown, code)
                if code == "fr":
                    self.assertNotRegex(new, "[^\u00a0][:;!?»]")
        told = demo.stand.mails()
        self.assertEqual(set(told), set(language.LANGUAGES))
        shape = lambda one: {group: [row[:3] + row[5:] if group == "fresh" else len(row) if isinstance(row, list) else 1 for row in rows] for group, rows in one.items()}
        for code, one in told.items():
            self.assertEqual(shape(one), shape(told["de"]), code)
            for address in re.findall(r"[\w.+-]+@[\w.-]+", json.dumps(one)):
                self.assertTrue(address.endswith(".example"), address)   # solche Adressen gibt es nie wirklich
        stands = [json.loads(self.texts["stand-%s.json" % code]) for code in language.LANGUAGES]
        for one in stands:   # wer umschaltet, findet dieselben Mails wieder, nur in anderer Sprache
            self.assertEqual([(mail["id"], mail["label"], mail["account"], mail["score"], mail["fixed"]) for mail in one["mails"]], [(mail["id"], mail["label"], mail["account"], mail["score"], mail["fixed"]) for mail in stands[0]["mails"]])

    def test_every_request_has_an_answer(self):
        """Fragt das Programm etwas Neues, muss auch die Demo davon wissen"""
        asked = set()
        for name in os.listdir(demo.STATIC):
            if name.endswith(".js"):
                asked.update(re.sub(r"\$\{[^}]+\}|\?.*", "", one).strip("/") for one in re.findall(r"""\b(?:api|act)\(["`]([^"`]+)["`]""", demo.read(demo.STATIC, name)))
        self.assertTrue({"overview", "settings", "accounts/check", "books/sync", "mails"} <= asked, asked)
        script = demo.read(demo.APP, "answers.js")
        known = {one.strip('"') for one in re.findall(r"""(?m)^    ("[a-z/]+"|[a-z]+): (?:\(|save|dress|account)""", script)} | {"overview", "dots", "words", "settings", "mails", "doubts", "game", "met", "login", "logout", "accounts", "dieter"}
        self.assertEqual(asked - known - self.CANNOT - {"mails//sender", "text"}, set())

    @unittest.skipUnless(shutil.which("node"), "node fehlt")
    def test_the_same_answers_as_the_program(self):
        """Dieselben Fragen und Klicks hier und dort, danach muss auf beiden Seiten dasselbe stehen"""
        lists = ["mails?" + urlencode(query) for query in ({}, {"kind": "open"}, {"kind": "spam"}, {"kind": "wrong"}, {"kind": "ham", "account": "club"}, {"kind": "all", "before": "200"}, {"text": "paket ZUG"}, {"text": "@led", "kind": "open"}, {"account": "anna"},
                                                           {"kind": "all", "text": "100%"})]
        looks = ["overview", "dots", "words", "doubts", "settings", *lists, "mails/343", "mails/341", "mails/120", "mails/343/text", "mails/120/text"]
        with tempfile.TemporaryDirectory() as folder:
            site = demo.stand.opened("de", folder, self.made)
            self.addCleanup(site.store.close)
            site.store.db.execute("UPDATE books SET ok=?", (self.made,))
            told, hers = site.doubts(), next(row[0] for row in site.store.outcomes() if row[5 + 1] == "anna")
            looks += ["doubts/%s/text" % told[-1]["key"]]
            clicks = [("settings", {"spam_threshold": .95, "ham_days": 5, "color": "#1f5a43", "theme": "dark", "alert": "club"}), ("settings", {"block": {"add": ["neu.example"], "remove": ["kredit@sofort-geld.example"]}}),
                      ("mails/343", {"spam": False}), ("mails/340", {"spam": True}), ("mails/342/sender", {"list": "allow"}), ("mails/343/sender", {"list": "block"}), ("doubts", {"key": told[0]["key"], "spam": True}),
                      ("doubts", {"key": told[1]["key"], "spam": True}), ("accounts", {"name": "studio", "active": False, "news_folder": "", "report": "de"}), ("books/delete", {"name": "contacts.studio-nord.example"}),
                      ("settings", {"serious": False}), ("dieter", {"name": "Kim"}), ("dieter", {"on": {"hat": "crown#f7c232"}}), ("dieter", {"keep": "Sonntag", "look": {"hat": "crown#f7c232"}}), ("dieter", {"rename": "Sonntag", "to": "Montag"})]
            wrong = [("mails/%d" % hers, None), ("mails/9999", None), ("settings", {"block": {"add": ["kein eintrag"], "remove": []}}), ("doubts", {"key": told[0]["key"], "spam": True}),
                     *((path, {"name": "studio"}) for path in sorted(self.CANNOT)), ("accounts", {"name": "studio", "host": "imap.fremd.example"}), ("accounts", {"name": "neu", "new": True, "user": "a@b.example", "password": "x"})]
            found = self.run_browser([(look, None) for look in looks] + clicks + [(look, None) for look in looks] + wrong)["answers"]
            words = site.words["de"]

            def ask(path):
                way, _, query = path.partition("?")
                if way.endswith("/text"):
                    return site.letter(int(way.split("/")[1])) if way[0] == "m" else site.doubted(way.split("/")[1])
                if way.startswith("mails/"):
                    return site.mail(int(way[6:]), "", words)
                return site.mails(dict(parse_qsl(query))) if way == "mails" else getattr(site, {"words": "vocabulary"}.get(way, way))()

            def compare(answers, learned=0):
                for look, (status, body) in zip(looks, answers):
                    real = json.loads(json.dumps(ask(look)))
                    if look == "overview":   # Name der Maschine und Kennung sind eigene, gelernt wird im Programm erst danach, und im Bauch liegt hier nur ein Köder
                        self.assertEqual(body["learned"]["spam"] + body["learned"]["ham"], real["learned"]["spam"] + real["learned"]["ham"] + learned)
                        for one in (body, real):
                            for key in ("machine", "stamp", "learned", "belly", "medals"):
                                one.pop(key)
                            for year in one["years"].values():
                                year.pop("decided", None)   # zeigt niemand an
                            one["years"] = {year: counts for year, counts in one["years"].items() if counts}   # am Neujahrstag hat das neue noch nichts
                    if look == "settings":
                        for one in (body, real):
                            for key in ("address", "file"):
                                one.pop(key)
                        body["dieter"]["photo"] = real["dieter"]["photo"]
                    self.assertEqual((status, body), (200, real), look)

            self.assertEqual(found[0][1]["medals"], [])
            compare(found)
            self.assertEqual([len(found[looks.index(look)][1]) for look in (lists[1], lists[3], lists[8])], [6, 3, 0])
            site.look = lambda account: {"problem": ""}   # hinter den Postfächern steckt kein Server
            real = {"settings": site.save_general, "dieter": site.dress, "books/delete": site.delete_book, "accounts": site.save_account}
            for path, body in clicks:
                if path in real:
                    real[path](body)
                elif path.endswith("/sender"):
                    site.sort_sender(int(path.split("/")[1]), body["list"])
                elif path == "doubts":
                    label = "spam" if body["spam"] else "ham"
                    doubt = next(one for one in site.store.doubts() if one["key"] == body["key"])
                    if doubt["label"] != label:
                        site.store.fix(doubt["id"], label)
                    site.store.settle_doubt(body["key"], label)
                else:
                    site.store.fix(int(path[6:]), "spam" if body["spam"] else "ham")   # das Postfach dahinter gibt es hier nicht
            site.service.workers = [demo.stand.SimpleNamespace(account=account, problem="", healthy=True) for account in site.cfg.accounts]
            done, after = found[len(looks):len(looks) + len(clicks)], found[len(looks) + len(clicks):]
            self.assertEqual([status for status, _ in done], [200] * len(clicks))
            self.assertEqual([body.get("result") for _, body in done if "result" in body], ["moved", "moved", "kept", "moved"])
            self.assertEqual({row[0] for row in after[0][1]["medals"]}, set(demo.stand.mascot.MEDALS))
            compare(after, learned=3)
            self.assertEqual([status for status, _ in after[len(looks):]], [403, 404, 400, 404] + [400] * (len(wrong) - 4))

    @unittest.skipUnless(shutil.which("node"), "node fehlt")
    def test_the_same_colors_as_the_program(self):
        draw = random.Random(7)
        colors = ["", "#1f5a43", "#a9cf6a", "#f0cf4a", "#000000", "#ffffff", "#808080", "#ff0000", *("#%06x" % draw.randrange(2 ** 24) for _ in range(60))]
        asks = [(color, theme, serious) for color in colors for theme in palette.THEMES for serious in (True, False)]
        plain = [palette.defaults(demo.read(demo.STATIC, name)) for name in ("app.css", "dieter.css")]
        both = tuple(dict(a, **b) for a, b in zip(*plain)), plain[0]
        for ask, css in zip(asks, self.run_browser(colors=asks)["colors"]):
            self.assertEqual(css, palette.stylesheet(both[ask[2]], *ask), ask)

    def test_the_page_uses_only_what_the_server_sends(self):
        """Einmal fiel ein Feld weg, das nur settings.js las: Da rechneten die Regler nichts mehr vor, und niemand merkte es"""
        with tempfile.TemporaryDirectory() as folder:
            site = demo.stand.opened("de", folder)
            sent = set(site.dots()[0])
            site.store.close()
        used = set()
        for name in ("app", "core", "overview", "settings", "year", "dieter"):
            used.update(re.findall(r"\bd(?:ot)?\.([a-z]+)", demo.read(demo.STATIC, name + ".js")))
        self.assertTrue({"learned", "truth", "score"} <= used)
        self.assertEqual(used - sent - {"sum"}, set())


if __name__ == "__main__":
    unittest.main()
