#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# ============================================================================
#  test_trigger_coverage.sh -- mutation-test the trigger suite
#
#  Drops one trigger at a time from a disposable copy of the database and
#  runs tools/test_constraints.sh against it. If the suite still passes,
#  that trigger is not covered by any test.
#
#  Usage: ./tools/test_trigger_coverage.sh [path/to/db]
#  Needs: sqlite3 and an existing database (run ./tools/run_all.sh first).
# ============================================================================
set -u
cd "$(dirname "$0")/.."
DB="${1:-gam3eya.db}"
[ -f "$DB" ] || { echo "No database at $DB -- run ./tools/run_all.sh first." >&2; exit 1; }
TMP="$(mktemp "${TMPDIR:-/tmp}/gam3eya-mutation.XXXXXX.db")"
trap 'rm -f "$TMP"' EXIT

triggers=$(sqlite3 "$DB" "SELECT name FROM sqlite_master WHERE type = 'trigger' ORDER BY name;")
total=0
uncovered=""
for trg in $triggers; do
  total=$((total + 1))
  cp "$DB" "$TMP"
  sqlite3 "$TMP" "DROP TRIGGER $trg;"
  out=$(./tools/test_constraints.sh "$TMP" 2>&1 || true)
  if printf '%s' "$out" | grep -qE 'RESULT: [0-9]+ passed, 0 failed'; then
    uncovered="$uncovered $trg"
    printf '  NOT covered  %s\n' "$trg"
  else
    printf '  covered      %s\n' "$trg"
  fi
done

echo
if [ -n "$uncovered" ]; then
  echo "UNCOVERED ($total triggers):$uncovered"
  exit 1
fi
echo "COVERED: dropping any of the $total triggers makes the suite fail."
