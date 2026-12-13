-- SPDX-License-Identifier: AGPL-3.0-only
-- ============================================================================
--  Gam'eya (Rotating Savings Circle) -- Database schema
--  File     : sql/01_schema.sql
--  Engine   : SQLite 3 (portable, zero-install; see docs/01-solution-document.md)
--  Model    : 14 tables in 3NF, 7 integrity triggers, 5 reporting views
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
-- ---------------------------------------------------------------------------
CREATE TABLE turn_swap (
    swap_id          INTEGER PRIMARY KEY,
    circle_id        INTEGER NOT NULL REFERENCES circle(circle_id)
                             ON UPDATE CASCADE ON DELETE CASCADE,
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
-- 8. ROUND -- one month of one circle. Each round collects contributions
--    for every share and pays the pot to exactly one turn.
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
    UNIQUE (circle_id, round_no)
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
--     contribution (partial payments); a guarantor may be the payer.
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
    receipt_no      TEXT    NOT NULL UNIQUE,
    note            TEXT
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
-- ===========================================================================

-- A round's turn must belong to the same circle as the round.
CREATE TRIGGER trg_round_turn_same_circle
BEFORE INSERT ON round
FOR EACH ROW
WHEN (SELECT circle_id FROM turn WHERE turn_id = NEW.turn_id) <> NEW.circle_id
BEGIN
    SELECT RAISE(ABORT, 'round: turn belongs to another circle');
END;

-- A contribution's share, round and responsible membership must agree.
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

-- A swap must exchange two turns of its own circle.
CREATE TRIGGER trg_swap_same_circle
BEFORE INSERT ON turn_swap
FOR EACH ROW
WHEN (SELECT circle_id FROM turn WHERE turn_id = NEW.turn_a_id) <> NEW.circle_id
  OR (SELECT circle_id FROM turn WHERE turn_id = NEW.turn_b_id) <> NEW.circle_id
BEGIN
    SELECT RAISE(ABORT, 'turn_swap: both turns must belong to the swap circle');
END;

-- A transfer must move a share the from-membership currently holds, to a
-- membership of the same circle; afterwards the share's holder is updated.
CREATE TRIGGER trg_transfer_valid
BEFORE INSERT ON share_transfer
FOR EACH ROW
WHEN (SELECT current_membership_id FROM share WHERE share_id = NEW.share_id)
     <> NEW.from_membership_id
  OR (SELECT circle_id FROM membership WHERE membership_id = NEW.from_membership_id)
     <> (SELECT circle_id FROM membership WHERE membership_id = NEW.to_membership_id)
BEGIN
    SELECT RAISE(ABORT, 'share_transfer: invalid holder or circle mismatch');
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

-- A late payment automatically imposes one penalty: days late x circle rate,
-- capped at 300 EGP. (Waiving is a deliberate, logged human decision.)
CREATE TRIGGER trg_penalty_on_late_payment
AFTER INSERT ON payment
FOR EACH ROW
WHEN NEW.paid_on > (SELECT r.due_date
                      FROM contribution c JOIN round r ON r.round_id = c.round_id
                     WHERE c.contribution_id = NEW.contribution_id)
 AND NOT EXISTS (SELECT 1 FROM penalty p WHERE p.contribution_id = NEW.contribution_id)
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

-- A guarantor payment must reference a guarantee for the owing membership.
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
