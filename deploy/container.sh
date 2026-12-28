#!/bin/sh
# Läuft nur im Container, siehe Dockerfile. Legt beim ersten Start die Konfiguration an und nennt das Passwort.
set -eu
case $(printf '%s' "${LANG:-}" | tr '[:upper:]' '[:lower:]') in
  ''|c|c.*|posix|de*) german=1 ;;
  *) german= ;;
esac
say() { if [ "$german" ]; then echo "$1"; else echo "$2"; fi; }

[ "${1:-}" = run ] || exec spamdizzle "$@"
config="$HOME/.config/spamdizzle/config.ini"
[ -w "$HOME" ] || {
  say "In /data lässt sich nichts speichern. Der Ordner muss dem Nutzer $(id -u) gehören, mit einem Volume wie in compose.yaml ist das so." \
    "Nothing can be saved in /data. The folder has to belong to user $(id -u), which is the case with a volume as in compose.yaml." >&2
  exit 1
}
edit() { PYTHONPATH=/app python3 -c 'import sys; from spamdizzle import config
config.edit(sys.argv[1], {"web": dict(pair.split("=", 1) for pair in sys.argv[2:])})' "$config" "$@"; }

if [ ! -e "$config" ]; then
  mkdir -p "$(dirname "$config")"
  chmod 700 "$(dirname "$config")"
  password=$(python3 -c 'import secrets; print(secrets.token_urlsafe(9))')
  # Erst daneben fertigstellen: Geht der Strom aus, fängt der nächste Start von vorn an
  final=$config config="$config.neu"
  (umask 077 && cp "/app/$(say config.example.ini config.example.en.ini)" "$config")
  case ${MORESPAM:-} in [Yy]*|[Tt]rue|1) edit serious=no ;; esac
  edit "password=$password"
  mv "$config" "$final"
  config=$final
  say "
Weboberfläche: http://ADRESSE-DIESER-MASCHINE:8377/
Passwort:      $password
Dort richtest du die Postfächer ein. Ein neues Passwort erzeugt: docker exec spamdizzle spamdizzle password
" "
Web interface: http://ADDRESS-OF-THIS-MACHINE:8377/
Password:      $password
Set up your mailboxes there. For a new password: docker exec spamdizzle spamdizzle password
"
fi
# Im Container gelten nur diese beiden, auch für eine mitgebrachte Konfiguration. Wer von außen herankommt, entscheidet "ports" in compose.yaml.
grep -q '^listen = 0\.0\.0\.0$' "$config" && grep -q '^port = 8377$' "$config" || edit listen=0.0.0.0 port=8377
exec spamdizzle "$@"
