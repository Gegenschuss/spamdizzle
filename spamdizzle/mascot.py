"""Das Maskottchen. In allen Texten heißt es Dieter, gezeigt wird dafür der Name, den es hier wirklich trägt.

Angezogen wird es, wie man will, deshalb ist nirgends von „er“ oder „sie“ die Rede, in keiner Sprache.
"""

import base64
import json
import random
import sqlite3

NAMES = ("Dieter", "Klaus", "Hans", "Rainer", "Horst", "Günther", "Heinz", "Uwe", "Helga", "Gerda", "Heidi", "Renate", "Ursula", "Hildegard",
         "Elfriede", "Wilma", "Uli", "Toni", "Conny", "Kim", "Kai", "Sascha", "Robin", "Luca")


def load(store, who=""):
    """-> {"name": ..., "on": was es trägt, "looks": [[Name, Aussehen]]}

    Was es trägt und was im Schrank hängt, hat jeder Zugang für sich, und solange nichts Eigenes da ist, gilt das des
    Betreibers. Beim allerersten Mal entscheidet das Los: über den Namen hier, über die Kleidung static/wardrobe.js. Dafür
    steht dann statt "on" eine Zahl in "dice", aus der jeder Browser dasselbe würfelt, bis einer es speichert."""
    try:
        kept = store.get("dieter:" + who)
        if not kept and who:
            return dict(load(store), looks=[])
        kept = kept or store.first("dieter:", json.dumps({"name": random.choice(NAMES), "dice": random.randrange(1, 2**31), "looks": []}))
        return dict({"name": "Dieter"}, **json.loads(kept))
    except sqlite3.Error:   # Platte voll oder Datenbank beschädigt: Die Seite, auf der das steht, muss trotzdem kommen
        return {"name": "Dieter", "on": {}, "looks": []}


def save(store, kept, who=""):
    store.set("dieter:" + who, json.dumps(kept, ensure_ascii=False))


def photo(store, who=""):
    """Sein Bild als PNG für den Wochenbericht. b"": trägt nichts Eigenes. None: Es gibt keins."""
    if who and not store.get("dieter:" + who):
        who = ""
    if load(store, who).get("on") == {}:
        return b""
    return base64.b64decode(store.get("dieter-photo:" + who) or "") or None
