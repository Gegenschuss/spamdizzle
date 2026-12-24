"""Bewertung: Robinson-Schätzung je Token, Fisher/Chi-Quadrat zum Zusammenfassen.

Verfahren und Voreinstellungen entsprechen dem, was das SpamBayes-Projekt über viele
Testbestände ermittelt hat (Options.py: 0.5 / 0.45 / 0.1 / 150). Ergebnis ist 0 (erwünscht)
bis 1 (Spam); widersprüchliche oder fehlende Hinweise landen in der Mitte statt außen.
"""

import math

UNKNOWN_PROB = 0.5       # Annahme für nie gesehene Tokens
UNKNOWN_STRENGTH = 0.45  # Gewicht dieser Annahme gegen die Zählung
MIN_STRENGTH = 0.1       # Tokens näher an 0.5 sagen nichts aus und werden ignoriert
MAX_CLUES = 150


def token_probability(spam, ham, total_spam, total_ham):
    spam_ratio = min(1.0, spam / max(1, total_spam))
    ham_ratio = min(1.0, ham / max(1, total_ham))
    if spam_ratio + ham_ratio == 0:
        return UNKNOWN_PROB
    p = spam_ratio / (spam_ratio + ham_ratio)
    n = spam + ham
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
    clues = []
    for token, (spam, ham) in counts.items():
        p = token_probability(spam, ham, total_spam, total_ham)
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
