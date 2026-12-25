#!/bin/sh
# Installiert oder aktualisiert den Spamfilter für den aktuellen Nutzer (ohne root).
# Aufruf: deploy/install.sh [--serious]    --serious: schlichte Oberfläche ohne Dieter, die Dose
# Workstation: richtet einen systemd-Nutzerdienst ein.  Synology: zeigt die Aufgabe für den Aufgabenplaner.
set -eu

# Deutsch oder Englisch, wie das Terminal eingestellt ist. Ist nichts eingestellt, Deutsch.
locale=${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}
case $locale in
  ''|C|C.*|POSIX|de*) german=1 ;;
  *) german= ;;
esac
say() { if [ "$german" ]; then echo "$1"; else echo "$2"; fi; }

serious=
for option; do
  case $option in
    --serious) serious=1 ;;
    *) say "Aufruf: deploy/install.sh [--serious]" "Usage: deploy/install.sh [--serious]" >&2; exit 2 ;;
  esac
done

here=$(cd "$(dirname "$0")/.." && pwd)
app="$HOME/.local/share/spamdizzle"
bin="$HOME/.local/bin/spamdizzle"
config="$HOME/.config/spamdizzle/config.ini"

[ "$(id -u)" -ne 0 ] ||
  { say "Bitte als normaler Nutzer ausführen, nicht als root." "Please run this as a normal user, not as root." >&2; exit 1; }
[ -w "$HOME" ] || { say "Kein beschreibbares Home-Verzeichnis ($HOME). Synology: Systemsteuerung > Benutzer und
Gruppe > Erweitert > Benutzer-Home-Dienst aktivieren." "No writable home directory ($HOME). Synology: Control Panel > User & Group >
Advanced > Enable user home service." >&2; exit 1; }
python3 -c 'import sys, sqlite3, ssl; sys.exit(sys.version_info < (3, 8) or sqlite3.sqlite_version_info < (3, 24))' ||
  { say "Python 3.8 oder neuer (mit sqlite3 und ssl) wird gebraucht." "Python 3.8 or newer (with sqlite3 and ssl) is needed." >&2; exit 1; }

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
chmod 600 "$config"
[ -z "$serious" ] || PYTHONPATH="$app" python3 -B -c 'import sys; from spamdizzle import config
config.edit(sys.argv[1], {"web": {"serious": "yes"}})' "$config"
# Manche Laufwerke führen keine Programme aus, dann springt Python ein.
if "$bin" --version >/dev/null 2>&1; then
  run=$bin; start() { "$bin" "$@"; }
else
  run="python3 $bin"; start() { python3 "$bin" "$@"; }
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
  [ "$german" ] || run="LANG=$locale $run"   # im Aufgabenplaner ist keine Sprache eingestellt
  say "
Synology: in DSM unter Systemsteuerung > Aufgabenplaner anlegen
  Erstellen > Geplante Aufgabe > Benutzerdefiniertes Skript
  Benutzer:   $(id -un)   (nicht root)
  Zeitplan:   täglich, alle 15 Minuten, erste Ausführung 00:00, letzte 23:45
  Einstellungen: Ausführungsdetails nur bei abnormaler Beendigung per E-Mail senden
  Skript:
    $run --log $app/filter.log run --for 895" "
Synology: create this in DSM under Control Panel > Task Scheduler
  Create > Scheduled Task > User-defined script
  User:       $(id -un)   (not root)
  Schedule:   daily, every 15 minutes, first run 00:00, last run 23:45
  Settings:   send run details by email only when the script terminates abnormally
  Script:
    $run --log $app/filter.log run --for 895"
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
fi
