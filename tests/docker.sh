#!/bin/sh
# Baut das Image und prüft den Container so, wie ihn compose.yaml startet: tests/docker.sh
# Braucht Docker mit Compose. Benutzt einen eigenen Namen und räumt hinterher nur den eigenen Container und Speicher weg.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
name=spamdizzle-test port=18377
sed -e "s/container_name: spamdizzle/container_name: $name/" -e "s/name: spamdizzle\$/name: $name/" -e "s/\"8377:8377\"/\"127.0.0.1:$port:8377\"/" \
  -e "s#image: .*#image: $name#" -e "s#build: \.#build: $PWD#" compose.yaml > "$work/compose.yaml"
compose() { docker compose -p "$name" -f "$work/compose.yaml" "$@"; }
inside() { docker exec "$name" "$@"; }
finish() {
  code=$?
  [ "$code" = 0 ] || docker logs "$name" 2>&1 | sed -E 's/(Passwort: +|Password: +).*/\1***/' | tail -40
  compose down -v --rmi local >/dev/null 2>&1 || true
  rm -rf "${work:?}"
  [ "$code" = 0 ] && echo "Docker: OK" || echo "Docker: FEHLER"
}
trap finish EXIT
fail() { echo "FEHLER: $1"; exit 1; }
healthy() {
  for _ in $(seq 60); do
    curl -fs -o /dev/null "http://127.0.0.1:$port/" && return
    sleep 1
  done
  fail "die Weboberfläche antwortet nicht"
}

! docker inspect "$name" >/dev/null 2>&1 || { trap - EXIT; fail "einen Container namens $name gibt es schon"; }
compose up -d --build
healthy
password=$(docker logs "$name" 2>&1 | sed -nE 's/^Passwort: +//p')
[ "${#password}" -ge 12 ] || fail "kein Passwort im Protokoll"
echo "startet und nennt ein Passwort"

printf '{"password": "%s"}' "$password" > "$work/login"
curl -fs -c "$work/keks" -H 'Content-Type: application/json' -d "@$work/login" "http://127.0.0.1:$port/api/login" >/dev/null || fail "Anmelden geht nicht"
curl -fs -b "$work/keks" "http://127.0.0.1:$port/api/settings" > "$work/vorher.json"
python3 -c 'import json, sys; got = json.load(open(sys.argv[1])); assert got["general"]["serious"] is True and got["general"]["active"] is False and got["accounts"] == [], got' "$work/vorher.json" ||
  fail "nicht im Probelauf oder nicht schlicht"
echo "beginnt schlicht und im Probelauf"

[ "$(inside id -u)" = 8377 ] || fail "läuft als root"
! inside touch /app/probe 2>/dev/null || fail "kann das Programm verändern"
[ "$(inside sh -c 'stat -c %a $HOME/.config/spamdizzle/config.ini')" = 600 ] || fail "die Konfiguration ist für andere lesbar"
inside sh -c '! ls /app/tests /app/.git /app/privat 2>/dev/null' || fail "im Image liegt, was dort nicht hingehört"
[ "$(inside date +%Z)" != UTC ] || fail "die Zeitzone gilt nicht"
inside spamdizzle status | grep -q Probelauf || fail "Befehle gehen nicht"
echo "ohne root, ohne Schreibrecht am Programm, Befehle gehen"

# Umzug von einer Maschine, auf der der Filter ohne Docker lief: mitsamt Postfach und Passwort
printf '[filter]\nactive = yes\n[web]\npassword = altes-passwort\n[account:alt]\nhost = localhost\nport = 1\nuser = u@y.example\npassword = geheim\n' > "$work/alt.ini"
chmod 600 "$work/alt.ini"
bin/spamdizzle --config "$work/alt.ini" --state "$work/alt" export --with-passwords "$work/umzug.zip" >/dev/null
curl -fs -b "$work/keks" -H 'Content-Type: application/zip' --data-binary "@$work/umzug.zip" "http://127.0.0.1:$port/api/restore" >/dev/null || fail "die Umzugsdatei wird nicht angenommen"
curl -fs -b "$work/keks" "http://127.0.0.1:$port/api/settings" > "$work/nachher.json"
python3 -c 'import json, sys; got = json.load(open(sys.argv[1])); assert [a["name"] for a in got["accounts"]] == ["alt"] and not got["moving"]["accounts"] and got["general"]["active"] is False, got' "$work/nachher.json" ||
  fail "nach dem Umzug fehlt das Postfach"
echo "der Umzug bringt Postfach und Passwort mit"

# Update: neuer Container, derselbe Speicher
start=$(date +%s)
compose stop >/dev/null 2>&1
[ $(($(date +%s) - start)) -lt 30 ] || fail "hält nicht sauber an"
docker logs "$name" 2>&1 | tail -3 | grep -q beendet || fail "wurde abgeschossen statt beendet"
compose up -d --force-recreate >/dev/null 2>&1
healthy
curl -fs -b "$work/keks" "http://127.0.0.1:$port/api/settings" > "$work/danach.json" || fail "nach dem Neustart gilt die Anmeldung nicht mehr"
cmp -s "$work/nachher.json" "$work/danach.json" || fail "nach dem Neustart sind die Einstellungen anders"
[ "$(docker logs "$name" 2>&1 | grep -c '^Passwort:')" = 0 ] || fail "das Passwort wurde neu erzeugt"
echo "übersteht ein Update"

for _ in $(seq 40); do
  state=$(docker inspect -f '{{.State.Health.Status}}' "$name")
  [ "$state" = healthy ] && break
  sleep 2
done
[ "$state" = healthy ] || fail "gilt nicht als gesund: $state"
echo "meldet sich gesund, Größe: $(docker image inspect -f '{{.Size}}' "$name" | awk '{printf "%d MB", $1 / 1e6}')"

printf 'services: {spamdizzle: {environment: {LANG: en, MORESPAM: "yes"}}}\n' > "$work/bunt.yaml"
compose down -v >/dev/null 2>&1
docker compose -p "$name" -f "$work/compose.yaml" -f "$work/bunt.yaml" up -d >/dev/null 2>&1
healthy
docker logs "$name" 2>&1 | grep -q '^Password: ' || fail "spricht kein Englisch"
inside grep -q '^serious = no$' /data/.config/spamdizzle/config.ini || fail "MORESPAM wirkt nicht"
echo "auf Englisch und mit Dieter geht auch"
