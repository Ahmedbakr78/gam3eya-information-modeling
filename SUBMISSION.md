# Information Modeling -- Project Submission

**Idea 6 -- Gam'eya: rotating savings circles**

> *Critical flow:* a member pays the monthly contribution and the organizer's statement updates.

| Field | Value |
|---|---|
| Course | [course name / code] |
| Instructor | [instructor name] |
| Term | [term] |
| Submitted | [date] |

## Team

Fill the bracketed fields before submitting.

| # | Member (English) | الاسم بالعربية | University ID | Signature |
|---|---|---|---|---|
| 1 | Ahmed Abobakr | أحمد أبوبكر | [ID] | [signature] |
| 2 | [name] | [الاسم] | [ID] | [signature] |
| 3 | [name] | [الاسم] | [ID] | [signature] |
| 4 | [name] | [الاسم] | [ID] | [signature] |
| 5 | [name] | [الاسم] | [ID] | [signature] |
| 6 | [name] | [الاسم] | [ID] | [signature] |

## What the project is

A gam'eya is a rotating savings circle: twelve people pay 1,000 EGP a month and one member takes the 12,000 EGP pot each month, in an agreed order. The project models the whole institution -- circles, memberships, shares, turns and swaps, rounds, contributions, payments, penalties, payouts, guarantees, dropouts and replacements -- as **14 relations in 3NF**, then builds it as a runnable SQLite database with **102,459 rows** of deliberately messy sample data, **12 proof queries** and an **interactive ledger app** that runs the same schema in the browser. The bonus system design splits the database into **6 services** with an architecture diagram, design patterns, the critical payment flow and a security model.

## Where each deliverable is

| The brief asks for | Where |
|---|---|
| Client interview (12 questions) and 15 assumptions | [`docs/01-solution-document.md`](docs/01-solution-document.md) §3-4 |
| Conceptual E-R diagram | [`docs/03-er-diagram.md`](docs/03-er-diagram.md) |
| Logical relational model | [`docs/04-logical-model.md`](docs/04-logical-model.md) |
| Normalization UNF -> 3NF + audit | [`docs/05-normalization.md`](docs/05-normalization.md) |
| Problems faced log | [`docs/06-problems-faced.md`](docs/06-problems-faced.md) |
| Query results | [`docs/07-query-results.md`](docs/07-query-results.md), [`sql/outputs/queries_output.txt`](sql/outputs/queries_output.txt) |
| Schema (DDL, keys, checks, 27 triggers) | [`sql/01_schema.sql`](sql/01_schema.sql) |
| Sample data | [`sql/02_seed.sql`](sql/02_seed.sql) |
| Reporting views | [`sql/03_views.sql`](sql/03_views.sql) |
| The 12 queries | [`sql/04_queries.sql`](sql/04_queries.sql) |
| Surprise-change drill | [`docs/09-defense-guide.md`](docs/09-defense-guide.md) §G |
| Sources and tools used | [`docs/01-solution-document.md`](docs/01-solution-document.md) §10, [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) |
| **Bonus:** system design | [`docs/10-system-design.md`](docs/10-system-design.md) |
| Data dictionary | [`docs/11-data-dictionary.md`](docs/11-data-dictionary.md) |
| Website | [`site/index.html`](site/index.html) -- live at <https://ahmedbakr78.github.io/gam3eya-information-modeling/> |
| Interactive app | [`site/app.html`](site/app.html) |

## The four required queries

| # | Question | Headline answer on the sample data |
|---|---|---|
| Q1 | Members who received the pot but have not fully paid | 3,195 member-circle pairs, 2,700,350 EGP still owed |
| Q2 | Total owed by each member in each circle | 3,878 memberships, including zero and penalty-only balances |
| Q3 | Turn order after all swaps | 142 swaps; in circle 1, Tarek goes 2nd and Mona 9th |
| Q4 | Late payments per member | 3,391 member-circle rows late or overdue |

## How to reproduce

Requirements: **SQLite 3** and **Python 3** (the site build also needs `markdown`).

```bash
./run.sh --no-serve        # rebuilds the database, the app bundle and the site
# or, step by step:
./tools/run_all.sh        # database + integrity checks + all 12 queries + saved outputs
python3 tools/build_site.py
```

Then open `site/index.html`, or `site/app.html` for the ledger.

## Verification summary

- `./tools/test_constraints.sh`: **55 passed, 0 failed** -- bad writes are rejected, valid ones accepted.
- Query 11 integrity checks: **10 of 10 return 0**.
- `PRAGMA foreign_key_check`: **empty**.
- The seed generator is deterministic: re-running it reproduces `02_seed.sql` byte for byte.
- The site checks **270 links and 32 documentation links**, with 0 problems.
- All Mermaid diagrams render in the built site with no console errors.

## Notes

- The business scenario is fictional and the data is synthetic; no real customer data is used.
- Money is stored as `REAL` in this teaching database (a documented limitation); production should use integer piasters.
- Tools used are listed in [`docs/01-solution-document.md`](docs/01-solution-document.md) §10. The bundled third-party components are sql.js and Mermaid (MIT), see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
- License: AGPL-3.0.
