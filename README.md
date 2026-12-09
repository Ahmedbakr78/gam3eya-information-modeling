<p align="center">
  <img src="docs/assets/banner.svg" alt="Gam'eya Model -- 14 relations, 12 queries, 100,327 rows, 3NF" width="100%">
</p>

<h1 align="center">
  <img src="site/assets/img/logo.png" alt="Gam'eya Model logo" width="72"><br/>
  Gam'eya Model
</h1>
<h3 align="center">A rotating savings circle, modeled to 3NF -- and rebuilt as an interactive ledger.</h3>

<p align="center">
  <a href="sql/01_schema.sql"><img alt="SQLite 3" src="https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white"></a>
  <a href="docs/05-normalization.md"><img alt="3NF" src="https://img.shields.io/badge/schema-3NF-0e7c6b"></a>
  <a href="sql/01_schema.sql"><img alt="14 relations" src="https://img.shields.io/badge/relations-14-6b7280"></a>
  <a href="sql/01_schema.sql"><img alt="7 triggers and 5 views" src="https://img.shields.io/badge/triggers-7_%C2%B7_views-5-b7791f"></a>
  <a href="sql/04_queries.sql"><img alt="12 proof queries" src="https://img.shields.io/badge/proof_queries-12-b7791f"></a>
  <a href="sql/outputs/row_counts.txt"><img alt="100,327 seeded rows" src="https://img.shields.io/badge/seeded_rows-100327-6b7280"></a>
  <a href="site/app.html"><img alt="Runs offline" src="https://img.shields.io/badge/runs-offline-0e7c6b"></a>
  <a href="LICENSE"><img alt="AGPL-3.0 License" src="https://img.shields.io/badge/license-AGPL--3.0-0e7c6b"></a>
  <a href="https://github.com/Ahmedbakr78/gam3eya-information-modeling/releases"><img alt="Release v1.6.0" src="https://img.shields.io/badge/release-v1.6.0-0e7c6b"></a>
</p>

<p align="center">
  <a href="https://ahmedbakr78.github.io/gam3eya-information-modeling/"><b>Website</b></a> ·
  <a href="https://ahmedbakr78.github.io/gam3eya-information-modeling/app.html"><b>Ledger app</b></a> ·
  <a href="docs/01-solution-document.md"><b>Solution document</b></a> ·
  <a href="sql/04_queries.sql"><b>SQL</b></a> ·
  <a href="docs/06-problems-faced.md"><b>Problems faced</b></a> ·
  <a href="CHANGELOG.md"><b>Changelog</b></a>
</p>

---

**Gam'eya** (جمعية) is the rotating savings circle half of Egypt runs without a bank: twelve people pay 1,000 EGP a month and one member takes the 12,000 EGP pot each month, in an agreed order. The institution is simple. The **book** is not: turns get swapped, a member holds two shares, someone drops out after taking the pot, a guarantor covers a late payer, and the organizer keeps it all in a notebook.

This project models that business end to end -- **14 relations in 3NF**, a runnable **SQLite** schema with keys, checks and triggers, **100,327 rows** of deliberately messy sample data, **12 proof queries**, and a **light/dark web app** that runs the same database in the browser. No frameworks, no server, no trackers.

<details>
<summary><b>Table of contents</b></summary>

- [What this is](#what-this-is)
- [The model at a glance](#the-model-at-a-glance)
- [How the pieces fit together](#how-the-pieces-fit-together)
- [One round, step by step](#one-round-step-by-step)
- [Life of a share](#life-of-a-share)
- [What a balance means](#what-a-balance-means)
- [The decisions that make the model work](#the-decisions-that-make-the-model-work)
- [The data is deliberately messy](#the-data-is-deliberately-messy)
- [Twelve queries -- four required, eight extra](#twelve-queries--four-required-eight-extra)
- [Normalization, in one picture](#normalization-in-one-picture)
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
- [Releases and versioning](#releases-and-versioning)
- [Roadmap](#roadmap)
- [FAQ](#faq)
- [Glossary](#glossary)
- [Community](#community)
- [License](#license)
- [Author](#author)

</details>

## What this is

A complete information-modeling project, not a snippet: the business analysis, the conceptual and logical model, the normalization proof, the runnable database, the sample data, the queries that prove the model, and a website and app that present all of it.

| Question | Short answer |
|----------|--------------|
| **What is modeled?** | A gam'eya: people, circles, memberships, shares, transfers, turns, swaps, rounds, contributions, guarantees, payments, penalties, payouts and audit events. |
| **How complete is it?** | 14 relations in 3NF, 7 triggers, 5 views, 100,327 seed rows, 12 queries with saved output, 9 website pages, a 9-view app running real SQLite. |
| **What can I run?** | `./tools/run_all.sh` rebuilds the database and every saved proof output. `make serve` opens the website. |
| **What do I need?** | SQLite 3 and Python 3. Nothing else at runtime. |
| **Who is it for?** | Anyone learning or teaching information modeling, database designers curious about ROSCA domains, and developers who like small, dependency-free web apps. |

**Who this is for**

- **Students and instructors of information modeling** -- a full worked example: interview questions, assumptions, entity identity, relationships written as two sentences, design decisions with rejected alternatives, and a normalization proof.
- **Database designers** -- a realistic domain with genuinely awkward cases (transfers, historical responsibility, derived balances, M:N guarantees with periods) solved in a small schema.
- **Gam'eya / ROSCA builders** -- a starting point for the book-keeping model behind a rotating savings product.
- **Web developers** -- a zero-dependency site and app built from design tokens, with themes, keyboard shortcuts and local-first state.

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

The 14 relations group naturally into four concerns -- people, time, money, and trust:

```mermaid
flowchart TB
    subgraph PEOPLE["People and roles"]
        P["person<br/>any human in the book"]
        M["membership<br/>a person in one circle"]
        G["guarantee<br/>a person backs a membership"]
    end
    subgraph TIME["Time and order"]
        C["circle<br/>one gam'eya"]
        S["share<br/>the rotating unit"]
        ST["share_transfer<br/>dropout / replacement"]
        T["turn<br/>position in the payout order"]
        TS["turn_swap<br/>immutable swap log"]
        R["round<br/>one month: collection + pot"]
    end
    subgraph MONEY["Money"]
        CO["contribution<br/>what one share owes in one round"]
        PA["payment<br/>money received, with receipt"]
        PE["penalty<br/>posted or waived charge"]
        PO["payout<br/>the pot handed over"]
    end
    subgraph TRUST["Audit"]
        AE["audit_event<br/>who changed what, when"]
    end
    P --> M
    C --> M
    C --> S
    M --> S
    S --> ST
    C --> T
    S --> T
    T --> TS
    C --> R
    T --> R
    R --> CO
    S --> CO
    M --> CO
    P --> G
    M --> G
    CO --> PA
    P --> PA
    CO --> PE
    R --> PO
    P --> PO
    P --> AE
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

## How the pieces fit together

Nothing in the repository is hand-maintained twice. The story generates the seed, the seed builds the database, the database exports the app's data, and the documents build the website:

```mermaid
flowchart LR
    subgraph SRC["One source of truth"]
        GEN["tools/generate_seed.py<br/>the sample story in code"]
    end
    subgraph SQL["SQLite"]
        SCHEMA["sql/01_schema.sql<br/>14 tables · 7 triggers"]
        SEED["sql/02_seed.sql<br/>100,327 rows"]
        VIEWS["sql/03_views.sql<br/>5 views"]
        QUERIES["sql/04_queries.sql<br/>12 queries"]
        RUN["tools/run_all.sh"]
        DB[("gam3eya.db<br/>build artifact")]
        OUT["sql/outputs/<br/>schema · counts · results · FK check"]
    end
    subgraph WEB["Website and app"]
        APPSQL["tools/export_app_sql.py"]
        BUNDLE["site/assets/js/app-sql.js<br/>schema · views · sample"]
        BUILD["tools/build_site.py"]
        SITE["site/*.html<br/>11 pages"]
        APP["app.html<br/>interactive ledger"]
    end
    GEN --> SEED
    SCHEMA --> RUN
    SEED --> RUN
    VIEWS --> RUN
    QUERIES --> RUN
    RUN --> DB
    RUN --> OUT
    DB --> APPSQL --> BUNDLE --> APP
    APP --> IDB[("IndexedDB<br/>the browser database")]
    OUT --> BUILD
    BUILD --> SITE
```

- **The story lives once**, in `tools/generate_seed.py`. Re-running it produces the same 100,327 rows.
- **The database is disposable.** `gam3eya.db` is a build artifact and is git-ignored; `sql/outputs/` keeps the proof.
- **The app cannot disagree with SQL**, because it runs the same schema, views and triggers in the browser on SQLite compiled to WebAssembly -- and the sample rows are optional.
- **The site cannot drift from the docs**, because it is generated from the Markdown deliverables.

## One round, step by step

How a month moves through the model -- and where the triggers intervene:

```mermaid
sequenceDiagram
    autonumber
    actor MEM as Member (share holder)
    actor ORG as Organizer
    participant DB as SQLite
    participant TRG as Triggers
    participant APP as Web app
    MEM->>ORG: pays the monthly amount (or an instalment)
    ORG->>DB: INSERT payment (amount, receipt, method, payer)
    DB->>TRG: row inserted
    TRG-->>DB: same-circle and guarantee checks
    TRG-->>DB: late penalty posted if overdue (days × rate, cap 300)
    DB-->>APP: v_contribution_balance reflects paid, penalty, balance
    ORG->>DB: open the round (one per turn)
    DB->>DB: INSERT one contribution per share
    ORG->>DB: INSERT payout for the round's turn holder
    APP->>DB: read v_pot_round
    DB-->>APP: expected vs collected vs paid out
    Note over ORG,APP: a short month is visible as a shortfall,<br/>not hidden -- the organizer carries it
```

## Life of a share

A share is not a row that changes owner silently. Transfers are events, and old obligations do not move with the share:

```mermaid
flowchart LR
    A["share 10 created<br/>holder: Hana"] --> B["rounds 1-4<br/>Hana is responsible"]
    B --> C{"Hana drops out<br/>after round 4"}
    C -- "share_transfer<br/>2026-08-01" --> D["share 10 moves to Dina"]
    C --> E["rounds 1-4 stay Hana's arrears<br/>contribution.responsible_membership_id"]
    D --> F["rounds 5-9<br/>Dina is responsible"]
    F --> G["future turn and payout<br/>move with the share"]
```

This is the model's sharpest decision: **the holder today is not the person who owed yesterday**. Deriving responsibility from the current holder would silently move Hana's debt to Dina. Query 7 proves the trail; query 2 proves each side's balance.

## What a balance means

Balances are never stored. They are derived from contributions, payments and penalties, so they cannot drift:

```mermaid
flowchart TD
    C["contribution<br/>amount_due"] --> B{"balance =<br/>amount_due + posted penalties − payments"}
    B -- "0" --> SET["settled"]
    B -- "> 0, some paid" --> PART["partially paid"]
    B -- "> 0, none paid" --> UNPAID["unpaid"]
    C --> D{"due_date < as-of date?"}
    D -- yes --> LATE["late / overdue"]
    D -- no --> ON["on time"]
    PEN["penalty<br/>waived = 0"] --> B
    WAIVE["penalty<br/>waived = 1 + reason"] -. "excluded" .-> B
```

- `v_contribution_balance` -- one row per contribution: due, paid, penalties, balance.
- `v_member_circle_balance` -- one row per membership: totals and outstanding.
- `v_turn_order` -- live order next to the agreed order.
- `v_pot_round` -- expected, collected, penalties and pot paid per round.
- `v_guarantee_exposure` -- what a guaranteed member owes and what the guarantor covered.

The app's as-of date changes every overdue calculation; the saved output is stamped `2026-12-09`.

## The decisions that make the model work

1. **A share is an entity, not a `share_count` column.** A member with two shares has two turns and two contributions per round; a count column cannot carry either. Karim holds shares 11 and 12 in the sample data.
2. **A contribution remembers who owed it.** `contribution.responsible_membership_id` is the membership registered when the round opened. When Hana left and Dina replaced her, Hana kept the four opened rounds and Dina took the five remaining ones. Deriving this from today's share holder would be wrong.
3. **The agreed order and the live order are both stored.** `turn.original_share_id` + `turn.current_share_id` + the immutable `turn_swap` log can answer "who goes when now" *and* "why".
4. **Payments are rows, not a flag.** Partial payments, guarantor payers, methods and receipts all survive; a contribution is settled when the sum of its payments reaches the amount due.
5. **Guarantees are M:N with a period.** The same person can guarantee several members, and a member can have several guarantors over time.
6. **The pot is a commitment.** The organizer pays the fixed pot even when the month's collection is short. Query 5 measures the shortfall instead of hiding it.

Full reasoning, alternatives rejected and why: [`docs/01-solution-document.md` §7](docs/01-solution-document.md#7-design-decisions-and-the-alternatives-we-rejected).

## The data is deliberately messy

The sample story is not a happy path. It has 422 circles, 2,010 people and 3,800 shares (100,327 rows); the sharpest examples come from Gam'eya El-Nour, the 12-share circle the documents follow.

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

Row counts in the seed:

| Table | Rows | Table | Rows |
|-------|-----:|-------|-----:|
| `person` | 2,010 | `payment` | 36,276 |
| `circle` | 422 | `penalty` | 5,755 |
| `membership` | 3,878 | `payout` | 3,776 |
| `share` | 3,800 | `round` | 3,800 |
| `turn` | 3,800 | `contribution` | 36,166 |
| `guarantee` | 144 | `turn_swap` | 142 |
| `share_transfer` | 105 | `audit_event` | 253 |
| | | **total** | **100,327** |

## Twelve queries -- four required, eight extra

| # | Question | Required | Headline answer |
|---|----------|----------|-----------------|
| 1 | Members who received the pot but have not fully paid | **yes** | 3,195 member-circle pairs, 2,181,170 EGP still owed by pot receivers |
| 2 | Total owed by each member in each circle | **yes** | 3,878 memberships, including zero balances and penalty-only debts |
| 3 | Turn order after all swaps | **yes** | 142 swaps in the book; in circle 1 Tarek goes 2nd and Mona 9th |
| 4 | Late payments per member | **yes** | 3,391 members late/overdue; Khaled still 4 late + 2 overdue |
| 5 | Is each round's pot funded? | extra | Rounds 4, 6, 7, 8 short by 5,100 EGP in total |
| 6 | Guarantor exposure | extra | 144 guarantees, 32,600 EGP already covered |
| 7 | Dropout / replacement trail | extra | 105 transfers; Hana kept 4 rounds, Dina took 5 |
| 8 | One member's full statement | extra | Tarek: running balance ends at 2,790 |
| 9 | Members with more than one share | extra | 27 members; Karim holds shares 11 and 12 |
| 10 | Penalty ledger + accruing penalties | extra | 5,755 penalties, 819 waived |
| 11 | Integrity checks | extra | All 6 checks: 0 violations |
| 12 | Current round collection | extra | 4 of 12 shares paid (4,000 / 12,000) |

The queries are not a random list -- each one answers a question the organizer actually asks:

```mermaid
flowchart LR
    subgraph REQUIRED["Required four"]
        Q1["Q1 · pot received, not paid"]
        Q2["Q2 · owed per member per circle"]
        Q3["Q3 · turn order after swaps"]
        Q4["Q4 · late payments per member"]
    end
    subgraph EXTRA["Extra eight"]
        Q5["Q5 · is the pot funded?"]
        Q6["Q6 · guarantor exposure"]
        Q7["Q7 · dropout trail"]
        Q8["Q8 · member statement"]
        Q9["Q9 · multiple shares"]
        Q10["Q10 · penalty ledger"]
        Q11["Q11 · integrity checks"]
        Q12["Q12 · current round"]
    end
    subgraph STORY["The question behind it"]
        S1["Did someone take the money and stop paying?"]
        S2["Who owes what, right now?"]
        S3["Who goes next, and why?"]
        S4["Who is late?"]
        S5["Is the organizer covering a short month?"]
        S6["What is a guarantor exposed to?"]
        S7["Who is responsible for which rounds?"]
        S8["Can one member's whole history be audited?"]
        S9["Who pays twice per round?"]
        S10["What penalties exist, and were they fair?"]
        S11["Does the book agree with itself?"]
        S12["Where are we this month?"]
    end
    Q1 --> S1
    Q2 --> S2
    Q3 --> S3
    Q4 --> S4
    Q5 --> S5
    Q6 --> S6
    Q7 --> S7
    Q8 --> S8
    Q9 --> S9
    Q10 --> S10
    Q11 --> S11
    Q12 --> S12
```

Full SQL with comments: [`sql/04_queries.sql`](sql/04_queries.sql). Saved output: [`sql/outputs/queries_output.txt`](sql/outputs/queries_output.txt).

## Normalization, in one picture

Two raw forms -- the notebook page and the turn/swap sheet -- are taken from UNF to 3NF step by step, then all 14 relations are audited:

```mermaid
flowchart LR
    UNF["UNF<br/>the notebook page<br/>repeating member × month cells"] --> F1["1NF<br/>atomic values<br/>one fact per cell"]
    F1 --> F2["2NF<br/>no partial dependency<br/>on part of a key"]
    F2 --> F3["3NF<br/>no transitive dependency<br/>between non-key attributes"]
    F3 --> AUDIT["audit of all 14 relations<br/>key → whole key → nothing but the key"]
    AUDIT --> DONE["proven 3NF<br/>plus 5 derived views"]
```

The full walk-through with the rejected alternatives is in [`docs/05-normalization.md`](docs/05-normalization.md).

## The interactive ledger

[`site/app.html`](site/app.html) is a working implementation of the book, not a screenshot:

- **9 views** -- dashboard, members, rounds & turns, payments, penalties, guarantees, statements, proofs (Q1-Q4 recomputed in the browser), account & settings.
- **Real rules in the browser** -- recording a late payment posts a penalty with the same formula as the SQL trigger; a swap rewrites the live turn order and logs history; a waiver requires a reason.
- **Real ledger operations** -- record a pot payout, open the next round, transfer a share, add a guarantee and edit the circle settings, each as a SQL transaction with an audit event.
- **The feature list lives in the app** -- Account & settings lists everything the app can do, grouped and checked; there is no separate Features page.
- **Light / dark / auto**, five accent colours, compact density, motion off by default, and an as-of date that changes every overdue calculation.
- **Real persistence** -- the SQLite file lives in IndexedDB; export/import the `.sqlite` file, load the optional sample, or clear it. No network.
- **Mobile-first** -- the sidebar becomes a scrolling tab strip; tables scroll with hidden scrollbars; the page never scrolls sideways.
- **Keyboard shortcuts** -- `T` theme, `P` payment, `S` swap, `G` guarantee, `R` refresh, `?` the full list, `Esc` close.

```mermaid
flowchart LR
    subgraph APP["app.html -- 9 views"]
        DASH["dashboard"]
        MEMBERS["members"]
        ROUNDS["rounds and turns"]
        PAYMENTS["payments"]
        PENALTIES["penalties"]
        GUARANTEES["guarantees"]
        STATEMENTS["statements"]
        PROOFS["proofs Q1-Q4"]
        SETTINGS["account and settings"]
    end
    SEED["app-sql.js<br/>schema + views + optional sample"] --> APP
    STORE[("IndexedDB<br/>SQLite file")] <--> APP
    APP --> JSON["export / import .sqlite"]
    APP --> RULES["SQL statements<br/>penalty · swap · waiver"]
    RULES --> STORE
```

The browser app runs the real schema in SQLite (WebAssembly); [`tools/export_app_sql.py`](tools/export_app_sql.py) bundles the DDL, views and optional sample into it, so the app and the SQL can never disagree.

## The website

The site is live at **<https://ahmedbakr78.github.io/gam3eya-information-modeling/>** -- or open [`site/index.html`](site/index.html) directly.

```mermaid
flowchart TD
    HOME["index.html<br/>story · stats · E-R preview"] --> MODEL["model.html<br/>the solution document"]
    HOME --> DB["database.html<br/>E-R · logical model · 3NF"]
    HOME --> QUERIES["queries.html<br/>all 12 results"]
    HOME --> PROBLEMS["problems.html<br/>the problems log"]
    HOME --> APP["app.html<br/>interactive ledger"]
    HOME --> ARCH["architecture.html<br/>data-flow diagrams"]
    HOME --> DEFENSE["defense.html<br/>Q&A + change drill"]
    HOME --> ABOUT["about.html<br/>tools · credits · license"]
```

| Page | Content |
|------|---------|
| `index.html` | Story, stats, feature cards, E-R preview, query highlights |
| `model.html` | The whole solution document |
| `database.html` | E-R, logical model and normalization |
| `queries.html` | All twelve query results |
| `problems.html` | The problems log |
| `app.html` | The interactive ledger |
| `architecture.html` | Data flow, build pipeline, payment sequence and lifecycle diagrams |
| `defense.html` | Expected discussion questions with answers and the change drill |
| `about.html` | About, tools, credits and license |

It is generated by [`tools/build_site.py`](tools/build_site.py) from the Markdown documents plus a shared layout, so the site cannot drift from the deliverables. The deployment workflow is in [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

## Quick start

Requirements: **SQLite 3** and **Python 3**. Only the site build needs the `markdown` package.

```bash
git clone https://github.com/Ahmedbakr78/gam3eya-information-modeling.git
cd gam3eya-information-modeling

# one script: build the book, the database, the app bundle and the site, then serve
./run.sh                     # http://localhost:8000
./run.sh --no-serve          # build only
./run.sh --serve-only        # serve an existing build
./run.sh --host 0.0.0.0      # open it from your phone on the same Wi-Fi

# 1. rebuild the database, run the integrity checks, all 12 queries, save outputs
./tools/run_all.sh

# 2. open the proof pack
less sql/outputs/queries_output.txt

# 3. serve the website (or just open site/index.html)
python3 -m http.server 8000 --directory site
# -> http://localhost:8000
```

Or with `make`:

| Command | What it does |
|---------|--------------|
| `make db` | Rebuild the database, run the checks, refresh `sql/outputs/` |
| `make site` | Rebuild `site/*.html` from the docs and src fragments |
| `make app-data` | Refresh the app's exported rows from the database |
| `make serve` | Serve the website at `http://localhost:8000` |
| `make check` | Verify links and anchors in the built site and docs |
| `make all` | `make db` + `make site` |
| `make clean` | Remove the local database artifacts |

Every step on its own:

```bash
python3 tools/generate_seed.py     # regenerate sql/02_seed.sql from the story
python3 tools/export_app_sql.py   # refresh the SQL bundle the browser app runs
python3 tools/build_site.py       # rebuild the website from the docs
```

## Repository map

```text
.
├── README.md
├── LICENSE
├── CONTRIBUTING.md
├── CHANGELOG.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md
├── CITATION.cff
├── Makefile
├── run.sh                        # build + serve the whole project
├── .github/
│   ├── workflows/pages.yml       # deploys site/ to GitHub Pages
│   ├── ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── README.md                # documentation index and reading order
│   ├── 01-solution-document.md   # deliverable 1
│   ├── 03-er-diagram.md          # deliverable 2 (E-R)
│   ├── 04-logical-model.md       # deliverable 2 (relational, 3NF)
│   ├── 05-normalization.md       # deliverable 2 (UNF -> 3NF x2 + audit)
│   ├── 06-problems-faced.md      # deliverable 3
│   ├── 07-query-results.md       # deliverable 4 (queries + results)
│   ├── 08-architecture.md        # data flow, pipeline, lifecycles
│   ├── 09-defense-guide.md       # expected questions + change drill
│   └── assets/banner.svg
├── sql/
│   ├── README.md                # schema, views, queries, outputs
│   ├── 01_schema.sql             # DDL: 14 tables, 7 triggers, constraints
│   ├── 02_seed.sql              # 100,327 rows (generated)
│   ├── 03_views.sql             # 5 reporting views
│   ├── 04_queries.sql           # 12 queries
│   └── outputs/                 # saved proof (schema, counts, results, FK check)
├── tools/
│   ├── README.md                # what each script reads and writes
│   ├── generate_seed.py
│   ├── export_app_sql.py
│   ├── build_site.py
│   ├── check_links.py
│   └── run_all.sh
└── site/
    ├── README.md                # pages, app architecture, design system
    ├── _layout.html
    ├── src/                     # page fragments + the hand-drawn E-R SVG
    ├── assets/css/style.css     # the design system (light + dark)
    ├── assets/js/site.js        # theme, menu, progress, copy
    ├── assets/js/app.js        # the interactive ledger
    ├── assets/js/app-sql.js    # schema + views + sample for the browser
    ├── assets/js/vendor/        # vendored Mermaid + sql.js (MIT)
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
| [Architecture](docs/08-architecture.md) | [architecture.html](site/architecture.html) |
| [Defense guide](docs/09-defense-guide.md) | [defense.html](site/defense.html) |
| [About & credits](site/about.html) | [about.html](site/about.html) |

Folder guides: [`docs/README.md`](docs/README.md) · [`sql/README.md`](sql/README.md) · [`tools/README.md`](tools/README.md) · [`site/README.md`](site/README.md).

**Suggested reading order**

1. **Five minutes:** this README, then `site/index.html` and `site/app.html`.
2. **The model:** `docs/01-solution-document.md` → `docs/03-er-diagram.md` → `docs/04-logical-model.md` → `docs/05-normalization.md`.
3. **The proof:** `sql/01_schema.sql` → `sql/04_queries.sql` → `sql/outputs/queries_output.txt`.
4. **The build:** `tools/run_all.sh` → `tools/generate_seed.py` → `tools/build_site.py`.

## Verification

What was actually checked, not claimed:

```text
$ PRAGMA foreign_key_check;              -- no output = no violations
$ SELECT COUNT(*) FROM integrity checks; -- all six checks return 0
```

- **Referential integrity** -- `PRAGMA foreign_key_check` is empty after the full seed.
- **Business integrity** -- six cross-checks in query 11 (payout receiver vs turn holder, share/round circle, overpayment, duplicate share numbers, cross-circle membership, duplicate payout): all zero.
- **Browser checks** -- every page and app view loads with no console errors; all 11 pages have zero horizontal overflow from 320 px to 1280 px; the app tabs, payment form, automatic penalty, turn swap, waiver and settings were exercised in a real browser.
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
4. **Single-user, no authentication.** The app is a local single-user tool; the database has no users or permissions.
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
| CI/CD | GitHub Actions → GitHub Pages (static deployment) |

## Releases and versioning

Versioning follows [Semantic Versioning](https://semver.org/), and the history follows [Keep a Changelog](https://keepachangelog.com/). Every release is on the [releases page](https://github.com/Ahmedbakr78/gam3eya-information-modeling/releases).

| Version | Date | Summary |
|---------|------|---------|
| **v1.6.0** | 2026-12-10 | Hundred-thousand-row edition: the sample book grows to 100,327 rows across 422 circles, names stay realistic, and the live dashboard gains cash-flow, arrears-ageing, collection-quality and database-snapshot diagrams. |
| **v1.5.0** | 2026-12-09 | Full-app edition: pot payouts, opening the next round, share transfers, guarantees, circle settings and CSV export; the feature inventory now lives inside the app. The Features and Library pages are gone. |
| **v1.4.0** | 2026-12-09 | Huge-book edition: the sample grows to 23,887 rows, and the dashboard gains live SQL panels, donuts, penalty trends, circle health and insights. No schema changes. |
| **v1.3.0** | 2026-12-09 | Real app: SQLite in the browser (sql.js), IndexedDB persistence, setup wizard, optional sample, SQL proofs, .sqlite import/export. No model changes. |
| **v1.2.1** | 2026-12-09 | Brand identity: logo mark, favicons, web manifest and social preview. No model changes. |
| **v1.2.0** | 2026-12-09 | Deep-dive edition: architecture diagrams, defense guide, library page, offline Mermaid rendering, per-folder guides. No model changes. |
| **v1.1.0** | 2026-12-09 | Documentation edition: expanded README, folder guides, community files, Pages deployment. No model changes. |
| **v1.0.0** | 2026-12-09 | First complete release: model, database, proof pack, website and app. |

The database schema is versioned with the repo; `sql/outputs/schema.sql` is the exact schema of the last verified build.

## Roadmap

Ideas, not promises -- each one maps to a documented limitation:

- [ ] Store money as integer piasters (D11).
- [ ] Add `turn_order_history` so payout-vs-turn is constrained, not just checked.
- [ ] Filter guarantee exposure by the guarantee period.
- [ ] Add authentication and multi-user support to the app.
- [ ] Add an Arabic UI locale and RTL layout for the app.
- [ ] Export member statements as PDF.
- [ ] Port the schema to PostgreSQL and keep SQLite as the local default.
- [ ] Add a property-based test that the views and the seed always agree.

## FAQ

**What is a gam'eya?**
A rotating savings and credit association (ROSCA) common in Egypt. Members contribute a fixed amount monthly and one member takes the whole pot each month, in an agreed order.

**Why SQLite?**
The project must run with one command on any machine, with no server, user or password. The SQL is standard; the model itself is DBMS-independent.

**Why is money stored as `REAL`?**
For readability in a teaching project. It is exact for whole EGP but not for fractions; the production alternative -- integer piasters -- is documented and on the roadmap.

**Do I need a server for the app?**
No. The app is static, but it runs a real SQLite database in the browser (WebAssembly); the file is stored in IndexedDB and can be exported as `.sqlite`.

**Is the data real?**
No. It is a deterministic synthetic story generated by `tools/generate_seed.py`, designed to contain every awkward case.

**Can I reuse the model for another ROSCA variant?**
Yes -- the domain entities (circle, share, turn, round, contribution, payout) are generic. The README's "surprise-change drill" shows how rule changes map to schema changes.

**Where do I start reading?**
See the reading order above, or `docs/README.md` for the documentation map.

**How do I run the proof?**
`./tools/run_all.sh`, then open `sql/outputs/queries_output.txt`.

## Glossary

| Term | Meaning |
|------|---------|
| **Gam'eya** (جمعية) | An Egyptian rotating savings circle; a ROSCA. |
| **ROSCA** | Rotating Savings and Credit Association -- the generic name. |
| **Circle** | One gam'eya: a fixed monthly amount, a set of shares and an organizer. |
| **Share** | The rotating unit: one contribution per round and one turn in the payout order. |
| **Turn** | A position in the payout order; it decides who receives a given round's pot. |
| **Round** | One month of one circle: collect contributions, pay one pot. |
| **Pot** | The payout of a round: shares × monthly contribution. |
| **Contribution** | What one share owes in one round. |
| **Payout** | The pot handed to the round's turn holder. |
| **Guarantee** | A person's promise to cover a membership for a period. |
| **Penalty** | A charge for lateness, posted automatically or waived with a reason. |
| **UNF / 1NF / 2NF / 3NF** | Normal forms: from a raw repeating form to no partial or transitive dependencies. |
| **View** | A saved query that derives a fact (balance, exposure, funding) instead of storing it. |
| **Trigger** | Database code that enforces a rule when rows change. |

## Community

- [Contributing guide](CONTRIBUTING.md) -- how to report, propose and submit changes.
- [Security policy](SECURITY.md) -- how to report a vulnerability privately.
- [Code of conduct](CODE_OF_CONDUCT.md) -- the standard this project expects.
- [Citation metadata](CITATION.cff) -- how to cite the project.
- [Changelog](CHANGELOG.md) -- every notable change, release by release.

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
