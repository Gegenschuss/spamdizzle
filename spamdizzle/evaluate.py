"""Probe an der eigenen Post: Wie gut hätte der Filter die jüngere Hälfte beurteilt, jede Mail nur mit dem, was bis dahin da war?

Die Reihenfolge ist wichtig. Spam kommt in Wellen: Wer die Mails zufällig aufteilt, hat von fast jeder schon ein Geschwister
gelernt und misst an echter Post 94 % statt der 84 %, die es Tag für Tag wirklich waren. So herum sind es 81 %, weil der
Filter im Betrieb öfter dazulernt als hier.
"""

from collections import Counter

from . import bayes, imapbox, model, tokenizer

STEPS = 20   # so oft lernt er bei der Probe dazu


def collect(box, worker, limit):
    """[(label, key, tokens, absender, betreff, eingang)] aus denselben Ordnern, aus denen gelernt wird."""
    samples = {}
    room = {"spam": limit, "ham": limit}
    for folder, label, criteria in worker.training_sets(box):
        box.select(folder)
        uids = box.search(*criteria)[-room[label]:] if room[label] > 0 else []
        for i in range(0, len(uids), 25):
            for message in box.fetch(uids[i:i + 25], "BODY.PEEK[]", tokenizer.MAX_BYTES):
                msg = tokenizer.parse(message.raw)
                key = tokenizer.message_key(msg)
                if key not in samples:
                    samples[key] = (label, key, tokenizer.tokenize(msg, worker.account.auth_server),
                                    *(("", "") if worker.account.private else (tokenizer.sender(msg)[1], tokenizer.subject(msg))),
                                    imapbox.when_received(message.received))
                    room[label] -= 1
    return list(samples.values())


def rehearse(samples):
    """[(wert, label, absender, betreff, fremd)] für die jüngere Hälfte jeder Sorte, in STEPS Schritten: beurteilen, dann lernen"""
    lines = {label: sorted((s for s in samples if s[0] == label), key=lambda s: (s[5], s[1])) for label in ("spam", "ham")}
    counts, known, results = {label: Counter() for label in lines}, {label: 0 for label in lines}, []
    for step in range(STEPS + 1):
        until = {label: len(line) * (STEPS + step) // (2 * STEPS) for label, line in lines.items()}
        news = [s for label, line in lines.items() for s in line[known[label]:until[label]]]
        if step and news:
            practised = model.train((s[0] == "spam", s[2]) for label, line in lines.items() for s in line[:known[label]])
            for label, _, tokens, address, subject, _ in news:
                pairs = {t: (counts["spam"][t], counts["ham"][t]) for t in tokens if t[0] != "+"}
                evidence = pairs, known["spam"], known["ham"]
                value = (model.judge(practised, tokens, *evidence) if practised else bayes.score(*evidence))[0]
                if bayes.familiar(pairs, tokens, address, value):
                    value = 0.0
                strange = not any(ham for t, (_, ham) in pairs.items() if t.startswith("from:@"))
                results.append((value, label, address, subject, strange))
        for label, _, tokens, *_ in news:
            counts[label].update(t for t in tokens if t[0] != "+")
        known = until
    return results


def rates(results, threshold):
    """(erkannter Spam, Spam gesamt, fälschlich verschoben, erwünscht gesamt)"""
    spam = [r for r in results if r[1] == "spam"]
    ham = [r for r in results if r[1] == "ham"]
    return (sum(r[0] >= threshold for r in spam), len(spam), sum(r[0] >= threshold for r in ham), len(ham))
