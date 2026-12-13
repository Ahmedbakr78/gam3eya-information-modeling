#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# ============================================================================
#  test_constraints.sh -- try to break the schema on a disposable copy
#
#  Every bad statement below must be rejected by a CHECK, UNIQUE, PRIMARY KEY,
#  FOREIGN KEY or trigger. Every good statement must be accepted, and the
#  transfer trigger must actually move the share.
#
#  Usage: ./tools/test_constraints.sh [path/to/db]
#  Needs: sqlite3 and an existing database (run ./tools/run_all.sh first).
# ============================================================================
set -u
cd "$(dirname "$0")/.."
SRC="${1:-gam3eya.db}"
[ -f "$SRC" ] || { echo "No database at $SRC -- run ./tools/run_all.sh first." >&2; exit 1; }
TMP="$(mktemp "${TMPDIR:-/tmp}/gam3eya-constraints.XXXXXX.db")"
cp "$SRC" "$TMP"
trap 'rm -f "$TMP"' EXIT

pass=0
fail=0

expect_fail() { # SQL, expected error fragment
  local out
  out=$(sqlite3 "$TMP" "PRAGMA foreign_keys=ON; $1" 2>&1)
  if [ -n "$out" ] && printf '%s' "$out" | grep -qi -- "$2"; then
    pass=$((pass + 1)); printf '  ok   rejects: %s\n' "$2"
  else
    fail=$((fail + 1)); printf '  FAIL should reject (%s):\n       %s\n       got: %s\n' "$2" "$1" "$out"
  fi
}

expect_ok() { # SQL, label
  local out
  out=$(sqlite3 "$TMP" "PRAGMA foreign_keys=ON; $1" 2>&1)
  if [ -z "$out" ]; then
    pass=$((pass + 1)); printf '  ok   accepts: %s\n' "$2"
  else
    fail=$((fail + 1)); printf '  FAIL should accept: %s\n       got: %s\n' "$1" "$out"
  fi
}

echo "CHECK constraints"
expect_fail "INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, receipt_no)
             VALUES (1, -5, '2026-12-01', 'cash', 1, 'TEST-NEG');" "CHECK constraint failed"
expect_fail "INSERT INTO penalty (contribution_id, amount, reason, imposed_on, waived)
             VALUES (1, 10, 'x', '2026-12-01', 1);" "CHECK constraint failed"
expect_fail "INSERT INTO penalty (contribution_id, amount, reason, imposed_on, waived, waived_reason)
             VALUES (1, 10, 'x', '2026-12-01', 0, 'why');" "CHECK constraint failed"
expect_fail "INSERT INTO membership (circle_id, person_id, joined_on, status, dropped_on)
             VALUES (1, 1, '2026-01-01', 'active', '2026-02-01');" "UNIQUE constraint failed\|CHECK constraint failed"
# The date CHECK must not pass just because date() returns NULL.
expect_fail "INSERT INTO person (full_name, phone, joined_on)
             VALUES ('Bad Date', '01000009999', 'not-a-date');" "CHECK constraint failed"

echo "UNIQUE / PRIMARY KEY"
expect_fail "INSERT INTO contribution (round_id, share_id, responsible_membership_id, amount_due)
             SELECT round_id, share_id, responsible_membership_id, 1 FROM contribution LIMIT 1;" "UNIQUE constraint failed"
expect_fail "INSERT INTO share (circle_id, share_no, current_membership_id, holder_since)
             SELECT circle_id, share_no, current_membership_id, holder_since FROM share LIMIT 1;" "UNIQUE constraint failed"
expect_fail "INSERT INTO membership (circle_id, person_id, joined_on, status)
             SELECT circle_id, person_id, joined_on, status FROM membership LIMIT 1;" "UNIQUE constraint failed"
expect_fail "INSERT INTO round (circle_id, turn_id, round_no, due_date, pot_amount)
             SELECT circle_id, turn_id, round_no + 1000, due_date, pot_amount FROM round LIMIT 1;" "UNIQUE constraint failed"
expect_fail "INSERT INTO payout (round_id, amount, paid_on, method, received_by_person_id)
             SELECT round_id, amount, paid_on, method, received_by_person_id FROM payout LIMIT 1;" "UNIQUE constraint failed"
expect_fail "INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, receipt_no)
             SELECT contribution_id, amount, paid_on, method, paid_by_person_id, receipt_no FROM payment LIMIT 1;" "UNIQUE constraint failed"

echo "TRIGGERS"
expect_fail "INSERT INTO round (circle_id, turn_id, round_no, due_date, pot_amount)
             VALUES (1, (SELECT turn_id FROM turn WHERE circle_id = 2 LIMIT 1), 9999, '2027-01-01', 1000);" \
            "round: turn belongs to another circle"
expect_fail "INSERT INTO contribution (round_id, share_id, responsible_membership_id, amount_due)
             VALUES ((SELECT round_id FROM round WHERE circle_id = 1 LIMIT 1),
                     (SELECT share_id FROM share WHERE circle_id = 2 LIMIT 1),
                     (SELECT membership_id FROM membership WHERE circle_id = 1 LIMIT 1), 100);" \
            "contribution: share, round and membership must be in one circle"
expect_fail "INSERT INTO turn_swap (circle_id, turn_a_id, turn_b_id, swapped_on, reason, agreed_by_id)
             VALUES (1, (SELECT turn_id FROM turn WHERE circle_id = 1 LIMIT 1),
                        (SELECT turn_id FROM turn WHERE circle_id = 2 LIMIT 1), '2026-12-01', 'x', 1);" \
            "turn_swap: both turns must belong to the swap circle"
expect_fail "INSERT INTO share_transfer (share_id, from_membership_id, to_membership_id, transferred_on, reason, approved_by_id)
             VALUES ((SELECT share_id FROM share WHERE circle_id = 1 LIMIT 1),
                     (SELECT membership_id FROM membership WHERE circle_id = 2 LIMIT 1),
                     (SELECT membership_id FROM membership WHERE circle_id = 1 LIMIT 1), '2026-12-01', 'x', 1);" \
            "share_transfer: invalid holder or circle mismatch"
expect_fail "INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, guarantee_id, receipt_no)
             SELECT c.contribution_id, 5, '2026-12-01', 'guarantor', 1, g.guarantee_id, 'TEST-GUAR'
             FROM contribution c JOIN guarantee g ON g.membership_id <> c.responsible_membership_id LIMIT 1;" \
            "payment: guarantee does not cover the owing membership"

echo "TRIGGER effects (valid statements)"
SHARE=$(sqlite3 "$TMP" "SELECT share_id FROM share WHERE circle_id = 1 LIMIT 1;")
FROM=$(sqlite3 "$TMP" "SELECT current_membership_id FROM share WHERE share_id = $SHARE;")
TO=$(sqlite3 "$TMP" "SELECT membership_id FROM membership WHERE circle_id = 1 AND membership_id <> $FROM LIMIT 1;")
expect_ok "INSERT INTO share_transfer (share_id, from_membership_id, to_membership_id, transferred_on, reason, approved_by_id)
           VALUES ($SHARE, $FROM, $TO, '2026-12-02', 'constraint test', 1);" "valid share transfer"
NOW=$(sqlite3 "$TMP" "SELECT current_membership_id FROM share WHERE share_id = $SHARE;")
if [ "$NOW" = "$TO" ]; then
  pass=$((pass + 1)); echo "  ok   transfer trigger moved the share to the new holder"
else
  fail=$((fail + 1)); echo "  FAIL transfer trigger did not move the share ($NOW != $TO)"
fi
expect_fail "INSERT INTO share_transfer (share_id, from_membership_id, to_membership_id, transferred_on, reason, approved_by_id)
             VALUES ($SHARE, $FROM, $TO, '2026-12-03', 'stale holder', 1);" \
            "share_transfer: invalid holder or circle mismatch"
expect_ok "UPDATE penalty SET waived = 1, waived_reason = 'constraint test'
           WHERE penalty_id = (SELECT MIN(penalty_id) FROM penalty);" "valid waiver with a reason"

echo
echo "RESULT: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
