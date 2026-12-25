"""Bemerkt eine Mailbombe: Betrüger melden eine Adresse bei Hunderten Verteilern an, damit eine einzige Mail untergeht,
etwa die Bestätigung einer Bestellung, die niemand aufgegeben hat.

Gezählt wird, wie viele verschiedene Domains, von denen noch nie etwas Erwünschtes kam, binnen einer Stunde schreiben. In
drei Jahren echter Post waren das nie mehr als fünf.
"""

import datetime
import json
import re
import statistics
import time

HOUR = 3600
LEAST = 25         # darunter ist es keine Flut
TIMES = 4          # und so viel mehr als sonst muss es sein, falls in einem Postfach immer viele Fremde schreiben
DAYS = 15          # mit heute, daran misst sich, was sonst üblich ist
SAME = 24 * HOUR   # beginnt es bis dahin wieder, ist es dieselbe Flut
SHOWN = 72 * HOUR  # so lange nach der letzten Mail steht die Warnung in der Weboberfläche

# Worum es dem Betrüger gehen könnte. Das bleibt auch in der Flut im Posteingang.
_PRECIOUS = re.compile(
    r"rechnung|bestellung|auftrag|zahlung|überweis|abbuch|lastschrift|kreditkarte|passwor[dt]|sicherheit|warnung|\bbank|"
    r"\border\b|invoice|payment|purchase|transaction|transfer|credit card|security|alert|"
    r"factura|pedido|\bpago|transferencia|tarjeta|contraseña|seguridad|facture|commande|paiement|virement|\bcarte\b|mot de passe|sécurité|"
    r"fatura|pagamento|transferência|cartão|\bsenha\b|segurança", re.I)


def precious(subject):
    return bool(_PRECIOUS.search(subject))


def last(store, account):
    """-> {"from", "until", "mails", "told"} der jüngsten Flut oder None"""
    return json.loads(store.get("flood:" + account) or "null")


class Watch:
    def __init__(self, store, account):
        self.store, self.account = store, account
        self.recent = []      # [(Zeitpunkt, fremde Domain)] der letzten Stunde
        self.on = False

    def see(self, arrivals):
        """arrivals: [(Zeitpunkt, fremde Domain)] neuer Mails. -> Läuft gerade eine Flut?"""
        if not arrivals:
            return self.on
        now = time.time()
        self.recent = sorted(self.recent + [(min(when, now), domain) for when, domain in arrivals])
        latest = self.recent[-1][0]
        self.recent = [(when, domain) for when, domain in self.recent if when > latest - HOUR]
        many = len({domain for _, domain in self.recent})
        limit = max(LEAST, TIMES * self.usual())
        before, self.on = self.on, many >= (limit / 2 if self.on else limit)
        if self.on:
            flood = last(self.store, self.account)
            if not flood or latest - flood["until"] > SAME:
                flood = {"from": self.recent[0][0], "mails": 0, "told": False}
            flood.update(until=latest, mails=flood["mails"] + (len(arrivals) if before else len(self.recent)))
            self.store.set("flood:" + self.account, json.dumps(flood))
        else:
            self.note(many)
        return self.on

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
