#!/bin/sh
# Prüft den Quelltext mit ruff (Python), eslint (JavaScript) und shellcheck. Was nicht installiert ist, wird übersprungen;
# mit STRICT=1 gilt das als Fehler.
cd "$(dirname "$0")/.." || exit 1
bad=0
check() {
  tool=$1
  shift
  if command -v "$tool" >/dev/null 2>&1; then
    if "$tool" "$@"; then echo "$tool: OK"; else bad=1; fi
  else
    echo "$tool: nicht installiert"
    [ -z "$STRICT" ] || bad=1
  fi
}
check ruff check --no-cache --quiet .
check eslint --config tests/eslint.config.mjs spamdizzle/static demo
check shellcheck -S warning deploy/*.sh deploy/synology/filter deploy/synology/dauerlauf deploy/synology/scripts/* tests/*.sh
exit $bad
