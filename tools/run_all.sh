#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Build the database from scratch, run the proof queries and save the outputs.
# Usage: ./tools/run_all.sh [path/to/db] [output/dir]
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${1:-gam3eya.db}"
OUT="${2:-sql/outputs}"
mkdir -p "$OUT"

echo "==> building $DB"
rm -f "$DB"
sqlite3 "$DB" < sql/01_schema.sql
sqlite3 "$DB" < sql/02_seed.sql
sqlite3 "$DB" < sql/03_views.sql

echo "==> integrity check"
sqlite3 "$DB" "PRAGMA foreign_key_check;" | tee "$OUT/foreign_key_check.txt"
if [ -s "$OUT/foreign_key_check.txt" ]; then
  echo "FOREIGN KEY VIOLATIONS FOUND" >&2
  exit 1
fi

echo "==> running queries"
# Keep the Qn heading above each result in the saved log: a proof pack without
# labels is just a wall of numbers.
awk '/^-- Q[0-9]+/ { print ".print"; print ".print === " substr($0, 4) " ===" } { print }' sql/04_queries.sql \
  | sqlite3 "$DB" > "$OUT/queries_output.txt"

echo "==> saving schema + row counts"
sqlite3 "$DB" ".schema" > "$OUT/schema.sql"
{
  echo "table|rows"
  for t in person circle membership share share_transfer turn turn_swap round \
           contribution guarantee payment penalty payout audit_event; do
    printf '%s|%s\n' "$t" "$(sqlite3 "$DB" "SELECT COUNT(*) FROM $t;")"
  done
} > "$OUT/row_counts.txt"

echo "==> done: $DB"
echo "    outputs in $OUT/"
