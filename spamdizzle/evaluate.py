"""Probe an der eigenen Post: Wie gut hätte der Filter die jüngeren Mails beurteilt, jede nur mit dem, was bis dahin da war?

Die Reihenfolge ist wichtig. Spam kommt in Wellen: Wer die Mails zufällig aufteilt, hat von fast jeder schon ein Geschwister
gelernt und misst an echter Post 94 % statt der 84 %, die es Tag für Tag wirklich waren. So herum sind es 88 %, gemessen an
den letzten Wochen, in denen er schon viel kannte.

Er entscheidet dabei wie im Betrieb (engine.Filter.classify), nur Kontakte, Listen und Doppelgänger bleiben außen vor. Und er
lernt wie im Betrieb: aus dem, was er selbst gefunden hat, weniger als aus dem, was ihm jemand zeigt.
"""

import math
from collections import Counter

from . import bayes, imapbox, model, tokenizer
from .store import MODEL_MAILS

STEPS = 20   # so oft lernt er bei der Probe dazu


def collect(box, worker, limit):
    """[(label, key, tokens, absender, betreff, eingang, vom Filter selbst verschoben?)] aus denselben Ordnern, aus denen
    gelernt wird."""
    samples = {}
    room = {"spam": limit, "ham": limit}
    for folder, label, criteria in worker.training_sets(box):
        box.select(folder)
        uids = box.search(*criteria)[-room[label]:] if room[label] > 0 else []
        own = worker.own_finds(box) if label == "spam" else ()
        for i in range(0, len(uids), 25):
            for message in box.fetch(uids[i:i + 25], "BODY.PEEK[]", tokenizer.MAX_BYTES):
                msg = tokenizer.parse(message.raw)
                key = tokenizer.message_key(msg)
                if key not in samples:
                    samples[key] = (label, key, tokenizer.tokenize(msg, worker.account.auth_server),
                                    *(("", "") if worker.account.private else (tokenizer.sender(msg)[1], tokenizer.subject(msg))),
                                    imapbox.when_received(message.received), message.uid in own)
                    room[label] -= 1
    return list(samples.values())


def _address(tokens):
    """Der Absender, wie ihn der Filter sieht. In einer Probe aus einem diskreten Postfach steht er nur noch hier"""
    return next((t[5:] for t in tokens if t.startswith("from:") and "@" in t and not t.startswith(("from:@", "from:local:"))), "")


def rehearse(samples, threshold=0.9):
    """-> ([(wert, label, absender, betreff, fremd, vom Filter selbst verschoben?)], alle auf einer Zeitachse?)

    Beurteilt wird ab dem Tag, an dem von beiden Sorten die Hälfte da war, in STEPS Schritten: beurteilen, dann lernen. Reicht der
    Spamordner drei Monate zurück und der Posteingang drei Jahre, wüsste der Filter sonst schon, was erst noch kommt. Haben
    sich beide Sorten zeitlich kaum getroffen, geht es nur für jede einzeln, dann ist es die jüngere Hälfte jeder Sorte."""
    lines = {label: sorted((s for s in samples if s[0] == label), key=lambda s: (s[5], s[1])) for label in ("spam", "ham")}
    counts, known, results = {label: Counter() for label in lines}, {label: 0 for label in lines}, []
    taught, homes = {}, {}   # wie store.learn_all mit own
    start = max(line[len(line) // 2][5] for line in lines.values())
    later = sorted(s[5] for s in samples if s[5] >= start)
    # Vorher muss es etwas zu lernen geben und nachher etwas zu beurteilen. Nach einem Umzug tragen oft alle Mails dasselbe Datum.
    together = all(min(len(line) - young, young) >= 10 for line in lines.values() for young in [sum(s[5] >= start for s in line)])
    for step in range(STEPS + 1):
        if together:
            end = start if not step else later[len(later) * step // STEPS] if step < STEPS else float("inf")
            until = {label: sum(s[5] < end for s in line) for label, line in lines.items()}
        else:
            until = {label: len(line) * (STEPS + step) // (2 * STEPS) for label, line in lines.items()}
        news = [s for label, line in lines.items() for s in line[known[label]:until[label]]]
        if step and news:
            practised = model.train((s[0] == "spam", taught.get(s[1], s[2])) for label, line in lines.items()
                                    for s in line[max(0, known[label] - MODEL_MAILS):known[label]])
            for label, key, tokens, address, subject, _, *own in news:
                pairs = {t: (counts["spam"][t], counts["ham"][t]) for t in tokens if t[0] != "+"}
                evidence = pairs, known["spam"], known["ham"]
                value = (model.judge(practised, tokens, *evidence) if practised else bayes.score(*evidence))[0]
                author = _address(tokens)
                if bayes.familiar(pairs, tokens, author, value):
                    value = 0.0 if value < threshold else 0.5
                elif practised and value < threshold and bayes.notorious(pairs, author, value, model.proven_spam(practised, tokens, author)):
                    value = 1.0
                if label == "spam" and value >= threshold:
                    taught[key] = tokenizer.unconfirmed(tokens, {t for t, pair in pairs.items() if any(pair)}, homes)
                strange = not any(ham for t, (_, ham) in pairs.items() if t.startswith("from:@"))
                results.append((value, label, address, subject, strange, any(own)))
        for label, key, tokens, *_ in news:
            counts[label].update(t for t in taught.get(key, tokens) if t[0] != "+")
        known = until
    return results, together


def rates(results, threshold):
    """(erkannter Spam, Spam gesamt, fälschlich verschoben, erwünscht gesamt)"""
    spam = [r for r in results if r[1] == "spam"]
    ham = [r for r in results if r[1] == "ham"]
    return (sum(r[0] >= threshold for r in spam), len(spam), sum(r[0] >= threshold for r in ham), len(ham))


def ceiling(wrong, total):
    """So hoch ist der wahre Anteil mit 95 % Sicherheit höchstens. Kein Fehler unter 300 Mails heißt nur: weniger als 1 %"""
    low, high = 0.0, 1.0
    for _ in range(40):
        share = (low + high) / 2
        chance = sum(math.exp(math.lgamma(total + 1) - math.lgamma(n + 1) - math.lgamma(total - n + 1)
                              + n * math.log(share) + (total - n) * math.log1p(-share)) for n in range(wrong + 1))
        low, high = (share, high) if chance > 0.05 and wrong < total else (low, share)
    return high if wrong < total else 1.0
