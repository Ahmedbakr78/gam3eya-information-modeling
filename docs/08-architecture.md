# Architecture &amp; Data Flow

> How the story becomes a database, and how the database becomes the website and the app.
> All diagrams are Mermaid; GitHub renders them, and the website renders them locally with a vendored copy of Mermaid.

---

## 1. Context -- one story, three layers

```mermaid
flowchart LR
    subgraph S["1 · The story"]
        A["Client story<br/>a gam'eya in a notebook"] --> B["Questions &amp;<br/>assumptions"]
        B --> C["Entity classes<br/>&amp; relationships"]
    end
    subgraph D["2 · The database"]
        C --> E["Relational model<br/>3NF"]
        E --> F["DDL<br/>01_schema.sql"]
        G["Seed generator<br/>generate_seed.py"] --> H["02_seed.sql"]
        F --> I[("gam3eya.db")]
        H --> I
        I --> J["Views<br/>03_views.sql"]
        J --> K["12 queries<br/>04_queries.sql"]
        K --> L["Saved outputs<br/>sql/outputs/"]
    end
    subgraph W["3 · The web"]
        I --> M["sql.js<br/>SQLite in the browser"]
        M --> N["IndexedDB<br/>the database file"]
        O["docs/*.md"] --> P["build_site.py"]
        Q["site/src fragments<br/>+ _layout.html"] --> P
        P --> R["site/*.html"]
        N --> T["Interactive ledger<br/>app.html"]
        R --> T
    end
```

**Rule of the repository:** arrows are generated, not copied. Nothing on the right is edited by hand when the left changes.

## 2. Build pipeline -- from nothing to a proved database

```mermaid
flowchart TD
    A["tools/generate_seed.py"] --> B["sql/02_seed.sql"]
    S["sql/01_schema.sql"] --> DB
    B --> DB[("gam3eya.db")]
    V["sql/03_views.sql"] --> DB
    DB --> FK["PRAGMA foreign_key_check"]
    DB --> Q["sql/04_queries.sql"]
    Q --> OUT["sql/outputs/queries_output.txt"]
    S --> EX["tools/export_app_sql.py"]
    B --> EX
    V --> EX
    EX --> JS["site/assets/js/app-sql.js"]
    DOCS["docs/*.md"] --> BUILD["tools/build_site.py"]
    SRC["site/src/*.html<br/>site/_layout.html"] --> BUILD
    BUILD --> SITE["site/*.html"]
    SITE --> LINK["tools/check_links.py"]
    DB --> SNAP["sql/outputs/schema.sql<br/>row_counts.txt"]
```

One command runs the left half end to end:

```bash
./tools/run_all.sh
```

## 3. The life of one late payment

The trigger is the interesting part: the penalty is not typed by the organizer, it is computed by the database.

```mermaid
sequenceDiagram
    autonumber
    actor M as Member
    participant O as Organizer
    participant PAY as payment
    participant TRG as trg_penalty_on_late_payment
    participant PEN as penalty
    participant V as v_contribution_balance

    M->>O: Pays 1,000 EGP late (13 May, due 1 May)
    O->>PAY: INSERT payment (receipt RC1-R02-S03-015)
    PAY->>TRG: AFTER INSERT fires
    TRG->>TRG: days late = 12, rate = 10 EGP/day
    TRG->>PEN: INSERT penalty 120 (cap 300)
    O->>V: Opens the member statement
    V-->>M: due 1,000 + penalty 120 - paid 1,000 = 120 EGP
    Note over O,PEN: A waiver is a human decision:<br/>UPDATE penalty SET waived = 1, waived_reason = ...
```

The web app runs the same trigger inside SQLite-in-the-browser: `recordPayment` inserts the payment row and the database posts the capped penalty -- the app only reports it. See [`site/assets/js/app.js`](../site/assets/js/app.js).

## 4. Membership and share lifecycle

`membership.status` is the enum `active | dropped | completed`:

```mermaid
stateDiagram-v2
    [*] --> active: joins a circle
    active --> dropped: leaves mid-cycle
    active --> completed: circle ends
    dropped --> completed: settles old arrears
    completed --> [*]
```

A replacement is a **new membership**: the share moves to it (a transfer), the old one stays `dropped`. A share has no status column at all -- its holder is history in `share_transfer`, not a state machine.

The other two enums:

```mermaid
stateDiagram-v2
    [*] --> scheduled
    scheduled --> collecting: round opened
    collecting --> paid_out: pot paid
    paid_out --> closed: round closed (penalties posted)
    collecting --> closed: closed without a payout
    closed --> [*]
```

```mermaid
stateDiagram-v2
    [*] --> active: guarantee agreed
    active --> released: settled or period ended
    active --> called: guarantor asked to pay
    called --> released: guarantor paid
    released --> [*]
```

## 5. Who produces what

| File | Produced by | Consumed by | Edited by hand? |
|------|-------------|-------------|-----------------|
| `sql/02_seed.sql` | `tools/generate_seed.py` | SQLite | **no** |
| `gam3eya.db` | `tools/run_all.sh` | queries, exporter | no (gitignored) |
| `sql/outputs/*.txt` | `tools/run_all.sh` | humans, graders | no |
| `site/assets/js/app-sql.js` | `tools/export_app_sql.py` | the browser app | **no** |
| `site/*.html` | `tools/build_site.py` | the browser | **no** |
| `site/src/*.html`, `site/_layout.html` | the author | the builder | yes |
| `docs/*.md` | the author | the builder, GitHub | yes |
| `sql/01_schema.sql`, `03_views.sql`, `04_queries.sql` | the author | SQLite | yes |
| `site/assets/css/style.css`, `site/assets/js/*.js` | the author | the browser | yes |

## 6. Runtime shape

```mermaid
flowchart LR
    U["You"] -->|opens| F["site/index.html"]
    F --> CSS["style.css"]
    F --> JS["site.js"]
    F --> APP["app.html"]
    APP --> DATA["app-sql.js<br/>schema + views + sample"]
    APP --> APPJS["app.js<br/>the interface"]
    APPJS --> WASM["sql.js<br/>SQLite WebAssembly"]
    WASM --> LS[("IndexedDB<br/>the SQLite file")]
    F --> DOC["database.html · architecture.html"]
    DOC --> MER["mermaid.min.js<br/>(vendored diagrams)"]
```

There is no server, no account and no network call: the site is a folder of files. The database file is the source; the app's SQL bundle is a snapshot of it; the app's edits live only in your browser until you export them.
