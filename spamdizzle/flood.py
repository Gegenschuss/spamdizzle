"""Bemerkt eine Mailbombe: Betrüger melden eine Adresse bei Hunderten Verteilern an, damit eine einzige Mail untergeht,
etwa die Bestätigung einer Bestellung, die niemand aufgegeben hat.

Gezählt wird, wie viele verschiedene Domains, von denen noch nie etwas Erwünschtes kam, binnen einer Stunde schreiben. In
drei Jahren echter Post waren das nie mehr als neun, auch wenn man den Spam mitzählt.
"""

import datetime
import json
import statistics
import threading
import time

HOUR = 3600
LEAST = 25         # darunter ist es keine Flut
TIMES = 4          # und so viel mehr als sonst muss es sein, falls in einem Postfach immer viele Fremde schreiben
DAYS = 15          # mit heute, daran misst sich, was sonst üblich ist
SAME = 24 * HOUR   # beginnt es bis dahin wieder, ist es dieselbe Flut
SHOWN = 72 * HOUR  # so lange nach der letzten Mail steht die Warnung in der Weboberfläche
MOST = 2000        # Mails, mehr muss er sich nicht merken

_LOCK = threading.Lock()   # Während das Postfach weiterzählt, vermerkt der Dienst, dass er Bescheid gesagt hat


def last(store, account):
    """-> {"from", "until", "mails", "told"} der jüngsten Flut oder None"""
    return json.loads(store.get("flood:" + account) or "null")


def told(store, account):
    """Davon weiß jetzt jemand"""
    with _LOCK:
        found = last(store, account)
        if found:
            store.set("flood:" + account, json.dumps(dict(found, told=True)))


class Watch:
    """Jede Maschine zählt, was sie selbst beurteilt. Teilen sich zwei die Post, fällt es also erst etwas später auf."""

    def __init__(self, store, account):
        self.store, self.account = store, account

    def see(self, arrivals):
        """arrivals: [(Zeitpunkt, fremde Domain)] neuer Mails. -> Läuft gerade eine Flut?"""
        if not arrivals:
            return False
        now, key = time.time(), "recent:" + self.account   # gespeichert, denn mit run --once ist jeder Lauf ein neuer Prozess
        recent = sorted([(when, domain) for when, domain in json.loads(self.store.get(key) or "[]")] + [(min(when, now), domain) for when, domain in arrivals])
        latest = recent[-1][0]
        recent = [(when, domain) for when, domain in recent if when > latest - HOUR]
        many, limit = len({domain for _, domain in recent}), max(LEAST, TIMES * self.usual())
        self.store.set(key, json.dumps(recent[-MOST:]))
        with _LOCK:
            flood = last(self.store, self.account)
            going = bool(flood) and latest - flood["until"] < HOUR
            if many >= (limit / 2 if going else limit):
                if not flood or latest - flood["until"] > SAME:
                    flood = {"from": recent[0][0], "mails": 0, "told": False}
                flood.update(until=max(latest, flood.get("until", 0)), mails=flood["mails"] + (len(arrivals) if going else len(recent)))
                self.store.set("flood:" + self.account, json.dumps(flood))
                return True
        self.note(many)
        return False

    def usual(self):
        """Der mittlere Tag: Wie viele Fremde schrieben in seiner vollsten Stunde? Ohne heute, sonst zählte der Anfang der Flut mit."""
        days = json.loads(self.store.get("strangers:" + self.account) or "{}")
        days.pop(str(datetime.date.today()), None)
        return statistics.median(days.values()) if days else 0

    def note(self, many):
        days, today = json.loads(self.store.get("strangers:" + self.account) or "{}"), str(datetime.date.today())
        if many > days.get(today, 0):
            days[today] = many
            self.store.set("strangers:" + self.account, json.dumps(dict(sorted(days.items())[-DAYS:])))
