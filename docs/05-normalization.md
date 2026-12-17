# Normalization -- from the organizer's notebook to 3NF

> Two raw forms are normalized step by step: **A. the notebook page** and **B. the turn/swap sheet**.
> Then every final relation is audited for 3NF.
> Notation: `X → Y` means X functionally determines Y. A **prime attribute** is part of *some* candidate key.

---

## A. Raw form A -- the organizer's notebook page (UNF)

One page of the notebook records a whole circle. Fields in `{ }` repeat.

```
NOTEBOOK_PAGE(
  circle_name, monthly_amount, start_date, organizer_name, organizer_phone,
  { member_name, member_phone, shares_held, guarantor_name, guarantor_phone,
    { month_no, due_date, paid_amount, paid_on, receipt_no, penalty_amount, penalty_waived } }
  turn_order: "1=Ahmed, 2=Mona, 3=Khaled, ...",
  swaps: "2<->9 on 20-Apr agreed by Sanaa; 5<->11 on 15-Jul"
)
```

Example fragment (Gam'eya El-Nour):

| circle | amount | organizer | member | phone | shares | guarantor | month | due | paid | paid_on | receipt | penalty | waived |
|--------|--------|-----------|--------|-------|--------|-----------|-------|-----|------|---------|---------|---------|--------|
| El-Nour | 1000 | Sanaa | Khaled Hassan | 01000000003 | 1 | Mahmoud Aly | Aug | 2026-08-01 | 1000 | 2026-08-15 | RC1-R05-S03-051 | 140 | no |
| El-Nour | 1000 | Sanaa | Karim Fouad | 01000000011 | **2** | - | Jul | 2026-07-01 | 1000 | 2026-07-08 | RC1-R04-S11-047 | 70 | no |
| El-Nour | 1000 | Sanaa | Hana Mostafa | 01000000010 | 1 | Sanaa | Jul | 2026-07-01 | 500 | 2026-09-01 | RC1-R04-S10-046 | 300 | no |

**Why it is not 1NF:** `turn_order` and `swaps` hold lists, the member block repeats, and the month block repeats inside the member block. A cell can hold several values, and there is no single row identity.

### A.1 -- First normal form (1NF): atomic cells, one row per member per month

1. Flatten the nested groups: one row per **(circle, member, share, month, receipt)**.
   The key needs all five: a member can hold more than one share (Karim holds two),
   one share owes once per month, and a month can produce several payment rows
   (partial payments), each with its own receipt.
2. Lists become rows: turn order becomes one row per turn; swaps become one row per swap.
3. Give every row a key. The payment row is identified by `receipt_no`; the contribution row by `(circle, member, share, month)`; together the flat row is `(circle, member, share, month, receipt_no)`. The turn row is `(circle, turn_no)`.

Resulting 1NF (redundancy still everywhere -- the circle amount is repeated in every row):

```
FLAT(circle_name, monthly_amount, start_date, organizer_name, organizer_phone,
     member_name, member_phone, share_no, shares_held, guarantor_name, guarantor_phone,
     month_no, due_date, paid_amount, paid_on, receipt_no, penalty_amount, penalty_waived,
     turn_no, turn_member_name, swap_no, swap_date, swap_turn_a, swap_turn_b)

TURN_FLAT(circle_name, turn_no, member_name, member_phone)
SWAP_FLAT(circle_name, swap_no, swap_date, turn_a, turn_b, agreed_by_name, agreed_by_phone)
```

Functional dependencies visible in `FLAT`:

```
circle_name → monthly_amount, start_date, organizer_name
organizer_name → organizer_phone
member_name → member_phone
circle_name, month_no → due_date
receipt_no → paid_amount, paid_on, member_name, month_no
circle_name, member_name, month_no → penalty_amount, penalty_waived
circle_name, member_name → shares_held, guarantor_name
guarantor_name → guarantor_phone
```

### A.2 -- Second normal form (2NF): no partial dependency on a composite key

The main key is `(circle_name, member_name, share_no, month_no, receipt_no)`. Several attributes depend on only *part* of it:

| Partial dependency | Violation | Move to |
|--------------------|-----------|---------|
| `circle_name → monthly_amount, start_date, organizer_name` | depends on circle only | `circle` |
| `member_name → member_phone` | depends on member only | `person` |
| `circle_name, month_no → due_date` | depends on circle + month, not member | `round` |
| `circle_name, member_name → shares_held, guarantor_name` | depends on circle + member, not month | `membership` |
| `receipt_no → paid_amount, paid_on` | depends on receipt only, and receipt is part of the key | `payment` |

After 2NF:

```
CIRCLE(circle_name, monthly_amount, start_date, organizer_name)
PERSON(member_name, member_phone)
MEMBERSHIP(circle_name, member_name, shares_held, guarantor_name)
ROUND(circle_name, month_no, due_date)
PAYMENT(receipt_no, circle_name, member_name, month_no, paid_amount, paid_on)
PENALTY(circle_name, member_name, month_no, penalty_amount, penalty_waived)
```

### A.3 -- Third normal form (3NF): no transitive dependency on a non-prime attribute

| Transitive dependency | Why it is transitive | Fix |
|------------------------|----------------------|-----|
| `organizer_name → organizer_phone` inside CIRCLE | circle → organizer → phone | organizer is a person; store `organizer_id`, phone lives in person |
| `guarantor_name → guarantor_phone` inside MEMBERSHIP | member → guarantor → phone | guarantor is a person and a separate relationship (`guarantee`) |
| `circle_name → monthly_amount` and `ROUND → due_date` plus `due_amount = monthly_amount` | round → circle → amount | do not copy the *collection* amount into the round; the round keeps only `pot_amount`, the committed pot |
| `receipt_no → member_name` inside PAYMENT | not a 3NF violation: receipt is a candidate key, so the determinant is prime. The copy is still redundant | payment keeps `contribution_id`; the member comes from the contribution |
| `turn_no → member_name` in TURN_FLAT | turn → member, but swaps change it | split the *agreed* share from the *live* share and keep swaps in their own table |
| `member_name → member_phone` with names not unique | the notebook identifies people by name | introduce `person_id`; phone/national ID are candidate keys |

After 3NF (the relations that come from the notebook page):

```
person(person_id, full_name, phone, national_id, email, joined_on)
circle(circle_id, name, monthly_contribution, penalty_per_late_day, start_date, status, organizer_id, notes)
membership(membership_id, circle_id, person_id, joined_on, status, dropped_on)
share(share_id, circle_id, share_no, current_membership_id, holder_since)
guarantee(guarantee_id, guarantor_person_id, membership_id, started_on, ended_on, status, note)
round(round_id, circle_id, turn_id, round_no, due_date, pot_amount, status, closed_on)
contribution(contribution_id, round_id, share_id, responsible_membership_id, amount_due)
payment(payment_id, contribution_id, amount, paid_on, method, paid_by_person_id, guarantee_id, penalty_id, receipt_no, note)
penalty(penalty_id, contribution_id, amount, reason, imposed_on, waived, waived_reason)
```

---

## B. Raw form B -- the turn / swap sheet (UNF)

The second notebook section tracks *who gets the pot when*. It is a nested document:

```
TURN_SHEET(
  circle_name, monthly_amount, pot_amount,
  agreed_order: { turn_no, member_name, member_phone },
  swaps: { swap_no, swap_date, turn_a, turn_b, agreed_by_name, agreed_by_phone },
  payouts: { month_no, due_date, recipient_name, payout_date, payout_amount, payout_method }
)
```

Example:

| circle | turn | member | swap | date | pair | agreed by | month | recipient | payout |
|--------|------|--------|------|------|------|-----------|-------|-----------|--------|
| El-Nour | 2 | Mona | 1 | 2026-04-20 | 2 ↔ 9 | Sanaa | May | Tarek | 2026-05-04 |
| El-Nour | 5 | Youssef | 2 | 2026-07-15 | 5 ↔ 11 | Sanaa | Aug | Karim | 2026-08-04 |
| El-Nour | 9 | Tarek | 1 | 2026-04-20 | 2 ↔ 9 | Sanaa | Dec | ? | not yet |

**Why it is not 1NF:** three repeating groups (`agreed_order`, `swaps`, `payouts`) in one record, and a swap row is a *pair* of turns, not one value.

### B.1 -- 1NF

```
TURN_ROW(circle_name, turn_no, member_name, member_phone)
SWAP_ROW(circle_name, swap_no, swap_date, turn_a, turn_b, agreed_by_name, agreed_by_phone)
PAYOUT_ROW(circle_name, month_no, due_date, recipient_name, payout_date, payout_amount, method)
```

FDs:

```
circle_name → pot_amount
circle_name, turn_no → member_name
member_name → member_phone
swap_no → swap_date, turn_a, turn_b, agreed_by_name
agreed_by_name → agreed_by_phone
circle_name, month_no → due_date, recipient_name
circle_name, month_no → payout_date, payout_amount, method   (when paid)
```

### B.2 -- 2NF

Candidate keys: `(circle_name, turn_no)` for turns, `(circle_name, swap_no)` for swaps, `(circle_name, month_no)` for payouts. Partial dependencies removed:

- `member_name → member_phone` leaves TURN_ROW → `person`.
- `pot_amount` is a circle attribute (`shares × amount`) and is not an attribute of SWAP_ROW or PAYOUT_ROW at all, so it is moved to `circle` rather than removed from a key.
- `turn_a, turn_b` are turn references, not copies of member names → `turn_swap` stores turn IDs.
- `agreed_by_name → agreed_by_phone` is a transitive dependency between non-prime attributes, so it belongs to 3NF (below), not 2NF; it still ends in `person`.

```
TURN(circle_name, turn_no, member_name)
SWAP(circle_name, swap_no, swap_date, turn_a, turn_b, agreed_by_name)
PAYOUT(circle_name, month_no, due_date, recipient_name, payout_date, payout_amount, method)
```

### B.3 -- 3NF

- `turn_no → member_name` is the *agreed* holder only until a swap. The live holder is not a base fact: it is the agreed share plus the applied swaps. Storing both `agreed_member` and `current_member` would be a transitive/derived dependency. We do store `original_share_id`, `current_share_id` (a materialized state) **and** the immutable `turn_swap` log -- a deliberate pair: the log explains the state, and `trg_swap_apply` moves the state whenever a swap is logged, so the two cannot drift. Query 3 reconstructs the order from either.
- `recipient_name` depends on the turn, which depends on the swaps at payout time -- another derived value. The payout stores the *actual* receiver, checked against the turn by `trg_payout_valid` (and again by query 11).
- `pot_amount = shares × monthly_amount` is derivable but is stored per round because the pot is a commitment (the organizer may pay a fixed amount even when collection is short). This is a deliberate, documented redundancy, not an accident.
- `member_phone` moves to `person`, `agreed_by_phone` too.
- `month_no → due_date` stays in `round`; `payout` is 1:1 with the round, so it gets `round_id` and no copied date.

Final:

```
turn(turn_id, circle_id, turn_no, original_share_id, current_share_id)
turn_swap(swap_id, turn_a_id, turn_b_id, swapped_on, reason, agreed_by_id)  -- the circle is the turns'
round(round_id, circle_id, turn_id, round_no, due_date, pot_amount, status, closed_on)
payout(payout_id, round_id, amount, paid_on, method, received_by_person_id, note)
```

---

## C. 3NF audit of the final 14 relations

Rule applied: for every functional dependency `X → A`, either X is a superkey, or A is prime. No non-prime attribute depends on another non-prime attribute.

| Relation | Key(s) | Non-trivial FDs | 3NF? |
|----------|--------|-----------------|------|
| person | person_id; phone; national_id | person_id → all; phone → person_id; national_id → person_id | yes -- all determinants are candidate keys |
| circle | circle_id; name | circle_id → all; name → circle_id | yes |
| membership | membership_id; (circle_id, person_id) | membership_id → all; (circle_id, person_id) → status, dropped_on | yes |
| share | share_id; (circle_id, share_no) | share_id → all; (circle_id, share_no) → share_id; share_id → current_membership_id → circle_id | **yes (3NF; not BCNF — `current_membership_id` → `circle_id` has a non-key determinant)**: `circle_id` is prime (part of `(circle_id, share_no)`), kept for the natural key and checked by `trg_share_circle_match` |
| share_transfer | transfer_id | transfer_id → all | yes (only key determinant) |
| turn | turn_id; (circle_id, turn_no) | turn_id → all; (circle_id, turn_no) → turn_id; turn_id → share_id → circle_id | **yes (3NF; not BCNF — `original_share_id` / `current_share_id` → `circle_id` have non-key determinants)**: `circle_id` is prime (part of `(circle_id, turn_no)`), kept for `UNIQUE(circle_id, turn_no)` and checked by `trg_turn_circle_match` |
| turn_swap | swap_id | swap_id → all | yes (no copied circle) |
| round | round_id; (circle_id, round_no); turn_id | round_id → all; turn_id → round_id; (circle_id, round_no) → round_id | yes |
| contribution | contribution_id; (round_id, share_id) | contribution_id → all; (round_id, share_id) → responsible_membership_id, amount_due | yes |
| guarantee | guarantee_id | guarantee_id → all | yes (no phone/name copied) |
| payment | payment_id; receipt_no | payment_id → all; receipt_no → payment_id | yes |
| penalty | penalty_id | penalty_id → all | yes |
| payout | payout_id; round_id | payout_id → all; round_id → payout_id | yes |
| audit_event | event_id | event_id → all | yes |

**Derived values that are intentionally not stored:** contribution paid status, balances, member totals, pot shortfall, and the live turn order beyond the materialized `turn.current_share_id`. They live in views (`sql/03_views.sql`), which cannot create update anomalies.

**Controlled redundancy that is documented** (and enforced, not trusted):

| Kept twice | Why | What keeps them equal |
|------------|-----|-----------------------|
| `share.circle_id` next to `current_membership_id → membership.circle_id` | the natural key `(circle_id, share_no)` and circle-level filtering | `trg_share_circle_match` (insert and update) |
| `turn.circle_id` next to its two shares | `UNIQUE(circle_id, turn_no)` and fast per-circle reads | `trg_turn_circle_match` (insert and update) |
| `turn.current_share_id` next to the `turn_swap` log | live order without replaying 142 swaps | `trg_swap_apply` exchanges the shares when a swap is logged; `trg_turn_share_unique` (+ `_upd`) forbids two turns on one share |
| `round.pot_amount` next to `shares × monthly_contribution` | the pot is a commitment, not the sum of collection | `trg_payout_valid` pays exactly this amount |
| `payout.received_by_person_id` next to the round's turn holder | records the physical receiver | `trg_payout_valid` |

All 14 relations are in 3NF; 12 are also in BCNF. `share` and `turn` are 3NF but not BCNF, because a non-key determines the prime attribute `circle_id` (part of the candidate keys `(circle_id, share_no)` and `(circle_id, turn_no)`); that dependency is checked by triggers.

**Nullable and snapshot attributes, checked.** A data-driven scan of the final database (every pair of non-prime attributes, asking whether one determines the other) found no determinant that contradicts the table above. It did surface three cases worth naming before someone else does:

- `payment.penalty_id` -- *when it is not null*, `trg_penalty_payment_same_contribution` requires the penalty to belong to the payment's own contribution. But `penalty_id` is null for ordinary payments, so it is not a classical FD `penalty_id -> contribution_id` over the whole relation.
- `membership.dropped_on` -- the CHECK ties it to `status = 'dropped'`, but it is null for both active and completed memberships, so it does not determine `status`.
- `contribution.amount_due` -- uniform per member in the sample only because the seed charges the circle's monthly amount. It is the obligation of that round (a snapshot) and the schema deliberately allows it to differ, so it is not functionally dependent on the member.

Every other determinant the scan reported is a coincidence of the sample -- a column that happens to be unique (a timestamp, a name), or a relationship the sample has at most one of (one penalty per contribution so far, one guarantee per membership) -- not a rule of the model.
