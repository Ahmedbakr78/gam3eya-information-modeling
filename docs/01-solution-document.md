# Solution Document -- Gam'eya (Rotating Savings Circle)

> Information Modeling project · Gam'eya business problem
> Team names, IDs and signatures: on the signed paper cover sheet
> Database: SQLite 3 · 14 relations in 3NF · 2,010 people · 422 circles · 3,800 shares · 3,800 turns · 36,166 contributions · 36,277 payments
> Web app: [`site/`](../site/index.html) · SQL: [`sql/`](../sql/01_schema.sql)

---

## 1. The business problem, in our own words

A **gam'eya** (جمعية) is the rotating savings circle many Egyptian families use instead of a bank. Twelve people agree to pay **1,000 EGP every month**; each month one of them takes the whole pot (**12,000 EGP**). After twelve months everybody has paid 12,000 and everybody has received 12,000 -- the circle is fair *if the book is fair*.

In practice the book is a notebook, and the notebook is the problem:

- **Turn order changes.** Two members swap turns ("I need the money before my wedding"), and the notebook may record the swap twice, once, or not at all.
- **One member can hold two shares.** They pay twice every month and receive two pots, but the notebook still lists them once, so the numbers never add up.
- **People drop out mid-cycle.** Someone takes the pot and disappears, or simply stops paying. A replacement joins, but who pays the old arrears? The notebook usually does not say.
- **Payments are late and partial.** A member pays 600 today and 400 next week, or a guarantor pays for them. Each event needs a traceable receipt.
- **Penalties are ad hoc.** The organizer applies them from memory, sometimes waives them, and nobody can audit the decision.
- **The organizer carries the risk.** She pays the pot on the agreed date even when the month's collection is short, and covers the difference from her own money.

The client is the **organizer**. She wants one fair, auditable record that answers, at any moment: *who paid, who owes, who took the pot, whose turn is next, and what did the swaps do to the order?* She also wants automatic statements for every member instead of arguments over a notebook.

## 2. Scope

**In scope:** circles, people and their roles (member, organizer, guarantor), shares, turns and swaps, monthly rounds, contributions, payments (including partial and guarantor payments), penalties (posted and waived), payouts, dropouts and replacements, and an audit trail of changes.

**Out of scope (for this project):** real-money transfer or bank integration, interest or profit calculations, mobile notifications, authentication of users, and legal enforcement of guarantees. The model records the agreements; it does not execute them.

## 3. Client interview -- 12 questions and the answers we assumed

The client was not available during the project, so the answers below are simulated: each question is followed by the answer we assumed, and the assumption is marked. Every assumption is also listed in section 4.

| # | Question we would ask | Assumed answer (used in the model) |
|---|-----------------------|-----------------------------------|
| 1 | How many shares does a circle have, and can the amount change? | **Assumed:** 12 shares × 1,000 EGP is the standard, but the model stores the number of shares as data, not as a constant. A circle has one fixed monthly contribution. |
| 2 | Can one person hold more than one share? | **Assumed:** yes. Karim holds shares 11 and 12, pays twice per month and may receive two pots. A share is therefore a separate entity from the member. |
| 3 | What exactly changes hands when someone drops out? | **Assumed:** the share itself -- its turn, its future contributions and its future payout. The leaver keeps responsibility for the rounds they already owed. |
| 4 | Who owes a contribution: the person who held the share when the round started, or the current holder? | **Assumed:** the membership registered at the time. Old arrears stay with the leaver; future rounds move with the share. We model this with `contribution.responsible_membership_id`. |
| 5 | Can turn order change after the circle starts? | **Assumed:** yes, if both members and the organizer agree. Every swap must be recorded with date, reason and who agreed -- history is never deleted. |
| 6 | Is the pot always the same amount? | **Assumed:** yes. The organizer hands over the full 12,000 EGP on the agreed date even if collection that month is short; the shortfall is her risk (query 5 measures it). |
| 7 | How are penalties calculated? | **Assumed:** the circle's own rate per late day (5, 10 or 15 EGP in the sample), capped at 300 EGP per contribution. The organizer may waive a penalty only with a written reason. |
| 8 | Can a contribution be paid in several instalments? | **Assumed:** yes, and each instalment gets a receipt number. A contribution is settled when the sum of its payments reaches the amount due. |
| 9 | What does a guarantor do? | **Assumed:** a guarantor promises to cover a named member. They may pay all or part of a late amount; their payment is recorded against the same contribution with method `guarantor`. |
| 10 | Can the same person be in two circles at once? | **Assumed:** yes. A person may be a member of several circles; Sanaa organizes circles and is also a member in others. |
| 11 | Is the organizer also a member of her own circle? | **Assumed:** not necessarily. Organizer is a role (a foreign key on the circle), membership is separate. She could hold a share too, but our sample does not need it. |
| 12 | What must the book prove? | **Assumed:** every payment (who paid, how much, when, receipt), every penalty and waiver, every swap, every transfer, every payout, and who changed what. That is the audit trail and the statements the model must produce. |

> Rule of the project: *before modeling, write at least 10 questions and say what you assumed where the answer is unknown.* Answers 1-12 above are the assumptions; the questions are genuine.

## 4. Assumptions

1. **One circle = one currency (EGP) and one fixed monthly contribution.** Multi-currency is out of scope.
2. **A share is the rotating unit**, not a person. A member with two shares has two contributions per round and can receive two pots.
3. **A person joins a given circle at most once.** `UNIQUE (circle_id, person_id)` on membership. Re-entry after dropping out is modeled as a share transfer to a new membership, not as rejoining.
4. **Responsibility follows the membership registered for the round.** A share transfer does not move old arrears.
5. **A transfer happens between rounds.** The transfer date is the first day of the next round in our data (2026-08-01, round 5).
6. **The payout is fixed** (shares × monthly contribution). A shortfall is the organizer's risk, not a reduction for the recipient.
7. **The pot belongs to the turn, not the share.** A swap moves the *turn* (the right to a month), so the share that sits on turn 2 receives round 2's pot.
8. **Swaps are applied in order and kept forever.** `turn.current_share_id` is the live order; `turn_swap` is the immutable history.
9. **Penalty rule:** the circle's rate per late day (5, 10 or 15 in the sample), cap 300, per contribution; the automatic rules post at most one penalty per contribution, and a penalty can be waived only with a reason or settled by a payment that names it. A penalty is a charge, not a payment.
10. **A guarantor is a person, not a company**, and a guarantee has a period. A guarantee may be called (the guarantor is asked to pay) and is released when settled.
11. **Penalties are separate from principal.** A member can have paid the whole contribution and still owe a penalty; the two are never merged in the model.
12. **Money is stored as REAL** for readability in this teaching database. A production system should use integer piasters (see design decision D11).
13. **The organizer records facts; the database enforces consistency.** Penalty posting is automatic (trigger), but waiving is a human decision with a reason.
14. **Dates are ISO-8601 text** (`YYYY-MM-DD`) because SQLite has no DATE type; a CHECK constraint enforces the format.
15. **One circle = one cycle.** There is no separate `cycle` entity: a gam'eya runs one full rotation and is then `completed`; another cycle starts as a new circle. This is an explicit assumption, not an omission.

## 5. Entity classes -- definition and identity

For every entity class: *what makes something an instance* and *what makes one instance different from another*. `person_id` etc. are surrogate keys; natural keys are listed too.

| # | Entity | What makes something an instance | What makes one instance different from another |
|---|--------|----------------------------------|-----------------------------------------------|
| 1 | **person** | Any human the book knows about, whether they are a member, the organizer or a guarantor in some circle. | `person_id`; naturally the 14-digit `national_id` (or `phone` when no ID was collected). Two people with the same name are different people. |
| 2 | **circle** | One gam'eya arrangement with its own monthly contribution, start date and organizer. | `circle_id`; naturally the unique circle name. Two circles with the same amount are still different circles. |
| 3 | **membership** | One person's participation in one circle for a period, with a status (active, dropped, completed). | `membership_id`; naturally (`circle_id`, `person_id`). The same person in two circles is two memberships. |
| 4 | **share** | A rotating unit of a circle: one contribution per round and one turn in the payout order. | `share_id`; naturally (`circle_id`, `share_no`). Two shares differ by number, and the holder of a share can change over time. |
| 5 | **share_transfer** | An event: a share moved from one membership to another on a date, with a reason and an approver. | `transfer_id`; naturally the share + from + to + date. It is history, never edited. |
| 6 | **turn** | One position in a circle's payout order (turn 1 goes first). | `turn_id`; naturally (`circle_id`, `turn_no`). Two turns in a circle differ by their number; each turn has an agreed share and a live share. |
| 7 | **turn_swap** | An event: two turns exchanged on a date, agreed by the people involved. | `swap_id`; naturally the unordered turn pair + date. The same pair can swap back later, which is a new instance. |
| 8 | **round** | One monthly collection-and-payout period of one circle. | `round_id`; naturally (`circle_id`, `round_no`). It is also unique per turn: one round pays one turn. |
| 9 | **contribution** | The obligation of one share in one round: an amount due and the membership responsible for it. | `contribution_id`; naturally (`round_id`, `share_id`). The responsible membership is a fact of the contribution, not of the share today. |
| 10 | **guarantee** | A period during which one person promises to cover one membership. | `guarantee_id`; naturally guarantor + membership + start date. A member may have several guarantors over time. |
| 11 | **payment** | Money actually received against one contribution, with a method, a payer and a receipt. | `payment_id`; naturally `receipt_no`. Two payments of 1,000 are different because they have different receipts/dates. |
| 12 | **penalty** | A charge on one contribution for a reason (normally lateness), posted or waived. | `penalty_id`; naturally contribution + reason + date. The table allows more than one penalty per contribution; the automatic rules post at most one, and a payment can settle it. |
| 13 | **payout** | The pot handed over for one round. | `payout_id`; naturally `round_id` -- a round is paid out at most once. |
| 14 | **audit_event** | A recorded change or action: who did what to which entity and when. | `event_id`; there is no natural key -- an event is identified by its time + actor + action + target (kept as attributes). |

### What is deliberately *not* an entity

- **Turn order** is not an entity: it is the state `turn.current_share_id` plus the `turn_swap` history. A table "current_order" would duplicate the turns.
- **Balance / paid status** is not stored: it is derived from contributions, payments and penalties (views `v_contribution_balance`, `v_member_circle_balance`). Storing it would create update anomalies.
- **Organizer** and **guarantor** are not separate person tables: they are roles -- a foreign key (`circle.organizer_id`) and a relationship (`guarantee`). One person can be a member in one circle, guarantor in another and organizer of a third.
- **The notebook** is not an entity. It is the unnormalized source form we digitize (see normalization document).

## 6. Relationships, each as two sentences

Notation: the first sentence gives the minimum/maximum for the left side looking right; the second gives the right side looking left. `1` = exactly one, `0..1` = may, `1..N` = one or more.

**R1. Circle -- Organizer (Person).**
A circle must have exactly one organizer, and that organizer is one person.
A person may organize zero, one or more circles.

**R2. Circle -- Membership -- Person.**
A circle must have one or more memberships (a circle with no members cannot run), and each membership belongs to exactly one circle.
A person may have zero, one or more memberships (in different circles), and each membership belongs to exactly one person.

**R3. Membership -- Share (held by).**
A membership may hold zero, one or more shares (zero after transferring the last one).
Every share is held by exactly one membership at any moment.

**R4. Share -- Share transfer -- Membership.**
A share may have zero, one or more transfers, and a membership may be the sender or the receiver in zero, one or more transfers.
Each transfer moves exactly one share and has exactly one sending membership and exactly one receiving membership.

**R5. Circle -- Turn.**
A circle must have one or more turns (12 in our sample).
Every turn belongs to exactly one circle.

**R6. Turn -- Share (agreed and live).**
Every turn must point to exactly one agreed share and exactly one live share (the two may differ after a swap).
A share may sit on zero, one or more turns over the history (in our data each share sits on exactly one turn).

**R7. Turn -- Turn swap -- Turn.**
A turn may be involved in zero, one or more swaps.
Every swap involves exactly two turns, which must be different, must belong to the same circle and must not have been paid out yet.

**R8. Circle -- Round.**
A circle must have one or more rounds (12 in our sample).
Every round belongs to exactly one circle.

**R9. Round -- Turn.**
Every round must be scheduled for exactly one turn.
Every turn has at most one round in the cycle (exactly one once the schedule is complete); `round.turn_id` is UNIQUE.

**R10. Round -- Contribution.**
A round may collect zero, one or more contributions (none while it is only scheduled; one per share once it opens).
Every contribution belongs to exactly one round.

**R11. Share -- Contribution.**
A share may owe zero, one or more contributions over the life of the circle, at most one per round (`UNIQUE (round_id, share_id)`).
Every contribution is owed by exactly one share.

**R12. Membership -- Contribution (responsible for).**
A membership may be responsible for zero, one or more contributions.
Every contribution is the responsibility of exactly one membership -- the one registered when the round opened.

**R13. Membership -- Guarantee -- Person.**
A membership may be backed by zero, one or more guarantees over time, and a person may give zero, one or more guarantees.
Every guarantee backs exactly one membership and has exactly one guarantor.

**R14. Contribution -- Payment.**
A contribution may be settled by zero, one or more payments.
Every payment settles exactly one contribution.

**R15. Person -- Payment (payer).**
A person may pay zero, one or more payments (as member or as guarantor).
Every payment has exactly one payer.

**R16. Guarantee -- Payment (covered under).**
A guarantee may cover zero, one or more payments.
A payment may be covered by at most one guarantee (required when the method is `guarantor`, optional for other methods, e.g. a guarantor paying in cash); if it is, that guarantee must back the owing membership.

**R17. Contribution -- Penalty.**
A contribution may be charged zero, one or more penalties.
Every penalty is charged on exactly one contribution.

**R18. Round -- Payout.**
A round may have zero or one payout (a future round has none yet).
Every payout belongs to exactly one round.

**R19. Person -- Payout (received by).**
A person may receive zero, one or more payouts.
Every payout is received by exactly one person.

**R20. Person -- Audit event (actor).**
A person may perform zero, one or more audited actions.
Every audit event is performed by exactly one person.

**R21. Circle -- Share.**
A circle must own one or more shares.
Every share belongs to exactly one circle.

**R22. Person -- Share transfer (approved by).**
A person may approve zero, one or more share transfers.
Every share transfer is approved by exactly one person.

**R23. Person -- Turn swap (agreed by).**
A person may agree zero, one or more turn swaps.
Every turn swap is agreed by exactly one person.

**R24. Penalty -- Payment.**
A penalty may be settled by zero, one or more payments.
A payment may settle at most one penalty, which must be charged on the payment's own contribution.

## 7. Design decisions and the alternatives we rejected

| # | Decision | Alternative rejected | Why |
|---|----------|----------------------|-----|
| D1 | **One `person` table for members, organizers and guarantors**, with roles as relationships. | Separate `member`, `organizer`, `guarantor` tables. | The same human plays several roles (Sanaa organizes circle 1, is a member of circle 2, and guarantees Hana). Separate tables would duplicate identity and allow the same person twice. |
| D2 | **`share` is a full entity.** | `share_count` column on membership. | Share count cannot carry a turn, a payout or a contribution per share. With 2 shares, Karim has 2 turns and 2 contributions per round; a count column would force repeating groups. |
| D3 | **`turn` entity plus immutable `turn_swap` log.** | A single `round.recipient_id` updated when the order changes. | Updating the order destroys history and makes "who agreed to this?" unanswerable. The log keeps both the agreed and live order. |
| D4 | **`contribution.responsible_membership_id`.** | Derive responsibility from today's share holder or from transfer dates. | The share holder today is not the person who owed yesterday's round: Hana kept 4 rounds and Dina took 5. Deriving from dates assumes every transfer is effective on a round boundary and that arrears move -- both false. |
| D5 | **`payment` as its own entity** (many per contribution). | `paid_amount` / `is_paid` columns on contribution. | Partial payments, guarantor payers, receipt numbers and payment methods are all lost with a flag. Several people can pay the same contribution. |
| D6 | **`penalty` as its own entity.** | `penalty_amount` column on contribution. | A penalty can be waived later, needs a reason, and the table allows more than one per contribution. A column cannot hold that history. |
| D7 | **`guarantee` as an M:N relationship with a period.** | `guarantor_id` column on membership. | One guarantor per member is too restrictive, and a guarantee is released or called over time. |
| D8 | **Pot fixed per round; payout recorded separately.** | Pot = actual collection of the month. | The client's rule is that the recipient gets the full pot on time; the organizer carries the shortfall. Query 5 exposes the shortfall instead of hiding it. |
| D9 | **`payout.received_by_person_id` recorded explicitly.** | Derive the receiver from the round's turn. | The receipt names who took the money. `trg_payout_valid` rejects a receiver who is not the turn holder, and query 11 re-checks it over the whole book. |
| D10 | **Contribution status is derived, never stored.** | `status` column updated by the application. | A stored status is a second copy of the truth (paid / partial / late) and drifts. The views compute it consistently from payments and dates. |
| D11 | **Money as REAL.** | INTEGER piasters. | Chosen for readability in a teaching project; REAL cannot represent 0.10 exactly. The production alternative is integer piasters and is listed as a limitation in the problems log. |
| D12 | **SQLite 3.** | MySQL / PostgreSQL. | The project must run with one command on any machine, with no server, user or password. The SQL is standard; the portability notes list the few SQLite-specific pieces (`TEXT` dates, `PRAGMA`). The model itself is DBMS-independent. |
| D13 | **Dates as ISO text with CHECK.** | A separate date table or Julian numbers. | SQLite has no DATE type. ISO text sorts and compares correctly; `CHECK (x IS date(x))` rejects impossible formats (plain `x = date(x)` would not: `date('nope')` is NULL and a NULL CHECK passes). A date dimension table adds joins with no benefit at this scale. |
| D14 | **Penalty posted by trigger, waiver by human.** | Fully manual penalties. | The rule (days × rate, cap 300) is mechanical and should not depend on the organizer remembering. Waiving is a judgment call, so it is manual, requires a reason and is audited. |

## 8. The difficult cases in the story, and how the model handles them

| Story case | Where it lives in the model | Proof |
|------------|----------------------------|-------|
| One member holds two shares | Two `share` rows for one membership; two contributions per round | Query 9 |
| Turn swap | `turn.original_share_id` vs `current_share_id` + `turn_swap` | Query 3 |
| Dropout and replacement | `share_transfer` + membership status + responsible membership on contributions | Query 7 |
| Guarantor covers a late payer | `payment.paid_by_person_id` = guarantor, `method='guarantor'`, `guarantee_id` | Queries 6 and 10 |
| Partial payment | Several `payment` rows for one contribution | Statements view (Fatma, round 6: 600 + 400); Query 8 (Tarek paid 400 of 1,000 in round 7) |
| Waived penalty | `penalty.waived = 1` + `waived_reason` | Query 10 |
| Member received pot but still owes | Pot per person vs outstanding balance | Query 1 |
| Organizer covers a short month | `v_pot_round`: collected - paid out | Query 5 |
| Late payment after the pot was received | Tarek: pot in round 2, arrears in rounds 7-9 | Queries 1 and 8 |
| Penalty owed after contribution fully paid | Penalty is separate from principal | Query 2 (Khaled: 640 EGP in penalties) |

## 9. Delivered artefacts

| Deliverable | File |
|-------------|------|
| Solution document (this file) | `docs/01-solution-document.md` |
| Conceptual E-R diagram | `docs/03-er-diagram.md` (Mermaid) + `site/` (rendered) |
| Logical relational model | `docs/04-logical-model.md` |
| Normalization (UNF → 3NF) | `docs/05-normalization.md` |
| Problems faced log | `docs/06-problems-faced.md` |
| DDL | `sql/01_schema.sql` |
| Views | `sql/03_views.sql` |
| Sample data | `sql/02_seed.sql` (generated by `tools/generate_seed.py`) |
| Queries + saved results | `sql/04_queries.sql`, `sql/outputs/queries_output.txt` |
| One-command proof | `tools/run_all.sh` |
| Architecture & data flow | `docs/08-architecture.md` |
| Defense guide (Q&A + change drill) | `docs/09-defense-guide.md` |
| System design (bonus) | `docs/10-system-design.md` |
| Data dictionary | `docs/11-data-dictionary.md` |
| Circle 1 story | `docs/12-story-of-circle-one.md` |
| Web app (light/dark, mobile, real SQLite) | `site/index.html`, `site/app.html` |

### The brief, item by item

| The brief asks for | Where it is | The evidence |
|---|---|---|
| Client interview, at least 10 questions, assumptions where the answer is unknown | §3, §4 | 12 questions and 15 numbered assumptions |
| Surprise change request: name the entity classes, relationships and tables that change before touching the database | `docs/09-defense-guide.md` §G, README "Surprise-change drill" | worked rules with the impacted classes, relationships and tables |
| Circles, members, shares, cycles and rounds, turn order and swaps | §5-6; `circle`, `membership`, `share`, `turn`, `turn_swap`, `round` | Q3 proves the order after all swaps |
| Contributions, payouts, late payments and penalties | §5-6; `contribution`, `payment`, `penalty`, `payout` | Q4, Q5, Q10 |
| Guarantors, the organizer, dropouts and replacements | §5-6; `guarantee`, `circle.organizer_id`, `share_transfer` | Q6, Q7 |
| Required query: members who received the pot but have not fully paid | `sql/04_queries.sql` Q1 | saved output in `sql/outputs/` |
| Required query: total owed by each member in each circle | Q2 | saved output |
| Required query: turn order after all swaps | Q3 | saved output |
| Required query: late payments per member | Q4 | saved output |
| Everything explained and cited | §7, §10, `docs/06-problems-faced.md` | decisions with rejected alternatives; every tool listed |
| 3NF | `docs/05-normalization.md` | two UNF → 3NF walks plus the audit of all 14 relations |
| SQL script, sample data, saved outputs | `sql/01_schema.sql`, `sql/02_seed.sql`, `sql/outputs/` | `./tools/run_all.sh` reproduces all of them |
| Report and documentation | `docs/` | the numbered documents, the website generated from them |
| Bonus: system design | `docs/10-system-design.md` | 6 services, architecture, patterns, critical flow, security |

## 10. Sources and tools used

| Source / tool | How it was used |
|---------------|-----------------|
| [SQLite 3](https://sqlite.org) | The database engine the schema targets and the CLI that builds `gam3eya.db` |
| [sql.js](https://github.com/sql-js/sql.js) | SQLite compiled to WebAssembly, so the app runs the real database in the browser (MIT) |
| [Mermaid](https://mermaid.js.org) | The diagrams in this document and the website (MIT) |
| [Python-Markdown](https://python-markdown.github.io) | Renders `docs/*.md` into the website pages (BSD-3-Clause) |
| [OpenCode](https://opencode.ai) + AI coding agents | Pair-programming, code review and the documentation audit; every generated number was re-checked against the database |

The business scenario is a fictionalised gam'eya: the people, circles and payments are synthetic, generated deterministically by `tools/generate_seed.py`. No real customer data is used.
