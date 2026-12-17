#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# ============================================================================
#  test_constraints.sh -- try to break the schema on a disposable copy
#
#  Every bad statement below must be rejected by a CHECK, UNIQUE, PRIMARY KEY,
#  FOREIGN KEY or trigger. Every good statement must be accepted, and the
#  triggers that maintain derived state must actually do their job.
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

expect_value() { # SQL, expected, label
  local got
  got=$(sqlite3 "$TMP" "$1")
  if [ "$got" = "$2" ]; then
    pass=$((pass + 1)); printf '  ok   %s (%s)\n' "$3" "$got"
  else
    fail=$((fail + 1)); printf '  FAIL %s: expected %s, got %s\n' "$3" "$2" "$got"
  fi
}


# Checked first, on the untouched copy: the seed must be chronologically
# consistent with trg_swap_not_paid and trg_payout_valid (those compare
# insertion order, not dates).
echo "Seed data chronology"
expect_value "SELECT COUNT(DISTINCT ts.swap_id) FROM turn_swap ts
              JOIN round r ON r.turn_id IN (ts.turn_a_id, ts.turn_b_id)
              JOIN payout po ON po.round_id = r.round_id
              WHERE po.paid_on <= ts.swapped_on;" "0" "no seeded swap is dated on or after a payout of either turn"
expect_value "SELECT COUNT(*) FROM payout po
              JOIN round r ON r.round_id = po.round_id
              JOIN turn t ON t.turn_id = r.turn_id
              JOIN share s ON s.share_id = t.current_share_id
              JOIN membership m ON m.membership_id = COALESCE(
                (SELECT st.from_membership_id FROM share_transfer st
                 WHERE st.share_id = s.share_id AND st.transferred_on > po.paid_on
                 ORDER BY st.transferred_on, st.transfer_id LIMIT 1),
                s.current_membership_id)
              WHERE m.person_id <> po.received_by_person_id;" "0" "every seeded payout went to the holder of the share on paid_on"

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
# M8: a guarantor payment must name a guarantee.
expect_fail "INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, receipt_no)
             VALUES (99, 5, '2026-12-01', 'guarantor', 1, 'TEST-GUAR-NONE');" "CHECK constraint failed"
# A round cannot be closed before its due date.
expect_fail "UPDATE round SET closed_on = date(due_date, '-1 day') WHERE round_id = 1;" "CHECK constraint failed"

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
             SELECT 99, amount, paid_on, method, paid_by_person_id, receipt_no FROM payment WHERE payment_id = 1;" "UNIQUE constraint failed"

echo "TRIGGERS: circle consistency (C5) and edits (M2)"
expect_fail "INSERT INTO round (circle_id, turn_id, round_no, due_date, pot_amount)
             VALUES (1, (SELECT turn_id FROM turn WHERE circle_id = 2 LIMIT 1), 9999, '2027-01-01', 1000);" \
            "round: turn belongs to another circle"
expect_fail "UPDATE round SET turn_id = (SELECT turn_id FROM turn WHERE circle_id = 2 LIMIT 1) WHERE round_id = 1;" \
            "round: turn belongs to another circle"
expect_fail "INSERT INTO contribution (round_id, share_id, responsible_membership_id, amount_due)
             VALUES ((SELECT round_id FROM round WHERE circle_id = 1 LIMIT 1),
                     (SELECT share_id FROM share WHERE circle_id = 2 LIMIT 1),
                     (SELECT membership_id FROM membership WHERE circle_id = 1 LIMIT 1), 100);" \
            "contribution: share, round and membership must be in one circle"
expect_fail "UPDATE contribution SET share_id = (SELECT share_id FROM share WHERE circle_id = 2 LIMIT 1) WHERE contribution_id = 1;" \
            "contribution: share, round and membership must be in one circle"
expect_fail "INSERT INTO turn_swap (turn_a_id, turn_b_id, swapped_on, reason, agreed_by_id)
             VALUES ((SELECT turn_id FROM turn t WHERE circle_id = 1 AND NOT EXISTS (SELECT 1 FROM round r JOIN payout po ON po.round_id = r.round_id WHERE r.turn_id = t.turn_id) LIMIT 1),
                        (SELECT turn_id FROM turn t WHERE circle_id <> 1 AND NOT EXISTS (SELECT 1 FROM round r JOIN payout po ON po.round_id = r.round_id WHERE r.turn_id = t.turn_id) LIMIT 1), '2026-12-01', 'x', 1);" \
            "turn_swap: both turns must belong to the same circle"
expect_fail "UPDATE share SET current_membership_id = (SELECT membership_id FROM membership WHERE circle_id = 2 LIMIT 1) WHERE share_id = 1;" \
            "share: holder is not a member of the share circle"
expect_fail "UPDATE turn SET current_share_id = (SELECT share_id FROM share WHERE circle_id = 2 LIMIT 1) WHERE turn_id = 1;" \
            "turn: original or current share is from another circle"

echo "TRIGGERS: transfers, guarantees, payouts, payments"
expect_fail "INSERT INTO share_transfer (share_id, from_membership_id, to_membership_id, transferred_on, reason, approved_by_id)
             VALUES ((SELECT share_id FROM share WHERE circle_id = 1 LIMIT 1),
                     (SELECT membership_id FROM membership WHERE circle_id = 2 LIMIT 1),
                     (SELECT membership_id FROM membership WHERE circle_id = 1 LIMIT 1), '2026-12-01', 'x', 1);" \
            "share_transfer: invalid holder, circle mismatch, or dropped receiver"
expect_fail "INSERT INTO share_transfer (share_id, from_membership_id, to_membership_id, transferred_on, reason, approved_by_id)
             VALUES ((SELECT share_id FROM share WHERE circle_id = 1 AND share_no = 10),
                     (SELECT current_membership_id FROM share WHERE circle_id = 1 AND share_no = 10),
                     (SELECT membership_id FROM membership WHERE circle_id = 1 AND status = 'dropped' LIMIT 1),
                     '2026-12-01', 'x', 1);" \
            "share_transfer: invalid holder, circle mismatch, or dropped receiver"
expect_fail "INSERT INTO guarantee (guarantor_person_id, membership_id, started_on, status)
             VALUES ((SELECT person_id FROM membership WHERE membership_id = 1), 1, '2026-01-01', 'active');" \
            "guarantee: a person cannot guarantee their own membership"
expect_fail "INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, guarantee_id, receipt_no)
             SELECT c.contribution_id, 5, '2026-12-01', 'guarantor', 1, g.guarantee_id, 'TEST-GUAR'
             FROM contribution c JOIN guarantee g ON g.membership_id <> c.responsible_membership_id
             WHERE NOT EXISTS (SELECT 1 FROM payment p WHERE p.contribution_id = c.contribution_id)
             LIMIT 1;" \
            "payment: guarantee does not cover the owing membership"
expect_fail "INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, receipt_no)
             VALUES (1, 50000, '2026-12-01', 'cash', 1, 'TEST-OVERPAY');" \
            "payment: exceeds amount due plus unwaived penalties"
expect_fail "INSERT INTO payout (round_id, amount, paid_on, method, received_by_person_id)
             VALUES ((SELECT round_id FROM round WHERE circle_id = 1 AND round_no = 9),
                     999999, '2026-12-05', 'cash', 1);" \
            "payout: wrong receiver, wrong amount, or before the due date"
expect_fail "INSERT INTO payout (round_id, amount, paid_on, method, received_by_person_id)
             VALUES ((SELECT round_id FROM round WHERE circle_id = 1 AND round_no = 9),
                     (SELECT pot_amount FROM round WHERE circle_id = 1 AND round_no = 9),
                     '2026-12-05', 'cash',
                     (SELECT m.person_id FROM membership m
                       WHERE m.membership_id <> (SELECT s.current_membership_id
                                                   FROM round r JOIN turn t ON t.turn_id = r.turn_id
                                                   JOIN share s ON s.share_id = t.current_share_id
                                                  WHERE r.round_id = (SELECT round_id FROM round
                                                                       WHERE circle_id = 1 AND round_no = 9))
                       LIMIT 1));" \
            "payout: wrong receiver, wrong amount, or before the due date"
expect_fail "INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, penalty_id, receipt_no)
             SELECT 99, 1, '2026-12-01', 'cash', 1, pe.penalty_id, 'TEST-PEN-WRONG'
             FROM penalty pe WHERE pe.contribution_id <> 99 LIMIT 1;" \
            "payment: penalty belongs to another contribution"

echo "TRIGGER effects (valid statements)"
SHARE=$(sqlite3 "$TMP" "SELECT share_id FROM share WHERE circle_id = 1 LIMIT 1;")
FROM=$(sqlite3 "$TMP" "SELECT current_membership_id FROM share WHERE share_id = $SHARE;")
TO=$(sqlite3 "$TMP" "SELECT membership_id FROM membership WHERE circle_id = 1 AND status = 'active' AND membership_id <> $FROM LIMIT 1;")
expect_ok "INSERT INTO share_transfer (share_id, from_membership_id, to_membership_id, transferred_on, reason, approved_by_id)
           VALUES ($SHARE, $FROM, $TO, '2026-12-02', 'constraint test', 1);" "valid share transfer"
expect_value "SELECT current_membership_id FROM share WHERE share_id = $SHARE;" "$TO" \
             "transfer trigger moved the share to the new holder"
expect_fail "INSERT INTO share_transfer (share_id, from_membership_id, to_membership_id, transferred_on, reason, approved_by_id)
             VALUES ($SHARE, $FROM, $TO, '2026-12-03', 'stale holder', 1);" \
            "share_transfer: invalid holder, circle mismatch, or dropped receiver"
expect_ok "UPDATE penalty SET waived = 1, waived_reason = 'constraint test'
           WHERE penalty_id = (SELECT MIN(penalty_id) FROM penalty);" "valid waiver with a reason"

# M1: a recorded swap exchanges the two turns' shares (both turns not yet paid out).
UNPAID="FROM turn t WHERE NOT EXISTS (SELECT 1 FROM round r JOIN payout po ON po.round_id = r.round_id WHERE r.turn_id = t.turn_id)"
T_A=$(sqlite3 "$TMP" "SELECT MIN(turn_id) $UNPAID AND t.circle_id = 1;")
T_B=$(sqlite3 "$TMP" "SELECT MAX(turn_id) $UNPAID AND t.circle_id = 1;")
A_SHARE=$(sqlite3 "$TMP" "SELECT current_share_id FROM turn WHERE turn_id = $T_A;")
B_SHARE=$(sqlite3 "$TMP" "SELECT current_share_id FROM turn WHERE turn_id = $T_B;")
expect_ok "INSERT INTO turn_swap (turn_a_id, turn_b_id, swapped_on, reason, agreed_by_id)
           VALUES ($T_A, $T_B, '2026-12-04', 'constraint test', 1);" "valid swap"
expect_value "SELECT current_share_id FROM turn WHERE turn_id = $T_A;" "$B_SHARE" "swap trigger moved the first turn to the other share"
expect_value "SELECT current_share_id FROM turn WHERE turn_id = $T_B;" "$A_SHARE" "swap trigger moved the second turn to the other share"
expect_fail "INSERT INTO turn (circle_id, turn_no, original_share_id, current_share_id)
             VALUES (1, 9999, (SELECT current_share_id FROM turn WHERE turn_id = 1),
                     (SELECT current_share_id FROM turn WHERE turn_id = 1));" \
            "turn: two turns cannot point to the same share"
expect_fail "UPDATE turn SET current_share_id = $B_SHARE WHERE turn_id = $T_B;" \
            "turn: two turns cannot point to the same share"
T_PAID=$(sqlite3 "$TMP" "SELECT r.turn_id FROM round r JOIN payout po ON po.round_id = r.round_id WHERE r.circle_id = 1 LIMIT 1;")
expect_fail "INSERT INTO turn_swap (turn_a_id, turn_b_id, swapped_on, reason, agreed_by_id)
             VALUES ($T_PAID, $T_A, '2026-12-04', 'constraint test', 1);" \
            "turn_swap: a paid-out turn cannot be swapped"

# C1: a zero-rate circle charges no penalty for a late payment.
SETUP_ZERO="INSERT INTO circle (circle_id, name, monthly_contribution, penalty_per_late_day, start_date, status, organizer_id)
               VALUES (999999, 'Test Zero Rate', 100, 0, '2026-01-01', 'active', 1);
             INSERT INTO membership (membership_id, circle_id, person_id, joined_on, status)
               VALUES (999999, 999999, 1, '2026-01-01', 'active');
             INSERT INTO share (share_id, circle_id, share_no, current_membership_id, holder_since)
               VALUES (999999, 999999, 1, 999999, '2026-01-01');
             INSERT INTO turn (turn_id, circle_id, turn_no, original_share_id, current_share_id)
               VALUES (999999, 999999, 1, 999999, 999999);
             INSERT INTO round (round_id, circle_id, turn_id, round_no, due_date, pot_amount, status)
               VALUES (999999, 999999, 999999, 1, '2026-01-01', 100, 'collecting');
             INSERT INTO contribution (contribution_id, round_id, share_id, responsible_membership_id, amount_due)
               VALUES (999999, 999999, 999999, 999999, 100);"
expect_ok "$SETUP_ZERO" "zero-rate test circle"
expect_ok "INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, receipt_no)
           VALUES (999999, 25, '2026-01-10', 'cash', 1, 'TEST-ZERO-RATE');" "late payment in a zero-rate circle"
expect_value "SELECT COUNT(*) FROM penalty WHERE contribution_id = 999999;" "0" \
             "zero-rate circle posted no penalty"

# C2: a penalty can be paid by its own payment.
PEN=$(sqlite3 "$TMP" "SELECT penalty_id FROM penalty WHERE waived = 0 ORDER BY penalty_id LIMIT 1;")
PEN_CONTRIB=$(sqlite3 "$TMP" "SELECT contribution_id FROM penalty WHERE penalty_id = $PEN;")
PEN_AMOUNT=$(sqlite3 "$TMP" "SELECT amount FROM penalty WHERE penalty_id = $PEN;")
expect_ok "INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, penalty_id, receipt_no)
           VALUES ($PEN_CONTRIB, $PEN_AMOUNT, '2026-12-02', 'cash', 1, $PEN, 'TEST-PEN-PAID');" \
           "payment that settles a penalty"

# C3: closing a round posts a penalty for a member who never paid.
expect_ok "UPDATE circle SET penalty_per_late_day = 10 WHERE circle_id = 999999;
           UPDATE round SET status = 'closed', closed_on = '2026-02-01' WHERE round_id = 999999;" \
           "closing a round with an unpaid contribution"
expect_value "SELECT COUNT(*) FROM penalty WHERE contribution_id = 999999;" "1" \
             "closing the round posted exactly one penalty"

echo "TRIGGERS: the remaining mutations"

# circle agreement on INSERT (the _upd halves are above)
expect_fail "INSERT INTO share (circle_id, share_no, current_membership_id, holder_since)
             VALUES (1, 9999, (SELECT membership_id FROM membership WHERE circle_id = 2 LIMIT 1), '2026-12-01');" \
            "share: holder is not a member of the share circle"
expect_fail "INSERT INTO turn (circle_id, turn_no, original_share_id, current_share_id)
             VALUES (1, 9999, (SELECT share_id FROM share WHERE circle_id = 1 LIMIT 1),
                              (SELECT share_id FROM share WHERE circle_id = 2 LIMIT 1));" \
            "turn: original or current share is from another circle"

# the _upd halves of rules whose INSERT half is tested above
SW=$(sqlite3 "$TMP" "SELECT swap_id FROM turn_swap LIMIT 1;")
SW_OTHER=$(sqlite3 "$TMP" "SELECT turn_id FROM turn WHERE circle_id <> (SELECT circle_id FROM turn WHERE turn_id = (SELECT turn_a_id FROM turn_swap WHERE swap_id = $SW)) LIMIT 1;")
expect_fail "UPDATE turn_swap SET turn_b_id = $SW_OTHER WHERE swap_id = $SW;" \
            "turn_swap: both turns must belong to the same circle"

TR=$(sqlite3 "$TMP" "SELECT transfer_id FROM share_transfer LIMIT 1;")
M_DROPPED=$(sqlite3 "$TMP" "SELECT membership_id FROM membership WHERE status = 'dropped' LIMIT 1;")
expect_fail "UPDATE share_transfer SET to_membership_id = $M_DROPPED WHERE transfer_id = $TR;" \
            "share_transfer: invalid holder, circle mismatch, or dropped receiver"

PAY1=$(sqlite3 "$TMP" "SELECT payment_id FROM payment LIMIT 1;")
expect_fail "UPDATE payment SET amount = 999999 WHERE payment_id = $PAY1;" \
            "payment: exceeds amount due plus unwaived penalties"
PO1=$(sqlite3 "$TMP" "SELECT payout_id FROM payout LIMIT 1;")
expect_fail "UPDATE payout SET amount = amount + 1 WHERE payout_id = $PO1;" \
            "payout: wrong receiver, wrong amount, or before the due date"

PAY2=$(sqlite3 "$TMP" "SELECT payment_id FROM payment WHERE penalty_id IS NULL LIMIT 1;")
PEN_OTHER=$(sqlite3 "$TMP" "SELECT penalty_id FROM penalty WHERE contribution_id <> (SELECT contribution_id FROM payment WHERE payment_id = $PAY2) LIMIT 1;")
expect_fail "UPDATE payment SET penalty_id = $PEN_OTHER WHERE payment_id = $PAY2;" \
            "payment: penalty belongs to another contribution"

PAY3=$(sqlite3 "$TMP" "SELECT payment_id FROM payment WHERE guarantee_id IS NOT NULL LIMIT 1;")
G_BAD=$(sqlite3 "$TMP" "SELECT g.guarantee_id FROM guarantee g WHERE g.membership_id <> (SELECT c.responsible_membership_id FROM payment p JOIN contribution c ON c.contribution_id = p.contribution_id WHERE p.payment_id = $PAY3) LIMIT 1;")
expect_fail "UPDATE payment SET guarantee_id = $G_BAD WHERE payment_id = $PAY3;" \
            "payment: guarantee does not cover the owing membership"

P_SELF=$(sqlite3 "$TMP" "SELECT person_id FROM membership WHERE circle_id = 1 LIMIT 1;")
M_SELF=$(sqlite3 "$TMP" "SELECT membership_id FROM membership WHERE circle_id = 1 AND person_id = $P_SELF;")
M_OTHER=$(sqlite3 "$TMP" "SELECT membership_id FROM membership WHERE circle_id = 1 AND person_id <> $P_SELF LIMIT 1;")
expect_ok "INSERT INTO guarantee (guarantor_person_id, membership_id, started_on, status)
           VALUES ($P_SELF, $M_OTHER, '2026-01-01', 'active');" "guarantee fixture for the update test"
G_SELF=$(sqlite3 "$TMP" "SELECT MAX(guarantee_id) FROM guarantee;")
expect_fail "UPDATE guarantee SET membership_id = $M_SELF WHERE guarantee_id = $G_SELF;" \
            "guarantee: a person cannot guarantee their own membership"

# the automatic penalty really posts in a circle that charges one
# (the test circle's rate was set to 10 above; this is a fresh share/round)
SETUP_LATE="INSERT INTO share (share_id, circle_id, share_no, current_membership_id, holder_since)
               VALUES (999998, 999999, 2, 999999, '2026-01-01');
             INSERT INTO turn (turn_id, circle_id, turn_no, original_share_id, current_share_id)
               VALUES (999998, 999999, 2, 999998, 999998);
             INSERT INTO round (round_id, circle_id, turn_id, round_no, due_date, pot_amount, status)
               VALUES (999998, 999999, 999998, 2, '2026-01-01', 100, 'collecting');
             INSERT INTO contribution (contribution_id, round_id, share_id, responsible_membership_id, amount_due)
               VALUES (999998, 999998, 999998, 999999, 100);"
expect_ok "$SETUP_LATE" "second share and round in the test circle"
expect_ok "INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, receipt_no)
           VALUES (999998, 25, '2026-01-10', 'cash', 1, 'TEST-LATE-PEN');" "late payment in a rate-bearing circle"
expect_value "SELECT COUNT(*) FROM penalty WHERE contribution_id = 999998;" "1" \
             "late payment posted exactly one penalty"

echo
echo "RESULT: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
