<p align="center">
  <img src="docs/assets/banner.svg" alt="Gam'eya Model -- 14 relations, 12 queries, 102,459 rows, 3NF" width="100%">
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
  <a href="sql/01_schema.sql"><img alt="29 triggers and 5 views" src="https://img.shields.io/badge/triggers-29_%C2%B7_views-5-b7791f"></a>
  <a href="sql/04_queries.sql"><img alt="12 proof queries" src="https://img.shields.io/badge/proof_queries-12-b7791f"></a>
  <a href="site/app.html"><img alt="11 app views" src="https://img.shields.io/badge/app_views-11-0e7c6b"></a>
  <a href="site/app.html"><img alt="68 app features" src="https://img.shields.io/badge/features-68-0e7c6b"></a>
  <a href="tools/test_constraints.sh"><img alt="59 constraint checks" src="https://img.shields.io/badge/constraint_checks-59-b7791f"></a>
  <a href="sql/outputs/row_counts.txt"><img alt="102,459 seeded rows" src="https://img.shields.io/badge/seeded_rows-102459-6b7280"></a>
  <a href="site/app.html"><img alt="Runs offline" src="https://img.shields.io/badge/runs-offline-0e7c6b"></a>
  <a href="LICENSE"><img alt="AGPL-3.0 License" src="https://img.shields.io/badge/license-AGPL--3.0-0e7c6b"></a>
  <a href="https://github.com/Ahmedbakr78/gam3eya-information-modeling/releases"><img alt="Release v1.8.1" src="https://img.shields.io/badge/release-v1.8.1-0e7c6b"></a>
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

This project models that business end to end -- **14 relations in 3NF**, a runnable **SQLite** schema with keys, checks and triggers, **102,459 rows** of deliberately messy sample data, **12 proof queries**, and a **light/dark web app** that runs the same database in the browser. No frameworks, no server, no trackers.

<details>
<summary><b>Table of contents</b></summary>

- [What this is](#what-this-is)
- [A look at it](#a-look-at-it)
- [The project in one picture](#the-project-in-one-picture)
- [The model at a glance](#the-model-at-a-glance)
- [Numbers that matter](#numbers-that-matter)
- [How the pieces fit together](#how-the-pieces-fit-together)
- [Who is who in the book](#who-is-who-in-the-book)
- [One round, step by step](#one-round-step-by-step)
- [Life of a share](#life-of-a-share)
- [Life of a contribution](#life-of-a-contribution)
- [What a balance means](#what-a-balance-means)
- [The decisions that make the model work](#the-decisions-that-make-the-model-work)
- [The data is deliberately messy](#the-data-is-deliberately-messy)
- [Meet Circle 1: the story in rows](#meet-circle-1-the-story-in-rows)
- [Twelve queries: four required, eight extra](#twelve-queries-four-required-eight-extra)
- [Normalization, in one picture](#normalization-in-one-picture)
- [The interactive ledger](#the-interactive-ledger)
- [The website](#the-website)
- [The platform behind the book (bonus system design)](#the-platform-behind-the-book-bonus-system-design)
- [A reading path for every visitor](#a-reading-path-for-every-visitor)
- [Quick start](#quick-start)
- [Repository map](#repository-map)
- [Data dictionary at a glance](#data-dictionary-at-a-glance)
- [Documentation index](#documentation-index)
- [Verification](#verification)
- [Problems faced](#problems-faced)
- [Surprise-change drill](#surprise-change-drill)
- [Limitations (honest list)](#limitations-honest-list)
- [Tech stack](#tech-stack)
- [Design system](#design-system)
- [Performance and scale](#performance-and-scale)
- [Privacy and security](#privacy-and-security)
- [Portability](#portability)
- [Teaching notes](#teaching-notes)
- [Releases and versioning](#releases-and-versioning)
- [Topics and tags](#topics-and-tags)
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
| **How complete is it?** | 14 relations in 3NF, 29 triggers, 5 views, 102,459 seed rows, 12 queries with saved output, a bonus 6-service system design, a data dictionary, a Circle 1 story, 12 website pages, and an 11-view app with 68 features running real SQLite. |
| **What can I run?** | `./tools/run_all.sh` rebuilds the database and every saved proof output. `make serve` opens the website. |
| **What do I need?** | SQLite 3 and Python 3. Nothing else at runtime. |
| **Who is it for?** | Anyone learning or teaching information modeling, database designers curious about ROSCA domains, and developers who like small, dependency-free web apps. |

**Who this is for**

- **Students and instructors of information modeling** -- a full worked example: interview questions, assumptions, entity identity, relationships written as two sentences, design decisions with rejected alternatives, and a normalization proof.
- **Database designers** -- a realistic domain with genuinely awkward cases (transfers, historical responsibility, derived balances, M:N guarantees with periods) solved in a small schema.
- **Gam'eya / ROSCA builders** -- a starting point for the book-keeping model behind a rotating savings product.
- **Web developers** -- a zero-dependency site and app built from design tokens, with themes, keyboard shortcuts and local-first state.

## A look at it

All six screenshots are real captures of the built site and app, not mockups:

| The website | The ledger app -- light |
|---|---|
| ![The website home page](site/assets/img/screenshots/home.jpeg) | ![The ledger app dashboard in light mode](site/assets/img/screenshots/app-light.jpeg) |
| **The ledger app -- dark** | **The ledger app -- mobile (390 px)** |
| ![The ledger app dashboard in dark mode](site/assets/img/screenshots/app-dark.jpeg) | ![The ledger app on a phone-width viewport](site/assets/img/screenshots/mobile.jpeg) |
| **The database design** | **The system design (bonus)** |
| ![The database design page](site/assets/img/screenshots/database.jpeg) | ![The system design page](site/assets/img/screenshots/system-design.jpeg) |


## The project in one picture

```mermaid
flowchart TB
    BOOK["The organizer's notebook"]
    subgraph S["The story"]
        BOOK --> Q["12 client questions<br/>15 assumptions"]
        Q --> E["14 entity classes<br/>24 relationships"]
    end
    subgraph M["The model"]
        E --> L["Logical model<br/>14 relations in 3NF"]
        L --> N["Two raw forms<br/>UNF to 3NF, step by step"]
    end
    subgraph D["The database"]
        N --> DDL["SQLite DDL<br/>keys, checks, 29 triggers, 5 views"]
        DDL --> SEED["Deterministic seed<br/>102,459 rows"]
        SEED --> DB[("gam3eya.db<br/>8.0 MB")]
        DB --> P["12 proof queries<br/>10 integrity checks"]
    end
    subgraph W["The web"]
        DB --> BUNDLE["app-sql.js<br/>schema + views + sample"]
        BUNDLE --> APP["Ledger app<br/>11 views, 68 features, SQLite in the browser"]
        P --> SITE["Website<br/>12 pages"]
        APP --> SITE
    end
    P --> OUT["sql/outputs<br/>schema, counts, FK check, results"]
```

Every box is a real file or a real artefact in this repository: the story is in `docs/01-solution-document.md`, the model in `docs/03`-`05`, the database in `sql/`, the proof in `sql/outputs/`, and the web in `site/`. Nothing in the diagram is aspirational.

## The model at a glance

```mermaid
erDiagram
    PERSON ||--o{ MEMBERSHIP : joins
    CIRCLE ||--|{ MEMBERSHIP : has
    PERSON ||--o{ CIRCLE : organizes
    CIRCLE ||--|{ SHARE : owns
    MEMBERSHIP ||--o{ SHARE : holds
    SHARE ||--o{ SHARE_TRANSFER : moves_by
    CIRCLE ||--|{ TURN : has
    SHARE ||--o{ TURN : is_placed_on
    TURN ||--o{ TURN_SWAP : swapped_in
    CIRCLE ||--|{ ROUND : runs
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

## Numbers that matter

Every number below is reproducible from this repository -- counts from `sql/outputs/row_counts.txt` and sizes from the files on disk.

**The book**

| Measure | Value |
|---------|------:|
| Relations (tables) | 14 |
| Relationships described in words | 20 |
| Seed rows | 102,459 |
| People | 2,010 |
| Circles | 422 |
| Shares / turns / rounds | 3,800 each |
| Contributions | 36,166 |
| Payments | 36,277 |
| Penalties (819 waived) | 7,886 |
| Payouts | 3,776 |
| Guarantees | 144 |
| Share transfers | 105 |
| Turn swaps | 142 |
| Audit events | 253 |

**The build**

| Measure | Value |
|---------|------:|
| Reporting views | 5 |
| Integrity triggers | 29 |
| Proof queries | 12 (4 required + 8 extra) |
| Integrity checks | 10, all returning 0 |
| Constraint checks passing | 59 of 59 |
| App views | 11 |
| Built website pages | 12 |
| Database file | 8.0 MB |
| Browser SQL bundle (`app-sql.js`) | 6.6 MB |
| SQLite WebAssembly engine | 1.0 MB |
| Saved query log | 20,900 lines / 2.8 MB |
| Rebuild command | `./tools/run_all.sh` (a few seconds; not a benchmark) |

What matters is the shape: 100,000 rows are small enough for SQLite in a tab and large enough that the full scans in the views are real.

## How the pieces fit together

Nothing in the repository is hand-maintained twice. The story generates the seed, the seed builds the database, the database exports the app's data, and the documents build the website:

```mermaid
flowchart LR
    subgraph SRC["One source of truth"]
        GEN["tools/generate_seed.py<br/>the sample story in code"]
    end
    subgraph SQL["SQLite"]
        SCHEMA["sql/01_schema.sql<br/>14 tables · 29 triggers"]
        SEED["sql/02_seed.sql<br/>102,459 rows"]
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
        SITE["site/*.html<br/>12 pages"]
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

- **The story lives once**, in `tools/generate_seed.py`. Re-running it produces the same 102,459 rows.
- **The database is disposable.** `gam3eya.db` is a build artifact and is git-ignored; `sql/outputs/` keeps the proof.
- **The app cannot disagree with SQL**, because it runs the same schema, views and triggers in the browser on SQLite compiled to WebAssembly -- and the sample rows are optional.
- **The site cannot drift from the docs**, because it is generated from the Markdown deliverables.

### Triggers and views, mapped

```mermaid
flowchart LR
    subgraph WR["Writes"]
        RD["round"]
        CO["contribution"]
        SW["turn_swap"]
        TR["share_transfer"]
        PA["payment"]
    end
    subgraph TG["Triggers"]
        T1["trg_round_turn_same_circle"]
        T2["trg_contribution_same_circle"]
        T3["trg_swap_same_circle"]
        T4["trg_transfer_valid"]
        T5["trg_transfer_apply"]
        T6["trg_penalty_on_late_payment"]
        T7["trg_guarantee_payment_valid"]
    end
    subgraph GT["What they protect"]
        G1["a round's turn is in its circle"]
        G2["share, round and member agree"]
        G3["both swapped turns are in one circle"]
        G4["the sender really holds the share"]
        G5["the share moves to the new holder"]
        G6["one capped penalty for a late payment"]
        G7["a guarantee payment backs the owing member"]
    end
    RD --> T1 --> G1
    CO --> T2 --> G2
    SW --> T3 --> G3
    TR --> T4 --> G4
    TR --> T5 --> G5
    PA --> T6 --> G6
    PA --> T7 --> G7
```

```mermaid
flowchart LR
    BASE["base tables"] --> V1["v_contribution_balance"]
    V1 --> V2["v_member_circle_balance"]
    V1 --> V5["v_guarantee_exposure"]
    MONEY["round + payment + payout"] --> V4["v_pot_round"]
    TURNS["turn + turn_swap + share"] --> V3["v_turn_order"]
    V1 --> QA["Q1 · Q4 · Q8 · Q10 · Q11 · Q12"]
    V2 --> QB["Q2"]
    V3 --> QC["Q3"]
    V4 --> QD["Q5"]
    V5 --> QE["Q6"]
```

Two rules keep these honest:

- **A trigger names the rule it protects** in its `RAISE(ABORT, ...)` message, so a failed load says *which* rule, not just "constraint failed".
- **A view never stores a total.** It derives it from the tables, so a query and the app always agree with the base rows.

## Who is who in the book

The same human can wear several hats, so the model stores **people**, and puts the hats in relationships.

| Actor | What they are in the model | What they do in the story |
|-------|---------------------------|--------------------------|
| **Member** | `membership` of a `circle`, holding one or more `share`s | Pays a contribution every round, may receive the pot on their turn |
| **Organizer** | `circle.organizer_id` (a person) | Keeps the book, approves transfers and swaps, waives penalties, carries a short month |
| **Guarantor** | `guarantee` between a person and a membership | Promises to cover a member, may pay for them |
| **Replacement** | a second `membership` receiving a share by `share_transfer` | Takes the future rounds, not the leaver's old arrears |
| **The book** | `audit_event` plus the history tables | Remembers who changed what, when and why |

```mermaid
flowchart LR
    P["person<br/>one human"]
    P --> M["member<br/>via membership"]
    P --> O["organizer<br/>via circle.organizer_id"]
    P --> G["guarantor<br/>via guarantee"]
    M --> S["share<br/>the rotating unit"]
    S --> T["turn<br/>a position in the order"]
    T --> R["round<br/>one month"]
    R --> C["contribution<br/>what a share owes"]
    C --> PAY["payment<br/>money in"]
    R --> POT["payout<br/>pot out"]
    G --> PAY
    O -->|approves| TR["share_transfer"]
    TR --> S
```

This is why there is no `member` table, no `organizer` table and no `guarantor` table: they are roles, not different kinds of human. It is the same decision as D1 in the solution document.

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

## Life of a contribution

A contribution is not a flag that flips to "paid". It is classified from the payment rows and the due date -- by the views for SQL, and by the same rules in the app.

```mermaid
stateDiagram-v2
    [*] --> Pending: round opened, not due yet
    Pending --> PaidOnTime: paid in full before the due date
    Pending --> Partial: some money paid
    Pending --> Overdue: due date passed, nothing paid
    Partial --> PaidLate: the rest paid after the due date
    Partial --> PartialOverdue: due date passed, still short
    Overdue --> PaidLate: paid in full, late
    PartialOverdue --> PaidLate: paid in full, late
    PaidOnTime --> [*]
    PaidLate --> PenaltyPosted: the trigger posts one capped penalty
    PenaltyPosted --> Settled: the penalty is paid
    PenaltyPosted --> Waived: the organizer waives it, with a reason
    Waived --> [*]
    Settled --> [*]
```

- **Classified, never stored** -- `pending`, `paid_on_time`, `paid_late`, `partial_overdue`, `unpaid_overdue` are computed from `amount_paid`, `amount_due`, `last_paid_on` and `due_date`. There is no status column to drift.
- **Principal and penalty are separate** -- a member can be fully paid on the contribution and still owe a penalty; Q4 reports the two separately.
- **One penalty per contribution** -- the trigger posts it once; waiving is a human decision that keeps the amount for history.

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

The sample story is not a happy path. It has 422 circles, 2,010 people and 3,800 shares (102,459 rows); the sharpest examples come from Gam'eya El-Nour, the 12-share circle the documents follow.

| Awkward case | How it appears in the data | Where it is handled |
|--------------|----------------------------|---------------------|
| A member holds two shares | Karim holds shares 11 and 12 | Query 9 |
| Turn swaps | Turn 2 ↔ 9 and 5 ↔ 11, logged with reasons | Query 3 |
| Dropout + replacement | Hana left after round 4; Dina took share 10 | Query 7 |
| Old arrears stay with the leaver | Hana owes rounds 1-4; Dina owes 5-9 | Query 2 |
| Guarantor covers a late payer | Mahmoud paid Khaled's round 5; Layla paid Youssef's round 7 | Queries 6, 10 |
| Partial payment | Fatma paid 600 + 400 for round 6; Tarek paid 400 of 1,000 for round 7 | Statements view, Query 8 |
| Waived penalty | Nourhan's 150 EGP penalty, waived with a reason | Query 10 |
| Penalty-only debt | Khaled paid his whole contribution but owes a 30 EGP penalty | Query 2 |
| Member received the pot and still owes | Tarek took round 2 and is 3,090 EGP behind | Queries 1, 8 |
| Organizer covered short months | 5,100 EGP across four closed rounds | Query 5 |
| A person in several circles and roles | Ahmed is a member of 7 circles; Sanaa organizes 7 and is a member of others | Query 2 |

The database is built from [`tools/generate_seed.py`](tools/generate_seed.py) -- one deterministic source of truth -- not from hand-edited SQL.

Row counts in the seed:

| Table | Rows | Table | Rows |
|-------|-----:|-------|-----:|
| `person` | 2,010 | `payment` | 36,277 |
| `circle` | 422 | `penalty` | 7,886 |
| `membership` | 3,878 | `payout` | 3,776 |
| `share` | 3,800 | `round` | 3,800 |
| `turn` | 3,800 | `contribution` | 36,166 |
| `guarantee` | 144 | `turn_swap` | 142 |
| `share_transfer` | 105 | `audit_event` | 253 |
| | | **total** | **102,459** |

## Meet Circle 1: the story in rows

The sharpest data in the book is **Gam'eya El-Nour** (`circle_id = 1`), a 12-share circle organized by Sanaa Abdel-Rahman. The full narrative -- with diagrams, all thirteen membership balances, the guarantee sequence, the pot-funding chart and the statement bug it exposed -- is in [`docs/12-story-of-circle-one.md`](docs/12-story-of-circle-one.md) and on the site at [`story.html`](site/story.html). The short version:

| Fact | Value |
|------|-------|
| Circle / organizer | Gam'eya El-Nour / Sanaa Abdel-Rahman |
| Monthly contribution / late penalty | 1,000 EGP per share / 10 EGP per late day |
| Started / status | 2026-04-01 / active |
| People / memberships / shares | 12 / 13 / 12 (Karim Fouad holds shares 11 and 12) |
| Rounds opened | 9 (round 9 collecting on 2026-12-09); rounds 1-8 paid out, 96,000 EGP |
| Collected for rounds 1-9 | 95,020 EGP in 98 payments (85 bank transfer, 8 cash, 2 wallet, 3 guarantor) |
| Penalties | 16 rows, 2,710 EGP; 150 EGP waived, 2,560 EGP charged |
| Organizer cash covered | 5,100 EGP across rounds 4, 6, 7 and 8 |
| Outstanding / due / paid | 15,540 / 108,000 / 95,020 EGP; the books add up: 108,000 - 95,020 + 2,560 = 15,540 |

```mermaid
flowchart LR
    T0["2026-04-01<br/>round 1 opens"] --> T1["2026-04-04<br/>pot 12,000 to Ahmed"]
    T1 --> T2["2026-04-20<br/>swap 1: turns 2 and 9"]
    T2 --> T3["2026-05-04<br/>pot 12,000 to Tarek"]
    T3 --> T4["2026-07-15<br/>swap 2: turns 5 and 11"]
    T4 --> T5["2026-08-01<br/>Hana leaves; Dina takes share 10"]
    T5 --> T6["2026-08-04<br/>pot 12,000 to Karim"]
    T6 --> T7["2026-09-01<br/>Hana's guarantee called<br/>Sanaa pays 500 for round 4"]
    T7 --> T8["2026-11-04<br/>pot 12,000 to Salma"]
    T8 --> T9["2026-12-01<br/>round 9 due -- collecting<br/>4 of 12 paid"]
    T9 --> T10["2027-01-01 to 2027-03-01<br/>rounds 10, 11, 12 scheduled"]
```

**Five events that shaped the circle**

| Event | Date | What the rows record | Queries |
|-------|------|----------------------|---------|
| Swap 1 | 2026-04-20 | Turns 2 and 9: "Mona and Tarek agreed to exchange turns." Tarek took the round 2 pot (2026-05-04); Mona's share 2 now has turn 9 | Q3 |
| Swap 2 | 2026-07-15 | Turns 5 and 11: "Karim needed an earlier pot for a workshop; Youssef accepted the later turn." Karim took round 5 (2026-08-04); Youssef takes round 11 | Q3 |
| Dropout + replacement | 2026-08-01 | Hana Mostafa (membership 10) left after round 4; Dina Rashad (membership 12) took share 10, turn 10 and rounds 5-12. Hana still owes 880 EGP; Dina owes 1,060 EGP | Q7, Q2 |
| Called guarantee | 2026-09-01 | Sanaa's guarantee for Hana is `called`; payment 46 pays 500 EGP toward Hana's round 4 as `method = 'guarantor'`; Hana's remaining 880 EGP is still hers | Q6 |
| Round 9 today | 2026-12-09 | 4 of 12 shares paid (4,000 of 12,000); 8 overdue; pot belongs to Mona via swap 1 | Q12 |

**Pot funding, round by round**

| Round | Turn holder | Due | Pot paid | Collected | Organizer cash |
|------:|-------------|-----|---------:|----------:|---------------:|
| 1 | Ahmed Abobakr | 2026-04-01 | 12,000 | 12,000 | 0 |
| 2 | Tarek Nabil | 2026-05-01 | 12,000 | 12,120 | +120 surplus |
| 3 | Khaled Hassan | 2026-06-01 | 12,000 | 12,000 | 0 |
| 4 | Fatma Ibrahim | 2026-07-01 | 12,000 | 11,500 | **-500** |
| 5 | Karim Fouad | 2026-08-01 | 12,000 | 12,000 | 0 |
| 6 | Nourhan Samir | 2026-09-01 | 12,000 | 11,000 | **-1,000** |
| 7 | Omar Farouk | 2026-10-01 | 12,000 | 11,400 | **-600** |
| 8 | Salma Mahdy | 2026-11-01 | 12,000 | 9,000 | **-3,000** |
| 9 | Mona El-Sayed | 2026-12-01 | not yet | 4,000 | **-8,000 so far** |

**Tarek's fixed statement (Q8, circle 1 only):** he took the 12,000 EGP pot in round 2, paid rounds 1-6 on time, paid 400 of round 7 (19 days late, penalty 190), paid nothing in round 8 (penalty 300) or round 9 by the as-of date, and ends at **3,090 EGP** behind. Query 8 originally filtered only on `person_id`, merging Tarek's seven circles into a 6,350 EGP running balance; the circle filter is the fix logged as P11 in [`docs/06-problems-faced.md`](docs/06-problems-faced.md).

| Round | Due | Paid | Penalties | Balance after | Running balance |
|------:|----:|-----:|----------:|--------------:|----------------:|
| 1-6 | 6,000 | 6,000 | 0 | 0 | 0 |
| 7 | 1,000 | 400 | 190 | 790 | 790 |
| 8 | 1,000 | 0 | 300 | 1,300 | 2,090 |
| 9 | 1,000 | 0 | 0 | 1,000 | **3,090** |

**All twelve balances at a glance:** Tarek 3,090 · Youssef 2,600 · Khaled 2,520 · Karim 2,370 · Dina 1,060 · Fatma 1,020 · Nourhan 1,000 · Omar 1,000 · Hana 880 · Ahmed 0 · Mona 0 · Salma 0. Total **15,540 EGP**.

## Twelve queries: four required, eight extra

| # | Question | Required | Headline answer |
|---|----------|----------|-----------------|
| 1 | Members who received the pot but have not fully paid | **yes** | 3,195 member-circle pairs, 2,696,715 EGP still owed by pot receivers |
| 2 | Total owed by each member in each circle | **yes** | 3,878 memberships, including zero balances and penalty-only debts |
| 3 | Turn order after all swaps | **yes** | 142 swaps in the book; in circle 1 Tarek goes 2nd and Mona 9th |
| 4 | Late payments per member | **yes** | 3,389 member-circle rows late/overdue; Khaled still 4 late + 2 overdue |
| 5 | Is each round's pot funded? | extra | Rounds 4, 6, 7, 8 short by 5,100 EGP in total |
| 6 | Guarantor exposure | extra | 144 guarantees, 32,600 EGP already covered |
| 7 | Dropout / replacement trail | extra | 105 transfers; Hana kept 4 rounds, Dina took 5 |
| 8 | One member's full statement (circle 1) | extra | Tarek: pot in round 2, running balance ends at 3,090 after round 9 |
| 9 | Members with more than one share | extra | 27 members; Karim holds shares 11 and 12 |
| 10 | Penalty ledger + accruing penalties | extra | 7,886 penalties, 819 waived |
| 11 | Integrity checks | extra | All 10 checks: 0 violations |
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

- **11 views** -- dashboard, members, rounds & turns, payments, penalties, guarantees, statements, proofs (Q1-Q4 recomputed in the browser), activity log, account & settings, and a read-only SQL console.
- **Real rules in the browser** -- recording a late payment runs the same SQL trigger, which posts the capped penalty; a swap rewrites the live turn order and logs history; a waiver requires a reason.
- **Real ledger operations** -- record a pot payout, open the next round, transfer a share, add a guarantee, call or release a guarantee, and edit the circle settings, each as a SQL transaction with an audit event.
- **Undo last change** -- every write keeps the database image from before the transaction; the last ten stay in memory and one click (`U`) restores the previous state.
- **SQL console** -- write your own read-only `SELECT`, `WITH`, `PRAGMA`, `EXPLAIN` or `VALUES` query, run it with `Ctrl + Enter`, see rows and timing, copy a sample query, or export the result as CSV. A guard blocks writes and multiple statements.
- **The feature list lives in the app** -- Account & settings lists all **68 features** in 10 groups, with a search box and a live count; there is no separate Features page.
- **Power controls** -- privacy mode (`H`) masks every amount on screen, a compact icon-only sidebar, a silent reload from the database, one-click diagnostics for a bug report, and undo snapshots.
- **White light mode and deep ink dark mode** -- plus auto, seven accent colours (teal, indigo, amber, rose, green, sky, violet), three appearance presets (Paper, Ink, High contrast), normal or large text, rounded or square corners, compact density, motion off by default, and an as-of date that changes every overdue calculation.
- **More controls** -- default payment method (cash, bank, wallet), statements oldest or newest round first, confirm destructive actions, zebra tables, tab counts, sticky or flowing sidebar, feature search, reset preferences.
- **Real persistence** -- the SQLite file lives in IndexedDB; export/import the `.sqlite` file, export JSON, download or copy the DDL, load the optional sample, or clear it. No network.
- **Mobile-first** -- the sidebar becomes a clean pill tab strip with labels, toolbars wrap instead of hiding buttons, tables scroll inside their box with hidden scrollbars, and the page never scrolls sideways.
- **Silent reloads** -- views re-render instantly: no spinners, no page transitions, no jump, no scroll animation.
- **Keyboard shortcuts** -- `T` theme, `H` privacy, `P` payment, `S` swap, `G` guarantee, `U` undo, `Q` SQL console, `R` refresh, `/` search, `1-0` views, `?` the full list, `Esc` close.

```mermaid
flowchart LR
    subgraph APP["app.html -- 11 views"]
        DASH["dashboard"]
        MEMBERS["members"]
        ROUNDS["rounds and turns"]
        PAYMENTS["payments"]
        PENALTIES["penalties"]
        GUARANTEES["guarantees"]
        STATEMENTS["statements"]
        PROOFS["proofs Q1-Q4"]
        ACTIVITY["activity log"]
        SETTINGS["account and settings<br/>68-feature list"]
        SQLVIEW["SQL console<br/>read-only"]
    end
    SEED["app-sql.js<br/>schema + views + optional sample"] --> APP
    STORE[("IndexedDB<br/>SQLite file")] <--> APP
    APP --> JSON["export / import .sqlite"]
    APP --> RULES["SQL statements<br/>penalty · swap · waiver · guarantee"]
    APP --> UNDO["undo snapshots<br/>last 10 writes"]
    SQLVIEW --> STORE
    RULES --> STORE
```

### The 68 features, by group

| Group | Features | Examples |
|-------|---------:|----------|
| Circles & members | 6 | create a circle, switch circles, several shares per member, share transfer, guarantees with a period, member statements |
| Rounds & turns | 5 | open the next round, live turn order, swap turns, pot payout, upcoming rounds |
| Money | 6 | full or partial payments, automatic late penalty, waive with a reason, penalty ledger, guarantor payments, derived balances |
| Proofs & checks | 4 | Q1-Q4 in the browser, see and copy the SQL, CSV export, integrity checks |
| Account controls | 10 | theme, accents, density, motion, contrast, money and dates, reading options, privacy mode, compact sidebar, as-of date, start view and page size |
| Data | 7 | local-first storage, export `.sqlite`, export JSON, import `.sqlite`, schema on demand, diagnostics, sample or empty |
| Experience | 6 | silent reloads, keyboard shortcuts, mobile-first layout, offline use, console API, light and dark |
| Power tools | 8 | SQL console, eight sample queries, query CSV, undo the last change, call a guarantee, release a guarantee, live integrity checks, safe SQL guard |
| More appearance | 8 | seven accents, clean white mode, three presets, text size, corner style, quick theme button, feature search, grouped feature count |
| More filters | 8 | circle picker search, member search and sort, payment filters, penalty filters, guarantee status filter, activity search, paging, print-ready statement |

The full list is rendered and checked inside the app under **Account & settings**; it is generated from the same `FEATURES` array the code documents, so a feature cannot be listed twice or silently dropped.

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
    HOME --> SYS["system-design.html<br/>services · patterns · security"]
    HOME --> DICT["data-dictionary.html<br/>every column explained"]
    HOME --> STORY["story.html<br/>Circle 1 in rows + diagrams"]
    HOME --> DEFENSE["defense.html<br/>Q&A + change drill"]
    HOME --> ABOUT["about.html<br/>tools · credits · license"]
```
The site has **12 pages**, all reachable from the footer on every page.

| Page | Content |
|------|---------|
| `index.html` | Story, stats, feature cards, E-R preview, query highlights |
| `model.html` | The whole solution document |
| `database.html` | E-R, logical model and normalization |
| `queries.html` | All twelve query results |
| `problems.html` | The problems log (13 entries) |
| `app.html` | The interactive ledger |
| `architecture.html` | Data flow, build pipeline, payment sequence and lifecycle diagrams |
| `system-design.html` | Bonus system design: six services, patterns, critical flow and security |
| `data-dictionary.html` | Every relation and column, the five views and the 29 triggers grouped |
| `story.html` | The Circle 1 story: cast, swaps, dropout, guarantees, pot funding and Tarek's statement |
| `defense.html` | Expected discussion questions with answers and the change drill |
| `about.html` | About, tools, credits, topics and license |

It is generated by [`tools/build_site.py`](tools/build_site.py) from the Markdown documents plus a shared layout, so the site cannot drift from the deliverables. The deployment workflow is in [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

## The platform behind the book (bonus system design)

The 14 relations describe one circle's book. The bonus system design ([`docs/10-system-design.md`](docs/10-system-design.md), [`system-design.html`](site/system-design.html); submission version of at most 8 pages: [`submission/system-design.pdf`](submission/system-design.pdf)) splits the same model into **six services** with clear ownership: each of the 14 relations has exactly one writing service, every service has its own database, and services talk through a broker. Four patterns carry the design -- two architectural and two object-oriented:

| Service | Owns (sole writer) | One-line job |
|---------|-------------------|--------------|
| **Identity** | `person` | Every human in the book: member, organizer or guarantor |
| **Circle** | `circle`, `membership`, `share`, `share_transfer` | Enrolment, shares, dropouts and transfers |
| **Schedule** | `turn`, `turn_swap`, `round` | Payout order, swaps and monthly rounds |
| **Payments** | `contribution`, `payment`, `penalty`, `payout` | Every pound in and out, and the obligations behind it |
| **Guarantee** | `guarantee` | Who stands behind whom, for how long, and the exposure |
| **Audit & Notification** | `audit_event` | Who changed what, and telling the right people |

| Pattern | Kind | What it solves here |
|---------|------|---------------------|
| **API Gateway** | architectural | One door for web, mobile, organizer admin and the payment-provider webhook: OIDC check, rate limit, routing, signature check |
| **Publish–Subscribe** | architectural | A payment fans out to statements, audit, guarantee exposure and notifications through an outbox and broker -- a dead SMS provider never blocks a payment |
| **State** | object-oriented | A round's legal moves (`scheduled -> collecting -> paid_out -> closed`) live in a `Round` aggregate, not in scattered checks |
| **Strategy** | object-oriented | The penalty policy (`PerDay`, `CappedPerDay`, `FlatFee`, `NoPenalty`) is chosen from circle settings behind one `PenaltyPolicy` interface |

```mermaid
flowchart LR
    C["Web · mobile · organizer admin"] -->|"HTTPS/REST"| GW["API Gateway<br/>OIDC · rate limit · routing"]
    GW --> ID["Identity<br/>person"]
    GW --> CI["Circle<br/>circle · membership · share · transfer"]
    GW --> SC["Schedule<br/>turn · turn_swap · round"]
    GW --> PA["Payments<br/>contribution · payment · penalty · payout"]
    GW --> GU["Guarantee<br/>guarantee"]
    GW --> AU["Audit & Notification<br/>audit_event"]
    ID -.->|"events"| BUS{{"Message broker"}}
    CI -.->|"events"| BUS
    SC -.->|"events"| BUS
    PA -.->|"events"| BUS
    GU -.->|"events"| BUS
    BUS -.->|"audit · notifications · projections"| AU
    PA -->|"charge / verify"| PSP["Payment provider"]
```

The document also includes the architecture diagram (every arrow labelled), a cross-service query (Q2 across Identity, Circle and Payments), the critical payment sequence with the provider and a failure table, and the role/security matrix (who may see what). Internal tables such as `swap_stage`, projections and the outbox are named and owned; they are not model relations.

## A reading path for every visitor

```mermaid
flowchart LR
    YOU["You are here"] --> README["README.md<br/>5 minutes"]
    README --> IDEA["The idea<br/>index.html"]
    README --> MODEL["The model<br/>model.html"]
    README --> DB["The schema<br/>database.html"]
    README --> PROOF["The proof<br/>queries.html"]
    README --> APP["The app<br/>app.html"]
    MODEL --> NORM["Normalization<br/>database.html"]
    DB --> NORM
    PROOF --> PROBLEMS["Problems faced<br/>problems.html"]
    APP --> DEFENSE["Defense guide<br/>defense.html"]
    subgraph WHO["Who reads what"]
        S["Student"] --> MODEL
        S --> NORM
        I["Instructor"] --> PROBLEMS
        I --> DEFENSE
        DEV["Developer"] --> APP
        DEV --> DB
        R["ROSCA builder"] --> MODEL
        R --> APP
    end
```

| If you have... | Read |
|----------------|------|
| 5 minutes | This README, then `site/index.html` |
| A database question | `docs/03-er-diagram.md` -> `docs/04-logical-model.md` -> `docs/05-normalization.md` |
| A "does it really work?" question | `sql/04_queries.sql` -> `sql/outputs/queries_output.txt` -> `site/queries.html` |
| A browser | `site/app.html` -- create a circle or load the sample, then record a payment |
| A discussion to survive | `docs/09-defense-guide.md` -- questions, answers and the change drill |
| A teaching plan | "Teaching notes" below, plus `docs/README.md` |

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
| `make test` | Run 59 checks against a disposable copy; every bad write must be rejected |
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
├── SUBMISSION.md                 # cover sheet + one-page project summary
├── LICENSE
├── CONTRIBUTING.md
├── CHANGELOG.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md
├── CITATION.cff
├── Makefile
├── run.sh                        # build + serve the whole project
├── .github/
│   ├── MAINTAINERS.md            # repo identity, topics and release playbook
│   ├── releases/v1.8.0.md        # release notes by version
│   ├── releases/v1.7.0.md
│   ├── workflows/ci.yml          # rebuild, query, link and constraint checks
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
│   ├── 10-system-design.md       # bonus: services, patterns, flow, security
│   ├── 10-system-design-submission.md # bonus, condensed to at most 8 pages
│   ├── 11-data-dictionary.md     # every column, rule, trigger and owner
│   ├── 12-story-of-circle-one.md # Gam'eya El-Nour told through its rows
│   └── assets/banner.svg
├── submission/
│   └── system-design.pdf        # bonus: the 8-page-limit document, printed from docs/
├── sql/
│   ├── README.md                # schema, views, queries, outputs
│   ├── 01_schema.sql             # DDL: 14 tables, 29 triggers, constraints
│   ├── 02_seed.sql              # 102,459 rows (generated)
│   ├── 03_views.sql             # 5 reporting views
│   ├── 04_queries.sql           # 12 queries
│   └── outputs/                 # saved proof + its README (schema, counts, results, FK check)
├── tools/
│   ├── README.md                # what each script reads and writes
│   ├── generate_seed.py
│   ├── export_app_sql.py
│   ├── build_site.py
│   ├── check_links.py
│   ├── build_submission_pdf.py  # prints submission/system-design.pdf (needs Chrome)
│   ├── test_constraints.sh      # 59 checks: bad writes rejected, valid ones accepted
│   ├── test_trigger_coverage.sh # mutation test: every trigger is exercised
│   └── run_all.sh
└── site/
    ├── README.md                # pages, app architecture, design system
    ├── _layout.html
    ├── src/                     # page fragments + the hand-drawn E-R SVG
    ├── assets/README.md         # what is hand-written and what is generated
    ├── assets/css/style.css     # the design system (light + dark)
    ├── assets/js/site.js       # theme, menu, progress, copy
    ├── assets/js/app.js        # the interactive ledger
    ├── assets/js/app-sql.js    # schema + views + sample for the browser
    ├── assets/js/vendor/       # vendored Mermaid + sql.js (MIT)
    └── *.html                  # built pages
```

## Data dictionary at a glance

Every relation, every column, its type, constraints, triggers and owner service is in [`docs/11-data-dictionary.md`](docs/11-data-dictionary.md) (and [`data-dictionary.html`](site/data-dictionary.html)). This is the one-screen map:

| # | Relation | Owner | Sample rows | One line |
|---|----------|-------|------------:|----------|
| 1 | `person` | Identity | 2,010 | Any human: member, organizer or guarantor |
| 2 | `circle` | Circle | 422 | One gam'eya: amount, penalty rate, organizer |
| 3 | `membership` | Circle | 3,878 | A person's participation in one circle |
| 4 | `share` | Circle | 3,800 | The rotating unit: one contribution and one turn per round |
| 5 | `share_transfer` | Circle | 105 | Dropout/replacement event moving a share |
| 6 | `turn` | Schedule | 3,800 | A position in the payout order (original + current share) |
| 7 | `turn_swap` | Schedule | 142 | Immutable record of two turns exchanged, with a reason |
| 8 | `round` | Schedule | 3,800 | One month: collection + one pot |
| 9 | `contribution` | Payments | 36,166 | What one share owes in one round, and who owes it |
| 10 | `guarantee` | Guarantee | 144 | A person backing a membership for a period |
| 11 | `payment` | Payments | 36,277 | Money received against one contribution |
| 12 | `penalty` | Payments | 7,886 | A charge on a contribution, posted or waived |
| 13 | `payout` | Payments | 3,776 | The pot handed over for one round |
| 14 | `audit_event` | Audit & Notification | 253 | Who changed what, when |
| | **Total** | | **102,459** | |

- **5 views** derive the numbers instead of storing them: `v_contribution_balance`, `v_member_circle_balance`, `v_turn_order`, `v_pot_round`, `v_guarantee_exposure`.
- **29 triggers** enforce what CHECKs cannot: date validity, cross-circle consistency, payout = pot and receiver, guarantee period covering payments, penalty posting and waivers, swap side effects, audit trail.
- **59 constraint checks** in [`tools/test_constraints.sh`](tools/test_constraints.sh) try to break those rules (every bad write must fail) and check the seed's chronology; `swap_stage` is an internal trigger buffer, not a 15th relation.
- **10 integrity checks** in Query 11 return 0 violations on the seeded book.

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
| [System design (bonus)](docs/10-system-design.md) | [system-design.html](site/system-design.html) |
| [Data dictionary](docs/11-data-dictionary.md) | [data-dictionary.html](site/data-dictionary.html) |
| [Circle 1 story](docs/12-story-of-circle-one.md) | [story.html](site/story.html) |
| [About & credits](site/about.html) | [about.html](site/about.html) |

Folder guides: [`docs/README.md`](docs/README.md) · [`sql/README.md`](sql/README.md) · [`sql/outputs/README.md`](sql/outputs/README.md) · [`tools/README.md`](tools/README.md) · [`site/README.md`](site/README.md) · [`site/assets/README.md`](site/assets/README.md) · [`.github/MAINTAINERS.md`](.github/MAINTAINERS.md).

**Suggested reading order**

1. **Five minutes:** this README, then `site/index.html` and `site/app.html`.
2. **The model:** `docs/01-solution-document.md` → `docs/03-er-diagram.md` → `docs/04-logical-model.md` → `docs/05-normalization.md`.
3. **The proof:** `sql/01_schema.sql` → `sql/04_queries.sql` → `sql/outputs/queries_output.txt`.
4. **The build:** `tools/run_all.sh` → `tools/generate_seed.py` → `tools/build_site.py`.

## Verification

What was actually checked, not claimed:

```text
$ PRAGMA foreign_key_check;              -- no output = no violations
$ SELECT COUNT(*) FROM integrity checks; -- all ten checks return 0
```

- **Referential integrity** -- `PRAGMA foreign_key_check` is empty after the full seed.
- **Business integrity** -- ten cross-checks in query 11 (payout receiver vs turn holder, share/round circle, overpayment, duplicate share numbers, cross-circle membership, duplicate payout, two turns on one share, penalty from another contribution, transfer to a dropped member, self-guarantee): all zero.
- **Constraint tests** -- `./tools/test_constraints.sh` runs 59 checks on a disposable copy (negative amounts, impossible dates, duplicate keys, cross-circle rows, stale transfer holder, uncovered guarantee payment); all are rejected, and the valid transfer and waiver are accepted.
- **Trigger coverage** -- `./tools/test_trigger_coverage.sh` drops each of the 29 triggers in turn; every drop makes the suite fail, so no trigger is untested.
- **Browser checks** -- every page and app view loads with no console errors; Mermaid diagrams render on the pages that contain them (system design, architecture, database, data dictionary, story); tables scroll inside their own box on narrow screens; the app tabs, payment form, automatic penalty, turn swap, waiver and settings were exercised in a real browser.
- **Reproducibility** -- `tools/run_all.sh` rebuilds the database from nothing and regenerates every saved output.

## Problems faced

Thirteen entries in [`docs/06-problems-faced.md`](docs/06-problems-faced.md). Highlights:

- A trigger rejected one bad round row, and the error surfaced three tables later (multi-row INSERTs are atomic).
- The "original holder" of a transferred share showed the *new* holder -- current state cannot answer a historical question.
- `.param set :as_of 2026-12-09` silently became the integer **2005** (SQL arithmetic), breaking every date comparison.
- A member who paid late but still owed a penalty was misclassified as "overdue" -- principal and penalty were mixed in one balance.
- Q8 filtered one member but not one circle, merging Tarek's seven circles into a meaningless 6,350 EGP balance; the circle filter gives his true **3,090 EGP** (P11).
- Mermaid class diagrams showed "Syntax error in text" because `innerHTML` ate the `<<interface>>` stereotype; reading `textContent` and 500 px caps fixed them (P12).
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
3. **The turn order keeps no as-of-date history.** The payout receiver is enforced against the live order (`trg_payout_valid`) and paid-out turns cannot be swapped (`trg_swap_not_paid`), but answering "what was the order on date X?" from the schema alone would need a `turn_order_history` table.
4. **Single-user, no authentication.** The app is a local single-user tool; the database has no users or permissions.
5. **The as-of date is a parameter.** Saved query output is stamped with 2026-12-09; rerun with another date to change what counts as overdue.

## Tech stack

| Layer | Choice |
|-------|--------|
| Database | SQLite 3 (standard SQL, no server) |
| Modelling | Crow's-foot E-R (Mermaid), relational notation, 3NF proof |
| Docs | Markdown + Mermaid (rendered by GitHub) |
| Web app | Vanilla HTML, CSS and JavaScript -- no framework, no CDN, no tracker |
| Build | Python 3: seed generator, data exporter, static site builder |
| Design | Custom design tokens, light/dark themes, inline SVG icon set |
| CI/CD | GitHub Actions → GitHub Pages (static deployment) |

**Sources and credits.** Built with SQLite 3, sql.js (MIT), Mermaid (MIT), Python-Markdown (BSD-3-Clause) and OpenCode with AI coding agents for pair-programming, review and the documentation audit. The bundled third-party components are listed with their licences in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md); each tool and how it was used is in [`docs/01-solution-document.md` §10](docs/01-solution-document.md#10-sources-and-tools-used).

## Design system

The website and app share one stylesheet (`site/assets/css/style.css`, ~1,000 lines) built from tokens, not from a framework.

| Token group | Light | Dark |
|-------------|-------|------|
| Canvas | warm paper `#f5f3ee` | deep ink `#0a0e13` |
| Surface | white `#ffffff` | `#121923` |
| Text | `#0f141a` | `#e9eef4` |
| Accent | teal `#0e7c6b` (or indigo, amber, rose, green) | the same five, lightened |
| Semantic | gold for late, red for overdue, green for paid | tuned for dark contrast |
| Radius | 9 / 14 / 22 px | same |
| Type | display serif, UI sans, mono for SQL and IDs | same |

Principles the design follows:

- **No external assets** -- system font stack, inline SVG icons, no icon font, no CDN, no tracker.
- **Mobile-first** -- one column below 900 px; the app sidebar becomes a single scrolling tab strip; tables scroll inside their own box.
- **No visible scrollbars** -- the brief is enforced globally, while every scroll container still works with touch, wheel and keyboard.
- **Both themes are first-class** -- charts use CSS variables, so the same SVG is legible on paper and on ink; high contrast is an option.
- **Silent by default** -- the app has no transitions or animations unless motion is explicitly enabled.
- **Accessible markup** -- landmarks, skip link, labelled controls, `aria-selected` tabs, focus-visible rings, 44 px touch targets on phones.

The whole component set is small: header, chips, buttons, panels, KPI cards, data tables, tabs, turn lists, modals, toasts, donuts, bars, gauges and the circle picker.

## Performance and scale

| Artifact | Size / value |
|----------|-------------:|
| Database file (schema + 102,459 seed rows + 5 views) | 8.0 MB |
| Browser SQL bundle (`app-sql.js`) | 6.6 MB |
| SQLite engine (WebAssembly, inlined) | 1.0 MB |
| Saved query log | 20,900 lines / 2.8 MB |
| Proof queries | 12 (4 required + 8 extra) |

Where the performance comes from:

- **Small tables, real indexes** -- foreign keys on the high-traffic paths (`membership`, `share`, `contribution`, `payment`, `penalty`) plus every PK/UNIQUE.
- **Derived values in views** -- balances are computed only when read, never maintained on every write.
- **One recompute per change** -- the app rebuilds its in-memory indexes after a write, then repaints.
- **Precomputed lookups** -- outstanding per circle, share counts per circle, contribution-to-payment groups and turn indexes are built once per recompute instead of filtered in every widget.
- **Paged tables** -- payments, penalties and activity render 100 rows at a time with "Show more".
- **Targeted repaints** -- search and filters repaint the view only; they do not rebuild the 422-circle picker or the tab strip.
- **A capped dashboard** -- circle health shows the 60 largest circles and says so.

The scale ceiling is a browser tab, not the model: 100k rows fit comfortably; millions would want the server-backed database instead of the 6.6 MB bundle.

## Privacy and security

- **Nothing leaves the device.** The app makes no network request: no analytics, no fonts, no CDN, no cookie, no account.
- **The database is local.** It lives in IndexedDB; export is an explicit click, and the exported file is a normal `.sqlite`.
- **No authentication by design.** It is a single-user ledger, not a multi-tenant service -- documented as a limitation.
- **Data rules live in the database.** Keys, CHECKs and triggers still apply when the file is opened in `sqlite3`; the app is not the only guard.
- **Untrusted input is escaped.** Every value interpolated into HTML goes through `esc()`; the SQL uses bound parameters, never string concatenation of user values.
- **Imports are validated.** A file must start with the SQLite magic bytes and contain the gam'eya schema before it replaces the book.

This is a local-first tool, not a hardened server: anyone with access to the browser profile can read the data, so the real protection is device access. For a deployment with several users you would add authentication, server-side storage and backups.

## Portability

The model is DBMS-independent; the SQL is standard except for a few SQLite conveniences:

| SQLite piece | Why it is used | PostgreSQL equivalent |
|--------------|----------------|-----------------------|
| `TEXT` dates + `CHECK (x IS date(x))` | SQLite has no DATE type | `date` columns |
| `INTEGER PRIMARY KEY` | rowid alias | `GENERATED ... AS IDENTITY` |
| `PRAGMA foreign_keys = ON` | off by default per connection | always on |
| `printf('%,.2f', x)` | formatted proof output | `to_char(x, 'FM999G999D00')` |
| `julianday()` | date arithmetic | `date - date` |
| `RAISE(ABORT, ...)` in triggers | cross-row rules | the same `RAISE` in PL/pgSQL |
| `AUTOINCREMENT` not used | rowids are enough | identity columns |

The 14 relations, keys, dependencies and most triggers move over directly; the seed generator writes portable `INSERT`s.

## Teaching notes

- **If you are studying information modeling:** start with `docs/01-solution-document.md` §1-6 (problem, questions, entity identity, relationships), then `docs/05-normalization.md` for the two raw forms, then read one query and explain its result.
- **If you are grading it:** `./run.sh --no-serve` reproduces every artefact; `./tools/test_constraints.sh` attacks the schema; `sql/outputs/` holds the proof. The four required questions are Q1-Q4 in `sql/04_queries.sql`.
- **If you are teaching a change request:** `docs/09-defense-guide.md` §G has eight worked examples of "new rule -> entity -> relationship -> table -> query -> app". Ask for one more; the method matters more than the example.
- **If you are building a ROSCA product:** the reusable core is circle, membership, share, turn, round, contribution, payment, penalty, payout. The two ideas worth stealing are responsible membership on the contribution and the immutable swap log.
- **If you are learning SQL:** read the views first (`sql/03_views.sql`), then Q1-Q4 with their comments; every query has a question above it.

## Releases and versioning

Versioning follows [Semantic Versioning](https://semver.org/), and the history follows [Keep a Changelog](https://keepachangelog.com/). Every release is on the [releases page](https://github.com/Ahmedbakr78/gam3eya-information-modeling/releases).

| Version | Date | Summary |
|---------|------|---------|
| **v1.8.1** | 2026-12-17 | Readiness release: paid-out turns cannot be swapped and two turns cannot share one share (29 triggers), 59 constraint checks with mutation coverage, relationships as two sentences, documentation fixes |
| **v1.8.0** | 2026-12-15 | Power edition: 11 views and 68 features -- read-only SQL console with eight samples and CSV export, undo the last change, call and release guarantees, clean white light mode and refined dark mode, seven accents, three presets, large text, square corners, privacy mode, compact sidebar, silent reload, diagnostics, feature search, redesigned mobile pill tabs and wrapped toolbars. Plus the bonus system design (6 services, 4 patterns, 8 pages), the full data dictionary, the Circle 1 story, 13 logged problems, fixed Mermaid rendering and corrected query Q8. |
| **v1.7.0** | 2026-12-13 | Ten-view edition: activity log, in-app feature inventory, proof SQL viewer, integrity checks, more controls and filters, a mobile tab strip and silent rendering. The date CHECKs are hardened, the query log is labelled and the documentation numbers are audited against the data. |
| **v1.6.0** | 2026-12-10 | Hundred-thousand-row edition: the sample book grows to 100,327 rows across 422 circles, names stay realistic, and the live dashboard gains cash-flow, arrears-ageing, collection-quality and database-snapshot diagrams. |
| **v1.5.0** | 2026-12-09 | Full-app edition: pot payouts, opening the next round, share transfers, guarantees, circle settings and CSV export; the feature inventory now lives inside the app. The Features and Library pages are gone. |
| **v1.4.0** | 2026-12-09 | Huge-book edition: the sample grows to 23,887 rows, and the dashboard gains live SQL panels, donuts, penalty trends, circle health and insights. No schema changes. |
| **v1.3.0** | 2026-12-09 | Real app: SQLite in the browser (sql.js), IndexedDB persistence, setup wizard, optional sample, SQL proofs, .sqlite import/export. No model changes. |
| **v1.2.1** | 2026-12-09 | Brand identity: logo mark, favicons, web manifest and social preview. No model changes. |
| **v1.2.0** | 2026-12-09 | Deep-dive edition: architecture diagrams, defense guide, library page, offline Mermaid rendering, per-folder guides. No model changes. |
| **v1.1.0** | 2026-12-09 | Documentation edition: expanded README, folder guides, community files, Pages deployment. No model changes. |
| **v1.0.0** | 2026-12-09 | First complete release: model, database, proof pack, website and app. |

```mermaid
flowchart LR
    V10["v1.0<br/>model + database + proof"] --> V12["v1.1 - v1.2<br/>docs, architecture, defense"]
    V12 --> V13["v1.3<br/>real app: SQLite in the browser"]
    V13 --> V14["v1.4<br/>bigger book + dashboard"]
    V14 --> V15["v1.5<br/>full ledger operations"]
    V15 --> V16["v1.6<br/>100,327 rows"]
    V16 --> V17["v1.7<br/>10 views + schema audit"]
    V17 --> V18["v1.8<br/>11 views · 68 features · SQL console"]
```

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

**What is the bonus system design?**
A 6-service platform view of the same model in `docs/10-system-design.md`: service ownership of all 14 relations, architecture, a cross-service query, 4 design patterns (API Gateway, Publish–Subscribe, State, Strategy), the critical payment flow and security roles -- laid out to fit 8 printed pages.

**What is the Circle 1 story?**
A row-by-row narrative of Gam'eya El-Nour (`docs/12-story-of-circle-one.md`): two swaps, a dropout and replacement, a called guarantee, 5,100 EGP of organizer top-ups, and Tarek's fixed statement. Every figure can be reproduced with the saved queries.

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

## Topics and tags

GitHub repository **About** description (set on the repository):

> Gam'eya (ROSCA) information model in 3NF: 14 relations, SQLite schema with 29 triggers, 102,459 sample rows, 12 proof queries, bonus system design (6 services, 4 patterns), full data dictionary, and an offline 11-view ledger app (68 features) running SQLite in the browser.

**Topics** (20 -- the GitHub maximum):

| Topic / tag | Why it fits | Where to look |
|-------------|-------------|---------------|
| `information-modeling` | The course subject: story to entity classes to relational model | `docs/01-solution-document.md` |
| `data-modeling` | Conceptual E-R, 24 relationships, logical model | `docs/03-er-diagram.md`, `docs/04-logical-model.md` |
| `database-design` | 14 relations, keys, checks, referential actions | `sql/01_schema.sql`, `docs/11-data-dictionary.md` |
| `entity-relationship` / `er-diagram` | Crow's-foot E-R and the hand-drawn SVG | `docs/03-er-diagram.md`, `site/src/er-core.svg` |
| `normalization` / `3nf` | Two raw forms taken UNF -> 1NF -> 2NF -> 3NF, then all 14 relations audited | `docs/05-normalization.md` |
| `sql` / `sqlite` | Runnable SQLite schema, 29 triggers, 5 views, 12 queries | `sql/` |
| `sqlite-wasm` / `indexeddb` | The same database runs in the browser and persists locally | `site/assets/js/app.js` |
| `offline-first` | No network request at runtime; works from a folder | `site/` |
| `vanilla-js` | Zero framework, zero CDN, zero tracker | `site/assets/` |
| `gam3eya` / `rosca` / `rotating-savings` | The domain: Egyptian rotating savings circles | `docs/01-solution-document.md`, `docs/12-story-of-circle-one.md` |
| `egypt` | The local institution and EGP sample data | `tools/generate_seed.py` |
| `fintech` | Contributions, payouts, penalties, guarantees and audit trail | `sql/01_schema.sql` |
| `system-design` / `software-architecture` | Bonus: 6 services, 4 patterns, events, security | `docs/10-system-design.md` |

**Release tags:** `v1.0.0`, `v1.2.1`, `v1.7.0`, `v1.8.0`, `v1.8.1` on the [releases page](https://github.com/Ahmedbakr78/gam3eya-information-modeling/releases) (see [Releases and versioning](#releases-and-versioning)).

## Community

- [Contributing guide](CONTRIBUTING.md) -- how to report, propose and submit changes.
- [Security policy](SECURITY.md) -- how to report a vulnerability privately.
- [Code of conduct](CODE_OF_CONDUCT.md) -- the standard this project expects.
- [Citation metadata](CITATION.cff) -- how to cite the project.
- [Changelog](CHANGELOG.md) -- every notable change, release by release.

## License

[AGPL-3.0](LICENSE) © 2026 Ahmed Abobakr.

The AGPL is a copyleft license: if you run a modified version as a network service, you must offer its source. Bundled third-party components (sql.js and Mermaid, both MIT) are listed in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md); the first-party source files carry `SPDX-License-Identifier: AGPL-3.0-only` headers.

## Author

**Ahmed Abobakr** -- full-stack developer · browser-extension craftsman · privacy-first builder.

[GitHub](https://github.com/Ahmedbakr78) · [Project repository](https://github.com/Ahmedbakr78/gam3eya-information-modeling)

<div dir="rtl" align="right">

**بالعربي:** مشروع نمذجة معلومات لجمعية دوّارة. النموذج فيه ١٤ جدولًا في الصورة الطبيعية الثالثة (3NF)، وقاعدة بيانات SQLite جاهزة للتشغيل مع القيود والمُشغِّلات (Triggers)، وبيانات تجريبية فيها كل الحالات الصعبة: تبديل الأدوار، عضو يملك حصتين، منسحب وبديل، ضامن يدفع عن متأخر، غرامة ملغاة، ودفع جزئي. وفيه ١٢ استعلامًا لإثبات النموذج، وتطبيق ويب تفاعلي بوضعين فاتح وداكن يعمل على الموبايل والكمبيوتر.

</div>

---

<p align="center"><sub>Built to be explained: every table, query, trigger and line of app code has a reason written next to it.</sub></p>
