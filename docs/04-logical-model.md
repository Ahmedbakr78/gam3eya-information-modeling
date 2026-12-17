# Logical Relational Model (3NF)

> Notation: `PK` = primary key · `UK` = unique (candidate) key · `FK →` = foreign key and its target relation.
> All 14 relations are in third normal form; the proof and the documented controlled duplication are in [`05-normalization.md`](05-normalization.md).

## 1. Relations

| # | Relation | Key | Attributes and references |
|---|----------|-----|---------------------------|
| 1 | **person** | `person_id` PK | `full_name`, `phone` UK, `national_id` UK, `email`, `joined_on` |
| 2 | **circle** | `circle_id` PK | `name` UK, `monthly_contribution`, `penalty_per_late_day`, `start_date`, `status`, `organizer_id` FK → person, `notes` |
| 3 | **membership** | `membership_id` PK | `circle_id` FK → circle, `person_id` FK → person, `joined_on`, `status`, `dropped_on`, UK (`circle_id`, `person_id`) |
| 4 | **share** | `share_id` PK | `circle_id` FK → circle, `share_no`, `current_membership_id` FK → membership, `holder_since`, UK (`circle_id`, `share_no`) |
| 5 | **share_transfer** | `transfer_id` PK | `share_id` FK → share, `from_membership_id` FK → membership, `to_membership_id` FK → membership, `transferred_on`, `reason`, `approved_by_id` FK → person |
| 6 | **turn** | `turn_id` PK | `circle_id` FK → circle, `turn_no`, `original_share_id` FK → share, `current_share_id` FK → share, UK (`circle_id`, `turn_no`) |
| 7 | **turn_swap** | `swap_id` PK | `turn_a_id` FK → turn, `turn_b_id` FK → turn, `swapped_on`, `reason`, `agreed_by_id` FK → person |
| 8 | **round** | `round_id` PK | `circle_id` FK → circle, `turn_id` FK → turn (UK), `round_no`, `due_date`, `pot_amount`, `status`, `closed_on`, UK (`circle_id`, `round_no`) |
| 9 | **contribution** | `contribution_id` PK | `round_id` FK → round, `share_id` FK → share, `responsible_membership_id` FK → membership, `amount_due`, UK (`round_id`, `share_id`) |
| 10 | **guarantee** | `guarantee_id` PK | `guarantor_person_id` FK → person, `membership_id` FK → membership, `started_on`, `ended_on`, `status`, `note` |
| 11 | **payment** | `payment_id` PK | `contribution_id` FK → contribution, `amount`, `paid_on`, `method`, `paid_by_person_id` FK → person, `guarantee_id` FK → guarantee, `penalty_id` FK → penalty, `receipt_no` UK, `note` |
| 12 | **penalty** | `penalty_id` PK | `contribution_id` FK → contribution, `amount`, `reason`, `imposed_on`, `waived`, `waived_reason` |
| 13 | **payout** | `payout_id` PK | `round_id` FK → round, UNIQUE, `amount`, `paid_on`, `method`, `received_by_person_id` FK → person, `note` |
| 14 | **audit_event** | `event_id` PK | `happened_at`, `actor_person_id` FK → person, `action`, `entity`, `entity_id`, `details` |

## 2. Keys at a glance

| Relation | Primary key | Candidate / unique keys | Foreign keys |
|----------|-------------|-------------------------|--------------|
| person | person_id | phone, national_id | -- |
| circle | circle_id | name | organizer_id → person |
| membership | membership_id | (circle_id, person_id) | circle_id → circle; person_id → person |
| share | share_id | (circle_id, share_no) | circle_id → circle; current_membership_id → membership |
| share_transfer | transfer_id | -- | share_id → share; from/to_membership_id → membership; approved_by_id → person |
| turn | turn_id | (circle_id, turn_no) | circle_id → circle; original/current_share_id → share |
| turn_swap | swap_id | -- | turn_a/b_id → turn; agreed_by_id → person |
| round | round_id | (circle_id, round_no), turn_id | circle_id → circle; turn_id → turn |
| contribution | contribution_id | (round_id, share_id) | round_id → round; share_id → share; responsible_membership_id → membership |
| guarantee | guarantee_id | -- | guarantor_person_id → person; membership_id → membership |
| payment | payment_id | receipt_no | contribution_id → contribution; paid_by_person_id → person; guarantee_id → guarantee; penalty_id → penalty |
| penalty | penalty_id | -- | contribution_id → contribution |
| payout | payout_id | round_id | round_id → round; received_by_person_id → person |
| audit_event | event_id | -- | actor_person_id → person |

## 3. Why these keys

- **Surrogate keys** (`*_id`) are stable even when a name changes or a receipt is renumbered, and they keep the foreign keys short. Every surrogate key is backed by a natural candidate key where one exists (phone/national ID for a person, circle name, share number within a circle, receipt number for a payment).
- **`round.turn_id` is both UNIQUE and a foreign key**: one round pays one turn, one turn is paid by one round. This is the 1:1 relationship of the schedule.
- **`contribution` has two "owners"**: the share (which unit owes) and the membership (who owes). They are different facts -- after a transfer the share is held by Dina but rounds 1-4 are still owed by Hana -- so both are kept, with a trigger that they belong to the same circle.
- **`payment.guarantee_id` is nullable**: a normal payment is not covered by any guarantee; a guarantor payment must be covered by a guarantee for the owing membership (enforced by trigger `trg_guarantee_payment_valid`). The check is deliberately one-directional: a `cash` (or other) payment may also carry a `guarantee_id`, because a guarantor may pay in cash.
- **`payment.penalty_id` is nullable**: when set, the payment settles that posted penalty, and a trigger requires it to belong to the same contribution. Without it a penalty could never be paid off.
- **`payout.round_id` is UNIQUE**: a round can be paid out once. `received_by_person_id` is stored as the fact on the receipt; `trg_payout_valid` requires it to be the turn holder at the time the payout is written, and query 11 re-checks the two agree.

## 4. Referential actions

| Foreign key | ON DELETE | ON UPDATE | Reason |
|-------------|-----------|-----------|--------|
| membership → circle | CASCADE | CASCADE | A membership cannot exist without its circle. |
| share → circle | CASCADE | CASCADE | Same. |
| contribution → round | CASCADE | CASCADE | A contribution is a child of its round. |
| payment → contribution | CASCADE | CASCADE | Payments are meaningless without the obligation. |
| penalty → contribution | CASCADE | CASCADE | Same. |
| membership → person | RESTRICT | CASCADE | Deleting a person with memberships must be refused, not silently deleted. |
| circle → organizer | RESTRICT | CASCADE | The organizer must be a real person. |
| share_transfer → share | CASCADE | CASCADE | History of a deleted share goes too (shares are never deleted in practice). |
| payment.guarantee_id → guarantee | SET NULL | CASCADE | If a guarantee record is removed, the payment still exists but is no longer attributed to it. |
| payout → round | RESTRICT | CASCADE | A paid round must not disappear. |

## 5. Physical layer

- Engine: SQLite 3 (file `gam3eya.db`). See `sql/01_schema.sql`.
- Secondary indexes on all high-traffic foreign keys: `membership(person_id)`, `membership(circle_id)`, `share(current_membership_id)`, `share_transfer(share_id)`, `contribution(round_id)`, `contribution(responsible_membership_id)`, `payment(contribution_id)`, `penalty(contribution_id)`.
- Constraints implemented in DDL: `NOT NULL`, `UNIQUE`, `CHECK` (enumerations, positive amounts, date formats, consistency of status/dropped_on and waived/waived_reason) and `FOREIGN KEY`.
- Business rules that a CHECK cannot express are enforced with triggers: same-circle checks, transfer holder check, automatic late penalty, guarantee payment check. See the "Integrity triggers" section of `sql/01_schema.sql`.
