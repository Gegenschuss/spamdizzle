#!/bin/sh
# Installiert oder aktualisiert den Spamfilter für den aktuellen Nutzer (ohne root).
# Aufruf: deploy/install.sh [--morespam|--serious] [--lang de|en|es|fr|pt]
#   --morespam: bunte Oberfläche mit Dieter, der Dose, Witzen und Spiel    --serious: zurück zur schlichten, die sonst voreingestellt ist
#   --lang: Sprache festlegen, sonst entscheiden Terminal und Browser
# Workstation: richtet einen systemd-Nutzerdienst ein.  Synology: zeigt die Aufgabe für den Aufgabenplaner.
set -eu

# Deutsch oder Englisch, wie das Terminal eingestellt ist. Ist nichts eingestellt, Deutsch.
locale=${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}
case $locale in
  ''|C|C.*|POSIX|de*) german=1 ;;
  *) german= ;;
esac
say() { if [ "$german" ]; then echo "$1"; else echo "$2"; fi; }

usage() { say "Aufruf: deploy/install.sh [--morespam|--serious] [--lang de|en|es|fr|pt]" "Usage: deploy/install.sh [--morespam|--serious] [--lang de|en|es|fr|pt]" >&2; exit 2; }

serious='' lang=''
while [ $# -gt 0 ]; do
  case $1 in
    --morespam) serious=no ;;
    --serious) serious=yes ;;
    --lang)
      shift
      case ${1:-} in
        de) german=1 ;;
        en|es|fr|pt) german= ;;
        *) usage ;;
      esac
      lang=$1 ;;
    *) usage ;;
  esac
  shift
done
case $locale$lang in
  ''|C|C.*|POSIX) echo "(This terminal has no language set. For English: deploy/install.sh --lang en)" ;;
esac

here=$(cd "$(dirname "$0")/.." && pwd)
app="$HOME/.local/share/spamdizzle"
bin="$HOME/.local/bin/spamdizzle"
config="$HOME/.config/spamdizzle/config.ini"

[ "$(id -u)" -ne 0 ] ||
  { say "Bitte als normaler Nutzer ausführen, nicht als root." "Please run this as a normal user, not as root." >&2; exit 1; }
[ -w "$HOME" ] || { say "Kein beschreibbares Home-Verzeichnis ($HOME). Synology: Systemsteuerung > Benutzer und
Gruppe > Erweitert > Benutzer-Home-Dienst aktivieren." "No writable home directory ($HOME). Synology: Control Panel > User & Group >
Advanced > Enable user home service." >&2; exit 1; }
python3 -c 'import sys, sqlite3, ssl; sys.exit(sys.version_info < (3, 8))' 2>/dev/null ||
  { say "Python 3.8 oder neuer (mit sqlite3 und ssl) wird gebraucht." "Python 3.8 or newer (with sqlite3 and ssl) is needed." >&2; exit 1; }
python3 -c 'import sys, sqlite3; sys.exit(sqlite3.sqlite_version_info < (3, 24))' ||
  { say "Das SQLite in diesem Python ist zu alt, gebraucht wird 3.24 oder neuer." "The SQLite in this Python is too old, 3.24 or newer is needed." >&2; exit 1; }

mkdir -p "$app" "$HOME/.local/bin" "$(dirname "$config")"
# Erst alles daneben kopieren, dann tauschen: Reicht der Platz nicht, läuft das bisherige Programm weiter.
rm -rf "$app/neu"
mkdir "$app/neu"
cp -R "$here/spamdizzle" "$here/bin" "$here"/config.example*.ini "$here/LICENSE" "$app/neu/"
for part in "$app/neu"/*; do
  rm -rf "${app:?}/${part##*/}"
  mv "$part" "$app/"
done
rmdir "$app/neu"
chmod 755 "$app/bin/spamdizzle"
ln -sf "$app/bin/spamdizzle" "$bin"
new=
if [ ! -e "$config" ]; then
  new=1
  (umask 077 && cp "$here/$(say config.example.ini config.example.en.ini)" "$config")
  say "Neue Konfiguration: $config" "New configuration: $config"
fi
chmod 700 "$(dirname "$config")"
chmod 600 "$config"
[ -z "$serious$lang" ] || PYTHONPATH="$app" python3 -B -c 'import sys; from spamdizzle import config
config.edit(sys.argv[1], {"web": {key: value for key, value in (("serious", sys.argv[2]), ("language", sys.argv[3])) if value}})' "$config" "$serious" "$lang"
# Manche Laufwerke führen keine Programme aus, dann springt Python ein.
quoted() { case $1 in *[!A-Za-z0-9/._-]*) echo "'$1'" ;; *) echo "$1" ;; esac; }
run=$(quoted "$bin")
if "$bin" --version >/dev/null 2>&1; then
  start() { "$bin" "$@"; }
else
  run="python3 $run"; start() { python3 "$bin" "$@"; }
fi
version=$(start --version) || { say "$bin lässt sich nicht starten." "$bin does not start." >&2; exit 1; }
say "Installiert: $bin ($version)" "Installed: $bin ($version)"
if [ "$new" ]; then
  echo
  start password
  say "Dort richtest du die Postfächer ein, sobald der Filter läuft." "Set up your mailboxes there as soon as the filter is running."
elif ! awk '/^\[/ { web = /^\[web\]/ } web && /^password *[=:] *[^ ]/ { found = 1 } END { exit !found }' "$config"; then
  say "Weboberfläche einschalten: $run password" "Turn on the web interface: $run password"
fi

if [ -e /etc/synoinfo.conf ]; then
  file="$HOME/.local/state/spamdizzle/filter.log"
  log=$(quoted "$file")
  port=$(awk '/^\[/ { web = /^\[web\]/ } web && /^port *[=:] *[0-9]/ { gsub(/[^0-9]/, ""); print; exit }' "$config")
  task="$run --log $log run --for 895"
  [ "$german$lang" ] || task="LANG=$locale $task"   # im Aufgabenplaner ist keine Sprache eingestellt
  if [ -e "$file" ]; then
    say "
Synology: Die Aufgabe im Aufgabenplaner bleibt, wie sie ist. Zur nächsten Viertelstunde übernimmt die neue Fassung.
Das Skript der Aufgabe, falls sie fehlt:
    $task" "
Synology: The task in the Task Scheduler stays as it is. The new version takes over at the next quarter of an hour.
The script of the task, in case it is missing:
    $task"
  else
    say "
Synology: in DSM unter Systemsteuerung > Aufgabenplaner anlegen
  Erstellen > Geplante Aufgabe > Benutzerdefiniertes Skript
  Benutzer:   $(id -un)   (nicht root)
  Zeitplan:   täglich, alle 15 Minuten, erste Ausführung 00:00, letzte 23:45
  Einstellungen: Ausführungsdetails nur bei abnormaler Beendigung per E-Mail senden
  Skript:
    $task
Sie beginnt zur nächsten Viertelstunde. Bitte nicht von Hand ausführen, sonst überspringt DSM den nächsten Start." "
Synology: create this in DSM under Control Panel > Task Scheduler
  Create > Scheduled Task > User-defined script
  User:       $(id -un)   (not root)
  Schedule:   daily, every 15 minutes, first run 00:00, last run 23:45
  Settings:   send run details by email only when the script terminates abnormally
  Script:
    $task
It begins at the next quarter of an hour. Please do not run it by hand, or DSM skips the next start."
    say "
Die Weboberfläche vom eigenen Rechner aus:
  Tailscale läuft auf dem NAS:  http://$(hostname):$port/
  sonst im Heimnetz:            $run listen IP-DES-NAS
                                dann http://IP-DES-NAS:$port/
Per HTTPS oder von unterwegs: siehe README.de.md unter \"Weboberfläche\"." "
The web interface from your own computer:
  Tailscale runs on the NAS:    http://$(hostname):$port/
  otherwise, at home:           $run listen IP-OF-THE-NAS
                                then http://IP-OF-THE-NAS:$port/
Via HTTPS or on the road: see \"Web interface\" in the README."
  fi
  say "
Befehle auf dem NAS immer mit ganzem Pfad: $run status" "
On the NAS, always use the full path for commands: $run status"
  exit
elif command -v systemctl >/dev/null && systemctl --user show-environment >/dev/null 2>&1; then
  mkdir -p "$HOME/.config/systemd/user"
  cp "$here/deploy/spamdizzle.service" "$HOME/.config/systemd/user/"
  systemctl --user daemon-reload
  if systemctl --user is-active --quiet spamdizzle; then
    systemctl --user restart spamdizzle
    say "Dienst neu gestartet." "Service restarted."
  else
    say "Starten:                            systemctl --user enable --now spamdizzle
Auch ohne Anmeldung laufen lassen:  loginctl enable-linger" "Start it:                        systemctl --user enable --now spamdizzle
Keep it running when logged out: loginctl enable-linger"
  fi
else
  [ "$new" ] || say "
Läuft der Filter hier schon, beende ihn zuerst (Strg+C). Bis dahin arbeitet die alte Fassung weiter. Mit cron übernimmt
die neue innerhalb einer Viertelstunde von selbst." "
If the filter is already running here, stop it first (Ctrl+C). Until then the old version keeps working. With cron the
new one takes over by itself within a quarter of an hour."
  say "
Hier gibt es keinen systemd-Nutzerdienst. Von Hand starten:
  $run run
Oder alle 15 Minuten von cron, dann kommt er nach einem Neustart von selbst wieder (crontab -e):
  */15 * * * * $run run --for 895" "
There is no systemd user service here. Start it by hand:
  $run run
Or every 15 minutes from cron, then it comes back by itself after a restart (crontab -e):
  */15 * * * * $run run --for 895"
fi
case :$PATH: in
  *":$HOME/.local/bin:"*) ;;
  *) say "
Damit \"spamdizzle\" ohne Pfad geht, gehört ~/.local/bin in den PATH. Oft genügt es, sich neu anzumelden." "
To use \"spamdizzle\" without its path, ~/.local/bin has to be in your PATH. Logging in again is often enough." ;;
esac
