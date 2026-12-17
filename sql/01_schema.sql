-- SPDX-License-Identifier: AGPL-3.0-only
-- ============================================================================
--  Gam'eya (Rotating Savings Circle) -- Database schema
--  File     : sql/01_schema.sql
--  Engine   : SQLite 3 (portable, zero-install; see docs/01-solution-document.md)
--  Model    : 14 tables in 3NF, 29 integrity triggers, 5 reporting views
--  Run      : sqlite3 gam3eya.db < sql/01_schema.sql
-- ============================================================================
PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- 0. Clean slate (reverse dependency order) so the script is re-runnable
-- ---------------------------------------------------------------------------
DROP VIEW  IF EXISTS v_pot_round;
DROP VIEW  IF EXISTS v_turn_order;
DROP VIEW  IF EXISTS v_contribution_balance;
DROP VIEW  IF EXISTS v_member_circle_balance;
DROP VIEW  IF EXISTS v_guarantee_exposure;
DROP TABLE IF EXISTS swap_stage;
DROP TABLE IF EXISTS audit_event;
DROP TABLE IF EXISTS payout;
DROP TABLE IF EXISTS penalty;
DROP TABLE IF EXISTS payment;
DROP TABLE IF EXISTS guarantee;
DROP TABLE IF EXISTS contribution;
DROP TABLE IF EXISTS round;
DROP TABLE IF EXISTS turn_swap;
DROP TABLE IF EXISTS turn;
DROP TABLE IF EXISTS share_transfer;
DROP TABLE IF EXISTS share;
DROP TABLE IF EXISTS membership;
DROP TABLE IF EXISTS circle;
DROP TABLE IF EXISTS person;

-- ---------------------------------------------------------------------------
-- 1. PERSON -- anybody who can act: member, organizer or guarantor.
--    Identity: national_id (or phone when the ID has not been collected).
-- ---------------------------------------------------------------------------
CREATE TABLE person (
    person_id    INTEGER PRIMARY KEY,
    full_name    TEXT    NOT NULL CHECK (length(trim(full_name)) BETWEEN 3 AND 120),
    phone        TEXT    NOT NULL UNIQUE CHECK (length(phone) >= 7),
    national_id  TEXT    UNIQUE CHECK (national_id IS NULL OR length(national_id) = 14),
    email        TEXT,
    joined_on    TEXT    NOT NULL DEFAULT (date('now'))
                         CHECK (joined_on IS date(joined_on))
);

-- ---------------------------------------------------------------------------
-- 2. CIRCLE -- one gam'eya: a fixed monthly contribution and a fixed pot.
-- ---------------------------------------------------------------------------
CREATE TABLE circle (
    circle_id             INTEGER PRIMARY KEY,
    name                  TEXT    NOT NULL UNIQUE,
    monthly_contribution  REAL    NOT NULL CHECK (monthly_contribution > 0),
    penalty_per_late_day  REAL    NOT NULL DEFAULT 0 CHECK (penalty_per_late_day >= 0),
    start_date            TEXT    NOT NULL CHECK (start_date IS date(start_date)),
    status                TEXT    NOT NULL DEFAULT 'forming'
                                  CHECK (status IN ('forming','active','completed','cancelled')),
    organizer_id          INTEGER NOT NULL REFERENCES person(person_id)
                                  ON UPDATE CASCADE ON DELETE RESTRICT,
    notes                 TEXT
);

-- ---------------------------------------------------------------------------
-- 3. MEMBERSHIP -- a person's participation in one circle (the "who").
--    A person may join many circles; inside a circle they join once.
-- ---------------------------------------------------------------------------
CREATE TABLE membership (
    membership_id INTEGER PRIMARY KEY,
    circle_id     INTEGER NOT NULL REFERENCES circle(circle_id)
                          ON UPDATE CASCADE ON DELETE CASCADE,
    person_id     INTEGER NOT NULL REFERENCES person(person_id)
                          ON UPDATE CASCADE ON DELETE RESTRICT,
    joined_on     TEXT    NOT NULL CHECK (joined_on IS date(joined_on)),
    status        TEXT    NOT NULL DEFAULT 'active'
                          CHECK (status IN ('active','dropped','completed')),
    dropped_on    TEXT    CHECK (dropped_on IS NULL OR dropped_on IS date(dropped_on)),
    UNIQUE (circle_id, person_id),
    CHECK ((status = 'dropped') = (dropped_on IS NOT NULL))
);
CREATE INDEX ix_membership_person ON membership(person_id);
CREATE INDEX ix_membership_circle ON membership(circle_id);

-- ---------------------------------------------------------------------------
-- 4. SHARE -- what actually rotates: one turn, one pot, one contribution
--    per round. A membership may hold one or more shares (the story has a
--    member holding two). The holder changes when a share is transferred.
--    circle_id is derivable from current_membership_id -> membership; it is
--    kept for the natural key (circle_id, share_no) and kept honest by
--    trg_share_circle_match.
-- ---------------------------------------------------------------------------
CREATE TABLE share (
    share_id              INTEGER PRIMARY KEY,
    circle_id             INTEGER NOT NULL REFERENCES circle(circle_id)
                                  ON UPDATE CASCADE ON DELETE CASCADE,
    share_no              INTEGER NOT NULL CHECK (share_no > 0),
    current_membership_id INTEGER NOT NULL REFERENCES membership(membership_id)
                                  ON UPDATE CASCADE ON DELETE RESTRICT,
    holder_since          TEXT    NOT NULL CHECK (holder_since IS date(holder_since)),
    UNIQUE (circle_id, share_no)
);
CREATE INDEX ix_share_membership ON share(current_membership_id);

-- ---------------------------------------------------------------------------
-- 5. SHARE_TRANSFER -- dropout / replacement history. A transfer moves the
--    share (and with it the remaining turns) from one membership to another.
-- ---------------------------------------------------------------------------
CREATE TABLE share_transfer (
    transfer_id        INTEGER PRIMARY KEY,
    share_id           INTEGER NOT NULL REFERENCES share(share_id)
                               ON UPDATE CASCADE ON DELETE CASCADE,
    from_membership_id INTEGER NOT NULL REFERENCES membership(membership_id)
                               ON UPDATE CASCADE ON DELETE RESTRICT,
    to_membership_id   INTEGER NOT NULL REFERENCES membership(membership_id)
                               ON UPDATE CASCADE ON DELETE RESTRICT,
    transferred_on     TEXT    NOT NULL CHECK (transferred_on IS date(transferred_on)),
    reason             TEXT    NOT NULL,
    approved_by_id     INTEGER NOT NULL REFERENCES person(person_id)
                               ON UPDATE CASCADE ON DELETE RESTRICT,
    CHECK (from_membership_id <> to_membership_id)
);
CREATE INDEX ix_transfer_share ON share_transfer(share_id);

-- ---------------------------------------------------------------------------
-- 6. TURN -- a position in the payout order (1..n). original_share_id is the
--    agreed starting order; current_share_id is the order after all swaps.
--    circle_id is derivable from both shares; kept for UNIQUE(circle, turn_no)
--    and kept honest by trg_turn_circle_match.
-- ---------------------------------------------------------------------------
CREATE TABLE turn (
    turn_id           INTEGER PRIMARY KEY,
    circle_id         INTEGER NOT NULL REFERENCES circle(circle_id)
                              ON UPDATE CASCADE ON DELETE CASCADE,
    turn_no           INTEGER NOT NULL CHECK (turn_no > 0),
    original_share_id INTEGER NOT NULL REFERENCES share(share_id)
                              ON UPDATE CASCADE ON DELETE RESTRICT,
    current_share_id  INTEGER NOT NULL REFERENCES share(share_id)
                              ON UPDATE CASCADE ON DELETE RESTRICT,
    UNIQUE (circle_id, turn_no)
);

-- ---------------------------------------------------------------------------
-- 7. TURN_SWAP -- two turns exchanged on a date, with the reason and the
--    person who agreed. History is kept forever (the audit trail).
--    The circle is not stored here: it is the circle of the two turns, and
--    trg_swap_same_circle checks they agree.
-- ---------------------------------------------------------------------------
CREATE TABLE turn_swap (
    swap_id          INTEGER PRIMARY KEY,
    turn_a_id        INTEGER NOT NULL REFERENCES turn(turn_id)
                             ON UPDATE CASCADE ON DELETE CASCADE,
    turn_b_id        INTEGER NOT NULL REFERENCES turn(turn_id)
                             ON UPDATE CASCADE ON DELETE CASCADE,
    swapped_on       TEXT    NOT NULL CHECK (swapped_on IS date(swapped_on)),
    reason           TEXT    NOT NULL,
    agreed_by_id     INTEGER NOT NULL REFERENCES person(person_id)
                             ON UPDATE CASCADE ON DELETE RESTRICT,
    CHECK (turn_a_id <> turn_b_id)
);

-- ---------------------------------------------------------------------------
-- 7b. SWAP_STAGE -- internal scratch space, never part of the model and
--     always empty outside a statement. trg_swap_apply needs it because an
--     UPDATE in a trigger cannot exchange two values without a temporary
--     copy (the second row would read the first row's new value).
-- ---------------------------------------------------------------------------
CREATE TABLE swap_stage (
    turn_id  INTEGER NOT NULL,
    share_id INTEGER NOT NULL
);

-- ---------------------------------------------------------------------------
-- 8. ROUND -- one month of one circle. Each round collects contributions
--    for every share and pays the pot to exactly one turn. closed_on is the
--    day the organizer stopped collecting; closing a round posts the
--    outstanding penalties (trg_round_close_penalties).
-- ---------------------------------------------------------------------------
CREATE TABLE round (
    round_id   INTEGER PRIMARY KEY,
    circle_id  INTEGER NOT NULL REFERENCES circle(circle_id)
                       ON UPDATE CASCADE ON DELETE CASCADE,
    turn_id    INTEGER NOT NULL UNIQUE REFERENCES turn(turn_id)
                       ON UPDATE CASCADE ON DELETE RESTRICT,
    round_no   INTEGER NOT NULL CHECK (round_no > 0),
    due_date   TEXT    NOT NULL CHECK (due_date IS date(due_date)),
    pot_amount REAL    NOT NULL CHECK (pot_amount > 0),
    status     TEXT    NOT NULL DEFAULT 'scheduled'
                       CHECK (status IN ('scheduled','collecting','paid_out','closed')),
    closed_on  TEXT    CHECK (closed_on IS NULL OR closed_on IS date(closed_on)),
    UNIQUE (circle_id, round_no),
    CHECK (closed_on IS NULL OR closed_on >= due_date)
);

-- ---------------------------------------------------------------------------
-- 9. CONTRIBUTION -- what one share owes in one round. responsible_
--    membership_id is the membership that owes it *at the time*, which is
--    not always the current share holder (a dropout keeps old arrears).
-- ---------------------------------------------------------------------------
CREATE TABLE contribution (
    contribution_id          INTEGER PRIMARY KEY,
    round_id                 INTEGER NOT NULL REFERENCES round(round_id)
                                     ON UPDATE CASCADE ON DELETE CASCADE,
    share_id                 INTEGER NOT NULL REFERENCES share(share_id)
                                     ON UPDATE CASCADE ON DELETE RESTRICT,
    responsible_membership_id INTEGER NOT NULL REFERENCES membership(membership_id)
                                     ON UPDATE CASCADE ON DELETE RESTRICT,
    amount_due               REAL    NOT NULL CHECK (amount_due >= 0),
    UNIQUE (round_id, share_id)
);
CREATE INDEX ix_contribution_round ON contribution(round_id);
CREATE INDEX ix_contribution_resp  ON contribution(responsible_membership_id);

-- ---------------------------------------------------------------------------
-- 10. GUARANTEE -- a person stands behind a membership for a period.
-- ---------------------------------------------------------------------------
CREATE TABLE guarantee (
    guarantee_id        INTEGER PRIMARY KEY,
    guarantor_person_id INTEGER NOT NULL REFERENCES person(person_id)
                                 ON UPDATE CASCADE ON DELETE RESTRICT,
    membership_id       INTEGER NOT NULL REFERENCES membership(membership_id)
                                 ON UPDATE CASCADE ON DELETE CASCADE,
    started_on          TEXT    NOT NULL CHECK (started_on IS date(started_on)),
    ended_on            TEXT    CHECK (ended_on IS NULL OR ended_on IS date(ended_on)),
    status              TEXT    NOT NULL DEFAULT 'active'
                                 CHECK (status IN ('active','released','called')),
    note                TEXT,
    CHECK (ended_on IS NULL OR ended_on >= started_on)
);

-- ---------------------------------------------------------------------------
-- 11. PAYMENT -- money actually received. Several payments may settle one
--     contribution (partial payments); a guarantor may be the payer; a
--     payment may also settle one posted penalty (penalty_id).
-- ---------------------------------------------------------------------------
CREATE TABLE payment (
    payment_id      INTEGER PRIMARY KEY,
    contribution_id INTEGER NOT NULL REFERENCES contribution(contribution_id)
                             ON UPDATE CASCADE ON DELETE CASCADE,
    amount          REAL    NOT NULL CHECK (amount > 0),
    paid_on         TEXT    NOT NULL CHECK (paid_on IS date(paid_on)),
    method          TEXT    NOT NULL
                             CHECK (method IN ('cash','bank_transfer','wallet','guarantor')),
    paid_by_person_id INTEGER NOT NULL REFERENCES person(person_id)
                             ON UPDATE CASCADE ON DELETE RESTRICT,
    guarantee_id    INTEGER REFERENCES guarantee(guarantee_id)
                             ON UPDATE CASCADE ON DELETE SET NULL,
    penalty_id      INTEGER REFERENCES penalty(penalty_id)
                             ON UPDATE CASCADE ON DELETE SET NULL,
    receipt_no      TEXT    NOT NULL UNIQUE,
    note            TEXT,
    CHECK (method <> 'guarantor' OR guarantee_id IS NOT NULL)
);
CREATE INDEX ix_payment_contribution ON payment(contribution_id);

-- ---------------------------------------------------------------------------
-- 12. PENALTY -- a charge on a contribution, possibly waived.
-- ---------------------------------------------------------------------------
CREATE TABLE penalty (
    penalty_id      INTEGER PRIMARY KEY,
    contribution_id INTEGER NOT NULL REFERENCES contribution(contribution_id)
                             ON UPDATE CASCADE ON DELETE CASCADE,
    amount          REAL    NOT NULL CHECK (amount > 0),
    reason          TEXT    NOT NULL,
    imposed_on      TEXT    NOT NULL CHECK (imposed_on IS date(imposed_on)),
    waived          INTEGER NOT NULL DEFAULT 0 CHECK (waived IN (0,1)),
    waived_reason   TEXT,
    CHECK ((waived = 0) = (waived_reason IS NULL))
);
CREATE INDEX ix_penalty_contribution ON penalty(contribution_id);

-- ---------------------------------------------------------------------------
-- 13. PAYOUT -- the pot handed to one round's recipient.
-- ---------------------------------------------------------------------------
CREATE TABLE payout (
    payout_id            INTEGER PRIMARY KEY,
    round_id             INTEGER NOT NULL UNIQUE REFERENCES round(round_id)
                                  ON UPDATE CASCADE ON DELETE RESTRICT,
    amount               REAL    NOT NULL CHECK (amount > 0),
    paid_on              TEXT    NOT NULL CHECK (paid_on IS date(paid_on)),
    method               TEXT    NOT NULL CHECK (method IN ('cash','bank_transfer','wallet')),
    received_by_person_id INTEGER NOT NULL REFERENCES person(person_id)
                                  ON UPDATE CASCADE ON DELETE RESTRICT,
    note                 TEXT
);

-- ---------------------------------------------------------------------------
-- 14. AUDIT_EVENT -- the organizer's book, digitised: who changed what.
-- ---------------------------------------------------------------------------
CREATE TABLE audit_event (
    event_id       INTEGER PRIMARY KEY,
    happened_at    TEXT    NOT NULL,
    actor_person_id INTEGER NOT NULL REFERENCES person(person_id)
                            ON UPDATE CASCADE ON DELETE RESTRICT,
    action         TEXT    NOT NULL,
    entity         TEXT    NOT NULL,
    entity_id      INTEGER NOT NULL,
    details        TEXT
);

-- ===========================================================================
--  INTEGRITY TRIGGERS
--  Every rule is checked on INSERT and again on UPDATE: editing a row later
--  must not escape a check that a fresh row would fail. The AFTER triggers
--  maintain derived state that must never be edited by hand.
-- ===========================================================================

-- 1. A round's turn must belong to the same circle as the round.
CREATE TRIGGER trg_round_turn_same_circle
BEFORE INSERT ON round
FOR EACH ROW
WHEN (SELECT circle_id FROM turn WHERE turn_id = NEW.turn_id) <> NEW.circle_id
BEGIN
    SELECT RAISE(ABORT, 'round: turn belongs to another circle');
END;

CREATE TRIGGER trg_round_turn_same_circle_upd
BEFORE UPDATE OF turn_id, circle_id ON round
FOR EACH ROW
WHEN (SELECT circle_id FROM turn WHERE turn_id = NEW.turn_id) <> NEW.circle_id
BEGIN
    SELECT RAISE(ABORT, 'round: turn belongs to another circle');
END;

-- 2. A contribution's share, round and responsible membership must agree.
CREATE TRIGGER trg_contribution_same_circle
BEFORE INSERT ON contribution
FOR EACH ROW
WHEN (SELECT circle_id FROM share WHERE share_id = NEW.share_id)
     <> (SELECT circle_id FROM round WHERE round_id = NEW.round_id)
  OR (SELECT circle_id FROM membership WHERE membership_id = NEW.responsible_membership_id)
     <> (SELECT circle_id FROM round WHERE round_id = NEW.round_id)
BEGIN
    SELECT RAISE(ABORT, 'contribution: share, round and membership must be in one circle');
END;

CREATE TRIGGER trg_contribution_same_circle_upd
BEFORE UPDATE OF share_id, round_id, responsible_membership_id ON contribution
FOR EACH ROW
WHEN (SELECT circle_id FROM share WHERE share_id = NEW.share_id)
     <> (SELECT circle_id FROM round WHERE round_id = NEW.round_id)
  OR (SELECT circle_id FROM membership WHERE membership_id = NEW.responsible_membership_id)
     <> (SELECT circle_id FROM round WHERE round_id = NEW.round_id)
BEGIN
    SELECT RAISE(ABORT, 'contribution: share, round and membership must be in one circle');
END;

-- 3. A swap must exchange two turns of the same circle.
CREATE TRIGGER trg_swap_same_circle
BEFORE INSERT ON turn_swap
FOR EACH ROW
WHEN (SELECT circle_id FROM turn WHERE turn_id = NEW.turn_a_id)
     <> (SELECT circle_id FROM turn WHERE turn_id = NEW.turn_b_id)
BEGIN
    SELECT RAISE(ABORT, 'turn_swap: both turns must belong to the same circle');
END;

CREATE TRIGGER trg_swap_same_circle_upd
BEFORE UPDATE OF turn_a_id, turn_b_id ON turn_swap
FOR EACH ROW
WHEN (SELECT circle_id FROM turn WHERE turn_id = NEW.turn_a_id)
     <> (SELECT circle_id FROM turn WHERE turn_id = NEW.turn_b_id)
BEGIN
    SELECT RAISE(ABORT, 'turn_swap: both turns must belong to the same circle');
END;

-- 4. A transfer must move a share the from-membership currently holds, to a
--    membership of the same circle that has not been dropped. Afterwards the
--    share's holder is updated (trg_transfer_apply).
CREATE TRIGGER trg_transfer_valid
BEFORE INSERT ON share_transfer
FOR EACH ROW
WHEN (SELECT current_membership_id FROM share WHERE share_id = NEW.share_id)
     <> NEW.from_membership_id
  OR (SELECT circle_id FROM membership WHERE membership_id = NEW.from_membership_id)
     <> (SELECT circle_id FROM membership WHERE membership_id = NEW.to_membership_id)
  OR (SELECT status FROM membership WHERE membership_id = NEW.to_membership_id) = 'dropped'
BEGIN
    SELECT RAISE(ABORT, 'share_transfer: invalid holder, circle mismatch, or dropped receiver');
END;

CREATE TRIGGER trg_transfer_valid_upd
BEFORE UPDATE OF share_id, from_membership_id, to_membership_id ON share_transfer
FOR EACH ROW
WHEN (SELECT current_membership_id FROM share WHERE share_id = NEW.share_id)
     <> NEW.from_membership_id
  OR (SELECT circle_id FROM membership WHERE membership_id = NEW.from_membership_id)
     <> (SELECT circle_id FROM membership WHERE membership_id = NEW.to_membership_id)
  OR (SELECT status FROM membership WHERE membership_id = NEW.to_membership_id) = 'dropped'
BEGIN
    SELECT RAISE(ABORT, 'share_transfer: invalid holder, circle mismatch, or dropped receiver');
END;

CREATE TRIGGER trg_transfer_apply
AFTER INSERT ON share_transfer
FOR EACH ROW
BEGIN
    UPDATE share
       SET current_membership_id = NEW.to_membership_id,
           holder_since          = NEW.transferred_on
     WHERE share_id = NEW.share_id;
END;

-- 5. A share belongs to the circle of its holder.
CREATE TRIGGER trg_share_circle_match
BEFORE INSERT ON share
FOR EACH ROW
WHEN (SELECT circle_id FROM membership WHERE membership_id = NEW.current_membership_id)
     <> NEW.circle_id
BEGIN
    SELECT RAISE(ABORT, 'share: holder is not a member of the share circle');
END;

CREATE TRIGGER trg_share_circle_match_upd
BEFORE UPDATE OF circle_id, current_membership_id ON share
FOR EACH ROW
WHEN (SELECT circle_id FROM membership WHERE membership_id = NEW.current_membership_id)
     <> NEW.circle_id
BEGIN
    SELECT RAISE(ABORT, 'share: holder is not a member of the share circle');
END;

-- 6. Both shares of a turn belong to the turn's circle.
CREATE TRIGGER trg_turn_circle_match
BEFORE INSERT ON turn
FOR EACH ROW
WHEN (SELECT circle_id FROM share WHERE share_id = NEW.original_share_id) <> NEW.circle_id
  OR (SELECT circle_id FROM share WHERE share_id = NEW.current_share_id)  <> NEW.circle_id
BEGIN
    SELECT RAISE(ABORT, 'turn: original or current share is from another circle');
END;

CREATE TRIGGER trg_turn_circle_match_upd
BEFORE UPDATE OF circle_id, original_share_id, current_share_id ON turn
FOR EACH ROW
WHEN (SELECT circle_id FROM share WHERE share_id = NEW.original_share_id) <> NEW.circle_id
  OR (SELECT circle_id FROM share WHERE share_id = NEW.current_share_id)  <> NEW.circle_id
BEGIN
    SELECT RAISE(ABORT, 'turn: original or current share is from another circle');
END;

-- 7. Two turns in a circle may never point at the same share. The UPDATE
--    half stands aside while swap_stage holds rows: the swap trigger below
--    exchanges two rows and passes through a transient duplicate halfway.
CREATE TRIGGER trg_turn_share_unique
BEFORE INSERT ON turn
FOR EACH ROW
WHEN EXISTS (SELECT 1 FROM turn
              WHERE circle_id = NEW.circle_id AND current_share_id = NEW.current_share_id)
BEGIN
    SELECT RAISE(ABORT, 'turn: two turns cannot point to the same share');
END;

CREATE TRIGGER trg_turn_share_unique_upd
BEFORE UPDATE OF current_share_id ON turn
FOR EACH ROW
WHEN NOT EXISTS (SELECT 1 FROM swap_stage)
 AND EXISTS (SELECT 1 FROM turn
              WHERE circle_id = NEW.circle_id AND current_share_id = NEW.current_share_id
                AND turn_id <> NEW.turn_id)
BEGIN
    SELECT RAISE(ABORT, 'turn: two turns cannot point to the same share');
END;

-- A turn whose pot has been paid out is history: it cannot be swapped, or
-- the live order would no longer match who actually collected.
CREATE TRIGGER trg_swap_not_paid
BEFORE INSERT ON turn_swap
FOR EACH ROW
WHEN EXISTS (SELECT 1 FROM round r JOIN payout po ON po.round_id = r.round_id
              WHERE r.turn_id IN (NEW.turn_a_id, NEW.turn_b_id))
BEGIN
    SELECT RAISE(ABORT, 'turn_swap: a paid-out turn cannot be swapped');
END;

-- 8. Recording a swap exchanges the two turns' current shares, so the live
--    order can never disagree with the log. swap_stage holds the old values.
CREATE TRIGGER trg_swap_apply
AFTER INSERT ON turn_swap
FOR EACH ROW
BEGIN
    INSERT INTO swap_stage (turn_id, share_id)
    SELECT turn_id, current_share_id FROM turn
     WHERE turn_id IN (NEW.turn_a_id, NEW.turn_b_id);
    UPDATE turn
       SET current_share_id = (SELECT share_id FROM swap_stage WHERE turn_id = NEW.turn_b_id)
     WHERE turn_id = NEW.turn_a_id;
    UPDATE turn
       SET current_share_id = (SELECT share_id FROM swap_stage WHERE turn_id = NEW.turn_a_id)
     WHERE turn_id = NEW.turn_b_id;
    DELETE FROM swap_stage;
END;

-- 9. A late payment imposes one penalty: days late x circle rate, capped at
--    300 EGP. A circle with a zero rate charges nothing. (Waiving is a
--    deliberate, logged human decision; trg_round_close_penalties charges the
--    members who never paid at all.)
CREATE TRIGGER trg_penalty_on_late_payment
AFTER INSERT ON payment
FOR EACH ROW
WHEN NEW.paid_on > (SELECT r.due_date
                      FROM contribution c JOIN round r ON r.round_id = c.round_id
                     WHERE c.contribution_id = NEW.contribution_id)
 AND NOT EXISTS (SELECT 1 FROM penalty p WHERE p.contribution_id = NEW.contribution_id)
 AND (SELECT ci.penalty_per_late_day
        FROM contribution c
        JOIN round  r ON r.round_id = c.round_id
        JOIN circle ci ON ci.circle_id = r.circle_id
       WHERE c.contribution_id = NEW.contribution_id) > 0
BEGIN
    INSERT INTO penalty (contribution_id, amount, reason, imposed_on, waived)
    SELECT NEW.contribution_id,
           MIN(300.0,
               CAST(julianday(NEW.paid_on) - julianday(r.due_date) AS INTEGER)
               * ci.penalty_per_late_day),
           'Late payment (' ||
           CAST(julianday(NEW.paid_on) - julianday(r.due_date) AS INTEGER) || ' days)',
           NEW.paid_on,
           0
      FROM contribution c
      JOIN round  r  ON r.round_id = c.round_id
      JOIN circle ci ON ci.circle_id = r.circle_id
     WHERE c.contribution_id = NEW.contribution_id;
END;

-- 10. Closing a round charges the members who still owe: one penalty for
--     every unpaid contribution that has no penalty yet, measured from the
--     due date to the closing date.
CREATE TRIGGER trg_round_close_penalties
AFTER UPDATE OF status ON round
FOR EACH ROW
WHEN NEW.status = 'closed' AND OLD.status <> 'closed'
 AND COALESCE(NEW.closed_on, date('now')) > NEW.due_date
BEGIN
    INSERT INTO penalty (contribution_id, amount, reason, imposed_on, waived)
    SELECT c.contribution_id,
           MIN(300.0,
               CAST(julianday(COALESCE(NEW.closed_on, date('now'))) - julianday(NEW.due_date) AS INTEGER)
               * ci.penalty_per_late_day),
           'Round closed unpaid (' ||
           CAST(julianday(COALESCE(NEW.closed_on, date('now'))) - julianday(NEW.due_date) AS INTEGER) || ' days)',
           COALESCE(NEW.closed_on, date('now')),
           0
      FROM contribution c
      JOIN circle ci ON ci.circle_id = NEW.circle_id
     WHERE c.round_id = NEW.round_id
       AND ci.penalty_per_late_day > 0
       AND NOT EXISTS (SELECT 1 FROM penalty p WHERE p.contribution_id = c.contribution_id)
       AND c.amount_due
           > COALESCE((SELECT SUM(pay.amount) FROM payment pay
                        WHERE pay.contribution_id = c.contribution_id), 0);
END;

-- 11. A guarantor payment must reference a guarantee for the owing
--     membership, and a penalty payment must reference a penalty of the
--     same contribution.
CREATE TRIGGER trg_guarantee_payment_valid
BEFORE INSERT ON payment
FOR EACH ROW
WHEN NEW.guarantee_id IS NOT NULL
 AND (SELECT membership_id FROM guarantee WHERE guarantee_id = NEW.guarantee_id)
     <> (SELECT responsible_membership_id FROM contribution
          WHERE contribution_id = NEW.contribution_id)
BEGIN
    SELECT RAISE(ABORT, 'payment: guarantee does not cover the owing membership');
END;

CREATE TRIGGER trg_guarantee_payment_valid_upd
BEFORE UPDATE OF guarantee_id, contribution_id ON payment
FOR EACH ROW
WHEN NEW.guarantee_id IS NOT NULL
 AND (SELECT membership_id FROM guarantee WHERE guarantee_id = NEW.guarantee_id)
     <> (SELECT responsible_membership_id FROM contribution
          WHERE contribution_id = NEW.contribution_id)
BEGIN
    SELECT RAISE(ABORT, 'payment: guarantee does not cover the owing membership');
END;

CREATE TRIGGER trg_penalty_payment_same_contribution
BEFORE INSERT ON payment
FOR EACH ROW
WHEN NEW.penalty_id IS NOT NULL
 AND (SELECT contribution_id FROM penalty WHERE penalty_id = NEW.penalty_id)
     <> NEW.contribution_id
BEGIN
    SELECT RAISE(ABORT, 'payment: penalty belongs to another contribution');
END;

CREATE TRIGGER trg_penalty_payment_same_contribution_upd
BEFORE UPDATE OF penalty_id, contribution_id ON payment
FOR EACH ROW
WHEN NEW.penalty_id IS NOT NULL
 AND (SELECT contribution_id FROM penalty WHERE penalty_id = NEW.penalty_id)
     <> NEW.contribution_id
BEGIN
    SELECT RAISE(ABORT, 'payment: penalty belongs to another contribution');
END;

-- 12. A payment may never exceed what the contribution owes: its amount due
--     plus its unwaived penalties (minus the other payments already made).
CREATE TRIGGER trg_payment_limit
BEFORE INSERT ON payment
FOR EACH ROW
WHEN (SELECT COALESCE(SUM(amount), 0) FROM payment
       WHERE contribution_id = NEW.contribution_id) + NEW.amount
   > (SELECT amount_due FROM contribution WHERE contribution_id = NEW.contribution_id)
     + (SELECT COALESCE(SUM(amount), 0) FROM penalty
         WHERE contribution_id = NEW.contribution_id AND waived = 0)
BEGIN
    SELECT RAISE(ABORT, 'payment: exceeds amount due plus unwaived penalties');
END;

CREATE TRIGGER trg_payment_limit_upd
BEFORE UPDATE OF amount, contribution_id ON payment
FOR EACH ROW
WHEN (SELECT COALESCE(SUM(amount), 0) FROM payment
       WHERE contribution_id = NEW.contribution_id
         AND payment_id <> NEW.payment_id) + NEW.amount
   > (SELECT amount_due FROM contribution WHERE contribution_id = NEW.contribution_id)
     + (SELECT COALESCE(SUM(amount), 0) FROM penalty
         WHERE contribution_id = NEW.contribution_id AND waived = 0)
BEGIN
    SELECT RAISE(ABORT, 'payment: exceeds amount due plus unwaived penalties');
END;

-- 13. A payout must go to the person who holds the round's turn, for exactly
--     the pot, no earlier than the round's due date.
CREATE TRIGGER trg_payout_valid
BEFORE INSERT ON payout
FOR EACH ROW
WHEN NEW.amount <> (SELECT pot_amount FROM round WHERE round_id = NEW.round_id)
  OR NEW.paid_on < (SELECT due_date FROM round WHERE round_id = NEW.round_id)
  OR NEW.received_by_person_id <> (
         SELECT m.person_id
           FROM round r
           JOIN turn  t ON t.turn_id = r.turn_id
           JOIN share s ON s.share_id = t.current_share_id
           JOIN membership m ON m.membership_id = s.current_membership_id
          WHERE r.round_id = NEW.round_id)
BEGIN
    SELECT RAISE(ABORT, 'payout: wrong receiver, wrong amount, or before the due date');
END;

CREATE TRIGGER trg_payout_valid_upd
BEFORE UPDATE OF round_id, amount, paid_on, received_by_person_id ON payout
FOR EACH ROW
WHEN NEW.amount <> (SELECT pot_amount FROM round WHERE round_id = NEW.round_id)
  OR NEW.paid_on < (SELECT due_date FROM round WHERE round_id = NEW.round_id)
  OR NEW.received_by_person_id <> (
         SELECT m.person_id
           FROM round r
           JOIN turn  t ON t.turn_id = r.turn_id
           JOIN share s ON s.share_id = t.current_share_id
           JOIN membership m ON m.membership_id = s.current_membership_id
          WHERE r.round_id = NEW.round_id)
BEGIN
    SELECT RAISE(ABORT, 'payout: wrong receiver, wrong amount, or before the due date');
END;

-- 14. A person cannot guarantee their own membership.
CREATE TRIGGER trg_guarantee_not_self
BEFORE INSERT ON guarantee
FOR EACH ROW
WHEN NEW.guarantor_person_id =
     (SELECT person_id FROM membership WHERE membership_id = NEW.membership_id)
BEGIN
    SELECT RAISE(ABORT, 'guarantee: a person cannot guarantee their own membership');
END;

CREATE TRIGGER trg_guarantee_not_self_upd
BEFORE UPDATE OF guarantor_person_id, membership_id ON guarantee
FOR EACH ROW
WHEN NEW.guarantor_person_id =
     (SELECT person_id FROM membership WHERE membership_id = NEW.membership_id)
BEGIN
    SELECT RAISE(ABORT, 'guarantee: a person cannot guarantee their own membership');
END;
