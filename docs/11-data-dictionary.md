# Data Dictionary

> Every relation, every column, what it means and what protects it.
> This is the reference the other documents point to: the story in [`01-solution-document.md`](01-solution-document.md), the shapes in [`03-er-diagram.md`](03-er-diagram.md), the keys in [`04-logical-model.md`](04-logical-model.md), the proof in [`05-normalization.md`](05-normalization.md), and the services that own each table in [`10-system-design.md`](10-system-design.md).

The database is SQLite 3, so a column's type is a *storage class*, not a full domain: `INTEGER`, `REAL` and `TEXT`. Everything else -- dates, enums, ranges, cross-row rules -- is enforced by `CHECK` constraints and triggers, which is why they are listed here next to each column. Dates are ISO-8601 text (`YYYY-MM-DD`); money is `REAL` in EGP (a documented teaching choice, see assumption 12).

## The 14 relations at a glance

| # | Relation | Owner service | Rows in the sample | One line |
|---|---|---|---:|---|
| 1 | `person` | Identity | 2,010 | Any human: member, organizer or guarantor. |
| 2 | `circle` | Circle | 422 | One gam'eya: fixed monthly amount, pot, start date, organizer. |
| 3 | `membership` | Circle | 3,878 | A person's participation in one circle. |
| 4 | `share` | Circle | 3,800 | The rotating unit: one contribution per round, one turn. |
| 5 | `share_transfer` | Circle | 105 | Dropout/replacement event moving a share. |
| 6 | `turn` | Schedule | 3,800 | A position in the payout order. |
| 7 | `turn_swap` | Schedule | 142 | Immutable record of two turns exchanged. |
| 8 | `round` | Schedule | 3,800 | One month of one circle: collection + one pot. |
| 9 | `contribution` | Payments | 36,166 | What one share owes in one round, and who owes it. |
| 10 | `guarantee` | Guarantee | 144 | A person backing a membership for a period. |
| 11 | `payment` | Payments | 36,277 | Money received against one contribution. |
| 12 | `penalty` | Payments | 7,886 | A charge on a contribution, posted or waived. |
| 13 | `payout` | Payments | 3,776 | The pot handed over for one round. |
| 14 | `audit_event` | Audit & Notification | 253 | Who changed what, when. |
| | **total** | | **102,459** | |

`swap_stage` also exists in the database but is **not a relation of the model**: it is an empty scratch buffer used inside the swap trigger, and it is listed under [deliberate non-tables](#deliberate-non-tables) at the end.

## Who owns what

```mermaid
flowchart LR
    subgraph ID["Identity"]
        P["person"]
    end
    subgraph CI["Circle"]
        C["circle"]
        M["membership"]
        S["share"]
        ST["share_transfer"]
    end
    subgraph SC["Schedule"]
        T["turn"]
        TS["turn_swap"]
        R["round"]
    end
    subgraph PA["Payments"]
        CO["contribution"]
        PAY["payment"]
        PE["penalty"]
        PO["payout"]
    end
    subgraph GU["Guarantee"]
        G["guarantee"]
    end
    subgraph AU["Audit & Notification"]
        AE["audit_event"]
    end
```

Every relation has exactly one owner service (the full reasoning is in [`10-system-design.md`](10-system-design.md) §1). In one SQLite file all 14 live together; in the service design each group is a separate database.

## How to read an entry

- **PK** primary key, **FK** foreign key, **UQ** unique, **CK** check constraint, **TRG** trigger.
- `_id` columns are surrogate integer keys; `_on` columns are ISO dates; `happened_at` is the only timestamp.
- "Derivable" marks a column kept on purpose for a natural key or a commitment, with the trigger that keeps it honest.

---

## 1. person

Any human the book knows about. Roles are not stored here: an organizer is `circle.organizer_id`, a member is a `membership`, a guarantor is a `guarantee`. One person can wear all three hats.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `person_id` | INTEGER | PK | Surrogate key. |
| `full_name` | TEXT | NOT NULL, CK trimmed length 3-120 | Display name. |
| `phone` | TEXT | NOT NULL, UQ, CK length >= 7 | Natural contact key; the app looks people up by phone. |
| `national_id` | TEXT | UQ, CK NULL or length = 14 | Egyptian national ID when collected; `NULL` until then. |
| `email` | TEXT | -- | Optional contact. |
| `joined_on` | TEXT | NOT NULL, default `date('now')`, CK is a date | When the person entered the book. |

No trigger targets `person` directly; it is protected by its keys and by every foreign key pointing at it (`RESTRICT` on delete, so people with history cannot vanish).

## 2. circle

One gam'eya arrangement. The organizer is a person, not a separate table.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `circle_id` | INTEGER | PK | Surrogate key. |
| `name` | TEXT | NOT NULL, UQ | Natural name, e.g. *Gam'eya El-Nour*. |
| `monthly_contribution` | REAL | NOT NULL, CK > 0 | What one share pays per round. |
| `penalty_per_late_day` | REAL | NOT NULL, default 0, CK >= 0 | Late fee rate; 0 means this circle charges none. |
| `start_date` | TEXT | NOT NULL, CK is a date | First month. |
| `status` | TEXT | NOT NULL, default `forming`, CK in (`forming`,`active`,`completed`,`cancelled`) | Lifecycle. |
| `organizer_id` | INTEGER | NOT NULL, FK -> `person`, RESTRICT | The person who keeps the book. |
| `notes` | TEXT | -- | Free text. |

Assumption 15 lives here: **one circle = one cycle**. There is no separate `cycle` table; a new rotation starts as a new circle.

## 3. membership

A person's participation in one circle. The same person in two circles is two memberships; re-entry after a dropout is a new membership reached by a share transfer, not a rejoin.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `membership_id` | INTEGER | PK | Surrogate key. |
| `circle_id` | INTEGER | NOT NULL, FK -> `circle`, CASCADE | The circle. |
| `person_id` | INTEGER | NOT NULL, FK -> `person`, RESTRICT | The member. |
| `joined_on` | TEXT | NOT NULL, CK is a date | When they joined. |
| `status` | TEXT | NOT NULL, default `active`, CK in (`active`,`dropped`,`completed`) | Current state. |
| `dropped_on` | TEXT | CK NULL or is a date | Set only when dropped. |

`UNIQUE (circle_id, person_id)` -- one membership per person per circle. `CHECK ((status = 'dropped') = (dropped_on IS NOT NULL))` -- the date and the status cannot disagree. Indexed on both foreign keys.

## 4. share

The rotating unit: one contribution per round and one turn in the order. A member can hold several shares (Karim holds two in the sample).

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `share_id` | INTEGER | PK | Surrogate key. |
| `circle_id` | INTEGER | NOT NULL, FK -> `circle`, CASCADE | The circle. Derivable from the holder, kept for the natural key and checked by `trg_share_circle_match`. |
| `share_no` | INTEGER | NOT NULL, CK > 0 | Number inside the circle. |
| `current_membership_id` | INTEGER | NOT NULL, FK -> `membership`, RESTRICT | Who holds it today. |
| `holder_since` | TEXT | NOT NULL, CK is a date | Since when. |

`UNIQUE (circle_id, share_no)`. Trigger `trg_share_circle_match` (+`_upd`) keeps `circle_id` equal to the holder's circle.

## 5. share_transfer

The dropout/replacement event. Old obligations do not move with the share: contributions opened before the transfer keep their `responsible_membership_id`.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `transfer_id` | INTEGER | PK | Surrogate key. |
| `share_id` | INTEGER | NOT NULL, FK -> `share`, CASCADE | The share moved. |
| `from_membership_id` | INTEGER | NOT NULL, FK -> `membership`, RESTRICT | The leaver. |
| `to_membership_id` | INTEGER | NOT NULL, FK -> `membership`, RESTRICT | The replacement. |
| `transferred_on` | TEXT | NOT NULL, CK is a date | Effective date. |
| `reason` | TEXT | NOT NULL | Why, in words. |
| `approved_by_id` | INTEGER | NOT NULL, FK -> `person`, RESTRICT | Who approved it. |

`CHECK (from_membership_id <> to_membership_id)`. `trg_transfer_valid` (+`_upd`) requires the sender to be the current holder and the receiver to be an active member of the same circle; `trg_transfer_apply` moves `share.current_membership_id` afterwards.

## 6. turn

A position in the payout order. The agreed order and the live order are stored side by side so "who goes when now" and "why" are both answerable.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `turn_id` | INTEGER | PK | Surrogate key. |
| `circle_id` | INTEGER | NOT NULL, FK -> `circle`, CASCADE | The circle. Derivable from both shares; kept for `UNIQUE` and checked by `trg_turn_circle_match`. |
| `turn_no` | INTEGER | NOT NULL, CK > 0 | 1 goes first. |
| `original_share_id` | INTEGER | NOT NULL, FK -> `share`, RESTRICT | The agreed order. |
| `current_share_id` | INTEGER | NOT NULL, FK -> `share`, RESTRICT | The live order after swaps. |

`UNIQUE (circle_id, turn_no)`. `trg_turn_circle_match` (+`_upd`) checks both shares are in the circle; `trg_turn_share_unique` (+`_upd`) stops two turns pointing at one share; `trg_swap_not_paid` refuses a swap of a paid-out turn; `trg_swap_apply` does the exchange.

## 7. turn_swap

The immutable swap log. A swap is never edited or deleted; a swap back is a new row.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `swap_id` | INTEGER | PK | Surrogate key. |
| `turn_a_id` | INTEGER | NOT NULL, FK -> `turn`, CASCADE | First turn. |
| `turn_b_id` | INTEGER | NOT NULL, FK -> `turn`, CASCADE | Second turn. |
| `swapped_on` | TEXT | NOT NULL, CK is a date | When agreed. |
| `reason` | TEXT | NOT NULL | Why. |
| `agreed_by_id` | INTEGER | NOT NULL, FK -> `person`, RESTRICT | Who agreed. |

`CHECK (turn_a_id <> turn_b_id)`. The circle is **not** stored: it is the circle of the two turns, and `trg_swap_same_circle` (+`_upd`) checks they agree. This is the C5 fix from the audit.

## 8. round

One month of one circle: it collects contributions for every share and pays one pot to one turn.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `round_id` | INTEGER | PK | Surrogate key. |
| `circle_id` | INTEGER | NOT NULL, FK -> `circle`, CASCADE | The circle. |
| `turn_id` | INTEGER | NOT NULL, UQ, FK -> `turn`, RESTRICT | Which turn receives this month's pot. |
| `round_no` | INTEGER | NOT NULL, CK > 0 | Month number. |
| `due_date` | TEXT | NOT NULL, CK is a date | When contributions are due. |
| `pot_amount` | REAL | NOT NULL, CK > 0 | The committed pot (shares x monthly amount), even if collection is short. |
| `status` | TEXT | NOT NULL, default `scheduled`, CK in (`scheduled`,`collecting`,`paid_out`,`closed`) | Lifecycle, mirrored by the State pattern in the service design. |
| `closed_on` | TEXT | CK NULL or is a date | When collection stopped. |

`UNIQUE (circle_id, round_no)`, `UNIQUE (turn_id)` -- one round pays one turn. `CHECK (closed_on IS NULL OR closed_on >= due_date)`. `trg_round_turn_same_circle` (+`_upd`) keeps the turn in the circle; `trg_round_close_penalties` charges the still-unpaid contributions when a round closes.

## 9. contribution

The obligation of one share in one round. This table carries the model's sharpest decision: **`responsible_membership_id` is who owed at the time the round opened**, not today's share holder.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `contribution_id` | INTEGER | PK | Surrogate key. |
| `round_id` | INTEGER | NOT NULL, FK -> `round`, CASCADE | The month. |
| `share_id` | INTEGER | NOT NULL, FK -> `share`, RESTRICT | The share that owes. |
| `responsible_membership_id` | INTEGER | NOT NULL, FK -> `membership`, RESTRICT | The membership responsible for this round. |
| `amount_due` | REAL | NOT NULL, CK >= 0 | What this share owes this month. |

`UNIQUE (round_id, share_id)` -- one obligation per share per round. Indexed on round and responsible membership. `trg_contribution_same_circle` (+`_upd`) requires share, round and membership to be in one circle.

## 10. guarantee

A person backing a membership for a period. Many-to-many with time: one guarantor can back several members, one member can have several guarantors over time.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `guarantee_id` | INTEGER | PK | Surrogate key. |
| `guarantor_person_id` | INTEGER | NOT NULL, FK -> `person`, RESTRICT | The person who backs. |
| `membership_id` | INTEGER | NOT NULL, FK -> `membership`, CASCADE | The member backed. |
| `started_on` | TEXT | NOT NULL, CK is a date | Period start. |
| `ended_on` | TEXT | CK NULL or is a date | Period end. |
| `status` | TEXT | NOT NULL, default `active`, CK in (`active`,`released`,`called`) | Lifecycle. |
| `note` | TEXT | -- | Free text. |

`CHECK (ended_on IS NULL OR ended_on >= started_on)`. `trg_guarantee_not_self` (+`_upd`) stops a person guaranteeing their own membership; `trg_guarantee_payment_valid` (+`_upd`) requires a guarantor payment to name a guarantee that covers the owing member.

## 11. payment

Money actually received. Payments are rows, never a flag: partial payments, guarantor payers, methods and receipts all survive.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `payment_id` | INTEGER | PK | Surrogate key. |
| `contribution_id` | INTEGER | NOT NULL, FK -> `contribution`, CASCADE | What is being paid. |
| `amount` | REAL | NOT NULL, CK > 0 | How much. |
| `paid_on` | TEXT | NOT NULL, CK is a date | When. |
| `method` | TEXT | NOT NULL, CK in (`cash`,`bank_transfer`,`wallet`,`guarantor`) | How. |
| `paid_by_person_id` | INTEGER | NOT NULL, FK -> `person`, RESTRICT | Who handed over the money (may be the guarantor). |
| `guarantee_id` | INTEGER | FK -> `guarantee`, SET NULL | Required when `method = 'guarantor'`; other methods may also carry one (a guarantor who pays in cash). |
| `penalty_id` | INTEGER | FK -> `penalty`, SET NULL | Set when this payment settles a penalty. |
| `receipt_no` | TEXT | NOT NULL, UQ | Natural receipt key. |
| `note` | TEXT | -- | Free text. |

`CHECK (method <> 'guarantor' OR guarantee_id IS NOT NULL)` -- the M8 fix. `trg_payment_limit` (+`_upd`) stops overpayment beyond amount due plus unwaived penalties; `trg_penalty_on_late_payment` posts one capped penalty for lateness; `trg_penalty_payment_same_contribution` (+`_upd`) keeps a penalty payment on its own contribution.

## 12. penalty

A charge on a contribution, posted or waived. A penalty is not a payment.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `penalty_id` | INTEGER | PK | Surrogate key. |
| `contribution_id` | INTEGER | NOT NULL, FK -> `contribution`, CASCADE | The charge target. |
| `amount` | REAL | NOT NULL, CK > 0 | How much. |
| `reason` | TEXT | NOT NULL | Why, in words. |
| `imposed_on` | TEXT | NOT NULL, CK is a date | When posted. |
| `waived` | INTEGER | NOT NULL, default 0, CK in (0,1) | 1 means forgiven. |
| `waived_reason` | TEXT | -- | Required when waived. |

`CHECK ((waived = 0) = (waived_reason IS NULL))` -- a waiver is never silent. Indexed on contribution.

## 13. payout

The pot handed to one round's recipient. One per round.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `payout_id` | INTEGER | PK | Surrogate key. |
| `round_id` | INTEGER | NOT NULL, UQ, FK -> `round`, RESTRICT | The month paid out. |
| `amount` | REAL | NOT NULL, CK > 0 | The pot. |
| `paid_on` | TEXT | NOT NULL, CK is a date | When. |
| `method` | TEXT | NOT NULL, CK in (`cash`,`bank_transfer`,`wallet`) | How. |
| `received_by_person_id` | INTEGER | NOT NULL, FK -> `person`, RESTRICT | Who received it. |
| `note` | TEXT | -- | Free text. |

`trg_payout_valid` (+`_upd`) requires the receiver to hold that round's turn, the amount to equal the pot, and the date not to precede the due date (the M3 fix).

## 14. audit_event

The organizer's notebook digitised: an append-only record of who changed what. It is deliberately polymorphic and **never** a foreign key, because an audit row must survive the deletion of what it describes.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| `event_id` | INTEGER | PK | Surrogate key. |
| `happened_at` | TEXT | NOT NULL | Timestamp (the only non-date-only time field). |
| `actor_person_id` | INTEGER | NOT NULL, FK -> `person`, RESTRICT | Who did it. |
| `action` | TEXT | NOT NULL | Verb, e.g. `round_open`, `penalty_waived`. |
| `entity` | TEXT | NOT NULL | Table name. |
| `entity_id` | INTEGER | NOT NULL | Row id in that table. |
| `details` | TEXT | -- | Human-readable note. |

There is no natural key: an event is identified by time + actor + action + target. The sample-data audit (m18) checks that `entity_id` values point at real rows.

---

## The five views

Views never store a total; they derive it, so a query and the app always agree with the base rows.

| View | Grain | Derives | Used by |
|---|---|---|---|
| `v_contribution_balance` | one row per contribution | due, paid, unwaived penalties, balance = due + penalties - paid, last payment date | Q1, Q4, Q8, Q10, Q11, Q12 |
| `v_member_circle_balance` | one row per membership | totals per member in a circle, including zero balances | Q2 |
| `v_turn_order` | one row per turn | live order after swaps next to the agreed order, times swapped | Q3 |
| `v_pot_round` | one row per round | expected, collected, penalties and pot paid | Q5 |
| `v_guarantee_exposure` | one row per guarantee | member outstanding and amount the guarantor covered | Q6 |

## The 29 triggers, grouped

Every validation exists twice when the row can be edited: one `BEFORE INSERT` and one `BEFORE UPDATE` (`_upd`). That is the M2 fix.

| Rule it protects | Triggers | Count |
|---|---|---|
| A round's turn is in its circle | `trg_round_turn_same_circle`, `_upd` | 2 |
| A contribution's share, round and member agree | `trg_contribution_same_circle`, `_upd` | 2 |
| A swap exchanges two turns of one circle | `trg_swap_same_circle`, `_upd` | 2 |
| A transfer has a valid sender, receiver and circle | `trg_transfer_valid`, `_upd` | 2 |
| A transfer actually moves the share | `trg_transfer_apply` | 1 |
| `share.circle_id` matches its holder | `trg_share_circle_match`, `_upd` | 2 |
| `turn.circle_id` matches both shares | `trg_turn_circle_match`, `_upd` | 2 |
| Two turns cannot point at one share | `trg_turn_share_unique`, `_upd` | 2 |
| A paid-out turn cannot be swapped | `trg_swap_not_paid` | 1 |
| A swap exchanges the live shares | `trg_swap_apply` | 1 |
| A late payment posts one capped penalty | `trg_penalty_on_late_payment` | 1 |
| Closing a round charges unpaid members | `trg_round_close_penalties` | 1 |
| A guarantor payment names an active covering guarantee | `trg_guarantee_payment_valid`, `_upd` | 2 |
| A penalty payment belongs to the same contribution | `trg_penalty_payment_same_contribution`, `_upd` | 2 |
| A payment cannot exceed due plus unwaived penalties | `trg_payment_limit`, `_upd` | 2 |
| A payout goes once, to the turn holder, for the pot | `trg_payout_valid`, `_upd` | 2 |
| Nobody guarantees themselves | `trg_guarantee_not_self`, `_upd` | 2 |
| | **total** | **29** |

## Cross-relation invariants

These hold across tables and are checked by triggers or query 11:

1. A share's `circle_id`, its holder's circle and its contributions' circle agree.
2. A turn's two shares are in the turn's circle and no share sits on two turns.
3. A round's turn is in the round's circle; one round pays one turn; one turn is paid once.
4. A contribution's round, share and responsible membership are in one circle.
5. A payout's receiver holds the round's turn, and the amount is the pot.
6. A guarantor payment names a guarantee covering the owing member; nobody guarantees themselves.
7. A payment settles only its own contribution's penalty, and never exceeds due plus unwaived penalties.
8. A transfer moves a share the sender holds, to an active member of the same circle.
9. Old arrears stay with the membership that owed them; a transfer does not move them.
10. A waived penalty always has a reason.

Query 11 re-checks the data-level ones after the fact; the triggers prevent the writes in the first place.

## Naming conventions

| Pattern | Meaning |
|---|---|
| `<entity>_id` | Surrogate primary key. |
| `*_on` | ISO-8601 date (`YYYY-MM-DD`). |
| `happened_at` | The one timestamp. |
| `status` | A lifecycle enum that mirrors the app's state diagram. |
| `amount_due` | An obligation on a contribution. |
| `amount` | Money on a payment, penalty or payout. |
| `pot_amount` | The committed pot of a round. |
| `monthly_contribution` | The per-share price of a circle. |
| `waived` + `waived_reason` | A boolean and the explanation it requires. |
| `from_*` / `to_*` | The two sides of a transfer. |

## Deliberate non-tables

- **`swap_stage`** -- a scratch buffer used by `trg_swap_apply`, always empty outside a statement. Not part of the model (it has no key and no meaning of its own).
- **Views** -- balances, turn order, pot status and exposure are derived, never stored.
- **Roles** -- member, organizer and guarantor are relationships (`membership`, `circle.organizer_id`, `guarantee`), not tables.
- **Balances and statuses** -- contribution state is classified from payments and dates, so no status column can drift.

## Reproducing this dictionary

The columns above were read from the built database:

```bash
sqlite3 gam3eya.db "PRAGMA table_info(payment);"     # columns, types, defaults, keys
sqlite3 gam3eya.db ".schema payment"                  # the full DDL with checks and FKs
grep -c '^CREATE TRIGGER' sql/01_schema.sql           # 29
```

`sql/outputs/schema.sql` is the schema of the last build, and `sql/outputs/row_counts.txt` is where the row counts come from.
