# spamdizzle

[English](README.en.md)

Lernender Spamfilter für IMAP-Postfächer. Er läuft auf dem NAS oder der Workstation, nicht auf dem
Mailserver, als [Container](#mit-docker) oder direkt mit Python ab 3.8. Einen Datenbankserver oder Zusatzpakete braucht er nicht.
Er belegt rund 100 MB Arbeitsspeicher, da sollte auch ein Raspberry Pi ab Modell 3 reichen. Ausprobiert ist das noch nicht.

| Schlicht (voreingestellt) | Mit Dieter (`--morespam`) |
|---|---|
| ![Die Übersicht in der schlichten Fassung](docs/uebersicht-schlicht.png) | ![Dieselbe Übersicht mit Dieter, der Dose: 109 von 534 Mails verputzt, darunter jede Mail als Symbol nach ihrem Spamwert](docs/uebersicht.png) |

Beide Fassungen können dasselbe, umgeschaltet wird in den Einstellungen. Die Mails auf den Bildern sind erfunden.
Das eingebaute Spiel gibt es auch [ohne Installation im Browser](https://gegenschuss.github.io/spamdizzle/).

- **Lernt aus deinen Ordnern**, was Spam ist und was nicht. Es gibt keine mitgelieferten Regeln.
- **Korrigieren heißt verschieben:** Mail in den Spamordner ziehen oder von dort zurück in den Posteingang.
- **Weboberfläche** mit Übersicht, Begründung jeder Entscheidung, Postfächern und Einstellungen, auch fürs Telefon.
  Auf Deutsch, Englisch, Spanisch, Französisch und Portugiesisch.
- **Löscht keine deiner Mails.** Spam wandert in den Spamordner, und das erst, wenn du den Probelauf beendest.
- **Reagiert sofort:** Neue Post meldet der Server per IDLE.
- **Mehrere Maschinen** dürfen dasselbe Postfach gleichzeitig filtern.
- **Schützt Kontakte:** Wem du selbst geschrieben hast oder wer in deinem [Adressbuch](#adressbuch) steht, der landet
  nicht im Spam, außer der Absender ist nachweislich gefälscht. Dafür `auth_server` setzen, wenn `check` einen Wert
  empfiehlt. Der Schutz endet, wenn du mehr Mails des Kontakts in den Spamordner gezogen als gelesen behalten hast,
  oder sofort mit `block`.
- **Warnt vor Doppelgängern:** Kommt eine Mail von `rnueller.example`, obwohl du nur `mueller.example` kennst, gilt sie als unsicher.
  Im Versuch mit nachgemachten Absendern fielen 390 von 431 auf, bei 522 echten Mails gab es keinen Fehlalarm.
- **Merkt sich Absender:** Von wem schon Erwünschtes und noch nie Spam kam, der bleibt im Posteingang, sofern
  der Server die Echtheit bestätigt. Ist der Inhalt fast sicher Spam (ab 0,99), müssen es zwei erwünschte Mails
  gewesen sein. Eine Mail dieses Absenders in den Spamordner ziehen beendet das, bloßes Löschen nicht.
- **Bleibt privat:** Der Filter spricht nur mit deinem Mailserver. Ein Adressbuch und Störungsmeldungen über ntfy kommen
  nur dazu, wenn du sie einschaltest. Keine Cloud, keine Statistik, keine Suche nach Updates. Mehr unter
  [Sicherheit](#sicherheit-in-kürze).

Inhalt: [Einrichten](#einrichten) · [Sicherheit](#sicherheit-in-kürze) · [Weboberfläche](#weboberfläche) · [Adressbuch](#adressbuch) ·
[Befehle](#befehle) · [Woraus gelernt wird](#woraus-gelernt-wird) ·
[Startbestand](#startbestand-importieren) · [Mehrere Postfächer](#mehrere-postfächer-ein-filter) ·
[Mehrere Maschinen](#mehrere-maschinen-ein-postfach) · [Umzug](#umzug-auf-eine-andere-maschine) ·
[Deinstallieren](#deinstallieren) · [Grenzen](#grenzen) · [Alternativen](#alternativen) · [Trefferquote](#trefferquote) ·
[Technik](#technik) · [Lizenz](#lizenz)

## So arbeitet er

1. Neue, ungelesene Mail holen, sofern sie noch keine Maschine beurteilt hat.
2. Steht der Absender in `block`, ist es Spam. Steht er in `allow`, ist er ein Kontakt oder ein bekannter, nachweislich echter
   Absender, bleibt sie. Sieht die Mail eines bekannten Absenders trotzdem klar nach Spam aus, gilt sie als unsicher. Eine
   einzelne Adresse in `allow` sticht ihre Domain in `block`. Von selbst sperrt der Filter kaum jemanden: Nur wenn von genau
   dieser Adresse mindestens zweimal nachweislich echter Spam kam, den du oder dein Anbieter einsortiert oder bestätigt hast, und nie
   etwas Erwünschtes, genügt ihm schon ein leiser Verdacht. Wer sicher nichts mehr von jemandem will, trägt ihn in `block` ein.
3. Sonst entscheidet ein Wert von 0 bis 1, zu dem drei Verfahren beitragen: eine Stützvektormaschine über alle
   Wörter und Merkmale, der Vergleich mit den ähnlichsten schon gelernten Mails und die klassische Wortstatistik:

| Wert | Folge |
| --- | --- |
| ab 0,9 (`spam_threshold`) | in den Spamordner |
| ab 0,5 (`unsure_threshold`) | bleibt im Posteingang, gilt als unsicher und wartet in der Weboberfläche auf dich |
| darunter | bleibt im Posteingang |

Wer lieber weniger Zweifelhaftes im Posteingang hat, legt je Postfach einen Zwischenordner fest (`maybe_folder`, in der
Weboberfläche „Unsicheres beiseitelegen"). Dorthin kommen unsichere Mails, sofern von der Domain des Absenders noch nie etwas
Erwünschtes kam. Im Test über elf Monate (siehe unten) kamen so nur noch 8 statt 16 von 100 Spam-Mails in den Posteingang.
Im Ordner lagen 95 Spam-Mails und 15 erwünschte, hineinsehen muss man also. Voreingestellt ist er deshalb aus, und er
braucht einen Server mit Markierungen.

Auch erwünschte Newsletter dürfen auf Wunsch in einen eigenen Ordner (`news_folder`). Dorthin kommt, was sich abbestellen
lässt und weder Rechnung, Termin, Code noch Antwort ist und nicht von einem Kontakt stammt. Liegt etwas falsch, zieht man es
in den richtigen Ordner: Das gilt ab dann für diesen Absender, auf beiden Maschinen. Gelernt wird aus dem Ordner wie aus dem
Posteingang, also erst, wenn etwas gelesen ist. Auch dieser Ordner braucht einen Server mit Markierungen.

Kommt binnen einer Stunde Post aus 25 oder mehr Domains, von denen noch nie etwas Erwünschtes kam, ist das wohl eine
Mailbombe: Betrüger melden eine Adresse bei Hunderten Verteilern an, damit eine einzelne Mail untergeht. Der Filter warnt
dann in der Übersicht und auf Wunsch per Nachricht, und solange es anhält, gilt Post von Fremden als unsicher. Mails,
deren Betreff von Geld, Bestellungen oder Passwörtern handelt, lässt er dabei liegen. In drei Jahren echter Post
schrieben nie mehr als neun Fremde in einer Stunde, Spam eingerechnet. Schreiben in einem Postfach immer viele Fremde,
liegt die Schwelle beim Vierfachen des Üblichen.

Schwankte der Filter bei einer Mail und lernt er danach Ähnliches als Spam, urteilt er noch einmal, solange sie ungelesen
ist. Die Hürde liegt dann höher, bei 0,95 statt 0,9. So erwischt er auch die ersten Mails einer Welle.
Im Zwischenordner gilt das in beide Richtungen: Erscheint ihm eine Mail inzwischen unverdächtig, legt er sie zurück in den
Posteingang. Nach drei Tagen waren das im Test 9 der 15 erwünschten Mails und eine Spam-Mail.

Gefiltert wird erst, wenn 100 Spam-Mails (`min_trained`) und 100 erwünschte aus dem jeweiligen Postfach gelernt sind.
Ein später hinzugefügtes wartet also, bis der Filter es kennt.

## Einrichten

Es gibt zwei Wege, beide mit denselben Möglichkeiten: [mit Docker](#mit-docker), auf einem NAS der einfachere, oder
[ohne](#ohne-docker), dann genügt Python. So oder so beginnt der Filter im Probelauf und ändert am Postfach nichts, bis du ihn
auf „Aktiv" stellst.

### Mit Docker

Der Filter läuft abgeschlossen für sich: ohne root, sein eigenes Programm kann er nicht verändern, und von der Maschine sieht er
nur einen einzigen Speicher namens `spamdizzle`. Darin liegen Einstellungen, Passwörter und alles Gelernte.

**Synology (DSM ab 7.2), ganz ohne Kommandozeile:**

1. [compose.yaml](compose.yaml) herunterladen. Dort lassen sich Sprache, Zeitzone und Port ändern, nötig ist das nicht.
2. Im Container Manager unter Projekt auf „Erstellen" klicken, einen Namen und einen leeren Ordner wählen und die Datei hochladen.
3. Sobald der Container läuft, steht in seinem Protokoll das Passwort. Im Browser `http://NAS:8377/` öffnen, anmelden, Postfächer
   hinzufügen, ein paar Tage zusehen.

**Überall sonst:** im Ordner mit der `compose.yaml`

```sh
docker compose up -d
docker logs spamdizzle                       # nennt beim ersten Start das Passwort
docker exec spamdizzle spamdizzle status     # so gehen alle Befehle von unten
```

- **Selbst bauen:** Liegt neben der `compose.yaml` das ganze Projekt (auf GitHub „Code > Download ZIP"), baut Docker das Image
  daraus, falls es kein fertiges findet. Auf dem Synology wählst du dann diesen Ordner aus.
- **Wer herankommt:** Port 8377 ist im ganzen Heimnetz offen, geschützt durch das Passwort, aber unverschlüsselt. Mit
  `"127.0.0.1:8377:8377"` unter `ports` antwortet er nur auf der Maschine selbst, etwa hinter dem Reverse-Proxy von DSM.
- **Aktualisieren:** `docker compose pull && docker compose up -d`, selbst gebaut `docker compose up -d --build`. Einstellungen und
  Gelerntes bleiben.
- **Von einer Installation ohne Docker umziehen:** dort `spamdizzle export --with-passwords umzug.zip`, den alten Filter anhalten
  (beide wollen Port 8377), den Container starten und die Datei unter Einstellungen einspielen. Postfächer, Passwörter und Gelerntes
  sind dann da. Zum Schluss auf „Aktiv" stellen und die Datei löschen.
- **Wieder loswerden:** `docker compose down -v`, oder im Container Manager das Projekt und dann den Speicher `spamdizzle` löschen. Mit
  dem Speicher sind auch Einstellungen und Gelerntes weg, die Mails nicht.

### Ohne Docker

Gebraucht werden Linux, macOS oder Synology DSM 7, dazu Python ab 3.8 mit SQLite ab 3.24 (bei DSM 7 dabei). Git ist
bequem, aber nicht nötig. Unter Windows geht es nur mit Docker, ausprobiert ist das
dort noch nicht.

Das Installationsskript schreibt nur in dein Home-Verzeichnis: das Programm nach `~/.local/share/spamdizzle`, einen Verweis darauf
nach `~/.local/bin`, die Konfiguration nach `~/.config/spamdizzle` und mit systemd einen Dienst für deinen Nutzer. Es braucht kein
root, lädt nichts nach und startet beim ersten Mal nichts. Wie alles wieder verschwindet, steht unter [Deinstallieren](#deinstallieren).

**Synology vorbereiten:** Unter Systemsteuerung > Terminal & SNMP den SSH-Dienst einschalten, unter Systemsteuerung > Benutzer
und Gruppe > Erweitert den Benutzer-Home-Dienst, und im Paket-Zentrum „Git Server" installieren. Dann vom eigenen Rechner aus
`ssh DEIN-NAME@NAS`. Per SSH lässt DSM nur Konten der Gruppe „administrators" herein, root braucht es nicht. Ohne Git geht es
auch: auf GitHub „Code > Download ZIP", auf dem NAS entpacken und dort `sh deploy/install.sh` aufrufen.

Auf jeder Maschine, als normaler Nutzer (nicht root):

1. Holen und installieren. Am Ende stehen dort Adresse und Passwort der Weboberfläche:
   ```sh
   git clone https://github.com/Gegenschuss/spamdizzle.git
   cd spamdizzle
   deploy/install.sh              # --morespam: bunt, mit Dieter und Spiel, --lang en: Sprache festlegen
   ```
2. Den Filter starten:
   - **Workstation:** `systemctl --user enable --now spamdizzle`, dazu `loginctl enable-linger`,
     damit er auch ohne Anmeldung läuft. Protokoll: `journalctl --user -u spamdizzle`.
   - **Synology:** Aufgabe im DSM-Aufgabenplaner anlegen, `install.sh` zeigt die Werte an. Zur nächsten Viertelstunde geht es
     los. Von Hand auf „Ausführen" zu klicken bringt nur kurz etwas: Solange dieser Lauf dauert, überspringt DSM den nächsten
     planmäßigen Start, und der Filter fehlt danach einige Minuten. Die Aufgabe startet ihn alle 15 Minuten für 895 Sekunden. So kommt er nach Neustart, Absturz oder DSM-Update von
     selbst wieder, und DSM meldet Störungen per E-Mail, dieselbe höchstens einmal am Tag. Beim Wechsel ist er ein paar
     Sekunden lang weg. Protokoll: `~/.local/state/spamdizzle/filter.log`, höchstens vier Dateien zu 1 MB.
   - **Ohne systemd:** `spamdizzle run`, oder alle 15 Minuten `spamdizzle run --for 895` von cron.
3. In der Weboberfläche die Postfächer hinzufügen. Sie prüft die Verbindung und zeigt, woraus der Filter lernt.
   Läuft der Filter auf einem NAS, antwortet die angezeigte Adresse `127.0.0.1` nur dort. Mit Tailscale auf dem NAS geht vom
   eigenen Rechner aus `http://NAS:8377/`. Im Heimnetz ruf auf dem NAS `~/.local/bin/spamdizzle listen 192.168.1.20` auf, mit
   dessen Adresse, dann `http://192.168.1.20:8377/`. Mehr dazu unter [Weboberfläche](#weboberfläche).
4. Ein paar Tage im Probelauf zusehen. Dabei ändert er am Postfach nichts, und die Übersicht zeigt, was er aussortiert
   hätte. Passt das, oben rechts von „Probelauf" auf „Aktiv" stellen (mit Dieter von „Nur schnuppern" auf
   „Fressen"). Was er bis dahin an Spam gefunden hat und noch ungelesen ist, räumt er dabei gleich mit weg.

Ohne Browser geht es genauso: `~/.config/spamdizzle/config.ini` bearbeiten, dann `check`, `learn` und `evaluate`
aufrufen, die am Postfach nichts ändern. Nach dem Probelauf `active = yes` setzen.

Änderungen gelten sofort, wenn sie aus der Weboberfläche kommen, und nach etwa zehn Sekunden, wenn die Datei von Hand
geändert wurde. Enthält sie einen Fehler, läuft der Filter mit den alten Werten weiter und meldet das.
Beim Start gibt es keine alten Werte: Dann startet er nicht, und systemd versucht es auch nicht erneut. `spamdizzle status`
nennt den Fehler, danach hilft `systemctl --user restart spamdizzle`.
Auf dem Synology beginnt er alle 15 Minuten neu. Dort hält ihn ein Fehler in der Datei also spätestens dann an, samt
Weboberfläche, und nach der Korrektur läuft er zur nächsten Viertelstunde wieder. Den Grund nennt auch `filter.log`.

Aktualisieren: `git pull` (ohne Git: das ZIP neu laden und entpacken), dann `deploy/install.sh` erneut ausführen. Konfiguration und Lerndaten bleiben erhalten. Was neu ist, steht in [CHANGELOG.md](CHANGELOG.md). Wertet die
neue Version Mails anders aus, steht das in `status` und im Protokoll: Sie lernt die Ordner noch einmal und behält,
was dort nicht mehr liegt. Einen Import dann mit `import --replace` wiederholen.
Zurück zu einer älteren Version geht auch. Kennt sie eine Einstellung noch nicht, nennt sie die beim Start; sie muss dann aus der
Konfiguration heraus.

## Sicherheit in Kürze

- **Wo die Passwörter liegen:** im Klartext in `~/.config/spamdizzle/config.ini`. Lesen darf die Datei nur der Nutzer, unter dem
  der Filter läuft (und root). Ist sie für andere lesbar, startet er nicht. Wer das Passwort lieber im Schlüsselbund hat, trägt
  statt `password` einen Befehl ein, der es ausgibt: `password_command = secret-tool lookup service spamdizzle`.
- **Was der Filter im Postfach darf:** alles, was dein Mailprogramm darf, denn IMAP kennt keine halben Rechte. Was er tut: Mails
  lesen, markieren (`sf-…`) und zwischen Posteingang, Spamordner und den Ordnern verschieben, die du ihm nennst. Er
  verschickt nichts. Auf Wunsch legt er einen Wochenbericht oder eine Störungsmeldung in den Posteingang und löscht von
  diesen eigenen Mails das Doppel, falls zwei Maschinen gleichzeitig dran waren. Deine Mails löscht er nicht.
- **Was nach draußen geht:** die Verbindung zum Mailserver, immer verschlüsselt und mit geprüftem Zertifikat. Nur wenn du es
  einschaltest: einmal am Tag lesend das Adressbuch, und Störungsmeldungen über ntfy mit dem Namen von Postfach und Maschine.
  Sonst nichts.
- **Was das Installationsskript tut:** Es kopiert das Programm nach `~/.local/share/spamdizzle`, legt die Konfiguration an und
  richtet mit systemd einen Dienst für deinen Nutzer ein. Kein root, kein sudo, kein Nachladen aus dem Netz.
- **Die Weboberfläche** antwortet zunächst nur auf der Maschine selbst. Ihr Passwort steht ebenfalls in der Konfiguration.
  Zugangsdaten zeigt sie nie an, und einen anderen Mailserver nimmt sie nur mit neu eingegebenem Passwort.
- **Lücke gefunden?** Bitte vertraulich melden, siehe [SECURITY.md](SECURITY.md).

## Weboberfläche

Voreingestellt ist der **Serious Mode**: schlicht und ohne Witze. Wem das zu ernst ist, der holt Dieter dazu, die Dose. Dieter
frisst Spam, kommentiert die Lage und verträgt Anstupsen. Was der Filter wirklich getan hat, steht auch dann in schlichten Worten
daneben. Umschalten geht jederzeit in den Einstellungen oder gleich beim Installieren mit `deploy/install.sh --morespam`, mit Docker über
`MORESPAM` in der `compose.yaml`.

![Die Umkleide: Dieter mit Zylinder und Umhang vor dem Spiegel, daneben das Hutregal, was noch nicht verdient ist, mit Schloss](docs/umkleide.png)

- **Übersicht:** jede Mail der letzten 30 Tage zwischen erwünscht (Brief), unsicher (Ei) und Spam (Fleisch), dazu Post
  pro Tag, Zustand der Postfächer und woher der Spam kommt.
- **Mails:** Liste und Suche, dazu in Worten, was den Ausschlag gab. „Spam" und „Erwünscht" verschieben die Mail im
  Postfach, und beide Maschinen lernen daraus. Schneller geht es mit Pfeiltasten, `S` und `E`. Passt eine gelernte Mail
  nicht zu ihrer Sorte, fragt der Filter unter „Zweifel" (mit Dieter: „Magengrummeln") nach. So findet sich, was der
  Anbieter oder ein früherer Filter falsch einsortiert hat. „Mail prüfen" (mit Dieter: „Riechprobe") beurteilt eine
  einzelne eingeworfene Mail, ohne sie zu behalten.
- **Postfächer:** hinzufügen, prüfen, ändern, umbenennen, entfernen. Mit dem Schalter bleibt ein einzelnes im Probelauf. Auf Wunsch
  liegt dort montags ab sieben ein Wochenbericht im Posteingang, sofern dort wirklich gefiltert wird: Zahlen und die
  knappsten Urteile. Verschickt wird dafür nichts, der Filter legt die Mail selbst ab, auch bei zwei Maschinen nur einmal.
- **Einstellungen:** Strenge mit Vorschau, was sie an der letzten Post geändert hätte, Sperr- und Freigabeliste, Fristen,
  Farbe (sieben Vorschläge oder eine eigene, hell, dunkel oder wie das Gerät), Sprache, Adressbuch, Umzug, Impressum.
  Auf Wunsch kommt eine Nachricht, wenn ein Postfach länger als drei Stunden nicht geht: als Mail in ein anderes Postfach
  oder über [ntfy](https://ntfy.sh) aufs Handy. Darin stehen der Grund und die Namen von Postfach und
  Maschine, nichts aus den Mails.
- **Hilfe, Datenschutz, Impressum:** wie alles funktioniert, was gespeichert wird und wer die Installation betreibt.
  Diese drei Seiten gibt es auch ohne Anmeldung.

Sie ist nur mit Passwort erreichbar, holt nichts aus dem Netz und zeigt gespeicherte Passwörter nie an. Ein neues
Passwort setzt du in den Einstellungen oder, wenn es vergessen ist, mit `spamdizzle password`. Ohne Passwort in der
Konfiguration startet sie nicht.

Zunächst antwortet sie nur auf der Maschine selbst, unter `http://127.0.0.1:8377/`. Von anderen Geräten aus:

- **SSH zur Workstation:** `ssh -L 8377:127.0.0.1:8377 RECHNER`, dann dieselbe Adresse öffnen. Auf der Synology geht das nicht,
  denn DSM verbietet solche Weiterleitungen ab Werk.
- **Tailscale auf der Synology:** geht ohne Einstellung, `http://NAS:8377/`. Das Paket reicht Anfragen aus dem Tailnet an
  die Maschine selbst durch, sie ist dort also für alle Geräte im Tailnet sichtbar, natürlich nur mit Passwort.
  Antwortet nichts, hat Tailscale dort ein eigenes Netzwerkgerät: `spamdizzle listen` mit der Tailscale-Adresse des NAS.
- **Tailscale auf der Workstation:** `spamdizzle listen $(tailscale ip -4)`, der Weg ist verschlüsselt. Oder `tailscale serve --bg 8377`, dann per HTTPS.
- **Synology:** Systemsteuerung > Anmeldeportal > Erweitert > Reverse Proxy, Quelle HTTPS, Ziel `http://localhost:8377`.
- **Im Heimnetz:** `spamdizzle listen 192.168.1.20` mit der Adresse der Maschine. Das Passwort geht dann unverschlüsselt durchs
  Netz. `spamdizzle listen 127.0.0.1` nimmt es zurück.

Auf dem Handy lässt sie sich auf den Startbildschirm legen und öffnet sich dann wie eine App.

Nicht aus dem Internet erreichbar machen: Wer das Passwort hat, sieht Absender und Betreff deiner Post. Für Postfächer
von anderen lässt sich das einschränken, siehe [unten](#postfächer-von-familie-und-kollegen).

### Umkleide, Medaillen und Dosenrausch

Das alles gibt es nur mit Dieter, also nicht im Serious Mode.

Beim ersten Start entscheidet das Los, wie die Dose heißt, für jeden Zugang eigens: Klaus, Helga, Rainer, wer eben gerade
frei ist. In der **Umkleide** änderst du alles, vom Namen bis zu den Socken: Klaus mit Federboa, Helga mit Vollbart. Eigene
Kostüme lassen sich aufheben und als kurzer Text weitergeben, und im Fotostudio wird ein Bild daraus (PNG bis 2048 Pixel
oder SVG), etwa als Avatar. Von selbst zieht sich die Dose nicht um. Nur an ein paar Festtagen kommt ein passender Hut obendrauf,
etwa zu Weihnachten oder Halloween, und auch der nur auf einen freien Kopf.

![Die Medaillen: Dosendeckel an bunten Bändern, die noch fehlenden als gestrichelter Umriss](docs/medaillen.png)

Die Garderobe muss sich die Dose verdienen: Jede der 20 **Medaillen** bringt ein Kostüm und neue Einzelteile, überreicht
mit Konfetti aus geschreddertem Spam. Gezählt wird nur, was der Filter wirklich getan hat, vom ersten gefressenen Spam bis zu
10.000 durchgelassenen guten Mails. Die schwerste verlangt alle anderen und tausend Arbeitstage.

[![Das Spiel Dosenrausch: ein Blech mit Frühstücksfleisch, Kronen, Pumpen, Jetons und Phishing-Fischen, daneben Zauberbefehle und ein Terminal](docs/dosenrausch.png)](https://gegenschuss.github.io/spamdizzle/)

**[Dosenrausch gleich im Browser spielen](https://gegenschuss.github.io/spamdizzle/)**, ohne Installation und Konto. Der Spielstand bleibt im Browser.

Für die Pause gibt es **Dosenrausch**: drei Spiele im Bauch einer Dose, gebaut aus allem, was in Spam so vorkommt. Einen Knopf
„Spielen“ sucht man vergeblich. Es hängt nur ein Schild „Nicht in den Mund fassen!“ an der Dose. Jedes Kapitel hat ein
eigenes Spiel, eine eigene gezeichnete Weltkarte zum Ziehen und Zoomen und 36 Level. Du kannst mit jedem anfangen:

- **Das Spam-Meer: Dreierlei.** Drei Gleiche in eine Reihe, und weg damit. Dazwischen kleben Spammails, Kettenbriefe und Sülze.
  Du sagst Dieter, welche Sorte Spam ist, und nach ein paar Reihen frisst Dieter sie von allein. Manchmal samt Omas Brief.
- **Bad Klischee: Fleischbeschau.** Hier bist du der Filter. Die Post kommt auf dem Fließband: Spam wird gefressen, Omas Brief
  darf durch. Dienstanweisungen gibt es auch, und sie ändern sich ständig.
- **Verdauung: Klopskanone.** Zielen, schießen, abräumen. Was ein Klops alles trifft, reimt sich von allein zu einer Betreffzeile.
  Fällt er daneben, hilft ein Rülpser im richtigen Augenblick.

![Die erste Weltkarte: Inseln, Leuchtturm, Eisberg und Vulkan im Spam-Meer, dazwischen die Level als Stationen](docs/weltkarte.png)

Nach zwölf geschafften Leveln gibt es dazu jeden Tag ein Tagesgericht: eine Runde aus einem der drei Spiele, für alle
dieselbe, montags leicht und sonntags zäh. Gewertet wird nur der erste Teller, und das Ergebnis lässt sich zum Angeben
weiterschicken.

Wer ein Kapitel schafft, spielt dessen Spiel danach endlos weiter. Nach der ersten und dann nach jeder dritten Runde macht dort die Kantine auf: Zwei
Beilagen stehen zur Wahl, eine davon hilft bis zum Ende des Laufs. Wer alle drei Kapitel schafft, bekommt **Das große Püree**
vorgesetzt: Klickbetrug, ein einziges Level mit zwölf Spam-Firmen, die du der Reihe nach pleite klickst. Bald klicken Oma,
Praktikanten und ein Rechenzentrum mit. Der Betrieb gehört dir und bleibt: Er arbeitet weiter, wenn du gehst, und am Ende ist
lächerlich viel los. Zwischen den Leveln suchen eine Dose, ein Briefkasten und ein Prinz mit Geldsorgen den, der den ganzen Spam eigentlich
verschickt. Mit der Antwort rechnet keiner der drei.

Die Zauberbefehle heißen EXPUNGE oder SEARCH, laufen aber nirgends und fassen kein Postfach an. Vor jedem Zauber steht eins von
fünfzig Minispielen, drei Sekunden lang, spielbar mit Maus, Finger oder Tastatur. Wie es ausgeht, bestimmt die Stärke. Auch
jeder Endgegner bekommt den letzten Schlag in einem eigenen Minispiel: Das Modem verliert seine Stecker, dem
Wikingerchor wird im Takt das Maul gestopft. Jede echte Spammail, die der Filter frisst, bringt Nachschub.

Die Spiele passen sich an, wie viele solcher Spiele, nur geben diese es zu: Bei Dreierlei zeigt ein Zeiger, ob gerade für oder
gegen dich geschummelt wird. Dazu kommt, was Handyspiele sonst so auffahren: Siegesserie, Glücksrad, Sparschwein,
Monatspass, Überraschungsdosen, Feiertage und eine Reklame, deren X wegläuft. Hier kostet das alles nichts, niemand muss warten,
der Laden tut nur so, als nähme er Geld, und das Glücksrad sagt selbst, dass es geschoben ist.

Jeder Zugang hat drei Spielstände. Sie liegen auf dem Server, also geht es auf jedem Gerät dort weiter, wo du aufgehört hast.
Wer mag, vergleicht den Highscore mit den anderen Zugängen auf derselben Maschine. Das Spiel läuft nur im Browser: Klemmt es,
arbeitet der Filter weiter. Wer nur die Dose will, schaltet das Spiel in den Einstellungen ab.

![Das Finale: Hunderte Helfer klicken auf einen Abmeldeknopf, ein Schwarzes Loch frisst die Post, darunter die Leiste mit Oma, Praktikant, Bot-Farm und Zeitmaschine](docs/klickbetrug.png)

![Eine Szene aus der Geschichte: Dieter und ein Fisch mit Kopfhörer, der sagt: Klicken Sie zur Bestätigung einfach auf diesen Haken](docs/geschichte.png)

## Adressbuch

Unter Einstellungen lässt sich ein Adressbuch per CardDAV abonnieren. Wer darin steht, gilt als Kontakt, auch wenn du ihm
noch nie geschrieben hast. Einmal am Tag gleicht der Filter ab, nur lesend, und merkt sich allein die Mailadressen.
Ist der Server gestört, gilt der letzte Stand weiter.

| Anbieter | Adresse | Passwort |
| --- | --- | --- |
| Synology Contacts | steht dort unter „CardDAV-Konto" | das des DSM-Kontos |
| iCloud | `contacts.icloud.com` | app-spezifisch, anzulegen unter account.apple.com |
| Nextcloud | die des Servers | App-Passwort aus den Sicherheitseinstellungen |

Google verlangt für Adressbücher eine eigene App-Anmeldung, das geht hier nicht. Verschlüsselung ist Pflicht, außer der
Server läuft auf derselben Maschine (`http://localhost:...`). Bei einem selbst ausgestellten Zertifikat in der
Konfiguration `ca_file` im Abschnitt `[addressbook:NAME]` angeben.

## Befehle

| Befehl | Zweck |
| --- | --- |
| `check` | Verbindung, Ordner und Fähigkeiten des Servers anzeigen |
| `learn` | einmal aus den Ordnern lernen |
| `evaluate` | Probe an den jüngeren Mails der eigenen Post: erkannter Spam und Fehlalarme je Schwelle |
| `run` | Dauerbetrieb mit Weboberfläche: filtern und laufend lernen (`--once` ein Durchgang, `--for S` nach S Sekunden beenden) |
| `status` | Lernstand und letzte Entscheidungen |
| `explain NR` | eine Entscheidung aus `status` begründen, alternativ eine `.eml`-Datei |
| `password` | neues Passwort für die Weboberfläche setzen und anzeigen |
| `listen ADRESSE` | festlegen, unter welcher Adresse der Maschine die [Weboberfläche](#weboberfläche) antwortet |
| `export DATEI` | alles Gelernte und die Einstellungen für einen [Umzug](#umzug-auf-eine-andere-maschine) in eine Datei schreiben |
| `restore DATEI` | eine solche Datei hier einspielen |
| `import` | Rohmails als Startbestand einlernen (`--spam PFAD --ham PFAD`), dazu bekannte Absender (`--senders DATEI`) |

Findet das Terminal `spamdizzle` nicht, liegt es unter `~/.local/bin/spamdizzle`. `check`, `learn`, `evaluate` und `explain`
beschränkt `--account NAME` auf ein Postfach. `evaluate --max N` rechnet mit weniger oder mehr Mails, `status --last N` zeigt mehr
Entscheidungen, und `explain -` liest die Mail von der Standardeingabe. Vor dem Befehl stehen `-v` (auch Erwünschtes
protokollieren), `--log DATEI`, `--config` und `--state`. `spamdizzle BEFEHL --help` erklärt den Rest.

## Woraus gelernt wird

| Ordner | gilt als |
| --- | --- |
| Spamordner, vom Nutzer oder Anbieter dorthin gelegt | Spam, sofort |
| Spamordner, vom Filter dorthin gelegt | Spam, frühestens nach `confirm_days` ohne Widerspruch. Gegen den Absender zählt es nicht, und Neues erst, wenn es auch von einer zweiten Domain kam. Bestätigt es jemand, auch später, zählt alles |
| Posteingang oder `news_folder`, seit `ham_days` gelesen | erwünscht |
| Archiv und eigene `ham_folders` | erwünscht |
| Posteingang, aus dem Spamordner oder `maybe_folder` zurückgeholt | erwünscht, sofort |
| `maybe_folder` | nichts, bis du die Mail von dort in den Posteingang oder den Spamordner ziehst |

Korrekturen in der Weboberfläche lernt der Filter sofort, solche im Mailprogramm meist binnen einer Minute, spätestens nach 15 Minuten.

Fünf Dinge halten die Lerndaten sauber:

- **Durchgerutschten Spam in den Spamordner ziehen** oder löschen. Gelesen im Posteingang gilt er nach
  `ham_days` als erwünscht.
- **Einmal pro Woche in den Spamordner sehen.** Was der Filter dorthin verschoben hat und niemand zurückholt,
  lernt er nach `confirm_days` als Spam. Holst du es später zurück, lernt er um.
- **Ablageordner eintragen.** Newsletter, Belege und Benachrichtigungen, die du nach dem Lesen löschst oder
  woanders ablegst, lernt der Filter nie kennen und hält sie leicht für Werbung. `check` nennt die Ordner, die
  er nicht nutzt: Wo nur Erwünschtes liegt, gehört der Name in `ham_folders`. Im Probelauf zeigt `status`, was
  er verschoben hätte.
- **Spamfilter im Mailprogramm abschalten**, etwa den Werbefilter von Apple Mail oder Thunderbird. Was sie
  verschieben, hält der Filter für deine Entscheidung und lernt es sofort, auch ihre Fehler.
- **Newsletter von Shops, bei denen du kaufst, nicht als Spam markieren.** Der Filter merkt sich dabei auch den Absender. Im
  Versuch mit echter Post landeten danach 49 von 63 Bestell- und Servicemails (am Betreff erkannt) derselben Adresse im Spam, und
  noch 7 von 23, wenn er schon zwei solche kannte. Besser abbestellen oder den Newsletter-Ordner (`news_folder`) einschalten.

## Startbestand importieren

`import` liest Ordner mit `.eml` oder `.emlx`, Maildir und mbox, auch den Postfach-Export von Apple Mail.
Doppelte, widersprüchlich einsortierte und leere Mails werden aussortiert, `--dry-run` zählt nur. Der Import
liegt in einer eigenen Schicht und lässt sich mit `--replace` austauschen, ohne das selbst Gelernte zu
verlieren. Er ist auf jeder Maschine einmal nötig.

`--senders` nimmt eine Textdatei mit einer Adresse je Zeile: Absender, die schon früher erwünscht waren.
Was über sie aus Mails gelernt wurde, hat Vorrang.

```sh
spamdizzle import --spam privat/spam --ham privat/erwuenscht --senders privat/absender.txt
```

Der Ordner `privat` ist für eigene Mails gedacht, Git ignoriert ihn.

**Auf saubere Einstufungen achten.** Wenige falsche genügen, um die Erkennung zu halbieren. Der Filter sucht sie selbst
und fragt in der Weboberfläche nach, die auffälligsten zuerst. Von einem Prozent absichtlich vertauschter Mails standen
in Versuchen 89 bis 93 % unter den ersten 60 Fragen.

**Aus einem anderen Filter umsteigen:** Gebraucht werden die Mails selbst, je Sorte ein Ordner. Exporte, die nur
Wortzählungen enthalten, lassen sich nicht übernehmen.

## Mehrere Postfächer, ein Filter

Alle Postfächer laufen in einem Prozess, jedes mit eigener Verbindung: Fällt eines aus, laufen die anderen weiter. Sie
lernen gemeinsam, auch Kontakte und bekannte Absender gelten überall. Gemessen an vier Wochen echter Post:

| Postfach | gemeinsam: erkannt, falsch | getrennt: erkannt, falsch |
| --- | --- | --- |
| groß, viel Spam | 253 von 264, 0 von 295 | 244 von 264, 1 von 295 |
| mittel, wenig Gelerntes | 76 von 93, 1 von 128 | 74 von 93, 2 von 128 |
| klein | 12 von 17, 0 von 186 | 8 von 17, 0 von 186 |

Gemeinsam findet er also in jedem Postfach mehr Spam und irrt sich seltener. Wer Postfächer trotzdem trennen will,
startet den Filter mit `--config` und `--state` ein zweites Mal.

### Postfächer von Familie und Kollegen

Damit du beim Mitfiltern keine fremde Post siehst, gibt es je Postfach zwei Einstellungen:

- **Gehört jemand anderem** (`private = yes`): Die Weboberfläche zeigt davon nur Zahlen. Absender und Betreff erwünschter
  Mails kommen in kein Protokoll, auch nicht in das des Systems, und was davon schon dasteht, wird gelöscht. Gelernt wird aus ihnen
  trotzdem: Wer die Datenbank oder eine Umzugsdatei hat, könnte beides aus den Merkmalen wieder zusammensetzen.
- **Eigener Zugang** (`web_password`): ein zweites Passwort für dieselbe Adresse. Es zeigt nur dieses Postfach, dort lassen
  sich Mails als Spam oder erwünscht einordnen. Alles andere bleibt verborgen. Das Passwort wird einmal angezeigt.

Das gilt je Maschine, also auf beiden einstellen. Technisch kommt an die Postfächer immer heran, wer die Maschine betreibt,
denn ihre Passwörter liegen dort. Mehr dazu steht auf der Datenschutzseite der Weboberfläche.

## Mehrere Maschinen, ein Postfach

Jede Maschine hat eigene Lerndaten, lernt aber aus denselben Ordnern. Was beurteilt ist, steht als
IMAP-Markierung (`sf-ham`, `sf-unsure`, `sf-claim`, `sf-spam`, `sf-maybe`, `sf-news`) an der Mail und gilt für alle. Vor dem
Verschieben reserviert eine Maschine die Mail, damit sie nicht doppelt im Spamordner landet. `status`
zeigt dann bei der anderen „andere Maschine". Das genaue Zusammenspiel steht oben in `spamdizzle/engine.py`.

Kommt eine Maschine später dazu, gib ihr das Gelernte per [Umzug](#umzug-auf-eine-andere-maschine) mit. Aus den Ordnern allein
lernt sie weniger, wenn den Spamordner fast nur der Filter gefüllt hat, denn eigenen Funden traut er nur halb. In einem Versuch
mit 1.749 Spammails erkannte sie danach 371 von 570 neuen. Waren 30 % davon von Hand einsortiert, waren es 401, und mit allen 417.
Dasselbe gilt, wenn die Lerndaten verloren sind und es keine Sicherung gibt.

Beide Konfigurationen sollten gleich sein, vor allem `active`, `allow` und `block`. Die Weboberfläche ändert nur die der
eigenen Maschine.

## Umzug auf eine andere Maschine

Eine Datei enthält alles Gelernte, die Einstellungen und das Protokoll. So spart sich auch eine zweite Maschine das
Lernen und den Startbestand. Am einfachsten in der Weboberfläche unter Einstellungen: hier exportieren, dort einspielen,
Passwörter der Postfächer eingeben, fertig. Auf der Kommandozeile:

```sh
spamdizzle export umzug.zip          # alte Maschine, auch im laufenden Betrieb
spamdizzle restore umzug.zip         # neue Maschine, Filter vorher anhalten
```

- **Passwörter** sind nicht darin, die ntfy-Adresse für Störungsmeldungen auch nicht: Die trägst du auf der neuen Maschine
  neu ein. `export --with-passwords` nimmt beides mit, dann ist die Datei so vertraulich wie die
  Postfächer selbst. Auch ohne sie enthält sie Absender und Betreffzeilen, also nach dem Umzug löschen.
- **Einspielen ersetzt**, was die neue Maschine schon gelernt hat. Der alte Stand bleibt daneben 90 Tage als `vorher.db` liegen.
  Was sie seit dem Export selbst verschoben hat, zählt im Protokoll danach als Arbeit der anderen.
  Postfächer, die dort schon eingerichtet sind, bleiben unverändert.
- **Gefiltert wird erst**, wenn du es auf der neuen Maschine einschaltest.
- Beide Maschinen brauchen eine Version, die Mails gleich auswertet, sonst lehnt `restore` die Datei ab.
- **Als Sicherung** auf einer anderen Platte taugt dieselbe Datei auch, am besten mit `--with-passwords`. Zurück kommt sie mit
  `restore`. Eine tägliche Sicherung des Gelernten auf derselben Platte legt der Filter selbst an.

## Deinstallieren

Mit Docker steht es [oben](#mit-docker). Ohne:

```sh
systemctl --user disable --now spamdizzle      # Synology: stattdessen die Aufgabe löschen, cron: die Zeile mit "crontab -e"
pkill -u "$(id -un)" -f 'spamdizzle.* run'     # ohne systemd: Er liefe sonst weiter. Trifft auch einen zweiten mit --config
pgrep -u "$(id -un)" -fl 'spamdizzle.* run'    # zeigt nichts mehr, wenn er steht
rm -f ~/.config/systemd/user/spamdizzle.service ~/.local/bin/spamdizzle
rm -r ~/.local/share/spamdizzle                # das Programm
rm -r ~/.config/spamdizzle ~/.local/state/spamdizzle      # Einstellungen mit Passwörtern und alles Gelernte
```

Mails gehen dabei nicht verloren. In den Postfächern bleiben die unsichtbaren Markierungen `sf-…` an den Mails, sie stören
niemanden, und die Ordner für Unsicheres und Newsletter, falls du welche eingerichtet hattest. `loginctl disable-linger` nimmt
die Erlaubnis zurück, ohne Anmeldung zu laufen, falls sonst nichts sie braucht.

## Grenzen

- Läuft unter Linux, macOS und Synology DSM, nicht unter Windows.
- Anmeldung nur mit Benutzername und Passwort oder App-Passwort. Microsoft 365 und Outlook.com
  verlangen OAuth und gehen deshalb nicht, Gmail nur mit App-Passwort.
- Kann der Server keine eigenen Markierungen speichern (`check` zeigt es an), merkt sich jede Maschine
  selbst, was erledigt ist. Dann kann Spam selten doppelt im Spamordner liegen, aus dem Spamordner wird
  erst nach `confirm_days` gelernt, und eine sofort zurückgeholte Mail kann von der zweiten Maschine
  noch einmal verschoben werden. Was die andere Maschine verschoben hat, hält jede dann für deine Entscheidung und lernt es
  ganz, auch einen Irrtum.
- Wird der Spamordner schneller geleert als `confirm_days`, lernt der Filter aus seinen eigenen Treffern
  nichts dazu, aus deinen Korrekturen schon.
- Angefasst werden nur ungelesene Mails, die weder markiert noch beantwortet und höchstens `max_age_days` alt sind.
- Holst du eine Mail zurück, die der Anbieter eben erst aussortiert hat, kann der Filter sie einmal erneut
  verschieben. Beim zweiten Zurückholen bleibt sie.
- Kann der Server Mails nur kopieren und löschen statt verschieben (`check` zeigt hinter „MOVE / IDLE" als Erstes „nein"), kann nach
  einem Absturz mittendrin derselbe Spam doppelt im Spamordner liegen.
- Manche Programme laden eine Mail beim Zurückholen neu hoch, statt sie zu verschieben, etwa zwischen zwei
  Konten. Der Filter erkennt sie dann nicht wieder und kann sie erneut verschieben, solange sie ungelesen ist.
- Lehnt der Server das Verschieben ab (etwa Speicherplatz voll), bleibt der Spam im Posteingang liegen.

## Alternativen

Stand Dezember 2026, nach den Angaben der Projekte. Wann etwas anderes besser passt:

| Bedarf | Passt besser | Preis dafür |
| --- | --- | --- |
| Outlook.com, Gmail per OAuth | [spamd](https://github.com/pulbhaba/spamd) (C), [mailguard](https://github.com/thomasbeckert-mab/mailguard) | beide noch jung (wie dieses hier), mailguard braucht Docker |
| Online-Sperrlisten, Fuzzy-Prüfsummen | Rspamd über [imap-spamfilter](https://github.com/marcelverdult/imap-spamfilter) oder [rspamd-iscan](https://github.com/fho/rspamd-iscan) | eigener Rspamd-Server, beim ersten vier Container |
| Mehrere Nutzer mit eigener Anmeldung | mailguard | Docker, Regeln und Listen statt Wortstatistik |
| Eigener Mailserver | Rspamd direkt auf dem Server | Zugriff auf den Server nötig |
| SpamAssassin-Regeln | [isbg](https://gitlab.com/isbg/isbg) | SpamAssassin nötig, letzte Version von 2020 |

Dieser Filter ist für den Fall dazwischen gebaut: ein normales IMAP-Postfach beim Anbieter, ein einziges
Programm auf eigener Technik und mehrere Maschinen gleichzeitig.

## Trefferquote

Gemessen an echter Post mehrerer Geschäftspostfächer. Der Filter kannte jeweils nur die Mails der Vortage und hat
dazugelernt, mit denselben Wartezeiten wie im Betrieb (`confirm_days`, `ham_days`):

| `spam_threshold` | 9. bis 24. Dezember 2026: erkannt, falsch | Februar bis Dezember 2026: erkannt, falsch |
| --- | --- | --- |
| 0.80 | 90,9 %, 0 von 955 | 88,1 %, 4 von 2.538 |
| **0.90** | **88,4 %, 0 von 955** | **84,5 %, 1 von 2.538** |
| 0.95 | 84,9 %, 0 von 955 | 79,8 %, 1 von 2.538 |

So wenige Irrtümer verraten nur eine Obergrenze: Bei 0.90 trifft es auf Dauer höchstens 0,19 % der erwünschten Mails, mit 95 %
Sicherheit gerechnet aus dem einen unter 2.538. Aus keinem unter 955 folgt nur: höchstens 0,31 %.

Das ist das erste Urteil. Der zweite Blick auf noch Ungelesenes hebt die Erkennung über elf Monate auf 86,8 % nach einem Tag und
87,7 % nach dreien, bei weiterhin 1 von 2.538.

Die Wortstatistik allein, wie sie die meisten lernenden Filter verwenden, kam bei 0.90 auf 67,8 % und 14 von 2.538.

Das gilt mit einigen tausend gelernten Mails. Wer mit nur je 100 anfängt und von da an dazulernt, kam über dieselben elf
Monate auf 80 bis 82 % und 1 bis 3 Fehlalarme (vier Versuche mit verschiedenen Anfängen). Darunter beurteilt der Filter
noch nichts (`min_trained`). Ist viel mehr Spam als Erwünschtes gelernt, wird er von selbst vorsichtiger.

Was durchrutscht, ist überwiegend Werbung und Kaltakquise von neuen Absendern. Als Spam oder erwünscht gelten
die Einstufungen aus dem laufenden Betrieb, nachgebessert und ohne unklare Fälle. Beim Nachbessern halfen auch die
Ausreißer dieses Filters, und welche Merkmale etwas taugen, wurde an derselben Post ausprobiert. Die Quote ist
also eher etwas zu günstig.

Zum Vergleich der öffentliche SpamAssassin-Bestand (6.046 Mails, frühe 2000er, englisch, fünffache
Kreuzvalidierung): bei 0.90 werden 97 % erkannt und je nach Aufteilung der Mails 4 bis 6 von 4.150 fälschlich verschoben.

Was für dein Postfach gilt, misst `evaluate`: Es beurteilt die jüngeren Mails, jede nur mit dem, was der Filter bis dahin gelernt
hätte, und beginnt damit, sobald von beiden Sorten die Hälfte da war. An der Post von oben ergibt das 88 % und eine fälschlich
verschobene von 1.493.

## Technik

Drei Verfahren urteilen gemeinsam (`spamdizzle/model.py`): eine lineare Stützvektormaschine, der Vergleich mit den fünf
ähnlichsten gelernten Mails je Sorte und die Wortstatistik nach Robinson und Fisher wie in SpamBayes
(`spamdizzle/bayes.py`). Alles ist selbst geschrieben und braucht keine Rechenbibliothek: 5.000 Mails sind auf einem
aktuellen Rechner in weniger als drei Sekunden gelernt. Nach jedem Lernen wird neu gerechnet, höchstens ein Zwanzigstel der Zeit.
Auffälligkeiten wie fehlgeschlagenes DMARC, versteckter Text, abweichende Linkziele, der Zustellweg oder das
Urteil des Anbieters (`X-Spam-Flag`, `X-Spamd-Bar` und ähnliche) sind normale Merkmale, deren Gewicht gelernt
wird (`spamdizzle/tokenizer.py`). Dazu kommt die Machart: die Reihenfolge der Kopfzeilen, Vorlage und Schriften, die
Bauart der Links, die Anrede, eine vorgetäuschte Antwort oder der eigene Name als Absender. Einen Text schreibt heute
jeder in Sekunden um, sein Versandprogramm wechselt kaum jemand.

Die üblichen Tricks laufen ins Leere: Unsichtbare Zeichen zwischen den Buchstaben fallen weg, kyrillische Buchstaben mitten im
Wort fallen auf, und was nur in der Textfassung einer HTML-Mail steht, wo es kein Mensch liest, wird nicht mitgezählt.

Harmlosen Text kann aber jeder auch sichtbar unter seinen Spam schreiben. Deshalb übt der Filter jede Mail zusätzlich ohne die
Wörter im Text, ab 1.000 gelernten erwünschten auch ohne die in Betreff und Absendername. Und die Verfahren urteilen ein zweites
Mal, ohne diese Wörter zu lesen. Die strengere Meinung zählt, wenn sie sich sehr sicher ist (ab 1.000 gelernten erwünschten
Mails). Im Versuch bekam Spam erwünschte Post desselben Postfachs angehängt, im Mittel rund 1.000 Zeichen. Davon erkannte der
Filter noch 56 statt 10 von 100, ohne das Anhängsel sind es 72. Bei 3.000 Zeichen sind es nur noch 32. An diese Post kommt ein
Spammer aber kaum: Mit 3.000 Zeichen fremdem Text, ob aus einer öffentlichen englischen Mailsammlung, einem deutschen Lexikon
oder einem Roman, waren es 64 bis 66.

Ein Prozess je Maschine (`spamdizzle/service.py`) betreibt die Postfächer und die Weboberfläche (`spamdizzle/web.py`,
`spamdizzle/static/`).

`demo/build.py ZIEL` stellt aus denselben Dateien die Demoseite des Spiels zusammen, die ohne Server auskommt.
Auf GitHub erledigt das `.github/workflows/demo.yml`.

Geschrieben ist alles auf Deutsch, und jeder deutsche Text ist der Schlüssel für seine Übersetzung in
`spamdizzle/static/en.json` und so weiter. Eine weitere Sprache braucht eine solche Datei, die drei langen Seiten und einen
Eintrag in `spamdizzle/language.py`. `python3 tests/test_language.py en` nennt, was einer Sprache noch fehlt. Befehle
und Protokoll richten sich nach der Sprache des Terminals (`LANG`), oder nach `language` in der Konfiguration, wenn es dort
festgelegt ist. Steht nirgends etwas, sprechen sie Deutsch.

Dateien: Konfiguration in `~/.config/spamdizzle/`, Lerndaten in `~/.local/state/spamdizzle/`.
Beide sind nur für den eigenen Nutzer lesbar. Die Datenbank enthält die gelernten Wörter und Absender,
alle Adressen, an die du geschrieben hast, und das Protokoll der letzten 90 Tage mit Betreffzeilen.

Einmal am Tag legt der Filter daneben eine Sicherung an (`sicherung.db`, ohne das Protokoll). Sind die Lerndaten nach
einem Stromausfall oder Plattenfehler beschädigt, holt er sie beim nächsten Start von dort zurück und sagt in der
Weboberfläche Bescheid. Der beschädigte Stand bleibt 90 Tage als `beschaedigt.db` liegen.

Tests: `DOVECOT=/usr/sbin/dovecot tests/run.sh` (Dovecot 2.3, wird als normaler Nutzer in `/tmp` gestartet), für den Container `tests/docker.sh`.
Ohne `DOVECOT` laufen nur die Tests ohne Mailserver, ohne Node fehlen die des Spiels. `tests/lint.sh` prüft den
Quelltext mit ruff, eslint und shellcheck, soweit sie da sind.

## Entstehung

spamdizzle ist im Dezember 2026 entstanden, zusammen mit einem KI-Assistenten (Claude). Das steht auch in jedem Commit. Die Zahlen
unter [Trefferquote](#trefferquote) stammen aus Nachmessungen an archivierter Post, nicht aus monatelangem Betrieb. Deshalb beginnt
alles mit dem Probelauf: Sieh dem Filter ein paar Tage zu, bevor er etwas verschieben darf.

## Lizenz

[MIT](LICENSE). Die Schriften Barlow und Shrikhand stehen unter der SIL Open Font License, die Texte liegen bei den Schriften.

SPAM® ist eine eingetragene Marke der Hormel Foods Corporation für Fleischkonserven. Dieses Projekt hat mit Hormel Foods
nichts zu tun, „Spam" meint hier unerwünschte E-Mail. Dieter ist frei erfunden.
