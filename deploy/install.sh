#!/bin/sh
# Installiert oder aktualisiert den Spamfilter für den aktuellen Nutzer (ohne root).
# Aufruf: deploy/install.sh [--serious]    --serious: schlichte Oberfläche ohne Dieter, die Dose
# Workstation: richtet einen systemd-Nutzerdienst ein.  Synology: zeigt die Aufgabe für den Aufgabenplaner.
set -eu

serious=
for option; do
  case $option in
    --serious) serious=1 ;;
    *) echo "Aufruf: deploy/install.sh [--serious]" >&2; exit 2 ;;
  esac
done

here=$(cd "$(dirname "$0")/.." && pwd)
app="$HOME/.local/share/spamdizzle"
bin="$HOME/.local/bin/spamdizzle"
config="$HOME/.config/spamdizzle/config.ini"

[ "$(id -u)" -ne 0 ] || { echo "Bitte als normaler Nutzer ausführen, nicht als root." >&2; exit 1; }
[ -w "$HOME" ] || { echo "Kein beschreibbares Home-Verzeichnis ($HOME). Synology: Systemsteuerung > Benutzer und
Gruppe > Erweitert > Benutzer-Home-Dienst aktivieren." >&2; exit 1; }
python3 -c 'import sys, sqlite3, ssl; sys.exit(sys.version_info < (3, 8) or sqlite3.sqlite_version_info < (3, 24))' ||
  { echo "Python 3.8 oder neuer (mit sqlite3 und ssl) wird gebraucht." >&2; exit 1; }

mkdir -p "$app" "$HOME/.local/bin" "$(dirname "$config")"
rm -rf "$app/spamdizzle"
cp -R "$here/spamdizzle" "$here/bin" "$here/config.example.ini" "$here/LICENSE" "$app/"
chmod 755 "$app/bin/spamdizzle"
ln -sf "$app/bin/spamdizzle" "$bin"
new=
if [ ! -e "$config" ]; then
  new=1
  (umask 077 && cp "$here/config.example.ini" "$config")
  echo "Neue Konfiguration: $config"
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
version=$(start --version) || { echo "$bin lässt sich nicht starten." >&2; exit 1; }
echo "Installiert: $bin ($version)"
if [ "$new" ]; then
  echo
  start password
  echo "Dort richtest du die Postfächer ein, sobald der Filter läuft."
elif ! awk '/^\[/ { web = /^\[web\]/ } web && /^password *[=:] *[^ ]/ { found = 1 } END { exit !found }' "$config"; then
  echo "Weboberfläche einschalten: $run password"
fi

if [ -e /etc/synoinfo.conf ]; then
  cat <<TEXT

Synology: in DSM unter Systemsteuerung > Aufgabenplaner anlegen
  Erstellen > Geplante Aufgabe > Benutzerdefiniertes Skript
  Benutzer:   $(id -un)   (nicht root)
  Zeitplan:   täglich, alle 15 Minuten, erste Ausführung 00:00, letzte 23:45
  Einstellungen: Ausführungsdetails nur bei abnormaler Beendigung per E-Mail senden
  Skript:
    $run --log $app/filter.log run --for 895
TEXT
elif command -v systemctl >/dev/null && systemctl --user show-environment >/dev/null 2>&1; then
  mkdir -p "$HOME/.config/systemd/user"
  cp "$here/deploy/spamdizzle.service" "$HOME/.config/systemd/user/"
  systemctl --user daemon-reload
  if systemctl --user is-active --quiet spamdizzle; then
    systemctl --user restart spamdizzle
    echo "Dienst neu gestartet."
  else
    echo "Starten:                            systemctl --user enable --now spamdizzle"
    echo "Auch ohne Anmeldung laufen lassen:  loginctl enable-linger"
  fi
fi
