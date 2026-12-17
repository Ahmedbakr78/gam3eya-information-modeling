# SQL

Everything the database needs, in the order it must run.

| File | Runs | What it does |
|------|------|--------------|
| [`01_schema.sql`](01_schema.sql) | first | Drops and creates 14 tables, their keys, checks, indexes and 29 triggers. |
| [`02_seed.sql`](02_seed.sql) | second | Inserts the story: 102,459 rows. **Generated** by `../tools/generate_seed.py` -- do not edit. |
| [`03_views.sql`](03_views.sql) | third | Creates the 5 reporting views. |
| [`04_queries.sql`](04_queries.sql) | any time | The 12 proof queries (4 required + 8 extra). Uses `:as_of` = `2026-12-09`. |

## Run everything

From the repository root:

```bash
./tools/run_all.sh          # builds gam3eya.db, checks FKs, runs queries, saves output
```

or by hand:

```bash
sqlite3 gam3eya.db < sql/01_schema.sql
sqlite3 gam3eya.db < sql/02_seed.sql
sqlite3 gam3eya.db < sql/03_views.sql
sqlite3 gam3eya.db < sql/04_queries.sql
```

`gam3eya.db` is a build artefact and is gitignored. `sql/outputs/` keeps the last proven run (see [`outputs/README.md`](outputs/README.md)):

| Output | Meaning |
|--------|---------|
| `queries_output.txt` | All 12 results, labelled `=== Qn ===`, exactly as printed |
| `row_counts.txt` | Rows per table |
| `schema.sql` | The schema as SQLite stores it |
| `foreign_key_check.txt` | Must be empty |

## The 14 tables

| # | Table | Rows | Primary key | What one row means |
|---|-------|-----:|-------------|--------------------|
| 1 | `person` | 2,010 | `person_id` | Any human: member, organizer or guarantor. |
| 2 | `circle` | 422 | `circle_id` | One gam'eya: amount, start date, organizer. |
| 3 | `membership` | 3,878 | `membership_id` | A person in one circle (unique per pair). |
| 4 | `share` | 3,800 | `share_id` | The rotating unit: one turn, one contribution per round. |
| 5 | `share_transfer` | 105 | `transfer_id` | A share moved from one membership to another. |
| 6 | `turn` | 3,800 | `turn_id` | A position in the payout order (agreed + live share). |
| 7 | `turn_swap` | 142 | `swap_id` | Two turns exchanged, with a reason. |
| 8 | `round` | 3,800 | `round_id` | One month of one circle: one turn, one pot. |
| 9 | `contribution` | 36,166 | `contribution_id` | What one share owes in one round, and who owes it. |
| 10 | `guarantee` | 144 | `guarantee_id` | A person backing a membership for a period. |
| 11 | `payment` | 36,277 | `payment_id` | Money received against one contribution. |
| 12 | `penalty` | 7,886 | `penalty_id` | A charge on a contribution, posted or waived. |
| 13 | `payout` | 3,776 | `payout_id` | The pot handed over for one round. |
| 14 | `audit_event` | 253 | `event_id` | Who changed what, when. |

**Total: 102,459 rows.** Every table has an `INTEGER PRIMARY KEY`; natural keys are enforced with `UNIQUE` (phone, national ID, circle name, `(circle_id, person_id)`, `(circle_id, share_no)`, `(round_id, share_id)`, receipt number, and `round.turn_id` / `payout.round_id` for the 1:1 links).

The schema also has one non-model table: `swap_stage`, an internal two-column buffer used by the swap trigger (it is always empty between statements and holds no business data).

## The 5 views

| View | Grain | Answers |
|------|-------|---------|
| `v_contribution_balance` | one row per contribution | due + posted penalties - paid = balance, with due date and last payment |
| `v_member_circle_balance` | one row per membership | total due, paid, penalties and outstanding in that circle |
| `v_turn_order` | one row per turn | the live order next to the agreed order and swap count |
| `v_pot_round` | one row per round | expected, collected, penalties and pot paid |
| `v_guarantee_exposure` | one row per guarantee | what the guaranteed member owes and what the guarantor covered |

Views are the only place totals are stored: they are recomputed from base rows, so they cannot drift.

## The 29 triggers

Every validation runs twice: once for `INSERT` and once for `UPDATE` (`_upd` suffix), so a row edited later cannot escape a rule a new row must pass. The two `AFTER` triggers keep derived state in step.

| Group | Triggers | Rule |
|-------|----------|------|
| Cross-table circle | `trg_round_turn_same_circle`, `trg_contribution_same_circle`, `trg_swap_same_circle`, `trg_share_circle_match`, `trg_turn_circle_match` (+ `_upd`) | every denormalised `circle_id` agrees with the row it was copied from |
| Transfers | `trg_transfer_valid` (+ `_upd`), `trg_transfer_apply` | the sender holds the share, both memberships share a circle, the receiver is not dropped; the share then moves to the new holder |
| Swaps | `trg_turn_share_unique` (+ `_upd`), `trg_swap_not_paid`, `trg_swap_apply` | two turns never point at one share; a paid-out turn cannot be swapped; recording a swap exchanges the two turns' shares |
| Penalties | `trg_penalty_on_late_payment`, `trg_round_close_penalties` | a late payment posts `min(300, days late x circle rate)` (nothing at rate 0); closing a round posts the same for members who still owe |
| Payments | `trg_guarantee_payment_valid`, `trg_penalty_payment_same_contribution`, `trg_payment_limit` (+ `_upd`) | a guarantee payment backs the owing membership, a penalty payment names a penalty of the same contribution, and no payment exceeds amount due + unwaived penalties |
| Payouts & guarantees | `trg_payout_valid`, `trg_guarantee_not_self` (+ `_upd`) | the pot goes to the round's turn holder for exactly the pot, no earlier than the due date; nobody guarantees their own membership |

Constraint tests that try to break all of this: [`../tools/test_constraints.sh`](../tools/test_constraints.sh) (42 attacks and valid-path checks).

## Indexes

Beyond the automatic indexes for every `PRIMARY KEY` and `UNIQUE`, the schema adds:

`membership(person_id)` · `membership(circle_id)` · `share(current_membership_id)` · `share_transfer(share_id)` · `contribution(round_id)` · `contribution(responsible_membership_id)` · `payment(contribution_id)` · `penalty(contribution_id)`

## The 12 proof queries

| # | Question | Required |
|---|----------|----------|
| Q1 | Members who received the pot but have not fully paid | **yes** |
| Q2 | Total owed by each member in each circle | **yes** |
| Q3 | Turn order after all swaps | **yes** |
| Q4 | Late payments per member | **yes** |
| Q5 | Is each round's pot fully funded? | extra |
| Q6 | Guarantor exposure | extra |
| Q7 | Dropout / replacement trail | extra |
| Q8 | One member's full statement (Tarek) | extra |
| Q9 | Members holding more than one share | extra |
| Q10 | Penalty ledger + accruing penalties | extra |
| Q11 | Integrity checks (all zero) | extra |
| Q12 | The current round (9) | extra |

The file starts with `.param set :as_of date('2026-12-09')`. The `date(...)` wrapper matters: without it the CLI evaluates `2026-12-09` as arithmetic and gets `2005`.

## Dialect notes

The model is standard SQL; the runnable script targets **SQLite 3**:

- Dates are `TEXT` in `YYYY-MM-DD`, enforced with `CHECK (x IS date(x))` -- SQLite has no `DATE` type. `IS` (not `=`) matters: `date('nope')` is NULL and a NULL CHECK would pass.
- `PRAGMA foreign_keys = ON;` must run on every connection (the scripts do it at the top).
- Triggers use `RAISE(ABORT, ...)` and `MIN()`.
- Money is `REAL` (see the solution document, design decision D11).

To port to PostgreSQL/MySQL: use `DECIMAL(12,2)` for money, a real `DATE` type, `SERIAL`/`AUTO_INCREMENT` keys, and rewrite the triggers in the target dialect. No table or relationship changes are needed.
