#!/bin/sh
# Alle Tests, jede Testklasse in einem eigenen Prozess gleichzeitig.
#   DOVECOT=/usr/sbin/dovecot tests/run.sh [python3.8 ...]
cd "$(dirname "$0")/.." || exit 1
[ $# -gt 0 ] || set -- python3
out=$(mktemp -d) || exit 1
trap 'rm -rf "$out"' EXIT
for py in "$@"; do
  for part in test_unit test_language test_demo test_package $(sed -nE 's/^class ([A-Za-z]+Test)\((ImapCase|[A-Za-z]+Test)\).*/test_imap.\1/p' tests/test_imap.py); do
    ( "$py" -W ignore::ResourceWarning -m unittest "tests.$part" >"$out/$(basename "$py")-$part" 2>&1 || touch "$out/failed" ) &
  done
  wait
done
for f in "$out"/*-test_*; do echo "$(basename "$f"): $(tail -1 "$f")  $(grep -E '^Ran' "$f")"; done
if [ -e "$out/failed" ]; then grep -hvE '^20[0-9]{2}-' "$out"/*-test_* | grep -vE '^\.*$|^OK|^Ran|^-+$'; exit 1; fi
