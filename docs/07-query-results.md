# Query Results -- what the database proves

> Full SQL: [`sql/04_queries.sql`](../sql/04_queries.sql) · Complete saved output (4,496 lines): [`sql/outputs/queries_output.txt`](../sql/outputs/queries_output.txt)
> Reporting date: **2026-12-09** (the `:as_of` parameter). Sample book: **23,887 rows, 102 circles, 490 people, 920 shares**.

## 1. The twelve queries at a glance

| # | Query | Required? | What it answers | Headline from the book |
|---|-------|-----------|-----------------|------------------------|
| Q1 | Pot received but not fully paid | **yes** | Which members took money and still owe? | **751 members**, **495,805 EGP** still owed by pot receivers; Ali Ibrahim and Shaimaa Rizk top it at 4,735 and 4,610 |
| Q2 | Total owed per member per circle | **yes** | The full balance sheet. | 937 memberships; **520,640 EGP** outstanding in total; Karim still owes 2,070 in circle 1 |
| Q3 | Turn order after all swaps | **yes** | Who goes when now, vs the agreed order? | 35 swaps in the book; in circle 1 Tarek goes 2nd and Mona 9th |
| Q4 | Late payments per member | **yes** | Who pays late and who is overdue? | **450 members** with late/overdue items: 1,291 late payments + 537 currently overdue; Khaled is still 4 late + 2 overdue |
| Q5 | Is the pot funded? | extra | Did collection cover the pot each month? | In circle 1, rounds 4, 6, 7 and 8 were short: the organizer covered **5,100 EGP** |
| Q6 | Guarantor exposure | extra | Who guarantees whom and what is it worth? | 38 guarantees; guarantors already paid 12,000 EGP; Sanaa's called guarantee still exposes 880 |
| Q7 | Dropout / replacement trail | extra | What did the leaver keep and the replacement take? | 25 transfers; in circle 1 Hana kept 4 rounds of arrears and Dina took 5 future rounds |
| Q8 | One member's statement | extra | A full ledger for Tarek. | Running balance ends at 2,790 EGP after 9 rounds |
| Q9 | Members with more than one share | extra | Who holds multiple shares? | 8 members; Karim holds shares 11 and 12 (24,000 EGP of pot value) |
| Q10 | Penalty ledger + accrual | extra | Posted, waived and accruing penalties. | 1,293 penalties posted, **184 waived** |
| Q11 | Integrity checks | extra | Is the data internally consistent? | **All six checks: 0 violations** |
| Q12 | Current round (9) collection | extra | Who paid this month in circle 1? | 4 of 12 shares paid (4,000 of 12,000); 8 overdue |

## 2. What we learn from the answers

1. **Receiving the pot is not the same as being square.** 751 member-circle pairs took a pot and still owe 495,805 EGP in total. Tarek (circle 1) is the example the documents follow: pot in round 2, still 2,790 short after round 9.
2. **Organizers silently finance their circles.** In the four already-paid rounds of circle 1 the collection was below the 12,000 pot, and the organizer paid the difference: 5,100 EGP. Round 9 is currently 8,000 short. A fair book must make this visible.
3. **The same person can be late in two different ways.** Khaled has 4 rounds paid late and 2 still overdue. A single "late" count hides the difference between *was late* and *is late*.
4. **Guarantees work but leave exposure.** Guarantors have paid 12,000 EGP across the book; Sanaa's guarantee for Hana was called and Hana still owes 880.
5. **A transfer moves the future, not the past.** Hana keeps her 4 already-opened rounds while Dina takes the 5 remaining ones. This is the strongest argument for `responsible_membership_id`.
6. **The model is internally consistent.** All six integrity checks return 0, including "payout receiver is the round's turn holder", even after 35 swaps and 25 transfers.

## 3. Excerpts from the saved output

**Q1 -- pot received but still owing (top rows of 751):**

```text
       member                    circle             pot_received  still_owed  net_position
--------------------  ----------------------------  ------------  ----------  ------------
Ali Ibrahim           Gam'eya El-Kheir El-Gedida 2  18,000.00     4,735.00    13,265.00
Shaimaa Rizk          Gam'eya El-Kheir El-Gedida 4  18,000.00     4,610.00    13,390.00
Doaa Khalil           Gam'eya El-Thiqa 2            12,000.00     3,435.00    8,565.00
Amira Zaki            Gam'eya El-Falah 4            15,000.00     3,375.00    11,625.00
Tarek Nabil           Gam'eya El-Nour              12,000.00     2,790.00    9,210.00
Khaled Hassan         Gam'eya El-Nour              12,000.00     2,340.00    9,660.00
```

**Q11 -- integrity checks (all must be zero):**

```text
                      check_name                         violations
-------------------------------------------------------  ----------
payout receiver is not the round's turn holder                    0
contribution share and round in different circles                 0
payment exceeds contribution amount                               0
duplicate share numbers in a circle                               0
a member holds a share but no membership in that circle           0
round paid out more than once                                     0
```

**Q12 -- circle 1, round 9:**

```text
   member      share_no   due_date     due       paid    penalties  balance    state
-------------  --------  ----------  --------  --------  ---------  --------  -------
Dina Rashad          10  2026-12-01  1,000.00  0.00      0.00       1,000.00  OVERDUE
Fatma Ibrahim         4  2026-12-01  1,000.00  0.00      0.00       1,000.00  OVERDUE
Karim Fouad          11  2026-12-01  1,000.00  0.00      0.00       1,000.00  OVERDUE
Khaled Hassan         3  2026-12-01  1,000.00  0.00      0.00       1,000.00  OVERDUE
Nourhan Samir         6  2026-12-01  1,000.00  0.00      0.00       1,000.00  OVERDUE
Omar Farouk           7  2026-12-01  1,000.00  0.00      0.00       1,000.00  OVERDUE
Tarek Nabil           9  2026-12-01  1,000.00  0.00      0.00       1,000.00  OVERDUE
Youssef Adel          5  2026-12-01  1,000.00  0.00      0.00       1,000.00  OVERDUE
Ahmed Abobakr         1  2026-12-01  1,000.00  1,000.00  0.00       0.00      PAID
Karim Fouad          12  2026-12-01  1,000.00  1,000.00  0.00       0.00      PAID
Mona El-Sayed         2  2026-12-01  1,000.00  1,000.00  0.00       0.00      PAID
Salma Mahdy           8  2026-12-01  1,000.00  1,000.00  0.00       0.00      PAID
```

The complete output of all twelve queries is in [`sql/outputs/queries_output.txt`](../sql/outputs/queries_output.txt). The app's **Proofs** tab runs Q1-Q4 against the SQLite database inside the browser.
