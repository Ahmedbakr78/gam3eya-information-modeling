-- SPDX-License-Identifier: AGPL-3.0-only
-- ============================================================================
--  04_queries.sql -- the proof pack
--  Run: sqlite3 gam3eya.db < sql/04_queries.sql
--  :as_of is the reporting date so the answers stay reproducible.
-- ============================================================================
.param set :as_of date('2026-12-09')
.headers on
.mode column

-- ===========================================================================
-- Q1 (required) -- Members who have received the pot but have not fully paid.
-- For each person and circle: pot received (payouts), money charged
-- (contributions + unwaived penalties), money paid, still owed (charged -
-- paid) and net position (pot received - still owed). A member is listed
-- while anything is still owed.
-- ===========================================================================
WITH pot_received AS (
    SELECT po.received_by_person_id AS person_id,
           r.circle_id,
           SUM(po.amount)           AS pot_received
    FROM payout po
    JOIN round  r ON r.round_id = po.round_id
    GROUP BY po.received_by_person_id, r.circle_id
),
charged AS (
    SELECT m.person_id,
           m.circle_id,
           SUM(b.amount_due)      AS total_due,
           SUM(b.penalty_total)   AS total_penalties,
           SUM(b.amount_paid)     AS total_paid,
           SUM(b.balance)         AS outstanding
    FROM v_contribution_balance b
    JOIN membership m ON m.membership_id = b.responsible_membership_id
    GROUP BY m.person_id, m.circle_id
)
SELECT p.full_name                                        AS member,
       c.name                                             AS circle,
       printf('%,.2f', pr.pot_received)                    AS pot_received,
       printf('%,.2f', COALESCE(ch.total_due + ch.total_penalties, 0)) AS charged,
       printf('%,.2f', COALESCE(ch.total_paid, 0))         AS paid,
       printf('%,.2f', COALESCE(ch.outstanding, 0))        AS still_owed,
       printf('%,.2f', pr.pot_received - COALESCE(ch.outstanding, 0)) AS net_position
FROM pot_received pr
JOIN person p ON p.person_id = pr.person_id
JOIN circle c ON c.circle_id = pr.circle_id
LEFT JOIN charged ch ON ch.person_id = pr.person_id AND ch.circle_id = pr.circle_id
WHERE COALESCE(ch.outstanding, 0) > 0
ORDER BY ch.outstanding DESC;

-- ===========================================================================
-- Q2 (required) -- Total owed by each member in each circle.
-- Every membership appears, including members who owe nothing (0.00).
-- ===========================================================================
SELECT v.circle_name                              AS circle,
       v.member,
       v.membership_status                        AS status,
       printf('%,.2f', v.total_due)               AS total_due,
       printf('%,.2f', v.total_paid)              AS total_paid,
       printf('%,.2f', v.total_penalties)         AS penalties,
       printf('%,.2f', v.outstanding)             AS total_owed
FROM v_member_circle_balance v
ORDER BY v.circle_name, v.outstanding DESC, v.member;

-- ===========================================================================
-- Q3 (required) -- Turn order after all swaps.
-- The agreed order, the live order and how many swaps touched each turn.
-- ===========================================================================
SELECT turn_no                    AS turn,
       current_share_no           AS share_now,
       current_holder,
       original_share_no          AS share_agreed,
       original_holder,
       times_swapped
FROM v_turn_order
WHERE circle_id = 1
ORDER BY turn_no;

-- ===========================================================================
-- Q4 (required) -- Late payments per member.
-- Each contribution is classified once:
--   paid_late        fully paid but after the round's due date
--   partial_overdue  some money paid, still short, due date passed
--   unpaid_overdue   nothing paid, due date passed
-- Counts, worst lateness and posted penalties are grouped per member.
-- ===========================================================================
WITH classified AS (
    SELECT b.responsible_person_id AS member_id,
           b.responsible_person AS member,
           b.circle_name,
           b.balance,
           b.penalty_total,
           b.amount_due,
           b.amount_paid,
           CASE
               WHEN b.amount_paid >= b.amount_due AND b.last_paid_on > b.due_date THEN 'paid_late'
               WHEN b.amount_paid >= b.amount_due THEN 'paid_on_time'
               WHEN b.amount_paid > 0 AND :as_of > b.due_date THEN 'partial_overdue'
               WHEN b.amount_paid = 0 AND :as_of > b.due_date THEN 'unpaid_overdue'
               ELSE 'pending'
           END AS state,
           CASE
               WHEN b.amount_paid >= b.amount_due AND b.last_paid_on > b.due_date
                   THEN CAST(julianday(b.last_paid_on) - julianday(b.due_date) AS INTEGER)
               WHEN b.amount_paid < b.amount_due AND :as_of > b.due_date
                   THEN CAST(julianday(:as_of) - julianday(b.due_date) AS INTEGER)
               ELSE 0
           END AS days_late
    FROM v_contribution_balance b
)
SELECT member,
       circle_name                                    AS circle,
       SUM(state = 'paid_late')                       AS late_but_paid,
       SUM(state IN ('partial_overdue', 'unpaid_overdue')) AS overdue_now,
       MAX(days_late)                                 AS worst_days_late,
       printf('%,.2f', SUM(CASE WHEN state IN ('paid_late','partial_overdue','unpaid_overdue')
                                THEN balance ELSE 0 END)) AS amount_in_late_items,
       printf('%,.2f', SUM(penalty_total))             AS penalties
FROM classified
WHERE state NOT IN ('paid_on_time', 'pending')
GROUP BY member_id, member, circle_name
ORDER BY overdue_now DESC, late_but_paid DESC, member;

-- ===========================================================================
-- Q5 -- Is each round's pot fully funded?
-- collected - paid out = cash balance of the round. A negative balance means
-- the organizer put her own money in to pay the pot on time (pot shortfall).
-- Penalties are charges, not cash, so they are shown but not added.
-- ===========================================================================
SELECT round_no                                      AS round,
       due_date,
       printf('%,.2f', pot_amount)                   AS pot_due,
       printf('%,.2f', collected)                     AS collected,
       printf('%,.2f', penalties)                     AS penalty_charges,
       printf('%,.2f', paid_out)                      AS pot_paid,
       printf('%,.2f', collected - paid_out)          AS cash_balance,
       printf('%,.2f', pot_amount - collected)        AS shortfall_vs_pot
FROM v_pot_round
WHERE circle_id = 1
ORDER BY round_no;

-- ===========================================================================
-- Q6 -- Guarantor exposure: who guarantees whom, what is still owed by the
-- guaranteed member, and what the guarantor has already paid.
-- ===========================================================================
SELECT guarantor,
       guaranteed_member,
       circle_name                                  AS circle,
       status,
       started_on,
       COALESCE(ended_on, '-')                       AS ended_on,
       printf('%,.2f', member_outstanding)           AS member_still_owes,
       printf('%,.2f', covered_paid)                 AS guarantor_paid
FROM v_guarantee_exposure
ORDER BY member_outstanding DESC, guarantor;

-- ===========================================================================
-- Q7 -- Dropout and replacement trail.
-- Shows how many rounds the leaver kept (old arrears) and how many the
-- replacement took over (future rounds).
-- ===========================================================================
SELECT st.transfer_id,
       ci.name                                      AS circle,
       s.share_no,
       pf.full_name                                 AS leaving_member,
       pt.full_name                                 AS replacement,
       st.transferred_on,
       (SELECT COUNT(*) FROM contribution c
         WHERE c.share_id = s.share_id
           AND c.responsible_membership_id = st.from_membership_id) AS rounds_kept_by_leaver,
       (SELECT COUNT(*) FROM contribution c
         WHERE c.share_id = s.share_id
           AND c.responsible_membership_id = st.to_membership_id)   AS rounds_taken_by_replacement,
       st.reason
FROM share_transfer st
JOIN share      s  ON s.share_id = st.share_id
JOIN circle     ci ON ci.circle_id = s.circle_id
JOIN membership mf ON mf.membership_id = st.from_membership_id
JOIN person     pf ON pf.person_id = mf.person_id
JOIN membership mt ON mt.membership_id = st.to_membership_id
JOIN person     pt ON pt.person_id = mt.person_id;

-- ===========================================================================
-- Q8 -- One member's full statement (Tarek, circle 1): every round, payments
-- and penalties, with the running balance after each round.
-- ===========================================================================
SELECT b.round_no                                    AS round,
       b.due_date,
       printf('%,.2f', b.amount_due)                  AS due,
       printf('%,.2f', b.amount_paid)                 AS paid,
       printf('%,.2f', b.penalty_total)               AS penalties,
       printf('%,.2f', b.balance)                     AS balance_after,
       printf('%,.2f', SUM(b.balance) OVER (ORDER BY b.round_no)) AS running_balance,
       COALESCE((SELECT group_concat(pay.paid_on || ' ' || printf('%,.0f', pay.amount), ' + ')
                   FROM payment pay WHERE pay.contribution_id = b.contribution_id), '-') AS payments,
       COALESCE((SELECT group_concat(pe.reason || CASE WHEN pe.waived = 1 THEN ' [WAIVED]' ELSE '' END, '; ')
                   FROM penalty pe WHERE pe.contribution_id = b.contribution_id), '-') AS penalty_notes
FROM v_contribution_balance b
-- Tarek Nabil is person 9 and circle 1 is Gam'eya El-Nour. Filtering by id and
-- circle keeps same-named people and his other circles out of the statement.
WHERE b.responsible_person_id = 9
  AND b.circle_id = 1
ORDER BY b.round_no;

-- ===========================================================================
-- Q9 -- Who holds more than one share (the "member with two shares" case)?
-- ===========================================================================
SELECT p.full_name                                   AS member,
       c.name                                        AS circle,
       COUNT(*)                                      AS shares_held,
       group_concat(s.share_no, ', ')                 AS share_numbers,
       printf('%,.2f', COUNT(*) *
              (SELECT pot_amount FROM round WHERE circle_id = c.circle_id LIMIT 1)) AS pot_value_held
FROM share s
JOIN membership m ON m.membership_id = s.current_membership_id
JOIN person     p ON p.person_id = m.person_id
JOIN circle     c ON c.circle_id = s.circle_id
GROUP BY m.membership_id
HAVING COUNT(*) > 1;

-- ===========================================================================
-- Q10 -- Penalty ledger: posted, waived and still accruing.
-- Part A: every posted penalty.  Part B: penalties not yet posted for
-- contributions that are overdue, still unpaid and have no penalty yet
-- (days overdue x the circle's own rate, capped at 300 -- circles use 5,
-- 10 or 15). A contribution carries at most one penalty, so a contribution
-- that already has one is not counted again.
-- ===========================================================================
SELECT pe.penalty_id,
       p.full_name                                   AS member,
       ci.name                                       AS circle,
       r.round_no                                    AS round,
       printf('%,.2f', pe.amount)                     AS penalty,
       pe.imposed_on,
       CASE WHEN pe.waived = 1 THEN 'WAIVED' ELSE 'posted' END AS state,
       pe.reason,
       COALESCE(pe.waived_reason, '-')                AS waived_reason
FROM penalty pe
JOIN contribution co ON co.contribution_id = pe.contribution_id
JOIN round        r  ON r.round_id = co.round_id
JOIN circle       ci ON ci.circle_id = r.circle_id
JOIN membership   m  ON m.membership_id = co.responsible_membership_id
JOIN person       p  ON p.person_id = m.person_id
ORDER BY pe.penalty_id;

-- Part B -- accruing but not yet posted (as of :as_of).
SELECT b.responsible_person                           AS member,
       b.circle_name                                 AS circle,
       b.round_no                                    AS round,
       b.due_date,
       CAST(julianday(:as_of) - julianday(b.due_date) AS INTEGER) AS days_overdue,
       printf('%,.2f', b.balance)                     AS unpaid_balance,
       printf('%,.2f', MIN(300.0,
             CAST(julianday(:as_of) - julianday(b.due_date) AS INTEGER)
             * ci.penalty_per_late_day))              AS accruing_penalty
FROM v_contribution_balance b
JOIN circle ci ON ci.circle_id = b.circle_id
WHERE b.amount_paid < b.amount_due
  AND :as_of > b.due_date
  AND NOT EXISTS (SELECT 1 FROM penalty pe WHERE pe.contribution_id = b.contribution_id)
ORDER BY accruing_penalty DESC, member;

-- ===========================================================================
-- Q11 -- Integrity checks. Every count must be 0; anything else is a bug.
-- ===========================================================================
SELECT 'payout receiver is not the round''s turn holder' AS check_name, COUNT(*) AS violations
FROM payout po
JOIN round r ON r.round_id = po.round_id
JOIN turn  t ON t.turn_id = r.turn_id
JOIN share s ON s.share_id = t.current_share_id
JOIN membership m ON m.membership_id = s.current_membership_id
WHERE m.person_id <> po.received_by_person_id
  -- a share may change hands after its pot was paid: the earlier holder is right
  AND NOT EXISTS (SELECT 1 FROM share_transfer st
                  JOIN membership old ON old.membership_id = st.from_membership_id
                  WHERE st.share_id = s.share_id AND st.transferred_on >= po.paid_on
                    AND old.person_id = po.received_by_person_id)
UNION ALL
SELECT 'contribution share and round in different circles', COUNT(*)
FROM contribution co JOIN round r ON r.round_id = co.round_id
JOIN share s ON s.share_id = co.share_id
WHERE r.circle_id <> s.circle_id
UNION ALL
SELECT 'payment exceeds amount due plus unwaived penalties', COUNT(*)
FROM (SELECT contribution_id, SUM(amount) AS paid FROM payment GROUP BY contribution_id) p
JOIN contribution co ON co.contribution_id = p.contribution_id
WHERE p.paid > co.amount_due
      + COALESCE((SELECT SUM(amount) FROM penalty pe
                   WHERE pe.contribution_id = co.contribution_id AND pe.waived = 0), 0)
UNION ALL
SELECT 'duplicate share numbers in a circle', COUNT(*)
FROM (SELECT circle_id, share_no FROM share GROUP BY circle_id, share_no HAVING COUNT(*) > 1)
UNION ALL
SELECT 'a member holds a share but no membership in that circle', COUNT(*)
FROM share s JOIN membership m ON m.membership_id = s.current_membership_id
WHERE m.circle_id <> s.circle_id
UNION ALL
SELECT 'round paid out more than once', COUNT(*)
FROM (SELECT round_id FROM payout GROUP BY round_id HAVING COUNT(*) > 1)
UNION ALL
SELECT 'two turns point at the same share', COUNT(*)
FROM (SELECT circle_id, current_share_id FROM turn
      GROUP BY circle_id, current_share_id HAVING COUNT(*) > 1)
UNION ALL
SELECT 'a payment names a penalty of another contribution', COUNT(*)
FROM payment p JOIN penalty pe ON pe.penalty_id = p.penalty_id
WHERE pe.contribution_id <> p.contribution_id
UNION ALL
SELECT 'a share was transferred to a dropped member', COUNT(*)
FROM share_transfer st JOIN membership m ON m.membership_id = st.to_membership_id
WHERE m.status = 'dropped'
UNION ALL
SELECT 'a person guarantees their own membership', COUNT(*)
FROM guarantee g JOIN membership m ON m.membership_id = g.membership_id
WHERE g.guarantor_person_id = m.person_id;

-- ===========================================================================
-- Q12 -- The current round (round 9): who has paid and who still owes?
-- ===========================================================================
SELECT b.responsible_person                           AS member,
       b.share_no,
       b.due_date,
       printf('%,.2f', b.amount_due)                  AS due,
       printf('%,.2f', b.amount_paid)                 AS paid,
       printf('%,.2f', b.penalty_total)               AS penalties,
       printf('%,.2f', b.balance)                     AS balance,
       CASE WHEN b.balance <= 0 THEN 'PAID'
            WHEN :as_of > b.due_date THEN 'OVERDUE'
            ELSE 'open' END                          AS state
FROM v_contribution_balance b
WHERE b.circle_id = 1 AND b.round_no = 9
ORDER BY b.balance DESC, b.responsible_person;
