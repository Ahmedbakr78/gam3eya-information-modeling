# Query Results -- what the database proves

> Full SQL: [`sql/04_queries.sql`](../sql/04_queries.sql) · Raw saved output: [`sql/outputs/queries_output.txt`](../sql/outputs/queries_output.txt)
> Reporting date: **2026-12-09** (the `:as_of` parameter).

## 1. The twelve queries at a glance

| # | Query | Required? | What it answers | Headline from our data |
|---|-------|-----------|-----------------|------------------------|
| Q1 | Pot received but not fully paid | **yes** | Which members took money and still owe? | 7 members, **10,250 EGP** still owed by pot receivers; Tarek is worst (2,790) |
| Q2 | Total owed per member per circle | **yes** | The full balance sheet. | 18 memberships listed, including zero balances; Karim owes most in total (2,070 across 2 shares) |
| Q3 | Turn order after all swaps | **yes** | Who goes when now, vs the agreed order? | 2 swaps: turn 2 is now Tarek (was Mona), turn 9 Mona, turn 5 Karim, turn 11 Youssef |
| Q4 | Late payments per member | **yes** | Who pays late and who is overdue? | 10 members with late/overdue items; Khaled: 4 late-but-paid + 2 overdue, worst 99 days |
| Q5 | Is the pot funded? | extra | Did collection cover the pot each month? | Rounds 4, 6, 7 and 8 were short: organizer covered **5,100 EGP** |
| Q6 | Guarantor exposure | extra | Who guarantees whom and what is it worth? | 4 guarantees; guarantors already paid 2,500 EGP; Sanaa's called guarantee still exposes 880 |
| Q7 | Dropout / replacement trail | extra | What did the leaver keep and the replacement take? | Hana kept 4 rounds of arrears, Dina took 5 future rounds |
| Q8 | One member's statement | extra | A full ledger for Tarek. | Running balance ends at 2,790 EGP after 9 rounds |
| Q9 | Members with more than one share | extra | Who holds multiple shares? | Karim: shares 11 and 12, 24,000 EGP of pot value |
| Q10 | Penalty ledger + accrual | extra | Posted, waived and accruing penalties. | 13 posted (1 waived); every current-round defaulter accrues 80 EGP |
| Q11 | Integrity checks | extra | Is the data internally consistent? | **All six checks: 0 violations** |
| Q12 | Current round (9) collection | extra | Who paid this month? | 4 of 12 shares paid (4,000 of 12,000); 8 overdue |

## 2. What we learn from the answers

1. **Receiving the pot is not the same as being square.** Tarek took the round-2 pot (12,000) and still owes 2,790 across rounds 7-9; Khaled, Karim, Fatma, Nourhan, Omar and Mahmoud are in the same position. A notebook that only records "got the pot" hides this completely.
2. **The organizer is silently financing the circle.** In four already-paid rounds the collection was below the 12,000 pot, and she paid the difference: 5,100 EGP. Round 9 is currently 8,000 short. This is exactly the kind of fact a fair book must make visible.
3. **The same person can be late in two different ways.** Khaled has 4 rounds that were paid late and 2 that are still overdue. A single "late" count would hide the difference between *was late* and *is late*.
4. **Guarantees work but leave exposure.** Guarantors have paid 2,500 EGP; Sanaa's guarantee for Hana was *called* and Hana still owes 880.
5. **A transfer moves the future, not the past.** Query 7 shows Hana keeping her 4 already-opened rounds while Dina takes the 5 remaining ones. This is the strongest argument for the `responsible_membership_id` design.
6. **The model is internally consistent.** All six integrity checks return 0, including "payout receiver is the round's turn holder", even after two swaps and one transfer.

## 3. Saved console output

The output below is produced by `tools/run_all.sh` and stored verbatim in `sql/outputs/queries_output.txt`.
Queries appear in the order Q1 ... Q12 (Q10 has two result sets).

```text
   member          circle       pot_received  still_owed  net_position
-------------  ---------------  ------------  ----------  ------------
Tarek Nabil    Gam'eya El-Nour  12,000.00     2,790.00    9,210.00
Khaled Hassan  Gam'eya El-Nour  12,000.00     2,340.00    9,660.00
Karim Fouad    Gam'eya El-Nour  12,000.00     2,070.00    9,930.00
Fatma Ibrahim  Gam'eya El-Nour  12,000.00     1,020.00    10,980.00
Nourhan Samir  Gam'eya El-Nour  12,000.00     1,000.00    11,000.00
Omar Farouk    Gam'eya El-Nour  12,000.00     1,000.00    11,000.00
Mahmoud Aly    Gam'eya El-Amal  3,000.00      30.00       2,970.00
    circle             member         status    total_due  total_paid  penalties  total_owed
---------------  ------------------  ---------  ---------  ----------  ---------  ----------
Gam'eya El-Amal  Mahmoud Aly         completed  3,000.00   3,000.00    30.00      30.00
Gam'eya El-Amal  Ahmed Abobakr       completed  3,000.00   3,000.00    0.00       0.00
Gam'eya El-Amal  Dina Rashad         completed  3,000.00   3,000.00    0.00       0.00
Gam'eya El-Amal  Layla Kamal         completed  3,000.00   3,000.00    0.00       0.00
Gam'eya El-Amal  Omar Farouk         completed  3,000.00   3,000.00    0.00       0.00
Gam'eya El-Amal  Sanaa Abdel-Rahman  completed  3,000.00   3,000.00    0.00       0.00
Gam'eya El-Nour  Tarek Nabil         active     9,000.00   6,400.00    190.00     2,790.00
Gam'eya El-Nour  Khaled Hassan       active     9,000.00   7,000.00    340.00     2,340.00
Gam'eya El-Nour  Youssef Adel        active     9,000.00   7,000.00    300.00     2,300.00
Gam'eya El-Nour  Karim Fouad         active     18,000.00  16,000.00   70.00      2,070.00
Gam'eya El-Nour  Dina Rashad         active     5,000.00   4,000.00    60.00      1,060.00
Gam'eya El-Nour  Fatma Ibrahim       active     9,000.00   8,000.00    20.00      1,020.00
Gam'eya El-Nour  Nourhan Samir       active     9,000.00   8,000.00    0.00       1,000.00
Gam'eya El-Nour  Omar Farouk         active     9,000.00   8,000.00    0.00       1,000.00
Gam'eya El-Nour  Hana Mostafa        dropped    4,000.00   3,500.00    380.00     880.00
Gam'eya El-Nour  Ahmed Abobakr       active     9,000.00   9,000.00    0.00       0.00
Gam'eya El-Nour  Mona El-Sayed       active     9,000.00   9,000.00    0.00       0.00
Gam'eya El-Nour  Salma Mahdy         active     9,000.00   9,000.00    0.00       0.00
turn  share_now  current_holder  share_agreed  original_holder  times_swapped
----  ---------  --------------  ------------  ---------------  -------------
   1          1  Ahmed Abobakr              1  Ahmed Abobakr                0
   2          9  Tarek Nabil                2  Mona El-Sayed                1
   3          3  Khaled Hassan              3  Khaled Hassan                0
   4          4  Fatma Ibrahim              4  Fatma Ibrahim                0
   5         11  Karim Fouad                5  Youssef Adel                 1
   6          6  Nourhan Samir              6  Nourhan Samir                0
   7          7  Omar Farouk                7  Omar Farouk                  0
   8          8  Salma Mahdy                8  Salma Mahdy                  0
   9          2  Mona El-Sayed              9  Tarek Nabil                  1
  10         10  Dina Rashad               10  Hana Mostafa                 0
  11          5  Youssef Adel              11  Karim Fouad                  1
  12         12  Karim Fouad               12  Karim Fouad                  0
   member          circle       late_but_paid  overdue_now  worst_days_late  amount_in_late_items  penalties
-------------  ---------------  -------------  -----------  ---------------  --------------------  ---------
Tarek Nabil    Gam'eya El-Nour              0            3               69  2,790.00              190.00
Khaled Hassan  Gam'eya El-Nour              4            2               99  2,340.00              340.00
Karim Fouad    Gam'eya El-Nour              1            2               38  2,070.00              70.00
Youssef Adel   Gam'eya El-Nour              1            2               50  2,300.00              300.00
Dina Rashad    Gam'eya El-Nour              1            1                8  1,060.00              60.00
Fatma Ibrahim  Gam'eya El-Nour              1            1                8  1,020.00              20.00
Hana Mostafa   Gam'eya El-Nour              1            1              161  880.00                380.00
Nourhan Samir  Gam'eya El-Nour              1            1               15  1,000.00              0.00
Omar Farouk    Gam'eya El-Nour              0            1                8  1,000.00              0.00
Mahmoud Aly    Gam'eya El-Amal              1            0                6  30.00                 30.00
round   due_date    pot_due   collected  penalty_charges  pot_paid   cash_balance  shortfall_vs_pot
-----  ----------  ---------  ---------  ---------------  ---------  ------------  ----------------
    1  2026-04-01  12,000.00  12,000.00  0.00             12,000.00  0.00          0.00
    2  2026-05-01  12,000.00  12,000.00  120.00           12,000.00  0.00          0.00
    3  2026-06-01  12,000.00  12,000.00  130.00           12,000.00  0.00          0.00
    4  2026-07-01  12,000.00  11,500.00  370.00           12,000.00  -500.00       500.00
    5  2026-08-01  12,000.00  12,000.00  140.00           12,000.00  0.00          0.00
    6  2026-09-01  12,000.00  11,000.00  20.00            12,000.00  -1,000.00     1,000.00
    7  2026-10-01  12,000.00  11,400.00  490.00           12,000.00  -600.00       600.00
    8  2026-11-01  12,000.00  9,000.00   90.00            12,000.00  -3,000.00     3,000.00
    9  2026-12-01  12,000.00  4,000.00   0.00             0.00       4,000.00      8,000.00
   10  2027-01-01  12,000.00  0.00       0.00             0.00       0.00          12,000.00
   11  2027-02-01  12,000.00  0.00       0.00             0.00       0.00          12,000.00
   12  2027-03-01  12,000.00  0.00       0.00             0.00       0.00          12,000.00
    guarantor       guaranteed_member       circle        status   started_on   ended_on   member_still_owes  guarantor_paid
------------------  ------------------  ---------------  --------  ----------  ----------  -----------------  --------------
Mahmoud Aly         Khaled Hassan       Gam'eya El-Nour  active    2026-04-01  -           2,340.00           1,000.00
Layla Kamal         Youssef Adel        Gam'eya El-Nour  active    2026-04-01  -           2,300.00           1,000.00
Sanaa Abdel-Rahman  Hana Mostafa        Gam'eya El-Nour  called    2026-04-01  -           880.00             500.00
Mahmoud Aly         Sanaa Abdel-Rahman  Gam'eya El-Amal  released  2025-02-01  2025-08-01  0.00               0.00
transfer_id      circle       share_no  leaving_member  replacement  transferred_on  rounds_kept_by_leaver  rounds_taken_by_replacement                                                reason
-----------  ---------------  --------  --------------  -----------  --------------  ---------------------  ---------------------------  ---------------------------------------------------------------------------------------------------
          1  Gam'eya El-Nour        10  Hana Mostafa    Dina Rashad  2026-08-01                          4                            5  Hana left the circle after round 4; Dina takes the share, its turn and the remaining contributions.
round   due_date     due       paid    penalties  balance_after  running_balance      payments          penalty_notes
-----  ----------  --------  --------  ---------  -------------  ---------------  ----------------  ----------------------
    1  2026-04-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-03-30 1,000  -
    2  2026-05-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-04-29 1,000  -
    3  2026-06-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-05-30 1,000  -
    4  2026-07-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-06-29 1,000  -
    5  2026-08-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-07-30 1,000  -
    6  2026-09-01  1,000.00  1,000.00  0.00       0.00           0.00             2026-08-30 1,000  -
    7  2026-10-01  1,000.00  400.00    190.00     790.00         790.00           2026-10-20 400    Late payment (19 days)
    8  2026-11-01  1,000.00  0.00      0.00       1,000.00       1,790.00         -                 -
    9  2026-12-01  1,000.00  0.00      0.00       1,000.00       2,790.00         -                 -
  member         circle       shares_held  share_numbers  pot_value_held
-----------  ---------------  -----------  -------------  --------------
Karim Fouad  Gam'eya El-Nour            2  11, 12         24,000.00
penalty_id     member          circle       round  penalty  imposed_on  state           reason                                      waived_reason
----------  -------------  ---------------  -----  -------  ----------  ------  ----------------------  ----------------------------------------------------------------------
         1  Khaled Hassan  Gam'eya El-Nour      2  120.00   2026-05-13  posted  Late payment (12 days)  -
         2  Nourhan Samir  Gam'eya El-Nour      2  150.00   2026-05-16  WAIVED  Late payment (15 days)  First offence; waived by the organizer after Nourhan paid immediately.
         3  Khaled Hassan  Gam'eya El-Nour      3  50.00    2026-06-06  posted  Late payment (5 days)   -
         4  Hana Mostafa   Gam'eya El-Nour      3  80.00    2026-06-09  posted  Late payment (8 days)   -
         5  Hana Mostafa   Gam'eya El-Nour      4  300.00   2026-09-01  posted  Late payment (62 days)  -
         6  Karim Fouad    Gam'eya El-Nour      4  70.00    2026-07-08  posted  Late payment (7 days)   -
         7  Khaled Hassan  Gam'eya El-Nour      5  140.00   2026-08-15  posted  Late payment (14 days)  -
         8  Fatma Ibrahim  Gam'eya El-Nour      6  20.00    2026-09-03  posted  Late payment (2 days)   -
         9  Youssef Adel   Gam'eya El-Nour      7  300.00   2026-11-20  posted  Late payment (50 days)  -
        10  Tarek Nabil    Gam'eya El-Nour      7  190.00   2026-10-20  posted  Late payment (19 days)  -
        11  Khaled Hassan  Gam'eya El-Nour      8  30.00    2026-11-04  posted  Late payment (3 days)   -
        12  Dina Rashad    Gam'eya El-Nour      8  60.00    2026-11-07  posted  Late payment (6 days)   -
        13  Mahmoud Aly    Gam'eya El-Amal      3  30.00    2025-04-07  posted  Late payment (6 days)   -
   member          circle       round   due_date   days_overdue  unpaid_balance  accruing_penalty
-------------  ---------------  -----  ----------  ------------  --------------  ----------------
Dina Rashad    Gam'eya El-Nour      9  2026-12-01             8  1,000.00        80.00
Fatma Ibrahim  Gam'eya El-Nour      9  2026-12-01             8  1,000.00        80.00
Karim Fouad    Gam'eya El-Nour      9  2026-12-01             8  1,000.00        80.00
Khaled Hassan  Gam'eya El-Nour      9  2026-12-01             8  1,000.00        80.00
Nourhan Samir  Gam'eya El-Nour      9  2026-12-01             8  1,000.00        80.00
Omar Farouk    Gam'eya El-Nour      9  2026-12-01             8  1,000.00        80.00
Tarek Nabil    Gam'eya El-Nour      9  2026-12-01             8  1,000.00        80.00
Youssef Adel   Gam'eya El-Nour      9  2026-12-01             8  1,000.00        80.00
Hana Mostafa   Gam'eya El-Nour      4  2026-07-01           161  800.00          300.00
Karim Fouad    Gam'eya El-Nour      8  2026-11-01            38  1,000.00        300.00
Khaled Hassan  Gam'eya El-Nour      6  2026-09-01            99  1,000.00        300.00
Tarek Nabil    Gam'eya El-Nour      7  2026-10-01            69  790.00          300.00
Tarek Nabil    Gam'eya El-Nour      8  2026-11-01            38  1,000.00        300.00
Youssef Adel   Gam'eya El-Nour      8  2026-11-01            38  1,000.00        300.00
                      check_name                         violations
-------------------------------------------------------  ----------
payout receiver is not the round's turn holder                    0
contribution share and round in different circles                 0
payment exceeds contribution amount                               0
duplicate share numbers in a circle                               0
a member holds a share but no membership in that circle           0
round paid out more than once                                     0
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
