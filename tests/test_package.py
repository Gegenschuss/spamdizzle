"""Das Paket für Synology: Steckt alles darin, und tun seine Skripte beim Installieren, Starten, Aktualisieren und Entfernen das Richtige?"""

import http.client
import importlib.util
import io
import json
import os
import shutil
import socket
import subprocess
import sys
import tarfile
import tempfile
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from spamdizzle import __version__, config, language

_spec = importlib.util.spec_from_file_location("package_build", os.path.join(ROOT, "deploy", "synology", "build.py"))
package = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(package)


def alive(pid):
    """Die Zeile aus der Prozessliste, leer wenn er beendet ist. In Containern bleiben beendete Prozesse als Zombie (Z) stehen, weil sie niemand abholt."""
    row = subprocess.run(["ps", "-p", str(pid), "-o", "stat=,args="], stdout=subprocess.PIPE, text=True).stdout.strip()
    return "" if row.startswith("Z") else row


class PackageTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp()
        cls.addClassCleanup(shutil.rmtree, cls.dir)
        with tarfile.open(package.build(cls.dir)) as spk:
            cls.modes = {one.name: one.mode for one in spk}
            cls.files = {one.name: spk.extractfile(one).read() for one in spk if one.isfile()}
        with tarfile.open(fileobj=io.BytesIO(cls.files["package.tgz"])) as tgz:
            cls.program = {one.name: one.mode for one in tgz if one.isfile()}
            cls.target = os.path.join(cls.dir, "target")
            tgz.extractall(cls.target)
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            cls.port = probe.getsockname()[1]

    def setUp(self):
        self.var = tempfile.mkdtemp(dir=self.dir)
        self.said = os.path.join(self.var, "gesagt")

    def script(self, name, status="INSTALL", **more):
        """Ruft ein Skript auf, wie DSM es tut -> (Rückgabewert, was der Nutzer liest)"""
        open(self.said, "w").close()
        env = dict(PATH=os.environ["PATH"], SYNOPKG_PKGDEST=self.target, SYNOPKG_PKGVAR=self.var, SYNOPKG_TEMP_LOGFILE=self.said, SYNOPKG_PKG_STATUS=status, SYNOPKG_DSM_LANGUAGE="ger", PAUSE="1")
        env.update(more)
        name, *args = name.split()
        done = subprocess.run(["sh", os.path.join(ROOT, "deploy", "synology", "scripts", name)] + args, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, encoding="utf-8", timeout=60)
        self.assertEqual(done.stderr, "", name)
        with open(self.said, encoding="utf-8") as f:
            return done.returncode, f.read()

    @property
    def config(self):
        return os.path.join(self.var, ".config", "spamdizzle", "config.ini")

    def test_everything_is_in_it(self):
        info = dict(line.split("=", 1) for line in self.files["INFO"].decode().splitlines())
        self.assertEqual((info["package"], info["version"], info["arch"]), ('"spamdizzle"', '"%s-1"' % __version__, '"noarch"'))
        for value in info.values():
            self.assertRegex(value, r'^"[^"]*"$')
        self.assertEqual(json.loads(self.files["conf/privilege"])["defaults"], {"run-as": "package"})   # nie root
        for name in package.SCRIPTS:
            self.assertEqual(self.modes["scripts/" + name], 0o755)
        self.assertEqual({name for name, mode in self.program.items() if mode != 0o644}, {"bin/spamdizzle", "filter", "dauerlauf"})
        self.assertLessEqual({"spamdizzle/engine.py", "spamdizzle/static/app.js", "spamdizzle/static/pt.json", "config.example.ini", "ui/config", "conf/spamdizzle.sc"}, set(self.program))
        self.assertEqual([name for name in self.program if "__pycache__" in name or "tests" in name or name.startswith(".")], [])
        self.assertIn(json.loads(open(os.path.join(self.target, "ui", "config"), encoding="utf-8").read())[".url"]["com.gegenschuss.spamdizzle"]["icon"], [name[3:] for name in self.program])

    def test_wizards_speak_every_language(self):
        for key, words in package.TEXTS.items():
            self.assertEqual(set(words), set(language.LANGUAGES), key)
        for kind, keys in (("install", {"wizard_password", "wizard_morespam"}), ("uninstall", {"wizard_delete_data"})):
            for ending in [""] + ["_" + code for code in package.LANGUAGES]:
                page = json.loads(self.files["WIZARD_UIFILES/%s_uifile%s" % (kind, ending)])
                self.assertEqual({one["key"] for step in page for item in step["items"] for one in item.get("subitems", [])}, keys)

    def test_first_installation(self):
        self.assertEqual(self.script("preinst"), (0, ""))
        code, said = self.script("postinst", wizard_password="richtig lang % #;ä", wizard_morespam="true")
        web = config.load(self.config).web
        self.assertEqual((code, web.password, web.serious, web.listen, config.load(self.config).active), (0, "richtig lang % #;ä", False, "0.0.0.0", False))
        self.assertNotIn("richtig", said)
        self.assertEqual((os.stat(self.config).st_mode & 0o777, os.stat(os.path.dirname(self.config)).st_mode & 0o777), (0o600, 0o700))

    def test_makes_up_a_password(self):
        for wanted in ("", "kurz", "am Rand  "):
            shutil.rmtree(os.path.join(self.var, ".config"), ignore_errors=True)
            _, said = self.script("postinst", wizard_password=wanted, SYNOPKG_DSM_LANGUAGE="enu")
            web = config.load(self.config).web
            self.assertIn("Password for spamdizzle: %s " % web.password, said)
            self.assertTrue(web.serious)

    def test_update_and_removal_keep_the_data(self):
        self.script("postinst", wizard_password="richtig-lang")
        with open(self.config, encoding="utf-8") as f:
            before = f.read()
        for name, status in (("preupgrade", "UPGRADE"), ("preuninst", "UPGRADE"), ("postuninst", "UPGRADE"), ("preinst", "UPGRADE"), ("postinst", "UPGRADE"), ("postupgrade", "UPGRADE"),
                             ("preuninst", "UNINSTALL"), ("postuninst", "UNINSTALL"), ("preinst", "INSTALL"), ("postinst", "INSTALL")):
            # auch wenn der Haken von irgendwoher noch in der Umgebung steht: Ein Update löscht nichts
            code, said = self.script(name, status, **{"wizard_delete_data": "true"} if status == "UPGRADE" else {"wizard_password": "ganz-anderes"})
            self.assertEqual(code, 0, name)
            with open(self.config, encoding="utf-8") as f:
                self.assertEqual(f.read(), before, (name, status))
        self.assertIn("von früher", said)
        self.script("postuninst", "UNINSTALL", wizard_delete_data="true")
        self.assertEqual(sorted(os.listdir(self.var)), ["gesagt"])

    def test_runs_and_stops(self):
        self.script("postinst", wizard_password="richtig-lang")
        config.edit(self.config, {"web": {"port": str(self.port), "listen": "127.0.0.1"}})
        self.addCleanup(self.script, "start-stop-status stop")
        self.assertEqual(self.script("start-stop-status status")[0], 3)
        self.assertEqual(self.script("start-stop-status start")[0], 0)

        def answers():
            end = time.monotonic() + 90   # er läuft mit niedriger Priorität, und nebenan laufen vielleicht alle anderen Tests
            while time.monotonic() < end:
                try:
                    page = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
                    page.request("GET", "/")
                    return page.getresponse().status
                except (OSError, http.client.HTTPException):
                    time.sleep(.1)
            log = os.path.join(self.var, "filter.log")
            self.fail("keine Antwort. Protokoll: %s Prozesse: %s" % (open(log, encoding="utf-8").read() if os.path.exists(log) else "keins",
                                                                     subprocess.run(["ps", "-A", "-o", "pid,ppid,ni,args"], stdout=subprocess.PIPE, text=True).stdout[-3000:]))
        self.assertEqual(answers(), 200)
        self.assertEqual(self.script("start-stop-status status")[0], 0)
        with open(os.path.join(self.var, "filter.pid"), encoding="utf-8") as f:
            first = f.read()
        self.script("start-stop-status start")   # zweimal gestartet läuft er trotzdem nur einmal
        with open(os.path.join(self.var, "filter.pid"), encoding="utf-8") as f:
            self.assertEqual(f.read(), first)
        env = dict(os.environ, SYNOPKG_PKGVAR=self.var)
        out = subprocess.run([os.path.join(self.target, "filter"), "status"], env=env, stdout=subprocess.PIPE, text=True, encoding="utf-8", timeout=90).stdout
        self.assertIn("Probelauf", out)   # Befehle finden die Daten des Pakets, in der Sprache von DSM

        children = lambda: [int(row.split()[0]) for row in subprocess.run(["ps", "-A", "-o", "pid=,ppid="], stdout=subprocess.PIPE, text=True).stdout.splitlines() if row.split()[1] == first.strip()]
        os.kill(children()[0], 9)   # abgestürzt
        time.sleep(.3)
        self.assertEqual(answers(), 200)   # und wieder da
        filters = children()
        start = time.monotonic()
        self.assertEqual(self.script("start-stop-status stop")[0], 0)
        self.assertLess(time.monotonic() - start, 44)   # danach griffe das Skript hart durch
        for one in filters + [int(first)]:
            self.assertEqual(alive(one), "")
        self.assertEqual(self.script("start-stop-status status")[0], 3)
        with open(os.path.join(self.var, "filter.log"), encoding="utf-8") as f:
            self.assertIn("beendet", f.read().splitlines()[-1])
        with open(os.path.join(self.var, "filter.pid"), "w", encoding="utf-8") as f:   # Stromausfall: Die Nummer gehört jetzt jemand anderem
            f.write("%d\n" % os.getpid())
        self.assertEqual(self.script("start-stop-status status")[0], 1)
        self.script("start-stop-status stop")   # und den lässt er in Ruhe


if __name__ == "__main__":
    unittest.main()
