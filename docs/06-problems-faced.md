# Problems Faced -- a real log

> Every entry happened while building this project. Format: **what went wrong → why → how we fixed it → what we learned**.
> Unsolved problems are kept at the end with an explanation of why they are open.

---

## P1. A trigger rejected one row and the error appeared three tables later

**What went wrong.** Loading `02_seed.sql` failed with:
```
Error near line 108: round: turn belongs to another circle
Error near line 128: FOREIGN KEY constraint failed
Error near line 280: FOREIGN KEY constraint failed
Error near line 422: FOREIGN KEY constraint failed
```
The last error was at the payout insert, hundreds of lines after the real mistake.

**Why.** The round rows for the second circle were generated with the tuple order `(turn_id, round_no)` swapped: `(rid, 2, n, 12+n, ...)` instead of `(rid, 2, 12+n, n, ...)`. The trigger `trg_round_turn_same_circle` correctly aborted the **whole multi-row INSERT** (SQLite statements are atomic). With no rounds, every contribution, payment and payout that referenced them failed its foreign key. Only the first message pointed at the truth; the rest were dominoes.

**How we fixed it.** Corrected the tuple order in `tools/generate_seed.py`, regenerated the seed, rebuilt. `PRAGMA foreign_key_check` then returned nothing.

**What we learned.** (1) A multi-row INSERT is all-or-nothing; one bad row discards the whole statement. (2) The first error is the real one, later errors are usually consequences. (3) Loading with foreign keys ON and a trigger that names the offending table saves hours compared to loading with FKs OFF and debugging wrong data later.

---

## P2. The "original holder" of a transferred share showed the new holder

**What went wrong.** In `v_turn_order`, turn 10 displayed:
```
10  share 10  Dina Rashad  agreed share 10  original holder: Dina Rashad
```
But the agreed order was made when **Hana** held share 10.

**Why.** The view joined the original share to `share.current_membership_id` -- the *current* holder. After the transfer, that is Dina. The original fact had been overwritten by the transfer trigger; current state cannot answer a historical question.

**How we fixed it.** Reconstruct the agreed holder from history:
```sql
JOIN membership om ON om.membership_id = COALESCE(
    (SELECT st.from_membership_id FROM share_transfer st
      WHERE st.share_id = os.share_id
      ORDER BY st.transferred_on, st.transfer_id LIMIT 1),
    os.current_membership_id)
```
Turn 10 now shows Hana as original holder and Dina as current holder.

**What we learned.** If a row is updated, the old value must live somewhere else (a transfer log, an audit log) or it is gone. Any view that mixes "today" with "at the time" must say which one it means.

---

## P3. Karim's second share silently belonged to Dina

**What went wrong.** Query 9 (who holds more than one share) returned nobody, and the turn order showed Dina holding shares 10 and 12. The story says Karim holds two shares.

**Why.** Share 12 was seeded with `current_membership_id = 12`, and membership 12 is Dina -- a copy-paste consequence of using the share number as the membership number. Nothing in the database forbade it: Dina legitimately holds share 10 (after the transfer) and could hold another. The error was in the *data*, not the schema.

**How we fixed it.** Introduced an explicit `share_holder` map in the generator (`share_holder[12] = 11`), fixed the responsible membership of Karim's contributions and the payer of his payments, rebuilt, and verified with query 9 (`Karim Fouad | 2 shares | 11, 12`).

**What we learned.** Generating rows from a single implicit convention ("share number = membership number") is dangerous the moment the convention is not true. One explicit map, plus a query that checks the expected business fact, is better than eyeballing.

---

## P4. A CLI parameter silently became the number 2005

**What went wrong.** Query 4 returned only one member. Most overdue contributions were classified as `pending`.

**Why.** The queries file started with:
```
.param set :as_of 2026-12-09
```
The sqlite3 CLI evaluates a parameter value as an **SQL expression** when it can. `2026-12-09` is arithmetic: `2026 - 12 - 9 = 2005`. Every comparison `:as_of > due_date` compared the integer 2005 with a date string and was false. No error, no warning.

**How we fixed it.**
```
.param set :as_of date('2026-12-09')
```
and a check `SELECT :as_of, typeof(:as_of)` (text, `2026-12-09`). Query 4 then classified all 10 members with late/overdue items.

**What we learned.** Never trust implicit type conversion, especially in a CLI convenience feature. Check `typeof()` of every parameter once, and keep a small query whose output visibly depends on it.

---

## P5. "Paid late" members were reported as "overdue"

**What went wrong.** Query 4 showed Khaled with 0 late-but-paid contributions, although he had paid four contributions after their due date.

**Why.** The classifier looked at `balance`, which is `amount_due + penalties - payments`. A member who paid the full 1,000 but still owed a 120 penalty had `balance > 0`, so he fell into the "overdue" branch even though the contribution itself was paid. Principal and penalty were mixed into one number.

**How we fixed it.** Classify on principal (`amount_paid >= amount_due`) and report penalties separately:
```sql
WHEN b.amount_paid >= b.amount_due AND b.last_paid_on > b.due_date THEN 'paid_late'
WHEN b.amount_paid >= b.amount_due THEN 'paid_on_time'
WHEN b.amount_paid > 0 AND :as_of > b.due_date THEN 'partial_overdue'
...
```
Khaled now has 4 late-but-paid and 2 overdue.

**What we learned.** A "balance" is a convenience, not a definition. When a question mentions *payment* or *lateness*, answer it with the payment amounts, and keep penalties as a separate measure. The same trap appears in query 1 (fully paid *including* penalties is a stricter, documented choice).

---

## P6. Penalty accrual charged penalties on penalties

**What went wrong.** Part B of query 10 showed Dina accruing a 300 EGP penalty for round 8 even though her round-8 contribution was fully paid -- she only had an unpaid 60 EGP penalty.

**Why.** The query filtered on `balance > 0`. A penalty-only balance is positive, so it looked like an unpaid contribution, and days overdue were multiplied by the daily rate again.

**How we fixed it.** Restrict accrual to unpaid principal: `WHERE b.amount_paid < b.amount_due`. Penalty-only rows disappear; genuine unpaid rounds remain. A later review found the same query still counting rounds whose penalty had already been posted when the round closed (Khaled's round 6 showed a posted 300 and another 300 "accruing"). A contribution carries at most one penalty, so Part B now also requires that the contribution has no penalty yet.

**What we learned.** Every calculated charge needs an explicit *base*. "Unpaid" for the principal and "unpaid" for the penalty are two different predicates that happen to share a number.

---

## P7. The schema could not stop `acquired_on` from lying

**What went wrong.** The `share.acquired_on` column was meant to say when a share was created, but the transfer trigger updated it to the transfer date. Two meanings shared one column.

**Why.** The trigger had to keep the holder and the "since when" together, and the column name did not express that.

**How we fixed it.** Renamed the column to `holder_since`, documented it as "when the current holder got the share", and kept the full history in `share_transfer`. No data was lost; the meaning became explicit.

**What we learned.** Column names are part of the model. If a trigger rewrites a value, the column is a *state* (holder since), not an *origin* (created on). Rename before someone writes a report on the wrong meaning.

---

## P7b. A date CHECK accepted impossible dates

**What went wrong.** While testing the constraints with deliberately bad rows, this insert succeeded:
```sql
INSERT INTO person (full_name, phone, joined_on) VALUES ('Bad Date', '01000009999', 'not-a-date');
```
`joined_on` is declared `CHECK (joined_on = date(joined_on))`, so it should have been rejected.

**Why.** In SQLite a CHECK fails only when its expression is **false**. `date('not-a-date')` returns NULL, and `'not-a-date' = NULL` is NULL -- not false -- so the row passed. Every date column in the schema had the same hole.

**How we fixed it.** Use `IS` instead of `=`:
```sql
joined_on TEXT NOT NULL CHECK (joined_on IS date(joined_on))
```
`IS` never returns NULL: a valid date equals itself, an invalid one is compared with NULL and fails. All 13 date checks were changed, the database was rebuilt, and the bad insert is now rejected by a constraint test on a disposable copy.

**What we learned.** A CHECK that can evaluate to NULL does not check anything. Constraints must be tested with bad data as well as good data -- the seed alone would never have exposed this.

---

## P8. Payout receiver vs turn holder -- first checked by a query, now enforced by a trigger (solved in v1.8.0)

**What went wrong.** A payout could name a receiver who is not the holder of that round's turn, and no constraint would complain.

**Why.** The turn order is *history*: the database stores only the live order (`turn.current_share_id`), not the order as of each payout date. In the first versions we thought this ruled out a constraint and left the rule to query 11.

**What we did.** Added `trg_payout_valid` (+ `trg_payout_valid_upd`): a payout is rejected unless the receiver is the person who holds the round's turn, the amount equals the pot and the date is not before the due date. Query 11 re-checks the receiver over the whole book (0 violations). Someone else (a spouse, for example) can no longer be recorded as the receiver.

**What about history.** The trigger compares with the *live* order at the moment the payout is written. That stays correct afterwards because `trg_swap_not_paid` rejects a swap that involves a turn already paid out. A full as-of-date history of the order (a `turn_order_history` table) is still not modelled.

---

## P9. Guarantee exposure can overstate (unsolved)

**What went wrong.** `v_guarantee_exposure` sums the guaranteed member's **whole** outstanding balance, even for rounds outside the guarantee period.

**Why.** A guarantee has a period (`started_on`, `ended_on`), while contributions have their own due dates. The view joins them without a date comparison; that requires deciding whether a guarantee covers rounds *due* in the period or *unpaid* in the period.

**What we did.** Documented the limitation and kept the view useful as an upper bound. In our data the released guarantee shows 0 because that circle is fully paid, but the view would overstate in a messy circle.

**Why it is still open.** The business rule is not in the story ("does a guarantee cover a round that was due before it started but is still unpaid?"). It needs a client answer before it can be coded.

---

## P10. Money as REAL is not exact (unsolved)

**What went wrong.** Amounts such as 0.10 cannot be represented exactly in binary floating point; totals can show 999.9999999999999 before formatting.

**Why.** `REAL` is an IEEE-754 double. The schema uses `REAL` for readability (`1000.0` instead of `100000`).

**What we did.** All output is formatted with `printf('%,.2f', ...)`, and the sample amounts are whole EGP so no visible error occurs. The production alternative is integer piasters (`amount_piastres INTEGER`) with formatting at the edge.

**Why it is still open.** Changing the money type touches every table, query, view and the web app; it is the right call for a real system but a large refactor for this teaching model. Documented as a known limitation in the solution document (D11).

---

## P11. A member's statement mixed seven circles (solved)

**What went wrong.** Query 8 ("one member's full statement") filtered only `responsible_person_id = 9`, not a circle. Tarek Nabil is a member of seven circles in the 422-circle book, so the saved output listed round 1 seven times, mixed circles inside one running balance, and ended at **6,350 EGP** -- a number that belonged to no circle. The README and the query-results document quoted that figure.

**Why.** The comment said "filtering by id keeps same-named people apart" and stopped there: `person_id` was treated as the whole scope. The view `v_contribution_balance` has one row per contribution across every circle, and the window function had no `PARTITION BY circle_id`, so the running sum crossed circle boundaries.

**What we did.** Added `AND b.circle_id = 1` (Gam'eya El-Nour) to Q8, renamed the heading to say "circle 1", regenerated the Q8 block of `sql/outputs/queries_output.txt` with the same SQLite CLI output format, and updated every document that quoted 6,350 (README, `07-query-results.md`, and the new Circle 1 story). Tarek's true circle-1 statement ends at **3,090 EGP** after round 9. We then audited the other eleven queries for the same missing scope: only Q8 had it.

**What we learned.** A query is only as correct as its `WHERE` clause: a per-person report must name the circle too, or a window function silently merges unrelated ledgers.

---

## P12. Mermaid class diagrams showed a syntax error instead of a diagram (solved)

**What went wrong.** The rendered site pages showed "Syntax error in text" where class diagrams should be, while the same Mermaid blocks rendered on GitHub and the flowchart diagrams worked.

**Why.** The page script copied Mermaid source from `<pre class="mermaid">` with `innerHTML`. Mermaid HTML-escapes labels, so the class stereotype `<<interface>>` was parsed as HTML tags and lost before Mermaid saw it. A second issue made class diagrams too tall: the default renderer stretched them past the page and print area.

**What we did.** The page script now reads `textContent` and writes the rendered SVG with the right container sizing; `data-kind` separates flowcharts from class diagrams; CSS caps class diagrams at 500 px on screen and 420 px in print; the renderer config is tight. All six system-design diagrams, seven architecture diagrams, the E-R diagram and the data-dictionary ownership diagram render with no console errors.

**What we learned.** Never put code or diagram source through `innerHTML`: text content is data, HTML is markup. And test the rendered page, not only the diagram source syntax.
