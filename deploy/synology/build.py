#!/usr/bin/env python3
"""Packt das Paket für Synology DSM 7: deploy/synology/build.py [ORDNER]   -> ORDNER/spamdizzle-VERSION.spk

Ein Paket ist ein tar-Archiv: INFO (was das Paket-Zentrum anzeigt), package.tgz (das Programm), scripts (was DSM beim Installieren,
Starten und Entfernen aufruft), conf (unter welchem Nutzer es läuft, nie root) und die Fragen in WIZARD_UIFILES. Weil alles
Python ist, braucht es Synologys Werkzeuge nicht, und ein Paket passt für jedes Modell."""

import gzip
import io
import json
import os
import re
import sys
import tarfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
NAME, PORT = "spamdizzle", 8377
SCRIPTS = "preinst", "postinst", "preuninst", "postuninst", "preupgrade", "postupgrade", "start-stop-status"
LANGUAGES = {"enu": "en", "ger": "de", "fre": "fr", "spn": "es", "ptb": "pt", "ptg": "pt"}   # DSM kennt sechs davon, das Programm fünf
TEXTS = {
    "about": {"de": "Lernender Spamfilter für IMAP-Postfächer. Er lernt aus deinen Ordnern, räumt Spam in den Spamordner und löscht keine deiner Mails.",
              "en": "A learning spam filter for IMAP mailboxes. It learns from your folders, moves spam to the spam folder and deletes none of your emails.",
              "es": "Un filtro de spam que aprende, para buzones IMAP. Aprende de tus carpetas, mueve el spam a su carpeta y no borra ninguno de tus correos.",
              "fr": "Un filtre antispam qui apprend, pour les boîtes IMAP. Il apprend de tes dossiers, range le spam dans son dossier et ne supprime aucun de tes e-mails.",
              "pt": "Um filtro de spam que aprende, para caixas de correio IMAP. Aprende com as tuas pastas, move o spam para a pasta dele e não apaga nenhum dos teus e-mails."},
    "setup": {"de": "Einrichten", "en": "Setup", "es": "Configuración", "fr": "Configuration", "pt": "Configuração"},
    "choose": {"de": "Mit diesem Passwort meldest du dich gleich in spamdizzle an. Es braucht mindestens 8 Zeichen. Bleibt das Feld leer, denkt sich das Paket eines aus und zeigt es am Ende an.",
               "en": "You will use this password to sign in to spamdizzle. It needs at least 8 characters. If you leave it empty, the package makes one up and shows it at the end.",
               "es": "Con esta contraseña entrarás en spamdizzle. Necesita al menos 8 caracteres. Si la dejas vacía, el paquete inventa una y la muestra al final.",
               "fr": "Ce mot de passe te servira à te connecter à spamdizzle. Il faut au moins 8 caractères. Si tu laisses le champ vide, le paquet en invente un et l'affiche à la fin.",
               "pt": "É com esta palavra-passe que entras no spamdizzle. Precisa de pelo menos 8 caracteres. Se a deixares vazia, o pacote inventa uma e mostra-a no fim."},
    "password": {"de": "Passwort", "en": "Password", "es": "Contraseña", "fr": "Mot de passe", "pt": "Palavra-passe"},
    "look": {"de": "Aussehen, später jederzeit änderbar:", "en": "The look, which you can change at any time:", "es": "El aspecto, que puedes cambiar cuando quieras:",
             "fr": "L'apparence, modifiable à tout moment :", "pt": "O aspeto, que podes mudar quando quiseres:"},
    "fun": {"de": "Bunt, mit Dieter, der Dose, und spammigen Spielen", "en": "Colourful, with Dieter the tin and spammy games", "es": "Colorido, con Dieter, la lata, y juegos de spam",
            "fr": "Coloré, avec Dieter, la boîte de conserve, et des jeux bien spam", "pt": "Colorido, com o Dieter, a lata, e jogos cheios de spam"},
    "trial": {"de": "Der Filter beginnt im Probelauf: Er ändert an deinen Postfächern nichts, bis du ihn auf „Aktiv“ stellst.",
              "en": "The filter starts in trial mode: it changes nothing in your mailboxes until you switch it to “Active”.",
              "es": "El filtro empieza en modo de prueba: no cambia nada en tus buzones hasta que lo pongas en «Activo».",
              "fr": "Le filtre démarre en mode d'essai : il ne change rien dans tes boîtes aux lettres tant que tu ne l'as pas mis sur « Actif ».",
              "pt": "O filtro começa em modo de teste: não muda nada nas tuas caixas de correio até o pores em «Ativo»."},
    "remove": {"de": "Deinstallieren", "en": "Uninstall", "es": "Desinstalar", "fr": "Désinstaller", "pt": "Desinstalar"},
    "keep": {"de": "Deine Mails bleiben, wo sie sind. Ohne Haken bleiben auch Einstellungen und Gelerntes auf dem NAS und sind nach einer neuen Installation wieder da.",
             "en": "Your emails stay where they are. Unless you tick the box, the settings and learned data stay on the NAS, too, and are back after installing again.",
             "es": "Tus correos se quedan donde están. Si no marcas la casilla, los ajustes y lo aprendido también se quedan en el NAS y vuelven al instalarlo de nuevo.",
             "fr": "Tes e-mails restent où ils sont. Si tu ne coches pas la case, les réglages et ce que le filtre a appris restent aussi sur le NAS et reviennent après une nouvelle installation.",
             "pt": "Os teus e-mails ficam onde estão. Se não marcares a caixa, as definições e o que foi aprendido também ficam no NAS e voltam quando instalares de novo."},
    "wipe": {"de": "Auch Einstellungen, Passwörter und alles Gelernte löschen", "en": "Also delete the settings, passwords and everything learned", "es": "Borrar también los ajustes, las contraseñas y todo lo aprendido",
             "fr": "Supprimer aussi les réglages, les mots de passe et tout ce qui a été appris", "pt": "Apagar também as definições, as palavras-passe e tudo o que foi aprendido"},
}


def read(*path):
    with open(os.path.join(ROOT, *path), "rb") as f:
        return f.read()


def version():
    return re.search(r'__version__ = "([\d.]+)"', read("spamdizzle", "__init__.py").decode()).group(1)


def info(size):
    fields = {"package": NAME, "version": version() + "-1", "os_min_ver": "7.0-40000", "arch": "noarch", "maintainer": "Gegenschuss", "maintainer_url": "https://github.com/Gegenschuss/spamdizzle",
              "displayname": NAME, "description": TEXTS["about"]["en"], **{"description_" + dsm: TEXTS["about"][code] for dsm, code in LANGUAGES.items()},
              "dsmuidir": "ui", "dsmappname": "com.gegenschuss.spamdizzle", "adminprotocol": "http", "adminport": str(PORT), "adminurl": "/",
              "checkport": "no",   # läuft der Filter noch ohne Paket, wartet die neue Weboberfläche einfach, bis der Port frei ist
              "extractsize": str(size // 1024), "create_time": time.strftime("%Y%m%d-%H:%M:%S")}
    return "".join('%s="%s"\n' % pair for pair in fields.items()).encode()


def wizards():
    """{Datei: Inhalt}. Ohne Endung gilt sie für jede Sprache, die keine eigene hat."""
    out = {}
    for ending, code in [("", "en")] + [("_" + dsm, code) for dsm, code in LANGUAGES.items()]:
        say = {key: words[code] for key, words in TEXTS.items()}
        install = [{"step_title": say["setup"], "items": [
            {"type": "password", "desc": say["choose"], "subitems": [{"key": "wizard_password", "desc": say["password"], "defaultValue": "", "validator": {"allowBlank": True, "minLength": 8}}]},
            {"type": "multiselect", "desc": say["look"], "subitems": [{"key": "wizard_morespam", "desc": say["fun"], "defaultValue": False}]},
            {"desc": say["trial"]}]}]
        remove = [{"step_title": say["remove"], "items": [
            {"desc": say["keep"]}, {"type": "multiselect", "subitems": [{"key": "wizard_delete_data", "desc": say["wipe"], "defaultValue": False}]}]}]
        for name, page in (("install", install), ("uninstall", remove)):
            out["WIZARD_UIFILES/%s_uifile%s" % (name, ending)] = json.dumps(page, ensure_ascii=False, indent=1).encode()
    return out


def program():
    """{Datei: Inhalt} für /var/packages/spamdizzle/target"""
    files = {name: read(name) for name in ("LICENSE", "config.example.ini", "config.example.en.ini", "bin/spamdizzle")}
    for name in ("filter", "dauerlauf"):
        files[name] = read("deploy", "synology", name)
    for folder, inner, names in os.walk(os.path.join(ROOT, "spamdizzle")):
        inner[:] = sorted(one for one in inner if one != "__pycache__")
        for name in sorted(names):
            path = os.path.relpath(os.path.join(folder, name), ROOT)
            if not name.startswith("."):
                files[path.replace(os.sep, "/")] = read(path)
    link = {"type": "url", "title": NAME, "desc": TEXTS["about"]["en"], "icon": "icon_256.png", "protocol": "http", "port": str(PORT), "url": "/", "allUsers": True}
    files["ui/config"] = json.dumps({".url": {"com.gegenschuss.spamdizzle": link}}, indent=1).encode()
    files["ui/icon_256.png"] = read("deploy", "synology", "PACKAGE_ICON_256.PNG")
    files["conf/spamdizzle.sc"] = ('[%s]\ntitle="%s"\ndesc="%s"\nport_forward="no"\ndst.ports="%d/tcp"\n' % (NAME, NAME, NAME, PORT)).encode()
    return files


def pack(files, runs):
    """-> tar-Archiv. runs: was sich ausführen lässt"""
    out, folders = io.BytesIO(), set()
    with tarfile.open(fileobj=out, mode="w", format=tarfile.GNU_FORMAT) as tar:
        def add(name, content=None):
            item = tarfile.TarInfo(name)
            item.uname = item.gname = "root"
            item.mtime = int(time.time())
            item.type, item.mode = (tarfile.DIRTYPE, 0o755) if content is None else (tarfile.REGTYPE, 0o755 if name in runs else 0o644)
            item.size = len(content or b"")
            tar.addfile(item, io.BytesIO(content or b""))
        for name, content in files.items():
            parts = name.split("/")[:-1]
            for i in range(1, len(parts) + 1):
                folder = "/".join(parts[:i])
                if folder not in folders:
                    folders.add(folder)
                    add(folder)
            add(name, content)
    return out.getvalue()


def build(target="."):
    files = program()
    files = {"INFO": info(sum(map(len, files.values()))), "package.tgz": gzip.compress(pack(files, ("bin/spamdizzle", "filter", "dauerlauf"))),
             **{"scripts/" + name: read("deploy", "synology", "scripts", name) for name in SCRIPTS},
             "conf/privilege": json.dumps({"defaults": {"run-as": "package"}, "username": NAME, "groupname": NAME}, indent=1).encode(),
             "conf/resource": json.dumps({"port-config": {"protocol-file": "conf/spamdizzle.sc"}}, indent=1).encode(), **wizards(),
             "LICENSE": read("LICENSE"), "PACKAGE_ICON.PNG": read("deploy", "synology", "PACKAGE_ICON.PNG"), "PACKAGE_ICON_256.PNG": read("deploy", "synology", "PACKAGE_ICON_256.PNG")}
    os.makedirs(target, exist_ok=True)
    path = os.path.join(target, "%s-%s.spk" % (NAME, version()))
    with open(path, "wb") as f:
        f.write(pack(files, ["scripts/" + name for name in SCRIPTS]))
    return path


if __name__ == "__main__":
    if len(sys.argv) > 2 or sys.argv[1:2] in (["-h"], ["--help"]):
        sys.exit(__doc__)
    made = build(*sys.argv[1:])
    print("%s: %d KB" % (made, os.path.getsize(made) // 1024))
