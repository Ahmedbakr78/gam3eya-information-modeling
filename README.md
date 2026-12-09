<p align="center">
  <img src="docs/assets/banner.svg" alt="Gam'eya Model -- 14 relations, 12 queries, 409 rows, 3NF" width="100%">
</p>

<h1 align="center">Gam'eya Model</h1>
<h3 align="center">A rotating savings circle, modeled to 3NF -- and rebuilt as an interactive ledger.</h3>

<p align="center">
  <a href="sql/01_schema.sql"><img alt="SQLite 3" src="https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white"></a>
  <a href="docs/05-normalization.md"><img alt="3NF" src="https://img.shields.io/badge/schema-3NF-0e7c6b"></a>
  <a href="sql/04_queries.sql"><img alt="12 proof queries" src="https://img.shields.io/badge/proof_queries-12-b7791f"></a>
  <a href="sql/outputs/row_counts.txt"><img alt="409 seeded rows" src="https://img.shields.io/badge/seeded_rows-409-6b7280"></a>
  <a href="site/app.html"><img alt="Zero runtime dependencies" src="https://img.shields.io/badge/runtime_deps-0-b42318"></a>
  <a href="LICENSE"><img alt="AGPL-3.0 License" src="https://img.shields.io/badge/license-AGPL--3.0-0e7c6b"></a>
</p>

<p align="center">
  <a href="site/index.html"><b>Website</b></a> ·
  <a href="site/app.html"><b>Demo app</b></a> ·
  <a href="docs/01-solution-document.md"><b>Solution document</b></a> ·
  <a href="sql/04_queries.sql"><b>SQL</b></a> ·
  <a href="docs/06-problems-faced.md"><b>Problems faced</b></a>
</p>

---

**Gam'eya** (جمعية) is the rotating savings circle half of Egypt runs without a bank: twelve people pay 1,000 EGP a month and one member takes the 12,000 EGP pot each month, in an agreed order. The institution is simple. The **book** is not: turns get swapped, a member holds two shares, someone drops out after taking the pot, a guarantor covers a late payer, and the organizer keeps it all in a notebook.

This project models that business end to end -- **14 relations in 3NF**, a runnable **SQLite** schema with keys, checks and triggers, **409 rows** of deliberately messy sample data, **12 proof queries**, and a **light/dark web app** that runs the same data in the browser. No frameworks, no server, no trackers.

<details>
<summary><b>Table of contents</b></summary>

- [What is in this repository](#what-is-in-this-repository)
- [The model at a glance](#the-model-at-a-glance)
- [The decisions that make the model work](#the-decisions-that-make-the-model-work)
- [The data is deliberately messy](#the-data-is-deliberately-messy)
- [Twelve queries -- four required, eight extra](#twelve-queries--four-required-eight-extra)
- [The interactive ledger](#the-interactive-ledger)
- [The website](#the-website)
- [Quick start](#quick-start)
- [Repository map](#repository-map)
- [Documentation index](#documentation-index)
- [Verification](#verification)
- [Problems faced](#problems-faced)
- [Surprise-change drill](#surprise-change-drill)
- [Limitations (honest list)](#limitations-honest-list)
- [Tech stack](#tech-stack)
- [License](#license)
- [Author](#author)

</details>

## What is in this repository

| Deliverable | Where | What it contains |
|-------------|-------|------------------|
| **1. Solution document** | [`docs/01-solution-document.md`](docs/01-solution-document.md) | The problem in our own words, 12 client questions with assumed answers, 14 assumptions, the identity of every entity, 20 relationships written as two sentences, 14 design decisions with rejected alternatives, and the difficult cases. |
| **2. Database design** | [`docs/03-er-diagram.md`](docs/03-er-diagram.md) · [`docs/04-logical-model.md`](docs/04-logical-model.md) · [`docs/05-normalization.md`](docs/05-normalization.md) · [`sql/01_schema.sql`](sql/01_schema.sql) | Conceptual E-R (Mermaid + hand-drawn SVG), relational notation with PK/FK, two UNF → 3NF walkthroughs, a 3NF audit of all 14 relations, and the runnable DDL. |
| **3. Problems faced** | [`docs/06-problems-faced.md`](docs/06-problems-faced.md) | 10 real problems: what went wrong, why, how it was fixed, what was learned -- including 3 deliberately unsolved ones. |
| **4. Data and queries** | [`sql/02_seed.sql`](sql/02_seed.sql) · [`sql/04_queries.sql`](sql/04_queries.sql) · [`sql/outputs/`](sql/outputs) · [`docs/07-query-results.md`](docs/07-query-results.md) | The seeded story, 12 queries, and their saved output, row counts and schema dump. |
| **Web app & site** | [`site/`](site/index.html) | Eight pages and an interactive ledger: light/dark/auto, mobile-first, no visible scrollbars, zero runtime dependencies. |
| **Build tools** | [`tools/`](tools) | Seed generator, demo-data exporter, site builder and a one-command runner. |

## The model at a glance

```mermaid
erDiagram
    PERSON ||--o{ MEMBERSHIP : joins
    CIRCLE ||--o{ MEMBERSHIP : has
    PERSON ||--o{ CIRCLE : organizes
    CIRCLE ||--o{ SHARE : owns
    MEMBERSHIP |o--o{ SHARE : holds
    SHARE ||--o{ SHARE_TRANSFER : moves_by
    CIRCLE ||--o{ TURN : has
    SHARE ||--o{ TURN : is_placed_on
    TURN ||--o{ TURN_SWAP : swapped_in
    CIRCLE ||--o{ ROUND : runs
    TURN ||--o| ROUND : is_scheduled_as
    ROUND ||--o{ CONTRIBUTION : collects
    SHARE ||--o{ CONTRIBUTION : owes
    MEMBERSHIP ||--o{ CONTRIBUTION : is_responsible_for
    PERSON ||--o{ GUARANTEE : gives
    MEMBERSHIP ||--o{ GUARANTEE : is_backed_by
    CONTRIBUTION ||--o{ PAYMENT : is_settled_by
    PERSON ||--o{ PAYMENT : pays
    CONTRIBUTION ||--o{ PENALTY : is_charged
    ROUND ||--o| PAYOUT : is_paid_out_by
    PERSON ||--o{ PAYOUT : receives
```

| Entity | Primary key | One line |
|--------|-------------|----------|
| `person` | `person_id` | Any human: member, organizer or guarantor. |
| `circle` | `circle_id` | One gam'eya: fixed monthly amount, pot, start date, organizer. |
| `membership` | `membership_id` | A person's participation in one circle. |
| `share` | `share_id` | The rotating unit: one contribution per round, one turn in the order. |
| `share_transfer` | `transfer_id` | A dropout/replacement event moving a share between memberships. |
| `turn` | `turn_id` | A position in the payout order, with agreed and live share. |
| `turn_swap` | `swap_id` | An immutable record of two turns exchanged. |
| `round` | `round_id` | One month of one circle: collection + one pot. |
| `contribution` | `contribution_id` | What one share owes in one round, and which membership owes it. |
| `guarantee` | `guarantee_id` | A person backing a membership for a period. |
| `payment` | `payment_id` | Money received against one contribution, with receipt and payer. |
| `penalty` | `penalty_id` | A charge on a contribution, posted or waived with a reason. |
| `payout` | `payout_id` | The pot handed over for one round. |
| `audit_event` | `event_id` | Who changed what, when. |

## The decisions that make the model work

1. **A share is an entity, not a `share_count` column.** A member with two shares has two turns and two contributions per round; a count column cannot carry either. Karim holds shares 11 and 12 in the sample data.
2. **A contribution remembers who owed it.** `contribution.responsible_membership_id` is the membership registered when the round opened. When Hana left and Dina replaced her, Hana kept the four opened rounds and Dina took the five remaining ones. Deriving this from today's share holder would be wrong.
3. **The agreed order and the live order are both stored.** `turn.original_share_id` + `turn.current_share_id` + the immutable `turn_swap` log can answer "who goes when now" *and* "why".
4. **Payments are rows, not a flag.** Partial payments, guarantor payers, methods and receipts all survive; a contribution is settled when the sum of its payments reaches the amount due.
5. **Guarantees are M:N with a period.** The same person can guarantee several members, and a member can have several guarantors over time.
6. **The pot is a commitment.** The organizer pays the fixed pot even when the month's collection is short. Query 5 measures the shortfall instead of hiding it.

Full reasoning, alternatives rejected and why: [`docs/01-solution-document.md` §7](docs/01-solution-document.md#7-design-decisions-and-the-alternatives-we-rejected).

## The data is deliberately messy

The sample story is not a happy path. It has two circles (one active, one completed), 15 people, 18 shares and 18 turns.

| Awkward case | How it appears in the data | Where it is handled |
|--------------|----------------------------|---------------------|
| A member holds two shares | Karim holds shares 11 and 12 | Query 9 |
| Turn swaps | Turn 2 ↔ 9 and 5 ↔ 11, logged with reasons | Query 3 |
| Dropout + replacement | Hana left after round 4; Dina took share 10 | Query 7 |
| Old arrears stay with the leaver | Hana owes rounds 1-4; Dina owes 5-9 | Query 2 |
| Guarantor covers a late payer | Mahmoud paid Khaled's round 5; Layla paid Youssef's round 7 | Queries 6, 10 |
| Partial payment | Fatma paid 600 + 400 for one contribution | Query 8 |
| Waived penalty | Nourhan's 150 EGP penalty, waived with a reason | Query 10 |
| Penalty-only debt | Mahmoud paid his whole contribution but owes a 30 EGP penalty | Query 2 |
| Member received the pot and still owes | Tarek took round 2 and is 2,790 EGP behind | Queries 1, 8 |
| Organizer covered short months | 5,100 EGP across four closed rounds | Query 5 |
| A person in two circles | Ahmed is in both; Sanaa organizes one and joins the other | Query 2 |

The database is built from [`tools/generate_seed.py`](tools/generate_seed.py) -- one deterministic source of truth -- not from hand-edited SQL.

## Twelve queries -- four required, eight extra

| # | Question | Required | Headline answer |
|---|----------|----------|-----------------|
| 1 | Members who received the pot but have not fully paid | **yes** | 7 members, 10,250 EGP still owed by pot receivers |
| 2 | Total owed by each member in each circle | **yes** | 18 memberships, including zero balances and penalty-only debts |
| 3 | Turn order after all swaps | **yes** | 2 swaps applied; Tarek now goes 2nd, Mona 9th |
| 4 | Late payments per member | **yes** | 10 members late/overdue; Khaled 4 late + 2 overdue |
| 5 | Is each round's pot funded? | extra | Rounds 4, 6, 7, 8 short by 5,100 EGP in total |
| 6 | Guarantor exposure | extra | 4 guarantees, 2,500 EGP already covered |
| 7 | Dropout / replacement trail | extra | Hana kept 4 rounds, Dina took 5 |
| 8 | One member's full statement | extra | Tarek: running balance ends at 2,790 |
| 9 | Members with more than one share | extra | Karim: shares 11, 12 |
| 10 | Penalty ledger + accruing penalties | extra | 13 posted, 1 waived |
| 11 | Integrity checks | extra | All 6 checks: 0 violations |
| 12 | Current round collection | extra | 4 of 12 shares paid (4,000 / 12,000) |

Full SQL with comments: [`sql/04_queries.sql`](sql/04_queries.sql). Saved output: [`sql/outputs/queries_output.txt`](sql/outputs/queries_output.txt).

## The interactive ledger

[`site/app.html`](site/app.html) is a working demo of the book, not a screenshot:

- **9 views** -- dashboard, members, rounds & turns, payments, penalties, guarantees, statements, proofs (Q1-Q4 recomputed in the browser), account & settings.
- **Real rules in the browser** -- recording a late payment posts a penalty with the same formula as the SQL trigger; a swap rewrites the live turn order and logs history; a waiver requires a reason.
- **Light / dark / auto**, five accent colours, compact density, motion off by default, and an as-of date that changes every overdue calculation.
- **Local-first** -- edits live in `localStorage`; export/import JSON, reset to seed, no network.
- **Mobile-first** -- the sidebar becomes a scrolling tab strip; tables scroll with hidden scrollbars; the page never scrolls sideways.
- **Keyboard shortcuts** -- `T` theme, `P` payment, `S` swap, `Esc` close.

The app data is exported from the SQLite database by [`tools/export_demo_data.py`](tools/export_demo_data.py), so the demo and the SQL can never disagree.

## The website

[`site/index.html`](site/index.html) -- open it directly or serve the folder.

| Page | Content |
|------|---------|
| `index.html` | Story, stats, feature cards, E-R preview, query highlights |
| `model.html` | The whole solution document |
| `database.html` | E-R, logical model and normalization |
| `queries.html` | All twelve query results |
| `problems.html` | The problems log |
| `app.html` | The interactive ledger |
| `features.html` | The complete feature inventory |
| `about.html` | About, tools, credits and license |

It is generated by [`tools/build_site.py`](tools/build_site.py) from the Markdown documents plus a shared layout, so the site cannot drift from the deliverables.

## Quick start

Requirements: **SQLite 3** and **Python 3**. Only the site build needs the `markdown` package.

```bash
git clone https://github.com/Ahmedbakr78/gam3eya-information-modeling.git
cd gam3eya-information-modeling

# 1. rebuild the database, run the integrity checks, all 12 queries, save outputs
./tools/run_all.sh

# 2. open the proof pack
less sql/outputs/queries_output.txt

# 3. serve the website (or just open site/index.html)
python3 -m http.server 8000 --directory site
# -> http://localhost:8000
```

Every step on its own:

```bash
python3 tools/generate_seed.py     # regenerate sql/02_seed.sql from the story
python3 tools/export_demo_data.py # refresh the demo app's JSON from the database
python3 tools/build_site.py       # rebuild the website from the docs
```

## Repository map

```text
.
├── README.md
├── LICENSE
├── CONTRIBUTING.md
├── CHANGELOG.md
├── docs/
│   ├── 01-solution-document.md   # deliverable 1
│   ├── 03-er-diagram.md          # deliverable 2 (E-R)
│   ├── 04-logical-model.md       # deliverable 2 (relational, 3NF)
│   ├── 05-normalization.md       # deliverable 2 (UNF -> 3NF x2 + audit)
│   ├── 06-problems-faced.md      # deliverable 3
│   ├── 07-query-results.md       # deliverable 4 (queries + results)
│   └── assets/banner.svg
├── sql/
│   ├── 01_schema.sql             # DDL: 14 tables, 7 triggers, constraints
│   ├── 02_seed.sql              # 409 rows (generated)
│   ├── 03_views.sql             # 5 reporting views
│   ├── 04_queries.sql           # 12 queries
│   └── outputs/                 # saved proof (schema, counts, results, FK check)
├── tools/
│   ├── generate_seed.py
│   ├── export_demo_data.py
│   ├── build_site.py
│   └── run_all.sh
└── site/
    ├── _layout.html
    ├── src/                     # page fragments + the hand-drawn E-R SVG
    ├── assets/css/style.css     # the design system (light + dark)
    ├── assets/js/site.js        # theme, menu, progress, copy
    ├── assets/js/app.js        # the interactive ledger
    ├── assets/js/demo-data.js  # exported database rows
    └── *.html                   # built pages
```

## Documentation index

| Document | Also on the site |
|----------|------------------|
| [Solution document](docs/01-solution-document.md) | [model.html](site/model.html) |
| [E-R diagram](docs/03-er-diagram.md) | [database.html](site/database.html) |
| [Logical model](docs/04-logical-model.md) | [database.html](site/database.html) |
| [Normalization](docs/05-normalization.md) | [database.html](site/database.html) |
| [Query results](docs/07-query-results.md) | [queries.html](site/queries.html) |
| [Problems faced](docs/06-problems-faced.md) | [problems.html](site/problems.html) |
| [Feature inventory](site/features.html) | [features.html](site/features.html) |
| [About & credits](site/about.html) | [about.html](site/about.html) |

## Verification

What was actually checked, not claimed:

```text
$ PRAGMA foreign_key_check;              -- no output = no violations
$ SELECT COUNT(*) FROM integrity checks; -- all six checks return 0
```

- **Referential integrity** -- `PRAGMA foreign_key_check` is empty after the full seed.
- **Business integrity** -- six cross-checks in query 11 (payout receiver vs turn holder, share/round circle, overpayment, duplicate share numbers, cross-circle membership, duplicate payout): all zero.
- **Browser checks** -- every page and app view loads with no console errors; all 8 pages have zero horizontal overflow from 320 px to 1280 px; the app tabs, payment form, automatic penalty, turn swap, waiver and settings were exercised in a real browser.
- **Lighthouse** -- home and app: Accessibility 100, Best Practices 100, SEO 100.
- **Reproducibility** -- `tools/run_all.sh` rebuilds the database from nothing and regenerates every saved output.

## Problems faced

Ten entries in [`docs/06-problems-faced.md`](docs/06-problems-faced.md). Highlights:

- A trigger rejected one bad round row, and the error surfaced three tables later (multi-row INSERTs are atomic).
- The "original holder" of a transferred share showed the *new* holder -- current state cannot answer a historical question.
- `.param set :as_of 2026-12-09` silently became the integer **2005** (SQL arithmetic), breaking every date comparison.
- A member who paid late but still owed a penalty was misclassified as "overdue" -- principal and penalty were mixed in one balance.
- Three problems are left **unsolved on purpose** (payout-vs-turn history, guarantee exposure over time, REAL money), each with an explanation of why.

## Surprise-change drill

The instructor adds one new rule at the discussion. Our drill (example rules and exactly what would change):

| New rule (example) | Entity classes | Relationships / tables | Model changes |
|--------------------|----------------|------------------------|---------------|
| "The organizer takes a 2% fee from every pot." | `circle` (new `organizer_fee_pct`), `payout` (fee amount) | payout → circle via round | Add `fee_amount` to payout (or a `fee` table); pot balance query subtracts it; app shows net pot. |
| "A member may rejoin a circle after dropping out." | `membership` | membership ↔ share via transfer | Replace `UNIQUE (circle_id, person_id)` with a partial unique index on active memberships; a rejoin is a new membership + transfer. |
| "Guarantees expire after six months." | `guarantee` (period already exists) | guarantee → membership | Add a rule/trigger comparing `started_on` + 6 months; exposure view joins contribution dates to the period. |
| "Penalties are per day and change monthly." | `penalty` (already has date/amount) | penalty → contribution | No schema change; the trigger reads the rate from the circle, and a rate-history table would be the only addition. |

We answer with the impacted classes, relationships and tables **before** touching the database -- then implement.

## Limitations (honest list)

1. **Money is `REAL`.** Exact for whole EGP, not for 0.10. Production should use integer piasters (documented as D11).
2. **Guarantee exposure is an upper bound.** The view sums the member's whole balance, even rounds outside the guarantee period, because the business rule for that case is not in the story.
3. **Payout receiver vs turn holder is checked, not constrained.** The turn order at payout time is history; enforcing it needs a `turn_order_history` table. Query 11 checks today's consistency.
4. **Single-user, no authentication.** The app is a local demo; the database has no users or permissions.
5. **The as-of date is a parameter.** Saved query output is stamped with 2026-12-09; rerun with another date to change what counts as overdue.

## Tech stack

| Layer | Choice |
|-------|--------|
| Database | SQLite 3 (standard SQL, no server) |
| Modelling | Chen-style E-R, relational notation, 3NF proof |
| Docs | Markdown + Mermaid (rendered by GitHub) |
| Web app | Vanilla HTML, CSS and JavaScript -- no framework, no CDN, no tracker |
| Build | Python 3: seed generator, data exporter, static site builder |
| Design | Custom design tokens, light/dark themes, inline SVG icon set |

## License

[AGPL-3.0](LICENSE) © 2026 Ahmed Abobakr.

## Author

**Ahmed Abobakr** -- full-stack developer · browser-extension craftsman · privacy-first builder.

[GitHub](https://github.com/Ahmedbakr78) · [Project repository](https://github.com/Ahmedbakr78/gam3eya-information-modeling)

<div dir="rtl" align="right">

**بالعربي:** مشروع نمذجة معلومات لجمعية دوّارة. النموذج فيه ١٤ جدولًا في الصورة الطبيعية الثالثة (3NF)، وقاعدة بيانات SQLite جاهزة للتشغيل مع القيود والمُشغِّلات (Triggers)، وبيانات تجريبية فيها كل الحالات الصعبة: تبديل الأدوار، عضو يملك حصتين، منسحب وبديل، ضامن يدفع عن متأخر، غرامة ملغاة، ودفع جزئي. وفيه ١٢ استعلامًا لإثبات النموذج، وتطبيق ويب تفاعلي بوضعين فاتح وداكن يعمل على الموبايل والكمبيوتر.

</div>

---

<p align="center"><sub>Built to be explained: every table, query, trigger and line of app code has a reason written next to it.</sub></p>
