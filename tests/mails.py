"""Künstliche Mails für die Tests."""

import random

SPAM_WORDS = ("gewinn casino bonus gratis rolex viagra kredit sofort klicken gewinner lotterie erbschaft million "
              "investment krypto rendite abnehmen wunder angebot exklusiv garantiert auszahlung freispiele").split()
HAM_WORDS = ("schnitt rohschnitt termin freigabe projekt drehplan sprecher untertitel korrektur animation storyboard "
             "kunde angebot rechnung export datei server besprechung feedback farbkorrektur tonmischung").split()
COMMON = "hallo bitte danke heute morgen gruss anbei noch einmal gerne schauen antwort woche".split()


def mail(kind, n, sender=None, subject=None, body=None, headers=""):
    rnd = random.Random("%s-%s" % (kind, n))
    words = SPAM_WORDS if kind == "spam" else HAM_WORDS
    text = body or " ".join(rnd.choices(words, k=25) + rnd.choices(COMMON, k=15))
    address = sender or ("promo%d@win-%d.example" % (n, n % 7) if kind == "spam" else "team%d@agentur.example" % (n % 9))
    return ("From: Absender <%s>\r\nTo: ich@studio.example\r\nSubject: %s\r\n"
            "Date: Mon, 01 Dec 2025 10:00:%02d +0100\r\nMessage-ID: <%s-%d@%s>\r\n%s"
            "Content-Type: text/plain; charset=utf-8\r\n\r\n%s\r\n" % (
                address, subject or " ".join(rnd.choices(words, k=4)), n % 60, kind, n,
                address.split("@")[1], headers, text)).encode("utf-8")
