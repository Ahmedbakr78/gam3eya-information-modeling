# Defense Guide -- questions we expect, and our answers

> Prepared for the individual discussion. Every answer can be traced to a table, a query or a file in this repository.
> Format: **question** → short answer → *where to look*.

---

## A. The story and the requirements

**A1. What is a gam'eya, in one sentence?**
A rotating savings circle: a fixed group pays a fixed amount every month, and each month one member takes the whole pot, in an agreed order. → [README](../README.md)

**A2. Who is your client and what changes for her?**
The organizer. Today she keeps the book in a notebook: no keys, no history, no constraints. The model gives her one auditable record, automatic statements and a measurement of the money she silently covers. → [solution document §1](01-solution-document.md)

**A3. Why not a spreadsheet?**
A spreadsheet stores a cell, not a rule. It cannot stop a payment against a nonexistent contribution, cannot keep a swap history, and cannot answer "who owes what after a transfer" without a new formula every time. The database enforces facts; the spreadsheet trusts the typist. → [solution document §7, D5-D10](01-solution-document.md)

**A4. What is the difference between a round and a cycle?**
A **round** is one month of one circle: contributions for every share and one pot. A **cycle** is the whole set of rounds that pays every share once (12 rounds in circle 1). → `round` table

**A5. What did you assume because the client was not available?**
Fifteen assumptions, each listed: fixed pot, the circle rate per late day capped at 300, share transfers move future rounds only, one membership per person per circle, EGP only, and so on. → [solution document §3-4](01-solution-document.md)

## B. Entity classes

**B1. Why 14 entities? Could it be smaller?**
A smaller model (members, months, payments) cannot express two shares per member, a guarantor, a dropout, or a swap history. We split things only when they have their own identity or history. We also rejected extra entities: no `status` table (a CHECK is enough), no `current_order` table (it would duplicate turns). → [solution document §5](01-solution-document.md)

**B2. Share vs membership -- what is the difference, exactly?**
A **membership** is a person's participation in a circle. A **share** is a rotating unit that a membership holds. One membership can hold several shares; a share can move to another membership by transfer. → `membership`, `share`

**B3. Why is a payment not a column on contribution?**
Partial payments, different payers, methods and receipt numbers. Fatma paid one contribution as 600 + 400; a guarantor paid for Khaled. A `paid` flag would lose all of that. → `payment`

**B3b. Why is a penalty not a column on contribution?**
A penalty can be waived later with a reason, and there is at most one automatic penalty per contribution; a manual penalty can be added by the organizer. → `penalty`

**B4. What is a guarantor in the model?**
A `person` related through `guarantee` to a `membership`, with a period and a status (active / released / called). Guarantee payments point back to the guarantee. → `guarantee`, `payment.guarantee_id`

**B5. Why keep `audit_event` if you already have swap and transfer history?**
The history tables explain one thing each. `audit_event` is the organizer's journal for everything else (a waiver, an export, a payment correction). It is not a replacement for history, it is the human log. → `audit_event`

## C. Relationships and cardinality

**C1. Circle to share -- one to many?**
Yes: a circle owns one or more shares; a share belongs to exactly one circle. `UNIQUE (circle_id, share_no)`.

**C2. Why can a membership hold zero shares?**
After a transfer the leaving membership keeps its old contributions but no longer holds the share. Hana's membership is `dropped` with zero shares; Dina's holds share 10. → `share.current_membership_id`

**C3. Why does one contribution point both to a share and to a membership?**
The share says *which rotating unit* owes; the membership says *who* owes it. After a transfer these are different people. Hana is responsible for rounds 1-4, Dina for 5-9. → `contribution.responsible_membership_id`, query 7

**C4. Why is `round.turn_id` UNIQUE?**
One round pays exactly one turn and one turn is paid exactly once, so it is a 1:1 relationship.

**C5. What is the organizer's role in the schema?**
`circle.organizer_id` is a foreign key to `person`. Being an organizer is a role, not a separate entity -- the same person can organize one circle and be a member of another.

**C6. How do you write cardinality in words?**
Two sentences per relationship: "A circle must have one or more rounds; a round belongs to exactly one circle." All 24 (R1–R24) are in [solution document §6](01-solution-document.md).

## D. Normalization

**D1. What was your unnormalized form?**
The notebook page: a circle record with a repeating member block, and inside it a repeating month block, plus turn-order lists and swap lists. → [normalization §A](05-normalization.md)

**D2. Prove `membership` is in 3NF.**
Candidate keys: `membership_id` and `(circle_id, person_id)`. Every non-key attribute (`joined_on`, `status`, `dropped_on`) depends on the whole `(circle_id, person_id)` pair, not part of it, and not on another non-key attribute. Every determinant is a candidate key, so it is also in BCNF. → [normalization §C](05-normalization.md)

**D3. Why is `round.pot_amount` not a 3NF violation?**
`pot_amount` is *derivable* from the circle's contribution × shares, but it is stored as a commitment: the organizer promises that pot even when collection is short. It is a documented controlled redundancy, and query 5 exists precisely to measure the difference. → [solution document D8](01-solution-document.md)

**D4. Is anything in 3NF but not BCNF?**
Yes: `share` (and `turn` the same way). `share_id -> current_membership_id -> circle_id` has a non-prime determinant, so the relation is not BCNF even though its key dependencies are fine. It is a documented, trigger-enforced denormalisation (`trg_share_circle_match`), not an accident. The other twelve relations are in BCNF.

**D5. Where could a multi-valued dependency hide?**
If one table held both "a member's guarantors" and "a member's shares", two independent multi-valued facts would share a row -- that is 4NF territory. We split them into `guarantee` and `share`, so no MVD remains.

**D6. What about the derived balance?**
It is not stored at all. Views compute it, so it cannot go stale (this is the "denormalize only in a view" rule).

## E. SQL and implementation

**E1. Why SQLite?**
Zero-install, one file, standard SQL, runs anywhere the grader opens it. The model is DBMS-independent; portability notes are in the README. → [design decision D12](01-solution-document.md)

**E2. What is enforced by what?**
- **Keys, uniqueness, references:** `PRIMARY KEY`, `UNIQUE`, `FOREIGN KEY`.
- **Domain rules:** `CHECK` (positive amounts, enums, date format, status/dropped_on consistency, waived/waived_reason consistency).
- **Cross-row rules:** triggers (same circle, valid transfer, late penalty, guarantee payment).
- **Judgment calls:** the application (waiving a penalty, choosing the pot receiver).
→ `sql/01_schema.sql`

**E3. Explain the penalty trigger.**
After a payment is inserted, if the payment date is after the round's due date and the contribution has no penalty yet, it inserts one: `min(300, days_late × circle.rate)` with a reason and the payment date. It fires once per contribution. → `trg_penalty_on_late_payment`

**E4. Why views instead of stored totals?**
A stored total is a second copy of the truth and drifts after every payment. `v_contribution_balance` computes due + penalties - paid from base rows, so it cannot be wrong.

**E5. How did you test it?**
`tools/run_all.sh` rebuilds from scratch, runs `PRAGMA foreign_key_check`, executes all 12 queries and saves the output; ten integrity checks return zero; the app was exercised in a browser (payment, swap, waiver, settings). Re-run Lighthouse before quoting any score -- it is not a committed result.

**E6. What does `:as_of` do?**
It fixes the reporting date so "overdue" is reproducible. Passing 2026-12-09 gives the saved output; another date changes overdue counts, not facts. It is a CLI parameter, not stored data.

## F. The difficult cases

**F1. A member takes the pot and then drops out. What does the model do?**
The pot is recorded as a payout to that person. Their contribution obligations stay on their membership -- a transfer does not move old arrears. Query 1 lists anyone who received a pot and still owes. → queries 1, 7

**F2. A member holds two shares. What changes?**
Nothing in the schema: two `share` rows for one membership, two turns, two contributions per round, two possible pots. Only the reporting doubles. → query 9

**F3. A swap happens after a payout. Why doesn't it rewrite history?**
The payout is a row: it records who received the money. The swap changes `turn.current_share_id` for the future only. Query 3 shows the live order; the payout table shows what happened. → `payout`, `turn_swap`

**F4. A guarantor covers half a late payment. What rows result?**
One payment row (amount 500, method `guarantor`, payer = guarantor, `guarantee_id` set), one automatic penalty row for the late days, and the contribution stays partly unpaid. → Sanaa covering Hana's round 4 in the seed

**F5. A penalty is waived. What changes?**
Only `penalty.waived = 1` and `waived_reason` -- the amount stays for history. Balances and exposure views ignore waived penalties. → Nourhan's penalty, query 10

**F6. Who owes after a transfer?**
The membership registered when the round opened. The transfer date decides which membership gets the future rounds; the seed sets it at round 5's due date. → `responsible_membership_id`, query 7

## G. "The instructor adds this rule" -- drill

For each new rule, say **which entity classes, which relationships and which tables change** before touching the database.

| New rule | Entity classes | Relationships | Tables / columns | Queries or app affected |
|----------|----------------|---------------|------------------|--------------------------|
| Organizer takes a 2% fee from the pot | `circle` (fee rate), `payout` (fee) | payout → round → circle | add `circle.fee_pct`, `payout.fee_amount` (or a `fee` child table) | pot funding Q5, app KPI |
| A member may rejoin after dropping | `membership` | membership ↔ share | drop `UNIQUE(circle_id, person_id)`, replace with a partial unique index for active memberships | members view, Q2 |
| Guarantees expire after 6 months | `guarantee` (period already exists) | guarantee → membership | trigger comparing `started_on + 6 months`; exposure view joins contribution dates | Q6 |
| Penalty rate changes over time | new `penalty_rate` history | circle → rate period | new table, trigger reads the rate valid on the payment date | Q4, Q10 |
| Pot paid early to a member | `payout` (date, reason) | round ↔ turn | no structural change; a rule that the payout round matches the turn | Q5, Q11 |
| A member disappears without paying | `membership` status, `guarantee` status | membership ↔ guarantee | existing columns; add a `defaulted` status and a called guarantee | Q1, Q6 |
| Two currencies | `circle` (currency), `payment` (currency) | -- | add currency to circle, possibly a rate table | every money query, formatting |
| Half-shares (a member owns 50% of a share) | new `share_ownership` | membership ↔ share M:N with percentage | replace `share.current_membership_id` by an ownership table | turn order, contributions, app |

The method: **class → relationship → table → query → app**, in that order, before touching SQL.

## H. "Explain this artifact" -- the three things we would be asked to defend

**H1. The E-R diagram.** Start from PERSON and CIRCLE, then the rotation core (MEMBERSHIP, SHARE, TURN, ROUND), then money (CONTRIBUTION, PAYMENT, PENALTY, PAYOUT), then trust (GUARANTEE, TRANSFER, AUDIT). Explain one line fully, e.g. `TURN ||--o| ROUND`: a round is exactly one turn, a turn has at most one round.

**H2. Query 11 (integrity checks).** Ten independent cross-checks, each returning zero. Zero proves the seeded data obeys the rules *after* the history in the book (in circle 1: two swaps and one transfer) -- not that the rules are enforced by the database (some are, some are checked here).

**H3. Query 5 (pot funding).** `collected - paid out` per round. Negative means the organizer put her own money in. It is the business insight the notebook hides, and it comes directly from separating `pot_amount` (commitment) from `payment` (actual cash).
