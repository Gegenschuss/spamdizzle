# Änderungen

Deutsch zuerst, English below.

## Noch nicht veröffentlicht / Unreleased

- **Auf dem iPhone:** Als App vom Home-Bildschirm verblasste unter iOS 27 die oberste Zeile. Jetzt ist sie scharf, und die Statusleiste hat die
  Farbe der Seite. Auf schmalen Geräten passt die Hilfe wieder in die Leiste.
- **Auf den Home-Bildschirm legen:** Hilfe und Demo beschreiben den Weg, wie er seit iOS 26 ist: „Teilen“ steckt dort im Menü neben der Adresse.
- **Mails:** Im Text hat jeder Absatz seine eigene Leserichtung, etwa bei Deutsch und Arabisch in einer Mail. Kurze Absender stehen ohne Lücke da.

- **On the iPhone:** opened as an app from the home screen, the top line faded under iOS 27. It is sharp now, and the status bar takes the colour
  of the page. On narrow devices the help fits into the bar again.
- **Adding it to the home screen:** the help and the demo describe the way as it has been since iOS 26: Share is in the menu next to the address.
- **Emails:** in the text every paragraph has its own reading direction, as with English and Arabic in one email. Short senders have no gap.

## 1.3.1 (2026-12-30)

- **Text der Mail:** Neben jeder Entscheidung steht jetzt der Text der Mail, erst gekürzt und mit „Mehr anzeigen“ ganz, dazu, wohin die Links
  führen und wie die Anhänge heißen. Er kommt beim Öffnen frisch aus dem Postfach, die Mail bleibt dabei ungelesen, und gespeichert wird er nicht.
  Bilder lädt der Filter keine, und Links lassen sich nicht anklicken. Bei Postfächern, die jemand anderem gehören, bleibt der Text verborgen.
- **Zweifel:** Die Mails lassen sich jetzt öffnen und nachlesen. Liegt eine nicht mehr im Postfach, stehen dort die Wörter, die der Filter
  aus ihr gelernt hat.

- **Text of the email:** next to every decision there is now the text of the email, shortened at first and in full with “Show more”, plus where
  its links lead and what its attachments are called. It is fetched from the mailbox when you open the email, which stays unread, and it is
  not stored. The filter loads no pictures, and links cannot be clicked. For mailboxes that belong to someone else the text stays hidden.
- **Doubts:** these emails can now be opened and read. If one is no longer in the mailbox, you see the words the filter has learned from it.

## 1.3.0 (2026-12-30)

- **Übersicht:** Ganz unten zeigt ein Bild, was der Filter gelernt hat: jedes Wort eine Blase, links aus erwünschten Mails, rechts aus Spam.
  Wörter aus Postfächern, die jemand anderem gehören, kommen darin nicht vor.
- **Auf dem Handy:** Auf dem Startbildschirm und im Browser-Tab hat der Filter jetzt dasselbe Symbol wie auf der Synology.
- **Zweifel:** Ließ die Liste auf sich warten, stand unter „Zweifel“ noch der Satz des vorigen Reiters, es warte keine Mail. Jetzt steht dort,
  dass sie geladen wird, und nach einem Fehler folgt von selbst der nächste Versuch. Sie kommt auch schneller, während der Filter lernt.
- **Mails:** Was schon entschieden ist und nur noch umsortiert wird, zählt nicht mehr als unsicher.
- **Demo:** Filter und Spiel lassen sich auf iPhone, iPad und Android als App installieren, dazu gibt es ein Impressum.

- **Overview:** at the very bottom a picture shows what the filter has learned: each word a bubble, from wanted emails on the left, from spam
  on the right. Words from mailboxes that belong to someone else do not appear in it.
- **On your phone:** on the home screen and in the browser tab the filter now has the same icon as on the Synology.
- **Doubts:** while the list was still on its way, “Doubts” kept the sentence of the previous tab, saying that no email was waiting. Now it says
  that it is loading, and after an error the next attempt follows by itself. It also arrives faster while the filter is learning.
- **Emails:** what you have already decided and is only being moved no longer counts as unsure.
- **Demo:** the filter and the games can be installed as apps on iPhone, iPad and Android, and there is a legal notice.

## 1.2.2 (2026-12-29)

- **Einstellungen:** Unter den Reglern steht wieder, wie viele Mails der letzten 30 Tage mit der neuen Schwelle anders eingeordnet
  worden wären. Seit Version 1.0 fehlte die Zahl.
- **Demo:** Die Weboberfläche lässt sich mit erfundenen Mails im Browser ausprobieren, das Spiel hat dort eine eigene Seite.

- **Settings:** the sliders show again how many emails of the last 30 days the new threshold would have sorted differently.
  This had been missing since version 1.0.
- **Demo:** the web interface can be tried out in the browser with made-up emails, and the game has its own page there.

## 1.2.1 (2026-12-28)

- **Paket für Synology:** DSM 7 installiert den Filter jetzt über das Paket-Zentrum, mit eigenem Symbol im Hauptmenü. Kommandozeile und
  Aufgabenplaner braucht es dafür nicht mehr.
- **Docker:** Der Filter läuft jetzt auch als Container, auf einem Synology ganz ohne Kommandozeile über den Container Manager.
  Von einer Installation ohne Docker zieht er mit der Umzugsdatei um, mitsamt Postfächern, Passwörtern und Gelerntem.

- **Package for Synology:** DSM 7 now installs the filter through Package Center, with its own icon in the main menu. Neither the command
  line nor the Task Scheduler is needed any more.
- **Docker:** the filter now also runs as a container, on a Synology through Container Manager without any command line.
  It moves over from an installation without Docker with the moving file, including mailboxes, passwords and learned data.

## 1.1.0 (2026-12-28)

- Neu eingerichtete Filter starten jetzt im Serious Mode, also schlicht. Dieter, Witze, Medaillen und Spiel holt
  `deploy/install.sh --morespam` dazu oder der Schalter in den Einstellungen. Wer schon eingerichtet ist, behält seine Einstellung.

- New installations now start in serious mode, the plain look. Dieter, jokes, medals and the game come with
  `deploy/install.sh --morespam` or the switch in the settings. Existing installations keep their setting.

## 1.0.2 (2026-12-28)

- Behoben: In 1.0.1 fehlte der Dose der Mund.

- Fixed: in 1.0.1, the tin had lost its mouth.

## 1.0.1 (2026-12-28)

- Behoben: Mit neueren Fassungen von Python 3.14 (gesehen mit 3.14.11) wurde kein Spam verschoben.
- Die Dose zieht zu einer neuen Medaille nichts mehr von selbst an. An Festtagen kommt ein Hut obendrauf, wenn der Kopf frei ist.

- Fixed: with recent releases of Python 3.14 (seen with 3.14.11), no spam was moved.
- The tin no longer puts on a new costume by itself when it wins a medal. On special days it gets a hat on top, unless it is already
  wearing one.

## 1.0.0 (2026-12-28)

Erste Veröffentlichung.

- Lernender Spamfilter für IMAP-Postfächer, reines Python ab 3.8 ohne Zusatzpakete. Er lernt aus dem, was man in den Spamordner
  zieht oder herausholt, und löscht nie etwas.
- Zwei Maschinen können dieselben Postfächer betreuen, ohne sich in die Quere zu kommen.
- Weboberfläche in fünf Sprachen, lustig oder schlicht, mit eigenem Zugang für andere Menschen, deren Postfach man mitbetreut.
- Probelauf, Wochenbericht, Newsletter-Ordner, Adressbuchabgleich über CardDAV, Sicherung und Umzug auf einen anderen Rechner.
- Ein Spiel mit drei Kapiteln und einem Finale. Wer es nicht will, schaltet es ab.

First release.

- A learning spam filter for IMAP mailboxes, plain Python 3.8 or later without extra packages. It learns from what you drag into or
  out of the spam folder, and never deletes anything.
- Two machines can look after the same mailboxes without getting in each other's way.
- Web interface in five languages, playful or plain, with separate logins for other people whose mailboxes you look after.
- Trial mode, weekly report, newsletter folder, address book sync over CardDAV, backup and moving to another machine.
- A game with three chapters and a finale. Switch it off if you don't want it.
