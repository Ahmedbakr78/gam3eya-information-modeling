# Website &amp; Demo App

A static, dependency-free website for the project, plus an interactive ledger.

Open [`index.html`](index.html) directly, or serve the folder:

```bash
python3 -m http.server 8000 --directory site
# -> http://localhost:8000
```

## Pages

| Page | Source | Content |
|------|--------|---------|
| `index.html` | `src/index.html` | Landing: story, stats, diagrams, query highlights |
| `model.html` | `../docs/01-solution-document.md` | Solution document |
| `database.html` | `../docs/03-er-diagram.md` + `04-logical-model.md` + `05-normalization.md` | Database design |
| `queries.html` | `../docs/07-query-results.md` | Query results |
| `problems.html` | `../docs/06-problems-faced.md` | Problems log |
| `architecture.html` | `../docs/08-architecture.md` | Architecture and data flow diagrams |
| `defense.html` | `../docs/09-defense-guide.md` | Defense guide |
| `app.html` | `src/app.html` | The interactive ledger |
| `features.html` | `src/features.html` | Feature inventory |
| `about.html` | `src/about.html` | About, tools, license |
| `library.html` | `src/library.html` | Library: every document in one place |

## How it is built

```bash
python3 ../tools/build_site.py   # or: make site  (from the repo root)
```

`_layout.html` is the shell; `src/*.html` are page fragments; the `docs/*.md` files are rendered with Python-Markdown. Generated `*.html` files are committed so the site works without a build step.

## Design system

- `assets/css/style.css` -- tokens, light/dark themes, components, responsive rules, print styles. No framework.
- `assets/js/site.js` -- theme (light/dark/auto), mobile menu, reading progress, copy buttons, keyboard shortcut.
- `assets/js/app.js` -- the ledger app (9 views, real SQLite in the browser, IndexedDB persistence).
- `assets/js/app-sql.js` -- **generated** from the SQL files by `../tools/export_app_sql.py`; do not edit.
- `assets/js/vendor/sql.js/` -- SQLite compiled to WebAssembly (MIT) plus its license.
- `assets/js/vendor/mermaid.min.js` -- vendored Mermaid (MIT, license next to it) so documentation diagrams render offline.

## Rules

- No external runtime requests: no CDN, no font, no tracker.
- Everything must work from 320 px to desktop, in light and dark, with no visible scrollbars.
- The site is generated from the docs -- never fix content in the generated HTML.
- Keep `aria` labels and focus states when adding controls.
