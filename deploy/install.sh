#!/bin/sh
# Installiert oder aktualisiert den Spamfilter für den aktuellen Nutzer (ohne root).
# Workstation: richtet einen systemd-Nutzerdienst ein.  Synology: zeigt die Aufgabe für den Aufgabenplaner.
set -eu

here=$(cd "$(dirname "$0")/.." && pwd)
app="$HOME/.local/share/imap-spamfilter"
bin="$HOME/.local/bin/imap-spamfilter"
config="$HOME/.config/imap-spamfilter/config.ini"

[ "$(id -u)" -ne 0 ] || { echo "Bitte als normaler Nutzer ausführen, nicht als root." >&2; exit 1; }
[ -w "$HOME" ] || { echo "Kein beschreibbares Home-Verzeichnis ($HOME). Synology: Systemsteuerung > Benutzer und
Gruppe > Erweitert > Benutzer-Home-Dienst aktivieren." >&2; exit 1; }
python3 -c 'import sys, sqlite3, ssl; sys.exit(sys.version_info < (3, 8) or sqlite3.sqlite_version_info < (3, 24))' ||
  { echo "Python 3.8 oder neuer (mit sqlite3 und ssl) wird gebraucht." >&2; exit 1; }

mkdir -p "$app" "$HOME/.local/bin" "$(dirname "$config")"
rm -rf "$app/spamfilter"
cp -R "$here/spamfilter" "$here/imap-spamfilter" "$here/config.example.ini" "$app/"
chmod 755 "$app/imap-spamfilter"
ln -sf "$app/imap-spamfilter" "$bin"
new=
if [ ! -e "$config" ]; then
  new=1
  (umask 077 && cp "$here/config.example.ini" "$config")
  echo "Neue Konfiguration: $config"
fi
chmod 600 "$config"
echo "Installiert: $bin ($("$bin" --version))"
if [ "$new" ]; then
  echo
  "$bin" password
  echo "Dort richtest du die Postfächer ein, sobald der Filter läuft."
elif ! awk '/^\[/ { web = /^\[web\]/ } web && /^password *[=:] *[^ ]/ { found = 1 } END { exit !found }' "$config"; then
  echo "Weboberfläche einschalten: $bin password"
fi

if [ -e /etc/synoinfo.conf ]; then
  cat <<TEXT

Synology: in DSM unter Systemsteuerung > Aufgabenplaner anlegen
  Erstellen > Geplante Aufgabe > Benutzerdefiniertes Skript
  Benutzer:   $(id -un)   (nicht root)
  Zeitplan:   täglich, alle 15 Minuten, erste Ausführung 00:00, letzte 23:45
  Einstellungen: Ausführungsdetails nur bei abnormaler Beendigung per E-Mail senden
  Skript:
    $bin --log $app/filter.log run --for 895
TEXT
elif command -v systemctl >/dev/null && systemctl --user show-environment >/dev/null 2>&1; then
  mkdir -p "$HOME/.config/systemd/user"
  cp "$here/deploy/imap-spamfilter.service" "$HOME/.config/systemd/user/"
  systemctl --user daemon-reload
  if systemctl --user is-active --quiet imap-spamfilter; then
    systemctl --user restart imap-spamfilter
    echo "Dienst neu gestartet."
  else
    echo "Starten:                            systemctl --user enable --now imap-spamfilter"
    echo "Auch ohne Anmeldung laufen lassen:  loginctl enable-linger"
  fi
fi
