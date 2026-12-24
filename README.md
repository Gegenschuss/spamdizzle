# imap-spamfilter

Lernender Spamfilter für IMAP-Postfächer. Läuft auf Linux, auch auf einer Synology, braucht nur
Python ab 3.8 und keine Zusatzpakete. Mehrere Maschinen dürfen dasselbe Postfach gleichzeitig filtern.

- Lernt aus den eigenen Ordnern, was Spam ist und was nicht. Es gibt keine mitgelieferten Regeln.
- Neue Post wird per IDLE sofort beurteilt. Spam wandert in den Spamordner, gelöscht wird nie.
- Korrigieren heißt verschieben: Mail in den Spamordner ziehen oder von dort zurück in den Posteingang.
- Wem du selbst geschrieben hast, der landet nie im Spam, außer der Absender ist nachweislich gefälscht.
  Dafür `auth_server` setzen, `check` zeigt den Wert an.
- Es verlassen keine Daten die Maschine, außer zum eigenen IMAP-Server.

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

Dauerbetrieb:

- **Workstation:** `systemctl --user enable --now imap-spamfilter`, dazu `loginctl enable-linger`,
  damit er auch ohne Anmeldung läuft. Protokoll: `journalctl --user -u imap-spamfilter`.
- **Synology:** Aufgabe im DSM-Aufgabenplaner anlegen, `install.sh` zeigt die Werte an. Sie startet den
  Filter alle 15 Minuten für 870 Sekunden. So kommt er nach Neustart, Absturz oder DSM-Update von
  selbst wieder, und DSM meldet Störungen per E-Mail.

Aktualisieren: `deploy/install.sh` erneut ausführen. Konfiguration und Lerndaten bleiben erhalten.

## Befehle

| Befehl | Zweck |
| --- | --- |
| `check` | Verbindung, Ordner und Fähigkeiten des Servers anzeigen |
| `learn` | einmal aus den Ordnern lernen |
| `evaluate` | Kreuzvalidierung: erkannter Spam und Fehlalarme je Schwelle |
| `run` | filtern und laufend lernen (`--once` ein Durchgang, `--for S` nach S Sekunden beenden) |
| `status` | Lernstand und letzte Entscheidungen |
| `explain NR` | eine Entscheidung aus `status` begründen, alternativ eine `.eml`-Datei |
| `import` | Rohmails als Startbestand einlernen (`--spam PFAD --ham PFAD`) |

## Woraus gelernt wird

| Ordner | gilt als |
| --- | --- |
| Spamordner, vom Nutzer oder Anbieter dorthin gelegt | Spam, sofort |
| Spamordner, vom Filter dorthin gelegt | Spam, erst nach `confirm_days` ohne Widerspruch |
| Posteingang, seit `ham_days` gelesen | erwünscht |
| Archiv und eigene `ham_folders` | erwünscht |
| Posteingang, aus dem Spamordner zurückgeholt | erwünscht, sofort |

Korrekturen wirken beim nächsten Lerndurchgang, also spätestens nach 15 Minuten.

## Startbestand importieren

`import` liest Ordner mit `.eml` oder `.emlx`, Maildir und mbox, auch den Postfach-Export von Apple Mail.
Doppelte, widersprüchlich einsortierte und leere Mails werden aussortiert, `--dry-run` zählt nur. Der Import
liegt in einer eigenen Schicht und lässt sich mit `--replace` austauschen, ohne das selbst Gelernte zu
verlieren. Er ist auf jeder Maschine einmal nötig.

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
- Lehnt der Server das Verschieben ab (etwa Speicherplatz voll), bleibt der Spam im Posteingang liegen.

## Technik

Bewertet wird mit Robinson-Schätzung und Fisher/Chi-Quadrat, Parameter aus SpamBayes (`spamfilter/bayes.py`).
Auffälligkeiten wie fehlgeschlagenes DMARC, versteckter Text oder abweichende Linkziele sind normale
Merkmale, deren Gewicht gelernt wird (`spamfilter/tokenizer.py`).

Dateien: Konfiguration in `~/.config/imap-spamfilter/`, Lerndaten in `~/.local/state/imap-spamfilter/`.
Beide sind nur für den eigenen Nutzer lesbar. Die Datenbank enthält die gelernten Wörter und Absender,
alle Adressen, an die du geschrieben hast, und das Protokoll der letzten 90 Tage mit Betreffzeilen.

Tests: `DOVECOT=/usr/sbin/dovecot tests/run.sh` (Dovecot 2.3, wird als normaler Nutzer in `/tmp` gestartet).
Ohne `DOVECOT` laufen nur die Unit-Tests.
