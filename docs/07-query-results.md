# Query Results -- what the database proves

> Full SQL: [`sql/04_queries.sql`](../sql/04_queries.sql) · Complete saved output, labelled by query (20,943 lines): [`sql/outputs/queries_output.txt`](../sql/outputs/queries_output.txt)
> Reporting date: **2026-12-09** (the `:as_of` parameter). Sample book: **102,459 rows, 422 circles, 2,010 people, 3,800 shares**.

## 1. The twelve queries at a glance

| # | Query | Required? | What it answers | Headline from the book |
|---|-------|-----------|-----------------|------------------------|
| Q1 | Pot received but not fully paid | **yes** | Which members took money and still owe? | **3,195 member-circle pairs**, **2,700,350 EGP** still owed by pot receivers; Zeinab Amr Naguib and Nourhan Rizk top it at 7,390 and 7,200 |
| Q2 | Total owed per member per circle | **yes** | The full balance sheet. | 3,878 memberships; **2,767,005 EGP** outstanding in total; Karim still owes 2,370 in circle 1 |
| Q3 | Turn order after all swaps | **yes** | Who goes when now, vs the agreed order? | 142 swaps in the book; in circle 1 Tarek goes 2nd and Mona 9th |
| Q4 | Late payments per member | **yes** | Who pays late and who is overdue? | **3,391 member-circle rows** (1,864 people) with late/overdue items: 5,753 late payments + 2,171 currently overdue; Khaled is still 4 late + 2 overdue |
| Q5 | Is the pot funded? | extra | Did collection cover the pot each month? | In circle 1, rounds 4, 6, 7 and 8 were short: the organizer covered **5,100 EGP** |
| Q6 | Guarantor exposure | extra | Who guarantees whom and what is it worth? | 144 guarantees; guarantors already paid 32,600 EGP; Sanaa's called guarantee still exposes 880 |
| Q7 | Dropout / replacement trail | extra | What did the leaver keep and the replacement take? | 105 transfers; in circle 1 Hana kept 4 rounds of arrears and Dina took 5 future rounds |
| Q8 | One member's statement (circle 1) | extra | A full ledger for Tarek in Gam'eya El-Nour. | Pot in round 2; running balance ends at 3,090 EGP after 9 rounds |
| Q9 | Members with more than one share | extra | Who holds multiple shares? | 27 members; Karim holds shares 11 and 12 (24,000 EGP of pot value) |
| Q10 | Penalty ledger + accrual | extra | Posted, waived and accruing penalties. | 7,886 penalties in total, **819 waived** |
| Q11 | Integrity checks | extra | Is the data internally consistent? | **All ten checks: 0 violations** |
| Q12 | Current round (9) collection | extra | Who paid this month in circle 1? | 4 of 12 shares paid (4,000 of 12,000); 8 overdue |

## 2. What we learn from the answers

1. **Receiving the pot is not the same as being square.** 3,195 member-circle pairs took a pot and still owe 2,700,350 EGP in total. Tarek (circle 1) is the example the documents follow: pot in round 2, still 3,090 short after round 9.
2. **Organizers silently finance their circles.** In the four already-paid rounds of circle 1 the collection was below the 12,000 pot, and the organizer paid the difference: 5,100 EGP. Round 9 is currently 8,000 short. A fair book must make this visible.
3. **The same person can be late in two different ways.** Khaled has 4 rounds paid late and 2 still overdue. A single "late" count hides the difference between *was late* and *is late*.
4. **Guarantees work but leave exposure.** Guarantors have paid 32,600 EGP across the book; Sanaa's guarantee for Hana was called and Hana still owes 880.
5. **A transfer moves the future, not the past.** Hana keeps her 4 already-opened rounds while Dina takes the 5 remaining ones. This is the strongest argument for `responsible_membership_id`.
6. **The model is internally consistent.** All ten integrity checks return 0, including "payout receiver is the round's turn holder", even after 142 swaps and 105 transfers.

## 3. Excerpts from the saved output

Penalties count towards what a member owes: 1,546 of the 3,195 Q1 rows owe only penalties (their contributions are fully paid), and only one seeded payment settles a penalty.

**Q1 -- pot received but still owing (top rows of 3,195):**

```text
            member                          circle              pot_received   charged     paid     still_owed  net_position
-------------------------------  -----------------------------  ------------  ---------  ---------  ----------  ------------
Zeinab Amr Naguib                Gam'eya El-Thiqa 15            12,000.00     13,390.00  6,000.00   7,390.00    4,610.00
Nourhan Rizk                     Gam'eya El-Falah 10            15,000.00     16,200.00  9,000.00   7,200.00    7,800.00
Mahmoud Rashad                   Gam'eya El-Thiqa 9             12,000.00     13,020.00  7,500.00   5,520.00    6,480.00
Shaimaa Osman Abdel-Rahman       Gam'eya El-Kheir El-Gedida 4   18,000.00     19,000.00  13,500.00  5,500.00    12,500.00
Aya Mohamed El-Masry             Gam'eya El-Kheir El-Gedida 16  18,000.00     18,990.00  13,500.00  5,490.00    12,510.00
Rania Kamal                      Gam'eya El-Kheir El-Gedida 15  18,000.00     18,975.00  13,500.00  5,475.00    12,525.00
```

**Q8 -- Tarek's statement in circle 1 (9 rounds):**

```text
round  due_date    due       paid      penalties  balance_after  running_balance  payments          penalty_notes
-----  ----------  --------  --------  ---------  -------------  ---------------  ----------------  -----------------------------
1      2026-04-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-04-01 1,000  -
2      2026-05-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-04-29 1,000  -
3      2026-06-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-05-30 1,000  -
4      2026-07-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-06-29 1,000  -
5      2026-08-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-07-30 1,000  -
6      2026-09-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-08-30 1,000  -
7      2026-10-01  1,000.00  400.00    190.00     790.00         790.00           2026-10-20 400    Late payment (19 days)
8      2026-11-01  1,000.00  0.00      300.00     1,300.00       2,090.00         -                 Round closed unpaid (30 days)
9      2026-12-01  1,000.00  0.00      0.00       1,000.00       3,090.00         -                 -
```

Taking the round 2 pot (12,000 EGP on 2026-05-04) did not keep Tarek square: six on-time rounds, then a 400 partial payment in round 7, a closed unpaid round 8 and an open round 9 leave him 3,090 EGP behind. The first version of the query filtered only on `person_id` and merged all seven of Tarek's circles; the circle filter is the fix logged as P11.

**Q11 -- integrity checks (all must be zero):**

```text
                      check_name                         violations
-------------------------------------------------------  ----------
payout receiver is not the round's turn holder                    0
contribution share and round in different circles                 0
payment exceeds amount due plus unwaived penalties                0
duplicate share numbers in a circle                               0
a member holds a share but no membership in that circle           0
round paid out more than once                                     0
two turns point at the same share                                 0
a payment names a penalty of another contribution                 0
a share was transferred to a dropped member                       0
a person guarantees their own membership                          0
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
