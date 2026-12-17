CREATE TABLE person (
    person_id    INTEGER PRIMARY KEY,
    full_name    TEXT    NOT NULL CHECK (length(trim(full_name)) BETWEEN 3 AND 120),
    phone        TEXT    NOT NULL UNIQUE CHECK (length(phone) >= 7),
    national_id  TEXT    UNIQUE CHECK (national_id IS NULL OR length(national_id) = 14),
    email        TEXT,
    joined_on    TEXT    NOT NULL DEFAULT (date('now'))
                         CHECK (joined_on IS date(joined_on))
);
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
CREATE TABLE swap_stage (
    turn_id  INTEGER NOT NULL,
    share_id INTEGER NOT NULL
);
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
CREATE TRIGGER trg_swap_not_paid
BEFORE INSERT ON turn_swap
FOR EACH ROW
WHEN EXISTS (SELECT 1 FROM round r JOIN payout po ON po.round_id = r.round_id
              WHERE r.turn_id IN (NEW.turn_a_id, NEW.turn_b_id))
BEGIN
    SELECT RAISE(ABORT, 'turn_swap: a paid-out turn cannot be swapped');
END;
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
) pen ON pen.contribution_id = co.contribution_id
/* v_contribution_balance(contribution_id,round_id,round_no,circle_id,circle_name,share_id,share_no,responsible_membership_id,responsible_person_id,responsible_person,due_date,amount_due,amount_paid,penalty_total,balance,last_paid_on) */;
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
GROUP BY m.membership_id
/* v_member_circle_balance(membership_id,circle_id,circle_name,person_id,member,membership_status,total_due,total_paid,total_penalties,outstanding) */;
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
JOIN person     po ON po.person_id = om.person_id
/* v_turn_order(turn_id,circle_id,circle_name,turn_no,current_share_no,current_membership_id,current_holder,original_share_no,original_holder,times_swapped) */;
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
JOIN circle ci ON ci.circle_id = r.circle_id
/* v_pot_round(round_id,circle_id,circle_name,round_no,due_date,pot_amount,status,expected_contributions,collected,penalties,paid_out) */;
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
GROUP BY g.guarantee_id
/* v_guarantee_exposure(guarantee_id,guarantor_person_id,guarantor,membership_id,guaranteed_member,circle_name,status,started_on,ended_on,member_outstanding,covered_paid) */;
