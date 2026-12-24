"""Andere Sprachen.

Geschrieben ist alles auf Deutsch, und jeder deutsche Text ist zugleich der Schlüssel für seine Übersetzung. Sie stehen
in static/en.json usw.: unter "page", was der Browser anzeigt, unter "server" die Meldungen des Filters. Die langen Seiten
sind eigene Dateien, hilfe.en.html neben hilfe.html. Was nicht übersetzt ist, bleibt deutsch.

Das Protokoll und die Befehlszeile sprechen Deutsch. Übersetzt wird erst, was der Browser bekommt: So stehen in der
Datenbank und im Protokoll überall dieselben Texte, auch wenn zwei Leute dieselbe Seite in zwei Sprachen lesen.
"""

import html
import json
import os
import re

LANGUAGES = ("de", "en", "es", "fr", "pt")
FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")

_TAG = re.compile(r"(<[^>]*>)")
_SHOWN = re.compile(r'\b(title|aria-label|placeholder|data-busy)="([^"]*)"')
_HOLE = re.compile(r"(%[sdr])")


def preferred(header):
    """Die erste Sprache aus Accept-Language, die es hier gibt. Wer keine davon versteht, kann am ehesten Englisch."""
    wanted = []
    for part in header[:500].split(","):
        name, _, quality = part.partition(";")
        m = re.fullmatch(r"\s*q=([01](?:\.[0-9]{1,3})?)\s*", quality)
        weight = float(m.group(1)) if m else 1.0
        code = name.strip().lower().partition("-")[0]
        if code and weight:
            wanted.append((-weight, len(wanted), code))
    for _, _, code in sorted(wanted):
        if code in LANGUAGES:
            return code
    return "en" if wanted else "de"


class Catalog:
    """Eine Sprache. Ohne Datei bleibt alles deutsch."""

    def __init__(self, path=None):
        words = {}
        if path and os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                words = json.load(f)
        self.page_words, self.server_words = words.get("page", {}), words.get("server", {})
        self._patterns = sorted(((re.compile("(.*?)".join(re.escape(p) for p in _HOLE.split(text)[::2]), re.S), new)
                                 for text, new in self.server_words.items() if _HOLE.search(text)),
                                key=lambda pair: -len(pair[0].pattern))   # das Genaueste zuerst

    def say(self, text, depth=3):
        """Eine fertige Meldung. Was darin eingesetzt wurde, kann selbst wieder eine sein."""
        if text in self.server_words:
            return self.server_words[text]
        if not depth or not text or len(text) > 4000:
            return text
        for pattern, new in self._patterns:
            m = pattern.fullmatch(text)
            if m:
                return self.fill(new, [self.say(part, depth - 1) for part in m.groups()])
        return text

    def fill(self, text, values):
        values = iter(values)
        return _HOLE.sub(lambda _: str(next(values)), self.server_words.get(text, text)).replace("%%", "%")

    def page(self, source, code):
        """Eine Seite, deren Texte und Beschriftungen im Katalog stehen"""
        source = source.replace('<html lang="de"', '<html lang="%s"' % code, 1)
        if not self.page_words:
            return source
        out = []
        for i, part in enumerate(_TAG.split(source)):
            if i % 2:
                part = _SHOWN.sub(lambda m: '%s="%s"' % (m.group(1), html.escape(self.page_words.get(m.group(2), m.group(2)))), part)
            else:
                text = " ".join(part.split())
                if text in self.page_words:
                    at = part.index(text[0])
                    part = part[:at] + html.escape(self.page_words[text], quote=False) + part[len(part.rstrip()):]
            out.append(part)
        return "".join(out)


def load(folder=FOLDER):
    return {code: catalog(code, folder) for code in LANGUAGES}


def catalog(code, folder=FOLDER):
    return Catalog(None if code == "de" else os.path.join(folder, code + ".json"))
