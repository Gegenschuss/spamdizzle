"""Das eigentliche Urteil: drei Verfahren, die sich verschieden irren, zu einem Wert vereint.

1. Eine lineare Stützvektormaschine gewichtet alle Merkmale gemeinsam: Was nur zusammen mit einem stärkeren Hinweis
   vorkommt, zählt nicht doppelt. Das ist der größte Unterschied zur reinen Wortstatistik. Nur sie sieht auch, wie eine
   Mail gemacht ist: Reihenfolge der Kopfzeilen, Vorlage, Bauart der Links, Anrede.
2. Der Vergleich mit den ähnlichsten schon gelernten Mails erkennt Wellen und Serien, auch in leicht geänderter Fassung.
3. Die Wortstatistik aus bayes.py kennt auch, was gerade eben erst gelernt wurde.

Danach urteilen sie noch einmal, ohne zu lesen, was dasteht (judge): Harmlose Worte kann jeder dazuschreiben, im Text wie im
Betreff und im angezeigten Namen. Damit die Maschine sich weniger davon beeindrucken lässt, übt sie jede Mail zusätzlich ohne
diese Wörter (train). Und noch einmal so, als käme sie von einem Fremden: Vier von fünf übersehenen Spammails tun das.

An 3.700 echten Mails, Tag für Tag beurteilt und erst danach gelernt, fangen sie zusammen 84 % statt 68 % des Spams, und das
mit 1 statt 14 falsch aussortierten von 2.538 erwünschten. Gelernt wird aus den Merkmalen, die der Speicher ohnehin zu jeder
Mail aufhebt. Gleicher Bestand ergibt auf jeder Maschine praktisch dasselbe Modell.
"""

import math
import random
import re
from array import array

from . import bayes, tokenizer

METHOD = "2"         # erhöhen, wenn dieselben Mails jetzt ein anderes Modell ergäben: Dann rechnet der Speicher es nach dem Update neu
STRICTNESS = 3.0     # wie sehr sich die Maschine an einzelne Ausreißer anpasst (C)
APART = 1 / 3        # Lässt man eine Mail weg, rücken die übrigen nach. In Stichproben blieb so viel von dem, was sie selbst beitrug
SILENT = 0.3         # so viel zählt eine Mail beim Üben ohne ihre Wörter oder ohne ihren Absender, siehe train
PRECISION = 0.1      # so genau wird gerechnet, mehr ändert an den Urteilen nichts
MAX_ROUNDS = 60
NEIGHBOURS = 5
ALONE = 0.4          # mehr zählt die ähnlichste Spammail allein nicht: Eine einzige falsch gelernte darf niemanden verurteilen
NEAR_WEIGHT = 1.2    # Gewichte der drei Verfahren, die SVM hat 1
BAYES_WEIGHT = 1 / 14
MIDDLE, SLOPE = 0.25, 2.93   # Umrechnung in 0 bis 1: 0,5 bei 0,25 und 0,9 bei 1
CAUTION = 0.15       # Aufschlag auf die Hürde, sooft sich der gelernte Spam gegenüber dem Erwünschten verdoppelt
MAX_CLUES = 25
# Das zweite Urteil, ohne die Wörter, zählt vorsichtiger: 0,98 ist dann erst 0,9. Und es zählt gar nicht, wenn der Text
# fast sicher für erwünscht spricht. An echter Post bringt es so einen halben bis zwei Punkte mehr Erkennung ohne einen Fehlalarm
# mehr. Hängt jemand seinem Spam Text aus erwünschten Mails an, erkennt der Filter noch 56 statt 10 von 100. Bei Neulingen hielt
# es Mails aus unbekannten Versandprogrammen für Spam, deshalb braucht es genügend erwünschte.
RESERVE, SURELY_WANTED, CLEAR, ENOUGH = 1.7, 0.03, 0.99, 1000
BARE = 0.05          # Kennt mehr als dieser Anteil der gelernten Mails die Machart noch nicht, bleibt sie außen vor
MANNER = {"ho": .7, "st": .7, "li": .7, "an": .7, "re": .5}   # Gewicht jeder Merkmalsgruppe zur Machart, siehe tokenizer
# Was der Spamfilter des Anbieters dazuschreibt, wiegt so schwer, dass die Maschine daneben wenig anderes lernt. Den beiden
# anderen Verfahren bleibt es erhalten. Ohne diese Trennung bleibt Spam ohne solche Vermerke viel öfter liegen.
_FOREIGN = re.compile(r"x-(?:kasspamfilter|spam|spam-(?:flag|level|status|checker-version)|spamd-(?:bar|result)|spf-fail|dmarc-test"
                      r"|(?:af-spam|proofpoint|rspamd)[^\s:]*):|hdr:x-(?:kas|spam|af-|rspamd|dmarc|spf)")


class Model:
    """rows: {merkmal: (gewicht, nummern der mails, in denen es vorkommt)}; spam und norms gelten je Mail.
    Zum Beurteilen einer Mail genügen die Zeilen ihrer eigenen Merkmale."""

    def __init__(self, spam, norms, rows, apart=()):
        self.spam, self.norms, self.rows = spam, norms, rows
        self.apart = apart   # nur gleich nach dem Rechnen: was die Maschine über jede Mail sagte, hätte sie diese nicht gelernt


def _split(tokens):
    """-> [(gewicht, merkmale)]. Kopfzeilen, Aufbau, Machart und Links zählen getrennt von den Wörtern, sonst gingen sie in
    langen Texten unter. Gewicht 0: für die Maschine unsichtbar."""
    groups = {key: [] for key in ("signs", "words", "foreign", *MANNER)}
    for token in sorted(tokens):
        if token[0] == "+":
            groups[token[1:3]].append(token)
        else:
            groups["words" if ":" not in token else "foreign" if _FOREIGN.match(token) else "signs"].append(token)
    return [(MANNER.get(key, 0.0 if key == "foreign" else 1.0), group) for key, group in groups.items() if group]


def _wordless(tokens):
    """Ohne die Wörter im Text (sie haben als einzige keinen Doppelpunkt), im Betreff und im angezeigten Namen"""
    return [t for t in tokens if ":" in t and (not t.startswith(("s:", "s2:", "name:")) or t.startswith(("s:!", "name:!")))]


def _without(gone, parts, fill):
    """Dieselbe Mail ohne einige Merkmale. fill: Der Rest einer Gruppe zählt so viel wie vorher alles"""
    out = []
    for share, ids in parts:
        some = array("I", [i for i in ids if not gone[i]])
        out.append((share * math.sqrt(len(ids) / len(some)) if fill and some else share, some))
    return out


def train(mails):
    """mails: [(ist es Spam?, merkmale)] in fester Reihenfolge -> Model oder None, wenn eine Sorte fehlt"""
    numbers, places, data, spam, bare = {}, [], [], bytearray(), 0
    homes, lonely = [], bytearray()       # je Merkmal: von welcher Domain es zuerst kam, und ob nur sie es verwendet
    text, words = bytearray(), bytearray()   # ein Wort im Text? Oder überhaupt nur ein Wort, siehe _wordless
    for is_spam, tokens in mails:
        row, home = len(spam), tokenizer.home(tokens)
        spam.append(1 if is_spam else 0)
        parts = []
        for scale, part in _split(tokens):
            ids = array("I")
            for token in part:
                number = numbers.setdefault(token, len(places))
                if number == len(places):
                    places.append(array("I"))
                    homes.append(home)
                    lonely.append(1)
                    text.append(":" not in token)
                    words.append(not _wordless([token]))
                elif homes[number] != home:
                    lonely[number] = 0
                if token[0] != "+":   # zwei Mails aus derselben Vorlage sind einander noch nicht ähnlich
                    places[number].append(row)
                ids.append(number)
            parts.append((scale / math.sqrt(len(ids)), ids))
        data.append(parts)
        bare += not any(token[0] == "+" for token in tokens)
    many = sum(spam)
    if not many or many == len(spam):
        return None
    # Jede Mail übt er mehrfach, einmal ohne ihre Wörter. So lernt er, auch am Rest zu erkennen, woran er ist, und harmloser
    # Text entschuldigt nicht mehr alles. Und einmal ohne alles, was bisher nur diese Domain verwendet: Das kennt er auch von
    # einem neuen Absender nicht. Neulingen brächte das mehr Fehlalarme.
    enough = len(spam) - many >= ENOUGH
    copies = [data, [_without(words if enough else text, parts, True) for parts in data]]
    if enough:
        copies.append([_without(lonely, parts, False) for parts in data])
    if bare > BARE * len(spam):   # nach einem Update: Sonst lernte die Maschine, wer schon mit der neuen Version gelernt ist
        copies = [[[(share if ids and places[ids[0]] else 0.0, ids) for share, ids in parts] for parts in some] for some in copies]
    weights, apart = _separate(copies, spam, len(places))
    rare = [math.log(len(spam) / len(p)) ** 2 if len(p) > 1 else 0.0 for p in places]
    norms = array("f", (math.sqrt(sum(rare[i] for _, ids in parts for i in ids)) or 1.0 for parts in data))
    return Model(bytes(spam), norms, {token: (weights[i], places[i]) for token, i in numbers.items()}, apart)


def _separate(copies, spam, size):
    """Duale Koordinatensuche (Hsieh u. a. 2008): L2-Verlust, beide Sorten zählen gleich viel. copies: alle Mails, dann dieselben
    noch einmal, gekürzt und mit weniger Gewicht. -> Gewichte, apart"""
    weights = [0.0] * size
    get, total, many, rows = weights.__getitem__, len(spam), sum(spam), []
    for some in copies:
        weight = 1 if some is copies[0] else SILENT
        for parts, is_spam in zip(some, spam):
            parts = [(share, ids) for share, ids in parts if share]
            slack = (many if is_spam else total - many) / (STRICTNESS * total * weight)
            rows.append([1 if is_spam else -1, parts, slack, sum(share * share * len(ids) for share, ids in parts) + slack, 0.0])
    order, shuffle = list(rows), random.Random(1).shuffle
    for _ in range(MAX_ROUNDS):
        shuffle(rows)
        worst = 0.0
        for row in rows:
            side, parts, slack, curve, before = row
            margin = 0.0
            for share, ids in parts:
                margin += share * sum(map(get, ids))
            slope = side * margin - 1 + slack * before
            if slope >= 0 and not before:
                continue
            worst = max(worst, abs(slope))
            row[4] = after = max(before - slope / curve, 0.0)
            step = (after - before) * side
            if step:
                for share, ids in parts:
                    change = step * share
                    for i in ids:
                        weights[i] += change
        if worst < PRECISION:
            break
    # Was eine Mail selbst zu ihrem Urteil beigetragen hat, ganz und gekürzt, zum Teil abgezogen. Das erspart, für jede ein
    # eigenes Modell zu rechnen.
    apart = []
    for at, full in enumerate(copies[0]):
        own = sum(order[at + n * total][4] * share * less * len(ids)   # die gekürzten sind überall ein Teil der ganzen
                  for n, some in enumerate(copies) for (share, _), (less, ids) in zip(full, some[at]))
        apart.append(sum(share * sum(map(get, ids)) for share, ids in full) - APART * (own if spam[at] else -own))
    return weights, apart


def _nearness(model, rows, without=None):
    """Von -1, die ähnlichsten Mails sind erwünscht, bis 1, sie sind Spam. Ohne ähnliche nahe 0. without: Nummer einer Mail,
    die nicht mitzählt"""
    alike, total, length = {}, len(model.spam), 0.0
    for _, places in rows.values():
        if 0 < len(places) < total:
            rare = math.log(total / len(places)) ** 2
            length += rare
            for row in places:
                alike[row] = alike.get(row, 0.0) + rare
    alike.pop(without, None)
    if not length:
        return 0.0
    norms, sides = model.norms, ([], [])
    for row, product in alike.items():
        sides[model.spam[row]].append(product * product / (norms[row] * norms[row]))
    # Mehr als gleich geht nicht. Merkmale, die nur eine einzige Mail hat, fehlen aber in norms: Ein Zwilling käme sonst auf 14
    ham, spam = ([min(1.0, square / length) for square in sorted(side)[-NEIGHBOURS:]] for side in sides)
    ham, spam = sum(ham), sum(spam[:-1]) + min(sum(spam[-1:]), ALONE)
    return (spam - ham) / (spam + ham + 0.02 * NEIGHBOURS)


def _value(model, margin, near, estimate):
    estimate = min(max(estimate, 1e-6), 1 - 1e-6)
    total = margin + NEAR_WEIGHT * near + BAYES_WEIGHT * math.log(estimate / (1 - estimate))
    # Kennt der Filter wenig Erwünschtes, hält er Neues zu leicht für Spam. An echter Post sinken die Fehlalarme bei
    # 1400 zu 200 dadurch von 0,5 auf 0,1 %.
    many = sum(model.spam)
    total -= CAUTION * max(0.0, math.log2(many / (len(model.spam) - many)))
    return 1 / (1 + math.exp(-SLOPE * (total - MIDDLE)))


def judge(model, tokens, counts, spam, ham):
    """Das ganze Urteil über eine neue Mail, wie score. counts, spam, ham: wie für bayes.score"""
    value, clues = score(model, tokens, bayes.score(counts, spam, ham)[0])
    if ham >= ENOUGH and SURELY_WANTED <= value < CLEAR:
        rest = _wordless(tokens)
        other, others = score(model, rest, bayes.score({t: counts[t] for t in rest if t in counts}, spam, ham)[0])
        other = min(max(other, 1e-9), 1 - 1e-9)
        other = 1 / (1 + math.exp(RESERVE) * (1 - other) / other)
        if other > value:
            return other, others
    return value, clues


def proven_spam(model, tokens, address):
    """Wie oft kam von dieser Adresse schon Spam, bei dem sie nachweislich echt war? Ist sie es in dieser Mail nicht, zählt keiner"""
    if "auth:pass" not in tokens:
        return 0
    (_, sent), (_, genuine) = (model.rows.get(token, (0, ())) for token in ("from:" + address, "auth:pass"))
    return sum(model.spam[mail] for mail in set(sent).intersection(genuine))


def misfits(model, most):
    """Nummern der gelernten Mails, die am schlechtesten zu ihrer Sorte passen, die auffälligsten zuerst"""
    return sorted(range(len(model.apart)), key=lambda i: model.apart[i] if model.spam[i] else -model.apart[i])[:most]


def second_look(model, number, tokens, estimate):
    """Wert einer gelernten Mail, als wäre sie neu. estimate: Wortstatistik ohne sie"""
    near = _nearness(model, {t: model.rows[t] for t in sorted(tokens) if t in model.rows}, number)
    return _value(model, model.apart[number], near, estimate)


def score(model, tokens, estimate):
    """estimate: Wert der Wortstatistik -> (Wert von 0 bis 1, [(merkmal, richtung), ...])

    Die Richtung reicht von 0, spricht für erwünscht, bis 1, spricht für Spam.
    """
    rows, clues, margin = {t: model.rows[t] for t in sorted(tokens) if t in model.rows}, [], 0.0
    for scale, part in _split(tokens):
        for token in part:
            if scale and token in rows:
                pull = rows[token][0] * scale / math.sqrt(len(part))
                if pull:
                    margin += pull
                    clues.append((token, pull))
    near = _nearness(model, rows)
    value = _value(model, margin, near, estimate)
    clues.sort(key=lambda c: (-abs(c[1]), c[0]))
    most = max((abs(pull) for _, pull in clues), default=0) or 1.0   # das stärkste Merkmal gibt das Maß vor
    alike = [("like:spam" if near > 0 else "like:ham", near)] if abs(near) >= 0.05 else []
    return value, [(t, round(0.5 + 0.49 * part, 3)) for t, part in alike + [(t, p / most) for t, p in clues[:MAX_CLUES - 1]]]
