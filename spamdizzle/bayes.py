"""Bewertung: Robinson-Schätzung je Token, Fisher/Chi-Quadrat zum Zusammenfassen.

Das Verfahren stammt aus dem SpamBayes-Projekt. Dessen Voreinstellung (0.1 / 150) lässt viele
schwache Hinweise zu; an echter Post von 2026 trennen wenige starke deutlich besser (0.3 / 60).
Ergebnis ist 0 (erwünscht) bis 1 (Spam); widersprüchliche oder fehlende Hinweise landen in der
Mitte statt außen.
"""

import math

UNKNOWN_PROB = 0.5       # Annahme für nie gesehene Tokens
UNKNOWN_STRENGTH = 0.45  # Gewicht dieser Annahme gegen die Zählung
MIN_STRENGTH = 0.3       # Tokens näher an 0.5 sagen nichts aus und werden ignoriert
MAX_CLUES = 60


def token_probability(spam, ham, total_spam, total_ham):
    spam_ratio = min(1.0, spam / max(1, total_spam))
    ham_ratio = min(1.0, ham / max(1, total_ham))
    if spam_ratio + ham_ratio == 0:
        return UNKNOWN_PROB
    p = spam_ratio / (spam_ratio + ham_ratio)
    # Ist viel mehr Spam als Erwünschtes gelernt, kennt der Filter das Erwünschte schlecht: ein Wort, das bisher
    # nur in Spam vorkam, sagt dann wenig. An echter Post sinken die Fehlalarme bei 1400 zu 100 von 17 % auf 1,5 %.
    n = spam * min(1.0, max(1, total_ham) / max(1, total_spam)) + ham
    return (UNKNOWN_STRENGTH * UNKNOWN_PROB + n * p) / (UNKNOWN_STRENGTH + n)


def _chi2q(x, v):
    """P(Chi-Quadrat mit v Freiheitsgraden >= x), v gerade."""
    m = x / 2.0
    total = term = math.exp(-m)
    for i in range(1, v // 2):
        term *= m / i
        total += term
    return min(total, 1.0)


def score(counts, total_spam, total_ham):
    """counts: {token: (spam, ham)} -> (Wert, [(token, wahrscheinlichkeit), ...])."""
    clues, known = [], {}   # die meisten Merkmale sind selten und haben dieselben paar Zählerstände
    for token, pair in counts.items():
        p = known.get(pair)
        if p is None:
            p = known[pair] = token_probability(pair[0], pair[1], total_spam, total_ham)
        if abs(p - 0.5) >= MIN_STRENGTH:
            clues.append((token, p))
    clues.sort(key=lambda c: (-abs(c[1] - 0.5), c[0]))
    del clues[MAX_CLUES:]
    if not clues:
        return 0.5, []
    n = 2 * len(clues)
    spamminess = 1.0 - _chi2q(-2.0 * sum(math.log(1.0 - p) for _, p in clues), n)
    hamminess = 1.0 - _chi2q(-2.0 * sum(math.log(p) for _, p in clues), n)
    return (spamminess - hamminess + 1.0) / 2.0, clues


def notorious(counts, address, value, proven):
    """Von dieser Adresse kam schon mehrfach Spam und noch nie Erwünschtes, und der Inhalt spricht nicht klar dagegen.

    Einmal genügt nicht: Eine einzige falsch einsortierte Mail sperrte sonst ihren Absender aus. Und es zählt nur, was
    nachweislich von dort kam (proven, siehe model.proven_spam): Sonst genügten zwei Spammails in fremdem Namen, und die erste
    echte Mail von dort wäre auch Spam.
    """
    return proven >= 2 and counts.get("from:" + address, (0, 0))[1] == 0 and value >= 0.3


def familiar(counts, tokens, address, value):
    """Von dieser Adresse kam schon Erwünschtes, noch nie Spam, und sie ist nachweislich echt.

    Ohne Nachweis zählt sie nur als ein Hinweis unter vielen: Mails im Namen bekannter Banken und
    Versandhäuser sind der Normalfall bei Phishing. Eine einzige gelesene Mail genügt auch nicht, wenn der
    Inhalt fast sicher Spam ist (value): sonst wäre ein harmloser Türöffner ein Freibrief.
    """
    spam, ham = counts.get("from:" + address, (0, 0))
    return ham > (1 if value >= 0.99 else 0) and spam == 0 and "auth:pass" in tokens
