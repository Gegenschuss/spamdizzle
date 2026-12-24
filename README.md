# imap-spamfilter

Lernender Spamfilter für IMAP-Postfächer. Er läuft auf dem NAS oder der Workstation, nicht auf dem
Mailserver, und braucht nur Python ab 3.8: kein Docker, kein Datenbankserver, keine Zusatzpakete.

- **Lernt aus deinen Ordnern**, was Spam ist und was nicht. Es gibt keine mitgelieferten Regeln.
- **Korrigieren heißt verschieben:** Mail in den Spamordner ziehen oder von dort zurück in den Posteingang.
- **Löscht nie.** Spam wandert in den Spamordner, und das erst, wenn du den Probelauf beendest.
- **Reagiert sofort:** Neue Post meldet der Server per IDLE.
- **Mehrere Maschinen** dürfen dasselbe Postfach gleichzeitig filtern.
- **Schützt Kontakte:** Wem du selbst geschrieben hast, der landet nicht im Spam, außer der Absender ist
  nachweislich gefälscht. Dafür `auth_server` setzen, wenn `check` einen Wert empfiehlt. Der Schutz endet, wenn du
  mehr Mails des Kontakts in den Spamordner gezogen als gelesen behalten hast, oder sofort mit `block`.
- **Merkt sich Absender:** Von wem schon Erwünschtes und noch nie Spam kam, der bleibt im Posteingang, sofern
  der Server die Echtheit bestätigt. Ist der Inhalt fast sicher Spam (ab 0,99), müssen es zwei erwünschte Mails
  gewesen sein. Eine Mail dieses Absenders in den Spamordner ziehen beendet das, bloßes Löschen nicht.
- **Bleibt privat:** Es verlassen keine Daten die Maschine, außer zum eigenen IMAP-Server.

Inhalt: [Einrichten](#einrichten) · [Befehle](#befehle) · [Woraus gelernt wird](#woraus-gelernt-wird) ·
[Startbestand](#startbestand-importieren) · [Mehrere Maschinen](#mehrere-maschinen-ein-postfach) ·
[Grenzen](#grenzen) · [Alternativen](#alternativen) · [Technik](#technik)

## So arbeitet er

1. Neue, ungelesene Mail holen, sofern sie noch keine Maschine beurteilt hat.
2. Steht der Absender in `block`, ist es Spam. Steht er in `allow`, ist er ein Kontakt oder ein bekannter,
   nachweislich echter Absender, bleibt sie.
3. Sonst entscheidet der Wert aus den gelernten Wörtern und Merkmalen, von 0 bis 1:

| Wert | Folge |
| --- | --- |
| ab 0,9 (`spam_threshold`) | in den Spamordner |
| ab 0,5 (`unsure_threshold`) | bleibt im Posteingang, steht in `status` als unentschieden |
| darunter | bleibt im Posteingang |

Gefiltert wird erst, wenn je 200 Mails beider Sorten gelernt sind (`min_trained`), davon mindestens 100
erwünschte aus dem jeweiligen Postfach. Ein später hinzugefügtes wartet also, bis der Filter es kennt. `explain` zeigt zu jeder Entscheidung,
welche Merkmale den Ausschlag gaben.

## Einrichten

Auf jeder Maschine, als normaler Nutzer:

```sh
deploy/install.sh
nano ~/.config/imap-spamfilter/config.ini      # Server, Nutzer, Passwort
~/.local/bin/imap-spamfilter check             # Verbindung und erkannte Ordner prüfen
~/.local/bin/imap-spamfilter learn             # aus den vorhandenen Ordnern lernen
~/.local/bin/imap-spamfilter evaluate          # Trefferquote an den eigenen Mails messen
```

Diese Befehle ändern am Postfach nichts. Auch `run` protokolliert zunächst nur (Probelauf). Wenn
`status` ein paar Tage lang gut aussieht, in der Konfiguration `active = yes` setzen.

Ein laufender Filter bemerkt Änderungen an der Konfiguration nach etwa zehn Sekunden, beendet sich und startet mit
den neuen Werten: als Dienst nach einer Minute, auf dem NAS mit der nächsten Viertelstunde. `active = no` ist also
eine Notbremse, die nach zehn Sekunden greift. Enthält die Datei einen Fehler, läuft er mit den alten Werten weiter und protokolliert das.

Dauerbetrieb:

- **Workstation:** `systemctl --user enable --now imap-spamfilter`, dazu `loginctl enable-linger`,
  damit er auch ohne Anmeldung läuft. Protokoll: `journalctl --user -u imap-spamfilter`.
- **Synology:** Aufgabe im DSM-Aufgabenplaner anlegen, `install.sh` zeigt die Werte an. Sie startet den
  Filter alle 15 Minuten für 870 Sekunden. So kommt er nach Neustart, Absturz oder DSM-Update von
  selbst wieder, und DSM meldet Störungen per E-Mail.

Aktualisieren: `deploy/install.sh` erneut ausführen. Konfiguration und Lerndaten bleiben erhalten. Wertet die
neue Version Mails anders aus, steht das in `status` und im Protokoll: Sie lernt die Ordner noch einmal und behält,
was dort nicht mehr liegt. Einen Import dann mit `import --replace` wiederholen.

## Befehle

| Befehl | Zweck |
| --- | --- |
| `check` | Verbindung, Ordner und Fähigkeiten des Servers anzeigen |
| `learn` | einmal aus den Ordnern lernen |
| `evaluate` | Kreuzvalidierung: erkannter Spam und Fehlalarme je Schwelle |
| `run` | filtern und laufend lernen (`--once` ein Durchgang, `--for S` nach S Sekunden beenden) |
| `status` | Lernstand und letzte Entscheidungen |
| `explain NR` | eine Entscheidung aus `status` begründen, alternativ eine `.eml`-Datei |
| `import` | Rohmails als Startbestand einlernen (`--spam PFAD --ham PFAD`), dazu bekannte Absender (`--senders DATEI`) |

## Woraus gelernt wird

| Ordner | gilt als |
| --- | --- |
| Spamordner, vom Nutzer oder Anbieter dorthin gelegt | Spam, sofort |
| Spamordner, vom Filter dorthin gelegt | Spam, frühestens nach `confirm_days` ohne Widerspruch |
| Posteingang, seit `ham_days` gelesen | erwünscht |
| Archiv und eigene `ham_folders` | erwünscht |
| Posteingang, aus dem Spamordner zurückgeholt | erwünscht, sofort |

Korrekturen wirken beim nächsten Lerndurchgang, also spätestens nach 15 Minuten.

Vier Dinge halten die Lerndaten sauber:

- **Durchgerutschten Spam in den Spamordner ziehen** oder löschen. Gelesen im Posteingang gilt er nach
  `ham_days` als erwünscht.
- **Einmal pro Woche in den Spamordner sehen.** Was der Filter dorthin verschoben hat und niemand zurückholt,
  lernt er nach `confirm_days` als Spam.
- **Ablageordner eintragen.** Newsletter, Belege und Benachrichtigungen, die du nach dem Lesen löschst oder
  woanders ablegst, lernt der Filter nie kennen und hält sie leicht für Werbung. `check` nennt die Ordner, die
  er nicht nutzt: Wo nur Erwünschtes liegt, gehört der Name in `ham_folders`. Im Probelauf zeigt `status`, was
  er verschoben hätte.
- **Spamfilter im Mailprogramm abschalten**, etwa den Werbefilter von Apple Mail. Was sie
  verschieben, hält der Filter für deine Entscheidung und lernt es sofort, auch ihre Fehler.

## Startbestand importieren

`import` liest Ordner mit `.eml` oder `.emlx`, Maildir und mbox, auch den Postfach-Export von Apple Mail.
Doppelte, widersprüchlich einsortierte und leere Mails werden aussortiert, `--dry-run` zählt nur. Der Import
liegt in einer eigenen Schicht und lässt sich mit `--replace` austauschen, ohne das selbst Gelernte zu
verlieren. Er ist auf jeder Maschine einmal nötig.

`--senders` nimmt eine Textdatei mit einer Adresse je Zeile: Absender, die schon früher erwünscht waren.
Was über sie aus Mails gelernt wurde, hat Vorrang.

```sh
imap-spamfilter import --spam privat/training/TrainSpam --ham privat/training/TrainGood \
                       --senders privat/training/absender.txt
```

Eigene Trainingsmails gehören nach `privat`, das ignoriert Git. Wird der Repo-Ordner auf eine gemeinsame
Freigabe gespiegelt, `privat` als Verweis auf einen geschützten Ordner außerhalb anlegen.

**Auf saubere Einstufungen achten.** Wenige falsche genügen, um die Erkennung zu halbieren. `evaluate` und
`explain` helfen, sie zu finden: Was als erwünscht geführt wird und trotzdem weit über 0,9 liegt, ist oft Spam.

**Aus einem anderen Filter umsteigen:** Gebraucht werden die Mails selbst, je Sorte ein Ordner. Exporte, die nur
Wortzählungen enthalten, lassen sich nicht übernehmen.

## Mehrere Maschinen, ein Postfach

Jede Maschine hat eigene Lerndaten, lernt aber aus denselben Ordnern. Was beurteilt ist, steht als
IMAP-Markierung (`sf-ham`, `sf-unsure`, `sf-claim`, `sf-spam`) an der Mail und gilt für alle. Vor dem
Verschieben reserviert eine Maschine die Mail, damit sie nicht doppelt im Spamordner landet. `status`
zeigt dann bei der anderen „andere Maschine". Das genaue Zusammenspiel steht oben in `spamfilter/engine.py`.

Beide Konfigurationen sollten gleich sein, vor allem `active`, `allow` und `block`.

## Grenzen

- Anmeldung nur mit Benutzername und Passwort oder App-Passwort. Microsoft 365 und Outlook.com
  verlangen OAuth und gehen deshalb nicht, Gmail nur mit App-Passwort.
- Kann der Server keine eigenen Markierungen speichern (`check` zeigt es an), merkt sich jede Maschine
  selbst, was erledigt ist. Dann kann Spam selten doppelt im Spamordner liegen, aus dem Spamordner wird
  erst nach `confirm_days` gelernt, und eine sofort zurückgeholte Mail kann von der zweiten Maschine
  noch einmal verschoben werden.
- Wird der Spamordner schneller geleert als `confirm_days`, lernt der Filter aus seinen eigenen Treffern
  nichts dazu, aus deinen Korrekturen schon.
- Angefasst werden nur ungelesene Mails, die höchstens `max_age_days` alt sind.
- Holst du eine Mail zurück, die der Anbieter eben erst aussortiert hat, kann der Filter sie einmal erneut
  verschieben. Beim zweiten Zurückholen bleibt sie.
- Kann der Server Mails nur kopieren und löschen statt verschieben (`check` zeigt „MOVE: nein"), kann nach
  einem Absturz mittendrin derselbe Spam doppelt im Spamordner liegen.
- Manche Programme laden eine Mail beim Zurückholen neu hoch, statt sie zu verschieben, etwa zwischen zwei
  Konten. Der Filter erkennt sie dann nicht wieder und kann sie erneut verschieben, solange sie ungelesen ist.
- Lehnt der Server das Verschieben ab (etwa Speicherplatz voll), bleibt der Spam im Posteingang liegen.

## Alternativen

Stand Dezember 2026, nach den Angaben der Projekte. Wann etwas anderes besser passt:

| Bedarf | Passt besser | Preis dafür |
| --- | --- | --- |
| Outlook.com, Gmail per OAuth | [spamd](https://github.com/pulbhaba/spamd) (C), [mailguard](https://github.com/thomasbeckert-mab/mailguard) | sehr junge Projekte, mailguard braucht Docker |
| Online-Sperrlisten, Fuzzy-Prüfsummen | Rspamd über [imap-spamfilter](https://github.com/marcelverdult/imap-spamfilter) oder [rspamd-iscan](https://github.com/fho/rspamd-iscan) | eigener Rspamd-Server, beim ersten vier Container |
| Weboberfläche, mehrere Nutzer | mailguard | Docker, Regeln und Listen statt Wortstatistik |
| Eigener Mailserver | Rspamd direkt auf dem Server | Zugriff auf den Server nötig |
| SpamAssassin-Regeln | [isbg](https://gitlab.com/isbg/isbg) | SpamAssassin nötig, letzte Version von 2020 |

Dieser Filter ist für den Fall dazwischen gebaut: ein normales IMAP-Postfach beim Anbieter, eigene Technik
ohne Docker und mehrere Maschinen gleichzeitig.

## Trefferquote

Gemessen an echter Post mehrerer Geschäftspostfächer, 9. bis 24. Dezember 2026. Der Filter kannte nur ältere
Mails und hat im Lauf der Tage dazugelernt, wie im Betrieb:

| `spam_threshold` | erkannter Spam | fälschlich verschoben |
| --- | --- | --- |
| 0.80 | 70,5 % (201 von 285) | 1 von 955 |
| **0.90** | **65,3 % (186 von 285)** | **0 von 955** |
| 0.95 | 62,8 % (179 von 285) | 0 von 955 |

Das gilt mit gut 4.000 gelernten Mails. Mit je 200 waren es 0,13 % Fehlalarme und 44 % erkannter Spam, und wenn
viel mehr Spam als Erwünschtes gelernt ist (1.400 zu 100), 1,5 % Fehlalarme. Deshalb wartet der Filter auf
`min_trained`, und deshalb lohnt sich ein Startbestand.

Was durchrutscht, ist überwiegend Werbung und Kaltakquise von neuen Absendern. Als Spam oder erwünscht gelten
die Einstufungen aus dem laufenden Betrieb, nachgebessert und ohne unklare Fälle. Beim Nachbessern halfen auch die
Ausreißer dieses Filters, die Quote ist also eher etwas zu günstig.

Zum Vergleich der öffentliche SpamAssassin-Bestand (6.046 Mails, frühe 2000er, englisch, fünffache
Kreuzvalidierung): bei 0.90 werden 91,6 % erkannt und 3 von 4.150 fälschlich verschoben.

Was für dein Postfach gilt, misst `evaluate`.

## Technik

Bewertet wird mit Robinson-Schätzung und Fisher/Chi-Quadrat wie in SpamBayes (`spamfilter/bayes.py`).
Auffälligkeiten wie fehlgeschlagenes DMARC, versteckter Text, abweichende Linkziele, der Zustellweg oder das
Urteil des Anbieters (`X-Spam-Flag`, `X-Spamd-Bar` und ähnliche) sind normale Merkmale, deren Gewicht gelernt
wird (`spamfilter/tokenizer.py`).

Dateien: Konfiguration in `~/.config/imap-spamfilter/`, Lerndaten in `~/.local/state/imap-spamfilter/`.
Beide sind nur für den eigenen Nutzer lesbar. Die Datenbank enthält die gelernten Wörter und Absender,
alle Adressen, an die du geschrieben hast, und das Protokoll der letzten 90 Tage mit Betreffzeilen.

Tests: `DOVECOT=/usr/sbin/dovecot tests/run.sh` (Dovecot 2.3, wird als normaler Nutzer in `/tmp` gestartet).
Ohne `DOVECOT` laufen nur die Unit-Tests.
