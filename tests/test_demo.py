"""Die Demoseite des Spiels: Ist alles dabei, spricht sie alle Sprachen, und passt ihr Spielstand zum Programm?"""

import glob
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from spamdizzle import language, service, store, web

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("demo_build", os.path.join(ROOT, "demo", "build.py"))
demo = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(demo)

STAND = dict(level=7, stars="321303", mails=[0, 5, 23], spells={"search": 2, "idle": 0}, sound=True, music=False, ways=[6, 0, 0, 0], told=[4, 0, 0, 0, 0], fails=[2, 0, 0, 0], endless=[0, 0, 0, 0], chapter=0, moves=99, counted=1234, spent=999999, day=20812, streak=3, plain=True, seen=6,
             wins=4, pig=30, wheel=20812, season=24323, meat=17, gold=True, lore=[0, 5], poems=[2, 12, 40, 41], firm=None, best=[[12340, 5, 20812]])


class DemoTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp()
        demo.build(cls.dir, "https://example.org/spiel/", "https://example.org/impressum")
        cls.texts = {}
        for path in glob.glob(os.path.join(cls.dir, "*")):
            if path.endswith((".html", ".js", ".css", ".json", ".svg")):
                with open(path, encoding="utf-8") as f:
                    cls.texts[os.path.basename(path)] = f.read()

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.dir)

    def test_everything_is_there(self):
        names = set(os.listdir(self.dir))
        for name, text in self.texts.items():
            for pattern in (r'(?:\bfrom|\bimport|\bimport\()\s*"\./([^"]+)"', r"url\(([^)#]+)\)", r'(?:href|src)="([^"#?:]+)"'):
                for found in re.findall(pattern, text):
                    self.assertIn(found, names, name)
        self.assertEqual(names & {"app.js", "book.js", "wardrobe.js", "medals.js", "hilfe.html", "seite.html"}, set())   # nur das Spiel, nicht das Programm
        for font in {re.split("[-.]", name)[0] for name in names if name.endswith(".woff2")}:   # ihre Lizenz verlangt, dass der Text dabei liegt
            self.assertIn("SIL OPEN FONT LICENSE", demo.read(self.dir, font + "-OFL.txt"), font)

    def test_nothing_from_outside(self):
        """Sie lädt nichts von anderen Servern und läuft in jedem Unterordner"""
        for name, text in self.texts.items():
            found = set(re.findall(r"https?://[^\s\"'`)<]+", text)) - {"http://www.w3.org/2000/svg"}
            self.assertEqual(found, {"https://github.com/Gegenschuss/spamdizzle", "https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement",
                                     "https://example.org/spiel/preview.png", "https://example.org/impressum"} if name == "index.html" else set(), name)
            self.assertNotRegex(text, r'(?:href|src)="/|url\(/')
        self.assertEqual(re.findall("<!--.*?-->", self.texts["index.html"]), [])
        plain = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, plain)
        demo.build(plain)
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


if __name__ == "__main__":
    unittest.main()
