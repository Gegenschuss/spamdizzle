"""Kreuzvalidierung: Wie gut trennt der Filter die eigenen Mails, die er nicht gelernt hat?"""

from collections import Counter

from . import bayes, model, tokenizer

FOLDS = 5


def collect(box, worker, limit):
    """[(label, key, tokens, absender, betreff)] aus denselben Ordnern, aus denen gelernt wird."""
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
                                    *(("", "") if worker.account.private else (tokenizer.sender(msg)[1], tokenizer.subject(msg))))
                    room[label] -= 1
    return list(samples.values())


def cross_validate(samples):
    """[(wert, label, absender, betreff, fremd)]; jede Mail wird ohne ihr eigenes Fünftel bewertet."""
    fold_of = [int(key[:8], 16) % FOLDS for _, key, _, _, _ in samples]
    counts = {}      # (fold, label) -> Counter
    sizes = Counter()
    for fold, (label, _, tokens, _, _) in zip(fold_of, samples):
        counts.setdefault((fold, label), Counter()).update(t for t in tokens if t[0] != "+")
        sizes[fold, label] += 1
    empty = Counter()
    results = []
    for fold in range(FOLDS):
        others = [f for f in range(FOLDS) if f != fold]
        train = {label: sum((counts.get((f, label), empty) for f in others), Counter()) for label in ("spam", "ham")}
        total = {label: sum(sizes[f, label] for f in others) for label in ("spam", "ham")}
        known = model.train((s[0] == "spam", s[2]) for f, s in zip(fold_of, samples) if f != fold)
        for own, (label, _, tokens, address, subject) in zip(fold_of, samples):
            if own == fold:
                pairs = {t: (train["spam"][t], train["ham"][t]) for t in tokens if t[0] != "+"}
                value = bayes.score(pairs, total["spam"], total["ham"])[0]
                if known:
                    value = model.score(known, tokens, value)[0]
                if bayes.familiar(pairs, tokens, address, value):
                    value = 0.0
                strange = not any(ham for t, (_, ham) in pairs.items() if t.startswith("from:@"))
                results.append((value, label, address, subject, strange))
    return results


def rates(results, threshold):
    """(erkannter Spam, Spam gesamt, fälschlich verschoben, erwünscht gesamt)"""
    spam = [r for r in results if r[1] == "spam"]
    ham = [r for r in results if r[1] == "ham"]
    return (sum(r[0] >= threshold for r in spam), len(spam), sum(r[0] >= threshold for r in ham), len(ham))
