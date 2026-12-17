# Website &amp; Demo App

A static, dependency-free website for the project, plus an interactive ledger.

Open [`index.html`](index.html) directly, or serve the folder:

```bash
python3 -m http.server 8000 --directory site
# -> http://localhost:8000
```

## Pages

The site has **12 pages**. Every page carries the same header and a footer with links to all twelve pages.

| Page | Source | Content |
|------|--------|---------|
| `index.html` | `src/index.html` | Landing: story, stats, live app frame, feature cards and extra chapters |
| `model.html` | `../docs/01-solution-document.md` | Solution document |
| `database.html` | `../docs/03-er-diagram.md` + `04-logical-model.md` + `05-normalization.md` | Database design |
| `queries.html` | `../docs/07-query-results.md` | Query results |
| `problems.html` | `../docs/06-problems-faced.md` | Problems log (13 entries) |
| `architecture.html` | `../docs/08-architecture.md` | Architecture and data flow diagrams |
| `system-design.html` | `../docs/10-system-design.md` | Bonus system design: six services, four patterns, payment flow, security |
| `data-dictionary.html` | `../docs/11-data-dictionary.md` | Data dictionary: 14 relations, 5 views, 29 triggers |
| `story.html` | `../docs/12-story-of-circle-one.md` | The Circle 1 story: cast, swaps, dropout, guarantees, pot funding, Tarek's statement |
| `defense.html` | `../docs/09-defense-guide.md` | Defense guide |
| `app.html` | `src/app.html` | The interactive ledger |
| `about.html` | `src/about.html` | About, repository facts, topics, tools, license |

## How it is built

```bash
python3 ../tools/build_site.py   # or: make site  (from the repo root)
```

`_layout.html` is the shell; `src/*.html` are page fragments; the `docs/*.md` files are rendered with Python-Markdown. Generated `*.html` files are committed so the site works without a build step.

## The ledger app (app.html)

A real SQLite database running in the browser (sql.js, WebAssembly). The file is stored in IndexedDB; nothing is uploaded. Eleven views:

| View | What it does |
|------|--------------|
| **Dashboard** | KPIs, current round, live turn order, collection and cash-flow charts, arrears ageing, circle health, insights, recent activity |
| **Members** | Every membership with due, paid, penalties, outstanding and pot received; search, status filter and sort |
| **Rounds & turns** | Every round with funding status, the live turn order and the swap history |
| **Payments** | The payment ledger with receipt, payer, method, date and late/on-time state |
| **Penalties** | Posted and waived penalties, searchable and filterable; waive with a reason |
| **Guarantees** | Guarantor -> member cards with the period, exposure and amount already covered |
| **Statements** | One member's whole ledger: every round, payment, penalty, balance and running total |
| **Proofs (Q1-Q4)** | The four required queries and the ten integrity checks, run live; open or copy the SQL |
| **Activity log** | The `audit_event` trail with search and paging |
| **Account & settings** | Profile, appearance, behaviour, data management, session facts, shortcuts and the searchable 68-feature list |
| **SQL console** | A read-only SQL box: run your own `SELECT`/`WITH`/`PRAGMA`/`EXPLAIN`/`VALUES` statement with `Ctrl + Enter`, eight one-click samples, row count and timing, and CSV export of the result |

What you can do from the app: record a payment (full or partial), swap two turns, waive a penalty with a reason, pay out a pot, open the next round, transfer a share, add/ call / release a guarantee, undo the last change, mask every amount with privacy mode, edit circle settings, create a circle from scratch, load the course sample, export/import `.sqlite`, export JSON or CSV, download or copy the schema, copy diagnostics, and clear the database.

Appearance: white light mode and deep ink dark mode (or auto), seven accents, three presets (Paper, Ink, High contrast), normal or large text, rounded or square corners, compact density, high contrast, privacy mode, compact icon-only sidebar, motion off by default.

Keyboard: `T` theme · `H` privacy · `P` payment · `S` swap · `G` guarantee · `U` undo · `Q` SQL console · `R` refresh · `/` search · `1-9, 0` jump to a view · `?` the full list · `Esc` close.

```mermaid
flowchart LR
    UI["app.html<br/>11 views · 68 features"] --> JS["app.js<br/>render + SQL"]
    JS --> DB["SQLite<br/>WebAssembly"]
    DB --> IDB[("IndexedDB<br/>the .sqlite file")]
    JS --> BUNDLE["app-sql.js<br/>schema + views + sample"]
    BUNDLE --> DB
    DB --> EXP["export .sqlite / JSON"]
    DB --> CSV["CSV per view"]
    IMPORT["import .sqlite"] --> DB
```

## Design system

- `assets/css/style.css` -- tokens, light/dark themes, high contrast, components, responsive rules, print styles. No framework.
- `assets/js/site.js` -- theme (light/dark/auto), mobile menu, reading progress, copy buttons, keyboard shortcut.
- `assets/js/app.js` -- the ledger app (11 views, real SQLite in the browser, IndexedDB persistence, undo snapshots, read-only SQL console, an in-app 68-feature list).
- `assets/js/app-sql.js` -- **generated** from the SQL files by `../tools/export_app_sql.py`; do not edit.
- `assets/js/vendor/sql.js/` -- SQLite compiled to WebAssembly (MIT) plus its license.
- `assets/js/vendor/mermaid.min.js` -- vendored Mermaid (MIT, license next to it) so documentation diagrams render offline.
- `assets/README.md` -- the full asset inventory and token notes.

The visual language: a crisp white and cool-grey light mode, a deep ink dark mode, seven accents (teal, indigo, amber, rose, green, sky, violet), a serif display face, a system UI sans, and monospace for SQL and IDs. Every icon is inline SVG. Mobile keeps a pill tab strip with labels, toolbars wrap instead of hiding buttons, and the page scrolls only vertically.

## Rules

- No external runtime requests: no CDN, no font, no tracker.
- Everything must work from 320 px to desktop, in light and dark, with no visible scrollbars.
- The site is generated from the docs -- never fix content in the generated HTML.
- Keep `aria` labels and focus states when adding controls.
- The app must stay usable offline; do not add a network dependency.
