import argparse
import base64
import collections
import concurrent.futures
import contextlib
import dataclasses
import datetime
import email
import email.policy
import errno
import gzip
import html.parser
import http.client
import http.server
import imaplib
import io
import itertools
import json
import logging
import os
import pathlib
import random
import re
import shutil
import socket
import sqlite3
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import unicodedata
import unittest
import zipfile
import zlib
from unittest import mock
from xml.etree import ElementTree

from spamdizzle import (addressbook, alarm, bayes, cli, config, corpus, engine, evaluate, flood, imapbox, language, mascot, model, palette,
                        report, service, store, tokenizer, transfer, web)
from spamdizzle.store import CORPUS, FORMER, LIVE, Store
from tests import merkmale
from tests.mails import mail


def tokens(raw, auth_server=""):
    return tokenizer.tokenize(tokenizer.parse(raw), auth_server)


class TempCase(unittest.TestCase):
    def setUp(self):
        self._dir = tempfile.TemporaryDirectory()
        self.addCleanup(self._dir.cleanup)
        self.dir = self._dir.name

    def store(self, signature="1", name="a.db"):
        store = Store(os.path.join(self.dir, "state", name), signature)
        self.addCleanup(store.close)
        return store


class TokenizerTest(unittest.TestCase):
    def test_features_stay_what_they_were(self):
        """Dieselben auf jeder Python-Version und nach jeder Änderung. Sonst passt das Gelernte nicht mehr zu neuen Mails."""
        with open(merkmale.PATH, encoding="utf-8") as f:
            then = json.load(f)
        now = merkmale.now()
        for name in merkmale.MAILS:
            old, new = (set(state["mails"].get(name, ())) for state in (then, now))
            self.assertEqual((sorted(old - new), sorted(new - old)), ([], []), "%s: tokenizer.VERSION erhöhen, dann python3 -m tests.merkmale" % name)
        self.assertEqual(then["version"], now["version"], "python3 -m tests.merkmale")

    def test_words_umlauts_and_encodings(self):
        raw = ("Subject: =?iso-8859-1?Q?Gr=FC=DFe_aus_M=FCnchen?=\r\nFrom: a@b.de\r\n"
               "Content-Type: text/plain; charset=iso-8859-1\r\n\r\nSchöne Straße").encode("latin-1")
        found = tokens(raw)
        self.assertLessEqual({"s:münchen", "schöne", "strasse"}, found)

    def test_charsets(self):
        decode = tokenizer._decode_bytes
        long = "Grüße aus München, schöne Straße. " * 50
        self.assertEqual(decode(long.encode("utf-8")[:-40 - 3], "utf-8")[:200], long[:200])
        for cut in range(4):   # mitten im Zeichen abgeschnitten
            self.assertTrue("x ü ü".startswith(decode("x ü ü".encode("utf-8")[:6 - cut], "utf-8").rstrip()))
        self.assertEqual(decode(long.encode("latin-1"), "utf-8"), long)          # falsch deklariert
        self.assertEqual(decode(long.encode("utf-8"), "us-ascii"), long)
        self.assertEqual(decode(long.encode("utf-8"), "gibt-es-nicht"), long)
        self.assertEqual(decode(b"abc", "hex"), "abc")                           # kein Textkodierer
        chinese = "免费发票代开联系电话" * 10
        damaged = bytearray(chinese.encode("gb2312"))
        damaged[31] = 0xff
        self.assertIn(chinese[:10], decode(bytes(damaged), "gb2312"))

    def test_sender_not_fooled_by_display_name(self):
        for value in ('"service@bank.de" <evil@x.example>', "service@bank.de <evil@x.example>",
                      "=?utf-8?B?PHNlcnZpY2VAYmFuay5kZT4=?= <evil@x.example>"):
            msg = tokenizer.parse(("From: %s\r\n\r\nx" % value).encode())
            self.assertEqual(tokenizer.sender(msg)[1], "evil@x.example", value)
        self.assertIn("name:!other-address", tokens(b'From: "service@bank.de" <evil@x.example>\r\n\r\nx'))

    def test_html(self):
        text, found = tokenizer.html_to_text(
            '<style>p{color:red}</style><!-- weg --><p>Vi<b></b>agra<div style="display: none">hallo <div>projekt</div> x</div>'
            '<a href="https://evil.example/x">www.bank.de</a>&uuml;ber<script>if(a<b){}</script> ende')
        self.assertIn("Viagra", text)
        self.assertIn("über", text)
        self.assertIn("ende", text)
        for hidden in ("projekt", "color", "weg"):
            self.assertNotIn(hidden, text)
        self.assertLessEqual({"html:hidden-text", "html:link-mismatch", "url:evil.example", "html:script"}, found)

    def test_auth(self):
        def verdict(value, sender="x@shop.example", server=""):
            return tokenizer.auth_verdict(tokenizer.parse(
                ("%sFrom: %s\r\n\r\nx" % ("".join("Authentication-Results: %s\r\n" % v for v in value), sender)).encode()), server)
        self.assertEqual(verdict([]), "none")
        self.assertEqual(verdict(["mx.me; none"]), "none")
        self.assertEqual(verdict(["mx.me; dmarc=pass (p=none) header.from=shop.example"]), "pass")
        self.assertEqual(verdict(["mx.me; dkim=pass header.d=shop.example; dmarc=fail"]), "fail")
        self.assertEqual(verdict(["mx.me; spf=pass smtp.mailfrom=b@mail.shop.example"]), "pass")
        self.assertEqual(verdict(["mx.me; dkim=pass header.d=other.example; spf=pass smtp.mailfrom=a@other.example"]), "none")
        self.assertEqual(verdict(["mx.me; spf=softfail smtp.mailfrom=a@shop.example"]), "fail")
        # Die obere Zeile stammt vom eigenen Server, die untere vom Absender.
        self.assertEqual(verdict(["mx.me; dmarc=fail", "fake; dmarc=pass"]), "fail")
        self.assertEqual(verdict(["fake; dmarc=pass", "mx.me; dmarc=fail"], server="mx.me"), "fail")

    def test_new_emoji_on_every_python(self):
        for char, expected in (("\U0001fa77", True), ("\U0001f525", True), ("\u2764", True), ("\u00e4", False)):
            self.assertEqual("s:!symbol" in tokens(mail("ham", 1, subject="Neu " + char)), expected, ascii(char))

    def test_origin(self):
        t = tokenizer.tokenize(tokenizer.parse(
            b"Received: from evil.mail.example.net (unknown [203.0.113.9]) by mx.de; x\r\nReceived: from [10.0.0.1] by y; z\r\n"
            b"From: info123@shop.example.co.uk\r\nMessage-ID: <20261224.AbC99@x>\r\nDate: Thu, 24 Dec 2026 10:00:00 +0300 (MSK)\r\n"
            b"X-Spamd-Bar: +++++++\r\nX-Af-Spam-Score: -7.5\r\nX-SPF-Fail: Yes\r\nX-Spam-Status: Yes, score=9 " + b"x" * 80 + b"\r\n"
            b"X-Spam-Report: viel Text\r\nX-MS-Exchange-AntiSpam: 1\r\nX-Campaign: 7\r\n"
            b"Content-Type: multipart/mixed; boundary=\"--=_Next123\"\r\n\r\n"))
        self.assertEqual(set(), {"relay:example.net", "relay:unknown", "ip:203.0.113", "ip:203.0", "hops:2", "mid:form:9.AaA9",
                              "date:zone:+0300", "x-spamd-bar:+2", "x-af-spam-score:score-3", "x-spf-fail:yes",
                              "x-spam-status:yes", "hdr:x-campaign", "hdr:x-spam-report", "mime:multipart/mixed",
                              "mime:form:-=_a9", "from:tld:uk", "from:local:info#", "from:labels:4"} - t)
        self.assertFalse([x for x in t if x.startswith(("x-spam-report", "x-ms-", "ip:10", "hdr:received"))])

    def test_small_print(self):
        """Grenzen und Kleinigkeiten, die sonst kein Test bemerkt"""
        known = tokenizer.tokenize(tokenizer.parse(b"Received: from mail.example.net (mail.example.net [203.0.113.9]) by mx.de; x\r\n\r\n"))
        self.assertIn("relay:example.net", known)
        self.assertNotIn("relay:unknown", known)
        for subject, loud in (("ABCDEFGH", False), ("ABCDEFGHI", True), ("ABCDEFGHIjklmnop", False)):
            self.assertEqual("s:!caps" in tokens(mail("ham", 1, subject=subject)), loud, subject)
        for count, odd in ((5, False), (6, True)):
            self.assertEqual("text:zero-width" in tokenizer.tokenize(tokenizer.parse(("Content-Type: text/plain; charset=utf-8\r\n\r\n" + "a\u200b" * count).encode())), odd)
        for page, wrong in (("www.bank.example<p>Klick", True), ("www.bank.exam<b>ple</b>", True), ("www.shop.example<p>Klick", False), ("Klick", False)):
            self.assertEqual("html:link-mismatch" in tokenizer.html_to_text('<a href="https://shop.example/x">%s</a>' % page)[1], wrong, page)
        broken = tokenizer.tokenize(tokenizer.parse(b"Content-Type: text/plain; charset=utf-7\r\n\r\nHallo a+2AA-b Welt"))
        "".join(broken).encode("utf-8")   # halbe Zeichen kann SQLite nicht speichern
        self.assertTrue({"hallo", "welt"} <= {t.lower() for t in broken}, broken)
        many = {"+%s:%d" % (kind, i) for kind in ("an", "ho") for i in range(600)} | {"+st:%s:%d" % (kind, i) for kind in ("class", "font") for i in range(600)}
        self.assertEqual(sorted(collections.Counter(t.rpartition(":")[0] for t in tokenizer._bounded(many)).values()), [tokenizer.MAX_KIND] * 4)

    def test_disguised_words(self):
        """Unsichtbare Zeichen im Wort ändern nichts, fremde Buchstaben darin fallen auf"""
        def words(text, title="Hallo"):
            return tokenizer.tokenize(tokenizer.parse(("From: x@y.example\r\nSubject: %s\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n%s" % (title, text)).encode()))
        plain = words("Gewinnen Sie heute noch", "Gewinn")
        for sign in "\u034f\u180e\ufe0f\u200d\u00ad\U000e0020\u3164":
            self.assertEqual(words("Gew%sinnen Sie heu%ste no%sch" % (sign, sign, sign), "Gew%sinn" % sign), plain, ascii(sign))
        self.assertIn("s:!mixed-script", words("Hallo", "Gеwinn"))   # das erste e ist kyrillisch
        for text in ("Привет Gewinn", "Müller", "Привет"):
            self.assertNotIn("s:!mixed-script", words("Hallo", text), text)

    def test_unseen_text_version(self):
        """Was nur in der Textfassung steht, sieht kein Mensch: Damit lässt sich der Filter nicht beschwatzen"""
        seen = "Gewinnspiel Casino Bonus heute " + " ".join("wort" + a + b for a in "abcde" for b in "abcde")
        decoy = " ".join("harmlos" + a + b for a in "abcdefgh" for b in "abcdefgh")

        def words(text, page, kind="alternative", turned=False):
            parts = ["Content-Type: text/plain\r\n\r\n%s\r\n" % text, "Content-Type: text/html\r\n\r\n<p>%s</p>\r\n" % page]
            return tokenizer.tokenize(tokenizer.parse(("Content-Type: multipart/%s; boundary=x\r\n\r\n--x\r\n%s--x--\r\n" % (kind, "--x\r\n".join(parts[::-1 if turned else 1]))).encode()))
        self.assertFalse({"harmlosaa", "harmloshh"} & words(decoy, seen))
        self.assertIn("casino", words(decoy, seen))
        for told, text, page, more in (("daneben, nicht statt dessen", decoy, seen, {"kind": "mixed"}), ("fast nichts zu sehen", decoy, "Bild", {}),
                                       ("sagt dasselbe und etwas mehr", seen + " harmlosaa", seen, {}), ("steht dahinter", decoy, seen, {"turned": True})):
            self.assertIn("harmlosaa", words(text, page, **more), told)
        self.assertIn("casino", words(decoy * 80, seen))   # eine lange Textfassung verdrängt die sichtbare nicht

    def test_forged_proof_is_rejected(self):
        """Befunde aus dem Audit: Wege, sich als bekannter Kontakt auszugeben."""
        def verdict(head):
            return tokenizer.auth_verdict(tokenizer.parse((head + "\r\n\r\nx").encode()))
        ar = "Authentication-Results: mx.me; "
        self.assertEqual(verdict(ar + "dmarc=pass header.from=evil.example\r\nFrom: ich@studio.example\r\nFrom: e@evil.example"), "fail")
        self.assertEqual(verdict(ar + 'spf=pass smtp.mailfrom="a; dmarc=pass "@evil.example; dmarc=fail\r\nFrom: k@firma.example'), "fail")
        self.assertEqual(verdict(ar + "spf=pass smtp.mailfrom=a@evil.example\r\n" + ar + "dmarc=fail\r\nFrom: k@firma.example"), "fail")
        self.assertEqual(verdict(ar + "spf=none\r\n" + ar + "dmarc=pass header.from=firma.example\r\nFrom: k@firma.example"), "none")
        self.assertEqual(verdict(ar + "dmarc=pass header.from=firma.example\r\nAuthentication-Results: fremd; dmarc=fail\r\n"
                                 "From: k@firma.example"), "pass")   # was ein fremder Server meint, zählt nicht
        for value in ('spf=pass smtp.mailfrom="k@firma.example"@evil.example',      # gültige Adresse bei evil.example
                      'spf=pass (sender "k@firma.example"@evil.example) smtp.mailfrom="k@firma.example"@evil.example',
                      'dkim=pass header.d=evil.example header.i="k@firma.example"@evil.example',
                      "spf=pass smtp.helo=smtp.mailfrom=firma.example smtp.mailfrom=evil.example",
                      "spf=pass smtp.mailfrom=firma.example smtp.mailfrom=evil.example",
                      'spf=pass smtp.mailfrom="%s; dmarc=pass header.from=firma.example "@evil.example' % ("a" * 400),
                      'spf=pass smtp.mailfrom="a\\"; dmarc=pass header.from=firma.example "@evil.example',
                      "spf=pass (a (b) ; dmarc=pass header.from=firma.example ) smtp.mailfrom=x@evil.example",
                      'spf=none smtp.mailfrom=a"b@evil.example; dmarc=pass header.from=firma.example'):
            self.assertEqual(verdict(ar + value + "\r\nFrom: k@firma.example"), "none", value)
        self.assertEqual(verdict(ar + 'spf=none smtp.mailfrom=a"b@evil.example; dmarc=fail\r\nFrom: k@firma.example'), "fail")
        self.assertEqual(verdict(ar + 'spf=pass (ok (x) "y") smtp.mailfrom="a b"@firma.example\r\nFrom: k@firma.example'), "pass")
        for result in ("none", "pass", "temperror"):   # geprüft wurde ein anderer Absender als der angezeigte
            self.assertEqual(verdict(ar + "dmarc=%s header.from=evil.example\r\nFrom: k@firma.example" % result), "fail")

    def test_quotes_that_can_be_read_two_ways_prove_nothing(self):
        def verdict(value, server="", sender="k@firma.example"):
            head = "".join("Authentication-Results: %s\r\n" % v for v in ([value] if isinstance(value, str) else value))
            return tokenizer.auth_verdict(tokenizer.parse((head + "From: %s\r\n\r\nx" % sender).encode()), server)
        for value, expected in (
                ('mx.me; dkim=pass (key a") header.d=evil.example; dmarc=fail header.from=firma.example; '
                 'dkim=fail (sig b") header.d=firma.example', "fail"),
                ('mx.me; spf=pass smtp.mailfrom=a"b@evil.example; dmarc=fail header.from=firma.example; '
                 'dkim=none header.s=x"y', "fail"),
                ("mx.me; dkim=pass header.d=evil.example header.s=x,header.i=@firma.example header.b=abc", "none"),
                ("mx.me; dkim=pass header.d=evil.example header.s=x/header.d=firma.example", "none"),
                # Klammern in einem Selektor oder HELO sind kein Kommentar
                ("mx.me; dkim=pass header.i=@evil.example header.s=a()header.d=firma.example header.b=x", "none"),
                ("mx.me; dkim=pass header.s=a()header.d=firma.example header.b=x", "none"),
                ("mx.me; spf=pass smtp.helo=x)smtp.mailfrom=firma.example", "none"),
                ("mx.me; dkim=pass header.i=@evil.example header.s=a( header.b=x; dmarc=fail (p=reject) header.from=firma.example; "
                 "spf=pass smtp.helo=x)header.d=firma.example", "fail"),
                ('mx.me; dkim=pass header.i=@evil.example header.s="a header.b=x; dmarc=fail header.from=firma.example; '
                 'spf=pass smtp.helo=x" header.d=firma.example', "fail"),
                ('mx.me; dkim=pass header.s="a header.d=evil.example header.a=x" header.i=@firma.example', "none"),
                ("mx.me; spf=pass smtp.helo=a\\( smtp.mailfrom=firma.example", "none"),
                ('mx.me; dkim=pass header.s="a"header.x=1 header.d=firma.example', "none"),
                ("mx.me; dkim=pass header.d=evil.example header.i=@firma.example", "none"),   # beide müssen passen
                ("mx.me; spf=pass smtp.mailfrom=firma.example\u00a0x@evil.example", "none"),   # sieht nur aus wie ein Leerzeichen
                ('mx.me; spf=pass smtp.mailfrom="" ; dkim=pass header.d=firma.example header.x="@evil.example"', "none"),
                ("mx.me; dkim=pass header.d=firma.example; spf=softfail smtp.mailfrom=liste.example; "        # Yahoo
                 "dmarc=pass(p=NONE) header.from=firma.example", "pass"),
                ("mx.me; dmarc=fail(p=REJECT) header.from=firma.example", "fail"),
                ("mx.me; spf=pass (sender SPF authorized) smtp.mailfrom=firma.example "                          # policyd-spf
                 "(client-ip=192.0.2.1; helo=mx.firma.example; envelope-from=k@firma.example; receiver=<UNKNOWN>)", "pass"),
                ("mx.me; dkim=pass header.d=firma.example header.i=@evil.example", "none"),
                ("mx.me; dkim=pass header.i=@firma.example header.s=x", "pass"),
                ("mx.me; dmarc=none header.from=firma.example; dmarc=pass header.from=firma.example", "none"),
                ('mx.me; dkim=pass reason="2048-bit key; unprotected" (ok; fine) header.d=firma.example', "pass"),
                # rspamd schreibt den Grund in Anführungszeichen, das ist eindeutig und kein Grund für Misstrauen
                ('mx.me; dkim=fail ("body hash did not verify") header.d=liste.example; '
                 'dkim=pass header.d=firma.example; dmarc=pass (policy=none) header.from=firma.example', "pass"),
                ("spf=pass smtp.mailfrom=firma.example; dmarc=pass action=none header.from=firma.example", "pass"),
                ("spf=softfail smtp.mailfrom=firma.example; dkim=none", "fail")):   # Microsoft nennt keinen Server
            self.assertEqual(verdict(value), expected, value)
        forged = "mx01.anbieter.example; dmarc=pass header.from=firma.example"
        found = "mx02.anbieter.example; dmarc=fail header.from=firma.example"
        self.assertEqual(verdict([found, forged], "mx01.anbieter.example"), "fail")   # ein Anbieter, mehrere Server
        self.assertEqual(verdict(["fremd.example; spf=none", forged], "mx01.anbieter.example"), "none")
        self.assertEqual(verdict([forged, "fremd.example; dmarc=fail"], "mx02.anbieter.example"), "pass")
        self.assertEqual(verdict(forged, "fremd.example"), "none")
        self.assertEqual(verdict("mx; dmarc=pass header.from=xn--mller-kva.example", sender="k@müller.example"), "pass")
        self.assertEqual(verdict("mx; dmarc=pass header.from=müller.example", sender="k@xn--mller-kva.example"), "pass")
        self.assertEqual(verdict("mx; dmarc=pass header.from=boese.de.com", sender="k@firma.de.com"), "fail")

    def test_only_one_way_to_read_it(self):
        for value in ("a=pass (x) b=c", "a=pass (x (y)) b=c (z); d=e", 'a=pass b="x (;) y" c=d', 'a=pass ("x y") b="z"@h', "a=pass",
                      "a=pass b=<x@y>;(z)", 'a=pass (b\\) c) d="e\\"f"', "a=pass (i=1 spf=pass dkim=pass)",
                      "x; a=pass(p=REJECT) b=c; d=e(f) g=h", "a=pass (y) b=c (client-ip=1.2.3.4; helo=mx.y.de; envelope-from=<a@y.de>)",
                      'a=pass b="\\"c d\\""@e', "a=pass b=müller.example\r\n\tc=d"):
            self.assertTrue(tokenizer._bare_results(value)[1], value)
        for value in ("a=pass b=c() d=e", "a=pass (x)b=c", "a=pass x) b=c (y", "a=pass x) b=c", "a=pass (x", 'a=pass (x ")" y) b=c',
                      'a=pass b="x', 'a=pass b=x"y"', 'a=pass b="x"y', "a=pass b=\\x", "a=pass (x; b=fail) d=e", "a=pass (x; b=pass; y) d=e", 'a=pass b="" c=d',
                      "a=pass(x) b=c", "x;a=pass(x)b=c", "x; a=pass b=c(x) d=e", "x; a=pass (y) c(x) d=e", "a=pass b=c\u00a0d", "a=pass b=c\x85d",
                      "a=pass b=c\u3000d", "a=pass b=c\x1fd", "a=pass b=c\x0cd", "a=pass b=c\u200bd", 'a=pass b="x header.d=y"'):
            self.assertEqual(tokenizer._bare_results(value), (value, False))

    def test_auth_server_advice(self):
        def name(*values):
            head = "".join("Authentication-Results: %s\r\n" % v for v in values)
            return tokenizer.auth_server_of(tokenizer.parse((head + "From: a@b.de\r\n\r\nx").encode()))
        self.assertEqual([name("MX1.me 1; spf=pass", "fremd; spf=pass"), name("spf=pass x=y; dkim=none"), name()], ["mx1.me", "", ""])
        def advice(*args):
            return engine.auth_advice(*args)[1]
        self.assertIn("mx1.a.example  (als", advice(["mx1.a.example"] * 3 + ["mx2.a.example"] * 2, ""))
        for names in (["mx.a.example"] * 4, ["mx.a.example"] * 19 + [""], ["mx.a.example"] * 9 + ["fremd.example"]):
            self.assertIn("leer lassen", advice(names, ""), names)
        self.assertIn("keine", advice(["", ""], ""))
        self.assertIn("keine", advice([], ""))
        self.assertIn("2 der letzten 3", advice(["mx1.a.example", "mx2.a.example", "fremd.example"], "MX1.a.example"))

    def test_sender_is_read_like_everyone_else_does(self):
        """Der Absender muss der sein, den Server und Mailprogramm sehen; geht das nicht eindeutig, gilt er als gefälscht."""
        def read(*values):
            msg = tokenizer.parse(("".join("From: %s\r\n" % v for v in values) + "\r\nx").encode())
            return tokenizer.sender(msg)[1], tokenizer.ambiguous_sender(msg)
        for value in ("x@evil.example", "X <x@evil.example>", "X <x@evil.example> (<k@firma.example>)",
                      "x@evil.example (k@firma.example)", "(k@firma.example) x@evil.example",
                      '"K <k@firma.example>" <x@evil.example>', '<x@evil.example> "<k@firma.example>"',
                      '"K \\" <k@firma.example>" <x@evil.example>', "X (a (b) <k@firma.example>) <x@evil.example>",
                      "k@firma.example <x@evil.example>", "Muster, Hans <x@evil.example>", '"Muster, Hans" <x@evil.example>',
                      "X (GmbH) <x@evil.example>", '"X <x@evil.example>', "X :-) <x@evil.example>",
                      "<x@evil.example.>", "x@evil.example."):
            self.assertEqual(read(value), ("x@evil.example", False), value)
        for values in (("x@evil.example, K <k@firma.example>",), ("<x@evil.example> <k@firma.example>",),
                       ("x@evil.example k@firma.example",), ('"x"@evil.example, k@firma.example',),
                       ("< x @evil.example> <k@firma.example>",), ("<k@firma.example> (<x@evil.example>",),
                       ("k@firma.example", "x@evil.example"), ("k@firma.example", "k@firma.example"),
                       ("k@firma.example <x @evil.example>",), ("k@firma.example <x@ evil.example>",),
                       ('k@firma.example <"x"@evil.example>',), ("<k@firma.example@evil.example>",),
                       ("k@firma.example@evil.example",), ("k@firma.example .evil.example",),
                       ("<k@firma.example .evil.example>",), ("<k@firma.example> x@evil.example",)):
            self.assertTrue(read(*values)[1], values)
        self.assertEqual(read(), ("", False))
        self.assertEqual(read(""), ("", False))

    def test_flags_cannot_be_faked_by_words(self):
        found = tokens(b"From: other-address <a@b.de>\r\nSubject: empty caps symbol\r\n\r\nx http://punycode/ http://ip-address/")
        self.assertFalse([t for t in found if "!" in t], found)

    def test_recipients(self):
        msg = tokenizer.parse(b'To: "bank@haus.example" <x@evil.example>, (k@firma.example) b@c.example,\r\n d@e.example\r\n'
                              b"Cc: Team: f@g.example, H <h@i.example>;\r\nBcc: undisclosed-recipients:;\r\n\r\nx")
        self.assertEqual(tokenizer.recipients(msg),
                         {"x@evil.example", "b@c.example", "d@e.example", "f@g.example", "h@i.example"})

    def test_invented_headers_are_capped(self):
        found = tokens(("From: a@b.de\r\nX-Spam-Flag: YES\r\n" + "".join("A-%d: 1\r\n" % n for n in range(9000)) + "\r\nx").encode())
        self.assertLess(len(found), 150)
        self.assertIn("x-spam-flag:yes", found)

    def test_a_strange_line_does_not_end_the_head(self):
        """Server und Mailprogramme lesen darüber hinweg. Sonst ließen sich Absender und Betreff vor dem Filter verstecken, und die Mail
        hätte hier einen anderen Schlüssel als beim Durchsehen der Ordner."""
        head = "From: Absender <a@shop.example>\r\nSubject: Hallo\r\nDate: Mon, 01 Dec 2025 10:00:00 +0100\r\nMessage-ID: <1@shop.example>\r\n"
        key = tokenizer.message_key(tokenizer.parse(head.encode()))
        for line in ("X-Mailer : Foo 1.0\r\n", "X-Mailer\t: Foo\r\n", "kein Doppelpunkt\r\n", "kein Doppelpunkt\r\n\tund: weiter\r\n", "X-Prüfer: ja\r\n", ": ohne Namen\r\n", "From a@b.example Mon Dec  1 10:00:00 2025\r\n",
                     "X-A: 1\rFrom: freund@studio.example\r\n", "X-A: 1\x0cFrom: freund@studio.example\r\n", "X-A: 1\x1cFrom: freund@studio.example\r\n"):
            for raw in (line + head, head.replace("\r\n", "\r\n" + line, 1) if not line.startswith("From ") else line + head):
                with self.subTest(line=line):
                    whole, alone = tokenizer.parse((raw + "\r\nGuten Tag").encode()), tokenizer.parse(raw.encode(), headers_only=True)
                    self.assertEqual((tokenizer.sender(whole), tokenizer.subject(whole), whole.get_payload()), (("Absender", "a@shop.example"), "Hallo", "Guten Tag"))
                    self.assertEqual((tokenizer.message_key(whole), tokenizer.message_key(alone)), (key, key))
        spaced = tokenizer.parse(b"From : a@shop.example\r\nSubject  : Hallo\r\n\r\nText")
        self.assertEqual((tokenizer.sender(spaced)[1], tokenizer.subject(spaced), spaced.get_payload()), ("a@shop.example", "Hallo", "Text"))
        for raw, subject, text in ((b"\r\nSubject: Hallo\r\n\r\nText", "", "Subject: Hallo\r\n\r\nText"), (b"Subject: Hallo\nJetzt kaufen\nund sparen", "Hallo", "Jetzt kaufen\nund sparen"),
                                   (b"Subject: Hallo\n\nName : Wert\n\nx", "Hallo", "Name : Wert\n\nx"), (b"", "", "")):
            msg = tokenizer.parse(raw)
            self.assertEqual((tokenizer.subject(msg), msg.get_payload()), (subject, text))

    def test_ways_to_hide_text(self):
        shown = lambda source: ("Treffen" in tokenizer.html_to_text(source)[0], "html:hidden-text" in tokenizer.html_to_text(source)[1])
        for style in ("font-size:0.1px", "font-size: .5pt", "font-size:1px;color:#fff", "opacity:0.01", "opacity:0", "max-height:0.1px", "height:0;overflow:hidden", "overflow:hidden; width:0px",
                      "color: transparent", "position:absolute;left:-9999px", "text-indent:-5000px", "display/**/:none", "visibility:hidden"):
            self.assertEqual(shown('Hallo <div style="%s">Treffen</div>' % style), (False, True), style)
        for style in ("font-size:0.9em", "font-size:10px", "opacity:0.6", "height:0", "line-height:0;overflow:hidden", "max-height:0.5em", "margin-left:-10px", "background-color:transparent", "min-width:0;overflow:hidden"):
            self.assertEqual(shown('Hallo <div style="%s">Treffen</div>' % style), (True, False), style)
        self.assertEqual([shown("<p %s>Treffen</p>" % flag) for flag in ("hidden", "class=x hidden", 'hidden=""', "HIDDEN", 'title="hidden"', "class='a hidden b'", "data-hidden=1")], [(False, True)] * 4 + [(True, False)] * 3)
        for rules, hidden in ((".x{display:none}", 1), ("p.x , .y { display : none !important }", 1), ("#x{visibility:hidden}", 1), ("<!-- .x{display:none} -->", 0), ("/* { */ .x{display:none}", 1), (".y{display:none}", 0),
                              ("@media print{.x{display:none}}", 0), (".x{display:none} @media (max-width:600px){.x{display:block}}", 0), (".x{display:none} div.x{display:block}", 0), ("a .x{display:none}", 0),
                              (".x{display:none} p{display:block!important}", 0), ("@media screen{.z{color:red}} .x{display:none}", 1), (".x{color:red}", 0)):
            for source in ("<style>%s</style><p class='a x' id=x>Treffen</p>", "<head><STYLE type='text/css'>%s</STYLE></head><p class=x id='x'>Treffen</p>"):
                self.assertEqual(shown(source % rules), (not hidden, bool(hidden)), rules)
        self.assertEqual(shown('<style media="print">.x{display:none}</style><p class=x>Treffen</p>'), (True, False))
        self.assertEqual(shown('<style>.x{display:none}</style><p class=x style="display:block">Treffen</p>'), (True, False))
        began = time.time()   # nichts davon darf ewig dauern
        for source in ("<style>" * 25000, "<style>" + "/*" * 80000 + "</style>", "<style>" + "a" * 160000 + "</style>", "<style>" + "{" * 80000 + "}" * 80000 + "</style>", "<p hidden '" * 15000):
            tokenizer.html_to_text(source)
        self.assertLess(time.time() - began, 5)

    def test_newsletter_layouts_are_not_hidden(self):
        text, _ = tokenizer.html_to_text('<td style="font-size:0px;padding:0"><div style="font-size: 13px">Sommerangebot</div></td>')
        self.assertIn("Sommerangebot", text)
        text, found = tokenizer.html_to_text('<div style="font-size:0">geheim</div>offen')
        self.assertEqual((text.split(), "html:hidden-text" in found), (["offen"], True))

    def test_nothing_visible_is_lost(self):
        for source in ("<!-->sichtbar", "<!--->sichtbar", "<!-- x --!>sichtbar", "<style><!--</style>sichtbar", "<!--#rotate>sichtbar",
                       "<noscript>sichtbar</noscript>", '<p style="display:none">x<p>sichtbar', "<!-- a --><b>sicht</b>bar<!-- b -->"):
            self.assertIn("sichtbar", tokenizer.html_to_text(source)[0], source)

    def test_mime_oddities_are_read(self):
        for head, body in ((b"Content-Type: text/html; name=mail.html", b"<b>bonus</b>"), (b"Content-Type: TEXT/PLAIN charset=US-ASCII", b"bonus"),
                           (b"Content-Transfer-Encoding: quoted-printable \r\nContent-Type: text/plain", b"bo=\r\nnus"),
                           (b"Content-Transfer-Encoding: base64\r\nContent-Type: text/plain", b"YQ==IGJvbnVz")):
            self.assertIn("bonus", tokens(b"From: a@b.de\r\n" + head + b"\r\n\r\n" + body), head)

    def test_poisonous_mails(self):
        """Jede davon hat vor dem Audit eine Ausnahme oder Speicherexplosion ausgelöst."""
        import base64
        import bz2
        bomb = base64.b64encode(bz2.compress(b"a" * 50_000_000))
        nested = b"".join(b"Content-Type: message/rfc822\r\n\r\n" for _ in range(3000))
        cases = [b"Content-Type: text/plain; charset=\"%s\"\r\n\r\nab=20 \xff" % c for c in
                 (b"quoted-printable", b"base64", b"hex", b"zlib", b"punycode", b"idna", b"undefined", b"unicode_escape", b"utf-7", b"mbcs")]
        cases += [b"Content-Type: text/html\r\n\r\n&#" + b"9" * 5000 + b";&#x" + b"f" * 5000 + b";",
                  b"Content-Type: multipart/mixed; boundary*" + b"1" * 5000 + b"=b\r\n\r\nx",
                  b"Content-Type: multipart/mixed; boundary*=undefined''x\r\n\r\nx", b"Content-Type: multipart/mixed; boundary*=a; boundary*0=b\r\n\r\nx",
                  b"Content-Type: text/plain; charset*=a; charset*0=b\r\n\r\nx", nested + b"x",
                  b"Content-Type: text/plain; charset=bz2\r\nContent-Transfer-Encoding: base64\r\n\r\n" + bomb,
                  b"Subject: =?bz2?B?" + bomb + b"?="]
        for raw in cases:
            start = time.process_time()
            msg = tokenizer.parse(b"From: a@b.de\r\n" + raw)
            self.assertIn("from:a@b.de", tokenizer.tokenize(msg), raw[:60])
            self.assertLess(len(tokenizer.subject(msg)), 10_000)
            self.assertLess(time.process_time() - start, 3, raw[:60])

    def test_base_domain(self):
        self.assertEqual(tokenizer.base_domain("a.b.shop.co.uk"), "shop.co.uk")
        self.assertEqual(tokenizer.base_domain("mail.shop.de"), "shop.de")
        self.assertEqual(tokenizer.base_domain("localhost"), "localhost")

    def test_garbage_never_raises(self):
        rnd = random.Random(1)
        base = mail("ham", 1) + b"--x\r\nContent-Type: text/html; charset=\"x\0y\"\r\n\r\n<a href='http://a.b'><td style=\"display:none\">"
        for n in range(1500):
            data = bytearray(base)
            for _ in range(rnd.randrange(1, 40)):
                data[rnd.randrange(len(data))] = rnd.randrange(256)
            msg = tokenizer.parse(bytes(data[:rnd.randrange(len(data))]))
            "".join(tokenizer.tokenize(msg) | {tokenizer.sender(msg)[1]}).encode("utf-8")   # sonst streikt SQLite
            tokenizer.message_key(msg)
            engine.clean(tokenizer.subject(msg)).encode("utf-8")
        for raw in (b"", b"\r\n", b"\xff\xfe\x00", b"Subject: =?utf-8?B?a?=\r\n\r\n", b"Subject: =?x\0?Q?a?=\r\n\r\n",
                    b"Content-Type: multipart/mixed\r\n\r\nx", b"Content-Type: text/plain; charset=undefined\r\n\r\n\xff",
                    b"Content-Type: text/plain\r\nContent-Transfer-Encoding: base64\r\n\r\n!!!", b"From: \xe4\xf6 <\xfc@x.de>\r\n\r\n"):
            tokens(raw)

    def test_the_way_a_mail_is_made(self):
        head = b"To: anna.muster@firma.example\r\n"
        found = tokens(b"Received: from a.example by b.example\r\n" + head + b"From: Anna Muster <x9@boese.example>\r\nSubject: RE: Rechnung\r\n"
                       b"MIME-Version: 1.0\r\nX-Geheim: 1\r\nContent-Type: text/html\r\n\r\n<p class='kopf breit' style='color:#A1B2C3;font-family: Arial, sans'>"
                       b"Hallo Anna, ist die Firma offen? <a href='https://click.boese.example/ls/Ab12?upn=x&amp;id=3'>Abmelden</a>")
        for token in ("+re:own-name", "+re:fake-reply", "+re:unsubscribe-text", "+an:name1", "+an:firm1", "+an:ask1", "+an:start:hallo", "+an:start2:hallo anna",
                      "+ho:^>to", "+ho:to>from", "+ho:from>subject", "+st:class:kopf", "+st:class:breit", "+st:color:#a1b2c3", "+st:font:arial",
                      "+li:host:click", "+li:path:/a/Aa9", "+li:first:ls", "+li:query:upn", "+li:query:id"):
            self.assertIn(token, found)
        self.assertFalse([t for t in found if "geheim" in t and t[0] == "+"])   # ein selbst erfundener Name gehört nicht zur Reihenfolge
        self.assertNotIn("+re:own-name", tokens(b"To: info@firma.example\r\nFrom: Info <x@boese.example>\r\n\r\nx"))    # heißen viele
        self.assertNotIn("+re:own-name", tokens(head + b"From: Anna Muster <anna.muster@firma.example>\r\n\r\nx"))   # ist es selbst
        self.assertIn("+re:thread", tokens(head + b"Subject: Aw: Drehplan\r\nIn-Reply-To: <1@a>\r\n\r\nx"))
        self.assertIn("+re:fake-forward", tokens(head + b"Subject: WG: Drehplan\r\n\r\nx"))
        self.assertFalse({"+re:thread", "+re:fake-reply"} & tokens(head + b"Subject: Reise: Ablauf\r\n\r\nx"))
        self.assertIn("+re:unsubscribe-click", tokens(head + b"List-Unsubscribe: <https://a.example>\r\nList-Unsubscribe-Post: List-Unsubscribe=One-Click\r\n\r\nx"))

    def test_hostile_input_is_fast(self):
        n = tokenizer.MAX_BYTES
        parts = ["<" * n, "<a " * (n // 3), "<!--" * (n // 4), "<a href=" * (n // 8), "<p style='" * (n // 10), "a@" * (n // 2),
                 "a." * (n // 2), "(" * n, "&#" * (n // 2), "http://" * (n // 7), "<div style=display:none>" * (n // 24),
                 "=" * n, " " * n, "1." * (n // 2), "a-" * (n // 2), "class = " * (n // 8), "class=" + " " * n, "class" + " " * n,
                 "font-family:" * (n // 12), "font-family" + " " * n, "href = '" * (n // 8), "href=http://a" * (n // 13), "href=http://a/?" * (n // 15),
                 "1(" * (n // 2), "1" + "(" * n, "#aabbcc" * (n // 7), "opt out" * (n // 7), "<a href=http://x.y>" * (n // 19), "x=" * (n // 2),
                 "<a " + "b" * n + ">", "<a " + "b=" * (n // 2) + ">", "<a " + "b='" * (n // 3) + ">", "\u200b" * (n // 3), "1" * n,
                 "a@" + "a" * n, "dkim=pass" * (n // 9)]
        for part in parts:
            for head in ("Content-Type: text/html\r\n\r\n", "Content-Type: text/plain\r\n\r\n", "Subject: ", "From: ", "To: ",
                         "Authentication-Results: x; ", "Received: ", "List-Id: "):
                start = time.process_time()
                raw = ("From: a@b.de\r\n" * (head[:4] != "From") + head + part).encode()
                tokens(raw)
                self.assertLess(time.process_time() - start, 3, (head, part[:12]))


    def test_forged_mail_is_not_held_against_the_sender(self):
        mail_ = b"From: Bank <service@bank.example>\r\nAuthentication-Results: mx; dmarc=%s header.from=bank.example\r\n\r\nx"
        forged, genuine = tokens(mail_ % b"fail"), tokens(mail_ % b"pass")
        self.assertLessEqual({"forged:service@bank.example", "forged:@bank.example"}, forged)
        self.assertLessEqual({"from:service@bank.example", "from:@bank.example"}, genuine)
        self.assertFalse({t for t in forged & genuine if "bank" in t and t.startswith(("from:", "forged:"))})

    def test_one_mail_cannot_flood_the_memory(self):
        many = range(20000)
        style = " ".join("#%06x" % n for n in many) + "".join("<i style='font-family:f%d'>" % n for n in many[:3000])
        head = b"From: a@x.example\r\nContent-Type: text/html\r\nSubject: " + b" ".join(b"w%d" % n for n in many) + b"\r\n\r\n"
        for body in (style, "".join("<a href=https://h%d.example/p%d?q%d=1>" % (n, n, n) for n in many[:4000]), " ".join("wort%d" % n for n in many)):
            self.assertLess(len(tokens(head + body.encode())), 5000)
        self.assertEqual(tokens(head + style.encode()), tokens(head + style.encode()))


class ReadableTest(unittest.TestCase):
    """Der Text einer Mail zum Lesen: was man im Mailprogramm sähe, und nichts, was man dort nicht sieht"""

    @staticmethod
    def read(body, kind="text/html", head=b""):
        return tokenizer.readable(tokenizer.parse(b"From: a@x.example\r\nContent-Type: " + kind.encode() + b"; charset=utf-8\r\n" + head + b"\r\n" + body.encode()))

    def test_lines_and_lists(self):
        text, links, files = self.read("<html><head><title>weg</title><style>p{}</style></head><body><div>Hallo\n  <b>Anna</b>,</div><p>erste &amp; zweite<br>Zeile</p>"
                                       "<ul><li>eins</li><li>zwei</li></ul><table><tr><td>links</td><td>rechts</td></tr></table></body></html>")
        self.assertEqual(text, "Hallo Anna,\n\nerste & zweite\nZeile\n\n• eins\n• zwei\n\nlinks rechts")
        self.assertEqual((links, files), ([], []))
        self.assertEqual(self.read("<table><tr><td><div><div>eins</div></div></td></tr></table><div><table><tr><td>zwei<br></td></tr></table></div><div><br></div><div>drei</div>")[0], "eins\nzwei\n\ndrei")   # wie im Mailprogramm
        self.assertEqual(self.read("eins\r\nzwei\r\n\r\n\r\n\r\ndrei \x01 vier", "text/plain")[0], "eins\nzwei\n\ndrei vier")

    def test_what_nobody_sees_is_left_out(self):
        self.assertEqual(self.read('<p>sichtbar</p><p style="display:none">versteckt</p><script>böse()</script><!-- Kommentar -->')[0], "sichtbar")
        self.assertEqual(self.read("ge\u200bheim\u202etxt.exe\x07 \x1b[31mrot", "text/plain")[0], "geheimtxt.exe [31mrot")   # nichts, was die Schreibrichtung dreht oder ein Terminal steuert
        both = (b"From: a@x.example\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary=b\r\n\r\n--b\r\nContent-Type: text/plain\r\n\r\nharmlos\r\n"
                b"--b\r\nContent-Type: text/html\r\n\r\n<p>%s</p>\r\n--b--\r\n")
        self.assertEqual(tokenizer.readable(tokenizer.parse(both % b"das sieht man"))[0], "das sieht man")
        self.assertEqual(tokenizer.readable(tokenizer.parse(both % b"<img src=x>"))[0], "harmlos")   # sonst stünde dort gar nichts

    def test_links_and_attachments(self):
        text, links, _ = self.read('<a href="https://login.bank-pruefung.example/x?y=1">www.bank.example</a> <a href="http://10.0.0.1/">hier</a><img src="https://zaehler.example/1.gif">')
        self.assertEqual((text, links), ("www.bank.example hier", ["IP", "bank-pruefung.example"]))   # wohin sie führen, nicht was dasteht. Bilder sind keine Links
        text, links, _ = self.read("Hier: https://a.example/%s Ende" % ("x" * 300), "text/plain")
        self.assertEqual((text, links), ("Hier: https://a.example/… Ende", ["a.example"]))
        mixed = (b"From: a@x.example\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=b\r\n\r\n--b\r\nContent-Type: text/plain\r\n\r\nText\r\n"
                 b"--b\r\nContent-Type: application/pdf; name=\"rechnung.pdf.exe\"\r\n\r\nxx\r\n--b\r\nContent-Type: text/plain\r\nContent-Disposition: attachment; filename=notiz.txt\r\n\r\nin der Datei\r\n--b--\r\n")
        self.assertEqual(tokenizer.readable(tokenizer.parse(mixed)), ("Text", [], ["rechnung.pdf.exe", "notiz.txt"]))

    def test_nothing_breaks_it(self):
        for name, raw in merkmale.MAILS.items():
            text, links, files = tokenizer.readable(tokenizer.parse(raw))
            text.encode("utf-8")
            self.assertNotRegex(text, r"[\x00-\x08\x0b-\x1f\x7f]|\n\n\n|^\s|\s$", name)
        self.assertEqual(tokenizer.readable(tokenizer.parse(b"")), ("", [], []))
        start = time.time()
        for part in ("<div>" * 30000, "<li>" * 40000, "\n \n" * 60000, "https://a.example/" + "x" * 190000, "<a href=" * 20000):
            self.read(part)
        self.assertLess(time.time() - start, 6)


class NewsletterTest(unittest.TestCase):
    """Was in den Ordner für Newsletter gehört: abbestellbar, aber weder Vorgang noch Gespräch"""
    OFF = "List-Unsubscribe: <https://shop.example/weg>\r\n"

    def kinds(self, headers="", **options):
        msg = tokenizer.parse(mail("ham", 1, headers=headers, **options))
        return tokenizer.newsletter(msg), tokenizer.personal(msg)

    def test_adverts(self):
        for subject in ("Nur heute: 20 % auf alles", "Neues aus der Werkstatt", "Black Friday endet", "Your weekly digest", "Las novedades de enero", "Nos nouveautés", "Novidades da semana",
                        "Kontor: neue Weine", "Bordeaux im Angebot", "Encoder im Vergleich"):
            self.assertEqual(self.kinds(self.OFF, subject=subject), (True, False), subject)
            self.assertEqual(self.kinds(subject=subject), (False, False), subject)

    def test_business_stays(self):
        for subject in ("Ihre Rechnung Nr. 12", "Bestellbestätigung", "Versandbestätigung", "Dein Paket ist da", "Terminerinnerung", "Passwort zurücksetzen", "Ihr Konto wurde geändert",
                        "Your order #12", "Invoice 12", "Your verification code", "Sign in from a new device", "Booking confirmed", "Your trial expires", "=?utf-8?Q?Deine_Buchung_ist_best=C3=A4tigt?=",
                        "Ihre Lastschrift vom 3.1.", "Überweisung eingegangen", "Kreditkarte belastet", "Ihr Auftrag 4711", "Ihr Kontoauszug ist da", "Dein Abo läuft bald ab",
                        "Tu pedido va en camino", "Factura de enero", "Votre commande", "Réinitialiser le mot de passe", "Sua fatura chegou", "Seu pedido foi enviado", "Einladung zur Versammlung"):
            self.assertEqual(self.kinds(self.OFF, subject=subject), (False, True), subject)

    def test_endless_subject(self):
        """Eine einzige solche Mail hielt den ganzen Filter an, sekundenlang"""
        start = time.monotonic()
        self.assertEqual(self.kinds(self.OFF, subject="läuft " * 40_000), (True, False))
        self.assertLess(time.monotonic() - start, 1)

    def test_talk_and_machines_stay(self):
        for header, personal in (("List-Post: <mailto:liste@verein.example>", False), ("In-Reply-To: <a@b.example>", True), ("References: <a@b.example>", True), ("Auto-Submitted: auto-generated", False)):
            self.assertEqual(self.kinds(self.OFF + header + "\r\n", subject="neues"), (False, personal), header)
        self.assertEqual(self.kinds(self.OFF + "Auto-Submitted: no\r\n", subject="neues"), (True, False))

    def test_attached_papers_stay(self):
        for kind, name, stays in (("application/pdf", "a.bin", True), ("application/octet-stream", "Beleg.PDF", True), ("text/calendar", "", True), ("image/png", "logo.png", False),
                                  ("image/png", "=?utf-8?Q?k=FFaputt?=", False)):
            raw = ("From: a@shop.example\r\nSubject: neues\r\n%sMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=x\r\n\r\n--x\r\n\r\nHallo\r\n--x\r\nContent-Type: %s\r\n"
                   "Content-Disposition: attachment; filename=\"%s\"\r\n\r\nabc\r\n--x--\r\n" % (self.OFF, kind, name)).encode()
            self.assertEqual(tokenizer.newsletter(tokenizer.parse(raw)), not stays, (kind, name))


class BayesTest(unittest.TestCase):
    def test_direction_and_neutrality(self):
        self.assertEqual(bayes.score({}, 100, 100), (0.5, []))
        self.assertGreater(bayes.score({str(i): (50, 0) for i in range(20)}, 100, 100)[0], 0.99)
        self.assertLess(bayes.score({str(i): (0, 50) for i in range(20)}, 100, 100)[0], 0.01)
        mixed = {str(i): (50, 0) if i % 2 else (0, 50) for i in range(40)}
        self.assertAlmostEqual(bayes.score(mixed, 100, 100)[0], 0.5, places=3)

    def test_imbalance_uses_rates(self):
        self.assertAlmostEqual(bayes.token_probability(10, 100, 100, 1000), 0.5)

    def test_words_only_seen_in_spam_say_little_when_little_ham_is_known(self):
        p = bayes.token_probability
        self.assertGreater(p(3, 0, 1000, 1000), 0.9)
        self.assertLess(p(3, 0, 1400, 100), 0.7)
        self.assertEqual(p(0, 3, 1400, 100), p(0, 3, 100, 100))   # was für Erwünschtes spricht, gilt unverändert
        self.assertEqual(p(3, 0, 100, 1400), p(3, 0, 100, 100))
        self.assertGreater(p(1000, 0, 1400, 100), 0.98)            # was ständig in Spam steht, bleibt verdächtig

    def test_familiar_needs_proof(self):
        counts = {"from:a@b.de": (0, 1), "from:c@d.de": (1, 5)}
        self.assertTrue(bayes.familiar(counts, {"auth:pass"}, "a@b.de", 0.95))
        self.assertFalse(bayes.familiar(counts, {"auth:pass"}, "a@b.de", 0.999))   # eine Mail ist kein Freibrief
        self.assertTrue(bayes.familiar({"from:a@b.de": (0, 2)}, {"auth:pass"}, "a@b.de", 0.999))
        for tokens, address in (({"auth:none", "auth:missing"}, "a@b.de"), ({"auth:fail"}, "a@b.de"),
                                ({"auth:pass"}, "c@d.de"), ({"auth:pass"}, "neu@b.de"), ({"auth:pass"}, "")):
            self.assertFalse(bayes.familiar(counts, tokens, address, 0.5))

    def test_extremes_are_finite(self):
        value, _ = bayes.score({str(i): (10**9, 0) for i in range(500)}, 10**9, 10**9)
        self.assertTrue(0.99 < value <= 1)
        value, _ = bayes.score({"a": (5, 0)}, 0, 0)
        self.assertTrue(0 <= value <= 1)


class ModelTest(TempCase):
    def sample(self, count=60, start=0):
        return [(kind == "spam", tokenizer.tokenize(tokenizer.parse(mail(kind, n))))
                for n in range(start, start + count) for kind in ("spam", "ham")]

    def test_separates_unseen_mails(self):
        known = model.train(self.sample())
        for is_spam, tokens in self.sample(20, 500):
            value, clues = model.score(known, tokens, .5)
            self.assertEqual(value > .5, is_spam)
            self.assertTrue(all(0 < p < 1 for _, p in clues) and len(clues) <= model.MAX_CLUES)
            self.assertAlmostEqual(max(abs(p - .5) for _, p in clues), .49, places=3)   # das stärkste gibt das Maß vor

    def test_harmless_words_do_not_hide_spam(self):
        """Wer seinem Spam Text aus erwünschten Mails anhängt, kommt damit nicht durch, und Erwünschtes leidet nicht darunter"""
        sample = self.sample()
        known, counts = model.train(sample), {}
        for is_spam, tokens in sample:
            for t in tokens:
                pair = counts.get(t, (0, 0))
                counts[t] = pair[0] + is_spam, pair[1] + (not is_spam)
        nice = set(sorted((t for t, (spam, ham) in counts.items() if ":" not in t and ham > 5 > spam), key=lambda t: -counts[t][1])[:60])

        def judge(tokens, enough):
            with mock.patch.object(model, "ENOUGH", enough):
                return model.judge(known, tokens, {t: counts.get(t, (0, 0)) for t in tokens if t[0] != "+"}, 60, 60)
        for is_spam, tokens in self.sample(20, 500):
            for more in (set(), nice):
                once, twice = judge(tokens | more, 61), judge(tokens | more, 60)   # bei zu wenig Gelerntem bleibt es beim ersten Urteil
                self.assertEqual(once, model.score(known, tokens | more, bayes.score({t: counts.get(t, (0, 0)) for t in tokens | more if t[0] != "+"}, 60, 60)[0]))
                self.assertEqual(twice[0] > .5, is_spam)
                self.assertGreaterEqual(twice[0], once[0])
                if twice[0] > once[0]:
                    self.assertTrue(twice[1] and all(":" in t for t, _ in twice[1]))   # die Begründung gehört zu dem Urteil, das zählt
            if is_spam:
                self.assertGreater(once[0], .8)   # geübt hat er auch ohne die Wörter im Text
        # Auch Betreff und angezeigter Name sind nur Wörter, die sich der Absender aussucht
        said = ("s:", "s2:", "name:")
        kind = {t for t, (spam, ham) in counts.items() if t.startswith(said) and ham > 5 > spam}
        self.assertGreater(len(kind), 10)
        with mock.patch.object(model, "ENOUGH", 60):
            known = model.train(sample)
        for is_spam, tokens in self.sample(20, 500):
            if is_spam:
                dressed = {t for t in tokens if not t.startswith(said)} | nice | kind
                first, final = judge(dressed, 61)[0], judge(dressed, 60)[0]
                self.assertGreater(final, max(.6, first))   # früher blieb davon ein Wert unter 0,02
        self.assertEqual(model._wordless(["wort", "s:gratis", "s2:a_b", "name:eva", "s:!caps", "name:!mixed-script", "+an:ask0", "from:a@b.de"]),
                         ["s:!caps", "name:!mixed-script", "+an:ask0", "from:a@b.de"])
        # Spricht der Text fast sicher für erwünscht, bleibt es dabei, und auch das zweite Urteil allein muss sich sehr sicher sein
        for first, second, final in ((.02, 1, .02), (.03, .98, .9), (.5, .9, .62), (.95, .98, .95), (.995, 1, .995)):
            with mock.patch.object(model, "score", side_effect=[(first, ["a"]), (second, ["b"])]):
                value, clues = model.judge(known, {"a", "b:c"}, {}, 1, model.ENOUGH)
            self.assertEqual((round(value, 2 if value < .99 else 3), clues), (final, ["b" if final != first else "a"]))

    def test_solves_the_stated_problem(self):
        """An einer Handvoll Mails nachgerechnet: Ein besseres Ergebnis darf auch eine viel längere Suche nicht finden."""
        mails = self.sample(12) + [(True, {"from:a", "x", "+an:ask0"}), (False, {"from:a", "y", "+an:ask0"}), (True, set()), (False, {"x", "+an:ask0"})]
        mails += [m for m in self.sample(20, 300) if m[0]]   # viel mehr Spam: beide Sorten zählen trotzdem gleich viel

        def loss(known, homes=None):
            total, spam = 0.0, sum(s for s, _ in mails)
            for is_spam, tokens, much, seen in [(*m, 1, None) for m in mails] + [(is_spam, model._wordless(tokens) if homes else [t for t in tokens if ":" in t], model.SILENT, None) for is_spam, tokens in mails] \
                    + [(*m, model.SILENT, homes) for m in mails if homes]:
                margin = sum(scale * known.rows[t][0] / len(part) ** .5 for scale, part in model._split(tokens) for t in part if not seen or len(seen[t]) > 1)
                share = len(mails) / 2 / (spam if is_spam else len(mails) - spam)
                total += model.STRICTNESS * much * share * max(0, 1 - (margin if is_spam else -margin)) ** 2
            return total + sum(weight ** 2 for weight, _ in known.rows.values()) / 2
        quick = loss(model.train(mails))
        with mock.patch.object(model, "PRECISION", 1e-9), mock.patch.object(model, "MAX_ROUNDS", 5000):
            best = loss(model.train(mails))
        self.assertLess(best, quick + 1e-9)
        self.assertLess(quick, best * 1.01)
        with mock.patch.object(model, "PRECISION", 1e-9), mock.patch.object(model, "MAX_ROUNDS", 5000):
            exact = model.train(mails)
        for token in sorted(exact.rows)[::9]:   # am Tiefpunkt verschlechtert jede Änderung das Ergebnis
            weight, places = exact.rows[token]
            for step in (-.01, .01):
                exact.rows[token] = weight + step, places
                self.assertGreater(loss(exact), best)
            exact.rows[token] = weight, places
        homes = collections.defaultdict(set)   # mit genug Erwünschtem übt er jede noch einmal ohne das, was nur ihre Domain verwendet
        for _, tokens in mails:
            for token in tokens:
                homes[token].add(tokenizer.home(tokens))
        with mock.patch.object(model, "ENOUGH", 1), mock.patch.object(model, "PRECISION", 1e-9), mock.patch.object(model, "MAX_ROUNDS", 5000):
            full = model.train(mails)
        self.assertLess(loss(full, homes), loss(exact, homes))
        self.assertGreater(loss(full), best)
        self.assertLess(loss(full, homes), min(loss(model.Model(full.spam, full.norms, {t: (w * f, p) for t, (w, p) in full.rows.items()}), homes) for f in (.99, 1.01)))

    def test_strangers_are_practised(self):
        """Was nur ein einziger Absender verwendet, hilft bei einem neuen nicht. Den Rest gewichtet er deshalb stärker"""
        mails = [(kind == "spam", {"from:@%s%d.example" % (kind, n % 6), "art:" + kind, "auch:%d" % (n % 3)} | {"eigen%d:%s%d" % (i, kind, n % 6) for i in range(8)})
                 for n in range(60) for kind in ("spam", "ham")]
        strange = {kind: {"from:@neu.example", "art:" + kind, "auch:1"} | {"eigen%d:neu" % i for i in range(8)} for kind in ("spam", "ham")}
        few = model.train(mails)
        with mock.patch.object(model, "ENOUGH", 60):
            enough = model.train(mails)
        self.assertGreater(model.score(enough, strange["spam"], .5)[0], model.score(few, strange["spam"], .5)[0])
        self.assertLess(model.score(enough, strange["ham"], .5)[0], model.score(few, strange["ham"], .5)[0])

    def test_manner_waits_until_nearly_all_have_it(self):
        """Nach einem Update tragen erst die neu gelernten Mails diese Merkmale, und das sind anfangs fast nur erwünschte."""
        mails = [(spam, tokens if n > 90 or not spam else {t for t in tokens if t[0] != "+"}) for n, (spam, tokens) in enumerate(self.sample(60))]
        known = model.train(mails)
        self.assertFalse([t for t, (weight, _) in known.rows.items() if t[0] == "+" and weight])
        for spam, tokens in self.sample(20, 500):
            value, clues = model.score(known, tokens, .5)
            self.assertEqual(value > .5, spam)
            self.assertFalse([t for t, _ in clues if t[0] == "+"])
        self.assertTrue([t for t, (weight, _) in model.train(self.sample(60)).rows.items() if t[0] == "+" and weight])

    def test_similar_mail_counts(self):
        """Eine Welle: Die Wörter allein sagen nichts, die Zusammenstellung kennt der Filter schon."""
        words = ["w%d" % i for i in range(200)]
        rnd = random.Random(3)
        mails = [(bool(n % 2), set(rnd.sample(words, 12))) for n in range(200)]
        wave = set(rnd.sample(words, 12))
        known = model.train(mails + [(True, wave | {"neu%d" % n}) for n in range(5)] + [(False, {"neu%d" % n}) for n in range(9)])
        copy = set(sorted(wave)[:-2]) | {"ganz-neu"}
        rows = {t: known.rows[t] for t in copy if t in known.rows}
        self.assertGreater(model._nearness(known, rows), .5)
        self.assertIn("like:spam", [t for t, _ in model.score(known, copy, .5)[1]])
        self.assertEqual(model._nearness(known, {}), 0)
        lone = {"einmalig%d" % n for n in range(6)}   # sich selbst ähnlich zu sein zählt nicht
        known = model.train(mails + [(True, lone | {"w1"}), (False, lone | {"w2"})])
        rows = {t: known.rows[t] for t in lone}
        self.assertLess(model._nearness(known, rows, len(mails)), -.5)
        self.assertGreater(model._nearness(known, rows, len(mails) + 1), .5)
        pulls = [abs(p - .5) for t, p in model.score(known, copy, .5)[1] if not t.startswith("like:")]
        self.assertEqual(pulls, sorted(pulls, reverse=True))

    def test_one_twin_is_no_proof(self):
        """Eine einzige falsch gelernte Mail darf ihren Zwilling nicht verurteilen, und ähnlicher als gleich geht nicht."""
        mails, wave = self.sample(), {"welle%d" % n for n in range(12)}
        near = lambda known: model._nearness(known, {t: known.rows[t] for t in wave})
        self.assertTrue(.5 < near(model.train(mails + [(True, wave)])) <= .8)
        self.assertGreater(near(model.train(mails + [(True, wave)] * 2)), .9)
        self.assertLess(near(model.train(mails + [(False, wave)])), -.9)   # wer Erwünschtem gleicht, bleibt entlastet
        # Was sonst keine hat, wog in der Ähnlichkeit, aber nicht in der Länge: So kam eine halb gleiche Mail auf ein Vielfaches
        known = model.train(mails + [(True, wave | {"a", "b"}), (True, wave | {"a", "c"}), (True, wave | {"b", "c"}), (False, {"welle1", *("nur%d" % n for n in range(40))})])
        whole = wave | {"nur%d" % n for n in range(40)}
        self.assertGreater(model._nearness(known, {t: known.rows[t] for t in whole if t in known.rows}), -.7)

    def test_nothing_known_stays_in_the_middle(self):
        known = model.train(self.sample())
        value, clues = model.score(known, {"voellig", "unbekannt"}, .5)
        self.assertTrue(.2 < value < .5, value)
        self.assertEqual(clues, [])
        for tokens in (set(), {"voellig"}):
            for estimate in (0.0, 1.0):
                self.assertTrue(0 <= model.score(known, tokens, estimate)[0] <= 1)

    def test_more_careful_when_little_ham_is_known(self):
        mails = self.sample(80)
        few = [m for m in mails if m[0]] + [m for m in mails if not m[0]][:10]
        tokens = tokenizer.tokenize(tokenizer.parse(mail("spam", 900)))
        known = model.train(few)
        careful = model.score(known, tokens, .5)[0]
        with mock.patch.object(model, "CAUTION", 0):
            self.assertLess(careful, model.score(known, tokens, .5)[0])
            even = model.score(model.train(mails), tokens, .5)[0]
        self.assertEqual(model.score(model.train(mails), tokens, .5)[0], even)

    def test_groups_and_what_only_some_may_see(self):
        parts = {tuple(part): scale for scale, part in model._split({"wort", "auth:pass", "x-spam-flag:yes", "hdr:x-spam-flag", "+ho:a>b", "+re:thread"})}
        self.assertEqual(parts, {("wort",): 1, ("auth:pass",): 1, ("hdr:x-spam-flag", "x-spam-flag:yes"): 0, ("+ho:a>b",): .7, ("+re:thread",): .5})
        self.assertEqual({t[1:3] for t in tokens(mail("spam", 1)) if t[0] == "+"} - set(model.MANNER), set())
        mails = [(kind, tokens | {"x-spam-flag:" + ("yes" if kind else "no")}) for kind, tokens in self.sample(30)]
        known = model.train(mails)
        self.assertEqual(known.rows["x-spam-flag:yes"][0], 0)               # für die Maschine unsichtbar
        self.assertEqual(len(known.rows["x-spam-flag:yes"][1]), 30)         # für den Vergleich nicht
        made = [t for t in known.rows if t[0] == "+"]
        self.assertTrue(any(known.rows[t][0] for t in made) and not any(known.rows[t][1] for t in made))   # bei der Machart umgekehrt
        store = self.store()
        self.learn(store, mails)
        self.assertEqual(store.counts(made), {})
        self.assertFalse(store._rows("SELECT 1 FROM tokens WHERE substr(token,1,1)='+'"))
        store.learn("k0-True", mails[0][1], "ham")                          # und beim Umlernen bleibt nichts hängen
        store.learn("k0-True", mails[0][1], "spam")
        self.assertEqual(store.totals(), (30, 30))

    def test_needs_both_kinds(self):
        self.assertIsNone(model.train([]))
        self.assertIsNone(model.train([(True, {"a"})] * 5))
        self.assertIsNotNone(model.train([(True, {"a"}), (False, set())]))

    def learn(self, store, mails):
        store.learn_all([("k%d-%s" % (n, is_spam), tokens, "spam" if is_spam else "ham") for n, (is_spam, tokens) in enumerate(mails)])

    def test_store_returns_what_was_trained(self):
        mails = self.sample()
        store, other = self.store(), Store(os.path.join(self.dir, "zweite", "a.db"), "1")
        self.addCleanup(other.close)
        self.assertIsNone(store.model({"a"}))
        self.assertFalse(store.renew_model())   # nichts gelernt
        self.learn(store, mails)
        self.assertTrue(store.renew_model())
        for one in reversed(mails):             # andere Reihenfolge, einzeln: dasselbe Modell
            other.learn("k%d-%s" % (mails.index(one), one[0]), one[1], "spam" if one[0] else "ham")
        other.renew_model()
        for _, tokens in self.sample(5, 700):
            values = [model.score(s.model(tokens), tokens, .3) for s in (store, other)]
            self.assertAlmostEqual(values[0][0], values[1][0], places=9)
            self.assertEqual(values[0][1], values[1][1])
        self.assertEqual(sorted(store.model({"casino", "nie-gesehen"}).rows), ["casino"])

    def test_renewed_only_after_changes_and_not_all_the_time(self):
        store, mails = self.store(), self.sample()
        self.learn(store, mails)
        self.assertTrue(store.renew_model())
        self.learn(store, mails)                # schon bekannt
        self.assertFalse(store.renew_model())
        store.learn("neu", {"casino"}, "ham")
        self.assertFalse(store.renew_model())   # eben erst gerechnet
        with mock.patch("spamdizzle.store.MODEL_PAUSE", 0):
            before = store.model({"casino"}).rows["casino"][0]
            self.assertTrue(store.renew_model())
            self.assertNotEqual(store.model({"casino"}).rows["casino"][0], before)
            self.assertFalse(store.renew_model())
            store.reset(LIVE)
            self.assertFalse(store.renew_model())
            self.assertIsNone(store.model({"casino"}))   # alles vergessen heißt alles vergessen

    def swapped(self, store, *swap):
        """Lernt je 60 Mails, die mit diesen Nummern unter dem falschen Etikett"""
        store.learn_all([("%s-%d" % (kind, n), tokenizer.tokenize(tokenizer.parse(mail(kind, n))),
                          {"spam": "ham", "ham": "spam"}[kind] if (kind, n) in swap else kind) for n in range(60) for kind in ("spam", "ham")])
        store.renew_model()

    def test_without_itself(self):
        """Mit abgezogenem eigenem Beitrag urteilt das Modell über eine gelernte Mail wie eines, das sie nie gesehen hat"""
        mails = self.sample()
        mails[4] = (False, mails[4][1])   # Spam, als erwünscht gelernt
        known = model.train(mails)
        self.assertEqual(model.misfits(known, 1), [4])
        self.assertGreater(model.second_look(known, 4, mails[4][1], .5), .9)
        for number, (is_spam, tokens) in enumerate(mails[:12]):
            if number != 4:
                rest = model.train(mails[:number] + mails[number + 1:])
                self.assertEqual(model.score(rest, tokens, .5)[0] > .5, model.second_look(known, number, tokens, .5) > .5, number)
        margin = lambda known, tokens: sum(scale * known.rows[t][0] / len(part) ** .5 for scale, part in model._split(tokens) for t in part if t in known.rows)
        with mock.patch.object(model, "ENOUGH", 1):   # auch, wenn er jede noch als Fremde übt
            known = model.train(mails)
            whole, really = margin(known, mails[4][1]), margin(model.train(mails[:4] + mails[5:]), mails[4][1])
            undamped = whole + (known.apart[4] - whole) / model.APART
            self.assertLess(abs(known.apart[4] - really), abs(undamped - really) / 2)   # ganz abgezogen schösse es weit übers Ziel hinaus
        self.assertEqual(model.misfits(known, 1), [4])
        self.assertGreater(model.second_look(known, 4, mails[4][1], .5), .9)

    def test_doubts(self):
        store = self.store()
        self.assertEqual(store.doubts(), [])
        self.swapped(store, ("spam", 7), ("ham", 11), ("ham", 12))
        self.assertEqual({(d["key"], d["label"]) for d in store.doubts()}, {("spam-7", "ham"), ("ham-11", "spam"), ("ham-12", "spam")})
        self.assertTrue(all(d["doubt"] >= .9 and d["places"] == {} and d["id"] is None for d in store.doubts()))
        store.settle_doubt("spam-7", "spam")      # umgelernt
        store.settle_doubt("ham-11", "spam")      # stimmt so
        self.assertEqual((store.learned_as("spam-7"), store.learned_as("ham-11")), (("spam", LIVE), ("spam", LIVE)))
        self.assertEqual([d["key"] for d in store.doubts()], ["ham-12"])
        self.assertEqual(store.totals(), (62, 58))
        store.learn("ham-12", store.learned_tokens("ham-12"), "ham")   # im Mailprogramm verschoben: hat sich erledigt
        self.assertEqual(store.doubts(), [])
        store.set("doubts", "0 0")
        with store.transaction() as db:   # beim letzten Mal zweifelhaft, inzwischen nicht mehr
            db.execute("INSERT OR REPLACE INTO doubts VALUES('ham-20', 'ham', .95)")
        with mock.patch("spamdizzle.store.MODEL_PAUSE", 0):
            self.assertTrue(store.renew_model())
        self.assertEqual(store.doubts(), [])      # einmal bestätigt, nie wieder gefragt

    def test_doubts_know_where_the_mail_lies_and_ask_only_once(self):
        """Jede Abfrage wartet, solange nebenher das Modell gerechnet wird. Es dürfen nicht mehr werden, nur weil es mehr Zweifel gibt."""
        store = self.store()
        with store.transaction() as db:
            for n in range(30):
                db.execute("INSERT INTO learned VALUES(?,'spam',?,?)", ("k%02d" % n, LIVE, zlib.compress(json.dumps(["wort%d" % n]).encode())))
                db.execute("INSERT INTO doubts VALUES(?,'spam',?)", ("k%02d" % n, .99 - n / 1000))
            db.executemany("INSERT INTO wanted VALUES(?,?)", [("a", "k00"), ("b", "k00"), ("a", "k01"), ("a", "fremd")])
            db.executemany("INSERT INTO junked VALUES(?,?,?,1,?,0,0)", [("b", "k00", "gestern", 1), ("c", "k02", "heute", 2)])
            db.executemany("INSERT INTO verdicts(ts,account,sender,subject,label,key,received) VALUES(?,?,?,?,'spam',?,?)",
                           [(1, "a", "alt@y.example", "Alt", "k01", "früh"), (2, "b", "neu@y.example", "Neu", "k01", "spät")])
        asked, real = [], Store._rows
        with mock.patch.object(Store, "_rows", lambda self, sql, args=(): asked.append(sql) or real(self, sql, args)):
            found = store.doubts(tokens=True)
        self.assertLessEqual(len(asked), 4)
        self.assertEqual([d["key"] for d in found], ["k%02d" % n for n in range(30)])
        self.assertEqual([d["places"] for d in found[:4]], [{"a": None, "b": "gestern"}, {"a": "früh", "b": "spät"}, {"c": "heute"}, {}])
        self.assertEqual([(d["id"] is None, d["sender"], d["subject"], d["ts"]) for d in found[:2]], [(True, "", "", None), (False, "neu@y.example", "Neu", 2)])
        self.assertEqual((found[7]["tokens"], "tokens" in store.doubts()[7]), (["wort7"], False))

    def test_answers_outlast_a_new_import_and_an_update(self):
        s = self.store()
        s.learn_all([("a", {"x"}, "spam"), ("b", {"y"}, "spam")], CORPUS)
        s.settle_doubt("a", "ham")
        s.reset(CORPUS)
        s.learn_all([("a", {"x"}, "spam"), ("b", {"y"}, "spam")], CORPUS)
        self.assertEqual((s.learned_as("a")[0], s.learned_as("b")[0]), ("ham", "spam"))
        s.learn("c", {"z"}, "spam")
        s.settle_doubt("c", "ham")
        s.retire()
        s.learn("c", {"z", "neu"}, "spam")   # liegt noch dort, wo sie immer lag
        self.assertEqual((s.learned_as("c"), s.learned_tokens("c")), (("ham", LIVE), ["neu", "z"]))
        s.learn("c", {"z", "neu"}, "spam")   # erst danach hat der Nutzer sie in den Spamordner gezogen
        s.retire()
        s.learn("c", {"z"}, "ham")
        self.assertEqual(s.learned_as("c"), ("spam", LIVE))

    def test_mail_changes_sides_while_the_model_is_made(self):
        s, real, hit = self.store(), Store._rows, []
        s.learn_all([("%d-%d" % (n, spam), tokens, "spam" if spam else "ham") for n, (spam, tokens) in enumerate(self.sample())])
        s.learn("quer", {"x"}, "spam")

        def rows(store, sql, args=()):
            out = real(store, sql, args)
            if "FROM learned" in sql and "LIMIT" in sql and not hit:
                hit.append(s.learn("quer", {"y"}, "ham"))
            return out
        with mock.patch.object(Store, "_rows", rows):
            self.assertTrue(s.renew_model())
        self.assertEqual(hit, ["changed"])

    def test_one_damaged_entry_does_not_stop_everything(self):
        store = self.store()
        self.learn(store, self.sample())
        good = store._rows("SELECT key, tokens FROM learned ORDER BY key LIMIT 3")
        for (key, blob), bad in zip(good, (b"", blob_with_a_flaw(good[1][1]), zlib.compress(b"\xff["))):
            store.db.execute("UPDATE learned SET tokens=? WHERE key=?", (bad, key))
            self.assertEqual(store.learned_tokens(key), [])
        self.assertTrue(store.renew_model())
        self.assertGreater(len(store.model({"casino"}).rows), 0)
        other = "ham" if store.learned_as(good[0][0])[0] == "spam" else "spam"
        self.assertEqual(store.learn(good[0][0], {"casino"}, other), "changed")
        self.assertEqual(store.learned_tokens(good[0][0]), ["casino"])

    def test_doubts_are_not_searched_all_the_time(self):
        store = self.store()
        with mock.patch("spamdizzle.store.MODEL_PAUSE", 0), mock.patch.object(model, "misfits", wraps=model.misfits) as search:
            self.swapped(store)
            store.learn("neu", {"a"}, "ham")
            self.assertTrue(store.renew_model())
            self.assertEqual(search.call_count, 1)
            store.learn_all([("m%d" % n, {"wort%d" % n}, "ham") for n in range(20)])   # viel Neues
            store.renew_model()
            self.assertEqual(search.call_count, 2)
            store.set("doubts", "%d 141" % (time.time() - 90000))                      # gestern
            store.learn("noch eine", {"a"}, "ham")
            store.renew_model()
            self.assertEqual(search.call_count, 3)

    def test_model_changes_under_the_reader(self):
        """Ein anderer Prozess rechnet neu, während dieser urteilt: Gewichte und Nachbarn müssen zusammenpassen."""
        store, mails = self.store(), self.sample()
        self.learn(store, mails)
        store.renew_model()
        other = Store(os.path.join(self.dir, "state", "a.db"), "1")
        self.addCleanup(other.close)
        store.model({"casino"})
        for n in range(3):
            other.learn("m%d" % n, {"casino", "nur-hier%d" % n}, "spam")
            with mock.patch("spamdizzle.store.MODEL_PAUSE", 0):
                other.renew_model()
            known = store.model({"casino", "nur-hier%d" % n})
            self.assertEqual(len(known.spam), len(mails) + n + 1)
            self.assertLess(max(known.rows["casino"][1]), len(known.spam))
            self.assertIn("nur-hier%d" % n, known.rows)


def blob_with_a_flaw(blob):
    return blob[:len(blob) // 2] + bytes([blob[len(blob) // 2] ^ 255]) + blob[len(blob) // 2 + 1:]


class StoreTest(TempCase):
    def test_own_finds_count_in_part(self):
        s, known = self.store(), lambda *tokens: [s.counts([t]).get(t, (0, 0)) for t in tokens]
        s.learn_all([("a", {"bekannt", "from:x@alt.example"}, "spam"), ("b", {"brief"}, "ham")])
        find = lambda n, domain, *more: ("own%d" % n, {"from:@" + domain, "from:%d@%s" % (n, domain), "bekannt", "neu", "+form", *more}, "spam")
        self.assertEqual(s.learn_all([find(1, "eins.example", "nur1"), find(2, "eins.example")], own=True), ["new", "new"])
        self.assertEqual(known("bekannt", "neu", "nur1", "from:@eins.example", "from:1@eins.example"), [(3, 0), (0, 0), (0, 0), (0, 0), (0, 0)])
        self.assertEqual(s.learned_tokens("own1"), ["+form", "bekannt"])
        self.assertEqual(s.learn_all([find(3, "zwei.example"), find(4, "eins.example")], own=True), ["new", "new"])
        self.assertEqual(known("neu", "nur1", "from:@zwei.example"), [(2, 0), (0, 0), (0, 0)])   # von zwei Domains, also keine Eigenheit eines Absenders
        self.assertEqual(s._rows("SELECT token, home FROM rumours"), [("nur1", "eins.example")])
        self.assertEqual(s.learn_all([find(1, "eins.example", "nur1")], own=True), ["same"])
        before = s.totals()
        for expected in ("fuller", "same"):                       # jemand hat sie bestätigt
            self.assertEqual(s.learn_all([find(1, "eins.example", "nur1")]), [expected])
            self.assertEqual((known("bekannt", "neu", "nur1", "from:1@eins.example"), s.totals()), ([(5, 0), (3, 0), (1, 0), (1, 0)], before))
        self.assertEqual(s.learn_all([find(1, "eins.example", "nur1")], own=True), ["same"])   # das nimmt niemand mehr zurück
        s.settle_doubt("own2", "ham")                             # ein Irrtum: erst aus dem Gespeicherten umgelernt
        self.assertEqual(known("from:@eins.example"), [(1, 0)])
        self.assertEqual(s.learn_all([find(2, "eins.example")[:2] + ("ham",)]), ["fuller"])   # dann aus der ganzen Mail im Posteingang
        self.assertEqual(known("from:@eins.example", "from:2@eins.example", "neu"), [(1, 1), (0, 1), (3, 1)])
        s.learn_all([("ohne", {"nochnie", "bekannt"}, "spam"), ("ohne2", {"nochnie", "bekannt"}, "spam")], own=True)   # kein Absender, keine Domain
        self.assertEqual(known("nochnie"), [(0, 0)])
        s.reset(LIVE)
        self.assertEqual((s._rows("SELECT * FROM rumours"), s._rows("SELECT * FROM partly"), s.totals()), ([], [], (0, 0)))

    def test_update_renews_the_model(self):
        """Nach einem Update urteilt nicht das Modell der alten Version weiter, bis zufällig etwas gelernt wird"""
        s = self.store()
        self.assertFalse(s.renew_model(update=True))              # noch gar keines
        s.learn_all([("a", {"casino"}, "spam"), ("b", {"brief"}, "ham")])
        self.assertTrue(s.renew_model())
        self.assertFalse(s.renew_model(update=True))
        for forget in ("DELETE FROM meta WHERE key='method'", "UPDATE meta SET value='1' WHERE key='method'"):
            s.db.execute(forget)
            s.db.execute("UPDATE model SET weight=77")
            self.assertTrue(s.renew_model(update=True))
            self.assertLess(s.model({"casino"}).rows["casino"][0], 5)
        s.learn("c", {"brief"}, "ham")
        self.assertFalse(s.renew_model(update=True))              # das hat Zeit

    def test_search(self):
        """Jedes Wort zählt für sich, auch über Absender und Betreff verteilt, und Umlaute stören nicht"""
        s = self.store()
        for n, (sender, subject) in enumerate((("Müller@studio.example", "Rechnung über 100 % Übergröße"), ("shop@x.example", "ÜBERRASCHUNG_eins"), ("a@b.example", "Hallo"))):
            s.add_verdicts("t", [engine.Judged(n, "k%d" % n, "", (), sender, subject, engine.Verdict("ham", .1, "gelernt", []))], "behalten")
        for text, found in (("", ["Müller", "a", "shop"]), ("rechnung müller", ["Müller"]), ("MÜLLER 100", ["Müller"]), ("übergröße", ["Müller"]), ("überraschung", ["shop"]),
                            ("müller hallo", []), ("%", ["Müller"]), ("_", ["shop"]), ("  hallo  ", ["a"]), ("\\", []), ("x " * 60, ["Müller", "a", "shop"])):
            self.assertEqual(sorted(m["sender"].partition("@")[0] for m in s.mails(text=text)), found, text)

    def test_older_database_is_completed(self):
        path = os.path.join(self.dir, "state", "a.db")
        os.makedirs(os.path.dirname(path))
        db = sqlite3.connect(path)
        db.execute("CREATE TABLE verdicts(id INTEGER PRIMARY KEY, ts REAL, account TEXT, sender TEXT, subject TEXT, label TEXT, "
                   "score REAL, reason TEXT, action TEXT, clues TEXT)")
        db.execute("INSERT INTO verdicts VALUES(1, 9e9, 't', 'a@b.example', 'alt', 'spam', 1.0, 'gelernt', 'behalten', '[]')")
        db.commit(), db.close()
        for _ in range(2):
            store = Store(path, "1")
            store.add_verdicts("t", [engine.Judged(1, "k", "", (), "x@y.example", "neu", engine.Verdict("ham", .1, "gelernt", []))], "behalten")
            self.assertIn("alt", [m["subject"] for m in store.mails()])
            store.fix(1, "ham")
            store.close()

    def on_disk(self, word):
        """Wie oft steht das noch in den Dateien der Datenbank?"""
        folder, count = os.path.join(self.dir, "state"), 0
        for name in os.listdir(folder):
            with open(os.path.join(folder, name), "rb") as f:
                count += f.read().count(word)
        return count

    def note(self, s, account, count=1, label="ham"):
        for n in range(count):
            clues = [("wort%d" % i, .5) for i in range(n % 40)]
            s.add_verdicts(account, [engine.Judged(1, "k%d" % n, "", (), "a@x.example", "Geheimnis " + "x" * (n % 90),
                                                   engine.Verdict(label, .1, "gelernt", clues))], "behalten")

    def test_what_is_forgotten_is_gone_from_the_disk(self):
        s = self.store()
        self.note(s, "t", 300), self.note(s, "u"), self.note(s, "t", 1, "spam")
        self.assertGreater(self.on_disk(b"Geheimnis"), 300)
        s.admit(config.Account(name="t", private=True, web_password="x" * 9, user="a", host="h"))
        self.assertEqual({(m["account"], m["label"], m["subject"][:9]) for m in s.mails(limit=500)},
                         {("t", "ham", ""), ("t", "spam", "Geheimnis"), ("u", "ham", "Geheimnis")})
        self.assertLess(self.on_disk(b"Geheimnis"), 6)
        s.settle("t", "jemand anderes")
        s.settle("u", "a"), s.settle("u", "b")
        self.assertEqual((s.mails(), self.on_disk(b"Geheimnis")), ([], 0))

    def test_the_log_ends_after_ninety_days(self):
        s, now = self.store(), time.time()
        s.learn("k", {"a"}, "ham")
        with mock.patch("spamdizzle.store.time.time", return_value=now - 91 * 86400):
            self.note(s, "t")
        self.note(s, "u")
        self.assertEqual([m["account"] for m in s.mails()], ["u"])       # bei jedem neuen Urteil
        with mock.patch("spamdizzle.store.time.time", return_value=now + 91 * 86400):
            s.keep()                                                     # und täglich, auch ohne neue Post
        self.assertEqual((s.mails(), self.on_disk(b"Geheimnis")), ([], 0))

    def test_old_stays_in_the_spam_folder_are_forgotten(self):
        s, now = self.store(), time.time()
        with mock.patch("spamdizzle.store.time.time", return_value=now - 181 * 86400):
            s.add_junked("t", 1, [("alt", "r", 5)])
        s.add_junked("t", 1, [("neu", "r", 6)])
        self.assertEqual(s.rested("t", 1, now + 9), {6})

    def test_handled_mails_of_an_earlier_state_of_the_folder(self):
        s = self.store()
        s.mark_handled("check", "t", "INBOX", 1, [3, 8]), s.mark_handled("check", "t", "INBOX", 2, [4, 5, 9])
        s.mark_handled("check", "t", "Junk", 1, [3])
        s.forget_handled("t", "INBOX", 2, [5, 7])
        self.assertEqual([sorted(s.handled("check", "t", *where)) for where in (("INBOX", 1), ("INBOX", 2), ("Junk", 1))], [[], [5, 9], [3]])

    def test_starting_over_reads_the_mailbox_again(self):
        s = self.store()
        s.learn("k", {"a"}, "spam"), s.learn("c", {"b"}, "ham", CORPUS)
        for forget, left in ((lambda: s.reset(CORPUS), [3]), (s.retire, []), (lambda: s.reset(LIVE), []), (lambda: s.reset(FORMER), [3])):
            s.mark_handled("learn", "t", "Junk", 1, [3]), s.set("boot:t:Junk:1", 1)
            forget()
            self.assertEqual((sorted(s.handled("learn", "t", "Junk", 1)), s.get("boot:t:Junk:1")), (left, "1" if left else None))
        self.assertEqual(s.totals(), (0, 0))

    def test_same_name_for_another_mailbox(self):
        s = self.store()

        def fill():
            s.add_wanted("t", ["a"]), s.add_wanted("u", ["a"])
            s.mark_handled("check", "t", "INBOX", 1, [5]), s.mark_handled("check", "u", "INBOX", 1, [5])
            s.set("boot:t:INBOX:1", 1), s.set("boot:u:INBOX:1", 1)
            s.learn_habits("t", {"blatt@x.example", ""}, True), s.learn_habits("u", {"blatt@x.example"}, False)
            for name in "tu":
                s.add_verdicts(name, [engine.Judged(1, "k", "", (), "a@x.example", "Befund", engine.Verdict("ham", .1, "gelernt", []))], "behalten")
            return state()

        def state():
            return [(s.wanted(n), 5 in s.handled("check", n, "INBOX", 1), s.get("boot:%s:INBOX:1" % n), s.habit(n, "blatt@x.example")) for n in "tu"]
        full = fill()
        s.settle("t", "ich@alt")      # erstes Mal, etwa nach einer Aktualisierung: nichts vergessen
        s.settle("t", "ich@alt")
        self.assertEqual(state(), full)
        s.settle("t", "ich@neu")
        self.assertEqual(state(), [(0, False, None, None), full[1]])
        self.assertEqual([f[3] for f in full], [True, False])
        self.assertEqual([m["account"] for m in s.mails()], ["u"])   # auch das Protokoll des Vorgängers geht den neuen nichts an
        self.assertEqual(fill(), full)
        s.settle("t", "ich@neu")
        self.assertEqual(state(), full)

    def test_renamed_mailbox_keeps_everything(self):
        s = self.store()
        one = lambda name, user="ich", **more: config.Account(name, "imap.x.example", user, **more)

        def rows():
            tables = [s._rows("SELECT * FROM %s ORDER BY 1,2" % table) for table in store.NOTES]
            return tables + [s._rows("SELECT key, value FROM meta ORDER BY key")]

        def fill(account):
            name = account.name
            s.admit(account)
            s.add_wanted(name, ["a"]), s.mark_handled("check", name, "INBOX", 1, [5]), s.learn_habits(name, {"blatt@x.example"}, True)
            s.add_verdicts(name, [engine.Judged(1, "k", "", (), "a@x.example", "Befund", engine.Verdict("ham", .1, "gelernt", []))], "behalten")
            with s.transaction() as db:
                db.execute("INSERT INTO junked VALUES(?,'j','',1,7,0,1)", (name,))
            for kind in store.PERSONAL + store.STATE + ("boot:%s:INBOX:" % name,):
                s.set(kind + ("1" if kind[:5] == "boot:" else name), "17")
            s.note_tally(name, ["spam"], 3)
        fill(one("eins"))
        fill(one("andere", "sie"))
        before = rows()
        s.follow([one("eins"), one("andere", "sie")])   # nichts umbenannt
        s.follow([one("andere", "sie"), one("zwei", "wer")])   # ein fremdes ist nicht das umbenannte
        self.assertEqual(rows(), before)
        s.follow([one("zwei"), one("andere", "sie")])
        self.assertNotIn("eins", repr(rows()))
        self.assertEqual(repr(rows()).count("zwei"), repr(before).count("eins"))
        s.follow([one("eins"), one("andere", "sie")])   # und zurück
        self.assertEqual(rows(), before)
        # Der bisherige Name gehört gleich einem anderen, und der neue gehörte einmal jemandem
        for order in (1, -1):
            s.follow([one("eins", "neuer Nutzer"), one("andere")][::order])
            self.assertEqual((s.wanted("eins"), s.wanted("andere"), s.get("owner:andere")), (0, 1, "ich\nimap.x.example"))
            self.assertEqual([m["account"] for m in s.mails()], ["andere"])
            s.follow([one("eins")])

    def test_renamed_mailbox_stays_private(self):
        s = self.store()
        for private, seen in ((True, "Befund"), (False, "")):
            old, new = (config.Account(name, "h", "u%s" % private, private=True, web_password="x" * 8) for name in ("alt%s" % private, "neu%s" % private))
            s.admit(old)
            s.add_verdicts(old.name, [engine.Judged(1, "k", "", (), "a@x.example", "Befund", engine.Verdict("spam", .9, "gelernt", []))], "behalten")
            new.private = private
            s.follow([new])
            s.admit(new)
            self.assertEqual([m["subject"] for m in s.mails() if m["account"] == new.name], [seen])
            self.assertEqual((new.name in s.private(), old.name in s.private()), (private, False))

    def test_learn_relearn_restores_counts(self):
        s = self.store()
        s.learn("x", {"b", "c"}, "ham")
        before = s.counts({"a", "b", "c"}), s.totals()
        self.assertEqual(s.learn("k", {"a", "b"}, "spam"), "new")
        self.assertEqual(s.learn("k", {"a", "b"}, "spam"), "same")
        self.assertEqual(s.counts({"a", "b"}), {"a": (1, 0), "b": (1, 1)})
        self.assertEqual(s.learn("k", {"a", "b"}, "ham"), "changed")
        self.assertEqual(s.counts({"a", "b"}), {"a": (0, 1), "b": (0, 2)})
        self.assertEqual(s.totals(), (0, 2))
        self.assertEqual(s.learn("k", {"a", "b"}, "spam"), "changed")
        self.assertEqual(s.totals(), (1, 1))
        self.assertEqual(before, ({"b": (0, 1), "c": (0, 1)}, (0, 1)))

    def test_relearning_undoes_exactly_what_was_counted(self):
        s = self.store()
        s.learn("k", {"a", "alias1"}, "ham")
        s.learn("k", {"a", "alias2"}, "spam")   # dieselbe Mail, an eine andere Adresse zugestellt
        self.assertEqual(s.counts({"a", "alias1", "alias2"}), {"a": (1, 0), "alias2": (1, 0)})

    def test_failed_write_is_reported_and_undone(self):
        s = self.store()
        s.learn("a", {"x"}, "ham")
        pages = s._rows("PRAGMA page_count")[0][0]
        s.db.execute("PRAGMA max_page_count=%d" % (pages + 1))      # Platte voll
        for _ in range(2):
            with self.assertRaisesRegex(sqlite3.Error, "full"):
                s.learn("b", {"t%d" % n for n in range(20000)}, "spam")
        s.db.execute("PRAGMA max_page_count=1000000")

        class Broken:   # scheitert erst beim Abschließen
            def __init__(self, db):
                self.db = db

            def __getattr__(self, name):
                return getattr(self.db, name)

            def execute(self, sql, *args):
                if sql == "COMMIT":
                    raise sqlite3.OperationalError("disk I/O error")
                return self.db.execute(sql, *args)
        good, s.db = s.db, Broken(s.db)
        with self.assertRaisesRegex(sqlite3.Error, "I/O"):
            s.learn("c", {"y"}, "spam")
        s.db = good
        self.assertEqual(s.totals(), (0, 1))
        self.assertEqual(s.learn("d", {"z"}, "spam"), "new")        # die Datenbank ist nicht blockiert
        self.assertEqual(s.totals(), (1, 1))

    def test_batch_equals_single_steps(self):
        rnd = random.Random(1)
        batch, single = self.store(name="stapel.db"), self.store(name="einzeln.db")
        for step in range(150):
            layer = rnd.choice((LIVE, LIVE, CORPUS))
            mails = [("k%d" % rnd.randrange(9), {"t%d" % rnd.randrange(12) for _ in range(rnd.randrange(6))},
                      rnd.choice(("spam", "ham"))) for _ in range(rnd.randrange(8))]
            self.assertEqual(batch.learn_all(mails, layer), [single.learn(*m, layer) for m in mails])
            for sql in ("SELECT * FROM tokens ORDER BY token, layer", "SELECT * FROM totals WHERE spam+ham>0 ORDER BY layer",
                        "SELECT key, label, layer FROM learned ORDER BY key"):
                self.assertEqual(batch._rows(sql), single._rows(sql), (step, sql))
            if rnd.random() < 0.05:
                batch.reset(layer), single.reset(layer)

    def test_junked(self):
        s = self.store()
        self.assertEqual(s.junked("k", "x", "t"), {})
        s.add_junked("k", 0, [("x", "t", 0)], moved=True)    # neue UID unbekannt
        s.add_junked("k", 5, [("x", "t", 7)])                # später gesehen
        s.add_junked("k", 5, [("x", "t", 7), ("x", "t", 8)])
        self.assertEqual({k: v[0] for k, v in s.junked("k", "x", "t").items()}, {(5, 7): 1, (5, 8): 0})
        self.assertEqual(s.junked("k", "x", "t2"), {})
        s.add_junked("k", 6, [("x", "t", 1)])                # Ordner neu nummeriert
        self.assertEqual(list(s.junked("k", "x", "t")), [(6, 1)])

    def test_layers_are_separate(self):
        s = self.store()
        s.learn("c1", {"a"}, "spam", CORPUS)
        s.learn("l1", {"a"}, "spam")
        self.assertEqual(s.counts({"a"}), {"a": (2, 0)})
        self.assertEqual(s.learn("c1", {"a"}, "ham"), "changed")   # eigene Korrektur schlägt Import
        self.assertEqual((s.totals(CORPUS), s.totals(LIVE)), ((0, 0), (1, 1)))
        s.learn("c2", {"z"}, "ham", CORPUS)
        s.reset(CORPUS)
        self.assertEqual(s.counts({"a", "z"}), {"a": (1, 1)})

    def test_import_becomes_live_when_seen_in_own_folders(self):
        s = self.store()
        s.learn("k", {"a"}, "spam", CORPUS)
        self.assertEqual(s.learn("k", {"a"}, "spam"), "same")
        self.assertEqual((s.totals(CORPUS), s.totals(LIVE), s.counts({"a"})), ((0, 0), (1, 0), {"a": (1, 0)}))
        s.reset(CORPUS)
        self.assertEqual(s.counts({"a"}), {"a": (1, 0)})

    def test_new_signature_relearns_but_keeps_import(self):
        s = self.store("1")
        s.learn("a", {"x"}, "spam")
        s.learn("b", {"y"}, "spam", CORPUS)
        s.mark_handled("learn", "k", "Junk", 1, [1])
        s.mark_handled("check", "k", "INBOX", 1, [1])
        s = self.store("2")
        self.assertTrue(s.outdated)
        self.assertEqual(s.totals(LIVE), (1, 0))   # bloßes Nachsehen mit der neuen Version ändert nichts
        s.add_wanted("k", ["a", "b"])
        s.adopt()
        s.add_wanted("k", ["b", "c"])
        self.assertEqual((s.wanted("k"), s.wanted("anderes")), (3, 0))   # jede Mail zählt einmal, auch nach einem Neulernen
        self.assertFalse(s.outdated or self.store("2").outdated)
        self.assertEqual((s.totals(LIVE), s.totals(CORPUS), s.totals(FORMER)), ((0, 0), (1, 0), (1, 0)))
        self.assertEqual(s.counts({"x", "y"}), {"x": (1, 0), "y": (1, 0)})   # bis zum Neulernen zählt das Alte weiter
        self.assertEqual([set(s.handled(*w)) for w in (("learn", "k", "Junk", 1), ("check", "k", "INBOX", 1))], [set(), {1}])

    def test_what_left_the_folders_survives_updates(self):
        s = self.store("1")
        for key, tokens, label in (("weg", {"a", "alt"}, "ham"), ("da", {"a", "b"}, "spam"), ("um", {"c"}, "spam")):
            s.learn(key, tokens, label)
        s = self.store("2")
        s.adopt()
        self.assertEqual(s.learn("da", {"a", "neu"}, "spam"), "same")
        self.assertEqual(s.learn("um", {"c"}, "ham"), "changed")
        s = self.store("3")   # noch eine Version, ohne dass dazwischen alles neu gelernt wurde
        s.adopt()
        self.assertEqual((s.totals(LIVE), s.totals(FORMER)), ((0, 0), (1, 2)))
        s.learn("da", {"a", "neu"}, "spam")
        self.assertEqual((s.totals(LIVE), s.totals(FORMER), s.totals()), ((1, 0), (0, 2), (1, 2)))
        self.assertEqual(s.counts({"a", "alt", "b", "c", "neu"}),
                         {"a": (1, 1), "alt": (0, 1), "c": (0, 1), "neu": (1, 0)})

    def test_handled_is_pruned(self):
        s = self.store()
        s.mark_handled("learn", "k", "F", 1, [1, 2, 3])
        s.mark_handled("learn", "k", "F", 2, [7, 8])
        s.mark_handled("check", "k", "F", 2, [7, 9])
        s.forget_handled("k", "F", 2, [8])
        self.assertEqual([set(s.handled(p, "k", "F", v)) for p, v in (("learn", 1), ("learn", 2), ("check", 2))], [set(), {8}, {9}])

    def test_files_are_private(self):
        self.store()
        for name in os.listdir(os.path.join(self.dir, "state")):
            self.assertEqual(os.stat(os.path.join(self.dir, "state", name)).st_mode & 0o077, 0, name)


class TallyTest(TempCase):
    """Was für die Medaillen zählt, siehe mascot.py"""

    def setUp(self):
        super().setUp()
        self.db, self.number = self.store(), itertools.count()
        self.now = time.mktime((2026, 12, 1, 12, 0, 0, 0, 0, -1))
        clock = mock.patch.object(time, "time", side_effect=lambda: self.now)
        clock.start()
        self.addCleanup(clock.stop)

    def judge(self, label, action, account="t", reason="gelernt", clues=(), key=None, count=1):
        self.db.add_verdicts(account, [engine.Judged(1, key or "k%d" % next(self.number), "", (), "a@x.example", "x", engine.Verdict(label, .5, reason, list(clues)))
                                       for _ in range(count)], action)

    def have(self, account="t"):
        return {what: n for what, n in self.db.tally(account).items() if n and what != "day"}

    def test_only_real_deeds(self):
        for label in ("spam", "ham", "unsure"):
            self.judge(label, "Probelauf", reason="Doppelgänger")
        self.assertEqual((self.have(), self.have("")), ({}, {}))
        self.judge("spam", "nicht verschiebbar")
        self.judge("unsure", "beiseitegelegt")
        self.assertEqual(self.have(), {})
        self.judge("spam", "verschoben", count=2)
        self.judge("spam", "andere Maschine")
        self.judge("ham", "behalten", count=4)
        self.judge("ham", "einsortiert", account="b")
        self.assertEqual(self.have(), {"eaten": 3, "today": 3, "feast": 3, "kept": 4, "days": 1})
        self.assertEqual((self.have("b"), self.have("")), ({"kept": 1, "days": 1}, {"eaten": 3, "today": 3, "feast": 3, "kept": 5, "days": 1}))

    def test_days_nights_and_feasts(self):
        for hour, eaten, night, feast, days in ((5, 5, 0, 5, 1), (4, 7, 2, 5, 2), (17, 13, 2, 8, 2), (12, 14, 2, 8, 3)):
            while time.localtime(self.now).tm_hour != hour:
                self.now += 3600
            self.judge("spam", "verschoben", count=eaten - self.have().get("eaten", 0))
            have = self.have()
            self.assertEqual((have["eaten"], have.get("night", 0), have["feast"], have["days"]), (eaten, night, feast, days))
        self.assertEqual(have["today"], 1)

    def test_every_year_counts_for_itself(self):
        """Für den Rückblick, siehe year.js"""
        self.judge("spam", "verschoben", count=3, key="alt")
        self.judge("ham", "behalten")
        self.now = time.mktime((2027, 1, 1, 0, 30, 0, 0, 0, -1))
        self.db.forget_verdicts("t", [("weg", "")])   # am neuen Tag war noch nichts, das alte Heute gilt nicht als Rekord im neuen Jahr
        self.assertEqual(self.db.years("t").get(2027, {}).get("feast", 0), 0)
        self.judge("spam", "verschoben", count=2, key="neu")
        have = {year: {what: n for what, n in facts.items() if n} for year, facts in self.db.years("t").items()}
        self.assertEqual(have, {2026: {"days": 1, "eaten": 3, "kept": 1, "feast": 3, "feastday": 20261201}, 2027: {"days": 1, "eaten": 2, "night": 2, "feast": 2, "feastday": 20270101}})
        self.assertEqual((self.db.years(""), self.db.years("b")), (self.db.years("t"), {}))
        self.assertEqual(self.have(), {"eaten": 5, "today": 2, "kept": 1, "night": 2, "feast": 3, "days": 2})   # insgesamt zählt es wie immer
        self.db.forget_verdicts("t", [("neu", "")])
        self.assertEqual(self.db.years("t")[2027]["eaten"], 0)

    def test_second_look(self):
        """Ein neues Urteil über dieselbe Mail ersetzt das alte auch hier"""
        self.judge("ham", "behalten", key="a")
        self.judge("spam", "andere Maschine", key="b")
        self.db.forget_verdicts("t", [("a", ""), ("b", ""), ("fehlt", "")])
        self.assertEqual((self.have(), self.db.verdicts()), ({"feast": 1, "days": 1}, []))
        self.judge("spam", "Probelauf", key="a")
        self.judge("spam", "verschoben", key="a")
        self.judge("spam", "verschoben", key="b")
        self.assertEqual((self.have(), self.have("")), ({"eaten": 2, "today": 2, "feast": 2, "days": 1},) * 2)
        self.assertEqual([row[8] for row in self.db.verdicts()], ["verschoben"] * 2)   # der Probelauf steht nicht mehr da
        self.now += 100 * 86400
        self.db.expire()   # das Protokoll ist weg, die Zahlen bleiben
        self.assertEqual((self.db.verdicts(), self.have()["eaten"]), ([], 2))

    def test_unmasked(self):
        self.judge("unsure", "behalten", reason="Doppelgänger")
        self.judge("spam", "verschoben", clues=[("auth:fail", .97)])
        self.judge("spam", "verschoben", clues=[("+re:own-name", .8), ("name:!other-address", .9)])
        self.judge("spam", "verschoben", clues=[("auth:fail", .4), ("rechnung", .9)])
        self.judge("ham", "behalten", clues=[("auth:fail", .97)])
        self.assertEqual(self.have()["fakes"], 3)

    def test_spoilt_number(self):
        """Ein verdorbener Wert hält den Filter nicht auf"""
        self.judge("spam", "verschoben", count=3)
        with self.db.transaction() as db:
            db.execute("UPDATE tally SET n='kaputt' WHERE what='eaten'")
        self.judge("spam", "verschoben")
        self.assertEqual(self.have()["eaten"], 1)

    def test_last_word(self):
        """Gemeinsam geklärt ist, was unsicher oder falsch beurteilt war und dann gelernt wurde"""
        for key, label, action in (("u", "unsure", "behalten"), ("s", "spam", "verschoben"), ("h", "ham", "behalten"), ("fremd", "unsure", "Probelauf")):
            self.judge(label, action, key=key)
        self.db.learn("s", {"a"}, "spam")
        self.db.learn("h", {"a"}, "ham")
        self.db.learn("nie gesehen", {"a"}, "ham")
        self.db.learn("fremd", {"a"}, "spam", CORPUS)
        self.assertNotIn("decided", self.have())
        self.db.learn("u", {"a"}, "spam")
        self.db.learn("u", {"a"}, "spam")
        self.assertEqual(self.have()["decided"], 1)
        self.db.learn("s", {"a"}, "ham")
        self.assertEqual((self.have()["decided"], self.have("")["decided"]), (2, 2))

    def test_new_owner(self):
        """Wer ein Postfach übernimmt, fängt bei null an. Was der Filter insgesamt geleistet hat, bleibt."""
        self.db.settle("t", "anna")
        self.judge("spam", "verschoben", count=3)
        mascot.cheer(self.db, "t", ["butcher"])
        self.db.settle("t", "anna")
        self.assertEqual(self.have()["eaten"], 3)
        self.db.settle("t", "ben")
        self.assertEqual((self.have(), self.have("")["eaten"]), ({}, 3))

    def test_moves_along(self):
        self.judge("spam", "verschoben", count=3)
        mascot.cheer(self.db, "", ["butcher"])
        copy, there = os.path.join(self.dir, "kopie.db"), self.store(name="b.db")
        self.db.copy_to(copy)
        there.take(copy)
        self.assertEqual((there.tally(""), there.tally("t")), (self.db.tally(""), self.db.tally("t")))
        self.assertIn("won:butcher", there.tally(""))


class ConfigTest(TempCase):
    EXAMPLES = [os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), name) for name in ("config.example.ini", "config.example.en.ini")]
    GOOD = "[filter]\nactive = yes\nallow = a.de, b@c.de\n[account:x]\nhost = h\nuser = u@x.de\npassword = p%#;\"1\n"

    def load(self, text, mode=0o600):
        path = os.path.join(self.dir, "c.ini")
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
        os.chmod(path, mode)
        return config.load(path)

    def test_good(self):
        cfg = self.load(self.GOOD)
        self.assertTrue(cfg.active)
        self.assertEqual((cfg.allow, cfg.accounts[0].secret(), cfg.accounts[0].port), (["a.de", "b@c.de"], 'p%#;"1', 993))
        self.assertEqual(cfg.accounts[0].own_addresses(), {"u@x.de"})
        self.assertFalse(self.load(self.GOOD.replace("active = yes", "")).active)

    def test_exact_limits(self):
        web_, account = "[web]\npassword = %s\n", "[account:x]\nhost = h\nuser = u@x.de\npassword = p\nmaybe_folder = %s\n"
        self.assertEqual(self.load(web_ % ("x" * 8)).web.password, "x" * 8)
        self.assertEqual(self.load(account % ("x" * 100)).accounts[0].maybe_folder, "x" * 100)
        for bad in (web_ % ("x" * 7), account % ("x" * 101), "[account:]\nhost = h\nuser = u\n", "[account: ]\nhost = h\nuser = u\n", "[sonstwas-und-mehr]\nhost = h\nuser = u\npassword = p\n",
                    "[addressbook:b]\nurl = ftp://dav.example/\nuser = u\npassword = p\n"):
            self.assertRaises(config.ConfigError, self.load, bad)

    def test_no_password_in_the_details(self):
        """Der ursprüngliche Fehler enthält die Zeile. Ins Protokoll gerät er auch dann nicht, wenn jemand die ganze Spur ausgibt."""
        for text in ("[account:x]\nhost = h\npassword GEHEIM\n", "[account:x]\npassword = a\npassword = GEHEIM\n", "GEHEIM\n"):
            with self.assertRaises(config.ConfigError) as caught:
                self.load(text)
            self.assertNotIn("GEHEIM", "".join(traceback.format_exception(type(caught.exception), caught.exception, None)))

    def test_edges_stay_out_of_the_file(self):
        path = os.path.join(self.dir, "c.ini")
        self.load(self.GOOD)
        for bad in (" x", "x ", "a\nb", "a\x07b"):
            self.assertRaises(config.ConfigError, config.edit, path, {"filter": {"block": bad}})

    def test_full_disk_is_recognised(self):
        for error, full in ((OSError(errno.ENOSPC, "x"), True), (OSError(errno.EDQUOT, "x"), True), (sqlite3.OperationalError("database or disk is full"), True),
                            (sqlite3.OperationalError("database is locked"), False), (OSError(errno.EACCES, "x"), False), (ValueError("is full"), False)):
            self.assertEqual(config.disk_full(error), full, error)

    def test_silent_password_command(self):
        cfg = self.load("[account:x]\nhost=h\nuser=u\npassword_command = echo x\n")
        with mock.patch("subprocess.run", side_effect=subprocess.TimeoutExpired("echo x", 30)), self.assertRaisesRegex(config.ConfigError, "keine Antwort"):
            cfg.accounts[0].secret()

    def test_password_command(self):
        cfg = self.load("[account:x]\nhost=h\nuser=u\npassword_command = printf 'a b'\n", 0o644)
        self.assertEqual(cfg.accounts[0].secret(), "a b")
        for command in ("false --token GEHEIM", "/gibt/es/nicht GEHEIM", "echo 'GEHEIM"):
            cfg = self.load("[account:x]\nhost=h\nuser=u\npassword_command = %s\n" % command)
            with self.assertRaises(config.ConfigError) as caught:
                cfg.accounts[0].secret()
            self.assertNotIn("GEHEIM", str(caught.exception))
        self.assertRaises(config.ConfigError, self.load, self.GOOD + "[account: x]\nhost=h\nuser=u\npassword=p\n")   # zweimal x

    def test_bad(self):
        for text in ("x", self.GOOD.replace("host = h", ""), self.GOOD.replace("password", "passwort"),
                     self.GOOD.replace("active = yes", "active = vielleicht"), self.GOOD.replace("active = yes", "spam_threshold = 7"),
                     self.GOOD.replace("active = yes", "ham_days = 0"), self.GOOD.replace("[account:x]", "[konto:x]"),
                     self.GOOD.replace("active = yes", "accounts = x"), self.GOOD + "security = none\n", self.GOOD + "port = abc\n"):
            self.assertRaises(config.ConfigError, self.load, text)
        self.assertRaises(config.ConfigError, self.load, self.GOOD, 0o644)
        self.assertRaises(config.ConfigError, config.load, self.dir + "/fehlt")

    def test_errors_do_not_quote_the_line(self):
        for text, line in ((self.GOOD + "passwort geheim\n", "Zeile 8 "), ("geheim\n", "Zeile 1 "), (self.GOOD + "host = geheim\n", "Zeile 8: host"),
                           (self.GOOD + "[filter]\n", "Zeile 8: [filter]")):
            with self.assertRaises(config.ConfigError) as caught:
                self.load(text)
            self.assertIn(line, str(caught.exception))
            self.assertNotIn("geheim", str(caught.exception))

    def test_entries(self):
        cfg = self.load(self.GOOD.replace("a.de, b@c.de", "*@a.de, @b.de, *.c.de, X@d.de"))
        self.assertEqual(cfg.allow, ["a.de", "b.de", "c.de", "x@d.de"])
        for bad in ("a.de b.de", "a@b@c.de", "x* "):
            self.assertRaises(config.ConfigError, self.load, self.GOOD.replace("a.de, b@c.de", bad))
        self.assertRaises(config.ConfigError, self.load, self.GOOD + "auth_server = mx (Kommentar)\n")
        self.assertEqual(self.load(self.GOOD + "security = starttls\n").accounts[0].port, 143)
        self.assertEqual(self.load("\ufeff" + self.GOOD).accounts[0].host, "h")

    def test_every_commented_example_works(self):
        for name, end, ham, maybe in ((self.EXAMPLES[0], "de", "Kunden/Projekte", "Vielleicht Spam"), (self.EXAMPLES[1], "com", "Clients/Projects", "Maybe spam")):
            with open(name, encoding="utf-8") as f:
                text = re.sub(r"(?m)^#(\[|\w+ = )", r"\1", f.read())
            account = self.load(text).accounts[0]
            self.assertEqual((account.auth_server, account.addresses, account.port), ("mx.example." + end, ["alias@example." + end], 993))
            self.assertEqual((account.ham_folders, account.maybe_folder, account.news_folder), (["auto", ham], maybe, "Newsletter"))

    def test_folder_for_unsure_mail(self):
        self.assertEqual(self.load(self.GOOD).accounts[0].maybe_folder, "")
        for bad in ("a\tb", "x" * 101, "a\x7f"):
            for key in ("maybe_folder", "news_folder"):
                self.assertRaisesRegex(config.ConfigError, key, self.load, self.GOOD + "%s = %s\n" % (key, bad))
        self.assertRaisesRegex(config.ConfigError, "verschiedene", self.load, self.GOOD + "maybe_folder = Neues\nnews_folder = neues\n")
        self.assertRaisesRegex(config.ConfigError, "news_folder ist kein", self.load, self.GOOD + "news_folder = inbox\n")
        self.assertEqual(self.load(self.GOOD + "news_folder = Blätter\n").accounts[0].news_folder, "Blätter")

    def test_example_is_valid(self):
        settings = []
        for path in self.EXAMPLES:
            with open(path, encoding="utf-8") as f:
                text = f.read()
            settings.append(re.findall(r"(?m)^#?(\w+) =", text))
            cfg = self.load(text)
            self.assertFalse(cfg.active)
            default = config.Config()
            for name in config.Config.__dataclass_fields__:
                if name != "accounts":
                    self.assertEqual(getattr(cfg, name), getattr(default, name), name)
        self.assertEqual(settings[0], settings[1])


    def test_running_filter_notices_changes(self):
        path = os.path.join(self.dir, "c.ini")

        def write(text, mode=0o600):
            with open(path, "w") as f:
                f.write(text)
            os.chmod(path, mode)
        good = "[filter]\nactive = %s\n[account:a]\nhost = h\nuser = u\npassword = p\n"
        write(good % "yes")
        watch = config.Watch(path)
        self.assertEqual([watch.changed() for _ in range(3)], [False] * 3)
        write(good % "no")
        self.assertEqual([watch.changed() for _ in range(3)], [False, True, False])   # erst, wenn fertig gespeichert ist
        write("[filter]\nactive = vielleicht\n")
        with self.assertLogs("spamdizzle", "ERROR") as log:
            self.assertEqual([watch.changed() for _ in range(3)], [False] * 3)
        self.assertEqual(len(log.output), 1)
        write(good % "no")
        os.chmod(path, 0o644)
        with self.assertLogs("spamdizzle", "ERROR"):
            self.assertEqual([watch.changed() for _ in range(3)], [False] * 3)
        self.assertIn("chmod 600", watch.error)
        os.chmod(path, 0o600)   # genau das hilft dann auch
        self.assertEqual(([watch.changed() for _ in range(3)], watch.error), ([False, True, False], ""))
        os.remove(path)
        self.assertEqual([watch.changed() for _ in range(3)], [False] * 3)
        write(good % "yes")
        self.assertEqual([watch.changed() for _ in range(3)], [False, True, False])


class EditTest(TempCase):
    ACCOUNT = "[account:a]\nhost = h.example\nuser = u\npassword = active = no\n"

    def edit(self, text, changes):
        path = os.path.join(self.dir, "c.ini")
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(text)
        os.chmod(path, 0o600)
        try:
            cfg = config.edit(path, changes)
            self.assertEqual(config.load(path), cfg)
        finally:
            self.assertEqual(os.stat(path).st_mode & 0o777, 0o600)
            self.assertEqual(os.listdir(self.dir), ["c.ini"])   # keine Zwischendatei mit Passwörtern bleibt liegen
            with open(path, encoding="utf-8", newline="") as f:
                self.after = f.read()
        return self.after

    def test_changes_only_this_line(self):
        on = {"filter": {"active": "yes"}}
        for before, after in (("active = no", "active = yes"), ("Active:False", "Active: yes"), ("  active=0", "  active= yes"),
                              ("# active = no\nactive = off", "# active = no\nactive = yes"),
                              ("active = no\r\nham_days = 4\r", "active = yes\r\nham_days = 4\r")):
            text = "# Grüße\n%s[filter]\n%s\n" % (self.ACCOUNT, "%s")
            crlf = "\r" in before
            text = text.replace("\n", "\r\n").replace("%s\r", "%s") if crlf else text
            self.assertEqual(self.edit(text % before, on), text % after)
        self.assertEqual(self.edit(self.ACCOUNT, on), self.ACCOUNT + "\n[filter]\nactive = yes\n")

    def test_new_keys_go_below_their_example(self):
        text = "[filter]\nham_days = 4\n\n# Sperre\n#block = x.example\n\n# Ende\n" + self.ACCOUNT + "\n#[account:b]\n#port = 1\n"
        after = self.edit(text, {"filter": {"block": "y.example", "max_age_days": "5"}, "account:a": {"port": "143"}})
        self.assertIn("ham_days = 4\n\n# Sperre\n#block = x.example\nblock = y.example\nmax_age_days = 5\n\n# Ende\n", after)
        self.assertIn("password = active = no\nport = 143\n\n#[account:b]\n#port = 1\n", after)   # dort ist es ein anderes Postfach

    def test_long_values_and_removal(self):
        text = "[filter]\nblock = a.example,\n  # keiner\n    b.example\nham_days = 4\n\n" + self.ACCOUNT
        self.assertEqual(self.edit(text, {"filter": {"block": "c.example"}}), "[filter]\nblock = c.example\nham_days = 4\n\n" + self.ACCOUNT)
        self.assertEqual(self.edit(text, {"filter": {"block": None}}), "[filter]\nham_days = 4\n\n" + self.ACCOUNT)

    def test_mailboxes_come_and_go(self):
        for password in ("#a;b", "[x]", "a = b", "%(x)s", "ä 'ö\" \\", "= x", ": x"):
            text = self.edit("[filter]\nham_days = 4\n", {"account:Büro 1": {"host": "h", "user": "u", "password": password}})
            self.assertEqual(config.load(os.path.join(self.dir, "c.ini")).accounts[0].password, password)
        text = self.edit(text + "# Kommentar\n\n" + self.ACCOUNT + "# danach\n", {"account:Büro 1": None})
        self.assertEqual(text, "[filter]\nham_days = 4\n\n# Kommentar\n\n" + self.ACCOUNT + "# danach\n")
        self.assertEqual(self.edit(text, {"account:a": None}), "[filter]\nham_days = 4\n\n# Kommentar\n\n# danach\n")

    def test_mailboxes_change_their_name(self):
        text = "[filter]\nalert = a\n\n# meins\n[account:a]   ; so\nhost = h\n# Port\nuser = u\npassword = [account:a]\n\n[account:b]\nhost = h\nuser = v\npassword = p\n"
        new = self.edit(text, {"account:a": "account:Büro 1", "account:Büro 1": {"active": "no"}, "filter": {"alert": "Büro 1"}})
        self.assertEqual(new, text.replace("alert = a", "alert = Büro 1").replace("\n[account:a] ", "\n[account:Büro 1] ").replace("= [account:a]\n", "= [account:a]\nactive = no\n"))
        for changes in ({"account:a": "account:b"}, {"account:weg": "account:c"}, {"account:a": "account:]x"}, {"account:a": "account:x\n[web"}, {"account:a": "quatsch"}):
            with self.assertRaises(config.ConfigError):
                self.edit(text, changes)
            self.assertEqual(self.after, text)

    def test_what_is_refused_changes_nothing(self):
        for text, changes in (("[filter]\nactive = nein doch\n", {"filter": {"ham_days": "4"}}),
                              ("[filter]\n", {"filter": {"ham_days": "0"}}), ("[filter]\n", {"filter": {"quatsch": "1"}}),
                              ("[filter]\n", {"account:a": {"password": "x\n[web]"}}), ("[filter]\n", {"account:a": {"password": " x"}}),
                              ("[filter]\n", {"account:a": {"host": None}}), ("[filter]\n", {"account:]\n[web": {"password": "x"}}),
                              ("[web]\npassword = kurz\n", {"filter": {"active": "yes"}}),
                              # gilt danach trotzdem noch, aus dem Abschnitt für alle
                              ("[DEFAULT]\nactive = no\n[filter]\nactive = yes\n", {"filter": {"active": None}})):
            text += self.ACCOUNT
            with self.assertRaises(config.ConfigError):
                self.edit(text, changes)
            self.assertEqual(self.after, text)

    def test_passwords_stay_private(self):
        path = os.path.join(self.dir, "c.ini")
        with open(path, "w") as f:
            f.write("[account:a]\nhost = h\nuser = u\npassword_command = echo x\n")
        os.chmod(path, 0o644)
        config.edit(path, {"filter": {"active": "no"}})
        self.assertEqual(os.stat(path).st_mode & 0o777, 0o644)
        config.edit(path, {"web": {"password": "lang-genug"}})
        self.assertEqual(os.stat(path).st_mode & 0o777, 0o600)
        config.load(path)

    def test_link_stays_a_link(self):
        real, link = os.path.join(self.dir, "echt.ini"), os.path.join(self.dir, "c.ini")
        with open(real, "w") as f:
            f.write(self.ACCOUNT)
        os.chmod(real, 0o600)
        os.symlink(real, link)
        config.edit(link, {"filter": {"active": "yes"}})
        self.assertTrue(os.path.islink(link))
        self.assertTrue(config.load(real).active)


class Answers:
    """Statt imaplib: Zu jedem Befehl sagt der Server die nächste Liste auf"""
    def __init__(self, *answers):
        self.answers, self.untagged_responses = list(answers), {}

    def _append_untagged(self, typ, dat):
        self.untagged_responses.setdefault(typ, []).append(dat)

    def uid(self, *command):
        self.asked = command
        for line in self.answers.pop(0) if self.answers else ():
            number, typ = line.rsplit(" ", 1)
            self._append_untagged(typ, number.encode())
        return "OK", self.untagged_responses.pop("SEARCH", [None])


class ImapHelperTest(unittest.TestCase):
    def test_folder_names(self):
        for name, encoded in (("Entwürfe", "Entw&APw-rfe"), ("A&B", "A&-B"), ("日本語", "&ZeVnLIqe-"), ("x😀y", "x&2D3eAA-y")):
            self.assertEqual(imapbox.encode_folder(name), encoded)
            self.assertEqual(imapbox.decode_folder(encoded), name)

    def test_every_way_to_name_a_folder(self):
        """Auch als Literal, mit Anführungszeichen im Namen und mit kaputtem UTF-7. Unverständliche Zeilen fallen weg."""
        box = imapbox.Mailbox.__new__(imapbox.Mailbox)
        box.imap = mock.Mock(list=lambda: ("OK", [b'(\\HasNoChildren \\Junk) "/" "Junk"', (b'(\\HasNoChildren) "/" {9}', b'R"S&-T\\U'), b"", b'() NIL INBOX', rb'() "\\" "a\"b\\c"', b"Unsinn", b'() "/" "&AP-x&"', None]))
        self.assertEqual(box.folders(), [([b"\\hasnochildren", b"\\junk"], "Junk"), ([b"\\hasnochildren"], 'R"S&T\\U'), ([], "INBOX"), ([], 'a"b\\c'), ([], "&AP-x&")])

    def test_busy_is_not_wrong_password(self):
        box = imapbox.Mailbox.__new__(imapbox.Mailbox)
        for user, password in (("anna", "geheim"), ("anna", "schlüssel")):
            box.account = config.Account(name="a", host="h", user=user, password=password)
            for said, kind in ((b"[AUTHENTICATIONFAILED] Invalid credentials", imapbox.LoginError), (b"[UNAVAILABLE] Temporary failure", imapbox.MailboxError), ("Too many simultaneous connections", imapbox.MailboxError),
                               (b"[ALERT] \xff", imapbox.LoginError)):
                box.imap = mock.Mock(**{"login.side_effect": imaplib.IMAP4.error(said), "authenticate.side_effect": imaplib.IMAP4.error(said)})
                with self.assertRaises(imapbox.MailboxError) as caught:
                    box._login()
                self.assertIs(type(caught.exception), kind, said)
                self.assertNotIn(password, str(caught.exception))
            box.imap = mock.Mock(**{"login.side_effect": imaplib.IMAP4.abort("weg"), "authenticate.side_effect": imaplib.IMAP4.abort("weg")})
            self.assertRaises(imaplib.IMAP4.abort, box._login)

    def test_ranges(self):
        self.assertEqual(imapbox._ranges([5, 1, 2, 3, 9]), "1:3,5,9")
        self.assertEqual(imapbox._ranges([4]), "4")

    class Told(imapbox._Counting, Answers):
        pass

    def test_arrivals_and_departures_are_counted_in_order(self):
        for told, count, stirred in ((["30 EXISTS", "30 EXISTS"], 30, False), (["31 EXISTS"], 31, True), (["4 EXPUNGE"], 29, True), (["9" * 5000 + " EXISTS"], 30, False),
                                     (["31 EXISTS", "4 EXPUNGE"], 30, True), (["4 EXPUNGE", "31 EXISTS"], 31, True)):
            imap = self.Told(told)
            imap.count = 30
            imap.uid("NOOP")
            self.assertEqual((imap.count, imap.stirred), (count, stirred), told[0][:20])

    def test_survey_asks_again_until_number_and_list_fit(self):
        box = imapbox.Mailbox.__new__(imapbox.Mailbox)
        box.imap = self.Told(["50 51 SEARCH", "12 EXISTS"], ["50 51 52 SEARCH"])
        self.assertEqual(box.survey(51), ([51, 52], 12))
        self.assertEqual(box.imap.asked, ("SEARCH", "UID", "51:*"))
        box.imap = self.Told(["50 SEARCH"])   # n:* nennt auch dann die letzte, wenn es keine neue gibt
        self.assertEqual(box.survey(51), ([], 0))
        box.imap = self.Told(*[["%d EXISTS" % n, "51 SEARCH"] for n in range(1, 10)])   # nicht ewig
        self.assertEqual(box.survey(51)[0], [51])
        self.assertTrue(box.imap.stirred)
        for told, following in (([b"9", b"50"], 50), ([b"0"], 1), (None, 8)):
            box.imap = self.Told(["3 7 SEARCH"])
            box.imap.untagged_responses = {"UIDNEXT": told}
            self.assertEqual(box.next_uid(), following)

    def test_where_moved_mails_ended_up(self):
        box, answers = imapbox.Mailbox.__new__(imapbox.Mailbox), {}
        box.caps, box.imap, box.taken = {"MOVE", "UIDPLUS"}, mock.Mock(), {}
        box.imap.response = lambda code: (code, answers.pop(code, None) or [None])

        def moved(*copied, expunged=(b"1",)):
            def uid(*command):
                self.assertEqual(command, ("MOVE", "3:5,9", '"Junk"'))
                for code, told in (("COPYUID", copied), ("EXPUNGE", expunged)):   # imaplib hängt Neues hinten an
                    answers[code] = answers.get(code, []) + list(told)
                return "OK", [b""]
            answers.update(COPYUID=[b"1 3 99"], EXPUNGE=[b"7"])   # Reste von vorher zählen nicht
            box.imap.uid = uid
            return box.move_all([3, 4, 5, 9], "Junk")
        unknown = dict.fromkeys((3, 4, 5, 9), (0, 0))
        self.assertEqual(moved(b"8 3:5,9 20:23"), {3: (8, 20), 4: (8, 21), 5: (8, 22), 9: (8, 23)})
        self.assertEqual(moved(b"8 5:3,9 20,31,40:41"), {3: (8, 20), 4: (8, 31), 5: (8, 40), 9: (8, 41)})
        self.assertEqual(box.taken, {None: 8})
        self.assertEqual(moved(b"8 3 20", b"8 9 21"), {3: (8, 20), 4: None, 5: None, 9: (8, 21)})   # zwei waren schon weg
        self.assertEqual(box.taken, {None: 10})
        self.assertEqual(moved(), unknown)                                  # verrät nicht, wohin
        self.assertEqual(moved(expunged=()), dict.fromkeys((3, 4, 5, 9)))   # keine war mehr da
        for nonsense in (b"8 3:5,9 20:21", b"8 3:5, 20:23", b"8 1:4294967295 1:4294967295", b"quatsch", b"8 3::5 20:22"):
            self.assertEqual(moved(nonsense), unknown, nonsense)
        def one(command, uid, target):
            answers["COPYUID"] = answers.get("COPYUID", []) + left
            return "OK", [b""]
        for left, place in (([b"8 3 20"], (8, 20)), ([], None)):
            answers.update(COPYUID=[b"1 3 99"], EXPUNGE=[b"7"])
            box.imap.uid = one
            self.assertEqual(box.move(3, "Junk"), place)
        for caps in ({"MOVE"}, {"UIDPLUS"}, set()):   # dann lieber einzeln
            box.caps = caps
            self.assertEqual(moved(b"8 3 20"), {})

    def test_nonsense_is_an_ordinary_failure(self):
        """Dann verbindet sich der Filter neu, statt eine Viertelstunde zu warten."""
        box = imapbox.Mailbox.__new__(imapbox.Mailbox)
        box.imap = mock.Mock(untagged_responses={"UIDVALIDITY": [b"7"]}, **{"response.return_value": ("EXPUNGE", [None])})
        for answer in (b"a b", b"1 -2", b"99999999999999999999", b"3\x11"):
            box.imap.uid.return_value = box.imap.select.return_value = "OK", [answer]
            for ask in (lambda: box.search("ALL"), lambda: box.select("INBOX")):
                self.assertRaisesRegex(imapbox.MailboxError, "Unverständliches", ask)
        box.imap.select.return_value = "OK", []
        self.assertEqual((box.select("INBOX"), box.validity), (0, 7))
        box.imap.untagged_responses["UIDVALIDITY"] = [b"x"]
        self.assertRaises(imapbox.MailboxError, box.select, "INBOX")

    def test_answers_without_a_length(self):
        """Leeres und Kurzes darf der Server als NIL oder in Anführungszeichen schicken (RFC 3501, nstring)."""
        box = imapbox.Mailbox.__new__(imapbox.Mailbox)
        box.caps, box.imap = set(), mock.Mock()
        box.imap.uid.return_value = "OK", [
            b'1 (UID 5 INTERNALDATE " 1-Jan-2026 00:00:00 +0000" BODY[]<0> NIL)', (b"2 (UID 6 BODY[]<0> {3}", b"abc"), b' INTERNALDATE "x")',
            b"9 (FLAGS (\\Seen))", b'3 (BODY[HEADER.FIELDS (SUBJECT)] "a \\"b\\" \\\\ c" UID 7 FLAGS (sf-ham))', b'4 (UID 8 BODY[] "")']
        self.assertEqual([(m.uid, m.received, m.raw, m.state[0]) for m in box.fetch([5, 6, 7, 8], "BODY.PEEK[]")],
                         [(5, " 1-Jan-2026 00:00:00 +0000", b"", None), (6, "x", b"abc", None), (7, "", b'a "b" \\ c', {b"sf-ham"}), (8, "", b"", None)])

    class Server:
        """Antwortet der Reihe nach: [(erwarteter Befehl, Angaben für response(), Zeilen)]"""

        def __init__(self, *answers):
            self.answers, self.extra = list(answers), {}

        def uid(self, command, *_):
            expected, extra, data = self.answers.pop(0)
            assert command == expected, (command, expected)
            self.extra = dict(extra)
            return "OK", data

        def response(self, name):
            return name, self.extra.pop(name, [None])

    def test_two_reach_for_the_same_mail(self):
        def claim(state, *answers, caps=("CONDSTORE",)):
            box = imapbox.Mailbox.__new__(imapbox.Mailbox)
            box.caps, box.can_mark, box.imap = set(caps), True, self.Server(*answers)
            won = box.claim(5, "sf-claim", ("sf-claim", "sf-spam"), state)
            self.assertEqual(box.imap.answers, [])
            return won

        def seen(flags, modseq=9):
            return "FETCH", {}, [b"1 (UID 5 MODSEQ (%d) FLAGS (%s))" % (modseq, flags)]
        fresh, refused = (set(), 7), ("STORE", {"MODIFIED": [b"5"]}, [None])
        self.assertTrue(claim(fresh, ("STORE", {}, [b"1 (UID 5 MODSEQ (8))"])))
        self.assertFalse(claim(({b"sf-spam"}, 7)))                                               # schon beim Laden vergeben
        self.assertFalse(claim(fresh, ("STORE", {}, [b"1 (UID 5 MODSEQ (8) FLAGS (sf-claim))"])))    # beide im selben Moment
        self.assertTrue(claim(fresh, ("STORE", {}, [None]), seen(b"sf-claim")))                  # keine Bestätigung: Mail noch da?
        self.assertFalse(claim(fresh, ("STORE", {}, [None]), ("FETCH", {}, [None])))             # inzwischen gelöscht
        self.assertTrue(claim(fresh, refused, seen(b"\\Seen"), ("STORE", {}, [None])))           # nur gelesen worden
        self.assertFalse(claim(fresh, refused, seen(b"sf-claim")))                               # die andere war schneller
        self.assertFalse(claim(fresh, refused, *[seen(b""), refused] * 4))                       # nicht ewig
        self.assertTrue(claim((None, None), seen(b"")[:2] + ([b"1 (UID 5 FLAGS ())"],), ("STORE", {}, [None]), caps=()))
        self.assertFalse(claim((None, None), ("FETCH", {}, [None]), caps=()))

    def test_announced_waiting_that_is_refused(self):
        def idle(*lines):
            box = imapbox.Mailbox.__new__(imapbox.Mailbox)
            box.caps, box.imap, near = {"IDLE"}, mock.Mock(), socket.socketpair()
            self.addCleanup(near[0].close), self.addCleanup(near[1].close)
            box.imap._new_tag.return_value, box.imap.socket.return_value = b"A1", near[0]
            box.imap.readline.side_effect = lines
            with mock.patch.object(box, "_buffered", return_value=False):
                started = time.monotonic()
                box.idle(.2, near[1].fileno())
            return "IDLE" in box.caps, time.monotonic() - started > .15, box.imap.send.call_count
        self.assertEqual(idle(b"A1 NO not here\r\n"), (False, False, 1))
        self.assertEqual(idle(b"+ idling\r\n", b"A1 OK done\r\n"), (True, True, 2))
        for early in (b"* 5 exists\r\n", b"* 3 EXPUNGE\r\n"):   # schon vor dem Warten kam oder ging etwas
            self.assertEqual(idle(early, b"+ idling\r\n", b"A1 OK done\r\n"), (True, False, 2))
        self.assertRaises(imapbox.MailboxError, idle, b"+ idling\r\n", b"A1 NO failed\r\n")
        self.assertRaises(imaplib.IMAP4.abort, idle, b"")

    def test_replies_and_unsubscribing_in_other_languages(self):
        for title, token in (("RES: Orçamento", "+re:fake-reply"), ("ENC: Fatura", "+re:fake-forward"), ("RV: Factura", "+re:fake-forward"),
                             ("TR: Devis", "+re:fake-forward"), ("Resultado: 3", None), ("Encomenda: enviada", None)):
            self.assertEqual({t for t in tokens(("From: a@x.example\r\nSubject: %s\r\n\r\nx" % title).encode()) if t.startswith("+re:fake")}, {token} - {None}, title)
        for text in ("Para darse de baja haga clic", "Pour se désabonner, cliquez", "Clique para cancelar a inscrição", "Hier abmelden"):
            raw = "From: a@x.example\r\nSubject: x\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n%s" % text
            self.assertIn("+re:unsubscribe-text", tokens(raw.encode()), text)

    def test_folders_without_a_purpose_are_known_by_name(self):
        find = lambda kind, *names: imapbox.Mailbox.find_special(None, kind, [([], n) for n in ("INBOX",) + names])
        for junk, sent, trash in (("Spamverdacht", "Gesendet", "Gelöscht"), ("Correo no deseado", "Elementos enviados", "Papelera"),
                                  ("INBOX.Indésirables", "INBOX.Envoyés", "INBOX.Corbeille"), ("Lixo Eletrônico", "Itens Enviados", "Lixeira"),
                                  ("Bulk", "Sent", "Trash"), (unicodedata.normalize("NFD", "Courrier indésirable"), "Éléments envoyés", "Éléments supprimés")):
            names = ("Kunden", trash, "Vielleicht Spam", sent, junk)
            self.assertEqual((find("junk", *names), find("sent", *names), find("trash", *names)), (junk, sent, trash))
        self.assertIsNone(find("junk", "Spamrezepte", "Vielleicht Spam", "Lixo"))

    def test_find_special(self):
        find = lambda kind, folders: imapbox.Mailbox.find_special(None, kind, folders)
        self.assertEqual(find("junk", [([], "Spam"), ([rb"\junk"], "Müll")]), "Müll")
        self.assertEqual(find("junk", [([], "INBOX.Spam")]), "INBOX.Spam")
        self.assertEqual(find("junk", [([rb"\noselect"], "Junk"), ([], "x/Unerwünscht")]), "x/Unerwünscht")
        self.assertIsNone(find("junk", [([], "INBOX")]))
        self.assertEqual(find("junk", [([], "Kunden/Alt/Spam"), ([], "Spam")]), "Spam")

    def test_folders_of_other_users_are_left_alone(self):
        class Box(imapbox.Mailbox):
            def __init__(self, *answer):
                self.caps, self.imap = {"NAMESPACE"}, mock.Mock()
                self.imap.namespace.return_value = answer
        folders = [([], n) for n in ("Other Users/chef/Junk", "Freigaben (alle)/Spam", "INBOX", "Spamverdacht")]
        own = folders[2:]
        for answer, expected in (
                (("OK", [b'(("" "/")) (("Other Users/" "/")) (("Freigaben (alle)/" "/"))']), own),
                (("OK", [b'(("" "/")("#mh/" "/" "X-PARAM" ("a" "b"))) (("Other Users/" "/")) (("Freigaben (alle)/" "/")("#x/" NIL))']), own),
                (("OK", [b'(("INBOX." ".")) NIL NIL']), folders), (("OK", [b'(("" "/")) (("" "/")) NIL']), folders),
                (("OK", [b'(("Other Users/" "/")) (("Other Users/" "/")) (("Freigaben (alle)/" "/"))']), [folders[0]] + own),
                (("OK", [None]), folders), (("OK", [b"Unfug (((("]), folders), (("NO", [b"nein"]), folders)):
            self.assertEqual(Box(*answer).own_folders(folders), expected, answer)
        for spam, beside in (("Junk", "Neu"), ("INBOX.Junk", "INBOX.Neu"), ("Inbox/Mehr/Spam", "Inbox/Neu"), ("[Gmail]/Spam", "Neu"), ("INBOXEN/Spam", "Neu")):
            self.assertEqual(Box().beside(spam, "Neu"), beside)
        for answer, fails in ((("OK", [b""]), False), (("NO", [b"[ALREADYEXISTS] Mailbox already exists"]), False), (("NO", [b"Permission denied"]), True), (("NO", [None]), True)):
            box = Box()
            box.imap.create.return_value = answer
            if fails:
                self.assertRaises(imapbox.MailboxError, box.create, "Neu")
            else:
                box.create("Vielleicht Späm")
                box.imap.subscribe.assert_called_once_with('"Vielleicht Sp&AOQ-m"')
        self.assertEqual(Box("OK", [b"(" * 5000]).own_folders(folders), folders)


class EngineHelperTest(unittest.TestCase):
    def test_trouble_in_words(self):
        """Kein englischer Text mit einer Nummer, wo ein Mensch wissen will, was er tun kann"""
        for e, said in ((TimeoutError(errno.ETIMEDOUT, "Operation timed out"), "antwortet nicht"), (socket.timeout("timed out"), "antwortet nicht"), (OSError(errno.EHOSTUNREACH, "No route to host"), "keinen Weg"),
                        (OSError(errno.ENETUNREACH, "Network is unreachable"), "keinen Weg"), (ConnectionResetError(errno.ECONNRESET, "Connection reset by peer"), "abgerissen"), (imaplib.IMAP4.abort("socket error: EOF"), "abgerissen"),
                        (ConnectionRefusedError(errno.ECONNREFUSED, "Connection refused"), "keine Verbindung an"), (ssl.SSLError(1, "[SSL: WRONG_VERSION_NUMBER]"), "verschlüsselte Verbindung"), (engine.MailboxError("so steht es da"), "so steht es da")):
            self.assertIn(said, engine.trouble(e))
            self.assertNotIn("Errno", engine.trouble(e))

    def test_files_of_someone_else(self):
        """Einmal mit sudo gestartet, und alles gehört root: Dann soll da stehen, was los ist, nicht „unable to open database file“"""
        with tempfile.TemporaryDirectory() as folder:
            here, plain, shut = (os.path.join(folder, name) for name in ("st", "datei", "zu"))
            with open(plain, "w", encoding="utf-8") as f:
                f.write("[web]\nport = 1\n")
            os.mkdir(shut)
            db = Store(os.path.join(here, "spamdizzle.db"), "x")
            self.addCleanup(db.close)
            calls = [(lambda: Store(os.path.join(plain, "spamdizzle.db"), "x"), plain + " ist eine Datei"), (lambda: config.load(folder), folder + " ist ein Ordner"),
                     (lambda: transfer.export(db, plain, os.path.join(folder, "weg", "x.zip")), os.path.join(folder, "weg") + " gibt es nicht")]
            if os.geteuid():   # root darf alles
                calls += [(lambda: Store(os.path.join(shut, "tief", "spamdizzle.db"), "x"), "Kein Zugriff auf " + os.path.join(shut, "tief")), (lambda: Store(os.path.join(shut, "spamdizzle.db"), "x"), "Die Lerndaten lassen sich nicht öffnen"),
                          (lambda: transfer.export(db, plain, os.path.join(shut, "x.zip")), "Kein Zugriff auf %s." % shut), (lambda: config.load(os.path.join(shut, "c.ini")), "Kein Zugriff auf ")]
            os.chmod(shut, 0)
            try:
                for call, said in calls:
                    with self.assertRaises((OSError, sqlite3.Error, config.ConfigError)) as caught:
                        call()
                    self.assertIn(said, engine.trouble(caught.exception))
                    self.assertNotIn("Errno", engine.trouble(caught.exception))
            finally:
                os.chmod(shut, 0o700)
            with open(plain, "wb") as f:
                f.write("[web]\nport = 1".encode("utf-16"))
            with self.assertRaises(config.ConfigError) as caught:
                config.load(plain)
            self.assertIn("nicht als UTF-8", str(caught.exception))

    def test_lists(self):
        self.assertTrue(engine.on_list(["Kunde.de"], "a@mail.kunde.de"))
        self.assertTrue(engine.on_list(["@kunde.de"], "a@kunde.de"))
        self.assertTrue(engine.on_list(["A@kunde.de"], "a@kunde.de"))
        self.assertFalse(engine.on_list(["kunde.de"], "a@boeserkunde.de"))
        self.assertFalse(engine.on_list(["a@kunde.de"], "b@kunde.de"))
        self.assertFalse(engine.on_list([""], ""))

    def test_clean(self):
        self.assertEqual(engine.clean("a\r\nb\x1b[31mc\u202e"), "a b [31mc ")


class StatusTest(TempCase):
    def test_status_does_not_block_the_filter(self):
        store, free = self.store(), []
        totals = store.totals

        def look(*args):
            lock = engine.lock(self.dir)
            free.append(bool(lock))
            lock and lock.close()
            return totals(*args)
        store.totals = look
        with contextlib.redirect_stdout(io.StringIO()):
            cli.cmd_status(argparse.Namespace(state=self.dir, last=1), config.Config(), store)
        self.assertTrue(free and all(free))


class CommandTest(TempCase):
    """Die Befehle, die ohne Mailserver auskommen, so wie man sie eintippt"""

    def run_cli(self, *args, place="hier", code=0):
        out = io.StringIO()
        for handler in logging.getLogger().handlers[:]:   # sonst schreibt das Protokoll noch in den vorigen Aufruf
            logging.getLogger().removeHandler(handler)
            handler.close()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out), mock.patch.dict(os.environ, LC_ALL="de_DE.UTF-8"), \
                mock.patch.object(cli.Voice, "words", cli.Voice.words):
            self.assertEqual(cli.main(["--config", self.path(place + ".ini"), "--state", self.path(place)] + list(args)), code, out.getvalue())
        return out.getvalue()

    def path(self, name):
        return os.path.join(self.dir, name)

    def write(self, name, data):
        os.makedirs(os.path.dirname(self.path(name)), exist_ok=True)
        with open(self.path(name), "wb") as f:
            f.write(data)
        os.chmod(self.path(name), 0o600)

    def test_listen(self):
        self.write("hier.ini", b"[web]\npassword = lang-genug\n")
        for address, code, said, kept in (("127.0.0.1", 0, "http://127.0.0.1:8377/", "127.0.0.1"), ("0.0.0.0", 0, "unverschlüsselt", "0.0.0.0"),
                                          ("192.0.2.7", 1, "192.0.2.7 ist keine Adresse dieser Maschine", "0.0.0.0"), ("nas", 1, "bleibt alles", "0.0.0.0")):
            out = self.run_cli("listen", address, code=code)
            self.assertIn(said, out)
            self.assertEqual("unverschlüsselt" in out, address == "0.0.0.0")
            self.assertEqual(config.load(self.path("hier.ini")).web.listen, kept)

    def test_import_and_move(self):
        self.write("hier.ini", b"[filter]\nactive = yes\nmin_trained = 8\n[account:studio]\nhost = h\nuser = ich@x.example\npassword = geheim-1\n")
        for n in range(9):
            self.write("alt/spam/%d.eml" % n, mail("spam", n)), self.write("alt/gut/%d.eml" % n, mail("ham", n))
        self.write("absender.txt", b"chef@kunde.example\n")
        what = "import", "--spam", self.path("alt/spam"), "--ham", self.path("alt/gut"), "--senders", self.path("absender.txt")
        self.assertIn("--spam, --ham oder --senders", self.run_cli("import", code=1))
        self.assertIn("gibt-es-nicht gibt es nicht", self.run_cli("import", "--spam", self.path("gibt-es-nicht"), code=1))
        for args, said in ((("--dry-run",), "nichts gespeichert"), ((), "Importiert."), (("--replace",), "Importiert.")):
            out = self.run_cli(*what, *args)
            for text in (said, "     9 Spam", "     9 erwünscht", "     1 Absender", "     0 unbrauchbar"):
                self.assertIn(text, out)
        self.assertIn("     9 schon bekannt", self.run_cli("import", "--spam", self.path("alt/spam")))
        out = self.run_cli("status")
        self.assertRegex(out, "steht, aktiv\n.*0 Spam, 0 erwünscht aus den Ordnern\n +9 Spam, 9 erwünscht aus dem Import\n")
        self.assertNotIn("nötig sind je", out)
        self.assertRegex(out, "Konto: +studio, zuletzt in Ordnung: noch nie\n +filtert noch nicht: erst 0 von 8")
        out = self.run_cli("explain", self.path("alt/spam/3.eml"))
        self.assertRegex(out, r"^spam \([01]\.\d+\), gelernt, gerechnet für Konto studio\n  \+ spricht für Spam")

        for options, said, then in (((), "fragt die neue Maschine", "Es fehlt noch das Passwort.*account:studio"),
                                    (("--with-passwords",), "nach dem Umzug löschen", "Eingerichtet: account:studio")):
            self.assertIn(said, self.run_cli("export", self.path("umzug.zip"), *options))
            self.assertEqual(os.stat(self.path("umzug.zip")).st_mode & 0o777, 0o600)
            self.write("dort.ini", b"[web]\npassword = neues-passwort\n")
            self.assertIn("Probelauf (ändert nichts)", self.run_cli("status", place="dort"))
            lock = engine.lock(self.path("dort"))
            self.assertIn("läuft gerade", self.run_cli("restore", self.path("umzug.zip"), place="dort", code=1))
            lock.close()
            out = self.run_cli("restore", self.path("umzug.zip"), place="dort")
            self.assertRegex(out, "Übernommen: 9 Spam, 9 erwünscht, 0 Kontakte\n%s" % then)
            self.assertIn("auf Probelauf", out)
            self.assertIn("9 Spam, 9 erwünscht aus dem Import", self.run_cli("status", place="dort"))
        self.assertIn("keine Umzugsdatei", self.run_cli("restore", self.path("absender.txt"), place="dort", code=1))
        self.assertEqual({name: oct(os.stat(self.path(name)).st_mode & 0o777) for name in ("hier", "hier/spamdizzle.db")}, {"hier": "0o700", "hier/spamdizzle.db": "0o600"})


    def test_errors_are_words(self):
        port = 1   # Dort lauscht nie jemand. Einen gerade frei gewordenen Port bekäme womöglich ein anderer Test.
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeDav)
        threading.Thread(target=server.serve_forever, args=(0.05,), daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        FakeDav.cards, FakeDav.moved, FakeDav.broken, FakeDav.seen = {"/books/a%20b/1.vcf": "EMAIL:anna@kunde.example"}, "", None, []
        book = "[addressbook:%%s]\nurl = http://127.0.0.1:%d/\nuser = anna\npassword = %%s\n" % server.server_port
        self.write("hier.ini", ("[account:studio]\nhost = 127.0.0.1\nport = %d\nuser = ich\npassword = x\n" % port + book % ("gut", "schlüssel") + book % ("schlecht", "falsch")).encode())
        out = self.run_cli("check", code=1)
        self.assertRegex(out, r"== studio \(ich @ 127\.0\.0\.1\)\n   FEHLER: Der Server nimmt auf diesem Port keine Verbindung an\.\n== Adressbuch gut \(anna\)\n.*\n   Mailadressen: +1\n"
                              r"== Adressbuch schlecht \(anna\)\n.*\n   FEHLER: .*app-spezifisch")
        self.assertNotIn("Adressbuch", self.run_cli("check", "--account", "studio", code=1))
        self.assertIn("Kein Konto 'büro'. Vorhanden: studio", self.run_cli("check", "--account", "büro", code=2))
        self.assertIn("FEHLER bei studio: Der Server nimmt", self.run_cli("learn", code=1))
        self.assertIn("Adressbuch: gut, 0 Adressen", self.run_cli("status"))
        lock = engine.lock(self.path("hier"))
        self.addCleanup(lock.close)
        self.assertIn("läuft auf dieser Maschine bereits", self.run_cli("run"))
        self.assertIn("läuft auf dieser Maschine bereits", self.run_cli("run", "--for", "1"))   # für den Rest lohnt es sich nicht
        threading.Timer(1, lock.close).start()   # ein Lauf löst den vorigen ab, wann immer der endet
        with mock.patch.object(cli, "SPARE_SECONDS", 0.5):
            self.assertNotIn("läuft auf dieser Maschine bereits", self.run_cli("run", "--for", "2", code=1))
        self.write("leer.ini", b"[web]\nlanguage = en\npassword = lang-genug\n")
        self.assertRegex(self.run_cli("check", place="leer", code=2), "^Error: No mailbox")
        self.assertIn("Error: No mailbox", self.run_cli("run", "--once", place="leer", code=2))

    def test_a_mistake_in_the_configuration_is_in_the_log(self):
        self.write("hier.ini", b"[filter]\nspam_treshold = 0.9\n")
        log = self.path("hier/filter.log")
        for code in (2, 0):   # alle 15 Minuten neu gestartet: Der Aufgabenplaner schickt nur einmal am Tag eine E-Mail
            self.run_cli("--log", log, "run", "--for", "895", code=code)
            with open(log, encoding="utf-8") as f:
                self.assertRegex(f.read(), "ERROR startet nicht: .*spam_treshold")
            os.remove(log)
        self.assertIn("Fehler: ", self.run_cli("run", code=2))

    def test_without_a_backup_it_starts_again(self):
        self.write("hier.ini", b"[account:a]\nhost = 127.0.0.1\nport = 9\nuser = u\npassword = p\n")
        self.write("hier/spamdizzle.db", os.urandom(20000))
        self.assertIn("es gab keine Sicherung: lerne aus den Ordnern neu", self.run_cli("run", "--for", "1", code=1))
        self.assertTrue(os.path.exists(self.path("hier/" + store.BROKEN)))


class ClassifyTest(TempCase):
    def test_lookalikes(self):
        known = {"mueller.example", "paypal.com", "strato.de", "gmx.de", "xn--mller-kva.example", "bbc.co.uk"}
        for host, twin in (("rnueller.example", "mueller.example"), ("post.rnueller.example", "mueller.example"), ("mue11er.example", "mueller.example"), ("muel-ler.net", "mueller.example"),
                           ("muller.example", "mueller.example"), ("meuller.example", "mueller.example"), ("muellerr.example", "mueller.example"), ("paypa1.com", "paypal.com"),
                           ("p\u0430ypal.com", "paypal.com"), ("xn--pypal-4ve.com", "paypal.com"), ("\u0440\u0430\u0443\u0440\u0430\u04cf.com", "paypal.com"), ("p\u00e1ypal.com", "paypal.com"), ("paypal.com.konto.example", "paypal.com"), ("sicher.paypal.com", ""), ("mueller.example", ""),
                           ("mueller.org", ""), ("paypal-konto.example", ""), ("gmy.de", ""), ("abc.co.uk", ""), ("strat0.de", "strato.de"), ("", ""), ("localhost", ""), ("x", ""), ("...", ""), ("xn--\u00e4.de", "")):
            self.assertEqual(tokenizer.lookalike(host, known), twin, ascii(host))
        for a, b, same in (("telekom", "telecom", True), ("telekom", "telkom", True), ("telekom", "telekmo", True), ("telekom", "telekomm", True), ("telekom", "telecon", False), ("telekom", "tekelom", False)):
            self.assertEqual((tokenizer._one_typo(a, b), tokenizer._one_typo(b, a)), (same, same), b)

    def test_lookalike_is_unsure_at_best(self):
        store = self.store()
        for n in range(60):
            for kind in ("spam", "ham"):
                msg = tokenizer.parse(mail(kind, n))
                store.learn(tokenizer.message_key(msg), tokenizer.tokenize(msg), kind)
        store.add_contacts(["chefin@mueller.example"])
        account = config.Account(name="t", host="h", user="ich@studio.example", password="x")
        worker = engine.Filter(config.Config(accounts=[account]), account, store)
        judge = lambda kind, sender, n: worker.classify(tokenizer.parse(mail(kind, n, sender=sender)))
        for sender, twin in (("chefin@rnueller.example", "mueller.example"), ("ich@studlo.example", "studio.example")):
            verdict = judge("ham", sender, 700)
            self.assertEqual((verdict.label, verdict.reason, verdict.stranger, verdict.clues[0]), ("unsure", "Doppelgänger", True, ("+twin:" + twin, 1.0)))
            self.assertGreaterEqual(verdict.score, .5)
        self.assertEqual(judge("ham", "wer@anders.example", 701).label, "ham")
        self.assertEqual(judge("spam", "chefin@rnueller.example", 702).label, "spam")   # besser wird sie dadurch nicht
        self.assertIn("mueller.example", web.describe("+twin:mueller.example"))
        store.set("private:anna", 1)   # wessen Kontakt das ist, geht die anderen nichts an
        self.assertEqual(judge("ham", "chefin@rnueller.example", 700).clues[0], ("+twin:", 1.0))
        self.assertIn("bekannten Domain", web.describe("+twin:"))
        msg = tokenizer.parse(mail("ham", 703, sender="chefin@rnueller.example"))   # hat der Nutzer sie behalten, ist Ruhe
        store.learn(tokenizer.message_key(msg), tokenizer.tokenize(msg), "ham")
        self.assertEqual(judge("ham", "chefin@rnueller.example", 704).label, "ham")

    def test_who_is_trusted(self):
        """Spamtypischer Inhalt bleibt nur liegen, wenn der Absender bekannt und nachweislich echt ist."""
        store = self.store()
        for n in range(60):
            for kind in ("spam", "ham"):
                msg = tokenizer.parse(mail(kind, n))
                store.learn(tokenizer.message_key(msg), tokenizer.tokenize(msg), kind)
        store.add_senders(["shop@laden.example", "promo1@win-1.example"])
        store.add_contacts(["freund@post.example", "ich@studio.example", "privat@anderswo.example"])
        account = config.Account(name="t", host="h", user="ich@studio.example", password="x")
        other = config.Account(name="u", host="h", user="privat@anderswo.example", password="x")
        cfg = config.Config(accounts=[account, other], allow=["frei.example", "gut@sperre.example"], block=["sperre.example"])
        worker = engine.Filter(cfg, account, store)

        def label(sender, result, n=[500]):
            n[0] += 1
            headers = "" if result is None else (
                "Authentication-Results: mx; dmarc=%s header.from=%s\r\n" % (result, sender.split("@")[1]))
            verdict = worker.classify(tokenizer.parse(mail("spam", n[0], sender=sender, headers=headers)))
            return verdict.label, verdict.reason

        for sender, result, expected in (
                ("shop@laden.example", "pass", ("unsure", "bekannt, aber verdächtig")),   # bleibt liegen, fällt aber auf
                ("shop@laden.example", None, ("spam", "gelernt")),          # kann jeder behaupten
                ("shop@laden.example", "fail", ("spam", "gelernt")),
                ("fremd@laden.example", "pass", ("spam", "gelernt")),
                ("promo1@win-1.example", "pass", ("spam", "gelernt")),      # Gelerntes schlägt die Liste
                ("freund@post.example", None, ("ham", "bekannter Kontakt")),
                ("freund@post.example", "fail", ("spam", "gelernt")),
                ("a@frei.example", None, ("ham", "Freigabeliste")),
                ("shop@sperre.example", "pass", ("spam", "Sperrliste")),
                ("gut@sperre.example", None, ("ham", "Freigabeliste")),     # genauer als die gesperrte Domain
                ("gut@sperre.example", "fail", ("spam", "Sperrliste")),
                ("ich@studio.example", "pass", ("spam", "gelernt")),        # eigene Adresse ohne auth_server
                ("privat@anderswo.example", None, ("spam", "gelernt"))):    # auch die eines anderen eigenen Kontos
            self.assertEqual(label(sender, result), expected, (sender, result))
        for sender in ("freund@post.example>, <x@evil.example", "a@frei.example> <x@evil.example"):   # zwei Absender
            self.assertEqual(label(sender, None), ("spam", "gelernt"), sender)
        account.auth_server = "mx"
        self.assertEqual(label("ich@studio.example", "pass"), ("ham", "bekannter Kontakt"))
        account.auth_server = ""
        store.learn("korrektur", tokens(mail("spam", 900, sender="shop@laden.example")), "spam")
        self.assertEqual(label("shop@laden.example", "pass"), ("spam", "gelernt"))

        # Wer mehrfach Spam schickte und nie Erwünschtes, ist bekannt, auch wenn die Mail selbst harmlos klingt.
        def pest(kind, address, value, result="pass"):
            headers = "Authentication-Results: mx; dmarc=%s header.from=%s\r\n" % (result, address.split("@")[1]) if result else ""
            with mock.patch.object(engine.model, "score", return_value=(value, [])), mock.patch.object(engine.bayes, "score", return_value=(value, [])):
                verdict = worker.classify(tokenizer.parse(mail(kind, 950, sender=address, headers=headers)))
            return verdict.label, verdict.reason
        for n, expected in ((1, ("unsure", "gelernt")), (2, ("spam", "bekannter Spam-Absender"))):
            for address in ("pest@neu.example", "ich@studio.example"):
                store.learn("%s%d" % (address, n), {"from:" + address, "auth:pass", "k%d" % n}, "spam")
                store.learn("fremd%s%d" % (address, n), {"from:chefin@partner.example", "auth:none", "k%d" % n}, "spam")
            with mock.patch("spamdizzle.store.MODEL_PAUSE", 0):
                store.renew_model()
            self.assertEqual(pest("spam", "pest@neu.example", .7), expected)
        self.assertEqual(pest("spam", "pest@neu.example", .7, None), ("unsure", "gelernt"))   # das kann jeder behaupten
        self.assertEqual(pest("spam", "chefin@partner.example", .7), ("unsure", "gelernt"))   # der Spam in ihrem Namen kam nicht nachweislich von ihr
        self.assertEqual(pest("ham", "pest@neu.example", .1), ("ham", "gelernt"))
        self.assertEqual(pest("spam", "ich@studio.example", .7), ("unsure", "gelernt"))   # die eigene Adresse fälscht jeder
        store.learn("gut", {"from:pest@neu.example", "k"}, "ham")
        self.assertEqual(pest("spam", "pest@neu.example", .7), ("unsure", "gelernt"))

        # Ein Kontakt verliert seinen Schutz erst, wenn mehr von ihm aussortiert als behalten wurde.
        def learn(key, kind):
            store.learn(key, tokens(mail(kind, 901, sender="freund@post.example")) | {key}, kind)
        learn("f1", "ham"), learn("f2", "spam")
        self.assertEqual(label("freund@post.example", None), ("ham", "bekannter Kontakt"))
        learn("f3", "spam")
        self.assertEqual(label("freund@post.example", None), ("spam", "gelernt"))


class AddressTest(unittest.TestCase):
    def test_address_for_the_browser(self):
        with mock.patch("socket.gethostname", return_value="nas"):
            for listen, shown in (("127.0.0.1", "http://127.0.0.1:8377/"), ("0.0.0.0", "http://nas:8377/"), ("::", "http://nas:8377/"), ("", "http://nas:8377/"),
                                  ("::1", "http://[::1]:8377/")):
                self.assertEqual(service.address(config.Web(listen=listen, port=8377)), shown)


class WorkerTest(TempCase):
    """Was der Dienst tut, wenn etwas ganz anderes schiefgeht"""

    def test_an_unknown_mistake_is_not_the_end(self):
        account, db = config.Account(name="a", host="h", user="u", password="p"), self.store()
        worker, tried = engine.Worker(config.Config(accounts=[account]), account, db), []

        def session(box):
            tried.append(box)
            if len(tried) < 3:
                raise KeyError("Fehler im Programm")
        with mock.patch.object(engine, "Mailbox"), mock.patch.object(worker, "session", session), self.assertLogs("spamdizzle") as log:
            worker.start()
            for n in (1, 2):   # wach wird er nach dem Ruhezustand des Rechners, sonst wartet er eine Viertelstunde
                self.assertTrue(self.until(lambda n=n: len(tried) == n and "KeyError" in worker.problem and worker.is_alive()))
                self.assertFalse(worker.healthy)
                worker.awake()
            worker.join(5)
        self.assertEqual((len(tried), worker.is_alive()), (3, False))
        self.assertIn("Fehler im Programm", log.output[0])   # im Protokoll steht, wo
        self.assertTrue(all(box.close.called for box in tried))

    def test_a_single_cut_is_no_news(self):
        account, db = config.Account(name="a", host="h", user="u", password="p"), self.store()
        worker, tried, seen = engine.Worker(config.Config(accounts=[account]), account, db), [], []
        faults = [(True, imaplib.IMAP4.abort("socket error: EOF")), (False, socket.timeout()), (True, sqlite3.OperationalError("database or disk is full")), (True, ConnectionResetError())]

        def session(box):
            tried.append(box)
            seen.append(worker.problem)
            if len(tried) <= len(faults):
                worker.healthy, fault = faults[len(tried) - 1]
                worker.problem = ""
                raise fault
        with mock.patch.object(engine, "Mailbox"), mock.patch.object(worker, "session", session), mock.patch.object(engine, "pause"), self.assertLogs("spamdizzle") as log:
            worker.start()
            worker.join(5)
        # was beim jeweils nächsten Versuch zu lesen war
        self.assertEqual(seen, ["", "", engine.trouble(socket.timeout()), engine.FULL, ""])
        self.assertEqual(len(log.output), len(faults))   # im Protokoll steht jeder Abriss

        # Gleich nach dem Start zählt, ob es vorher schon einmal ging
        for said in (engine.trouble(ConnectionResetError()), ""):
            tried, seen, faults = [], [], [(False, ConnectionResetError())]
            worker = engine.Worker(config.Config(accounts=[account]), account, db)
            with mock.patch.object(engine, "Mailbox"), mock.patch.object(worker, "session", session), mock.patch.object(engine, "pause"), self.assertLogs("spamdizzle"):
                worker.start()
                worker.join(5)
            self.assertEqual(seen, ["", said])
            db.set("ok:a", "1")

    def until(self, true, seconds=5):
        end = time.monotonic() + seconds
        while not true() and time.monotonic() < end:
            time.sleep(0.01)
        return true()

    def test_an_older_process_steps_aside(self):
        """Nach einer Aktualisierung gehört die Datenbank dem neuen Programm"""
        path = os.path.join(self.dir, "c.ini")
        with open(path, "w", encoding="utf-8") as f:
            f.write("[web]\npassword = lang-genug\nlisten = 127.0.0.1\nport = 8399\n")
        os.chmod(path, 0o600)
        db = self.store()
        with mock.patch.object(service, "WATCH_SECONDS", 0.05), mock.patch.object(service.Service, "open_web"), mock.patch.object(service.signal, "signal"), self.assertLogs("spamdizzle") as log:
            one = service.Service(path, db)
            db.set("signature", "neuer")
            began = time.monotonic()
            self.assertEqual(one.run(20), 0)
        self.assertLess(time.monotonic() - began, 5)
        self.assertIn("aktualisiert", "".join(log.output))


class StopTest(TempCase):
    def test_hanging_accounts_share_one_deadline(self):
        """Sonst überzieht run --for S so weit, dass der nächste Start der Synology-Aufgabe ausfällt."""
        with socket.socket() as silent:   # nimmt an und schweigt
            silent.bind(("127.0.0.1", 0))
            silent.listen(8)
            path = os.path.join(self.dir, "c.ini")
            with open(path, "w") as f:
                f.write("".join("[account:k%d]\nhost = 127.0.0.1\nport = %d\nuser = u\npassword_command = echo x\nsecurity = starttls\n"
                                % (n, silent.getsockname()[1]) for n in range(4)))
            store = self.store()
            start = time.monotonic()
            with mock.patch.object(service, "STOP_SECONDS", 2):
                self.assertEqual(service.Service(path, store).run(1), 1)
            self.assertLess(time.monotonic() - start, 6)   # nacheinander wären es neun


    def test_the_task_complains_once_a_day(self):
        """Der Aufgabenplaner startet alle 15 Minuten und schickt bei jedem Fehler eine E-Mail"""
        path = os.path.join(self.dir, "c.ini")
        with open(path, "w", encoding="utf-8") as f:
            f.write("[web]\npassword = lang-genug\n")
        os.chmod(path, 0o600)
        db, ill = self.store(), mock.Mock(healthy=False, patience=0, problem="x")
        with mock.patch.multiple(service.Service, open_web=mock.DEFAULT, adapt=mock.DEFAULT, finish=mock.DEFAULT, wait=lambda *_: False), \
                mock.patch.object(service.signal, "signal"):
            one = service.Service(path, db)
            one.workers, now = [ill], time.time()
            codes = []
            for hours, seconds, healthy in ((0, 9, 0), (1, 9, 0), (1, None, 0), (23, 9, 0), (25, 9, 0), (26, 9, 1), (26, 9, 0), (26, 9, 0)):
                ill.healthy = bool(healthy)
                with mock.patch.object(service.time, "time", return_value=now + hours * 3600):
                    codes.append(one.run(seconds))
        self.assertEqual(codes, [1, 0, 1, 0, 1, 0, 1, 0])


class InstallTest(TempCase):
    """deploy/install.sh in einem eigenen Heim, mit nachgemachtem systemctl"""

    def install(self, *options, locale="de_DE.UTF-8", systemd=True, code=0, script=None):
        tools, home = os.path.join(self.dir, "tools"), os.path.join(self.dir, "Heim mit Leerzeichen")
        os.makedirs(tools, exist_ok=True)
        os.makedirs(home, exist_ok=True)
        for name, does in (("systemctl", '[ "$2" != is-active ] && %s' % ("true" if systemd else "false")), ("python3", 'exec "%s" "$@"' % sys.executable)):
            with open(os.path.join(tools, name), "w", encoding="utf-8") as f:
                f.write("#!/bin/sh\n%s\n" % does)
            os.chmod(f.name, 0o755)
        env = {"HOME": home, "PATH": "%s:/usr/bin:/bin" % tools, "LANG": locale}
        script = script or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "deploy", "install.sh")
        done = subprocess.run(["/bin/sh", script] + list(options), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                              universal_newlines=True, encoding="utf-8", timeout=60)
        self.assertEqual(done.returncode, code, done.stdout)
        return home, done.stdout

    @unittest.skipIf(os.path.exists("/etc/synoinfo.conf") or os.getuid() == 0, "zeigt dort etwas anderes")
    def test_install_and_update(self):
        home, out = self.install()
        path, app = os.path.join(home, ".config/spamdizzle/config.ini"), os.path.join(home, ".local/share/spamdizzle")
        password = re.search(r"Passwort: +(\S+)", out).group(1)
        self.assertEqual((config.load(path).web.password, config.load(path).web.language, os.stat(path).st_mode & 0o777), (password, "auto", 0o600))
        self.assertTrue(config.load(path).web.serious)   # schlicht ist voreingestellt
        self.assertEqual(os.stat(os.path.dirname(path)).st_mode & 0o777, 0o700)
        self.assertIn("systemctl --user enable --now spamdizzle", out)
        self.assertIn("in den PATH", out)
        with open(os.path.join(home, ".config/systemd/user/spamdizzle.service"), encoding="utf-8") as f:
            self.assertIn("ExecStart=%h/.local/bin/spamdizzle run\n", f.read())
        found = subprocess.run([os.path.join(home, ".local/bin/spamdizzle"), "status"], env={"HOME": home, "PATH": os.path.join(self.dir, "tools") + ":/usr/bin:/bin"}, stdout=subprocess.PIPE)
        self.assertEqual((found.returncode, b"Probelauf" in found.stdout), (0, True))
        self.assertTrue(os.path.exists(os.path.join(home, ".local/state/spamdizzle/spamdizzle.db")))   # wie im README
        self.assertGreaterEqual(len(password), 12)
        with open(os.path.join(app, "spamdizzle", "alt.py"), "w", encoding="utf-8"):
            pass
        for options, serious in ((("--morespam",), False), ((), False), (("--serious",), True), (("--morespam",), False)):   # ohne Angabe bleibt es, wie es war
            self.install(*options)
            self.assertEqual(config.load(path).web.serious, serious, options)
        out = self.install("--lang", "en")[1]
        self.assertEqual((config.load(path).web.password, config.load(path).web.serious, config.load(path).web.language), (password, False, "en"))
        self.assertFalse(os.path.exists(os.path.join(app, "spamdizzle", "alt.py")))   # vom vorigen Stand bleibt nichts
        self.assertEqual(sorted(os.listdir(app)), ["LICENSE", "bin", "config.example.en.ini", "config.example.ini", "spamdizzle"])
        self.assertIn("Installed: ", out)
        self.assertNotIn(password, out)

    @unittest.skipIf(os.getuid() == 0, "nicht als root")
    def test_synology(self):
        here, there = os.path.dirname(os.path.dirname(os.path.abspath(__file__))), os.path.join(self.dir, "repo")
        os.makedirs(os.path.join(there, "deploy"))
        for name in ("bin", "spamdizzle"):
            shutil.copytree(os.path.join(here, name), os.path.join(there, name), ignore=shutil.ignore_patterns("__pycache__"))
        for name in ("config.example.ini", "config.example.en.ini", "LICENSE"):
            shutil.copy(os.path.join(here, name), there)
        script = os.path.join(there, "deploy", "install.sh")
        with open(os.path.join(here, "deploy", "install.sh"), encoding="utf-8") as f, open(script, "w", encoding="utf-8") as g:
            g.write(f.read().replace("/etc/synoinfo.conf", there))   # so etwas gibt es
        home, out = self.install(script=script)
        run, log = ("python3 " if "python3 '" in out else "") + "'%s/.local/bin/spamdizzle'" % home, os.path.join(home, ".local/state/spamdizzle/filter.log")
        self.assertIn("  Skript:\n    %s --log '%s' run --for 895\n" % (run, log), out)
        self.assertRegex(out, r"Tailscale läuft auf dem NAS:  http://\S+:8377/\n")
        self.assertIn("ganzem Pfad: %s status\n" % run, out)
        for wrong in ("systemctl", "ssh ", "in den PATH"):   # DSM verbietet die Weiterleitung über SSH ab Werk
            self.assertNotIn(wrong, out)
        config.edit(os.path.join(home, ".config/spamdizzle/config.ini"), {"web": {"port": "8421"}})
        out = self.install(locale="en_US.UTF-8", script=script)[1]
        self.assertRegex(out, r"Tailscale runs on the NAS: +http://\S+:8421/\n")
        self.assertIn("  Script:\n    LANG=en_US.UTF-8 %s --log" % run, out)
        self.assertIn("commands: %s status\n" % run, out)
        with open(log, "w", encoding="utf-8"):
            pass
        out = self.install(script=script)[1]   # die Aufgabe gibt es also schon
        self.assertIn("Zur nächsten Viertelstunde übernimmt die neue Fassung", out)
        self.assertNotIn("Zeitplan", out)

    @unittest.skipIf(os.path.exists("/etc/synoinfo.conf") or os.getuid() == 0, "zeigt dort etwas anderes")
    def test_without_systemd_or_language(self):
        home, out = self.install(locale="C", systemd=False)
        self.assertIn("Von Hand starten:\n  '%s/.local/bin/spamdizzle' run\n" % home, out)
        self.assertFalse(os.path.exists(os.path.join(home, ".config/systemd")))
        self.assertIn("deploy/install.sh --lang en", out)
        again = self.install(locale="en_US.UTF-8", systemd=False)[1]
        self.assertNotIn("--lang en", again)
        self.assertNotIn("beende ihn zuerst", out)
        self.assertIn("stop it first", again)   # sonst läuft die alte Fassung weiter, und „run“ sagt nur, dass schon einer läuft
        for wrong in (("--lang",), ("--lang", "xx"), ("--fun",), ("--morespam", "--lang", "")):
            self.assertIn("Aufruf: ", self.install(*wrong, code=2)[1])


class CorpusTest(TempCase):
    def write(self, name, data):
        path = os.path.join(self.dir, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)

    def test_a_new_export_replaces_the_old_one(self):
        for n in range(7):
            self.write("spam/%d.eml" % n, mail("spam", n)), self.write("ham/%d.eml" % n, mail("ham", n))
        s, args = self.store(), ([self.dir + "/spam"], [self.dir + "/ham"])
        with mock.patch.object(corpus, "BATCH", 3), mock.patch.object(s, "learn_all", wraps=s.learn_all) as learn:
            corpus.import_corpus(s, *args)
        self.assertEqual(([len(c[0][0]) for c in learn.call_args_list], s.totals(CORPUS)), ([3, 3, 3, 3, 2], (7, 7)))
        self.assertIsNotNone(s.model({"casino"}))    # und gleich einsatzbereit
        for n in range(4):
            os.unlink(self.dir + "/spam/%d.eml" % n)
        corpus.import_corpus(s, *args)
        self.assertEqual(s.totals(CORPUS), (7, 7))   # ergänzt nur
        corpus.import_corpus(s, *args, replace=True)
        self.assertEqual(s.totals(CORPUS), (3, 7))

    def test_import_cleans(self):
        for n in range(10):
            self.write("spam/%d.eml" % n, mail("spam", n))
            self.write("ham/cur/%d:2,S" % n, mail("ham", n))
        self.write("spam/kopie.eml", mail("spam", 1))
        self.write("spam/konflikt.eml", mail("ham", 2))
        self.write("spam/leer.eml", b"")
        self.write("spam/.DS_Store", b"x")
        body = mail("spam", 77)
        self.write("spam/apple.emlx", b"%d\n" % len(body) + body + b"<?xml version='1.0'?><plist/>")
        self.write("mbox", b"".join(b"From x Mon Dec  1 10:00:00 2025\n" + mail("ham", n).replace(b"\r", b"") + b"\n" for n in (50, 51)))
        s = self.store()
        args = [self.dir + "/spam"], [self.dir + "/ham", self.dir + "/mbox"]
        expected = {"spam": 11, "ham": 11, "doppelt": 1, "widersprüchlich": 2, "unbrauchbar": 1, "schon bekannt": 0}
        self.assertEqual(corpus.import_corpus(s, *args, dry_run=True), expected)
        self.assertEqual(s.totals(), (0, 0))
        self.assertEqual(corpus.import_corpus(s, *args), expected)
        self.assertEqual(s.totals(CORPUS), (11, 11))
        self.assertEqual(corpus.import_corpus(s, *args)["schon bekannt"], 22)
        os.makedirs(self.dir + "/nichts")
        for path in ("/nichts", "/nichts/"):
            self.assertRaises(corpus.CorpusError, corpus.import_corpus, s, [self.dir + path], [], replace=True)
        self.assertEqual(s.totals(CORPUS), (11, 11))
        self.write("Export.mbox/mbox", b"From x Mon Dec  1 10:00:00 2025\n" + mail("ham", 60).replace(b"\r", b"") + b"\n")
        self.assertEqual(corpus.import_corpus(s, [], [self.dir + "/Export.mbox", self.dir + "/ham/cur/"], dry_run=True)["ham"], 2)
        corpus.import_corpus(s, *args, replace=True)
        self.assertEqual(s.totals(), (11, 11))
        key = tokenizer.message_key(tokenizer.parse(mail("spam", 3)))
        s.learn(key, {"x"}, "ham")                            # eigene Korrektur übersteht den Austausch
        corpus.import_corpus(s, *args, replace=True)
        self.assertEqual(s.learned_as(key), ("ham", LIVE))
        s.retire()                                            # auch den nach einer Aktualisierung
        corpus.import_corpus(s, *args, replace=True)
        self.assertEqual(s.learned_as(key), ("ham", FORMER))
        s.learn(key, tokens(mail("spam", 3)), "spam", CORPUS)
        s.reset(LIVE)
        corpus.import_corpus(s, *args, replace=True)
        self.assertEqual(s.totals(), (11, 11))
        self.write("absender.txt", b"\xef\xbb\xbf# gute\r\nNeu@Example.org\r\n\r\nneu@example.org # doppelt\nspammer@x.example\n")
        store_tokens = {"from:spammer@x.example", "wort"}
        s.learn("k", store_tokens, "spam", CORPUS)
        files = [self.dir + "/absender.txt"]
        self.assertEqual(corpus.import_corpus(s, [], [], dry_run=True, sender_files=files)["Absender"], 2)
        self.assertEqual(s.counts(["from:neu@example.org"]), {})
        self.assertEqual(corpus.import_corpus(s, [], [], sender_files=files)["Absender"], 1)
        self.assertEqual(corpus.import_corpus(s, [], [], sender_files=files)["Absender"], 0)
        self.assertEqual(s.counts(["from:neu@example.org", "from:spammer@x.example"]),
                         {"from:neu@example.org": (0, 2), "from:spammer@x.example": (1, 0)})
        self.assertEqual(s.totals(), (12, 11))
        self.write("falsch.txt", b"kein Absender\n")
        self.assertRaises(corpus.CorpusError, corpus.import_corpus, s, [], [], replace=True, sender_files=[self.dir + "/falsch.txt"])
        self.assertEqual(s.totals(), (12, 11))
        self.write("x.plist", b"")
        self.assertRaises(corpus.CorpusError, corpus.import_corpus, s, [self.dir + "/x.plist"], [])


class RepairTest(TempCase):
    """Beschädigte Lerndaten: Die tägliche Sicherung springt ein"""

    def setUp(self):
        super().setUp()
        self.path, self.kept, self.aside = (os.path.join(self.dir, "state", name) for name in ("a.db", store.KEPT, store.BROKEN))
        self.one = self.store()

    def learn(self, n=40):
        for i in range(n):
            self.one.learn("s%d" % i, {"casino", "bonus", "x%d" % i}, "spam")
            self.one.learn("h%d" % i, {"drehplan", "termin", "y%d" % i}, "ham")
        self.one.renew_model()
        with self.one.transaction() as db:
            db.execute("INSERT INTO verdicts(ts, account, sender, subject, label) VALUES(1, 't', 'anna@privat.example', 'Befund', 'ham')")

    def damage(self, path, kind):
        self.one.close()
        with open(path, "r+b") as f:
            size = f.seek(0, 2)
            if kind == "leer":
                f.truncate(0)
            elif kind == "halb":
                f.truncate(size // 2)
            else:
                f.seek(0 if kind == "Anfang" else 4096)
                f.write(os.urandom(size - 4096))

    def test_sound_ones_are_left_alone(self):
        self.assertIsNone(store.repair(os.path.join(self.dir, "gibt-es-nicht.db")))
        self.learn()
        self.assertIsNone(store.repair(self.path))
        self.one.keep()
        self.assertIsNone(store.repair(self.path))
        self.assertEqual(self.one.totals(), (40, 40))
        self.assertFalse(os.path.exists(self.aside))

    def test_the_copy_steps_in(self):
        for kind in ("Anfang", "Rest", "halb", "leer"):
            with self.subTest(kind):
                self.learn()
                self.one.keep()
                self.one.learn("danach", {"neu"}, "spam")
                self.damage(self.path, kind)
                self.assertAlmostEqual(store.repair(self.path), os.path.getmtime(self.kept), delta=1)
                self.assertTrue(os.path.exists(self.aside))
                self.one = self.store()
                self.assertEqual((self.one.totals(), self.one.learned_as("danach"), self.one.verdicts()), ((40, 40), None, []))
                self.one.renew_model()   # das Modell gehört nicht zur Sicherung
                self.assertEqual(self.one.db.execute("SELECT count(*) FROM model_head").fetchone(), (1,))

    def test_without_a_usable_copy_it_starts_over(self):
        for copy in (False, True):
            with self.subTest(copy):
                self.learn()
                if copy:
                    self.one.keep()
                    self.damage(self.kept, "Rest")
                self.damage(self.path, "Rest")
                self.assertEqual(store.repair(self.path), 0.0)
                self.one = self.store()
                self.assertEqual(self.one.totals(), (0, 0))

    def test_without_room_everything_stays(self):
        self.learn()
        self.one.keep()
        self.damage(self.path, "Rest")
        with mock.patch("shutil.copyfile", side_effect=OSError(errno.ENOSPC, "No space left on device")):
            self.assertRaises(OSError, store.repair, self.path)
        self.assertFalse(os.path.exists(self.aside))
        self.assertTrue(store.repair(self.path))

    def test_once_a_day_and_without_the_journal(self):
        self.assertFalse(self.one.due())   # noch nichts gelernt
        self.learn()
        self.assertTrue(self.one.due())
        self.one.keep()
        self.assertFalse(self.one.due())
        self.assertEqual(os.stat(self.kept).st_mode & 0o777, 0o600)
        with open(self.kept, "rb") as f:
            self.assertNotIn(b"privat.example", f.read())
        for later, due in ((store.KEEP_SECONDS - 60, False), (store.KEEP_SECONDS + 60, True), (-3600, True)):   # auch, wenn die Uhr falsch ging
            with mock.patch("time.time", return_value=time.time() + later):
                self.assertEqual(self.one.due(), due)

    def test_leftovers_go_with_the_journal(self):
        self.learn()
        folder = os.path.dirname(self.path)
        for age, there in ((89, True), (91, False)):
            for name in (store.BROKEN, store.BROKEN + "-wal", store.BEFORE):
                with open(os.path.join(folder, name), "w"):
                    pass
                os.utime(os.path.join(folder, name), (time.time() - age * 86400,) * 2)
            self.one.keep()
            self.assertEqual({name for name in os.listdir(folder) if name.startswith(("beschaedigt", "vorher"))},
                             {"beschaedigt.db", "beschaedigt.db-wal", "vorher.db"} if there else set())

    def test_damage_is_never_copied(self):
        self.learn()
        self.one.keep()
        with open(self.kept, "rb") as f:
            before = f.read()
        self.damage(self.path, "Rest")
        self.one = Store.__new__(Store)
        self.one.path, self.one.broken, self.one.set = self.path, False, lambda *_: None
        with self.assertLogs("spamdizzle", "WARNING"):
            service.keep(self.one)
        self.assertTrue(self.one.broken)
        with open(self.kept, "rb") as f:
            self.assertEqual(f.read(), before)
        self.assertEqual(sorted(n for n in os.listdir(os.path.dirname(self.path)) if "neu" in n), [])
        self.one = self.store(name="b.db")


class TransferTest(TempCase):
    """Umzug: von self.old nach self.new"""

    @staticmethod
    def text(path):
        with open(path, encoding="utf-8") as f:
            return f.read()

    def setUp(self):
        super().setUp()
        self.old, self.new, self.box = (os.path.join(self.dir, n) for n in ("alt.ini", "neu.ini", "umzug.zip"))
        self.write(self.old, "[filter]\nactive = yes\nspam_threshold = 0.95\nallow = kunde.example,\n  bank.example\n[web]\nport = 9000\n"
                   "password = altes-passwort\nserious = yes\n[account:studio]\nhost = imap.x.example\nuser = u@x.example\npassword = geheim-1\n"
                   "inbox = Eingang\n[addressbook:b]\nurl = https://x.example\nuser = u\npassword = geheim-2\n")
        self.write(self.new, "[filter]\nactive = no\n[web]\npassword = neues-passwort\n")
        self.here = self.store()
        self.there = Store(os.path.join(self.dir, "drueben", "x.db"), self.here.signature)
        self.addCleanup(self.there.close)
        for i in range(30):
            self.here.learn("s%d" % i, {"casino", "bonus", "x%d" % i}, "spam")
            self.here.learn("h%d" % i, {"drehplan", "termin", "y%d" % i}, "ham")
        self.here.renew_model()
        self.here.add_contacts(["anna@kunde.example"])
        for key, value in (("web-secret", "alt"), ("kept", time.time()), ("repaired", "1 1"), ("ok:studio", 5)):   # gilt nur für jene Maschine
            self.here.set(key, value)
        self.there.set("web-secret", "neu")
        self.there.learn("weg", {"alt"}, "spam")

    @staticmethod
    def write(path, text):
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
        os.chmod(path, 0o600)

    def test_full_disk_is_named(self):
        transfer.export(self.here, self.old, self.box)
        full, before = OSError(errno.ENOSPC, "No space left on device"), sorted(self.there.db.execute("SELECT * FROM learned"))
        for trouble, options in ((transfer.TransferError, dict(target="zipfile.ZipFile.open", side_effect=full)),
                                 (sqlite3.Error, dict(target="spamdizzle.store.Store.take", side_effect=sqlite3.OperationalError("database or disk is full")))):
            with mock.patch(**options), self.assertRaises(trouble) as caught:
                transfer.restore(self.there, self.new, self.box)
            self.assertEqual(engine.trouble(caught.exception), "Die Festplatte ist voll.")
        with mock.patch("spamdizzle.config.os.fsync", side_effect=full), self.assertRaisesRegex(config.ConfigError, "nicht änderbar: Die Festplatte ist voll.$"):
            config.edit(self.new, {"filter": {"ham_days": "5"}})
        self.assertEqual(sorted(self.there.db.execute("SELECT * FROM learned")), before)

    def test_the_ntfy_address_is_a_secret(self):
        """Wer das Thema kennt, liest mit: Es zieht nur zusammen mit den Passwörtern um"""
        for alert, secrets_, stays in (("https://ntfy.sh/spamdizzle-x1", False, False), ("https://ntfy.sh/spamdizzle-x1", True, True), ("studio", False, True)):
            config.edit(self.old, {"filter": {"alert": alert}})
            transfer.export(self.here, self.old, self.box, secrets=secrets_)
            with zipfile.ZipFile(self.box) as z:
                self.assertEqual("alert" in json.loads(z.read(transfer.ABOUT))["sections"]["filter"], stays, alert)
            os.unlink(self.box)

    def test_no_half_copy_is_left(self):
        path = os.path.join(self.dir, "kopie.db")
        self.here.copy_to(path)
        with mock.patch("spamdizzle.store._check", side_effect=sqlite3.OperationalError("database or disk is full")):
            self.assertRaises(sqlite3.Error, self.here.copy_to, path)
        self.assertFalse(os.path.exists(path))

    def test_passwords_arrive_unchanged(self):
        for password in ("geheim,", ",geheim", "ge,heim", "a ,"):
            self.write(self.old, "[web]\npassword = altes-passwort\n[account:s]\nhost = h\nuser = u\npassword = %s\n" % password)
            self.write(self.new, "[web]\npassword = neues-passwort\n")
            transfer.export(self.here, self.old, self.box, secrets=True)
            transfer.restore(self.there, self.new, self.box)
            self.assertEqual(config.load(self.new).accounts[0].password, password)

    def test_broken_files_are_named_without_their_secrets(self):
        transfer.export(self.here, self.old, self.box)
        with open(self.box, "rb") as f:
            good = f.read()
        with zipfile.ZipFile(self.box) as z:
            start = z.getinfo(transfer.LEARNED).header_offset + 60
        for place in range(start, start + 400, 40):
            with open(self.box, "wb") as f:
                f.write(good[:place] + bytes(b ^ 0x5a for b in good[place:place + 3]) + good[place + 3:])
            self.assertRaises(transfer.TransferError, transfer.restore, self.there, self.new, self.box)
        self.assertEqual(self.there.totals(), (1, 0))
        with open(self.old, "a", encoding="utf-8") as f:
            f.write("[account:x]\npassword mein-geheimnis\n")
        with self.assertRaises(transfer.TransferError) as caught:
            transfer.export(self.here, self.old, self.box)
        self.assertNotIn("geheimnis", str(caught.exception))
        self.assertIn("Zeile", str(caught.exception))

    def test_moves_everything_but_passwords(self):
        transfer.export(self.here, self.old, self.box)
        self.assertEqual(os.stat(self.box).st_mode & 0o777, 0o600)
        with zipfile.ZipFile(self.box) as z:
            for name in z.namelist():
                for secret in (b"geheim", b"passwort", b"web-secret"):
                    self.assertNotIn(secret, z.read(name), name)
        report = transfer.restore(self.there, self.new, self.box)
        self.assertEqual(report, {"added": [], "missing": ["account:studio", "addressbook:b"]})
        cfg = config.load(self.new)
        self.assertEqual((cfg.active, cfg.spam_threshold, cfg.allow, cfg.web.serious, cfg.web.port, cfg.web.password),
                         (False, 0.95, ["kunde.example", "bank.example"], True, 8377, "neues-passwort"))
        self.assertEqual((self.there.totals(), self.there.is_contact("anna@kunde.example"), self.there.get("web-secret")), ((30, 30), True, "neu"))
        self.assertEqual((self.there.due(), self.there.get("repaired"), self.there.get("ok:studio")), (True, None, None))   # gleich sichern
        self.assertEqual(self.there.counts(["alt", "casino"]), {"casino": (30, 0)})
        tokens = {"casino", "bonus"}
        self.assertEqual(model.score(self.there.model(tokens), tokens, .5), model.score(self.here.model(tokens), tokens, .5))
        self.assertEqual(transfer.waiting(self.there, cfg)["account:studio"],
                         {"host": "imap.x.example", "user": "u@x.example", "inbox": "Eingang"})
        self.assertEqual(sorted(os.listdir(os.path.join(self.dir, "drueben"))), ["vorher.db", "x.db", "x.db-shm", "x.db-wal"])

    def test_commands_and_accesses_stay_here(self):
        with open(self.old, "a", encoding="utf-8") as f:
            f.write("[account:z]\nhost = h\nuser = u\npassword_command = hole-geheimnis\nweb_password = zugang-9\n")
        for secrets_, left in ((False, []), (True, [b"zugang-9"])):
            transfer.export(self.here, self.old, self.box, secrets=secrets_)
            with zipfile.ZipFile(self.box) as z:
                about = z.read("umzug.json")
            self.assertEqual([s for s in (b"hole-geheimnis", b"password_command", b"zugang-9") if s in about], left)
            self.assertIn(b"account:z", about)
        self.assertEqual([n for n in os.listdir(self.dir) if n.startswith(".umzug")], [])

    def test_oversized_file_is_turned_away(self):
        transfer.export(self.here, self.old, self.box)
        with zipfile.ZipFile(self.box) as z:
            size = z.getinfo(transfer.LEARNED).file_size
        for limit, fits in ((size, True), (size - 1, False)):
            with mock.patch.object(transfer, "MAX_BYTES", limit):
                if fits:
                    transfer.restore(self.there, self.new, self.box)
                else:
                    self.assertRaisesRegex(transfer.TransferError, "zu groß", transfer.restore, self.there, self.new, self.box)

    def test_with_passwords_it_is_ready_at_once(self):
        transfer.export(self.here, self.old, self.box, secrets=True)
        self.write(self.new, "[web]\npassword = neues-passwort\n[account:hier]\nhost = h\nuser = u\npassword = p\n")
        self.assertEqual(transfer.restore(self.there, self.new, self.box), {"added": ["account:studio", "addressbook:b"], "missing": []})
        cfg = config.load(self.new)
        self.assertEqual([(a.name, a.password, a.inbox) for a in cfg.accounts], [("hier", "p", "INBOX"), ("studio", "geheim-1", "Eingang")])
        self.assertEqual((cfg.books[0].password, cfg.active), ("geheim-2", False))
        with zipfile.ZipFile(self.box) as z:
            about, learned = json.loads(z.read("umzug.json")), z.read("gelernt.db")
        about["sections"]["account:boese"] = {"host": "h", "user": "u", "password": "p", "password_command": "touch /tmp/x"}
        with zipfile.ZipFile(self.box, "w") as z:
            z.writestr("umzug.json", json.dumps(about))
            z.writestr("gelernt.db", learned)
        transfer.restore(self.there, self.new, self.box)
        self.assertNotIn("touch", self.text(self.new))   # aus einer fremden Datei kommt kein Befehl
        self.write(self.new, "[account:studio]\nhost = anderer\nuser = u\npassword = p\n")
        self.assertEqual(transfer.restore(self.there, self.new, self.box)["added"], ["account:boese", "addressbook:b"])
        self.assertEqual(config.load(self.new).accounts[0].host, "anderer")   # was hier schon steht, bleibt

    def test_a_bad_file_changes_nothing(self):
        transfer.export(self.here, self.old, self.box)
        with zipfile.ZipFile(self.box) as z:
            about, learned = z.read("umzug.json"), z.read("gelernt.db")
        fake = os.path.join(self.dir, "fake.db")
        with contextlib.closing(sqlite3.connect(fake)) as db:
            db.execute("CREATE VIEW learned AS SELECT 1 AS key, 2 AS label, 3 AS layer, 4 AS tokens")
        with open(fake, "rb") as f:
            view = f.read()
        before = [self.there.totals(), self.text(self.new)]
        other = json.loads(about)
        number = json.dumps(dict(other, sections={"account:neu": {"host": "h.example", "user": "u", "port": 993}})).encode()
        bad = [b"", b"kein zip", {"umzug.json": number, "gelernt.db": learned}, {}, {"umzug.json": b"{", "gelernt.db": learned}, {"umzug.json": about},
               {"umzug.json": about, "gelernt.db": b"unsinn" * 1000}, {"umzug.json": about, "gelernt.db": learned[:len(learned) // 2]},
               {"umzug.json": json.dumps(dict(other, signature="99")).encode(), "gelernt.db": learned},
               {"umzug.json": json.dumps(dict(other, sections={"filter": {"spam_threshold": "7"}})).encode(), "gelernt.db": learned},
               {"umzug.json": json.dumps(dict(other, sections={"filter": 5})).encode(), "gelernt.db": learned}]
        for i, content in enumerate(bad):
            with open(self.box, "wb") as f:
                if isinstance(content, bytes):
                    f.write(content)
                else:
                    with zipfile.ZipFile(f, "w") as z:
                        for name, data in content.items():
                            z.writestr(name, data)
            with self.assertRaises((transfer.TransferError, config.ConfigError), msg=i):
                transfer.restore(self.there, self.new, self.box)
            self.assertEqual([self.there.totals(), self.text(self.new)], before, i)
        with zipfile.ZipFile(self.box, "w") as z:   # eine Sicht statt einer Tabelle wird nicht gelesen
            z.writestr("umzug.json", about)
            z.writestr("gelernt.db", view)
        transfer.restore(self.there, self.new, self.box)
        self.assertEqual(self.there.totals(), before[0])


class ReportTest(TempCase):
    MONDAY = datetime.date(2026, 12, 14)
    ROWS = [("ham", "behalten", None, .01, "anna@example.de", "Geheimes")] * 5 + [
        ("spam", "verschoben", None, .93, "a@shop.example", "Knapp www.shop.example <b>"), ("spam", "andere Maschine", None, .91, "b@shop.example", "Noch knapper"),
        ("spam", "verschoben", "spam", .999, "c@shop.example", "Eindeutig"), ("spam", "verschoben", "ham", .9, "d@example.org", "Zurückgeholt"),
        ("spam", "nicht verschiebbar", None, .9, "e@example.org", "Liegt noch da"), ("unsure", "behalten", None, .6, "f@example.org", ""),
        ("unsure", "behalten", "ham", .7, "g@example.org", "Schon entschieden")]

    def write(self, code="de", serious=False, rows=None, **options):
        account = config.Account(name="t", host="imap.example.de", user="max@example.de", report=code, **options)
        raw = report.write(account, language.catalog(code), serious, self.MONDAY, self.ROWS if rows is None else rows)
        return raw and (raw, email.message_from_bytes(raw, policy=email.policy.default))

    def test_week(self):
        at = lambda *when: report.week(datetime.datetime(*when).timestamp())
        self.assertEqual(at(2026, 12, 21, 7), self.MONDAY)
        self.assertEqual(at(2026, 12, 27, 23, 59), self.MONDAY)
        self.assertEqual(at(2026, 12, 21, 6, 59), datetime.date(2026, 12, 7))
        self.assertEqual(at(2027, 1, 4, 12), datetime.date(2026, 12, 28))
        start, end = report.span(datetime.date(2026, 10, 19))   # in Deutschland endet darin die Sommerzeit
        self.assertEqual([datetime.datetime.fromtimestamp(t).isoformat() for t in (start, end)], ["2026-10-19T00:00:00", "2026-10-26T00:00:00"])

    def test_right_picture_and_words(self):
        def picture(month):
            day = datetime.date(2026, month, 24)
            with mock.patch.object(report.datetime, "date", mock.Mock(today=lambda: day)):
                return next(p for p in self.write()[1].walk() if p.get_content_type() == "image/png").get_content()
        for month, name in ((11, "dieter.png"), (12, "dieter-dezember.png")):
            with open(os.path.join(language.FOLDER, name), "rb") as f:
                self.assertEqual(picture(month), f.read(), month)
        for serious in (False, True):
            page = self.write(serious=serious)[1].get_body(("html",)).get_content()
            self.assertEqual("cid:dieter" in page, not serious)
            self.assertEqual("#3b0a18" in page, not serious)
            self.assertEqual(page.count("border-bottom"), 6)   # unter jeder Zeile außer der letzten
        clear = lambda score, *names: self.write(rows=[("spam", "verschoben", None, score) + names])[1].get_body(("plain",)).get_content()
        self.assertIn("Hallo", clear(report.CLEAR - .001, "a@x.example", "Hallo"))
        self.assertNotIn("Hallo", clear(report.CLEAR, "a@x.example", "Hallo"))
        self.assertNotIn("verrate ich nicht", clear(.999, "a@x.example", "Hallo"))
        self.assertIn("verrate ich nicht", clear(.999, "", ""))

    def test_what_it_says(self):
        for code in language.LANGUAGES:
            for serious in (False, True):
                raw, msg = self.write(code, serious)
                self.assertTrue(raw.isascii() if hasattr(raw, "isascii") else True)
                self.assertLess(max(map(len, raw.split(b"\r\n"))), 999)
                text, page = (msg.get_body((kind,)).get_content().replace("\u2060", "") for kind in ("plain", "html"))
                self.assertIn("4", msg["Subject"])
                self.assertEqual("Dieter" in raw.decode() + text + page, not serious)
                self.assertEqual([p.get_content_type() for p in msg.walk()].count("image/png"), int(not serious))
                self.assertRegex(page, '<html lang="%s">' % code)
                for shown in (text, page):
                    self.assertLess(shown.index("Noch knapper"), shown.index("a@shop.example"))
                    self.assertIn("f@example.org", shown)
                    for hidden in ("Geheimes", "anna@", "Eindeutig", "Zurückgeholt", "Schon entschieden", "%s"):
                        self.assertNotIn(hidden, shown)
                self.assertIn("&lt;b&gt;", page)
                self.assertNotRegex(page, "https?:")
        numbers = [line.split(": ")[1] for line in text.splitlines() if re.search(r": \d+$", line)]
        self.assertEqual(numbers, ["12", "4", "2", "1"])
        self.assertNotIn("www.shop.example", msg.get_body(("html",)).get_content())   # sonst machte das Mailprogramm einen Link daraus

    def test_a_single_one(self):
        """„1 Mails“ stand dort"""
        one = [("spam", "verschoben", None, .93, "a@shop.example", "Knapp")]
        self.assertEqual([self.write(serious=serious, rows=one)[1]["Subject"] for serious in (False, True)],
                         ["Wochenbericht von Dieter: 1 Mal Dosenfleisch", "Wochenbericht: 1 Mail als Spam aussortiert"])
        self.assertNotIn("1 emails", self.write("en", True, one)[1]["Subject"])

    def test_medals_of_the_week(self):
        account = config.Account(name="t", host="h", user="max@example.de", report="de")
        for medals, serious, shown in (((7, 20, 2), False, "Medaillen am Blech: 7 von 20, neu: 2"), ((7, 20, 0), False, "Medaillen am Blech: 7 von 20\n"),
                                       ((0, 20, 0), False, ""), ((), False, ""), ((7, 20, 2), True, "")):
            msg = email.message_from_bytes(report.write(account, language.catalog("de"), serious, self.MONDAY, self.ROWS, medals=medals), policy=email.policy.default)
            text, page = ("\n".join(msg.get_body((kind,)).get_content().splitlines()) for kind in ("plain", "html"))
            self.assertEqual((shown in text, "Medaillen" in text, "Medaillen" in page), (True, bool(shown), bool(shown)))
        db, start, end = self.store(), *report.span(self.MONDAY)
        for who, at in (("butcher", start - 1), ("rocker", start), ("punk", end - 1), ("street", end)):
            db.note_tally("", ["won:" + who], int(at))
        self.assertEqual(mascot.standing(db, "", 100, start, end), (4, 20, 2))
        db.note_tally("", ["days"], 7)   # verdient, aber noch nicht gefeiert
        self.assertEqual(mascot.standing(db, "", 100, start, end), (5, 20, 3))
        self.assertEqual(mascot.standing(db, "t", 100, start, end), (0, 20, 0))

    def test_own_name_and_picture(self):
        account = config.Account(name="t", host="h", user="max@example.de", report="de")
        for photo, shown in ((b"PNG...", 1), (None, 0), (b"", 1)):
            raw = report.write(account, language.catalog("de"), False, self.MONDAY, self.ROWS, 'Käthe "K%s"', photo)
            msg = email.message_from_bytes(raw, policy=email.policy.default)
            self.assertEqual((msg["From"].addresses[0].display_name, msg["Subject"]), ('Käthe "K%s"', 'Wochenbericht von Käthe "K%s": 4 Mal Dosenfleisch'))
            page, pictures = msg.get_body(("html",)).get_content(), [p.get_content() for p in msg.walk() if p.get_content_type() == "image/png"]
            self.assertEqual((len(pictures), page.count("cid:dieter"), page.count('height="144"')), (shown, shown, int(bool(photo))))
            self.assertNotIn("Dieter", raw.decode() + page + msg.get_body(("plain",)).get_content())
            if photo:
                self.assertEqual(pictures, [photo])

    def test_page_is_whole(self):
        """Mailprogramme verzeihen wenig: alles, was aufgeht, geht wieder zu, und jede Zahl steht neben ihrem Namen."""
        class Reader(html.parser.HTMLParser):
            def __init__(self):
                super().__init__()
                self.open, self.words, self.images = [], [], []

            def handle_starttag(self, tag, attrs):
                if tag == "img":
                    self.images.append(dict(attrs)["src"])
                elif tag not in ("meta", "br"):
                    self.open.append(tag)

            def handle_endtag(self, tag):
                assert self.open.pop() == tag, tag

            def handle_data(self, data):
                self.words.append(data)
        for serious in (False, True):
            msg, reader = self.write("de", serious)[1], Reader()
            reader.feed(msg.get_body(("html",)).get_content()), reader.close()
            self.assertEqual((reader.open, reader.images), ([], [] if serious else ["cid:dieter"]))
            table = [reader.words[i:i + 2] for i, word in enumerate(reader.words) if word in ("Geprüft", "Unsicher", "Beschnuppert", "Riecht komisch")]
            self.assertEqual([number for _, number in table], ["12", "2"])
            self.assertEqual(reader.words.count(msg["Subject"]), 2)   # im Titel und als Überschrift
            for piece in ("vom 14.12. bis 20.12.", "ist etwas davon Spam", "Abbestellen: in der"):
                self.assertTrue(any(piece.lower() in word.lower() for word in reader.words), (piece, reader.words))
            self.assertEqual(msg["To"], "max@example.de")

    def test_where_unsure_mail_is(self):
        for code in language.LANGUAGES:
            for serious in (False, True):
                text = self.write(code, serious, maybe_folder="Mal sehen")[1].get_body(("plain",)).get_content()
                self.assertIn("Mal sehen", text)
                self.assertIn("f@example.org", text.replace("\u2060", ""))
                self.assertNotIn("Mal sehen", self.write(code, serious)[0].decode())

    def test_nothing_to_say(self):
        self.assertIsNone(self.write(rows=[]))
        rows = [(*r[:4], "", "") for r in self.ROWS]
        for serious in (False, True):
            text = self.write("de", serious, rows)[1].get_body(("plain",)).get_content()
            self.assertIn("nicht auf", text)
            self.assertNotIn("\n- ", text)

    def test_recognised_only_if_never_sent(self):
        raw, _ = self.write()
        self.assertTrue(report.is_report(tokenizer.parse(raw)))
        self.assertFalse(report.is_report(tokenizer.parse(b"Received: from evil.example by mx.example.de; Thu, 1 Jan 2026 00:00:00 +0000\r\n" + raw)))
        for number in range(5):
            self.assertFalse(report.is_report(tokenizer.parse(mail("spam", number))))
        self.assertFalse(report.is_report(tokenizer.parse(b"")))

    def test_same_identity_on_both_machines(self):
        one, other = (config.Account(name=n, host=h, user="max@example.de") for n, h in (("a", "imap.example.de"), ("b", "IMAP.example.de")))
        self.assertEqual(report.message_id(one, self.MONDAY), report.message_id(other, self.MONDAY))
        self.assertNotEqual(report.message_id(one, self.MONDAY), report.message_id(one, datetime.date(2026, 12, 21)))


class FakeDav(http.server.BaseHTTPRequestHandler):
    """Ein CardDAV-Server, der sich so umständlich gibt wie die echten: Umleitung, Benutzer, Sammlung, Buch"""
    protocol_version = "HTTP/1.1"
    cards, moved, broken, seen = {}, "", None, []

    def log_message(self, *args):
        pass

    def send(self, status, body="", **headers):
        self.send_response(status)
        for key, value in headers.items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(body.encode())))
        self.end_headers()
        self.wfile.write(body.encode())

    def handle_dav(self):
        body = self.rfile.read(int(self.headers["Content-Length"])).decode()
        self.seen.append((self.command, self.path, self.headers["Authorization"]))
        if self.broken is not None:
            return self.send(207, self.broken)
        if self.headers["Authorization"] != "Basic " + base64.b64encode("anna:schlüssel".encode()).decode():
            return self.send(401)
        if self.path == "/.well-known/carddav":
            return self.send(301, Location=self.moved or "/dav/")

        def answer(*parts):
            self.send(207, '<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav">%s'
                           "</d:multistatus>" % "".join(
                               "<d:response><d:href>%s</d:href><d:propstat><d:prop>%s</d:prop><d:status>HTTP/1.1 200 OK</d:status>"
                               "</d:propstat></d:response>" % part for part in parts))
        folder = "<d:resourcetype><d:collection/></d:resourcetype>"
        book = "<d:resourcetype><d:collection/><card:addressbook/></d:resourcetype>"
        if self.path == "/dav/":
            return answer(("/dav/", folder + "<d:current-user-principal><d:href>/dav/anna/</d:href></d:current-user-principal>"))
        if self.path == "/dav/anna/":
            return answer(("/dav/anna/", folder + "<card:addressbook-home-set><d:href>/books/</d:href></card:addressbook-home-set>"))
        if self.path == "/books/":
            return answer(("/books/", folder), ("/books/a%20b/", book), ("/books/kalender/", folder))
        if self.path == "/books/a%20b/" and self.command == "PROPFIND":
            return answer(("/books/a%20b/", book), *((href, "<d:getetag>1</d:getetag><d:resourcetype/>") for href in self.cards))
        if self.path == "/books/a%20b/" and self.command == "REPORT":
            wanted = re.findall(r"<D:href>(.*?)</D:href>", body)
            return answer(*((href, "<card:address-data>%s</card:address-data>" % self.cards[href]) for href in wanted))
        return self.send(404)

    do_PROPFIND = do_REPORT = handle_dav


class FloodTest(TempCase):
    """Eine Mailbombe: auf einmal schreiben lauter Fremde"""

    def setUp(self):
        super().setUp()
        self.db, self.now = self.store(), time.time() - 40 * 86400
        self.watch = flood.Watch(self.db, "t")

    def mails(self, n, seconds, start="x"):
        """n Mails von n fremden Domains, gleichmäßig verteilt -> Zustand nach jeder"""
        out = []
        for i in range(n):
            self.now += seconds / n
            out.append(self.watch.see([(self.now, "%s%d.example" % (start, i))]))
        return out

    def test_normal_days_are_none(self):
        for day in range(5):
            self.assertFalse(any(self.mails(60, 86400, "tag%d" % day)))
        self.assertFalse(any(self.watch.see([(self.now, "eine.example")]) for _ in range(200)))   # viele von einem sind keine Flut
        self.assertIsNone(flood.last(self.db, "t"))

    def test_begins_and_ends(self):
        states = self.mails(100, 1200)
        self.assertEqual(states.index(True), 24)
        self.assertTrue(all(states[24:]))
        found = flood.last(self.db, "t")
        self.assertEqual((found["mails"], found["told"]), (100, False))
        self.db.set("flood:t", json.dumps(dict(found, told=True)))
        self.now += 7200
        self.assertFalse(self.watch.see([(self.now, "spaet.example")]))
        again = flood.Watch(self.db, "t")   # neu gestartet, und es geht noch einmal los
        self.assertTrue(again.see([(self.now + i, "n%d.example" % i) for i in range(40)]))
        self.assertEqual((flood.last(self.db, "t")["from"], flood.last(self.db, "t")["told"], flood.last(self.db, "t")["mails"]), (found["from"], True, 141))   # mit der einen von eben
        self.now += 3 * 86400
        self.assertTrue(again.see([(self.now + i, "m%d.example" % i) for i in range(40)]))
        self.assertEqual((flood.last(self.db, "t")["told"], flood.last(self.db, "t")["mails"]), (False, 40))

    def test_across_many_short_runs(self):
        """run --once aus der Aufgabenplanung: jeder Lauf ist ein neuer Prozess"""
        states = [flood.Watch(self.db, "t").see([(self.now + 60 * run, "n%d-%d.example" % (run, i)) for i in range(6)]) for run in range(6)]
        self.assertEqual((states, flood.last(self.db, "t")["mails"]), ([False] * 4 + [True] * 2, 36))
        self.assertLess(len(json.loads(self.db.get("recent:t"))), 40)

    def test_told_only_what_is_there(self):
        flood.told(self.db, "t")   # inzwischen steht unter dem Namen ein anderes Postfach
        self.assertIsNone(flood.last(self.db, "t"))

    def test_a_busy_mailbox_needs_more(self):
        for day in range(20):
            with mock.patch.object(flood.datetime, "date", mock.Mock(today=mock.Mock(return_value=datetime.date(2026, 12, 1 + day)))):
                self.assertFalse(any(self.mails(18, 3000, "tag%d" % day)))
            self.now += 80000
        self.assertEqual((len(json.loads(self.db.get("strangers:t"))), self.watch.usual()), (flood.DAYS, 18))
        self.assertFalse(any(self.mails(60, 3000, "a")))
        self.assertTrue(any(self.mails(90, 3000, "b")))

    def test_backlog_counts_by_arrival(self):
        self.assertFalse(self.watch.see([(self.now - i * 1800, "alt%d.example" % i) for i in range(140)]))   # drei Tage ungelesene Post auf einmal
        self.assertFalse(self.watch.see([]))
        self.assertFalse(self.watch.see([(time.time() + 9e6, "zukunft.example")]))

    def test_what_stays_in_the_inbox(self):
        for subject in ("Ihre Bestellung 12", "Überweisung ausgeführt", "Your order has shipped", "Security alert", "Neues Passwort", "Su pedido", "Votre commande", "Seu pagamento"):
            self.assertTrue(tokenizer.precious(subject), subject)
        for subject in ("Willkommen!", "Confirm your subscription", "Bitte bestätige deine Anmeldung", "Welcome to our newsletter", "Bordeaux im Angebot"):
            self.assertFalse(tokenizer.precious(subject), subject)


class FakeWorker:
    def __init__(self, name, problem="", healthy=None, **options):
        self.account = config.Account(name=name, host="imap.example.de", user=name + "@example.de", **options)
        self.problem, self.healthy = problem, not problem if healthy is None else healthy


class FakeTopic(http.server.BaseHTTPRequestHandler):
    status, seen, raw = 200, [], None

    def do_POST(self):
        self.seen.append((self.path, self.headers, self.rfile.read(int(self.headers["Content-Length"])).decode("utf-8")))
        if self.raw is not None:
            self.wfile.write(self.raw)
            return
        self.send_response(self.status)
        self.send_header("Location", "/anderswo")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def log_message(self, *args):
        pass


class AlarmTest(TempCase):
    """Bescheid sagen, wenn ein Postfach seit Stunden nicht geht"""

    def setUp(self):
        super().setUp()
        self.db, self.now, self.sent = self.store(), 1000.0, []
        mascot.save(self.db, {"name": "Helga", "on": {}, "looks": []})
        patch = mock.patch.object(alarm.time, "monotonic", lambda: self.now)
        patch.start()
        self.addCleanup(patch.stop)

    def config(self, alert="b", **web_options):
        return config.Config(alert=alert, web=config.Web(**web_options), accounts=[])

    def round(self, watch, workers, hours=0.0, fails=None):
        """Einmal nachsehen und melden. -> [(Namen, wieder in Ordnung)]"""
        self.now += hours * 3600
        sent = []

        def send(cfg, workers, title, text, key):
            sent.append(title)
            if fails:
                raise fails
        news = watch.look(workers)
        if any(news.values()):
            with mock.patch.object(alarm, "send", send), self.assertLogs("spamdizzle"):
                watch.tell(self.config(serious=True, language="de"), workers, news)
        return sent

    def test_once_per_outage(self):
        a, b = FakeWorker("a", "Der Server antwortet nicht."), FakeWorker("b")
        watch = alarm.Watch(self.db)
        self.assertEqual([self.round(watch, [a, b], h) for h in (0, 1, 1.9)], [[], [], []])
        self.assertEqual(self.round(watch, [a, b], .2), ["Postfach „a“ ist nicht erreichbar"])
        self.assertEqual(self.round(watch, [a, b], 9), [])
        watch = alarm.Watch(self.db)   # neu gestartet, dieselbe Störung
        self.assertEqual([self.round(watch, [a, b], h) for h in (0, 9)], [[], []])
        a.healthy, a.problem = True, ""
        self.assertEqual(self.round(watch, [a, b]), ["Wieder erreichbar: a"])
        self.assertEqual([self.round(watch, [a, b], h) for h in (0, 9)], [[], []])
        a.healthy, a.problem = False, "Noch einmal"
        self.assertEqual([len(self.round(watch, [a, b], h)) for h in (0, 2, 1.1, 5)], [0, 0, 1, 0])

    def test_short_outages_and_restarts_are_nothing(self):
        a, watch = FakeWorker("a", "Weg"), alarm.Watch(self.db)
        self.round(watch, [a])
        a.healthy = True
        self.assertEqual(self.round(watch, [a], 2), [])
        a.healthy = False
        self.assertEqual([self.round(watch, [a], h) for h in (0, 2)], [[], []])
        a.problem = ""   # gerade neu eingerichtet, noch nicht verbunden
        self.assertEqual(self.round(watch, [a], 9), [])

    def test_two_at_once_and_one_taken_away(self):
        a, b, watch = FakeWorker("a", "Weg"), FakeWorker("b", "Weg"), alarm.Watch(self.db)
        self.round(watch, [a, b])
        self.assertEqual(self.round(watch, [a, b], 4), ["2 Postfächer sind nicht erreichbar"])
        self.assertEqual(self.round(watch, [a]), [])   # b ist ausgezogen
        b = FakeWorker("b")
        self.assertEqual(self.round(watch, [a, b]), [])   # und kommt wieder: keine Entwarnung für etwas Neues

    def test_a_message_that_does_not_arrive(self):
        a, watch = FakeWorker("a", "Weg"), alarm.Watch(self.db)
        self.round(watch, [a])
        for error in (OSError("kein Netz"), alarm.AlarmError("Nein."), imapbox.MailboxError("voll"), imaplib.IMAP4.abort("weg"), config.ConfigError("Schlüsselbund gesperrt"), KeyError("was?")):
            self.assertEqual(len(self.round(watch, [a], 4, error)), 1)
            self.assertEqual([self.round(watch, [a], h) for h in (0, 2)], [[], []])   # nicht alle fünf Sekunden wieder
        self.assertEqual(len(self.round(watch, [a], 2)), 1)
        a.healthy = True
        self.assertEqual(len(self.round(watch, [a], 0, OSError("kein Netz"))), 1)
        self.assertEqual(self.round(watch, [a], 0), [])   # eine Entwarnung wird nicht nachgereicht

    def test_a_flood_is_told_once(self):
        a, b, watch = FakeWorker("a"), FakeWorker("b"), alarm.Watch(self.db)
        now = time.time()
        self.db.set("flood:a", json.dumps({"from": now - 900, "until": now, "mails": 80, "told": False}))
        self.assertEqual([self.round(watch, [a, b]) for _ in range(2)], [["Mailflut: a"], []])
        self.assertEqual((flood.last(self.db, "a")["mails"], flood.last(self.db, "a")["told"]), (80, True))
        self.assertEqual(self.round(alarm.Watch(self.db), [a, b]), [])   # auch nach einem Neustart
        self.db.set("flood:b", json.dumps({"from": 5, "until": now - 2 * flood.SAME, "mails": 80, "told": False}))   # längst vorbei
        self.assertEqual(self.round(watch, [a, b]), [])
        self.db.set("flood:b", json.dumps({"from": now, "until": now, "mails": 80, "told": False}))
        self.assertEqual([len(self.round(watch, [a, b], 0, OSError("kein Netz"))) for _ in range(2)], [1, 0])
        self.db.set("flood:a", json.dumps({"from": now + 1, "until": now, "mails": 80, "told": False}))
        with mock.patch.object(Store, "set", side_effect=sqlite3.OperationalError("database or disk is full")):
            self.assertEqual([len(self.round(watch, [a, b])) for _ in range(3)], [1, 0, 0])

    def test_a_broken_store_is_no_obstacle(self):
        with mock.patch.object(Store, "get", side_effect=sqlite3.DatabaseError("malformed")), mock.patch.object(Store, "set", side_effect=sqlite3.OperationalError("full")):
            a, watch = FakeWorker("a", "Weg"), alarm.Watch(self.db)
            self.round(watch, [a])
            self.assertEqual([len(self.round(watch, [a], h)) for h in (4, 4)], [1, 0])

    def test_words(self):
        workers = [FakeWorker("Büro", 'Anmeldung abgelehnt. Stimmen Benutzer und Passwort? ([AUTHENTICATIONFAILED] chef@example.de unbekannt)'), FakeWorker("%s", "Der Server antwortet nicht. Stimmen Port und Verschlüsselung?")]
        for code in language.LANGUAGES:
            for serious in (False, True):
                cfg, keys = self.config(serious=serious, language=code), set()
                for some, kind in (([], "down"), (workers[:1], "down"), (workers, "down"), (workers[:1], "up"), (workers[:1], "flood")):
                    title, text, key = alarm.message(cfg, self.db, some, kind)
                    keys.add(key)
                    self.assertRegex("<%s20261225101112@spamdizzle.invalid>" % key, report._ID)
                    self.assertEqual("Helga" in title, not serious, title)
                    self.assertNotRegex(title + text, "Dieter|chef@|AUTHENTICATION|%d|\ue000")
                    self.assertNotIn("\n", title)
                    self.assertEqual("Anmeldung abgelehnt. Stimmen Benutzer und Passwort?\n" in text, code == "de" and bool(some) and kind == "down")
                    self.assertEqual("Büro" in title + text, bool(some))
                    self.assertIn(alarm.socket.gethostname(), text)
                self.assertEqual(len(keys), 5)
        cfg = self.config(language="auto")
        cfg.accounts = [FakeWorker("x", report="fr").account]
        self.assertIn("Signalé par", alarm.message(cfg, self.db, workers)[1])
        # An derselben Störung erkennen sich zwei Maschinen, auch wenn sie das Postfach verschieden nennen
        self.assertEqual(alarm.message(cfg, self.db, workers)[2], alarm.message(cfg, self.db, workers[::-1])[2])
        self.assertNotEqual(alarm.message(cfg, self.db, [])[2], alarm.message(cfg, self.db, [])[2])

    def test_which_mailbox(self):
        put = []
        with mock.patch.object(alarm, "put", lambda account, *_: put.append(account.name)):
            for alert, workers, to in (("b", [FakeWorker("a"), FakeWorker("b")], "b"), ("b", [FakeWorker("a"), FakeWorker("b", "Weg")], "a"),
                                       ("b", [FakeWorker("a", private=True), FakeWorker("b", private=True)], "b"),
                                       ("b", [FakeWorker("a", private=True), FakeWorker("b", "Weg")], None),
                                       ("b", [FakeWorker("a", web_password="annas-zugang"), FakeWorker("b", "Weg")], None), ("weg", [FakeWorker("a")], None)):
                if to:
                    self.assertEqual(alarm.send(self.config(alert), workers, "t", "x", "k"), to)
                else:
                    self.assertRaises(alarm.AlarmError, alarm.send, self.config(alert), workers, "t", "x", "k")
        self.assertEqual(put, ["b", "a", "b"])

    def test_which_address(self):
        for good in ("", "büro", "https://ntfy.sh/spamdizzle-x1", "https://ntfy.example:8443/a?auth=QmFz", "http://nas/thema", "http://192.168.1.5:80/x", "http://nas.local/x",
                     "http://[fd00::1]/x", "http://127.0.0.1:8080/x", "http://100.64.0.7/x"):
            config.check_alert(good)
        for bad in ("http://ntfy.sh/x", "https://ntfy.sh", "https://ntfy.sh/", "ftp://ntfy.sh/x", "https://a:b@ntfy.sh/x", "https://ntfy.sh/ä", "https://ntfy.sh/x y", "http://8.8.8.8/x", "https://[1.2.3]/x", "https://[::::]/x", "://x", "file:///etc/passwd", "http://fremd.example#.lan/x", "http://fremd.example?.lan/x", "http://fremd.example\\.lan/x"):
            self.assertRaises(config.ConfigError, config.check_alert, bad)

    def test_to_the_phone(self):
        server = http.server.HTTPServer(("127.0.0.1", 0), FakeTopic)
        threading.Thread(target=server.serve_forever, args=(0.05,), daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        url = "http://127.0.0.1:%d/ein/thema-1?auth=Qm%%3D&x=a+b" % server.server_port
        title, text, _ = alarm.message(self.config(language="fr"), self.db, [FakeWorker("Büro 🙂", "Weg")])
        with mock.patch.multiple(FakeTopic, seen=[], status=200, raw=None):
            self.assertEqual(alarm.send(self.config(url), [], title * 5, text, "k"), "127.0.0.1")
            (path, headers, body), = FakeTopic.seen
            self.assertEqual((path, body), ("/ein/thema-1?auth=Qm%3D&x=a+b", text))
            self.assertEqual(str(email.header.make_header(email.header.decode_header(headers["Title"]))), title * 5)
            self.assertEqual(headers["User-Agent"], "spamdizzle")
            for FakeTopic.status in (302, 403, 429, 500):   # Umleitungen führen anderswohin, dorthin geht nichts
                self.assertRaises(alarm.AlarmError, alarm.send, self.config(url), [], title, text, "k")
            self.assertEqual(len(FakeTopic.seen), 5)
            for FakeTopic.raw, error in ((b"220 smtp bereit\r\n", alarm.AlarmError), (b"", (alarm.AlarmError, OSError)), (b"HTTP/1.1 200 " + b"x" * 70_000, alarm.AlarmError)):
                self.assertRaises(error, alarm.send, self.config(url), [], title, text, "k")
        for strange in ("http://127.0.0.1:99999/x", "http://a..b/x"):
            self.assertRaises((alarm.AlarmError, OSError), alarm.push, strange, "t", "x")


@unittest.skipUnless(shutil.which("openssl"), "openssl fehlt")
class CertificateTest(TempCase):
    """Nachricht und Adressbuch über eine echte verschlüsselte Verbindung"""

    def serve(self, handler):
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        server.handle_error = lambda *_: None   # wer dem Zertifikat nicht traut, legt auf
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(self.cert, self.key)
        server.socket = context.wrap_socket(server.socket, server_side=True)
        threading.Thread(target=server.serve_forever, args=(0.05,), daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return "https://%%s:%d/" % server.server_port

    def setUp(self):
        super().setUp()
        self.cert, self.key = (os.path.join(self.dir, name) for name in ("cert.pem", "key.pem"))
        with open(os.path.join(self.dir, "cnf"), "w") as f:   # ohne -addext, das kennt nicht jedes openssl
            f.write("[req]\ndistinguished_name = d\nx509_extensions = e\n[d]\n[e]\nsubjectAltName = DNS:localhost\nbasicConstraints = critical,CA:TRUE\n")
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", self.key, "-out", self.cert, "-days", "2", "-subj", "/CN=localhost", "-config", f.name], check=True, capture_output=True)

    def test_what_is_wrong_is_said(self):
        FakeDav.cards, FakeDav.moved, FakeDav.broken, FakeDav.seen = {"/books/a%20b/1.vcf": "EMAIL:anna@kunde.example"}, "", None, []
        topic, dav = self.serve(FakeTopic), self.serve(FakeDav)

        def fetch(host, **changes):
            return addressbook.fetch(config.Book(name="b", url=dav % host, user="anna", password="schlüssel", **changes))
        with mock.patch.multiple(FakeTopic, seen=[], status=200, raw=None):
            for call in (lambda: alarm.push(topic % "localhost", "Titel", "Text"), lambda: fetch("localhost"), lambda: fetch("127.0.0.1", ca_file=self.cert)):
                with self.assertRaises(ssl.SSLCertVerificationError) as caught:
                    call()
                self.assertIn("Zertifikat", engine.trouble(caught.exception))
            self.assertEqual((FakeTopic.seen, FakeDav.seen), ([], []))   # kein Passwort und kein Text an jemanden, der sich nicht ausweist
            with mock.patch.dict(os.environ, SSL_CERT_FILE=self.cert):
                alarm.push(topic % "localhost" + "thema", "Titel", "Text")
            self.assertEqual([(path, body) for path, _, body in FakeTopic.seen], [("/thema", "Text")])
            self.assertEqual(fetch("localhost", ca_file=self.cert), {"anna@kunde.example"})

    def test_names_the_missing_certificate(self):
        """Ohne den Pfad hieße es nur „No such file or directory“, und niemand wüsste, welche Datei"""
        with tempfile.TemporaryDirectory() as folder:
            junk = os.path.join(folder, "leer.pem")
            with open(junk, "w", encoding="utf-8") as f:
                f.write("kein Zertifikat")
            for path in (os.path.join(folder, "weg.pem"), junk, folder):
                account = config.Account(name="t", host="localhost", user="u", password="p", ca_file=path)
                for call in (lambda: imapbox.Mailbox(account), lambda: addressbook.Client(config.Book(name="b", url="https://localhost/", user="u", password="p", ca_file=path))):
                    with self.assertRaises(config.ConfigError) as caught:
                        call()
                    self.assertIn(path, engine.trouble(caught.exception))
            with mock.patch.dict(os.environ, HOME=os.path.dirname(self.cert)):
                config.trust("~/" + os.path.basename(self.cert))


class AddressbookTest(TempCase):
    def setUp(self):
        super().setUp()
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeDav)
        threading.Thread(target=self.server.serve_forever, args=(0.05,), daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        FakeDav.cards = {"/books/a%%20b/%d.vcf" % i: "BEGIN:VCARD\r\nFN:N%d\r\nEMAIL;TYPE=WORK:N%d@Kunde.example\r\nEND:VCARD" % (i, i)
                         for i in range(120)}
        FakeDav.moved, FakeDav.broken, FakeDav.seen = "", None, []
        self.url = "http://127.0.0.1:%d/" % self.server.server_port

    def book(self, **changes):
        return config.Book(**dict({"name": "b", "url": self.url, "user": "anna", "password": "schlüssel"}, **changes))

    def test_emails(self):
        card = ('BEGIN:VCARD\r\nitem1.EMAIL;type=INTERNET;type="a:b":Anna@Kunde.example\r\nEMAIL:mailto:b@x.example\r\n'
                "email;TYPE=home:lang-lang-lang@\r\n  weit.example\r\nNOTE:EMAIL:c@x.example\r\nEMAIL:\r\nEMAIL:kein name\r\nEND:VCARD")
        self.assertEqual(addressbook.emails(card.replace("\r\n  ", "\r\n ")),
                         {"anna@kunde.example", "b@x.example", "lang-lang-lang@weit.example"})
        self.assertEqual(addressbook.emails("X:1\nEMAIL;PREF=1:a@x.example\nEND:VCARD"), {"a@x.example"})

    def test_finds_the_book_and_reads_all_cards(self):
        found = {"n%d@kunde.example" % i for i in range(120)}
        for url in (self.url, self.url + "dav/anna/", self.url + "books/a%20b/"):
            self.assertEqual(addressbook.fetch(self.book(url=url)), found, url)
        self.assertEqual({command for command, _, _ in FakeDav.seen}, {"PROPFIND", "REPORT"})   # nur lesend

    def test_password_goes_nowhere_else_and_never_in_the_clear(self):
        client = addressbook.Client(self.book(url="https://dav.kunde.example/"))
        with mock.patch("http.client.HTTPConnection.connect", side_effect=AssertionError("nicht einmal verbinden")):
            for url in ("http://dav.kunde.example/", "https://fremd.example/", "ftp://dav.kunde.example/", "http://127.0.0.1/", "//dav.kunde.example/"):
                self.assertRaisesRegex(addressbook.BookError, "fremde oder unverschlüsselte", client.ask, "PROPFIND", url, "", "0")
            for url in ("https://dav.kunde.example/x", "https://andere.kunde.example/x"):
                self.assertRaisesRegex(AssertionError, "nicht einmal", client.ask, "PROPFIND", url, "", "0")

    def test_useless_address_from_the_server(self):
        real = addressbook.Client.ask

        def ask(client, method, url, *args):
            at, answers = real(client, method, url, *args)
            for _, props in answers:
                for prop in props.values():
                    for href in prop.iter("{DAV:}href"):
                        href.text = "http://[kaputt/"
            return at, answers
        store = self.store()
        with mock.patch.object(addressbook.Client, "ask", ask):
            self.assertEqual(addressbook.sync(store, self.book(), str), "Der Server nennt eine unbrauchbare Adresse.")
        self.assertEqual(store.books()["b"]["problem"], "Der Server nennt eine unbrauchbare Adresse.")

    def test_password_stays_with_its_server(self):
        other = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeDav)
        self.addCleanup(other.server_close)
        for place in ("http://localhost:%d/dav/" % other.server_port, "https://fremd.example/dav/", "http://127.0.0.1.fremd.example/",
                      "ftp://127.0.0.1/", "http://127.0.0.1:99999/"):
            FakeDav.moved, FakeDav.seen = place, []
            with self.assertRaises(addressbook.BookError):
                addressbook.fetch(self.book())
            self.assertEqual([path for _, path, _ in FakeDav.seen], ["/", "/.well-known/carddav"], place)
        for url in ("http://kunde.example/", "https://a@b.example/", "ftp://x.example/", "https://x.example/\u00e4", "x"):
            with self.assertRaises(config.ConfigError):
                config.check_book(self.book(url=url))
        config.check_book(self.book(url="https://nas.example:5001/carddav/a%20b/"))

    def test_nonsense_from_the_server(self):
        for nonsense in ("", "<a>", "kein XML", '<!DOCTYPE a [<!ENTITY b "c">]><a>&b;</a>', "<a/>"):
            FakeDav.broken = nonsense
            with self.assertRaises(addressbook.BookError):
                addressbook.fetch(self.book())
        FakeDav.broken = None
        with self.assertRaisesRegex(addressbook.BookError, "app-spezifisch"):
            addressbook.fetch(self.book(password="falsch"))

    def test_sync_keeps_the_last_good_state(self):
        db, book = self.store(), self.book()
        cfg = config.Config(books=[book])
        self.assertEqual(addressbook.due(cfg, db), [book])
        self.assertEqual(addressbook.sync(db, book), "")
        db.add_contacts(["n1@kunde.example", "sonst@wer.example"])
        self.assertEqual((db.is_contact("n7@kunde.example"), db.contact_count(), db.book_count("b")), (True, 121, 120))
        self.assertEqual(addressbook.due(cfg, db), [])
        FakeDav.cards = {}
        self.assertIn("leer", addressbook.sync(db, book))
        self.assertEqual((db.book_count("b"), addressbook.due(cfg, db)), (120, []))   # erst in einer Stunde wieder
        with self.assertNoLogs() if hasattr(self, "assertNoLogs") else contextlib.nullcontext():   # steht schon im Protokoll
            addressbook.sync(db, book)
        with mock.patch("time.time", return_value=time.time() + addressbook.RETRY_SECONDS + 9):
            self.assertEqual(addressbook.due(cfg, db), [book])
        FakeDav.cards = {"/books/a%20b/1.vcf": "EMAIL:neu@kunde.example"}
        self.assertEqual(addressbook.sync(db, book), "")
        for later, wanted in ((addressbook.RETRY_SECONDS + 9, []), (addressbook.SYNC_SECONDS + 9, [book])):
            with mock.patch("time.time", return_value=time.time() + later):
                self.assertEqual(addressbook.due(cfg, db), wanted)
        self.assertEqual((db.is_contact("neu@kunde.example"), db.is_contact("n7@kunde.example"), db.is_contact("n1@kunde.example")),
                         (True, False, True))
        elsewhere = self.book(user="otto")
        self.assertEqual(addressbook.due(config.Config(books=[elsewhere]), db), [elsewhere])
        self.assertTrue(addressbook.sync(db, elsewhere))   # anderes Buch unter altem Namen: Das alte gilt nicht mehr
        self.assertEqual((db.book_count("b"), db.books()["b"]["ok"]), (0, None))
        addressbook.due(config.Config(), db)
        self.assertEqual(db.books(), {})


class WebTest(TempCase):
    PASSWORD = "richtig-lang"

    def setUp(self):
        super().setUp()
        self.config = os.path.join(self.dir, "c.ini")
        self.write()
        self.db = self.store()
        self.service = service.Service(self.config, self.db)
        self.site = web.Site(self.service)
        mascot.save(self.db, {"name": "Dieter", "on": {}, "looks": []})   # sonst entschiede das Los
        server = web.Server(self.site, "127.0.0.1", 0)
        threading.Thread(target=server.serve_forever, args=(0.05,), daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.port, self.cookie = server.server_port, ""

    def write(self, password=PASSWORD, extra=""):
        with open(self.config, "w", encoding="utf-8") as f:
            f.write("[filter]\nactive = no\n%s[web]\nserious = no\npassword = %s\n[account:t]\nhost = localhost\nuser = u@y.example\n"
                    "password = geheim\n" % (extra, password))
        os.chmod(self.config, 0o600)

    def test_trouble_inside_is_no_silence(self):
        """Was auch immer schiefgeht: Der Browser bekommt eine Antwort, und die Einzelheiten stehen nur im Protokoll"""
        self.login()
        for e, status, said, broken in ((RuntimeError("innen /home/x"), 500, "Unerwarteter Fehler", False), (sqlite3.OperationalError("database or disk is full"), 507, "voll", False),
                                        (sqlite3.DatabaseError("database disk image is malformed"), 500, "Unerwarteter Fehler", True)):
            self.db.broken = False
            with mock.patch.object(self.site, "overview", side_effect=e), self.assertLogs("spamdizzle") as log:
                answer, body = self.ask("/api/overview")
            self.assertEqual((answer.status, self.db.broken), (status, broken), e)
            self.assertIn(said, body["error"])
            self.assertNotIn("innen", body["error"])
            self.assertTrue(log.output)
        self.db.broken = False
        for e, said in ((OSError(errno.ENOSPC, "No space left on device"), "voll"), (OSError(errno.EACCES, "Permission denied"), "Permission denied"), (sqlite3.OperationalError("disk I/O error"), "disk I/O error")):
            with mock.patch.object(transfer, "export", side_effect=e), self.assertLogs("spamdizzle"):
                answer, body = self.ask("/api/export")
            self.assertEqual(answer.status, 500)
            self.assertIn(said, body["error"])
        self.assertEqual(self.ask("/api/export")[0].status, 200)

    def test_the_game_can_be_switched_off(self):
        """Das Schild und der Weg hinein verschwinden, der Spielstand bleibt"""
        self.login()
        for game in (True, False):
            self.assertEqual(self.ask("/api/settings", {"game": game})[1]["general"]["game"], game)
            pages = [self.ask(page)[1].decode() for page in ("/", "/hilfe")]
            self.assertEqual(['class="gameless" data-name="Dieter"' in page for page in pages], [not game] * 2)
            self.assertEqual(self.site.cfg.web.game, game)
        self.assertEqual(self.ask("/api/overview")[1]["belly"], 0)

    def test_everything_a_page_loads_is_there(self):
        """Auch das Symbol für den Startbildschirm und was der Browser dafür noch wissen will"""
        self.login()
        build = self.ask("/api/overview")[1]["build"]   # daran merkt eine offene Seite, dass der Filter aktualisiert wurde
        self.assertEqual((len(build), web.Site(self.service).build), (20, build))
        for serious in False, True:
            self.assertEqual(self.ask("/api/settings", {"serious": serious})[0].status, 200)
            for page in ("/", "/hilfe"):
                links = re.findall(r'(?:href|src)="(/[^"#]*)"', self.ask(page)[1].decode())
                self.assertIn("/symbol.png", links)
                for link in links:
                    self.assertEqual(self.ask(link)[0].status, 200, link)
                answer, about = self.ask(next(link for link in links if link.endswith(".webmanifest")))
                self.assertIn("manifest-src 'self'", answer.getheader("Content-Security-Policy"))
                for icon in about["icons"]:
                    answer, image = self.ask(icon["src"])
                    self.assertEqual((icon["src"], answer.getheader("Content-Type"), image[:8]), ("/symbol.png", "image/png", b"\x89PNG\r\n\x1a\n"))

    def test_large_answers_are_packed(self):
        self.login()
        with self.site.store.transaction() as db:
            db.executemany("INSERT INTO verdicts(ts, account, sender, subject, label, score, reason) VALUES(?, 't', 'a@x.example', 'Hallo', 'spam', 0.95, 'gelernt')",
                           [(time.time(),)] * 200)
        for path, packed in (("/app.css", True), ("/en.json", True), ("/", True), ("/api/dots", True), ("/api/mails", False), ("/barlow-400.woff2", False),
                             ("/dieter.png", False)):
            (plain, body), (answer, small) = self.ask(path), self.ask(path, headers={"Accept-Encoding": "gzip, deflate"})
            self.assertEqual((plain.getheader("Content-Encoding"), answer.getheader("Content-Encoding"), small), (None, "gzip" if packed else None, body), path)
            self.assertEqual(int(answer.getheader("Content-Length")) < int(plain.getheader("Content-Length")) * 0.6, packed, path)

    def ask(self, path, data=None, kind="application/json", headers=()):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        headers = dict(headers, Cookie=self.cookie)
        if data is not None:
            headers["Content-Type"] = kind
            data = data if isinstance(data, bytes) else json.dumps(data).encode()
        connection.request("GET" if data is None else "POST", path, data, headers)
        answer = connection.getresponse()
        body = answer.read()
        connection.close()
        if answer.getheader("Content-Encoding") == "gzip":
            body = gzip.decompress(body)
        return answer, json.loads(body.decode()) if "json" in answer.getheader("Content-Type", "") else body

    def login(self):
        answer, _ = self.ask("/api/login", {"password": self.PASSWORD})
        self.assertEqual(answer.status, 200)
        self.cookie = answer.getheader("Set-Cookie").partition(";")[0]
        return answer

    def reload(self):
        """Wie der laufende Dienst: Erst beim zweiten Hinsehen gilt die Datei als fertig gespeichert."""
        return [self.service.watch.changed() for _ in range(2)][1]

    def account(self):
        return config.load(self.config).accounts[0]

    def judge(self, label, score, sender="a@x.example", subject="Betreff", key="k", action="behalten", clues=()):
        self.db.add_verdicts("t", [engine.Judged(1, key, "", (), sender, subject,
                                                 engine.Verdict(label, score, "gelernt", list(clues)))], action)
        return self.db.verdicts(1)[0][0]

    def test_sniffing_a_mail(self):
        """Eine eingeworfene Mail wird beurteilt, aber nicht behalten"""
        path, kind, raw = "/api/sniff?account=t", "message/rfc822", mail("spam", 500)
        self.assertEqual(self.ask(path, raw, kind)[0].status, 401)
        self.login()
        self.assertEqual(self.ask(path, raw, kind)[0].status, 409)   # noch nichts gelernt
        self.db.learn_all([("%s%d" % (label, i), tokens(mail(label, i)), label) for label in ("spam", "ham") for i in range(210)])
        self.db.add_wanted("t", ["ham%d" % i for i in range(210)])
        self.db.renew_model()
        before = self.db.totals()
        for label, body in (("spam", raw), ("ham", mail("ham", 500)), ("spam", b"\n\n" + raw), ("spam", b"%d\n" % len(raw) + raw + b"<?xml version=...")):
            answer, found = self.ask(path, body, kind)
            self.assertEqual((answer.status, found["label"], found["account"]), (200, label, "t"))
            self.assertTrue(found["clues"] and found["sender"] and found["subject"])
        self.assertEqual((self.db.totals(), self.db.verdicts()), (before, []))
        for body in (b"", b"nur Text", b"\x00\xff" * 50, b"Gruss: an alle\n\nText"):
            self.assertEqual(self.ask(path, body, kind)[0].status, 400)
        self.assertEqual(self.ask("/api/sniff?account=gibtsnicht", raw, kind)[0].status, 404)
        for start, status in ((b"From: a@x.example\n\n", 200), (b"Subject: casino\n\n", 200), (b"To: a@x.example\n\n", 400)):   # eins von beiden reicht
            self.assertEqual(self.ask(path, start + b"casino bonus", kind)[0].status, status, start)
        self.assertEqual(self.ask(path, raw + b"x" * 150_000, kind)[0].status, 200)
        self.assertEqual(self.ask(path, raw + b"x" * 3_000_000, kind)[0].status, 413)
        self.assertEqual(self.ask(path, raw, "text/plain")[0].status, 415)   # das könnte eine fremde Seite schicken
        self.assertEqual(self.ask("/api/mails/1", raw, kind)[0].status, 415)

    def test_alarm(self):
        self.assertEqual(self.ask("/api/alert", {"alert": "t"})[0].status, 401)
        self.login()
        sent = []
        self.service.workers = [FakeWorker("t")]
        with mock.patch.object(alarm, "put", lambda account, title, *_: sent.append((account.name, title))):
            answer, found = self.ask("/api/alert", {"alert": "t"})
            self.assertEqual((answer.status, found["to"], sent), (200, "t", [("t", "Dieter übt Alarm")]))
            for wrong in ("", "gibt es nicht", "http://fremd.example/x", 5, None):
                self.assertEqual(self.ask("/api/alert", {"alert": wrong})[0].status, 400, wrong)
        with mock.patch.object(alarm, "put", side_effect=ConnectionRefusedError(61, "x")):
            answer, found = self.ask("/api/alert", {"alert": "t"})
            self.assertEqual((answer.status, "nimmt auf diesem Port" in found["error"]), (502, True))
        self.assertEqual(config.load(self.config).alert, "")   # eine Probe speichert nichts
        self.assertEqual(self.ask("/api/settings", {"alert": "http://fremd.example/x"})[0].status, 400)
        self.assertEqual(self.ask("/api/settings", {"alert": "t"})[1]["general"]["alert"], "t")
        self.assertEqual(self.ask("/api/settings", {"alert": "t"})[0].status, 200)
        self.reload()
        answer, _ = self.ask("/api/accounts/delete", {"name": "t"})
        self.assertEqual((answer.status, config.load(self.config).alert), (200, ""))

    def test_logout_clears_the_cookie(self):
        self.login()
        self.assertRegex(self.ask("/api/password", {"old": self.PASSWORD, "new": self.PASSWORD})[0].getheader("Set-Cookie"), r"Max-Age=[1-9]")
        cookie = self.ask("/api/logout", {})[0].getheader("Set-Cookie")
        self.assertTrue(cookie.startswith("spamdizzle=; Max-Age=0;"), cookie)

    def test_nothing_without_password(self):
        paths = ("/api/overview", "/api/dots", "/api/mails", "/api/mails/1", "/api/settings", "/api/gibt-es-nicht")
        posts = (("/api/settings", {"active": True}), ("/api/mails/1", {"spam": True}), ("/api/mails/1/sender", {"list": "allow"}),
                 ("/api/accounts", {"name": "t", "active": False}), ("/api/accounts/check", {"name": "t"}),
                 ("/api/accounts/delete", {"name": "t"}), ("/api/password", {"old": self.PASSWORD, "new": "x" * 9}),
                 ("/api/logout", {}))
        before = config.load(self.config)
        with mock.patch.object(web.time, "sleep") as sleep:
            self.assertEqual(self.ask("/api/login", {"password": "falsch-falsch"})[0].status, 403)
            self.assertEqual(self.ask("/api/login", {"password": ["x"]})[0].status, 403)
            self.assertEqual(self.ask("/api/login", {})[0].status, 403)
        self.assertEqual(sleep.call_count, 3)   # Raten kostet Zeit
        future = "%d." % (time.time() + 1000)
        self.login()
        good = self.cookie
        for bad in ("", "spamdizzle=", "spamdizzle=" + future + "0" * 64, "spamdizzle=%s" % good.partition(".")[2],
                    good[:-1] + ("0" if good[-1] != "0" else "1"), "spamdizzle=9" + good.partition("=")[2]):
            self.cookie = bad
            for path in paths:
                self.assertEqual(self.ask(path)[0].status, 401, (bad, path))
            for path, data in posts:
                self.assertEqual(self.ask(path, data)[0].status, 401, (bad, path))
        self.assertEqual(config.load(self.config), before)
        self.cookie = good
        self.assertEqual(self.ask("/api/overview")[0].status, 200)
        with mock.patch.object(web.time, "time", lambda: time.monotonic() + 1e10):   # abgelaufen
            self.assertEqual(self.ask("/api/overview")[0].status, 401)

    def test_new_password_ends_sessions(self):
        self.login()
        self.write(password="ganz-anders")
        self.assertTrue(self.reload())
        self.assertEqual(self.ask("/api/overview")[0].status, 401)
        self.write(password="")
        self.assertTrue(self.reload())
        with mock.patch.object(web.time, "sleep"):
            self.assertEqual(self.ask("/api/login", {"password": ""})[0].status, 403)

    def test_cookie_and_headers(self):
        cookie = self.login().getheader("Set-Cookie")
        for part in ("HttpOnly", "SameSite=Strict", "Path=/"):
            self.assertIn(part, cookie)
        self.assertNotIn("Secure", cookie)
        secure = self.ask("/api/login", {"password": self.PASSWORD}, headers={"X-Forwarded-Proto": "https"})[0]
        self.assertIn("; Secure", secure.getheader("Set-Cookie"))
        for path in ("/", "/app.js", "/api/overview", "/gibt-es-nicht"):
            answer, _ = self.ask(path)
            self.assertIn("default-src 'none'", answer.getheader("Content-Security-Policy"))
            self.assertNotIn("unsafe", answer.getheader("Content-Security-Policy"))
            self.assertEqual(answer.getheader("X-Content-Type-Options"), "nosniff")
        self.assertEqual(self.ask("/api/overview")[0].getheader("Cache-Control"), "no-store")

    def test_other_sites_cannot_send_anything(self):
        """Ein Formular auf einer fremden Seite kann nur diese drei Typen schicken."""
        self.login()
        for kind in ("text/plain", "application/x-www-form-urlencoded", "multipart/form-data"):
            self.assertEqual(self.ask("/api/settings", b'{"active": true}', kind)[0].status, 415)
        for bad in (b"[1]", b"{", b"\xff", b'{"active": 1}', b'{"active": "true"}'):
            self.assertEqual(self.ask("/api/settings", bad)[0].status, 400)
        self.assertEqual(self.ask("/api/settings", b" " * 20000)[0].status, 413)
        for body in (b"", b"[]", b"{", b"\xff", b"[" * 9000):
            self.assertEqual(self.ask("/api/settings", body)[0].status, 400, body[:9])
        self.assertFalse(config.load(self.config).active)

    def test_static_files(self):
        answer, page = self.ask("/")
        self.assertEqual((answer.status, answer.getheader("Content-Type")), (200, "text/html; charset=utf-8"))
        for path in re.findall(r'(?:href|src)="([^"#]+)"', page.decode()):
            self.assertEqual(self.ask(path)[0].status, 401 if path.startswith("/api/") else 200, path)
        self.assertEqual(self.ask("/", headers={"If-None-Match": answer.getheader("ETag")})[0].status, 304)
        for path in ("/../config.py", "/%2e%2e/config.py", "/static/app.js", "/barlow-OFL.txt", "/web.py"):
            self.assertEqual(self.ask(path)[0].status, 404, path)
        text = "".join(body.decode() for kind, body, _ in list(self.site.files.values()) if not kind.startswith(("font", "image/png")))
        text += "".join(self.site.page(name, code, serious).decode() for name in web.PAGES for code in language.LANGUAGES for serious in (False, True))
        self.assertNotRegex(text, r"innerHTML *=[^=]|outerHTML|insertAdjacentHTML|document\.write|\beval\b")   # fremde Betreffzeilen
        self.assertNotRegex(text, r"\b(local|session)Storage\b|indexedDB")   # die Datenschutzseite sagt: nur das Cookie
        self.assertNotRegex(text, r"\btone\((?!funny, plain)[^\"]")   # zweimal übersetzt, und ein Postfach namens Dieter hieße wie das Maskottchen
        for harmless in ("http://www.w3.org/2000/svg", "https://ntfy.sh/spamdizzle-", "https://ntfy.example/"):   # ein Name, ein Vorschlag im Eingabefeld, ein Beispiel
            text = text.replace(harmless, "")
        self.assertNotRegex(text, r"https?://\w")   # nichts aus dem Netz

    def test_pages_for_everyone(self):
        """Hilfe, Datenschutz und Impressum gibt es ohne Anmeldung, in beiden Fassungen, und kein Verweis führt ins Leere"""
        for serious in (False, True):
            self.service.cfg.web.serious = serious
            for path in ("/", "/hilfe", "/datenschutz", "/impressum"):
                answer, page = self.ask(path)
                text = page.decode()
                self.assertEqual((answer.status, answer.getheader("Content-Type")), (200, "text/html; charset=utf-8"), path)
                self.assertNotRegex(text, r"\{\{|\}\}|<!--| style=|<script>", path)
                self.assertEqual(("Dieter" in text, 'id="dieter"' in text), (not serious or path == "/" and "Dieter" in text, not serious), path)
                ids = re.findall(r'\bid="([^"]+)"', text)
                self.assertEqual(len(ids), len(set(ids)), path)
                for target in re.findall(r'href="([^"]+)"', text):
                    page_, _, anchor = target.partition("#")
                    if anchor and page_ in ("", path) and path != "/":
                        self.assertIn(anchor, ids, path)
                    elif page_ and not page_.startswith(("mailto:", "/api/")):
                        self.assertEqual(self.ask(page_)[0].status, 200, target)
        self.assertIn("§ 5", self.ask("/impressum")[1].decode())
        with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "LICENSE"), encoding="utf-8") as f:
            self.assertIn(f.read().strip(), self.ask("/impressum")[1].decode())

    def test_imprint(self):
        self.login()
        answer, settings = self.ask("/api/settings", {"imprint": "Erika <b>Muster</b>\r\nWeg 1 | Hof\n\n12345 Ort\nerika@muster.example"})
        self.assertEqual((answer.status, settings["general"]["imprint"]), (200, "Erika <b>Muster</b>\nWeg 1 / Hof\n\n12345 Ort\nerika@muster.example"))
        page = self.ask("/impressum")[1].decode()
        self.assertIn('Erika &lt;b&gt;Muster&lt;/b&gt;<br>\nWeg 1 / Hof<br>\n<br>\n12345 Ort<br>\n<a href="mailto:erika@muster.example">', page)
        self.assertNotIn("§ 5", page)

    def test_colors(self):
        self.assertEqual(self.ask("/farbe.css")[1], b"")
        self.login()
        for bad in ({"color": "rot"}, {"color": "#12345"}, {"color": "#1f5a43; } body { display: none"}, {"theme": "bunt"}, {"color": 5}):
            self.assertEqual(self.ask("/api/settings", bad)[0].status, 400, bad)
        self.assertEqual(self.ask("/farbe.css?color=%23zz&theme=dark")[1], b"")
        trial = self.ask("/farbe.css?color=%231f5a43&theme=auto")[1].decode()
        self.assertIn("prefers-color-scheme: dark", trial)
        self.assertEqual(self.ask("/farbe.css")[1], b"")   # nur zur Probe
        settings = self.ask("/api/settings", {"color": "#1F5A43", "theme": "dark"})[1]
        self.assertEqual((settings["general"]["color"], settings["general"]["theme"]), ("#1f5a43", "dark"))
        paint = self.ask("/farbe.css")[1].decode()
        self.assertIn("color-scheme: dark;", paint)
        self.assertNotIn("@media", paint)
        self.assertNotEqual(paint, trial)
        self.ask("/api/settings", {"color": "", "theme": "light"})
        self.assertIn("--band: #ffb1bd;", self.ask("/farbe.css")[1].decode())   # die eingebauten Farben, nur eben immer hell

    def test_every_color_stays_readable(self):
        for serious in (False, True):
            plain = self.site.colors[serious]
            for color in ("#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#00ffff", "#ff00ff", "#808080", "#f0cf4a", "#26bf9f"):
                for part in palette._shades(color, serious):
                    values = {k: "#ffffff" if v == "#fff" else v for k, v in dict(plain[0], **part).items()}
                    for text, ground in (("ink", "plane"), ("ink", "paper"), ("ink", "picked"), ("ink-2", "plane"), ("ink-2", "paper"),
                                         ("on-solid", "solid"), ("band-ink", "band"), ("band-ink-2", "band")):
                        self.assertGreaterEqual(palette.contrast(values[text], values[ground]), 4.5, (serious, color, text, ground))

    def test_a_colour_becomes_a_whole_coat_of_paint(self):
        light = lambda color: palette._to_oklch(color)[0]
        for serious in (False, True):
            plain = self.site.colors[serious]
            for color in ("#26bf9f", "#f0cf4a", "#808080"):
                day, night = palette._shades(color, serious)
                for ground in ("plane", "paper", "hover", "picked"):
                    self.assertGreater(light(dict(plain[0], **day)[ground]), .85, (color, ground))
                    self.assertLess(light(night[ground]), .45, (color, ground))
                self.assertGreaterEqual(palette.contrast(day["field"], "#ffffff"), 3)
                self.assertGreaterEqual(palette.contrast(night["field"], night["paper"]), 3)
                sheet = {theme: palette.stylesheet(plain, color, theme, serious) for theme in palette.THEMES}
                self.assertIn("--plane: %s;" % day["plane"], sheet["light"])
                self.assertIn("--plane: %s;" % night["plane"], sheet["dark"])
                self.assertNotIn("@media", sheet["light"] + sheet["dark"])
                before, after = sheet["auto"].split("@media")
                self.assertTrue(day["plane"] in before and night["plane"] in after)
            self.assertEqual(palette.stylesheet(plain, "", "auto", serious), "")
            self.assertIn("color-scheme: dark", palette.stylesheet(plain, "", "dark", serious))
        self.assertNotEqual(*(palette._shades(color, False)[0]["label"] for color in ("#f0cf4a", "#26bf9f")))   # Senf auf Senf
        for color in ("#000000", "#ffffff", "#808080", "#d0205a"):   # hin und zurück bleibt die Farbe dieselbe
            back = palette._hex(*palette._to_oklch(color))
            self.assertTrue(all(abs(int(color[i:i + 2], 16) - int(back[i:i + 2], 16)) <= 1 for i in (1, 3, 5)), (color, back))

    def test_pages_do_not_restyle_each_other(self):
        """game.css bleibt nach dem Spielen geladen, und dieter.css gilt überall: Gleiche Klassennamen verbögen andere Seiten"""
        static = pathlib.Path(web.STATIC)
        source = {f.name: f.read_text("utf-8") for f in static.iterdir() if f.suffix in (".js", ".css") or f.name == "index.html"}

        def styled(name):   # Klassen, die für sich allein eine Regel haben oder eine anführen
            rules = re.findall(r"([^{};]+)\{", re.sub(r"/\*.*?\*/", "", source[name], flags=re.S))
            return {m.group(1) for rule in rules for part in rule.split(",") for m in [re.match(r"\s*\.([\w-]+)(?=$|[\s:])", part)] if m}

        def used(names):
            text = "".join(source[name] for name in names)
            quoted = re.findall(r'class(?:Name: |=|List\.\w+\()\\?"([^"]+)"', text) + re.findall(r'className: [^",}]+\? "([^"]+)" : "([^"]+)"', text)
            return {word for part in quoted for word in " ".join([part] if isinstance(part, str) else part).split()}
        game = {"game.js", "fair.js", "story.js", "micro.js", "micro-post.js", "micro-office.js", "micro-belly.js", "micro-boss.js", "pantry.js", "feats.js", "match.js", "noise.js", "shell.js", "atlas.js", "pen.js", "sea.js", "town.js", "guts.js",
                "mash.js", "chapters.js", "choice.js", "arcade.js", "gala.js", "art.js", "canteen.js", "dish.js", "granny.js", "cannon.js", "cannon-view.js", "clicker.js", "clicker-view.js", "clicker-firms.js", "clicker-crowd.js", "belt.js", "belt-mails.js", "belt-view.js"}
        own = {"wardrobe.js", "medals.js"}
        rest = {name for name in source if not name.endswith(".css")} - game - own
        self.assertGreater(min(len(used(game)), len(used(own)), len(used(rest)), len(styled("game.css")), len(styled("dieter.css"))), 20)
        self.assertEqual(styled("game.css") & (used(own | rest) | styled("app.css") | styled("dieter.css")), {"game"})   # steht in index.html
        self.assertEqual((styled("app.css") | styled("dieter.css")) & used(own) & used(rest),
                         {"actions", "confirm", "dress", "help", "plain", "solid", "verdict"})   # gemeinsame Bausteine

    def test_every_id_exists_once(self):
        """Gibt es eine id zweimal, trifft $() das falsche Element, und eine Meldung landet auf einer anderen Seite"""
        static, seen = pathlib.Path(web.STATIC), {}
        for file in [static / "index.html", *sorted(static.glob("*.js"))]:
            ids = re.findall(r'\bid(?:="|: ")([\w-]+)"', file.read_text("utf-8"))
            for name in ids if file.suffix == ".html" else set(ids):
                seen.setdefault(name, []).append(file.name)
        self.assertGreater(len(seen), 80)
        self.assertEqual({name: files for name, files in seen.items() if len(files) > 1}, {})

    def test_serious_mode(self):
        funny, plain = (self.site.page("index", "de", serious).replace(web.NAME, b"Dieter").decode() for serious in (False, True))
        self.assertNotRegex(funny + plain, r"\{\{|\}\}")
        self.assertIn("dieter.css", funny)
        self.assertNotRegex(plain, r"(?i)dieter|dose|schnupper|fressen")
        ids = [set(re.findall(r'\bid="(?!d1[a-z]")([^"]+)"', page)) for page in (funny, plain)]   # d1b und so weiter gehören zur Zeichnung
        self.assertEqual((ids[0] - ids[1], ids[1] - ids[0]),
                         ({"door", "dieter", "say", "poke", "beware", "view-umkleide", "view-medaillen", "view-spiel", "facts-box", "facts-per", "facts", "m-ham", "m-unsure", "m-spam", "year"}, {"learned"}))
        self.assertEqual(self.ask("/")[1].decode(), funny)
        self.login()
        tag = self.ask("/")[0].getheader("ETag")
        answer, settings = self.ask("/api/settings", {"serious": True, "ham_days": 5})
        self.assertEqual((answer.status, settings["general"]["serious"], settings["general"]["ham_days"]), (200, True, 5))
        cfg = config.load(self.config)
        self.assertEqual((cfg.web.serious, cfg.ham_days, cfg.web.password), (True, 5, self.PASSWORD))
        answer, page = self.ask("/", headers={"If-None-Match": tag})
        self.assertEqual((answer.status, page.decode()), (200, plain))
        self.assertEqual(self.ask("/api/settings", {"serious": "ja"})[0].status, 400)
        self.assertFalse(self.ask("/api/settings", {"serious": False})[1]["general"]["serious"])

    def test_a_rejected_login_asks_for_the_password(self):
        """„Versucht es von selbst weiter“ wäre dort der falsche Rat"""
        refused = str(imapbox.LoginError("Anmeldung abgelehnt. Stimmen Benutzer und Passwort? (nein)"))
        for problem, locked in ((refused, True), ("Der Server gibt gerade keine Mails heraus", False), ("", False)):
            with mock.patch.object(self.service, "worker", return_value=mock.Mock(problem=problem, healthy=not problem, flood=None)):
                self.assertEqual([(one["problem"], one["locked"]) for one in self.site.overview()["accounts"]], [(problem, locked)])
        with open(os.path.join(os.path.dirname(imapbox.__file__), "imapbox.py"), encoding="utf-8") as source:
            self.assertIn('LoginError("' + refused[:20], source.read())

    def test_the_page_knows_how_long_the_log_reaches(self):
        for name, pattern in (("mails.js", r"DAYS = (\d+);"), ("index.html", r"aus den letzten (\d+) Tagen")):
            with open(os.path.join(os.path.dirname(web.__file__), "static", name), encoding="utf-8") as page:
                self.assertEqual([int(days) * 86400 for days in re.findall(pattern, page.read())], [store.JOURNAL_SECONDS], name)

    def test_only_missing_details_count_as_hidden(self):
        """Ohne Betreff oder ohne Absender ist noch nicht verschwiegen"""
        for sender, subject, hushed in (("a@x.example", "", False), ("", "Hallo", False), ("", "", True)):
            self.db.add_verdicts("t", [engine.Judged(1, "k" + subject, "", (), sender, subject, engine.Verdict("ham", 0.1, "gelernt", []))], "behalten")
            self.assertEqual(self.site.mails({})[0]["hushed"], hushed)

    def test_medals_outlast_the_serious_mode(self):
        """Hin und her schalten nimmt niemandem etwas weg, und gezählt wird in beiden Ansichten"""
        self.login()
        self.db.note_tally("", ["eaten"], 99)
        self.db.note_tally("t", ["eaten"], 10)
        for who, name in (("", "Hildegard"), ("t", "Kai")):
            for step in ({"cheered": ["butcher", "rocker"]}, {"name": name}, {"on": {"hat": "chef#ffffff"}}, {"keep": "Koch", "look": {"hat": "chef#ffffff"}}):
                self.site.dress(step, who)
        have = lambda: [(self.site.medals(who), self.site.wardrobe(who)) for who in ("", "t")]
        before = have()
        self.assertEqual([[row[0] for row in medals if row[4]] for medals, _ in before], [["butcher", "rocker"]] * 2)
        for serious in (True, False, True):
            self.assertEqual(self.ask("/api/settings", {"serious": serious})[0].status, 200)
            self.assertEqual((have(), self.site.overview()["medals"]), (before, [] if serious else before[0][0]))
        self.db.add_verdicts("t", [engine.Judged(1, "k", "", (), "a@x.example", "x", engine.Verdict("spam", 1.0, "gelernt", []))], "verschoben")
        self.ask("/api/settings", {"serious": False})
        punk = next(row for row in self.site.overview()["medals"] if row[0] == "punk")
        self.assertEqual(punk, ["punk", "eaten", 100, 100, 0])   # erreicht und noch nicht gefeiert

    def test_game(self):
        """Jeder Zugang hat seinen eigenen Spielstand. Gemerkt wird nur, was die Form hat, und nur, was dazugehört"""
        stand = dict(level=7, stars="321303", mails=[0, 23, 5, 5], spells={"search": 2, "idle": 0}, sound=True, music=False, ways=[6, 0, 0, 0], told=[4, 0, 0, 0, 0], fails=[2, 0, 0, 0], endless=[0, 0, 0, 0], chapter=0, moves=99, counted=1234, spent=999999, day=20812, streak=3, plain=True, seen=6, wins=4, pig=30, wheel=20812, season=24323, meat=49, gold=True, lore=[0, 5], poems=[2, 7, 12, 40, 55], dish=[20812, 2, 5400, 3, 1], firm={"v": 1, "sum": 2.5e9, "have": [1, 2], "runs": 2}, best=[[12340, 7, 20812], [9000, 3, 20800]], open=False, who="", rev=0)
        kept = dict(stand, mails=[0, 5, 23], rev=1, tin=0, tins=[[7, 12, 20812, 3, 2, 3, stand["best"][0][0], stand["ways"], stand["endless"], 2, 1, 2], None, None])
        self.assertEqual([self.ask("/api/game")[0].status, self.ask("/api/game", stand)[0].status], [401, 401])
        self.login()
        self.assertEqual(self.ask("/api/game")[1], {"who": "", "open": False, "tin": 0, "tins": [None] * 3})
        self.assertEqual((self.ask("/api/game", dict(stand, fremd="x" * 1000))[1], self.ask("/api/game")[1]), ({"rev": 1}, kept))
        for late in (stand, dict(stand, rev=2), dict(stand, rev="1"), dict(stand, rev=1, who="t"), dict(stand, rev=1, who=None)):   # von einem anderen Gerät überholt oder für einen anderen Zugang
            self.assertEqual(self.ask("/api/game", late)[0].status, 409, late)
        for key, values in {"level": (0, 6, 8, 1000, "7", True, None, 1.5), "stars": ("4", "3" * 121, "3\n", 3, None), "mails": ([100], [-1], ["1"], [True], {"0": 1}, [0] * 100, None), "sound": (1, None), "music": ("",),
                            "spells": ({"SEARCH": 1}, {"a" * 11: 1}, {"idle": 100}, {"idle": -1}, {"idle": True}, {"idle": [1]}, {"<b>": 1}, {chr(97 + i): 1 for i in range(20)}, [], None),
                            **{key: (None, 2, [0] * 3, [0] * 6, [-1, 0, 0, 0, 0][:size], [1000, 0, 0, 0, 0][:size], [True, 0, 0, 0, 0][:size]) for key, size in (("ways", 4), ("told", 5), ("fails", 4), ("endless", 4))},
                            "firm": ([], {"v": 1}, {"v": 1, "sum": float("inf")}, {"v": 1, "sum": float("nan")}, {"v": 1, "sum": 1, "x": "y"}), "chapter": (3, 4, -2, None, "1", True, 1.5), "moves": (100, "5"), "counted": (-1, 10 ** 10), "spent": (10 ** 16, .5), "day": (-1, 10 ** 7, "2026-12-25"), "streak": (10 ** 4, None), "seen": (1000, -1, None), "plain": (0, None), "wins": (1000, None), "pig": (-1, 100), "wheel": ("", 10 ** 7), "season": (-1, 10 ** 6), "meat": (10 ** 4, 1.5), "gold": (1, None), "lore": ([100], [-1], ["1"], [0] * 100, None), "poems": ([100], [True], None), "dish": ([-1], [10 ** 7 + 1], [True], [0] * 13, None, "1"),
                            "best": (None, {}, [[1, 1, 1]] * 11, [[1, 1]], [[10 ** 8, 1, 1]], [[1, 1000, 1]], [[1, 121, 1]], [[1, 0, 1]], [["1", 1, 1]], [None], [[1, True, 1]], [[1, 1, 1, 1]])}.items():
            for value in values:
                self.assertEqual(self.ask("/api/game", dict(stand, **{key: value}))[0].status, 400, (key, value))
        self.assertEqual(self.ask("/api/game", [])[0].status, 400)
        self.assertEqual((self.ask("/api/game")[1], self.site.play(dict(stand, level=2, ways=[1, 0, 0, 0], who="t"), "t"), mascot.game(self.db, "t")["level"], mascot.game(self.db, "büro")), (kept, {"rev": 1}, 2, {}))
        old = {key: one for key, one in stand.items() if key not in ("plain", "seen", "wins", "pig", "wheel", "season", "meat", "gold", "lore", "poems", "dish", "firm")}   # eine Seite von vor der Aktualisierung löscht nichts, was sie nicht kennt
        self.assertEqual((self.site.play(dict(old, level=2, ways=[1, 0, 0, 0], who="t", rev=1), "t"), *(mascot.game(self.db, "t")[key] for key in ("seen", "plain", "pig", "gold", "lore", "firm"))), ({"rev": 2}, 6, True, 30, True, [0, 5], stand["firm"]))
        self.site.play({"open": True, "who": "t"}, "t")   # vergleichen kann sich nur, wer selbst mitmacht, und nur, wer einen Zugang hat
        self.assertNotIn("table", self.ask("/api/game")[1])
        self.ask("/api/game", dict(stand, open=True, best=[], rev=1))
        self.assertNotIn("table", self.ask("/api/game")[1])   # so entschied es früher jeder Spielstand für sich
        for wrong in ({"open": 1}, {"open": None}, {"open": True, "pick": 0}, {"pick": 0, "drop": 0}, {}):
            self.assertEqual(self.ask("/api/game", dict(wrong, who=""))[0].status, 400, wrong)
        self.assertFalse(self.ask("/api/game", {"open": True, "who": "t"})[1]["open"])   # für jemand anderen gemeint
        self.assertTrue(self.ask("/api/game", {"open": True, "who": ""})[1]["open"])
        self.assertEqual(self.ask("/api/game")[1]["table"], [["Dieter", 0, 7, 12, True]])
        self.site.cfg.accounts[0].web_password = "nur fuer t"
        mascot.save(self.db, {"name": "Helga", "on": {}, "looks": []}, "t")
        self.assertEqual((self.site.game()["table"], self.site.game("t")["table"]), ([["Helga", 12340, 2, 12, False], ["Dieter", 0, 7, 12, True]], [["Helga", 12340, 2, 12, True], ["Dieter", 0, 7, 12, False]]))
        self.site.cfg.accounts[0].web_password = ""
        self.assertEqual(self.ask("/api/game", dict(stand, rev=2))[1], {"rev": 3})
        self.db.settle("t", "jemand anderes")   # neuer Besitzer, neues Spiel
        self.db.settle("t", "und noch jemand")
        self.assertEqual((mascot.game(self.db, "t"), dict(mascot.game(self.db), who="", open=False, tin=0, tins=kept["tins"])), ({}, dict(kept, rev=3)))
        self.assertEqual((self.ask("/api/game", dict(stand, rev=3, firm={"v": 1, "sum": 1, "runs": [3]}))[1], self.ask("/api/game")[1]["tins"][0][-1]), ({"rev": 4}, 0))   # Unsinn im Betrieb hält die Übersicht nicht auf
        self.assertFalse(self.site.game("t")["open"])

    def test_a_page_recognises_its_own_save(self):
        """Geht die Antwort auf ein Speichern verloren, sieht die Seite an ihrer Kennung, dass es trotzdem ankam"""
        stand = dict(level=1, stars="", mails=[], spells={}, sound=True, music=False, moves=9, counted=5, spent=0, day=20812, streak=1, best=[], who="")
        self.assertNotIn("marks", (self.site.play(dict(stand, rev=0)), self.site.game())[1])
        for n in range(1, 21):
            self.site.play(dict(stand, rev=n, mark=n * 7))
        self.assertEqual(self.site.game()["marks"], [n * 7 for n in range(9, 21)])   # die letzten zwölf
        self.site.play(dict(stand, rev=21))   # eine Seite von vor der Aktualisierung hat keine und nimmt keine weg
        self.assertEqual(len(self.site.game()["marks"]), 12)
        for wrong in (-1, 10 ** 10, "1", None, True, 1.5, [1]):
            with self.assertRaises(web.Problem, msg=wrong) as problem:
                self.site.play(dict(stand, rev=22, mark=wrong))
            self.assertEqual(problem.exception.status, 400)

    def test_a_save_from_before_the_chapters(self):
        """Aus der einen langen Reihe von früher wird das erste Kapitel"""
        old = dict(level=40, stars="321" * 13, fails=2, best=[[9000, 38, 20812]], day=20812, mails=[], lore=[])
        for before, after in ((old, dict(level=37, stars="321" * 12, fails=[2, 0, 0, 0], best=[[9000, 36, 20812]], ways=[36, 0, 0, 0], endless=[3, 0, 0, 0], told=[0] * 5, chapter=0)),
                              (dict(old, level=1, stars="", fails=0, best=[]), dict(level=1, stars="", fails=[0] * 4, best=[], ways=[0] * 4, endless=[0] * 4, told=[0] * 5, chapter=-1))):
            self.db.set("game:", json.dumps(before))
            self.assertEqual(mascot.game(self.db), dict(before, **after))
        self.assertEqual(self.site.game()["tins"][0], (1, 0, 20812, 0, 0, 0, 0, [0] * 4, [0] * 4, 0, 0, 0))
        # Beim Umzug steht noch eine Seite offen und speichert, wie sie es kennt
        page = dict(old, spells={}, sound=True, music=False, moves=9, counted=5, spent=0, streak=1, open=False, who="", rev=0)
        self.assertEqual((self.site.play(page), mascot.game(self.db)["ways"], mascot.game(self.db)["moves"]), ({"rev": 1}, [36, 0, 0, 0], 9))
        for wrong in ({"level": "x"}, {"best": 7}, {"best": [[1]]}, {"stars": None}, {"fails": []}):
            with self.assertRaises(web.Problem, msg=wrong) as problem:
                self.site.play(dict(page, rev=1, **wrong))
            self.assertEqual(problem.exception.status, 400)

    def test_a_broken_save_harms_only_the_game(self):
        """Steht in der Datenbank Unsinn, ist die Dose leer. Übersicht und Spiel gehen trotzdem auf."""
        self.login()
        for broken in ("kaputt", '"x"', "7", "[]", "null", '{"level": "x"}', '{"best": 7}', '{"stars": 5}'):
            for tin in mascot.TINS:
                self.db.set(tin, broken)
            self.assertEqual([self.ask("/api/overview")[0].status, self.ask("/api/game")[1]["tins"]], [200, [None] * 3], broken)

    def test_three_saved_games(self):
        """Drei Dosen pro Zugang, jede für sich. Verglichen wird das Beste aus allen dreien"""
        stand = lambda **more: dict(dict(level=7, stars="321303", mails=[], spells={}, sound=True, music=False, ways=[6, 0, 0, 0], told=[0] * 5, fails=[0] * 4, endless=[0] * 4, chapter=0, moves=9, counted=5, spent=0, day=20812, streak=1, best=[[700, 7, 20812]], open=False, who="", rev=0), **more)
        self.login()
        self.assertEqual([self.ask("/api/game", stand())[1], self.ask("/api/game", stand(tin=1, level=2, ways=[1, 0, 0, 0], stars="3", best=[[9000, 1, 20812]], counted=9))[1]], [{"rev": 1}, {"rev": 1}])   # jede zählt für sich
        shown = self.ask("/api/game")[1]
        self.assertEqual((shown["tin"], shown["level"], shown["tins"], mascot.belly(self.db, "", 12)), (1, 2, [[7, 12, 20812, 3, 0, 0, 700, [6, 0, 0, 0], [0] * 4, 0, 0, 0], [2, 3, 20812, 1, 0, 0, 9000, [1, 0, 0, 0], [0] * 4, 0, 0, 0], None], 3))
        self.assertEqual(self.ask("/api/game", {"pick": 0, "who": ""})[1], dict(shown, tin=0, level=7, ways=[6, 0, 0, 0], stars="321303", best=[[700, 7, 20812]], counted=5))
        self.assertEqual(self.ask("/api/game", {"pick": 1, "who": "t"})[1]["tin"], 0)   # für jemand anderen gemeint
        self.assertEqual(self.ask("/api/game", {"drop": 0, "who": "t"})[1]["tins"][0], [7, 12, 20812, 3, 0, 0, 700, [6, 0, 0, 0], [0] * 4, 0, 0, 0])
        self.assertEqual(self.ask("/api/game", {"pick": 2, "who": ""})[1], {"who": "", "open": False, "tin": 2, "tins": shown["tins"]})
        for wrong in (3, -1, True, "1", None, 1.0, [0]):
            self.assertEqual([self.ask("/api/game", dict(more, who=""))[0].status for more in ({"pick": wrong}, {"drop": wrong}, stand(tin=wrong, rev=1))], [400] * 3, wrong)
        self.assertEqual(self.ask("/api/game", stand(tin=0, rev=0))[0].status, 409)
        self.assertEqual(self.ask("/api/game", stand(rev=1))[1], {"rev": 2})   # ohne tin: eine Seite von vor der Aktualisierung
        self.ask("/api/game", {"open": True, "who": ""})
        self.assertEqual(self.ask("/api/game")[1]["table"], [["Dieter", 9000, 7, 12, True]])
        shown = self.ask("/api/game", {"drop": 0, "who": ""})[1]
        self.assertEqual(shown, {"who": "", "open": True, "rev": 10 ** 6, "tin": 0, "tins": [None, [2, 3, 20812, 1, 0, 0, 9000, [1, 0, 0, 0], [0] * 4, 0, 0, 0], None], "table": [["Dieter", 9000, 2, 3, True]]})
        # Weggeworfen ist weggeworfen: Auch wenn die neue Dose schon so oft gespeichert wurde wie damals die alte, überschreibt ein alter Tab sie nicht
        self.assertEqual([self.ask("/api/game", stand(rev=2))[0].status, self.ask("/api/game", stand(rev=10 ** 6))[1], self.ask("/api/game", stand(rev=1))[0].status], [409, {"rev": 10 ** 6 + 1}, 409])
        self.assertEqual([self.ask("/api/game", {"drop": 0, "who": ""})[1]["rev"], self.ask("/api/game", {"drop": 0, "who": ""})[1]["rev"]], [2 * 10 ** 6, 3 * 10 ** 6])
        for n in range(3):   # wer alles wegwirft, steht nicht mehr in der Tabelle
            self.ask("/api/game", {"drop": n, "who": ""})
        self.assertEqual(self.ask("/api/game")[1]["table"], [])
        for tin in range(3):
            self.site.play(stand(tin=tin, who="t"), "t")
        self.db.settle("t", "wer")
        self.db.settle("t", "jemand anderes")
        self.assertEqual(([mascot.game(self.db, "t", tin) for tin in range(3)], mascot.playing(self.db, "t")), ([{}] * 3, 0))

    def test_nothing_personal_stays_behind(self):
        """Mit dem Postfach gehen auch Spielstände, Maskottchen und Kostüme"""
        self.login()
        for kind in store.PERSONAL:
            for who in ("t", "u", ""):
                self.db.set(kind + who, "{}")
        self.assertEqual(self.ask("/api/accounts/delete", {"name": "t"})[0].status, 200)
        self.assertEqual([[bool(self.db.get(kind + who)) for kind in store.PERSONAL] for who in ("t", "u", "")], [[one] * len(store.PERSONAL) for one in (False, True, True)])

    def test_signed_out_means_out(self):
        """Wer das Cookie vorher kopiert hat, kommt damit nach dem Abmelden nicht mehr hinein. Andere Geräte bleiben angemeldet."""
        with mock.patch.object(web.time, "time", return_value=time.time() - 5):
            self.login()
        other = self.cookie
        self.login()
        mine = self.cookie
        self.assertEqual(self.ask("/api/logout", {})[0].status, 200)
        self.assertEqual(self.ask("/api/settings")[0].status, 401)
        self.assertIsNone(web.Site(self.service).known(mine.partition("=")[2]))   # auch nach einem Neustart
        self.cookie = other
        self.assertEqual(self.ask("/api/settings")[0].status, 200)
        with mock.patch.object(web.time, "time", return_value=time.time() + 31 * 86400):   # längst abgelaufen, das merkt sich niemand mehr
            self.assertEqual(web.Site(self.service).ended, {})
        self.assertIn(mine.partition(".")[2], self.site.ended)

    def test_a_made_up_origin_does_not_speed_up_guessing(self):
        """Von der eigenen Maschine kommt die Herkunft aus der Anfrage. Wer sie jedes Mal ändert, hat trotzdem nur vier Schlangen"""
        slots = self.site.guessing
        for n in range(200):
            for place in ("127.0.0.110.1.%d.%d" % (n % 7, n), "::1%d" % n):
                with self.site._turn(place):
                    taken = [i for i, (_, queue) in enumerate(slots) if queue._value < 4]
                self.assertEqual((len(taken), taken[0] < 4), (1, True))

    def test_guessing_holds_up_nobody_else(self):
        """Falsche Versuche von einem Rechner dauern und stauen sich dort, ein richtiger von einem anderen kommt sofort durch"""
        places = ["10.0.0.%d" % n for n in range(1, 200)]
        guesser, honest = places[0], next(p for p in places if hash(p) % 32 != hash(places[0]) % 32)
        status = []

        def guess():
            try:
                self.site.login("falsch", guesser)
            except web.Problem as e:
                status.append(e.status)
        some = [threading.Thread(target=guess) for _ in range(9)]
        began, sleep = time.time(), time.sleep
        with mock.patch.object(web.time, "sleep", lambda _: sleep(.3) if threading.current_thread() in some else None):
            for one in some:
                one.start()
            sleep(.05)
            self.assertTrue(self.site.login(self.PASSWORD, honest))
            self.assertLess(time.time() - began, .3)
            for one in some:
                one.join()
        self.assertEqual(sorted(status), [403] * 4 + [429] * 5)

    def test_silent_connections_make_room(self):
        """Ein Rechner, der Verbindungen öffnet und nichts oder nur Bruchstücke schickt, sperrt niemanden aus"""
        with mock.patch.object(web, "MAX_CLIENTS", 4):
            server = web.Server(self.site, "127.0.0.1", 0)
        threading.Thread(target=server.serve_forever, args=(.05,), daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        silent = []
        for n in range(6):
            one = socket.create_connection(("127.0.0.1", server.server_port), timeout=5)
            self.addCleanup(one.close)
            one.sendall([b"", b"GET / HTTP/1.1\r\nHost: x\r\n", b"POST /api/login HTTP/1.1\r\nContent-Type: application/json\r\nContent-Length: 500\r\n\r\n{"][n % 3])
            silent.append(one)
        for _ in range(5):
            connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=5)
            connection.request("GET", "/hilfe")
            self.assertEqual(connection.getresponse().status, 200)
            silent.append(connection.sock)   # bleibt offen
            self.addCleanup(connection.close)
        self.assertEqual(silent[0].recv(1), b"")   # die älteste musste gehen

    @unittest.skipUnless(shutil.which("node"), "node fehlt")
    def test_game_rules(self):
        def play(part):
            return subprocess.run(["node", os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_%s.mjs" % part)], capture_output=True, text=True, encoding="utf-8", timeout=240)
        parts = "clicker", "micro", "play", "match", "cannon", "belt", "noise", "year", "sheet"   # die langsamen zuerst, drei zugleich
        with concurrent.futures.ThreadPoolExecutor(3) as pool:
            for part, done in zip(parts, pool.map(play, parts)):
                self.assertEqual((done.returncode, done.stdout + done.stderr), (0, ""), part + "\n" + done.stdout + done.stderr)   # sonst kürzt unittest gerade das Wichtige weg

    def test_wardrobe(self):
        """Was das Maskottchen trägt und welche Kostüme im Schrank hängen, hat jeder Zugang für sich"""
        bare, king = {"name": "Dieter", "on": {}, "looks": [], "names": list(mascot.NAMES), "photo": True}, {"hat": "crown#f7c232", "tin": "gold", "extras": ["bow#2f4a80", "medal#d8342f"]}
        self.assertEqual(self.ask("/api/dieter", {"on": king})[0].status, 401)
        self.login()
        self.assertEqual(self.ask("/api/settings")[1]["dieter"], bare)
        for bad in ({}, {"on": []}, {"on": None}, {"on": {"hat": 5}}, {"on": {"hat": "crown#F7C232"}}, {"on": {"hat": '"><script>'}}, {"on": {"hat": "crown#f7c232\n"}}, {"on": {"Hat": "crown"}}, {"on": {"extras": [["bow"]]}},
                    {"on": {"extras": ["bow"] * 11}}, {"on": {chr(97 + i) + chr(97 + j): "" for i in range(6) for j in range(6)}}, {"keep": "", "look": {}}, {"keep": "a\u202eb", "look": {}},
                    {"keep": "x" * 41, "look": {}}, {"keep": "Gala"}, {"keep": ["Gala"], "look": {}}, {"rename": "Gala", "to": "x"}, {"drop": "Gala"}, {"drop": ["Gala"]}, {"drop": None}):
            self.assertIn(self.ask("/api/dieter", bad)[0].status, (400, 404), bad)
        self.assertEqual(self.ask("/api/dieter", {"on": king}), (mock.ANY, dict(bare, on=king, photo=False)))
        self.ask("/api/dieter", {"keep": "  Gala \n Abend ", "look": king})
        self.ask("/api/dieter", {"keep": "Pur", "look": {}})
        self.assertEqual(self.ask("/api/dieter", {"rename": "Gala Abend", "to": "Pur"})[0].status, 409)
        self.assertEqual(self.ask("/api/dieter", {"rename": "Gala Abend", "to": "Ötzi 👑"})[1], dict(bare, on=king, photo=False, looks=[["Ötzi 👑", king], ["Pur", {}]]))   # an derselben Stelle
        self.assertEqual(self.ask("/api/dieter", {"drop": "Pur"})[1]["looks"], [["Ötzi 👑", king]])
        self.assertEqual(self.ask("/api/settings")[1]["dieter"], dict(bare, on=king, photo=False, looks=[["Ötzi 👑", king]]))
        fresh = self.site.wardrobe("büro")   # fängt für sich an, mit ausgelostem Namen
        self.assertEqual((fresh, self.site.wardrobe("büro")), (dict(bare, name=fresh["name"], names=mascot.NAMES), fresh))
        self.site.dress({"on": {"can": "#e2402f"}}, "büro")
        self.assertEqual((self.site.wardrobe()["on"], self.site.wardrobe("büro")["on"]), (king, {"can": "#e2402f"}))
        for i in range(web.MOST_LOOKS - 1):
            self.site.dress({"keep": str(i), "look": {}})
        with self.assertRaises(web.Problem):
            self.site.dress({"keep": "noch eins", "look": {}})
        self.site.dress({"keep": "7", "look": king})   # ersetzen geht auch im vollen Schrank
        self.assertEqual(len(self.site.wardrobe()["looks"]), web.MOST_LOOKS)
        self.cookie = ""
        answer, there = self.ask("/dieter.json")   # was es trägt, sieht man schon an der Tür, mehr erfährt man dort nicht
        self.assertEqual((answer.status, there), (200, king))

    def test_name(self):
        """Überall steht der gewählte Name, für jeden Zugang ein eigener, und in fremden Texten ändert sich nichts"""
        self.login()
        for bad in ("", "  ", None, 5, ["Klaus"], "x" * 25, "a\u202eb"):
            self.assertEqual(self.ask("/api/dieter", {"name": bad})[0].status, 400, bad)
        self.ask("/api/settings", {"imprint": "Dieter Müller\nHof 1"})
        self.assertEqual(self.ask("/api/dieter", {"name": " Kim  <b> & %s {0} "})[1]["name"], "Kim <b> & %s {0}")
        self.site.dress({"name": "Helga"}, "t")
        for path in ("/", "/hilfe", "/datenschutz", "/impressum"):
            page = self.ask(path)[1].decode()
            self.assertIn('data-name="Kim &lt;b&gt; &amp; %s {0}"', page)
            self.assertEqual((page.count("Dieter"), web.NAME.decode() in page), (int(path == "/impressum"), False), path)
            self.assertIn('data-name="Helga"', self.site.file(path, who="t")[1].decode())
        self.assertIn("Dieter Müller", page)
        self.service.cfg.web.serious = True
        self.assertNotIn("Kim", self.ask("/")[1].decode())

    def test_first_day(self):
        """Beim ersten Mal entscheidet das Los über den Namen, für jeden Zugang, und dabei bleibt es. Angezogen ist noch nichts."""
        db = self.store(name="neu.db")
        with mock.patch.object(mascot.random, "choice", side_effect=["Helga", "Kim"]) as dice:
            self.assertEqual([mascot.load(db, who) for who in ("", "gast", "", "gast")],
                             [{"name": name, "on": {}, "looks": []} for name in ("Helga", "Kim", "Helga", "Kim")])
            dice.assert_called_with(mascot.NAMES)
        self.assertEqual((mascot.photo(db), mascot.photo(db, "gast")), (b"", b""))
        self.db.set("dieter:", json.dumps({"name": "Helga"}))
        self.assertEqual(self.ask("/dieter.json")[1], {})
        self.assertIn('data-name="Helga"', self.ask("/")[1].decode())
        worn = self.site.dress({"on": {"can": "#e2402f"}})
        self.assertEqual((worn["name"], worn["on"]), ("Helga", {"can": "#e2402f"}))
        self.assertEqual(self.ask("/dieter.json")[1], {"can": "#e2402f"})
        with mock.patch.object(self.db, "get", side_effect=sqlite3.OperationalError("database or disk is full")):
            self.assertEqual(mascot.load(self.db)["name"], "Dieter")

    def test_photo(self):
        """Das Bild für den Wochenbericht zeichnet der Browser, und es passt immer zu dem, was gerade getragen wird"""
        png = lambda wide, more=b"": b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR" + wide.to_bytes(4, "big") * 2 + more
        self.assertEqual(self.ask("/api/dieter", {"photo": base64.b64encode(png(288)).decode()})[0].status, 401)
        self.login()
        self.assertEqual(mascot.photo(self.db), b"")   # trägt nichts Eigenes: dieter.png
        self.site.dress({"on": {"can": "#e2402f"}})
        self.assertIsNone(mascot.photo(self.db))
        for bad in (None, 5, "", "äöü", "AAAA", base64.b64encode(png(481)).decode(), base64.b64encode(png(288)[:20]).decode(), base64.b64encode(png(9, b"x" * 60_000)).decode()):
            self.assertEqual(self.ask("/api/dieter", {"photo": bad})[0].status, 400, str(bad)[:30])
        big = png(288, b"x" * 59_000)
        self.assertEqual(self.ask("/api/dieter", {"photo": base64.b64encode(big).decode()})[0].status, 200)
        self.assertEqual((mascot.photo(self.db), mascot.photo(self.db, "gast")), (big, b""))
        self.site.dress({"on": {}}, "gast")
        self.assertEqual((mascot.photo(self.db), mascot.photo(self.db, "gast")), (big, b""))
        self.site.dress({"on": {"can": "#ffffff"}})
        self.assertIsNone(mascot.photo(self.db))
        # Fehlt eins, soll der Browser es nachreichen: nach einem Update, oder wenn ein Gast nur den Namen geändert hat
        missing = lambda who="": not self.site.wardrobe(who)["photo"]
        self.site.dress({"photo": base64.b64encode(big).decode()})
        self.assertEqual((missing(), missing("gast"), missing("neu")), (False, False, False))
        self.site.dress({"on": {"can": "#ffffff"}}, "neu")
        self.assertEqual((missing(), missing("neu")), (False, True))
        self.site.dress({"photo": base64.b64encode(big).decode()}, "neu")
        self.assertEqual((missing("neu"), mascot.photo(self.db, "neu")), (False, big))

    def test_medals(self):
        """Gefeiert wird jede einmal, für jeden Zugang für sich, und nur, was erreicht ist"""
        won = lambda who="": {row[0]: row[4] for row in self.site.medals(who) if row[4]}
        have = lambda who="": {row[1]: row[3] for row in self.site.medals(who)}
        self.login()
        self.db.note_tally("", ["eaten"], 100)
        self.db.note_tally("t", ["eaten"], 1)
        self.assertEqual((have()["eaten"], have("t")["eaten"], have("t")["kept"]), (100, 1, 0))
        self.assertEqual(self.ask("/api/overview")[1]["medals"], self.site.medals())
        for wrong in (None, "punk", {"punk": 1}, 5, [["punk"]], ["street", "gibt es nicht"]):
            self.assertEqual((self.ask("/api/dieter", {"cheered": wrong})[0].status, won()), (200, {}), wrong)
        self.assertEqual(self.ask("/api/dieter", {"cheered": ["punk", "king", "punk"]})[0].status, 200)
        self.assertEqual((list(won()), won("t")), (["punk"], {}))
        self.assertAlmostEqual(won()["punk"], time.time(), delta=5)
        with mock.patch.object(mascot.time, "time", return_value=5):   # der Tag der Feier bleibt
            self.site.dress({"cheered": ["punk", "butcher"]})
            self.site.dress({"cheered": ["punk", "butcher"]}, "t")
        self.assertEqual((won()["punk"] > 5, won()["butcher"], won("t")), (True, 5, {"butcher": 5}))
        self.site.cfg.min_trained = 3
        self.assertEqual(have()["learned"], 0)
        for i in range(4):
            self.db.learn("s%d" % i, {"a"}, "spam")
            self.db.learn("h%d" % i, {"b"}, "ham")
            self.assertEqual(have()["learned"], (33, 66, 100, 100)[i])
        self.service.cfg.web.serious = True   # dort gibt es nur die Zahlen
        self.assertEqual((self.site.overview()["medals"], self.site.overview()["total"], self.site.overview("t")["total"]["eaten"]),
                         ([], {"eaten": 100, "kept": 0, "days": 0}, 1))

    def test_spam_waits_in_the_belly(self):
        """Nur was seit dem letzten Besuch im Spiel dazukam, sonst läge es für immer dort"""
        belly = lambda who="": self.site.overview(who)["belly"]
        self.assertEqual(belly(), 0)
        self.db.note_tally("", ["eaten"], 7)
        self.assertEqual((belly(), belly("t")), (7, 0))
        self.db.set("game:", json.dumps({"level": 1, "stars": "", "best": [], "fails": 0, "moves": 5, "counted": 4}))
        self.assertEqual(belly(), 3)
        self.db.set("game:", json.dumps({"level": 1, "stars": "", "best": [], "fails": 0, "moves": 5, "counted": 90}))   # das Gelernte wurde gelöscht
        self.assertEqual(belly(), 0)
        self.db.note_tally("t", ["eaten"], 500)   # mehr passt nicht hinein
        self.assertEqual(belly("t"), 99)
        self.service.cfg.web.serious = True
        self.assertEqual(belly(), 0)

    def test_hardest_medal(self):
        """Alle anderen und tausend Arbeitstage, das eine reicht nicht ohne das andere"""
        have = lambda: {row[0]: row[3] for row in self.site.medals()}["olympus"]
        self.site.cfg.min_trained = 0
        self.db.note_tally("", ["days"], 999)
        self.assertEqual(have(), 999)
        self.db.note_tally("", ["eaten", "kept", "decided", "night", "feast"], 10_000)
        self.db.note_tally("", ["won:hero", "won:professor"], 1)   # gefeiert zählt, auch wenn der Zähler fehlt
        self.assertEqual(have(), 999)
        with self.db.transaction() as db:
            db.execute("UPDATE tally SET n=2000 WHERE what='days'")
        self.assertEqual(have(), 1000)
        with self.db.transaction() as db:
            db.execute("UPDATE tally SET n=24 WHERE what='decided'")
        self.assertEqual(have(), 999)
        self.site.dress({"cheered": ["olympus"]})
        self.assertNotIn("won:olympus", self.db.tally(""))

    def test_medals_and_costumes(self):
        """Zu jeder Medaille gibt es ein Kostüm, einen Namen und eine Beschreibung, und zu jedem Kostüm eine Medaille"""
        read = lambda name: self.site.files["/" + name][1].decode()
        costumes = re.findall(r"^  (\w+): \{", read("parts.js").split("export const COSTUMES")[1].split("\n};")[0], re.M)
        names = re.findall(r"(\w+): \[t\(", read("medals.js").split("export const NAMES")[1].split("};")[0])
        deeds = re.findall(r"^  (\w+): ", read("medals.js").split("const DEEDS")[1].split("};")[0], re.M)
        self.assertEqual((sorted(names), sorted(costumes)), (sorted(list(mascot.MEDALS) + ["original"]),) * 2)
        self.assertEqual(sorted(deeds), sorted({what for what, _ in mascot.MEDALS.values()}))
        for what in deeds:
            self.assertIn('"%s"' % what, read("medals.js").split("const SHELVES")[1].split(";")[0])

    def test_every_piece_can_be_earned(self):
        """Jedes Teil liegt von Anfang an im Regal, gehört zu einem Kostüm oder liegt genau einer Medaille bei"""
        read = lambda name: self.site.files["/" + name][1].decode()
        shelves = dict(re.findall(r"^  (\w+): \[(.+?)\],\n(?=  \w+: \[|\};)", read("wardrobe.js").split("const PARTS = {\n")[1].split("const COLOR_NAMES")[0], re.M | re.S))
        there = {"%s.%s" % (slot, part) for slot, shelf in shelves.items() for part in re.findall(r'\["(\w+)", t\(', shelf)}
        listed = lambda text: ["%s.%s" % (slot, part) for slot, parts in re.findall(r'(\w+): "([\w ]+)"', text) for part in parts.split()]
        parts = read("parts.js")
        starter = listed(re.search(r"const STARTER = (.+?);", parts).group(1))
        gifts = dict(re.findall(r"^  (\w+): \{(.+)\},$", parts.split("export const GIFTS = {")[1].split("\n};")[0], re.M))
        given = [part for text in gifts.values() for part in listed(text)]
        colors = re.findall(r'"(\w+)"', re.search(r"const COLORS = (.+?);", parts).group(1))
        worn = {"%s.%s" % (slot, part) for _, look in re.findall(r"^  (\w+): \{(.+)\},$", parts.split("export const COSTUMES")[1].split("\n};")[0], re.M)
                for slot, value in re.findall(r'(\w+): (\[.+?\]|"[^"]+")', look) if slot not in colors for part in re.findall(r'"(\w+)(?:#\w+)?"', value)}
        self.assertGreater(len(there), 150)
        self.assertLessEqual(set(gifts), set(mascot.MEDALS))
        self.assertEqual(sorted(given), sorted(there - worn - set(starter)))
        self.assertLessEqual(set(starter) | worn, there)

    def test_drawing_of_dieter(self):
        """dieter.html ist die Zeichnung aus parts.js. Nach Änderungen dort neu erzeugen, der Befehl steht hier."""
        with open(os.path.join(web.STATIC, "dieter.html"), encoding="utf-8") as f:
            drawing = f.read()
        ElementTree.fromstring(drawing.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ', 1))
        for part in ("limbs", "fork", "can", "lid", "label", "shade", "hair", "cheeks", "eyes", "pupils", "shut", "glasses", "mouth-happy", "mouth-flat", "mouth-sick", "mouth-hungry", "sniffs"):
            self.assertIn('class="%s"' % part, drawing)   # davon leben dieter.css und snacks.js
        self.assertNotIn("hat", drawing)   # keine Mütze auf Vorrat: Von selbst zieht es nichts an
        with open(os.path.join(web.STATIC, "dieter.css"), encoding="utf-8") as f:
            rules = re.findall(r"([^{}]+)\{([^{}]*)\}", f.read())
        for mood, mouth in (("happy", "happy"), ("hungry", "hungry"), ("sniff", "flat"), ("learn", "flat"), ("sick", "sick"), ("shy", "flat")):   # keine Miene ohne Mund
            shown = [body.strip() for selectors, body in rules if re.search(r'\[data-mood="%s"\] [^,]*(?:\([^)]*)?\.mouth-%s\b' % (mood, mouth), selectors) and "display" in body]
            self.assertEqual(shown, ["display: inline;"], mood)
        node = shutil.which("node")
        if node:
            code = ("import(process.argv[1]).then(({ draw, clean, COSTUMES }) => { process.stdout.write(draw({})); for (const look of Object.values(COSTUMES)) if (JSON.stringify(clean(look)) !== JSON.stringify(clean(clean(look))) || "
                    "Object.keys(look).some(slot => !(slot in clean(look)) && look[slot] !== '#fff0d2') || /undefined|NaN/.test(draw(look))) throw look; })")
            run = subprocess.run([node, "-e", code, "file://" + os.path.join(web.STATIC, "parts.js")], stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
            self.assertEqual(drawing, '    <svg id="dieter" class="dieter" viewBox="0 0 240 256" data-mood="happy" aria-hidden="true">%s</svg>\n' % run.stdout, run.stderr)

    def test_addressbooks(self):
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeDav)
        threading.Thread(target=server.serve_forever, args=(0.05,), daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        FakeDav.moved, FakeDav.broken, FakeDav.seen = "", None, []
        FakeDav.cards = {"/books/a%20b/1.vcf": "EMAIL:anna@kunde.example"}
        entry = {"url": "http://127.0.0.1:%d" % server.server_port, "user": "anna", "password": "schlüssel"}
        self.assertEqual(self.ask("/api/books", entry)[0].status, 401)
        self.login()
        for bad in ({}, dict(entry, user=" "), dict(entry, password=5), dict(entry, url="http://kunde.example"), dict(entry, url="a b")):
            self.assertEqual(self.ask("/api/books", bad)[0].status, 400, bad)
        answer, body = self.ask("/api/books", dict(entry, password="falsch"))
        self.assertEqual((answer.status, config.load(self.config).books), (502, []))
        self.db.set("moving", json.dumps({"addressbook:mitgebracht": {"url": entry["url"], "user": "anna"},
                                          "addressbook:anderes": {"url": entry["url"], "user": "otto"}}))
        answer, body = self.ask("/api/books", entry)
        self.assertEqual((answer.status, body["books"][0]["count"], body["books"][0]["problem"]), (200, 1, ""))
        self.assertEqual(list(json.loads(self.db.get("moving"))), ["addressbook:anderes"])   # das mitgebrachte ist damit erledigt
        self.assertNotIn("schlüssel", json.dumps(body, ensure_ascii=False))
        self.assertTrue(self.db.is_contact("anna@kunde.example"))
        saved = config.load(self.config).books
        self.assertEqual([(b.name, b.user, b.password) for b in saved], [("127.0.0.1", "anna", "schlüssel")])
        self.assertEqual(self.ask("/api/books", entry)[0].status, 400)   # schon abonniert
        FakeDav.cards = {"/books/a%20b/1.vcf": "EMAIL:otto@kunde.example"}
        self.assertEqual(self.ask("/api/books/sync", {"name": "127.0.0.1"})[0].status, 200)
        self.assertFalse(self.db.is_contact("anna@kunde.example"))
        self.assertEqual(self.ask("/api/books/sync", {"name": "x"})[0].status, 404)
        answer, body = self.ask("/api/books/delete", {"name": "127.0.0.1"})
        self.assertEqual((answer.status, body["books"], self.db.contact_count(), config.load(self.config).books), (200, [], 0, []))

    def test_someone_elses_mailbox_stays_private_after_it_is_gone(self):
        def secrets_(kept=()):
            text = json.dumps([self.ask(path)[1] for path in ("/api/mails", "/api/doubts", "/api/dots")])
            return [word for word in ("Diagnose", "arzt@praxis.example", "befund", "geheim.example") if word in text and word not in kept]
        with open(self.config, "a", encoding="utf-8") as f:
            f.write("private = yes\nweb_password = nur-fuer-t\n")
        self.reload()
        self.login()
        account = self.site.account("t")
        self.db.admit(account)
        for label in ("ham", "unsure", "spam"):
            self.db.add_verdicts("t", [engine.Judged(1, "k" + label, "", (), label + "@geheim.example", "Diagnose",
                                                     engine.Verdict(label, .5, "gelernt", []))], "behalten", account.hushed())
        for key in "pq":
            self.db.learn(key * 40, tokenizer.tokenize(tokenizer.parse(mail("ham", 3, sender="arzt@praxis.example", subject="Befund"))), "ham")
            with self.db.transaction() as db:
                db.execute("INSERT INTO doubts VALUES(?,?,.95)", (key * 40, "ham"))
        self.db.add_wanted("t", ["p" * 40])
        self.assertEqual(secrets_(), [])
        self.assertEqual(self.ask("/api/accounts/delete", {"name": "t"})[0].status, 200)
        self.reload()
        self.assertEqual((self.service.cfg.accounts, secrets_()), ([], []))
        self.service.adapt(0)
        self.assertEqual([m["subject"] for m in self.db.mails()], ["", "", ""])
        # Dann heißt ein eigenes so
        self.write()
        self.reload()
        self.db.admit(dataclasses.replace(self.site.account("t"), user="ich@y.example"))
        self.assertEqual((self.db.mails(), self.db.private(), secrets_()), ([], {""}, []))

    def test_new_owner_new_access(self):
        with open(self.config, "a", encoding="utf-8") as f:
            f.write("private = yes\nweb_password = nur-fuer-t\n")
        self.reload()
        session = self.site.login("nur-fuer-t")
        self.assertEqual(self.site.known(session), "t")
        with mock.patch.object(web.Site, "look", return_value={"problem": ""}):
            self.site.save_account({"name": "t", "password": "geheim", "port": 994})
            self.assertEqual(self.account().web_password, "nur-fuer-t")
            self.reload()
            self.site.save_account({"name": "t", "password": "geheim", "user": "bernd@y.example"})
        self.reload()
        self.assertEqual((self.account().user, self.account().web_password, self.account().private), ("bernd@y.example", "", True))
        self.assertIsNone(self.site.known(session))

    def test_odd_names_may_move_in(self):
        self.db.set("moving", json.dumps({"account:" + name: {"host": "h", "user": "u"} for name in ("Büro/Kunden", "Anna & Bernd")}))
        with mock.patch.object(web.Site, "look", return_value={"problem": ""}):
            for one in self.site.brought()["accounts"]:
                self.site.save_account(dict(one, new=True, password="p"))
                self.reload()
            self.assertRaises(web.Problem, self.site.save_account, {"name": "Neu/es", "new": True, "password": "p", "host": "h", "user": "u"})
        self.assertEqual({a.name for a in config.load(self.config).accounts}, {"t", "Büro/Kunden", "Anna & Bernd"})

    def test_move(self):
        self.assertEqual(self.ask("/api/export")[0].status, 401)
        self.assertEqual(self.ask("/api/restore", b"x", kind="application/zip")[0].status, 401)
        self.login()
        for i in range(5):
            self.db.learn("s%d" % i, {"casino"}, "spam")
        answer, box = self.ask("/api/export")
        self.assertEqual((answer.status, answer.getheader("Content-Type")), (200, "application/zip"))
        self.assertIn("attachment", answer.getheader("Content-Disposition"))
        self.assertNotIn(b"geheim", box)
        self.write(extra="spam_threshold = 0.95\n")
        with open(self.config, encoding="utf-8") as f:
            text = f.read()
        with open(self.config, "w", encoding="utf-8") as f:   # die neue Maschine kennt das Postfach noch nicht
            f.write(text[:text.index("[account:t]")])
        self.service = self.site.service = service.Service(self.config, self.db)
        self.db.learn("zuviel", {"casino"}, "spam")
        self.assertEqual(self.ask("/api/restore", box)[0].status, 401)   # nur mit dem richtigen Inhaltstyp
        self.assertEqual(self.ask("/api/restore", b"kaputt", kind="application/zip")[0].status, 400)
        answer, report = self.ask("/api/restore", box, kind="application/zip")
        self.assertEqual((answer.status, report["missing"], report["learned"]), (200, ["account:t"], {"spam": 5, "ham": 0}))
        self.assertEqual([(a["name"], a["host"], a["port"]) for a in report["settings"]["moving"]["accounts"]], [("t", "localhost", 993)])
        self.assertTrue(self.service.again)
        self.assertEqual(self.ask("/api/accounts", {"name": "t", "new": True})[0].status, 400)   # ohne Passwort geht es nicht
        with mock.patch.object(web.Site, "look", return_value={"problem": ""}):
            answer, settings = self.ask("/api/accounts", {"name": "t", "new": True, "password": "geheim", "port": 993})
        self.assertEqual((answer.status, settings["moving"]["accounts"], settings["accounts"][0]["host"]), (200, [], "localhost"))
        self.assertEqual(self.ask("/api/accounts/delete", {"name": "t"})[1]["moving"]["accounts"], [])   # fragt nicht wieder nach dem Passwort
        self.assertEqual(self.ask("/api/restore", box, kind="application/zip")[1]["missing"], ["account:t"])
        self.assertEqual(self.ask("/api/accounts/delete", {"name": "t"})[1]["moving"]["accounts"], [])   # nicht übernehmen
        self.assertEqual([n for n in os.listdir(os.path.dirname(self.db.path)) if n.startswith(".umzug")], [])

    def test_lists_and_search(self):
        self.login()
        spam = self.judge("spam", 0.97, "x@gewinn.example", "100% Rabatt", "k1", "verschoben")
        ham = self.judge("ham", 0.01, "anna@kunde.example", "Drehplan_neu", "k2")
        unsure = self.judge("unsure", 0.7, "m@messe.example", "<b>Frage</b>", "k3")

        def ids(query=""):
            return [m["id"] for m in self.ask("/api/mails?" + query)[1]]
        self.assertEqual(ids(), [unsure, ham, spam])
        self.assertEqual([ids("kind=" + k) for k in ("spam", "ham", "open", "wrong")], [[spam], [ham], [unsure], []])
        self.assertEqual(ids("text=KUNDE"), [ham])
        self.assertEqual((ids("text=0%25+r"), ids("text=%25%25"), ids("text=n_n"), ids("text=e_e")), ([spam], [], [ham], []))
        self.assertEqual(ids("before=%d" % unsure), [ham, spam])
        for bad in ("kind=1", "kind=all'--", "before=x", "before=-1"):
            self.assertEqual(self.ask("/api/mails?" + bad)[0].status, 400)
        self.assertEqual(self.ask("/api/mails/999")[0].status, 404)
        # Was im Mailprogramm korrigiert und dann gelernt wurde, ist auch hier erledigt.
        self.db.learn("k1", {"a"}, "ham")
        self.db.learn("k3", {"a"}, "spam")
        before = self.ask("/api/overview")[1]["stamp"]
        self.db.fix(ham, "spam")
        self.assertEqual((ids("kind=open"), ids("kind=wrong")), ([], [ham, spam]))
        _, state = self.ask("/api/overview")
        self.assertNotEqual(state["stamp"], before)   # sonst zeigt ein zweites Gerät weiter den alten Stand
        self.assertEqual([(a["name"], a["healthy"]) for a in state["accounts"]], [("t", False)])
        dots = self.ask("/api/dots")[1]
        self.assertEqual([(d["id"], d["score"], d["label"], d["truth"], d["from"], d["dry"], d["moved"]) for d in dots],
                         [(spam, .97, "spam", "ham", "gewinn.example", False, True), (ham, .01, "ham", "spam", "kunde.example", False, False),
                          (unsure, .7, "unsure", "spam", "messe.example", False, False)])
        self.assertEqual((ids("account=t"), ids("account=x")), ([unsure, ham, spam], []))

    def test_details_are_explained_and_private_fields_stay_here(self):
        self.login()
        id_ = self.judge("spam", 0.97, clues=[("s2:jetzt_kaufen", .98), ("auth:none", .8), ("rechnung", .1)])
        _, mail_ = self.ask("/api/mails/%d" % id_)
        self.assertEqual(mail_["clues"], [["Betreff: „jetzt kaufen“", .98], ["Echtheit des Absenders unklar", .8], ["„rechnung“", .1]])
        self.assertFalse({"key", "received"} & set(mail_))
        self.assertNotIn("geheim", json.dumps(self.ask("/api/overview")[1]))

    def test_every_kind_of_clue_has_words(self):
        raw = (b"From: \"a@b.example\" <info99@mail.gewinn.example>\r\nReply-To: x@y.example\r\nReturn-Path: <z@w.example>\r\n"
               b"To: ich@studio.example\r\nSubject: GEWINN JETZT SICHERN \xf0\x9f\x8e\x81\r\nMessage-ID: <1@q.example>\r\n"
               b"Date: Mon, 01 Dec 2025 10:00:00 +0100\r\nX-Spamd-Bar: ++++++\r\nX-Mailer: Foo 1\r\nList-Id: <l.example>\r\n"
               b"List-Unsubscribe: <x>\r\nReceived: from unknown (h.example [203.0.113.9]) by mx.example\r\n"
               b"Authentication-Results: mx.example; spf=pass smtp.mailfrom=w.example\r\n"
               b"Content-Type: text/html; charset=koi8-r; boundary=ab12\r\n\r\n"
               b"<form action='http://203.0.113.9/'><a href='http://xn--a.example:81/'>bank.example</a><img src='//i.example/x'>"
               b"<script></script><p style='display:none'>x</p>5 $!! mail@k.example " + b"w" * 45)
        found = tokens(raw) | set(web._FIXED)
        self.assertGreater(len(found), 70)
        for token in found:
            text = web.describe(token)
            self.assertNotIn("„" + token, text if ":" in token else "", token)
            self.assertNotIn("%s", text)
        counted = [" ".join(web.describe("+an:" + token).split()[-2:]) for token in ("long1", "long8", "links1", "links2", "links7", "ask2", "ask3", "shout4")]
        self.assertEqual(counted, ["Text: 0", "Text: 127–254", "keine Links", "Text: 1–2", "≥ 63", "Text: 2", "≥ 3", "≥ 4"])
        self.assertEqual([web.describe("+ho:" + pair) for pair in ("^>received", "from>$", "from>to")],
                         ["Kopfzeilen beginnen mit received", "Kopfzeilen enden mit from", web.describe("+ho:from>to")])
        self.assertIn("from", web.describe("+ho:from>to"))

    def test_settings(self):
        self.login()
        answer, now = self.ask("/api/settings", {"active": True, "spam_threshold": .95, "ham_days": 5,
                                                       "block": {"add": ["x.example", " y@z.example "]}})
        self.assertEqual(answer.status, 200, now)
        cfg = config.load(self.config)
        self.assertEqual((cfg.active, cfg.spam_threshold, cfg.ham_days, cfg.block), (True, .95, 5, ["x.example", "y@z.example"]))
        self.assertEqual(now["general"]["block"], cfg.block)
        self.assertEqual((self.service.cfg, self.service.saved), (cfg, True))   # gilt sofort
        for bad in ({"active": 1}, {"ham_days": 1.5}, {"ham_days": True}, {"ham_days": 0}, {"ham_days": "3"}, {"spam_threshold": .2},
                    {"block": "x.example"}, {"block": ["x.example"]}, {"block": {"add": "x"}}, {"block": {"remove": [1]}},
                    {"block": {"add": ["kein Absender"]}}, {"block": {"add": ["a.example\n[web]"]}}, {"block": {"add": ["a, b"]}}, {},
                    {"listen": "0.0.0.0"}, {"accounts": []}, {"web": {}}):
            self.assertEqual(self.ask("/api/settings", bad)[0].status, 400, bad)
        self.assertEqual(self.ask("/api/settings", b'{"spam_threshold": NaN}')[0].status, 400)
        self.assertEqual(config.load(self.config), cfg)

    def test_lists_survive_a_second_device(self):
        self.login()
        for device in ({"add": ["vom-telefon.example"]}, {"add": ["neu.example"], "remove": ["gibt-es-nicht.example"]}):
            self.assertEqual(self.ask("/api/settings", {"block": device})[0].status, 200)
        self.assertEqual(config.load(self.config).block, ["vom-telefon.example", "neu.example"])
        self.ask("/api/settings", {"block": {"remove": ["vom-telefon.example"], "add": ["neu.example"]}})
        self.assertEqual(config.load(self.config).block, ["neu.example"])

    def test_broken_file_is_reported(self):
        self.login()
        self.assertEqual(self.ask("/api/settings", {"active": True})[0].status, 200)
        with open(self.config, "a") as f:
            f.write("kaputt")
        self.assertFalse(self.reload())
        self.assertEqual(self.ask("/api/settings", {"active": False})[0].status, 400)
        _, state = self.ask("/api/overview")   # die letzte gute gilt weiter, der Fehler wird gezeigt
        self.assertTrue(state["active"] and state["error"])

    def test_passwords_never_leave(self):
        self.write(extra="")
        self.login()
        self.judge("spam", .97)
        for path in ("overview", "dots", "mails", "mails/1", "settings"):
            answer, body = self.ask("/api/" + path)
            self.assertEqual(answer.status, 200)
            self.assertNotIn("geheim", json.dumps(body))
            self.assertNotIn(self.PASSWORD, json.dumps(body))
        self.assertNotIn("geheim", json.dumps(self.ask("/api/accounts", {"name": "t", "active": False})[1]))

    def look(self, **result):
        """Statt einer echten Verbindung. Merkt sich, wohin welches Passwort gegangen wäre."""
        self.looked = []

        def look(account):
            self.looked.append((account.host, account.user, account.secret()))
            return dict({"folders": ["INBOX", "Junk"], "problem": ""}, **result)
        return mock.patch.object(self.site, "look", look)

    def test_mailbox_is_created_changed_and_removed(self):
        self.login()
        new = {"new": True, "name": "Büro 2", "host": "imap.x.example", "user": "i@x.example", "password": "p#1; x", "port": 143,
               "security": "starttls", "addresses": ["a@x.example"], "ham_folders": ["auto", "Kunden"]}
        with self.look():
            self.assertEqual(self.ask("/api/accounts", new)[0].status, 200)
            self.assertEqual(self.looked, [("imap.x.example", "i@x.example", "p#1; x")])
            account = config.load(self.config).accounts[1]
            self.assertEqual((account.name, account.password, account.port, account.security, account.addresses, account.ham_folders),
                             ("Büro 2", "p#1; x", 143, "starttls", ["a@x.example"], ["auto", "Kunden"]))
            self.assertEqual(self.ask("/api/accounts", new)[0].status, 400)   # gibt es schon
            self.assertEqual(self.ask("/api/accounts", {"name": "Büro 2", "active": False})[0].status, 200)
            self.assertEqual(len(self.looked), 1)   # dafür braucht es keine Verbindung
            self.assertFalse(config.load(self.config).accounts[1].active)
            for name in ("Vielleicht Spam", ""):
                self.assertEqual(self.ask("/api/accounts", {"name": "Büro 2", "maybe_folder": name})[1]["accounts"][1]["maybe_folder"], name)
                self.assertEqual(config.load(self.config).accounts[1].maybe_folder, name)
        self.assertEqual(self.ask("/api/accounts/delete", {"name": "Büro 2"})[0].status, 200)
        self.assertEqual([a.name for a in config.load(self.config).accounts], ["t"])
        self.assertEqual(self.ask("/api/accounts/delete", {"name": "Büro 2"})[0].status, 404)

    def test_mailbox_gets_another_name(self):
        with open(self.config, "a", encoding="utf-8") as f:
            f.write("private = yes\nweb_password = nur-fuer-t\n[account:u]\nhost = localhost\nuser = u2@y.example\npassword = geheim\n")
        config.edit(self.config, {"filter": {"alert": "t"}})
        self.reload()
        self.login()
        self.db.admit(self.site.account("t"))
        self.db.set("met:t", 1)
        self.db.add_verdicts("t", [engine.Judged(1, "k", "", (), "a@x.example", "Betreff", engine.Verdict("spam", .9, "gelernt", []))], "behalten")
        session = self.site.login("nur-fuer-t")
        for name in ("u", "", " x", "a[b]", "x" * 41, 5, None):   # vergeben oder ungültig
            self.assertEqual(self.ask("/api/accounts", {"name": "t", "rename": name})[0].status, 400)
        with self.look():
            answer, body = self.ask("/api/accounts", {"name": "t", "rename": "Büro 2", "active": False})
        self.assertEqual((answer.status, [a["name"] for a in body["accounts"]], self.looked), (200, ["Büro 2", "u"], []))   # dafür braucht es keine Verbindung
        account = self.site.account("Büro 2")
        self.assertEqual((account.password, account.active, account.private, self.service.cfg.alert), ("geheim", False, True, "Büro 2"))
        self.assertEqual(self.site.known(session), "Büro 2")   # der eigene Zugang gilt weiter
        self.assertNotIn("Betreff", json.dumps(self.ask("/api/mails")[1]))   # auch nicht, solange der Umzug aussteht
        self.db.follow(self.service.cfg.accounts)
        self.assertEqual(([(m["account"], m["subject"]) for m in self.db.mails()], self.db.get("met:Büro 2")), ([("Büro 2", "Betreff")], "1"))
        self.assertEqual(self.ask("/api/accounts", {"name": "t", "rename": "x"})[0].status, 400)   # gibt es nicht mehr
        self.assertEqual(self.ask("/api/accounts", {"name": "Büro 2", "rename": "Büro 2"})[0].status, 200)
        self.assertEqual(self.ask("/api/accounts", {"name": "Büro 2", "rename": "t", "private": False})[0].status, 200)
        self.db.follow(self.service.cfg.accounts)
        self.assertEqual([(m["account"], m["subject"]) for m in self.db.mails()], [("t", "")])   # was bis hierher kam, bleibt vertraulich

    def test_checked_port_is_the_saved_port(self):
        self.login()
        for name, options, port in (("a", {"security": "starttls", "port": 993}, 993), ("b", {"security": "starttls"}, 143), ("c", {}, 993)):
            with self.look():
                new = dict({"new": True, "name": name, "host": "h.example", "user": "u", "password": "p"}, **options)
                self.assertEqual(self.ask("/api/accounts", new)[0].status, 200)
            self.assertEqual(config.load(self.config).accounts[-1].port, port)

    def test_handmade_sections_can_be_edited(self):
        with open(self.config, "a") as f:
            f.write("[account: Büro (alt)]\nhost = h.example\nuser = u\npassword = p\n")
        self.assertTrue(self.reload())
        self.login()
        self.assertEqual(self.ask("/api/accounts", {"name": "Büro (alt)", "active": False})[0].status, 200)
        self.assertFalse(config.load(self.config).accounts[1].active)
        self.assertEqual(self.ask("/api/accounts/delete", {"name": "Büro (alt)"})[0].status, 200)
        self.assertEqual([a.name for a in config.load(self.config).accounts], ["t"])

    def test_slow_mail_server_holds_nobody_up(self):
        self.login()
        started, go = threading.Event(), threading.Event()

        def look(account):
            started.set()
            go.wait(10)
            return {"folders": [], "problem": ""}
        with mock.patch.object(self.site, "look", look):
            change = {"name": "t", "host": "neu.example", "password": "x"}
            answers = []
            slow = threading.Thread(target=lambda: answers.append(self.ask("/api/accounts", change)[0].status))
            slow.start()
            started.wait(5)
            before = time.monotonic()
            self.assertEqual(self.ask("/api/settings", {"active": True})[0].status, 200)
            self.assertLess(time.monotonic() - before, 2)
            self.ask("/api/accounts/delete", {"name": "t"})
            go.set()
            slow.join(5)
        self.assertEqual(answers, [409])   # inzwischen gelöscht: nicht wieder anlegen
        self.assertEqual(config.load(self.config).accounts, [])

    def test_saved_password_goes_nowhere_else(self):
        """Sonst ließe es sich mit dem Passwort der Oberfläche auslesen: an den eigenen Server schicken lassen."""
        self.login()
        before = config.load(self.config)
        with self.look():
            for change in ({"host": "boese.example"}, {"user": "x"}, {"port": 144}, {"security": "starttls"}):
                for path in ("/api/accounts", "/api/accounts/check"):
                    answer, body = self.ask(path, dict(change, name="t"))
                    self.assertEqual((answer.status, "Passwort" in body["error"]), (400, True), (path, change))
            self.assertEqual(self.looked, [])
            self.assertEqual(config.load(self.config), before)
            self.assertEqual(self.ask("/api/accounts", {"name": "t", "host": "neu.example", "password": "anderes"})[0].status, 200)
            self.assertEqual(self.looked, [("neu.example", "u@y.example", "anderes")])

    def test_commands_are_not_for_the_browser(self):
        self.login()
        for extra in ({"password_command": "touch /tmp/x"}, {"ca_file": "/tmp/x"}, {"inbox": "X"}):
            self.ask("/api/accounts", dict(extra, name="t", active=False))
            self.assertEqual(self.ask("/api/settings", extra)[0].status, 400)
        account = self.account()
        self.assertEqual((account.password_command, account.ca_file, account.inbox, account.active), ("", "", "INBOX", False))

    def test_bad_mailboxes_are_refused(self):
        self.login()
        before = config.load(self.config)
        good = {"new": True, "name": "neu", "host": "h.example", "user": "u", "password": "p"}
        with self.look():
            for bad in ({"name": ""}, {"name": "a]"}, {"name": "x\n"}, {"name": 1}, {"name": " a"}, {"host": ""}, {"user": " "},
                        {"password": ""}, {"password": "a\nb"}, {"host": "a\n[web]"}, {"port": "993"}, {"security": "keine"},
                        {"addresses": "x"}, {"addresses": ["kein Absender"]}, {"ham_folders": ["a,b"]}, {"new": False}):
                answer, body = self.ask("/api/accounts", dict(good, **bad))
                self.assertIn(answer.status, (400, 404), (bad, body))
        with self.look(problem="Kein Spamordner gefunden"):
            self.assertIn("Kein Spamordner", self.ask("/api/accounts", good)[1]["error"])
        self.assertEqual(config.load(self.config), before)

    def test_sender_lists(self):
        self.login()
        id_ = self.judge("ham", .1, "Werbung@Shop.example")
        self.assertEqual(self.ask("/api/mails/%d/sender" % id_, {"list": "block"})[1], {"address": "werbung@shop.example"})
        self.assertEqual(config.load(self.config).block, ["werbung@shop.example"])
        self.ask("/api/mails/%d/sender" % id_, {"list": "allow"})
        cfg = config.load(self.config)
        self.assertEqual((cfg.allow, cfg.block), (["werbung@shop.example"], []))
        self.assertEqual(self.ask("/api/mails/%d/sender" % id_, {"list": ""})[0].status, 200)   # aufgehoben: auf keiner mehr
        cfg = config.load(self.config)
        self.assertEqual((cfg.allow, cfg.block), ([], []))
        for sender in ("", "kaputt", "a@b.example, c@d.example", "*@x.example"):
            bad = self.judge("ham", .1, sender)
            self.assertEqual(self.ask("/api/mails/%d/sender" % bad, {"list": "block"})[0].status, 400, sender)
        self.assertEqual(self.ask("/api/mails/%d/sender" % id_, {"list": "active"})[0].status, 400)

    def test_mailbox_of_somebody_else(self):
        """Zwei Postfächer, t gehört jemand anderem und hat einen eigenen Zugang, u ist das eigene."""
        with open(self.config, "a", encoding="utf-8") as f:
            f.write("private = yes\n[account:u]\nhost = localhost\nuser = u2@y.example\npassword = geheim\n")
        self.reload()
        self.login()

        def note(account, label, key):
            verdict = engine.Verdict(label, .5, "gelernt", [("subject:wort", .9)])
            mail_ = engine.Judged(1, key, "", (), key + "@absender.example", "Betreff " + key, verdict)
            self.db.add_verdicts(account, [mail_], "behalten", engine.Filter(self.service.cfg, self.site.account(account), self.db).hush)
            return self.db.verdicts(1)[0][0]
        old = note("t", "spam", "vorher")
        self.assertEqual(self.db.mail(old)["sender"], "")   # ohne Zugang braucht sie niemand
        answer, settings = self.ask("/api/accounts/access", {"name": "t", "on": True})
        password = settings["password"]
        self.assertGreaterEqual(len(password), 12)
        self.assertEqual([a["access"] for a in settings["accounts"]], [True, False])
        self.assertNotIn(password, json.dumps(self.ask("/api/settings")[1]))
        self.reload()
        ids = {key: note(*key.split("-")[:2], key) for key in ("t-ham", "t-unsure", "t-spam", "u-ham", "u-unsure", "u-spam")}
        self.assertEqual([self.db.mail(ids[k])["sender"] for k in ("t-ham", "t-spam", "u-ham")],
                         ["", "t-spam@absender.example", "u-ham@absender.example"])
        self.assertEqual(self.db.mail(ids["t-ham"])["clues"], [])

        def seen():
            """Alles, was diese Anmeldung über Mails erfährt"""
            pages = [self.ask(path)[1] for path in ("/api/overview", "/api/dots", "/api/mails", "/api/mails?account=t", "/api/mails?account=u",
                                                    "/api/mails?kind=open", "/api/mails?text=absender", "/api/settings")]
            pages += [self.ask("/api/mails/%d" % n)[1] for n in ids.values()]
            return {k for k in ids if k + "@" in json.dumps(pages) or "Betreff " + k in json.dumps(pages)}, pages
        found, pages = seen()
        self.assertEqual(found, {"u-ham", "u-unsure", "u-spam"})
        self.assertEqual([(d["hidden"], d["from"]) for d in pages[1] if d["id"] in (ids["t-spam"], ids["u-spam"])], [(True, ""), (False, "absender.example")])
        self.assertEqual(self.ask("/api/mails/%d" % ids["t-unsure"], {"spam": True})[0].status, 403)
        self.assertEqual(self.ask("/api/mails/%d/sender" % ids["t-spam"], {"list": "block"})[0].status, 403)

        # Mit dem eigenen Zugang: nur dieses Postfach, und nichts, was den ganzen Filter betrifft
        admin = self.cookie
        self.cookie = self.ask("/api/login", {"password": password})[0].getheader("Set-Cookie").partition(";")[0]
        found, pages = seen()
        self.assertEqual((found, pages[0]["who"], [a["name"] for a in pages[0]["accounts"]]), ({"t-unsure", "t-spam"}, "t", ["t"]))
        self.assertNotIn("u2@y.example", json.dumps(pages))
        self.assertEqual([mail_["hushed"] for mail_ in pages[2]], [False, False, True, True])
        with mock.patch.object(self.site, "open", side_effect=engine.MailboxError("x")):
            self.assertEqual(self.ask("/api/mails/%d" % ids["t-unsure"], {"spam": True})[0].status, 502)   # er dürfte
            self.assertEqual(self.ask("/api/mails/%d" % ids["u-unsure"], {"spam": True})[0].status, 404)
        before = config.load(self.config)
        for path, data in (("/api/settings", {"active": True}), ("/api/accounts", {"name": "t", "private": False}), ("/api/accounts/check", {"name": "t"}),
                           ("/api/accounts/delete", {"name": "u"}), ("/api/accounts/access", {"name": "t", "on": False}), ("/api/books", {}),
                           ("/api/books/sync", {}), ("/api/books/delete", {}), ("/api/mails/%d/sender" % ids["t-spam"], {"list": "block"})):
            self.assertEqual(self.ask(path, data)[0].status, 403, path)
        self.assertEqual(self.ask("/api/export")[0].status, 404)
        self.assertEqual(self.ask("/api/restore", b"PK", "application/zip")[0].status, 401)
        self.assertEqual(config.load(self.config), before)

        # Vorgestellt wird der Filter einmal, und den Wochenbericht bestellt auch, wer das Formular fürs Postfach nicht sieht
        seen = self.ask("/api/overview")[1]
        self.assertEqual((seen["greet"], seen["machine"], seen["learned"]["contacts"]), (True, "", None))
        self.assertEqual((self.ask("/api/met", {})[0].status, self.ask("/api/overview")[1]["greet"]), (200, False))
        self.assertEqual(self.ask("/api/report", {"report": "xx"})[0].status, 400)
        self.assertEqual((self.ask("/api/report", {"report": "fr"})[1]["report"], self.site.account("t").report, self.site.account("u").report), ("fr", "fr", ""))
        self.assertEqual((self.ask("/api/report", {"report": ""})[1]["report"], self.site.account("t").report), ("", ""))
        with mock.patch.object(web.Site, "_move", side_effect=web.Problem(502, "Nicht umsortiert. Anmeldung abgelehnt (AUTH)")):
            self.assertIn("im Mailprogramm", self.ask("/api/mails/%d" % ids["t-spam"], {"spam": False})[1]["error"])

        # Ein neues Passwort gilt nur für ihn, und fremde lassen sich hier nicht erraten
        with mock.patch.object(web.time, "sleep"):
            self.assertEqual(self.ask("/api/password", {"old": self.PASSWORD, "new": "ganz-neu-9"})[0].status, 403)
            self.assertEqual(self.ask("/api/password", {"old": password, "new": self.PASSWORD})[0].status, 400)
        answer, _ = self.ask("/api/password", {"old": password, "new": "ganz-neu-9"})
        self.assertEqual((answer.status, self.ask("/api/overview")[0].status), (200, 401))
        self.cookie = answer.getheader("Set-Cookie").partition(";")[0]
        self.reload()
        self.assertEqual((self.ask("/api/overview")[1]["who"], config.load(self.config).web.password), ("t", self.PASSWORD))

        # Wer den Zugang vergibt, darf weder mit einem neuen Passwort noch ohne den Haken nachlesen können, was bis dahin kam
        guest, self.cookie = self.cookie, admin

        def told(step, path, data):
            with self.db.transaction() as db:
                db.execute("UPDATE verdicts SET subject='Betreff' WHERE account='t' AND label<>'ham'")
            self.assertEqual(self.ask(path, data)[0].status, 200, step)
            self.reload()
            return [self.db.mail(ids[k])["subject"] for k in ("t-unsure", "t-spam", "u-ham")]
        self.assertEqual(told("etwas anderes", "/api/accounts", {"name": "t", "report": ""}), ["Betreff", "Betreff", "Betreff u-ham"])
        self.assertEqual(told("neues Passwort", "/api/accounts/access", {"name": "t", "on": True}), ["", "", "Betreff u-ham"])
        self.assertEqual(told("ohne Haken", "/api/accounts", {"name": "t", "private": False}), ["", "", "Betreff u-ham"])
        self.assertEqual(told("noch ein Passwort", "/api/accounts/access", {"name": "t", "on": True}), ["Betreff", "Betreff", "Betreff u-ham"])   # hier sieht er sie ohnehin
        self.assertEqual(told("mit Haken", "/api/accounts", {"name": "t", "private": True}), ["Betreff", "Betreff", "Betreff u-ham"])

        # Entzogen: abgemeldet, und auch der Spam verliert Absender und Betreff
        self.assertIsNone(self.ask("/api/accounts/access", {"name": "t", "on": False})[1]["password"])
        self.reload()
        self.db.hush("t", self.site.account("t").hushed())
        self.assertEqual([self.db.mail(ids[k])["subject"] for k in ("t-unsure", "t-spam", "u-ham")], ["", "", "Betreff u-ham"])
        self.assertEqual((self.ask("/api/overview")[1]["greet"], self.ask("/api/report", {"report": "de"})[0].status), (False, 400))   # wer den Filter betreibt, hat das Formular
        self.assertTrue(self.ask("/api/accounts/access", {"name": "t", "on": True})[1]["password"])
        self.assertEqual(self.db.get("met:t"), "0")   # vielleicht ein neuer Mensch
        self.cookie = guest
        self.assertEqual(self.ask("/api/overview")[0].status, 401)

    def test_a_mistyped_address_leads_somewhere(self):
        page = {"Accept": "text/html,*/*"}
        for path, there in (("/hilfe/", "/hilfe"), ("/Datenschutz", "/datenschutz"), ("/index.html", "/"), ("/login", "/"), ("//example.org/", "/")):
            answer = self.ask(path, headers=page)[0]
            self.assertEqual((answer.status, answer.getheader("Location")), (303, there), path)
        self.assertEqual((self.ask("/login")[0].status, self.ask("/api/nichts", headers=page)[0].status), (404, 401))

    def test_the_words_it_has_learned(self):
        """Alle Postfächer lernen gemeinsam. Im Bild der Wörter darf trotzdem nur stehen, was wer es ansieht auch lesen dürfte"""
        self.login()
        def learn(name, account, label, layer=store.LIVE, count=60):
            mails = [("%s-%s-%d" % (name, label, n), {name + label, "s:" + name + "betreff", "url:x.example", "+ho:1", "abc", "mit4zahl"} | ({name + "selten"} if n < 2 and count > 2 else set()), label) for n in range(count)]
            self.service.store.learn_all(mails, layer)
            if account:
                self.service.store.add_wanted(account, [key for key, _, _ in mails])
        def seen(who=""):
            self.site.vocabularies.clear()
            found = self.site.vocabulary(who)
            return found["spam"], found["ham"], {word: (spam, ham) for word, spam, ham in found["words"]}, found["others"]
        names = [account.name for account in self.site.cfg.accounts]
        mine, other = names[0], "fremd"
        for label in "spam", "ham":
            learn("eigen", mine, label)
        self.assertEqual(seen(), (60, 60, {"eigenspam": (60, 0), "eigenham": (0, 60), "eigenbetreff": (60, 60)}, False))
        for label in "spam", "ham":
            learn("import", "", label, store.CORPUS)
            learn("unbekannt", "", label)
            learn("privat", other, label)
        self.assertEqual({word[:6] for word in seen()[2]}, {"eigens", "eigenh", "eigenb", "import", "unbeka", "privat"})
        self.service.store.set("private:" + other, "1")   # gehört jetzt jemand anderem, auch wenn es nicht mehr eingerichtet ist
        spam, ham, found, others = seen()
        self.assertEqual((spam, ham, others), (120, 120, True))
        self.assertEqual({word[:6] for word in found}, {"eigens", "eigenh", "eigenb", "import"})
        self.assertEqual({word[:5] for word in seen(mine)[2]}, {"eigen"})   # wer nur sein eigenes Postfach sieht, bekommt auch vom Import nichts mit
        self.assertEqual(seen(other)[2].keys(), {"privatspam", "privatham", "privatbetreff"})
        self.service.store.add_wanted(other, ["eigen-ham-%d" % n for n in range(20)])   # dieselbe Mail an beide
        self.assertEqual(seen()[1], 100)
        self.assertEqual(self.ask("/api/words")[1]["words"], self.site.vocabulary()["words"])
        self.service.store.learn_all([("neu-%d" % n, {"nochneu"}, "spam") for n in range(60)], store.CORPUS)
        self.assertNotIn("nochneu", [word for word, _, _ in self.site.vocabulary()["words"]])   # gezählt wird höchstens einmal in der Stunde
        self.assertIn("nochneu", seen()[2])

    def test_too_little_to_draw_words(self):
        self.login()
        self.service.store.learn_all([("%s-%d" % (label, n), {"wort" + label}, label) for label in ("spam", "ham") for n in range(web.FEW_MAILS - (label == "ham"))])
        self.assertEqual(self.ask("/api/words")[1], {"spam": 50, "ham": 49, "words": [], "others": False})

    def test_doubts_in_the_browser(self):
        def learn(key, kind, label, layer=LIVE):
            self.db.learn(key, tokenizer.tokenize(tokenizer.parse(mail(kind, 3, subject="Rechnung für den Dreh im November"))), label, layer)
            with self.db.transaction() as db:
                db.execute("INSERT INTO doubts VALUES(?,?,.95)", (key, label))
        self.assertEqual(self.ask("/api/doubts")[0].status, 401)
        self.login()
        self.assertEqual(self.ask("/api/doubts")[1], [])
        learn("a" * 40, "ham", "spam")
        learn("b" * 40, "ham", "spam", CORPUS)
        learn("c" * 40, "spam", "ham")
        self.db.add_wanted("t", ["c" * 40])
        found = {d["key"][0]: d for d in self.ask("/api/doubts")[1]}
        self.assertEqual(set(found), set("abc"))
        self.assertEqual((found["a"]["subject"], found["a"]["label"], "@" in found["a"]["sender"]), ("rechnung für den dreh november", "spam", True))
        self.assertEqual(self.ask("/api/overview")[1]["doubts"], 3)
        for data in ({"key": "x", "spam": True}, {"key": "a" * 40}, {"key": "a" * 40, "spam": 1}, {"key": ["a"], "spam": True}):
            self.assertEqual(self.ask("/api/doubts", data)[0].status, 404, data)
        id_ = self.judge("spam", .97, "x@y.example", "Betreff", "d" * 40)   # steht auch im Protokoll: dort ebenso berichtigt
        learn("d" * 40, "ham", "spam", CORPUS)
        with mock.patch.object(web.Site, "_move", return_value="moved"):
            self.assertEqual(self.ask("/api/doubts", {"key": "d" * 40, "spam": False})[0].status, 200)
        self.assertEqual(self.db.mail(id_)["truth"], "ham")
        self.write(extra="", password=self.PASSWORD)
        with open(self.config, "a", encoding="utf-8") as f:
            f.write("private = yes\nweb_password = nur-fuer-t\n")
        self.reload()
        self.assertEqual([d["key"][0] for d in self.ask("/api/doubts")[1]], ["b"])   # c gehört t, a vielleicht, b ist eingespielt
        self.assertEqual(self.ask("/api/doubts", {"key": "c" * 40, "spam": True})[0].status, 404)
        self.assertEqual(self.ask("/api/doubts", {"key": "b" * 40, "spam": False})[1], {"result": "learned"})
        self.assertEqual((self.db.learned_as("b" * 40), self.ask("/api/doubts")[1]), (("ham", CORPUS), []))
        admin, self.cookie = self.cookie, self.ask("/api/login", {"password": "nur-fuer-t"})[0].getheader("Set-Cookie").partition(";")[0]
        self.assertEqual((self.ask("/api/doubts")[1], self.ask("/api/overview")[1]["doubts"]), ([], 0))
        self.assertEqual(self.ask("/api/doubts", {"key": "c" * 40, "spam": True})[0].status, 403)
        self.write()
        self.reload()
        self.cookie = admin
        self.assertEqual(self.ask("/api/doubts", {"key": "a" * 40, "spam": True})[1], {"result": "kept"})
        self.assertEqual([d["key"][0] for d in self.ask("/api/doubts")[1]], ["c"])

    def test_the_text_of_a_mail(self):
        """Der Text kommt frisch aus dem Postfach, und nur zu Mails, die man auch sonst sehen darf"""
        raw = b"From: x@y.example\r\nSubject: Betreff\r\nContent-Type: text/html\r\n\r\n<p>Guten Tag</p><a href='https://weg.example/'>hier</a>"
        asked, key = [], "a" * 40
        id_ = self.judge("unsure", .6, "x@y.example", "Betreff", key)
        path = "/api/mails/%d/text" % id_
        self.assertEqual(self.ask(path)[0].status, 401)
        self.login()
        with mock.patch.object(self.site, "_raw", lambda account, *mail: asked.append((account.name, *mail)) or raw):
            self.assertEqual(self.ask(path)[1], {"here": True, "text": "Guten Tag\n\nhier", "cut": False, "links": ["weg.example"], "files": [], "words": []})
            self.assertEqual(asked, [("t", key, "", "x@y.example")])
            self.assertEqual([self.ask(wrong)[0].status for wrong in ("/api/mails/99999/text", "/api/doubts/%s/text" % ("b" * 40), "/api/doubts/x/text", "/api/mails/x/text")], [404] * 4)
            silent = self.judge("ham", .1, "", "", "c" * 40)
            self.assertEqual(self.ask("/api/mails/%d/text" % silent)[0].status, 403)   # Absender und Betreff fehlen mit Absicht
            with mock.patch.object(web, "LETTER", 5):
                self.assertEqual([self.ask(path)[1][part] for part in ("text", "cut")], ["Guten", True])
        self.assertEqual(len(asked), 3)   # verbotene Mails werden gar nicht erst geholt
        with mock.patch.object(self.site, "_raw", side_effect=ConnectionRefusedError()), self.assertLogs("spamdizzle"):
            answer, body = self.ask(path)
        self.assertEqual((answer.status, body["error"]), (502, "Der Text ließ sich gerade nicht holen. Der Server nimmt auf diesem Port keine Verbindung an."))
        # Nicht mehr im Postfach: Dann bleiben die Wörter, die er gelernt hat
        with mock.patch.object(self.site, "_raw", return_value=b""):
            self.assertEqual(self.ask(path)[1], {"here": False, "text": "", "cut": False, "links": [], "files": [], "words": []})
            self.db.learn(key, {"casino", "s:gewinn", "ab", "x9y8z", "url:weg.example", "url:tld:example", "+an:name0"}, "spam")
            self.assertEqual([self.ask(path)[1][part] for part in ("here", "words", "links")], [False, ["casino", "gewinn"], ["weg.example"]])

    def test_nobody_reads_the_mail_of_others(self):
        raw = b"From: x@y.example\r\n\r\nGeheimes"
        with open(self.config, "a", encoding="utf-8") as f:
            f.write("private = yes\nweb_password = nur-fuer-t\n[account:zwei]\nhost = localhost\nuser = z@y.example\npassword = geheim\n")
        self.reload()
        key = "d" * 40
        mine = self.judge("unsure", .6, "x@y.example", "Betreff", key)
        self.db.add_verdicts("zwei", [engine.Judged(1, "e" * 40, "", (), "x@y.example", "Anderes", engine.Verdict("unsure", .6, "gelernt", []))], "behalten")
        other = self.db.verdicts(1)[0][0]
        self.db.learn(key, {"wort"}, "spam")
        with self.db.transaction() as db:
            db.execute("INSERT INTO doubts VALUES(?,'spam',.95)", (key,))
        with mock.patch.object(self.site, "_raw", return_value=raw) as fetched:
            self.login()
            self.assertEqual(self.ask("/api/mails/%d/text" % mine)[0].status, 403)   # privat, auch für den, der den Filter betreibt
            self.assertEqual(self.ask("/api/doubts/%s/text" % key)[0].status, 404)
            self.assertFalse(fetched.called)
            self.assertEqual(self.ask("/api/mails/%d/text" % other)[1]["text"], "Geheimes")
            self.cookie = self.ask("/api/login", {"password": "nur-fuer-t"})[0].getheader("Set-Cookie").partition(";")[0]
            self.assertEqual(self.ask("/api/mails/%d/text" % mine)[1]["text"], "Geheimes")   # die eigene Post
            self.assertEqual([self.ask(path)[0].status for path in ("/api/mails/%d/text" % other, "/api/doubts/%s/text" % key)], [404, 404])
        with mock.patch.object(self.site, "_raw", side_effect=imapbox.LoginError("u@y.example abgelehnt")), self.assertLogs("spamdizzle"):
            self.assertEqual(self.ask("/api/mails/%d/text" % mine)[1]["error"], "Der Text ließ sich gerade nicht holen, dein Postfach ist nicht erreichbar.")

    def test_reading_on_keeps_the_connection(self):
        """Eine Anmeldung für mehrere Mails. Ist die Verbindung inzwischen weg, gibt es eine neue, und nach einer Pause wird sie getrennt"""
        opened, account = [], self.site.account("t")

        class Box:
            broken = closed = False

            def __init__(self, account):
                opened.append(self)

            def close(self):
                self.closed = True

        def look_up(worker, box, *mail):
            if box.broken:
                raise imaplib.IMAP4.abort("weg")
            return b"%d" % opened.index(box)
        reader = web.Reader()
        fetch = lambda account=account: reader.fetch(Box, self.site.cfg, account, self.db, "key", "", "")
        with mock.patch.object(engine.Filter, "prepare", lambda worker, box: worker), mock.patch.object(engine.Filter, "look_up", look_up):
            self.assertEqual([fetch(), fetch()], [b"0", b"0"])
            opened[0].broken = True
            self.assertEqual((fetch(), opened[0].closed), (b"1", True))
            self.assertEqual((fetch(dataclasses.replace(account, user="neu@y.example")), opened[1].closed), (b"2", True))   # anders eingestellt
            with mock.patch.object(web, "READER_RESTS", .05):
                fetch()
                end = time.time() + 5
                while not opened[-1].closed and time.time() < end:
                    time.sleep(.01)
            self.assertEqual((opened[-1].closed, reader.box), (True, None))
            Box.broken = True
            with self.assertRaises(imaplib.IMAP4.abort):
                fetch()
            self.assertEqual((all(box.closed for box in opened), reader.box), (True, None))

    def test_gist(self):
        counts = {"überall": (90, 90), "casino": (9, 0), "s:gewinn": (3, 0), "gewinn": (4, 1), "selten": (1, 0)}
        self.assertEqual(web.gist(["überall", "casino", "s:gewinn", "gewinn", "selten", "von:x", "ab", "+an:x", "a1b2c3"], counts, 200), ["casino", "gewinn", "selten"])
        self.assertEqual(len(web.gist([a + b + "wort" for a in "abcdefghij" for b in "abcdefghij"], {}, 200)), web.GIST)

    def test_remembered(self):
        for subject, words in (("Ihre Rechnung", "ihre rechnung"), ("neu neu neu", "neu"), ("eins zwei drei zwei eins vier", None), ("", "")):
            tokens = tokenizer.tokenize(tokenizer.parse(b"From: X <x@y.example>\r\nSubject: " + subject.encode() + b"\r\n\r\nText"))
            sender, found = web._remembered(tokens)
            self.assertEqual(sender, "x@y.example")
            self.assertEqual(sorted(found.split()) if words is None else found, sorted(set(subject.split())) if words is None else words)
        self.assertEqual(web._remembered([]), ("", ""))

    def test_languages(self):
        for header, code, title in (("de", "de", "Einstellungen"), ("en-US,en;q=0.9", "en", "Settings"), ("fr", "fr", "Réglages"), ("nl,xx", "en", "Settings")):
            answer, page = self.ask("/", headers={"Accept-Language": header})
            self.assertIn('<html lang="%s"' % code, page.decode())
            self.assertIn(title, page.decode())
            self.assertEqual(answer.getheader("Vary"), "Accept-Language, Accept-Encoding, Cookie")
        self.assertEqual(self.ask("/api/overview", headers={"Accept-Language": "en"})[1], {"error": "Please sign in."})
        self.login()
        for code, text in (("de", "Unbekannte Einstellung: quatsch"), ("en", "Unknown setting: quatsch")):
            self.assertEqual(self.ask("/api/settings", {"quatsch": 1}, headers={"Accept-Language": code})[1], {"error": text})
        answer, found = self.ask("/api/settings", {"language": "xx"}, headers={"Accept-Language": "de"})
        self.assertEqual((answer.status, "language" in found["error"]), (400, True))
        self.assertEqual(self.ask("/api/settings", {"language": "es"})[0].status, 200)
        self.reload()
        self.assertIn("Ajustes", self.ask("/", headers={"Accept-Language": "de"})[1].decode())   # festgelegt geht vor
        self.assertEqual(self.ask("/api/mails/77", headers={"Accept-Language": "de"})[0].status, 404)
        for code in language.LANGUAGES[1:]:
            self.assertGreater(len(self.ask("/%s.json" % code)[1]["page"]), 400)

    def test_own_access_needs_its_own_password(self):
        for password in ("kurz", self.PASSWORD):
            self.write()
            with open(self.config, "a", encoding="utf-8") as f:
                f.write("web_password = %s\n" % password)
            with self.assertRaises(config.ConfigError):
                config.load(self.config)

    def test_change_password(self):
        self.login()
        with mock.patch.object(web.time, "sleep"):
            self.assertEqual(self.ask("/api/password", {"old": "falsch", "new": "neu-und-lang"})[0].status, 403)
        for new in ("kurz", None, 123456789, ["neu-und-lang"]):
            self.assertEqual(self.ask("/api/password", {"old": self.PASSWORD, "new": new})[0].status, 400)
        answer, _ = self.ask("/api/password", {"old": self.PASSWORD, "new": "neu-und-lang"})
        self.assertEqual(self.ask("/api/overview")[0].status, 401)   # alle anderen sind abgemeldet
        self.cookie = answer.getheader("Set-Cookie").partition(";")[0]
        self.assertEqual(self.ask("/api/overview")[0].status, 200)
        self.assertEqual(config.load(self.config).web.password, "neu-und-lang")

    def test_one_dropped_connection_is_no_trouble(self):
        box = mock.Mock()
        for outcome, times in (([imaplib.IMAP4.abort("EOF"), box], 2), ([box], 1)):
            with mock.patch.object(web, "Mailbox", side_effect=outcome) as connect:
                self.assertIs(self.site.open(self.account()), box)
            self.assertEqual(connect.call_count, times)
        with mock.patch.object(web, "Mailbox", side_effect=imapbox.LoginError("x")) as connect:   # nie doppelt falsch anmelden
            self.assertRaises(imapbox.LoginError, self.site.open, self.account())
        self.assertEqual(connect.call_count, 1)

    def test_mail_server_trouble_is_reported(self):
        self.login()
        id_ = self.judge("unsure", 0.7)
        with mock.patch.object(web, "Mailbox", side_effect=imapbox.LoginError("Anmeldung abgelehnt: x")):
            answer, body = self.ask("/api/mails/%d" % id_, {"spam": True})
        self.assertEqual(answer.status, 502)
        self.assertIn("Anmeldung abgelehnt", body["error"])
        self.assertIsNone(self.db.mail(id_)["fixed"])

    def test_taken_port_does_not_stop_the_filter(self):
        with socket.socket() as other:
            other.bind(("127.0.0.1", 0))
            other.listen(1)
            self.write(extra="")
            config.edit(self.config, {"web": {"port": str(other.getsockname()[1])}, "account:t": None})
            running = service.Service(self.config, self.db)
            with self.assertLogs("spamdizzle", "ERROR") as log, mock.patch.object(service, "WATCH_SECONDS", .05):
                self.assertEqual(running.run(.3), 0)
            self.assertEqual(len(log.output), 1)
            self.assertIn("schon belegt", log.output[0])

    def test_odd_address_does_not_stop_the_filter(self):
        for listen in ("0.0.0.0  # auch von anderen Geräten aus erreichbar, etwa vom Telefon im Heimnetz aus", "a..b", "x" * 80, "127.0.0.1:8377", "[::1]:8377"):
            config.edit(self.config, {"web": {"listen": listen}, "account:t": None})
            running = service.Service(self.config, self.db)
            with self.assertLogs("spamdizzle", "ERROR") as log, mock.patch.object(service, "WATCH_SECONDS", .05):
                self.assertEqual(running.run(.2), 0, listen)
            self.assertEqual(("in die Zeile port" in log.output[0], len(log.output)), ("8377" in listen, 1))
            self.write()

    def test_new_own_address_restarts_the_others(self):
        """Jeder Worker prüft gegen die eigenen Adressen aller Postfächer."""
        running = service.Service(self.config, self.db)
        with mock.patch.object(engine.Worker, "start"):
            running.adapt(0)
            first = running.worker("t")
            running.adapt(0)
            self.assertIs(running.worker("t"), first)
            running.edit({"account:neu": {"host": "h", "user": "ich@neu.example", "password": "p"}})
            running.adapt(0)
        self.assertIsNot(running.worker("t"), first)
        self.assertIn("ich@neu.example", running.worker("t").filter.own)

    def test_new_port_frees_the_old_one(self):
        def taken(port):
            with socket.socket() as probe:
                return probe.connect_ex(("127.0.0.1", port)) == 0
        ports = []
        for _ in range(2):
            with socket.socket() as free:
                free.bind(("127.0.0.1", 0))
                ports.append(free.getsockname()[1])
        running = service.Service(self.config, self.db)
        self.addCleanup(running.close_web)
        for port, shown in ((ports[0], [True, False]), (ports[1], [False, True])):
            running.edit({"web": {"listen": "127.0.0.1", "port": str(port)}})
            running.open_web()
            self.assertEqual([taken(p) for p in ports], shown)
        server = running.server
        running.open_web()
        self.assertIs(running.server, server)   # nichts geändert, also derselbe
        running.edit({"web": {"password": None}})
        running.open_web()
        self.assertEqual(([taken(p) for p in ports], running.server), ([False, False], None))

    def test_waiting_costs_nothing_and_ends_at_once(self):
        """Sonst liefe entweder ein Kern heiß, oder eine Änderung im Browser wartete auf die nächste Runde."""
        running = service.Service(self.config, self.db)
        with mock.patch.object(running, "open_web"), mock.patch.object(running, "sync_books") as rounds, mock.patch.object(service, "WATCH_SECONDS", .1):
            running.signal.wake()   # ein alter Weckruf zählt nur einmal
            self.assertFalse(running.wait(time.monotonic() + .5))
            self.assertLess(rounds.call_count, 9)
        for change in (lambda: running.edit({"filter": {"spam_threshold": "0.95"}}), running.renew):
            with mock.patch.object(running, "open_web"), mock.patch.object(service, "WATCH_SECONDS", 20):
                timer = threading.Timer(.2, change)
                timer.start()
                start = time.monotonic()
                self.assertTrue(running.wait(start + 20))
                self.assertLess(time.monotonic() - start, 5)
                timer.join()

    def test_one_backup_at_a_time(self):
        running, go = service.Service(self.config, self.db), threading.Event()
        with mock.patch.object(self.db, "due", return_value=True), mock.patch.object(service, "keep", lambda store: go.wait(20)):
            running.back_up()
            first = running.keeping
            running.back_up()
            self.assertIs(running.keeping, first)
            go.set()
            first.join()
            running.back_up()
            self.assertIsNot(running.keeping, first)
            running.keeping.join()
        with mock.patch.object(self.db, "due", return_value=False), mock.patch.object(service, "keep") as keep:
            running.back_up()
            keep.assert_not_called()

    def test_word_goes_out_when_wanted(self):
        """Ob jemand Bescheid haben will, wird bei jeder Runde neu gefragt, und es ist nur eine Nachricht zugleich unterwegs"""
        running, go = service.Service(self.config, self.db), threading.Event()
        running.workers = [mock.Mock()]
        news = {"t": "gestört"}
        with mock.patch.object(running.alarm, "look", return_value=news) as look, mock.patch.object(running.alarm, "tell", side_effect=lambda *args: go.wait(20)) as tell:
            running.alarm.since["t"] = 5
            running.sound()   # niemand will es wissen
            self.assertEqual((look.call_count, tell.call_count, running.telling, dict(running.alarm.since)), (0, 0, None, {}))
            running.watch.cfg = dataclasses.replace(running.cfg, alert="t")
            running.alarm.since["t"] = 5
            running.sound()
            first = running.telling
            running.sound()
            self.assertEqual((look.call_count, dict(running.alarm.since), running.telling is first), (1, {"t": 5}, True))
            go.set()
            first.join()
            tell.assert_called_once_with(running.cfg, running.workers, news)
            look.return_value = {"t": ""}
            running.sound()   # nichts Neues
            self.assertEqual((look.call_count, tell.call_count), (2, 1))

    def test_closed_means_closed(self):
        running = service.Service(self.config, self.db)
        with socket.socket() as one:
            one.bind(("127.0.0.1", 0))
            port = one.getsockname()[1]
        running.edit({"web": {"listen": "127.0.0.1", "port": str(port)}})
        before = set(threading.enumerate())
        running.open_web()
        socket.create_connection(("127.0.0.1", port), 5).close()
        there = set(threading.enumerate()) - before
        running.close_web()
        for thread in there:
            thread.join(5)
        self.assertEqual((running.server, running.bound, [t for t in there if t.is_alive()]), (None, None, []))
        self.assertRaises(ConnectionRefusedError, socket.create_connection, ("127.0.0.1", port), 5)

    def test_damage_seen_while_saving(self):
        for error, broken in ((sqlite3.DatabaseError("database disk image is malformed"), True), (sqlite3.OperationalError("database or disk is full"), False), (OSError(28, "x"), False)):
            self.db.broken = False
            with mock.patch.object(self.db, "keep", side_effect=error), self.assertLogs("spamdizzle", "WARNING"):
                service.keep(self.db)
            self.assertEqual(self.db.broken, broken, error)
        self.db.broken = False

    def test_exit_code(self):
        """Nur gestörte Postfächer zählen. Eines, das gerade erst verbindet, ist noch keines."""
        soon, late = time.monotonic() + 60, time.monotonic() - 1
        for healthy, patience, problem, code in ((True, late, "", 0), (False, soon, "", 0), (False, soon, "Passwort falsch", 1), (False, late, "", 1)):
            self.db.set("scolded", "0")   # siehe test_the_task_complains_once_a_day
            running = service.Service(self.config, self.db)
            running.workers = [mock.Mock(healthy=healthy, patience=patience, problem=problem)]
            with mock.patch.object(running, "adapt"), mock.patch.object(running, "wait", return_value=False), mock.patch("signal.signal"):
                self.assertEqual(running.run(0), code, (healthy, patience == soon, problem))

    def test_new_mailbox_is_registered_first(self):
        """Sonst stünden bei einem fremden Postfach Absender und Betreff da, bis der Filter neu startet."""
        running = service.Service(self.config, self.db)
        with mock.patch.object(engine.Worker, "start"):
            running.edit({"account:anna": {"host": "h", "user": "anna@x.example", "password": "p", "private": "yes"}})
            running.adapt(0)
        self.assertEqual(self.db.private(), {"anna"})

    def test_nothing_to_do(self):
        config.edit(self.config, {"web": None, "account:t": None})
        self.assertRaises(config.ConfigError, service.Service(self.config, self.db).run, 1)


class EvaluateTest(unittest.TestCase):
    def test_rehearsal(self):
        samples = []
        for kind in ("spam", "ham"):
            for n in range(100):
                msg = tokenizer.parse(mail(kind, n))
                samples.append((kind, tokenizer.message_key(msg), tokenizer.tokenize(msg), "a", "b", n))
        results, together = evaluate.rehearse(samples)
        self.assertTrue(together)
        hit, spam, wrong, ham = evaluate.rates(results, 0.95)
        self.assertEqual((spam, wrong, ham), (50, 0, 50))
        self.assertGreater(hit, 47)
        self.assertTrue(all(r[4] for r in results if r[1] == "spam"))
        self.assertFalse(any(r[4] for r in results if r[1] == "ham"))

    def test_nothing_from_the_future(self):
        """Beurteilt werden die jüngeren, und nie mit etwas, das erst danach kam."""
        mails = [(kind, "%s%02d" % (kind, n), ["w%s%d" % (kind, n)], "", "%s %d" % (kind, n), 1000 + n) for kind in ("spam", "ham") for n in range(50)]
        seen = []

        def train(known):
            seen.append([(spam, int(re.sub(r"\D", "", tokens[0]))) for spam, tokens in known])
        with mock.patch.object(evaluate.model, "train", side_effect=train):
            results, together = evaluate.rehearse(random.Random(3).sample(mails, 100))
        self.assertTrue(together)
        self.assertEqual(sorted(int(r[3].split()[1]) for r in results if r[1] == "spam"), list(range(25, 50)))
        self.assertEqual(sum(r[1] == "ham" for r in results), 25)
        self.assertEqual(len(seen), evaluate.STEPS)
        self.assertEqual(seen[0], [(spam, n) for spam in (True, False) for n in range(25)])
        for known in seen:
            size = len(known) // 2
            self.assertEqual(known, [(spam, n) for spam in (True, False) for n in range(size)])
        self.assertEqual(len(seen[-1]), 2 * 48)
        few, together = evaluate.rehearse([mails[0], mails[50]])   # auch mit fast nichts kein Fehler
        self.assertEqual(([r[0] for r in few], together), ([.5, .5], False))

    def test_rehearsal_decides_like_the_filter(self):
        """Auch bei diskreten Postfächern, aus denen kein Absender mitkommt, und mit denselben Vorsichtsmaßnahmen wie im Betrieb"""
        def sample(kind, n, sender, *more):
            return kind, "%s%d" % (kind, n), {"w%s" % kind, "from:" + sender, "from:local:x@y", "from:@" + sender.split("@")[1], "auth:pass", *more}, "", "", n, kind == "spam" and n < 5
        samples = [sample("spam", n, "pest@neu.example", "erst%d" % n) for n in range(40)] + [sample("ham", n, "eva@firma.example") for n in range(40)]
        taught = []

        def train(known, real=evaluate.model.train):
            known = list(known)
            taught.append(known)
            return real(known)
        for value, spam, ham in ((.95, .95, .5), (.6, 1, 0), (.2, .2, 0)):   # Vertrauen genügt nicht mehr für 0, und bekannter Spam wird 1
            taught.clear()
            with mock.patch.object(evaluate.model, "judge", return_value=(value, [])), mock.patch.object(evaluate.model, "train", side_effect=train):
                results, _ = evaluate.rehearse(samples, .9)
            self.assertEqual({(r[1], r[0]) for r in results}, {("spam", spam), ("ham", ham)})
            self.assertEqual({r[5] for r in results}, {False})
            late = [tokens for is_spam, tokens in taught[-1] if is_spam][-5:]
            self.assertEqual({"from:pest@neu.example" in tokens for tokens in late}, {spam < .9})
            self.assertEqual({any(t.startswith("erst") for t in tokens) for tokens in late}, {spam < .9})
        with mock.patch.object(evaluate, "MODEL_MAILS", 7), mock.patch.object(evaluate.model, "train", side_effect=train):
            taught.clear()
            evaluate.rehearse(samples)
        self.assertEqual({len(known) for known in taught}, {14})   # wie im Betrieb nur die jüngsten

    def test_how_sure_that_is(self):
        """Kein Fehler unter 955 Mails heißt nicht, dass es nie einen gibt"""
        for wrong, ham, most in ((0, 955, .00313), (1, 2538, .00187), (0, 100000, .00003), (3, 10, .60662), (5, 5, 1), (0, 0, 1)):
            self.assertAlmostEqual(evaluate.ceiling(wrong, ham), most, places=5)

    def test_young_junk_and_old_inbox(self):
        """Der Spamordner reicht oft nur ein paar Wochen zurück, der Posteingang Jahre. Alte Mails mit Spam von heute zu beurteilen wäre geschummelt."""
        day = {"spam": lambda n: 1000 + n, "ham": lambda n: 10 * n + 60}
        mails = [(kind, "%s%03d" % (kind, n), ["w%d" % day[kind](n)], "", "%s %d" % (kind, day[kind](n)), day[kind](n)) for kind in ("spam", "ham") for n in range(100)] + [("ham", "x%d" % n, ["w%d" % (1045 + n)], "", "ham %d" % (1045 + n), 1045 + n) for n in range(20)]
        seen = []

        def train(known):
            seen.append(max(int(tokens[0][1:]) for _, tokens in known))
        with mock.patch.object(evaluate.model, "train", side_effect=train):
            results, together = evaluate.rehearse(mails)
        self.assertTrue(together)
        judged = [int(r[3].split()[1]) for r in results]
        self.assertEqual((min(judged), len(judged), sum(r[1] == "spam" for r in results)), (1050, 66, 50))
        self.assertEqual(seen, sorted(seen))
        self.assertLess(seen[0], 1050)
        apart = [(kind, "%s%d" % (kind, n), ["w%d" % n], "", "", n + 500 * (kind == "spam")) for kind in ("spam", "ham") for n in range(100)]   # hier trafen sie sich nie
        results, together = evaluate.rehearse(apart)
        self.assertEqual((together, len(results)), (False, 100))
        moved = [(kind, "%s%02d" % (kind, n), ["w%s" % kind], "", "", 1000) for kind in ("spam", "ham") for n in range(30)] + [("ham", "neu", ["wham"], "", "", 2000)]   # nach einem Umzug: alle am selben Tag
        results, together = evaluate.rehearse(moved)
        self.assertEqual((together, sum(r[1] == "spam" for r in results)), (False, 15))
        self.assertTrue(all((r[0] > .5) == (r[1] == "spam") for r in results))


if __name__ == "__main__":
    unittest.main()
