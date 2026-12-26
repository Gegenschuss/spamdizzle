"""Das Maskottchen. In allen Texten heißt es Dieter, gezeigt wird dafür der Name, den es hier wirklich trägt.

Angezogen wird es, wie man will, deshalb ist nirgends von „er“ oder „sie“ die Rede, in keiner Sprache. Kostüme
und Einzelteile verdient es sich mit den Medaillen. Welches Teil es mit welcher gibt, steht in static/parts.js.
"""

import base64
import json
import random
import re
import sqlite3
import time

NAMES = ("Dieter", "Klaus", "Hans", "Rainer", "Horst", "Günther", "Heinz", "Uwe", "Helga", "Gerda", "Heidi", "Renate", "Ursula", "Hildegard",
         "Elfriede", "Wilma", "Uli", "Toni", "Conny", "Kim", "Kai", "Sascha", "Robin", "Luca")
# Kostüm aus static/parts.js: (was dafür zählt, wie viel davon). Es zählt nur, was der Filter von sich aus tut oder was ihm
# beim Lernen hilft. Nichts davon soll jemanden dazu bringen, mehr zu klicken oder einen Irrtum lieber nicht zu melden.
# "learned": 100 von 100 heißt, dass er genug gelernt hat, um zu urteilen. Der Rest steht in store.py unter „Mitzählen“.
MEDALS = {
    "butcher": ("eaten", 1), "rocker": ("eaten", 10), "punk": ("eaten", 100), "street": ("eaten", 500), "premiere": ("eaten", 1000), "king": ("eaten", 5000),
    "uncle": ("kept", 100), "angel": ("kept", 1000), "ballet": ("kept", 10000),
    "tourist": ("days", 7), "farmer": ("days", 30), "captain": ("days", 100), "boss": ("days", 365),
    "professor": ("learned", 100), "lady": ("decided", 1), "hippie": ("decided", 25),
    "hero": ("fakes", 1), "vampire": ("night", 10), "viking": ("feast", 15),
    "olympus": ("all", 1000),   # alle anderen, und dazu tausend Arbeitstage: Die soll schwer sein
}


def load(store, who=""):
    """-> {"name": ..., "on": was es trägt, "looks": [[Name, Aussehen]]}

    Jeder Zugang hat sein eigenes. Beim ersten Mal ist es die Dose, wie sie aus der Fabrik kommt, nur über den Namen
    entscheidet das Los."""
    bare = {"name": "Dieter", "on": {}, "looks": []}
    try:
        return dict(bare, **json.loads(store.get("dieter:" + who) or store.first("dieter:" + who, json.dumps(dict(bare, name=random.choice(NAMES))))))
    except sqlite3.Error:   # Platte voll oder Datenbank beschädigt: Die Seite, auf der das steht, muss trotzdem kommen
        return bare


def save(store, kept, who=""):
    store.set("dieter:" + who, json.dumps(kept, ensure_ascii=False))


TINS = ("game:", "game2:", "game3:")   # drei Spielstände pro Zugang. Der erste heißt noch wie früher, als es nur einen gab
LIFE = 10 ** 6   # Eine weggeworfene Dose zählt ihre Fassung ab der nächsten Million weiter. So merkt ein alter Tab, dass es nicht mehr seine ist


def playing(store, who=""):
    """In welcher der drei Dosen zuletzt gespielt wurde: 0, 1 oder 2"""
    tin = store.get("tin:" + who)
    return int(tin) if tin in ("1", "2") else 0


def game(store, who="", tin=None):
    """Ein Spielstand von Dosenrausch, {} heißt: noch nie gespielt. Mit dem Filtern und den Medaillen hat er nichts zu tun. Ohne tin: der letzte"""
    try:
        found = json.loads(store.get(TINS[playing(store, who) if tin is None else tin] + who) or "{}")
        return chapters(found) if isinstance(found, dict) and "level" in found else {}
    except (sqlite3.Error, ValueError, TypeError, AttributeError):   # nicht zu lesen, oder darin steht Unsinn: Das darf nur das Spiel etwas kosten
        return {}


def version(store, who, tin):
    """Wie oft diese Dose schon gespeichert wurde. Das bleibt auch von einer weggeworfenen übrig, siehe LIFE."""
    try:
        return int(json.loads(store.get(TINS[tin] + who) or "{}").get("rev", 0))
    except (sqlite3.Error, ValueError, TypeError, AttributeError):
        return 0


def empty(store, who, tin):
    """Was von einer weggeworfenen Dose bleibt"""
    return json.dumps({"rev": (version(store, who, tin) // LIFE + 1) * LIFE})


def chapters(game):
    """Anfangs gab es nur ein Spiel mit einer einzigen Reihe von Leveln. Das ist heute das erste Kapitel mit seinen 36, der Rest zählt als Endlosrunden.
    demo/saves.js macht dasselbe."""
    if not game or "ways" in game:
        return game
    done = game.get("level", 1) - 1
    return dict(game, level=min(36, done) + 1, ways=[min(36, done), 0, 0, 0], told=[0] * 5, fails=[game.get("fails", 0), 0, 0, 0], endless=[max(0, done - 36), 0, 0, 0], chapter=0 if done else -1,
                stars=game.get("stars", "")[:36], best=[[score, min(36, n), day] for score, n, day in game.get("best", ())])


def firm(one):
    """Sieht das aus wie der Betrieb aus dem Finale? Ein flaches Verzeichnis aus Zahlen, Schaltern und kurzen Listen davon, mit der Fassung v und
    allem Verdienten in sum. Was darin steht, geht nur das Spiel etwas an. demo/saves.js prüft dasselbe."""
    plain = lambda n: isinstance(n, (bool, int, float)) and 0 <= n <= 1e30   # NaN und unendlich fallen hier durch
    return one is None or (isinstance(one, dict) and len(one) <= 40 and all(re.fullmatch(r"[a-z]{1,12}", key) for key in one) and all(type(one.get(key)) in (int, float) for key in ("v", "sum"))
                           and all(plain(n) or isinstance(n, list) and len(n) <= 99 and all(map(plain, n)) for n in one.values()))


def belly(store, who, eaten):
    """So viel echter Spam kam seit dem letzten Besuch im Spiel dazu. Dort werden Züge daraus, siehe harvest() in game.js."""
    return min(99, max(0, eaten - game(store, who).get("counted", 0)))


def photo(store, who=""):
    """Sein Bild als PNG für den Wochenbericht. b"": trägt nichts Eigenes. None: Es gibt keins."""
    if not load(store, who)["on"]:
        return b""
    return base64.b64decode(store.get("dieter-photo:" + who) or "") or None


def medals(store, who, needed):
    """needed: so viele Mails jeder Art braucht er, um zu urteilen
    -> [[Kostüm, was zählt, wie viel nötig, wie viel bisher, wann gefeiert oder 0]]"""
    have = dict(store.tally(who), learned=min(100, 100 * min(store.totals()) // max(1, needed)))
    rows = [[costume, what, goal, have.get(what, 0), have.get("won:" + costume, 0)] for costume, (what, goal) in MEDALS.items()]
    complete = all(row[4] or row[3] >= row[2] for row in rows if row[1] != "all")
    for row in rows:
        if row[1] == "all":
            row[3] = min(have.get("days", 0), row[2] if complete else row[2] - 1)
    return rows


def standing(store, who, needed, start, end):
    """Für den Wochenbericht -> (Medaillen, von wie vielen, davon neu). Neu ist, was in dieser Zeit gefeiert wurde oder noch darauf wartet."""
    rows = medals(store, who, needed)
    won = [at for _, _, goal, have, at in rows if at or have >= goal]
    return len(won), len(rows), sum(not at or start <= at < end for at in won)


def cheer(store, who, costumes):
    """Gefeiert ist gefeiert: Diese Medaillen bleiben, auch wenn jemand das Gelernte löscht."""
    store.note_tally(who, ["won:" + one for one in costumes], int(time.time()))
