-- SPDX-License-Identifier: AGPL-3.0-only
-- ============================================================================
--  Reporting views -- the "book" the organizer wishes she had
--  File   : sql/03_views.sql
--  Run    : sqlite3 gam3eya.db < sql/03_views.sql
-- ============================================================================
PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- One row per contribution with money in, penalties and the remaining balance.
-- balance = amount_due + posted penalties - payments received.
-- ---------------------------------------------------------------------------
DROP VIEW IF EXISTS v_contribution_balance;
CREATE VIEW v_contribution_balance AS
SELECT
    co.contribution_id,
    r.round_id,
    r.round_no,
    r.circle_id,
    ci.name                         AS circle_name,
    s.share_id,
    s.share_no,
    co.responsible_membership_id,
    m.person_id                     AS responsible_person_id,
    pe.full_name                    AS responsible_person,
    r.due_date,
    co.amount_due,
    COALESCE(pay.paid, 0)            AS amount_paid,
    COALESCE(pen.penalties, 0)       AS penalty_total,
    co.amount_due + COALESCE(pen.penalties, 0) - COALESCE(pay.paid, 0) AS balance,
    pay.last_paid_on
FROM contribution co
JOIN round      r  ON r.round_id  = co.round_id
JOIN circle     ci ON ci.circle_id = r.circle_id
JOIN share      s  ON s.share_id  = co.share_id
JOIN membership m  ON m.membership_id = co.responsible_membership_id
JOIN person     pe ON pe.person_id = m.person_id
LEFT JOIN (
    SELECT contribution_id, SUM(amount) AS paid, MAX(paid_on) AS last_paid_on
    FROM payment
    GROUP BY contribution_id
) pay ON pay.contribution_id = co.contribution_id
LEFT JOIN (
    SELECT contribution_id, SUM(amount) AS penalties
    FROM penalty
    WHERE waived = 0
    GROUP BY contribution_id
) pen ON pen.contribution_id = co.contribution_id;

-- ---------------------------------------------------------------------------
-- One row per membership (even with no contributions yet): total due,
-- paid, penalties and outstanding in that circle.
-- ---------------------------------------------------------------------------
DROP VIEW IF EXISTS v_member_circle_balance;
CREATE VIEW v_member_circle_balance AS
SELECT
    m.membership_id,
    m.circle_id,
    ci.name                          AS circle_name,
    m.person_id,
    pe.full_name                     AS member,
    m.status                         AS membership_status,
    COALESCE(SUM(b.amount_due), 0)    AS total_due,
    COALESCE(SUM(b.amount_paid), 0)   AS total_paid,
    COALESCE(SUM(b.penalty_total), 0) AS total_penalties,
    COALESCE(SUM(b.balance), 0)       AS outstanding
FROM membership m
JOIN circle ci ON ci.circle_id = m.circle_id
JOIN person pe ON pe.person_id = m.person_id
LEFT JOIN v_contribution_balance b
       ON b.responsible_membership_id = m.membership_id
GROUP BY m.membership_id;

-- ---------------------------------------------------------------------------
-- The payout order as it stands after every swap, next to the agreed order.
-- ---------------------------------------------------------------------------
DROP VIEW IF EXISTS v_turn_order;
CREATE VIEW v_turn_order AS
SELECT
    t.turn_id,
    t.circle_id,
    ci.name                AS circle_name,
    t.turn_no,
    s.share_no             AS current_share_no,
    cm.membership_id       AS current_membership_id,
    pm.full_name           AS current_holder,
    os.share_no            AS original_share_no,
    po.full_name           AS original_holder,
    (SELECT COUNT(*) FROM turn_swap ts
      WHERE ts.turn_a_id = t.turn_id OR ts.turn_b_id = t.turn_id) AS times_swapped
FROM turn t
JOIN circle     ci ON ci.circle_id = t.circle_id
JOIN share      s  ON s.share_id  = t.current_share_id
JOIN membership cm ON cm.membership_id = s.current_membership_id
JOIN person     pm ON pm.person_id = cm.person_id
JOIN share      os ON os.share_id  = t.original_share_id
JOIN membership om ON om.membership_id = COALESCE(
        -- the agreed-order holder: the membership that held the share
        -- before its first transfer, else the current one
        (SELECT st.from_membership_id FROM share_transfer st
          WHERE st.share_id = os.share_id
          ORDER BY st.transferred_on, st.transfer_id LIMIT 1),
        os.current_membership_id)
JOIN person     po ON po.person_id = om.person_id;

-- ---------------------------------------------------------------------------
-- Money per round: expected, collected, penalties and pot paid out.
-- ---------------------------------------------------------------------------
DROP VIEW IF EXISTS v_pot_round;
CREATE VIEW v_pot_round AS
SELECT
    r.round_id,
    r.circle_id,
    ci.name            AS circle_name,
    r.round_no,
    r.due_date,
    r.pot_amount,
    r.status,
    COALESCE((SELECT SUM(co.amount_due) FROM contribution co
               WHERE co.round_id = r.round_id), 0) AS expected_contributions,
    COALESCE((SELECT SUM(p.amount) FROM payment p
               JOIN contribution co ON co.contribution_id = p.contribution_id
               WHERE co.round_id = r.round_id), 0) AS collected,
    COALESCE((SELECT SUM(pe.amount) FROM penalty pe
               JOIN contribution co ON co.contribution_id = pe.contribution_id
               WHERE co.round_id = r.round_id AND pe.waived = 0), 0) AS penalties,
    COALESCE((SELECT SUM(po.amount) FROM payout po
               WHERE po.round_id = r.round_id), 0) AS paid_out
FROM round r
JOIN circle ci ON ci.circle_id = r.circle_id;

-- ---------------------------------------------------------------------------
-- Guarantor exposure: what the guaranteed member still owes, and how much
-- the guarantor has already covered.
-- ---------------------------------------------------------------------------
DROP VIEW IF EXISTS v_guarantee_exposure;
CREATE VIEW v_guarantee_exposure AS
SELECT
    g.guarantee_id,
    g.guarantor_person_id,
    gp.full_name                    AS guarantor,
    g.membership_id,
    mp.full_name                    AS guaranteed_member,
    ci.name                         AS circle_name,
    g.status,
    g.started_on,
    g.ended_on,
    COALESCE(SUM(b.balance), 0)      AS member_outstanding,
    COALESCE((SELECT SUM(p.amount) FROM payment p
               WHERE p.guarantee_id = g.guarantee_id), 0) AS covered_paid
FROM guarantee g
JOIN person     gp ON gp.person_id = g.guarantor_person_id
JOIN membership m  ON m.membership_id = g.membership_id
JOIN person     mp ON mp.person_id = m.person_id
JOIN circle     ci ON ci.circle_id = m.circle_id
LEFT JOIN v_contribution_balance b
       ON b.responsible_membership_id = g.membership_id
GROUP BY g.guarantee_id;
