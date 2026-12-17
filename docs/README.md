# Documentation

The written deliverables, kept as Markdown so GitHub renders them and `tools/build_site.py` can publish them.

| File | What it is | Also on the site |
|------|------------|------------------|
| [`01-solution-document.md`](01-solution-document.md) | The business problem, 12 client questions, 15 assumptions, entity identities, 24 relationships as two sentences, 14 design decisions | `model.html` |
| [`03-er-diagram.md`](03-er-diagram.md) | Conceptual E-R in Mermaid, plus a cardinality reading guide | `database.html` |
| [`04-logical-model.md`](04-logical-model.md) | Relational notation with PK/FK, keys, referential actions, physical layer | `database.html` |
| [`05-normalization.md`](05-normalization.md) | Two raw forms UNF → 1NF → 2NF → 3NF, plus a 3NF audit of all 14 relations | `database.html` |
| [`06-problems-faced.md`](06-problems-faced.md) | 13 real problems with cause, fix and lesson; 3 unsolved on purpose | `problems.html` |
| [`07-query-results.md`](07-query-results.md) | What each of the 12 queries proves, with the saved output | `queries.html` |
| [`08-architecture.md`](08-architecture.md) | Data flow, build pipeline, payment sequence and lifecycle diagrams | `architecture.html` |
| [`09-defense-guide.md`](09-defense-guide.md) | Expected discussion questions with short answers and a change-request drill | `defense.html` |
| [`10-system-design.md`](10-system-design.md) | The bonus system design: 6 services and table ownership, architecture, a cross-service query, 4 design patterns, the payment flow, roles and security (full version) | `system-design.html` |
| [`10-system-design-submission.md`](10-system-design-submission.md) | The same bonus document condensed to the brief's limit of 8 pages including diagrams; printed as [`submission/system-design.pdf`](../submission/system-design.pdf) | PDF |
| [`11-data-dictionary.md`](11-data-dictionary.md) | All 14 relations column by column: meaning, constraints, triggers, owner service, plus the views and the 29 triggers grouped | `data-dictionary.html` |
| [`12-story-of-circle-one.md`](12-story-of-circle-one.md) | The narrative of Gam'eya El-Nour through its real rows: cast and balances, two swaps, the dropout and replacement, three guarantees, pot funding and Tarek's fixed statement | `story.html` |
| [`assets/banner.svg`](assets/banner.svg) | The repository banner | README |
| [`assets/social-preview.png`](assets/social-preview.png) | The 1280×640 social card for the GitHub repository (set in repository settings) | GitHub |

There is intentionally no `02-...`: the client interview (12 questions + assumed answers) lives inside the solution document, because the brief asks for it there.

## Rules for these files

- One source of truth: the Markdown is the original; the website is generated from it.
- Every table, diagram and SQL snippet must be understood and explainable.
- Numbers in the text must match `sql/outputs/row_counts.txt` and the saved query output.
- When a design changes, update the document and the matching entry in [`06-problems-faced.md`](06-problems-faced.md) if it was a real problem.
