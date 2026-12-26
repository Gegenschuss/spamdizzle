"""Wochenbericht: eine kurze Mail, die der Filter auf Wunsch selbst in den Posteingang legt. Verschickt wird nichts.

Beide Maschinen berichten über dieselbe volle Woche unter derselben Message-ID, daran erkennt jede, ob es ihn schon gibt.
"""

import datetime
import email.headerregistry
import email.message
import email.policy
import hashlib
import html
import os
import re
import time

from . import language
from .store import DONE

HOUR = 7       # montags ab sieben
CLOSEST = 8    # so viele knappe Fälle stehen höchstens darin
CLEAR = 0.99   # ab hier gibt es nichts mehr nachzusehen
_DAYS = {"de": "%d.%m.", "en": "%d %b"}   # sonst Tag/Monat
_ID = re.compile(r"<(week\.[0-9]{8}\.[0-9a-f]{12}|alarm\.[0-9a-f]{12}\.[0-9]{14})@spamdizzle\.invalid>")   # auch die Nachricht über eine Störung


def week(now=None):
    """Der Montag der letzten vollen Woche. Montags vor sieben ist es noch die davor."""
    day = datetime.datetime.fromtimestamp(time.time() if now is None else now) - datetime.timedelta(hours=HOUR)
    return day.date() - datetime.timedelta(days=day.weekday() + 7)


def span(monday):
    """(Beginn, Ende) dieser Woche in Sekunden"""
    return tuple(datetime.datetime.combine(monday + datetime.timedelta(days=n), datetime.time()).timestamp() for n in (0, 7))


def message_id(account, monday):
    owner = hashlib.sha256(account.owner().encode()).hexdigest()[:12]
    return "<week.%s.%s@spamdizzle.invalid>" % (monday.strftime("%Y%m%d"), owner)


def is_report(msg):
    """Aus ihm darf nichts gelernt werden, er handelt ja von Spam. Fälschen lässt er sich nicht: Was wirklich verschickt
    wurde, trägt mindestens den Received-Eintrag des eigenen Servers."""
    return not msg.get_all("Received") and bool(_ID.fullmatch(str(msg.get("Message-ID", "")).strip()))


def _defused(text):
    """Aus Adressen in Betreffzeilen machen Mailprogramme sonst von selbst Links. Ein unsichtbares Zeichen verhindert das."""
    return re.sub(r"(?<=\w)([.@])(?=\w)|(:)(?=//)", lambda m: m.group() + "\u2060", text)


def write(account, words, serious, monday, rows, name="Dieter", photo=b"", medals=()):
    """rows: [(label, action, truth, score, sender, subject)] dieser Woche. name, photo, medals: siehe mascot.py
    -> Mail als Bytes, oder None, wenn nichts war"""
    if not rows:
        return None

    def tell(funny, plain, *values):
        return words.fill(plain if serious else funny, values, name)

    moved = [r for r in rows if r[0] == "spam" and r[1] in DONE]
    unsure = [r for r in rows if r[0] == "unsure"]
    wrong = [r for r in rows if r[0] != "unsure" and r[2] not in (None, r[0])]
    named = lambda some: [r for r in some if r[4] or r[5]]   # in fremden Postfächern steht beides nicht immer fest
    closest = sorted(named(r for r in moved if r[2] != "ham" and r[3] < CLEAR), key=lambda r: r[3])[:CLOSEST]
    waiting = sorted(named(r for r in unsure if r[2] is None), key=lambda r: -r[3])[:CLOSEST]
    form = _DAYS.get(account.report, "%d/%m")
    first, last = (d.strftime(form) for d in (monday, monday + datetime.timedelta(days=6)))
    title = tell("Wochenbericht von Dieter: 1 Mal Dosenfleisch", "Wochenbericht: 1 Mail als Spam aussortiert") if len(moved) == 1 else \
        tell("Wochenbericht von Dieter: %s Mal Dosenfleisch", "Wochenbericht: %s Mails als Spam aussortiert", len(moved))
    hello = tell("Moin, hier ist Dieter. Das war meine Woche vom %s bis %s:", "Die Woche vom %s bis %s in Zahlen:", first, last)
    figures = [(tell("Beschnuppert", "Geprüft"), len(rows)), (tell("Verputzt", "In den Spamordner verschoben"), len(moved)),
               (tell("Riecht komisch", "Unsicher"), len(unsure)),
               (tell("Danebengebissen", "Falsch eingeordnet, von dir berichtigt"), len(wrong))]
    if medals and medals[0] and not serious:
        figures.append((tell("Medaillen am Blech", "Medaillen am Blech"), tell("%s von %s, neu: %s", "%s von %s, neu: %s", *medals) if medals[2] else
                        tell("%s von %s", "%s von %s", *medals)))
    parts = []
    if closest:
        parts.append((tell("Hier war ich mir am wenigsten sicher. War etwas Gutes dabei, zieh es aus dem Spamordner zurück in den Posteingang. Daraus lerne ich.",
                           "Bei diesen Mails im Spamordner war das Urteil am knappsten. War etwas Erwünschtes dabei, zieh es zurück in den Posteingang. Daraus lernt der Filter."), closest))
    elif moved and not named(moved):
        parts.append((tell("Von wem sie waren, verrate ich nicht: In diesem Postfach schreibe ich Absender und Betreff nicht auf.",
                           "Absender und Betreff werden für dieses Postfach nicht aufgeschrieben."), []))
    if waiting and account.maybe_folder:
        parts.append((tell("Die hier liegen mir noch quer. Du findest sie im Ordner „%s“ oder im Posteingang. Zieh Spam in den Spamordner und Gutes in den Posteingang.",
                           "Diese Mails blieben unsicher. Sie liegen im Ordner „%s“ oder im Posteingang. Zieh Spam in den Spamordner und Erwünschtes in den Posteingang.",
                           account.maybe_folder), waiting))
    elif waiting:
        parts.append((tell("Die hier liegen mir noch quer. Ist etwas davon Spam, zieh es in den Spamordner.",
                           "Diese Mails blieben unsicher im Posteingang. Ist etwas davon Spam, zieh es in den Spamordner."), waiting))
    foot = tell("Diese Mail hat niemand verschickt. Dieter hat sie hier hingelegt, und zwar nur hier. Abbestellen: in der Weboberfläche beim Postfach.",
                "Diese Mail wurde nicht verschickt, spamdizzle hat sie direkt in dieses Postfach gelegt. Abbestellen: in der Weboberfläche beim Postfach.") if not account.web_password else \
        tell("Diese Mail hat niemand verschickt. Dieter hat sie hier hingelegt, und zwar nur hier. Abbestellen: in der Weboberfläche unter „Einstellungen“.",
             "Diese Mail wurde nicht verschickt, spamdizzle hat sie direkt in dieses Postfach gelegt. Abbestellen: in der Weboberfläche unter „Einstellungen“.")
    nothing = tell("(ohne Betreff)", "(ohne Betreff)")
    lists = [(text, [(_defused(r[4]) or "?", _defused(r[5]) or nothing) for r in some]) for text, some in parts]

    msg = email.message.EmailMessage(policy=email.policy.SMTP.clone(cte_type="7bit"))
    msg["From"] = email.headerregistry.Address("spamdizzle" if serious else name, "spamdizzle" if serious else "dieter", "spamdizzle.invalid")
    to = account.user if re.fullmatch(r"[\x21-\x7e]+@[\w.-]+", account.user, re.A) else ""
    if to:
        msg["To"] = to
    msg["Subject"] = title
    msg["Date"] = datetime.datetime.now(datetime.timezone.utc)
    msg["Message-ID"] = message_id(account, monday)
    msg["Auto-Submitted"] = "auto-generated"
    msg.set_content("\n\n".join([hello, "\n".join("%s: %s" % f for f in figures)] + [
        "\n".join([text] + ["\n- %s\n  %s" % mail for mail in some]) for text, some in lists] + ["-- \n" + foot]) + "\n")
    own = bool(photo)
    if not serious and photo == b"":
        with open(os.path.join(language.FOLDER, "dieter-dezember.png" if datetime.date.today().month == 12 else "dieter.png"), "rb") as f:
            photo = f.read()
    pictured = 0 if serious or not photo else 144 if own else 128   # Höhe. Um ein eigenes Kostüm ist etwas mehr Rand.
    msg.add_alternative(_page(account.report, serious, pictured, title, hello, figures, lists, foot), subtype="html")
    if pictured:
        msg.get_payload()[1].add_related(photo, "image", "png", cid="<dieter>", disposition="inline", filename="dieter.png")
    return msg.as_bytes()


def _page(code, serious, pictured, title, hello, figures, lists, foot):
    """Mailprogramme können wenig: Tabellen, Stile an jedem Element, keine Stilvorlagen."""
    e = html.escape
    ink, dim, line, tint = ("#1f2a24", "#5d6a63", "#d9dfdb", "#f1f4f2") if serious else ("#3b0a18", "#80505e", "#f3cdd5", "#ffe9ed")
    out = ['<!DOCTYPE html><html lang="%s"><head><meta charset="utf-8"><title>%s</title></head><body style="margin:0;padding:24px 16px;background:#ffffff;color:%s;'
           'font:16px/1.5 -apple-system,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif"><div style="max-width:600px;margin:0 auto">' % (code, e(title), ink)]
    if pictured:
        out.append('<img src="cid:dieter" height="%d" alt="" style="display:block;margin:0 0 12px">' % pictured)
    out.append('<h1 style="margin:0 0 8px;font-size:24px;line-height:1.25">%s</h1><p style="margin:0 0 16px">%s</p>' % (e(title), e(hello)))
    out.append('<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%%;background:%s;border-radius:8px;margin:0 0 24px">' % tint)
    for i, (name, number) in enumerate(figures):
        edge = "" if i == len(figures) - 1 else "border-bottom:1px solid " + line
        out.append('<tr><td style="padding:10px 16px;%s">%s</td><td align="right" style="padding:10px 16px;%s"><b>%s</b></td></tr>' % (edge, e(name), edge, e(str(number))))
    out.append("</table>")
    for text, mails in lists:
        out.append('<p style="margin:0 0 8px">%s</p>' % e(text))
        out += ['<div style="padding:8px 0;border-top:1px solid %s;word-break:break-word"><b>%s</b><br><span style="color:%s">%s</span></div>'
                % (line, e(subject), dim, e(sender)) for sender, subject in mails]
        out.append('<div style="height:24px"></div>')
    out.append('<p style="margin:0;font-size:13px;color:%s">%s</p></div></body></html>' % (dim, e(foot)))
    return "".join(out)
