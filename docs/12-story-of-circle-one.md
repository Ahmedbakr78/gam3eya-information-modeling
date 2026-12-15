# The Story of Circle 1

> Gam'eya El-Nour, told through its real rows: twelve people, thirteen memberships, twelve shares, two swaps, one dropout, three guarantees, nine opened rounds -- and every number is a row in the database.

This is the narrative behind the sample book. The other documents explain the *model*; this one follows **one real circle** from the seed ([`tools/generate_seed.py`](../tools/generate_seed.py)) from April to December 2026. Every table and diagram below can be reproduced with the saved SQL in [`sql/04_queries.sql`](../sql/04_queries.sql) and [`sql/outputs/queries_output.txt`](../sql/outputs/queries_output.txt), with `:as_of = 2026-12-09`.

---

## 1. The circle at a glance

| Fact | Value |
|------|-------|
| Circle | **Gam'eya El-Nour** (`circle_id = 1`) |
| Organizer | Sanaa Abdel-Rahman (`person_id = 13`) |
| Monthly contribution | 1,000 EGP per share |
| Late penalty | 10 EGP per late day |
| Started | 2026-04-01 |
| Status | active |
| Shares / memberships / people | 12 / 13 / 12 |
| Rounds opened | 9 (round 9 is **collecting** on the as-of date) |
| Rounds paid out | 8 x 12,000 EGP = 96,000 EGP |
| Collected for rounds 1-9 | 95,020 EGP in 98 payments |
| Penalties posted | 16 rows, 2,710 EGP; 150 EGP waived, 2,560 EGP charged |
| Guarantees in this circle | 3 (2 active, 1 called) |
| Organizer cash covered | **5,100 EGP** across rounds 4, 6, 7 and 8 |
| Outstanding on the as-of date | **15,540 EGP** |

The books add up: 12 shares x 9 rounds x 1,000 = **108,000 EGP** due; **95,020 EGP** paid; **2,560 EGP** in unwaived penalties; `108,000 - 95,020 + 2,560 = 15,540 EGP` outstanding -- the exact sum of the twelve membership balances.

## 2. Cast, shares and balances

Twelve shares, but thirteen memberships: Hana left after round 4 and Dina joined on 2026-08-01. Karim Fouad holds **two shares** (11 and 12), so he pays twice and takes two pots (rounds 5 and 12).

| Share | Holder | Membership | Rounds | Due | Paid | Penalties | Balance |
|------:|--------|-----------:|-------:|----:|-----:|----------:|--------:|
| 1 | Ahmed Abobakr | 1 | 9 | 9,000 | 9,000 | 0 | **0** |
| 2 | Mona El-Sayed | 2 | 9 | 9,000 | 9,000 | 0 | **0** |
| 3 | Khaled Hassan | 3 | 9 | 9,000 | 7,120 | 640 | **2,520** |
| 4 | Fatma Ibrahim | 4 | 9 | 9,000 | 8,000 | 20 | **1,020** |
| 5 | Youssef Adel | 5 | 9 | 9,000 | 7,000 | 600 | **2,600** |
| 6 | Nourhan Samir | 6 | 9 | 9,000 | 8,000 | 0 | **1,000** |
| 7 | Omar Farouk | 7 | 9 | 9,000 | 8,000 | 0 | **1,000** |
| 8 | Salma Mahdy | 8 | 9 | 9,000 | 9,000 | 0 | **0** |
| 9 | Tarek Nabil | 9 | 9 | 9,000 | 6,400 | 490 | **3,090** |
| 10 | Dina Rashad (from 2026-08-01) | 12 | 5 | 5,000 | 4,000 | 60 | **1,060** |
| 11 & 12 | Karim Fouad (two shares) | 11 | 18 | 18,000 | 16,000 | 370 | **2,370** |
| 10 | Hana Mostafa (dropped 2026-08-01) | 10 | 4 | 4,000 | 3,500 | 380 | **880** |
| | **Total** | | | **108,000** | **95,020** | **2,560** | **15,540** |

Karim's share 11 and share 12 are two shares under one membership: each round he owes 2,000, so his row is shown once (18 rounds of contribution for 9 opened rounds). The app and views group them under his name. Three members are fully paid after nine rounds: Ahmed, Mona and Salma.

## 3. The timeline

```mermaid
flowchart LR
    T0["2026-04-01<br/>Circle starts<br/>round 1 opens"] --> T1["2026-04-04<br/>Round 1 pot 12,000<br/>to Ahmed (share 1)"]
    T1 --> T2["2026-04-20<br/>Swap 1 logged<br/>turns 2 and 9 exchange"]
    T2 --> T3["2026-05-04<br/>Round 2 pot 12,000<br/>to Tarek (share 9)"]
    T3 --> T4["2026-07-15<br/>Swap 2 logged<br/>turns 5 and 11 exchange"]
    T4 --> T5["2026-08-01<br/>Hana drops out<br/>Dina takes share 10"]
    T5 --> T6["2026-08-04<br/>Round 5 pot 12,000<br/>to Karim (share 11)"]
    T6 --> T7["2026-09-01<br/>Hana's guarantee called<br/>Sanaa pays 500 for round 4"]
    T7 --> T8["2026-11-04<br/>Round 8 pot 12,000<br/>to Salma (share 8)"]
    T8 --> T9["2026-12-01<br/>Round 9 due -- collecting<br/>4 of 12 shares paid"]
    T9 --> T10["2027-01-01 .. 2027-03-01<br/>Rounds 10, 11, 12 scheduled"]
```

The as-of date is **2026-12-09**. Rounds 1-8 are closed and paid; round 9 is open and collecting; rounds 10-12 are scheduled. The pot dates follow a simple rule in the seed: rounds 1-8 were paid on the 4th of the following month (round 1 on April 4).

## 4. Two swaps changed the order

The original turn order was the share order: share 1 goes first, share 12 goes last. Two logged swaps changed who receives which round. A swap never rewrites history: it swaps the **current share** on two `turn` rows and keeps `original_share_id` for the audit.

```mermaid
flowchart LR
    subgraph SWAP1["Swap 1 -- 2026-04-20"]
        A2["Turn 2<br/>was share 2 (Mona)"] <-->|"exchange"| A9["Turn 9<br/>was share 9 (Tarek)"]
    end
    subgraph SWAP2["Swap 2 -- 2026-07-15"]
        B5["Turn 5<br/>was share 5 (Youssef)"] <-->|"exchange"| B11["Turn 11<br/>was share 11 (Karim)"]
    end
    SWAP1 --> R2["Round 2 pot goes to Tarek<br/>2026-05-04 · 12,000 EGP"]
    SWAP1 --> R9["Round 9 belongs to Mona<br/>due 2026-12-01"]
    SWAP2 --> R5["Round 5 pot goes to Karim<br/>2026-08-04 · 12,000 EGP"]
    SWAP2 --> R11["Round 11 belongs to Youssef<br/>due 2027-02-01"]
```

| Swap | Date | Turns | Reason recorded in `turn_swap.reason` | Effect on pots |
|------|------|-------|----------------------------------------|----------------|
| 1 | 2026-04-20 | 2 <-> 9 | "Mona and Tarek agreed to exchange turns." | Tarek took round 2 (2026-05-04); Mona takes round 9 (collecting) |
| 2 | 2026-07-15 | 5 <-> 11 | "Karim needed an earlier pot for a workshop; Youssef accepted the later turn." | Karim took round 5 (2026-08-04); Youssef takes round 11 (2027-02-01) |

### The turn order after both swaps (Query 3)

| Turn | Holder | Current share | Original share | Round | Due date | State |
|-----:|--------|--------------:|---------------:|------:|----------|-------|
| 1 | Ahmed Abobakr | 1 | 1 | 1 | 2026-04-01 | closed, pot paid 2026-04-04 |
| 2 | Tarek Nabil | 9 | 2 (Mona) | 2 | 2026-05-01 | closed, pot paid 2026-05-04 |
| 3 | Khaled Hassan | 3 | 3 | 3 | 2026-06-01 | closed, pot paid 2026-06-04 |
| 4 | Fatma Ibrahim | 4 | 4 | 4 | 2026-07-01 | closed, pot paid 2026-07-04 |
| 5 | Karim Fouad | 11 | 5 (Youssef) | 5 | 2026-08-01 | closed, pot paid 2026-08-04 |
| 6 | Nourhan Samir | 6 | 6 | 6 | 2026-09-01 | closed, pot paid 2026-09-04 |
| 7 | Omar Farouk | 7 | 7 | 7 | 2026-10-01 | closed, pot paid 2026-10-04 |
| 8 | Salma Mahdy | 8 | 8 | 8 | 2026-11-01 | closed, pot paid 2026-11-04 |
| 9 | Mona El-Sayed | 2 | 9 (Tarek) | 9 | 2026-12-01 | **collecting** |
| 10 | Dina Rashad | 10 | 10 (Hana) | 10 | 2027-01-01 | scheduled |
| 11 | Youssef Adel | 5 | 11 (Karim) | 11 | 2027-02-01 | scheduled |
| 12 | Karim Fouad | 12 | 12 | 12 | 2027-03-01 | scheduled |

Because the pot follows the turn's **current** share, a swap is the only mechanism that changes who gets a pot -- no payout row is ever edited. That property is what makes Query 3 and the "payout receiver = turn holder" check meaningful after 142 swaps in the whole book.

## 5. The dropout: Hana leaves, Dina takes share 10

On 2026-08-01, after round 4, Hana Mostafa left the circle. Dina Rashad joined the same day and took **share 10, its turn 10 and the remaining contributions** in one approved transfer (`transfer_id = 1`, approved by organizer Sanaa).

```mermaid
flowchart LR
    H["Hana Mostafa<br/>membership 10 (dropped)<br/>rounds 1-4"] -->|"share 10 transferred<br/>2026-08-01, approved by Sanaa"| D["Dina Rashad<br/>membership 12 (active)<br/>rounds 5-12 + turn 10"]
    H --> HB["Hana still owes 880 EGP<br/>due 4,000 · paid 3,500 · penalty 380"]
    H --> G["Guarantee 3 called<br/>Sanaa paid 500 for round 4<br/>on 2026-09-01"]
    D --> DB["Dina owes 1,060 EGP<br/>due 5,000 · paid 4,000 · penalty 60"]
    D --> DP["Dina inherits turn 10<br/>pot on 2027-01-01"]
```

The model stores the **round-and-share obligation** on `contribution.responsible_membership_id`:

- Rounds 1-4 stay with **Hana's membership 10**. Leaving does not erase a debt. She still owes 880 EGP (500 principal on round 4 plus 380 in penalties).
- Rounds 5-12 belong to **Dina's membership 12**. She has paid 4 of 5 opened rounds and owes 1,060 EGP (round 9's 1,000 plus 60 in penalties).
- The share's *current* holder is Dina, and so is turn 10. If someone queries "who owes round 3?", the answer is Hana, because the contribution row says so -- not because of the share's current holder.

This is Query 7's whole point: a transfer moves the future, not the past. The check "a share was transferred to a dropped member" returns 0 because Dina's membership is active.

## 6. Guarantees: three promises, one called

A guarantee names a guarantor person, a membership, and a period. When the guaranteed member misses a contribution, the guarantor can pay the contribution; the payment's method is `guarantor` and it links to the guarantee.

| Guarantee | Guarantor | Member | Status | Started | Note |
|----------:|-----------|--------|--------|---------|------|
| 1 | Mahmoud Aly | Khaled Hassan | active | 2026-04-01 | "Mahmoud stands behind Khaled." |
| 2 | Layla Kamal | Youssef Adel | active | 2026-04-01 | "Layla stands behind Youssef." |
| 3 | Sanaa Abdel-Rahman | Hana Mostafa | **called** | 2026-04-01 | "Sanaa stands behind Hana; called when Hana left owing money." |

All three guarantees were used during the nine opened rounds:

| Payment | Date | Guarantor | Covers | Amount | Round | Guarantee |
|--------:|------|-----------|--------|-------:|------:|-----------|
| 46 | 2026-09-01 | Sanaa Abdel-Rahman | Hana Mostafa | 500 | 4 | 3 (called) |
| 51 | 2026-08-15 | Mahmoud Aly | Khaled Hassan | 1,000 | 5 | 1 (active) |
| 77 | 2026-11-20 | Layla Kamal | Youssef Adel | 1,000 | 7 | 2 (active) |

```mermaid
sequenceDiagram
    autonumber
    participant H as Hana (membership 10)
    participant S as Sanaa (organizer and guarantor)
    participant DB as Database
    participant D as Dina (new holder of share 10)
    H->>DB: drops out on 2026-08-01, round 4 still unpaid
    Note over H,S: guarantee 3 is called
    S->>DB: payment 500 EGP for Hana's round 4 (method=guarantor, guarantee_id=3)
    DB-->>H: balance becomes 880 EGP: 500 principal + 380 penalty
    D->>DB: transfer of share 10, membership 12, joined 2026-08-01
    DB-->>D: rounds 5-12 and turn 10 now belong to Dina
    Note over DB: Query 6 shows the guarantee exposure, and Query 7 shows the trail
```

The called guarantee did not erase Hana's debt: Sanaa covered 500 of round 4, and Hana still owes the rest. That is deliberate: a guarantor reduces the loss; it does not make the ledger disappear.

## 7. Follow the money: pot funding per round

The pot is fixed at 12,000 EGP (12 shares x 1,000). The organizer pays the full pot even when the month's collections fall short. Query 5 shows the gap for every round.

```mermaid
xychart-beta
    title "Circle 1: collected vs pot by round (EGP)"
    x-axis ["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9"]
    y-axis "EGP" 0 --> 13000
    bar [12000, 12120, 12000, 11500, 12000, 11000, 11400, 9000, 4000]
    line [12000, 12000, 12000, 12000, 12000, 12000, 12000, 12000, 12000]
```

| Round | Due | Turn holder | Pot paid on | Pot | Collected | Penalties charged | Organizer cash |
|------:|-----|-------------|-------------|----:|----------:|------------------:|---------------:|
| 1 | 2026-04-01 | Ahmed Abobakr | 2026-04-04 | 12,000 | 12,000 | 0 | 0 |
| 2 | 2026-05-01 | Tarek Nabil | 2026-05-04 | 12,000 | 12,120 | 120 | +120 surplus |
| 3 | 2026-06-01 | Khaled Hassan | 2026-06-04 | 12,000 | 12,000 | 130 | 0 |
| 4 | 2026-07-01 | Fatma Ibrahim | 2026-07-04 | 12,000 | 11,500 | 370 | **-500** |
| 5 | 2026-08-01 | Karim Fouad | 2026-08-04 | 12,000 | 12,000 | 140 | 0 |
| 6 | 2026-09-01 | Nourhan Samir | 2026-09-04 | 12,000 | 11,000 | 320 | **-1,000** |
| 7 | 2026-10-01 | Omar Farouk | 2026-10-04 | 12,000 | 11,400 | 490 | **-600** |
| 8 | 2026-11-01 | Salma Mahdy | 2026-11-04 | 12,000 | 9,000 | 990 | **-3,000** |
| 9 | 2026-12-01 | Mona El-Sayed | not yet | 12,000 | 4,000 | 0 | **-8,000 so far** |
| 10-12 | 2027-01-01 .. 2027-03-01 | Dina, Youssef, Karim | -- | 12,000 each | 0 | 0 | scheduled |

**Close read of the table:**

- Four closed rounds were short of the 12,000 pot: rounds 4, 6, 7 and 8. The organizer covered **500 + 1,000 + 600 + 3,000 = 5,100 EGP**. This is invisible in a notebook that only writes "pot paid".
- Penalties are a separate stream. Closed rounds 1-8 charged **2,560 EGP** (round 9 has none yet); 150 EGP was waived, so 16 penalty rows exist in total for 2,710 EGP.
- Round 2 collected 12,120: Khaled paid 1,000 + 120 penalty in two payments (2026-05-13 and 2026-05-17), the only two-payment contribution besides Fatma's round 6 (600 + 400).
- **Nourhan's waiver:** round 2, 150 EGP, reason "First offence; waived by the organizer after Nourhan paid immediately." The row stays in the table with `waived = 1` and a reason; nothing is deleted.
- **How collected is counted:** `v_pot_round.collected` sums every payment linked to the round's contributions, including late payments and guarantor payments posted after the payout date (for example, Sanaa's 500 EGP for Hana's round 4 on 2026-09-01). The shortfall column therefore compares the pot with total money collected on that round's contributions by the as-of date, which is the definition Query 5 uses.

## 8. One member's statement: Tarek Nabil (Query 8)

Tarek holds share 9. Thanks to swap 1 he received the **round 2 pot of 12,000 EGP on 2026-05-04** -- early in the cycle. Six months later he is the member with the largest balance in the circle. Query 8 is his round-by-round statement for **circle 1**:

| Round | Due date | Due | Paid | Penalties | Balance after round | Running balance | Payments | Penalty note |
|------:|----------|----:|-----:|----------:|--------------------:|----------------:|----------|--------------|
| 1 | 2026-04-01 | 1,000 | 1,000 | 0 | 0 | 0 | 2026-04-01, 1,000 | -- |
| 2 | 2026-05-01 | 1,000 | 1,000 | 0 | 0 | 0 | 2026-04-29, 1,000 | -- |
| 3 | 2026-06-01 | 1,000 | 1,000 | 0 | 0 | 0 | 2026-05-30, 1,000 | -- |
| 4 | 2026-07-01 | 1,000 | 1,000 | 0 | 0 | 0 | 2026-06-29, 1,000 | -- |
| 5 | 2026-08-01 | 1,000 | 1,000 | 0 | 0 | 0 | 2026-07-30, 1,000 | -- |
| 6 | 2026-09-01 | 1,000 | 1,000 | 0 | 0 | 0 | 2026-08-30, 1,000 | -- |
| 7 | 2026-10-01 | 1,000 | 400 | 190 | 790 | 790 | 2026-10-20, 400 | Late payment (19 days) |
| 8 | 2026-11-01 | 1,000 | 0 | 300 | 1,300 | 2,090 | -- | Round closed unpaid (30 days) |
| 9 | 2026-12-01 | 1,000 | 0 | 0 | 1,000 | **3,090** | -- | -- |

How to read it:

- Rounds 1-6: paid early or on time, balance stays 0. Tarek paid each round a day or two **before** the due date.
- Round 7: he paid 400 on 2026-10-20, 19 days late; the penalty is 10 x 19 = 190, and 600 of the contribution is still unpaid. Balance after round 7: 600 + 190 = **790**.
- Round 8: still unpaid when the round closed, 30 days late -> penalty 300; balance grows to 790 + 1,000 + 300 = **2,090**.
- Round 9: 1,000 due on 2026-12-01, not paid by the as-of date; balance **3,090**.
- Net position: Tarek received 12,000 and has paid 6,400 in contributions plus 490 in penalties -> `12,000 + 6,400 - 9,490 =` **8,910 EGP** in his favour -- even though he still owes 3,090. This is exactly why Query 1 exists: **taking the pot is not the same as being square.**

**The bug this statement exposed (P11).** The first version of Query 8 filtered only on `responsible_person_id = 9`, not on a circle. Tarek is a member of seven circles in the 422-circle book, so the statement merged rounds from seven circles, repeated round numbers and summed running balances across them -- ending at a meaningless **6,350**. Adding `AND b.circle_id = 1` gives the nine rows above and the true 3,090 EGP balance. It is logged as P11 in [`06-problems-faced.md`](06-problems-faced.md): a query that looks right on one person can silently mix scopes.

## 9. Today: round 9 in progress (Query 12)

The as-of date is 2026-12-09. Round 9 was due on 2026-12-01 and is still collecting: **4 of 12 shares paid (4,000 of 12,000 EGP)**, 8 overdue. The round 9 pot belongs to **Mona El-Sayed** via swap 1.

| State | Shares | Members |
|-------|-------:|---------|
| **PAID** (4) | 1, 2, 8, 12 | Ahmed Abobakr, Mona El-Sayed, Salma Mahdy, Karim Fouad (share 12) |
| **OVERDUE** (8) | 3, 4, 5, 6, 7, 9, 10, 11 | Khaled Hassan, Fatma Ibrahim, Youssef Adel, Nourhan Samir, Omar Farouk, Tarek Nabil, Dina Rashad, Karim Fouad (share 11) |

Who is exposed right now? The 15,540 EGP outstanding is spread across nine memberships: Tarek 3,090, Youssef 2,600, Khaled 2,520, Karim 2,370, Dina 1,060, Fatma 1,020, Nourhan 1,000, Omar 1,000 and Hana 880. Three members (Ahmed, Mona, Salma) are square. If every overdue share pays before the next round opens, round 9 collects its full 12,000 and the organizer covers nothing this month.

## 10. What the story proves about the model

| Story event | Rule it exercises | Where it is enforced or proved |
|-------------|-------------------|-------------------------------|
| Swap 2 (Karim needs an early pot) | History is kept; the pot follows the current turn share | `turn.original_share_id`, `turn.current_share_id`, 142 swap rows; Query 3 |
| Hana leaves after round 4 | A transfer moves the future, not the past | `contribution.responsible_membership_id`; Query 7; check "a share was transferred to a dropped member" |
| Dina takes share 10 and turn 10 | One current holder per share; one turn per share | `share.current_membership_id`, `UNIQUE (circle_id, share_no)`, "two turns point at the same share" check |
| Hana's guarantee is called | A guarantee links a guarantor to a membership; payment records the guarantee | `guarantee` (status = called), `payment.guarantee_id`, `payment.method = 'guarantor'`; Query 6 |
| Organizer covers 5,100 EGP | The pot is paid in full even when collections fall short | `payout.amount = round.pot_amount` trigger; Query 5 (`shortfall_vs_pot`) |
| Tarek pays 400 late in round 7 | Penalties accrue per late day, on principal only | `penalty` rows, `trg_penalty_*`, Query 10; balance view keeps penalty separate |
| Nourhan's 150 EGP penalty is waived | Nothing is deleted; a waiver keeps the row and a reason | `penalty.waived = 1`, `penalty.reason`; Query 10 |
| Karim holds shares 11 and 12 | A person is not a share; memberships and shares are separate | `membership` 1:N `share`, `contribution` per share; Query 9 |
| Round 9 is half collected | "Current" is a parameter, not a hard-coded assumption | `:as_of = 2026-12-09`; round 9 status = collecting; Query 12 |
| Tarek took the pot and still owes | Receiving a pot and paying contributions are different facts | `payout` vs `contribution`/`payment`; Query 1; Q8 statement |

Ten integrity checks in Query 11 return **0 violations** on this book, including after the swaps, the transfer, the waived penalty and the three guarantee payments.

## 11. Reproduce every number

```bash
# rebuild the database from the deterministic seed
./tools/run_all.sh

# the twelve proof queries, including Q3, Q5, Q7, Q8 and Q12
sqlite3 gam3eya.db < sql/04_queries.sql

# one circle, one statement (the fixed Q8 query)
sqlite3 -header -column gam3eya.db "
  SELECT b.round_no, b.due_date, b.amount_due, b.amount_paid, b.penalty_total, b.balance,
         SUM(b.balance) OVER (ORDER BY b.round_no) AS running_balance
  FROM v_contribution_balance b
  WHERE b.responsible_person_id = 9 AND b.circle_id = 1
  ORDER BY b.round_no;"
```

In the browser, open the [ledger app](../site/app.html): the **Members** view shows these twelve balances, **Rounds & turns** shows the swap log and live order, **Guarantees** shows the called guarantee, **Statements** reproduces Tarek's ledger with the running total, and **Proofs** runs Q1-Q4 plus the ten checks against the same schema.

---

**Related documents:** [Query results](07-query-results.md) · [Problems faced](06-problems-faced.md) · [Data dictionary](11-data-dictionary.md) · [System design](10-system-design.md) · [Solution document](01-solution-document.md) · [Defense guide](09-defense-guide.md)
