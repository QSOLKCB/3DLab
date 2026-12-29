#!/bin/sh
# Offline after installing Bun and Godot. Run against the extracted download.
set -eu
cd "$(dirname "$0")/.."
engine=${GODOT:-godot}
bun tools/game-kit.js --check
mkdir -p build
bun tests/parity.js
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
python3 -m zipfile -e site/media/3DLab-Game-Kit.zip "$temp"
project="$temp/Signal-Rush"
# A broken rendering dependency can log an error while headless rules still pass.
check_godot() {
  status=0
  "$engine" --headless --path "$project" "$@" >"$temp/result" 2>&1 || status=$?
  cat "$temp/result"
  test "$status" = 0 || return 1
  if grep -q 'ERROR:' "$temp/result"; then return 1; fi
}
check_godot -- --verify
grep -q '^PASS   Signal Rush' "$temp/result"
check_godot --script "$PWD/tests/parity.gd" -- "$PWD/build/parity.ndjson"
grep -q '^Godot   .* traces' "$temp/result"
if "$engine" --headless --path "$project" -- --verify "$PWD/build/mismatch.json" >"$temp/negative" 2>&1; then
  echo "Accepted a changed relay tick" >&2
  exit 1
fi
grep -qF 'FAIL   run.events[1][0]' "$temp/negative"
echo "Changed relay tick rejected as expected"
if "$engine" --headless --path "$project" -- --verify "$PWD/build/trigger-mismatch.json" >"$temp/negative" 2>&1; then
  echo "Accepted a changed checkpoint tick" >&2
  exit 1
fi
grep -qF 'FAIL   run.triggers[3][0]' "$temp/negative"
echo "Changed checkpoint tick rejected as expected"
