"""Womit die App-Demo anfängt: Das richtige Programm läuft hier kurz mit erfundenen Mails, und seine Antworten werden
eingefroren. So sieht die Demo immer aus wie das Programm. Was danach jemand anklickt, rechnet answers.js im Browser weiter."""

import hashlib
import html
import json
import os
import random
import re
import tempfile
import time
import zlib
from email.message import EmailMessage
from types import SimpleNamespace

from spamdizzle import engine, mascot, service, store, tokenizer, web

HERE = os.path.dirname(os.path.abspath(__file__))
DAY = 86400
WORKED = 214   # so viele Tage ist der erfundene Filter schon im Dienst
DEEDS = {"eaten": 1348, "kept": 3907, "night": 172}   # was er in dieser Zeit getan hat
LESSONS = 420    # so viele gelernte Mails je Sorte stecken im Bild der Wörter
OLD, FRESH = 330, 10   # so viele Mails aus den Wochen davor, und so viele aus den letzten Stunden

CONFIG = """[filter]
active = yes
block = %(blocked)s
allow = %(friend)s
[web]
password = nur-fuer-die-demo
serious = yes
game = yes
[addressbook:contacts.%(home)s]
url = https://contacts.%(home)s
user = studio
password = erfunden
[account:studio]
host = imap.%(home)s
user = studio@%(home)s
password = erfunden
addresses = info@%(home)s
news_folder = Newsletter
[account:club]
host = imap.%(home)s
user = club@%(home)s
password = erfunden
[account:anna]
host = imap.%(home)s
user = anna@%(home)s
password = erfunden
private = yes
web_password = auch-erfunden
"""

# Woran der Filter eine Mail erkannt haben will, zusätzlich zu Wörtern aus ihrem Betreff
SIGNS = {
    "ham": [("auth:pass", .12), ("+re:thread", .03), ("mid:same", .2), ("+an:name1", .09), ("like:ham", .04), ("rpath:same", .28), ("to:1", .36), ("hdr:list-unsubscribe", .71)],
    "spam": [("auth:none", .86), ("html:link-mismatch", .95), ("url:tld:top", .97), ("replyto:other", .9), ("s:!caps", .94), ("mid:other", .81), ("html:hidden-text", .96), ("like:spam", .98),
             ("+an:name0", .68), ("to:1", .36)],
    "unsure": [("auth:pass", .12), ("hdr:list-unsubscribe", .71), ("+an:name0", .68), ("mid:other", .81), ("rpath:same", .28), ("like:spam", .74), ("img:tld:info", .63), ("+re:unsubscribe-click", .33)],
}
SAYS = ("Diese Entscheidung ist nicht mehr gespeichert.", "Dieses Postfach gehört jemand anderem. Du siehst davon nur Zahlen.", "Ein Postfach mit dieser Bezeichnung gibt es schon.",
        "Von dieser Mail stehen Absender und Betreff nicht im Protokoll. Deshalb zeigt der Filter auch ihren Text nicht.", "Ein Kostüm mit diesem Namen gibt es schon.", "Der Schrank ist voll. Wirf erst ein altes Kostüm weg.")   # Meldungen, die auch answers.js braucht


def mails():
    with open(os.path.join(HERE, "mails.json"), encoding="utf-8") as f:
        return json.load(f)


HINTS = random.Random()   # eigener Zufall: Betreffe sind verschieden lang, und sonst käme danach in jeder Sprache etwas anderes


def clues(kind, subject):
    words = sorted(set(re.findall(r"[^\W\d_]{4,}", subject.lower())), key=lambda word: (-len(word), word))[:2]
    low, high = {"ham": (.02, .14), "spam": (.93, .99), "unsure": (.35, .85)}[kind]
    found = [("s:" + word, round(HINTS.uniform(low, high), 3)) for word in words] + HINTS.sample(SIGNS[kind], 4)
    return sorted(found, key=lambda clue: -abs(clue[1] - .5))


def row(ts, account, sender, subject, kind, score=None):
    """Eine Zeile fürs Protokoll. kind: ham, spam oder unsure, dazu news, known, twin, blocked und friend"""
    label = {"news": "ham", "known": "ham", "twin": "unsure", "blocked": "spam", "friend": "ham"}.get(kind, kind)
    if score is None:
        score = {"known": 0, "friend": 0, "blocked": 1}.get(kind, {"ham": min(.45, random.expovariate(26)), "spam": max(.905, 1 - random.expovariate(70)), "unsure": random.uniform(.5, .89)}[label])
    reason = {"known": "bekannter Kontakt", "twin": "Doppelgänger", "blocked": "Sperrliste", "friend": "Freigabeliste"}.get(kind, "gelernt")
    why = [] if kind in ("known", "blocked", "friend") else clues(label, subject)
    return [ts, account, sender, subject, label, score, reason, "verschoben" if label == "spam" else "einsortiert" if kind == "news" else "behalten", why, None]


def journal(told, made):
    """-> Zeilen fürs Protokoll, die älteste zuerst. Die letzten FRESH liegen in den Stunden vor made, alle anderen zur üblichen Bürozeit an den Tagen davor"""
    midnight, rows = made // DAY * DAY, []
    days = [midnight - DAY * n for n in range(1, 29)]
    weights = [.45 if time.gmtime(day).tm_wday > 4 else 1 for day in days]
    pick = lambda group: (lambda one: (one[0], random.choice(one[1:])))(random.choice(told[group]))
    for _ in range(OLD):
        ts = random.choices(days, weights)[0] + int(random.triangular(6 * 3600, 21 * 3600, 11 * 3600))
        account = random.choices(["studio", "club", "anna"], [62, 20, 18])[0]
        kind = random.choices(["ham", "known", "news", "spam", "blocked", "unsure"], [35, 20, 9, 26, 2, 8])[0]
        if kind == "blocked":
            sender, subject = told["blocked"][0], random.choice(told["blocked"][1:])
        else:
            sender, subject = pick("news" if kind == "news" else "club" if account == "club" and kind in ("ham", "known") else "ham" if kind == "known" else kind)
        rows.append(row(ts, account, sender, subject, "friend" if sender == told["ham"][3][0] else kind))
    for n, (_, sender, subject) in enumerate(told["doubts"]):   # waren unsicher, sind inzwischen gelernt, und jetzt fragt er noch einmal nach
        rows.append(row(midnight - (9 + 5 * n) * DAY + 34000 + 4100 * n, "studio", sender, subject, "unsure"))
    rows.sort(key=lambda one: one[0])
    asked = {subject for _, _, subject in told["doubts"]}
    unsure, wrong = [one for one in rows if one[4] == "unsure" and one[1] != "anna" and one[3] not in asked], [one for one in rows if one[4] == "spam" and one[1] == "studio" and one[6] == "gelernt"]
    for one in unsure[:-3]:   # die ältesten sind entschieden, drei warten noch
        one[9] = random.choice(["spam", "spam", "ham"])
    for one, (sender, subject, *_) in zip(unsure[-3:], (told["unsure"][n] for n in (0, 3, 4))):
        one[2:4], one[8] = [sender, subject], clues("unsure", subject)
    for one in (wrong[7], wrong[31]):
        one[9], one[5] = "ham", .913
    missed = next(one for one in rows[60:] if one[4] == "ham" and one[1] == "studio" and one[7] == "behalten" and one[6] == "gelernt")
    missed[2:4], missed[5], missed[9] = pick("spam"), .431, "spam"
    for one in rows:
        if one[1] == "anna" and one[4] == "ham":   # so steht fremde Post auch im Programm da
            one[2:4], one[8] = ["", ""], []
    fresh = [row(made - minutes * 60, account, sender, subject, kind, score) for minutes, kind, account, sender, subject, score in reversed(told["fresh"])]
    for one in fresh:
        if one[6] == "Doppelgänger":   # der echte steht unter den erwünschten
            one[8].insert(0, ("+twin:" + told["ham"][2][0].partition("@")[2], 1.0))
    return rows + fresh


# Wohin die Links in den erfundenen Mails führen und was daran hängt, je Gruppe in der Reihenfolge der Absender. None: weder noch
LINKS = {"ham": [None] * 4 + ["bahnticket.example", "hosting.example"] + [None] * 3, "news": ["verleih.example", "verband.example"], "blocked": ["geld-schnell.example"],
         "spam": ["paket-nachzahlung.example", "klick-gewinn.example", "trading-robot.example", "login-pruefung.example", "seo-report.example", "wunder-shop.example", None, None],
         "unsure": [None, "led-wand.example", "webinar-anmeldung.example", "design-tools.example", "umfrage-portal.example"], "doubts": [None, "druck-billig.example", "tontechnik.example"]}
FILES = {"ham": [None, None, "40-1187.pdf", None, "ticket.pdf", None, None, None, "bild-01.jpg"], "club": ["einladung.pdf", None, None], "spam": [None] * 6 + ["40-1187.pdf.docm", None], "twin": ["konto.pdf"]}


def letters(told):
    """-> {Absender: seine Mail, wie sie im Postfach läge}. Ein Absender schreibt in der Demo immer dasselbe"""
    groups = {name: [row[name == "doubts"] for row in told[name]] for name in ("ham", "club", "news", "spam", "unsure", "doubts")}
    groups.update(blocked=told["blocked"][:1], twin=[row[3] for row in told["fresh"] if row[1] == "twin"])
    out = {}
    for name, senders in groups.items():
        for n, sender in enumerate(senders):
            link, attached, mail = LINKS.get(name, {}) and LINKS[name][n], FILES.get(name, {}) and FILES[name][n], EmailMessage()
            mail["From"], mail["Message-ID"] = sender, "<%s>" % sender
            page = "".join("<p>%s</p>" % html.escape(part).replace("\n", "<br>") for part in told["letters"][name][n].split("\n\n"))
            mail.set_content(page + ('<p><a href="https://%s/"></a></p>' % link if link else ""), subtype="html")
            if attached:
                mail.add_attachment(b"-", "application", "octet-stream", filename=attached)
            out[sender] = mail.as_bytes()
    return out


def lesson(told):
    """Die gelernten Mails für das Bild der Wörter: Von jeder steht nur da, welche der erfundenen Wörter sie enthält. Vorne in der Liste stehen die häufigen"""
    dice, spam, ham, both = random.Random(7), *told["words"]
    chances = [(word, .4 / (1 + .13 * n) * dice.uniform(.8, 1.2), dice.uniform(.02, .3)) for words in (spam, ham) for n, word in enumerate(words)]
    for n in range(2 * LESSONS):
        is_spam = n % 2 == 0
        words = [word for at, (word, often, rest) in enumerate(chances) if dice.random() < often * (1 if (at < len(spam)) == is_spam else rest)]
        yield hashlib.sha256(b"lesson %d" % n).hexdigest(), "spam" if is_spam else "ham", store.CORPUS, zlib.compress(json.dumps(words + [word for word in both if dice.random() < .2]).encode())


def fill(db, told, made):
    rows = journal(told, made)
    start = made - WORKED * DAY
    with db.transaction() as sql:
        sql.executemany("INSERT INTO verdicts(ts, account, sender, subject, label, score, reason, action, clues, key, received, fixed) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                        [(*one[:8], json.dumps(one[8]), hashlib.sha256(b"%d" % n).hexdigest(), "", one[9]) for n, one in enumerate(rows)])
        for n, (label, _, subject) in enumerate(told["doubts"]):
            key, = sql.execute("SELECT key FROM verdicts WHERE subject=?", (subject,)).fetchone()
            sql.execute("INSERT INTO learned VALUES(?,?,?,?)", (key, label, store.LIVE, zlib.compress(b"[]")))
            sql.execute("INSERT INTO doubts VALUES(?,?,?)", (key, label, .9 - n / 10))
        sql.executemany("INSERT INTO learned VALUES(?,?,?,?)", lesson(told))
        sql.execute("INSERT INTO totals VALUES(?,?,?)", (store.LIVE, 1412, 4263))
        sql.executemany("INSERT INTO wanted VALUES(?,?)", [(name, "%s-%d" % (name, n)) for name, most in (("studio", 2690), ("club", 731), ("anna", 842)) for n in range(most)])
        for who, share in (("", 1), ("studio", .64), ("club", .19), ("anna", .17)):
            sums = {what: int(n * share) for what, n in DEEDS.items()}
            sql.executemany("INSERT INTO tally VALUES(?,?,?)", [(who, what, n) for what, n in dict(sums, days=WORKED, decided=int(58 * share), fakes=int(23 * share), feast=17).items()])
            years = {}
            for n in range(WORKED):
                years.setdefault(time.gmtime(start + n * DAY).tm_year, []).append(start + n * DAY)
            for year, days in years.items():
                part = {what: n * len(days) // WORKED for what, n in sums.items()}
                part.update(days=len(days), feast=17, feastday=int(time.strftime("%Y%m%d", time.gmtime(days[len(days) * 2 // 3]))))
                sql.executemany("INSERT INTO tally VALUES(?,?,?)", [(who, "%d:%s" % (year, what), n) for what, n in part.items()])
    done = [one[0] for one in mascot.medals(db, "", 100) if one[3] >= one[2]]
    db.note_tally("", ["won:" + one for one in done], int(start + 90 * DAY))   # schon gefeiert, sonst gäbe es zur Begrüßung ein Feuerwerk nach dem anderen
    db.add_contacts([sender for sender, *_ in told["ham"] + told["club"]] + ["kontakt%d@post.example" % n for n in range(271)])
    for name in ("studio", "club", "anna"):
        db.set("ok:" + name, made)
    mascot.save(db, {"name": "Dieter", "on": {}, "looks": []})


def opened(code, folder, made=None):
    """-> (die Seite des Programms mit erfundenen Mails, die Texte dazu). folder: ein leerer Ordner für Konfiguration und Datenbank"""
    made, told = int(made or time.time()), mails()[code]
    random.seed(20)   # in jeder Sprache dieselben Mails, nur anders geschrieben
    HINTS.seed(20)
    home = "studio-nord.example"
    path = os.path.join(folder, "config.ini")
    with open(path, "w", encoding="utf-8") as f:
        f.write(CONFIG % {"home": home, "blocked": told["blocked"][0], "friend": told["ham"][3][0].partition("@")[2]})
    os.chmod(path, 0o600)
    db = store.Store(os.path.join(folder, "spamdizzle.db"), engine.SIGNATURE)
    fill(db, told, made)
    running = service.Service(path, db)
    for book in running.cfg.books:
        db.set_book(book.name, book.source(), ["adressbuch%d@post.example" % n for n in range(86)], "")
    running.workers = [SimpleNamespace(account=account, problem="", healthy=True) for account in running.cfg.accounts]
    site, post = web.Site(running), letters(told)
    site._raw = lambda account, key, received, sender: post[sender]   # hier gibt es kein Postfach, in dem er nachsehen könnte
    return site


def looks(account, wanted):
    """Was „Postfach prüfen“ meldet. Die Form gibt inspect() in engine.py vor"""
    news, spam = account.news_folder or "", {"studio": 1021, "club": 164, "anna": 227}[account.name]
    return {"folders": ["Archive", "Drafts", "INBOX", "Junk", "Sent", "Trash"] + ([news] if news else []), "spam": "Junk", "sent": "Sent", "ham": ["INBOX", "Archive"], "archive": "Archive", "unused": [],
            "maybe": account.maybe_folder, "news": news, "marks": True, "move": True, "material": [[spam, "spam", "Junk"], [wanted, "ham", "INBOX"]], "auth": "", "auth_text": "", "problem": ""}


def stand(code, made=None):
    """-> alles, was answers.js braucht, um wie der Server zu antworten"""
    made = int(made or time.time())
    with tempfile.TemporaryDirectory() as folder:
        site = opened(code, folder, made)
        words, db = site.words[code], site.store
        domains = lambda sender: tokenizer.base_domain(tokenizer.domain_of(sender)) if sender else ""
        out = []
        for one in db.mails(limit=10 ** 6):
            one["clues"] = [[web.describe(token, words), p] for token, p in db.mail(one["id"])["clues"]]
            out.append(dict(one, ts=int(one["ts"]), domain=domains(one["sender"])))
        texts = {sender: site._letter("", {"studio": ""}, sender) for sender in sorted({one["sender"] for one in out} - {""})}
        for book in site.cfg.books:
            db.db.execute("UPDATE books SET ok=? WHERE name=?", (made, book.name))
        site.cfg.web.serious = False   # nur so sind die Medaillen dabei
        overview = dict(site.overview(), machine="demo", version=web.__version__)
        settings = site.settings()
        settings.update(address="127.0.0.1 Port 8377", file="config.ini")
        settings["general"]["serious"] = True
        found = {"made": made, "fresh": FRESH, "overview": overview, "settings": settings, "mails": out, "texts": texts, "doubts": [dict(doubt, id=db.doubts()[n]["id"]) for n, doubt in enumerate(site.doubts())], "words": site.vocabulary(), "says": {text: words.say(text) for text in SAYS},
                 "looks": {account.name: looks(account, db.wanted(account.name)) for account in site.cfg.accounts}, "colors": site.colors}
        db.close()
    return found

