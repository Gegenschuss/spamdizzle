"""Erfundene Mails und die vollständige Liste ihrer Merkmale (merkmale.json).

Ändert sich daran etwas, wertet der Filter Mails anders aus als bisher. Dann gehört tokenizer.VERSION erhöht, sonst passt das
Gelernte nicht mehr zu dem, was er in neuen Mails findet. Danach: python3 -m tests.merkmale
"""

import base64
import json
import os

from spamdizzle import tokenizer

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "merkmale.json")


def _mail(head, body="", charset="utf-8"):
    return (head.strip("\n") + "\n\n" + body).replace("\n", "\r\n").encode(charset)


def _parts(head, *parts, kind="mixed"):
    return _mail(head.strip("\n") + '\nMIME-Version: 1.0\nContent-Type: multipart/%s; boundary="=_Part_12.AbC"' % kind,
                 "".join("--=_Part_12.AbC\n%s\n" % part.strip("\n") for part in parts) + "--=_Part_12.AbC--\n")


MAILS = {
    "schlicht": _mail("""
From: Anna Beispiel <anna@kunde.example>
To: Team <team@studio.example>, max.muster@studio.example
Cc: chef@studio.example
Subject: Re: Drehplan für Dienstag
Date: Tue, 01 Dec 2026 10:15:00 +0100 (CET)
Message-ID: <20261201.AbC12@kunde.example>
In-Reply-To: <1@studio.example>
References: <1@studio.example>
User-Agent: Thunderbird/128.0
Content-Type: text/plain; charset=utf-8""", """
Hallo Max,

passt der Termin? Ruf an: +49 30 1234567 oder schreib an orga@kunde.example.
Unterlagen: https://dateien.kunde.example:8443/a/b?token=1

Größe und Straße wie besprochen, das Hintergrundbeleuchtungsanlagenproblem auch.
"""),
    "newsletter": _parts("""
Return-Path: <bounce-123@versand.example>
Received: from mx.fremd.example (unknown [203.0.113.77]) by mx.studio.example with ESMTPS; Tue, 1 Dec 2026 09:00:01 +0100
Received: from app (localhost [127.0.0.1]) by mx.fremd.example; Tue, 1 Dec 2026 09:00:00 +0100
Received: from [192.168.1.4] by app; Tue, 1 Dec 2026 08:59:59 +0100
Authentication-Results: mx.studio.example; spf=pass smtp.mailfrom=versand.example; dkim=pass header.d=versand.example; dmarc=none
X-Spam-Flag: NO
X-Spamd-Bar: ++++++
X-Spam-Score: 4.5
X-Campaign: 77
From: =?utf-8?q?Gro=C3=9Fe_Angebote?= <news12@shop.example>
Reply-To: antwort@anders.example
To: max.muster@studio.example
Subject: =?utf-8?b?8J+OgSBOVVIgSEVVVEU6IE1BWC5NVVNURVJAc3R1ZGlvLmV4YW1wbGUgR0VXSU5OVA==?=
Date: Tue, 1 Dec 2026 08:59:58 +0000
Message-ID: <AAA-bbb.123456@versand.example>
List-Id: Angebote <angebote.shop.example>
List-Unsubscribe: <https://versand.example/ab>
List-Unsubscribe-Post: List-Unsubscribe=One-Click
X-Mailer: MassenMailer 3""",
                         "Content-Type: text/plain\n\nNur heute!! 50 % Rabatt, 19,99 € statt $ 40",
                         """Content-Type: text/html; charset=UTF-8

<html><head><title>weg</title><style>.x{}</style></head><body style="font-family: 'Fira Sans', Arial; color:#AA00ff">
<!-- Kommentar --><div style="display:none">Vorschau versteckt</div><table><tr><td class="kopf breit">Nur
<b>he</b>ute</td></tr></table><img src="https://bilder.shop.example/a.png"><a href="https://klick.versand.example/x/9?u=1&amp;c=2">www.shop.example</a>
<a href="https://klick.versand.example/x/9?u=2"><span>hier</span></a><script>böse()</script><form action="http://203.0.113.9/los">Los</form></body></html>""",
                         kind="alternative"),
    "gefälscht": _parts("""
From: "service@bank.example" <kontakt@xn--bnk-gla.example>
To: undisclosed-recipients:;
Subject:
Message-ID: <x@bank.example>
Authentication-Results: mx.studio.example; spf=softfail smtp.mailfrom=bank.example; dmarc=fail header.from=xn--bnk-gla.example""",
                        "Content-Type: text/html\n\n<img src=cid:1><p>Zum Konto</p><a href=http://xn--bnk-gla.example:8080/l>bank.example/login</a>",
                        "Content-Type: application/zip; name=\"Rechnung.pdf.zip\"\nContent-Disposition: attachment\n\nUEs=",
                        "Content-Type: application/octet-stream\nContent-Disposition: attachment\n\nx"),
    "getarnt": _mail("""
From: max.muster <a1@xyz.example>
To: max.muster@studio.example
Subject: AW: Konto
Date: Tue, 1 Dec 2026 08:59:58
Content-Type: text/plain; charset=koi8-r""", "Gеwinn аuszahlen: bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq, WhatsApp 0170 / 123 45 67. Abmelden per Antwort. Wer? Wie? Was? Wo?",
                     "koi8-r"),
    "zerstückelt": _mail("""
From: x@y.example
To: %s
Subject: Hallo
Date: Tue, 1 Dec 2026 08:59:58 -0500
Content-Type: text/html; charset=utf-8""" % ", ".join("p%d@studio.example" % i for i in range(12)),
                         "<div>V\u200bi\u200ba\u200bg\u200br\u200ba ohne</div><p>P\u200brofit&#0000128;&euro;<span style='font-size:0'>unsichtbar</span></p><!-- offen <i>gelesen</i>"),
    "nur ein bild": _mail("""
From: x@y.example
Subject: BILDER DES TAGES
Content-Type: text/html
Content-Transfer-Encoding: base64""", base64.encodebytes(b'<a href="https://t.y.example/1"><img src="https://i.y.example/2.jpg"></a>').decode("ascii")),
    "zwei fassungen": _parts("""
From: =?utf-8?b?UNCweVBhbA==?= <service@y.example>
Subject: =?utf-8?b?R9C1d2lubg==?=""",
                             "Content-Type: text/plain\n\nEin harmloser Brief von Tante Erna, der nichts mit alledem zu tun hat, was man in Wirklichkeit zu sehen bekommt.",
                             "Content-Type: text/html\n\n<p>" + " ".join("gewinn%s bonus%s" % (c, c) for c in "abcdefghijkl") + "</p>", kind="alternative"),
    "leer": _mail("Subject: \nContent-Type: application/pdf", "x"),
}


def now():
    return {"version": tokenizer.VERSION, "mails": {name: sorted(tokenizer.tokenize(tokenizer.parse(raw), "mx.studio.example"))
                                                    for name, raw in MAILS.items()}}


if __name__ == "__main__":
    with open(PATH, "w", encoding="utf-8") as f:
        json.dump(now(), f, ensure_ascii=False, indent=0)
        f.write("\n")
