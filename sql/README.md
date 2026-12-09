# SQL

Everything the database needs, in the order it must run.

| File | Runs | What it does |
|------|------|--------------|
| [`01_schema.sql`](01_schema.sql) | first | Drops and creates 14 tables, their keys, checks, indexes and 7 triggers. |
| [`02_seed.sql`](02_seed.sql) | second | Inserts the story: 409 rows. **Generated** by `../tools/generate_seed.py` -- do not edit. |
| [`03_views.sql`](03_views.sql) | third | Creates the 5 reporting views. |
| [`04_queries.sql`](04_queries.sql) | any time | The 12 proof queries (4 required + 8 extra). Uses `:as_of` = `2026-12-09`. |

## Run everything

From the repository root:

```bash
./tools/run_all.sh          # builds gam3eya.db, checks FKs, runs queries, saves output
```

or by hand:

```bash
sqlite3 gam3eya.db < sql/01_schema.sql
sqlite3 gam3eya.db < sql/02_seed.sql
sqlite3 gam3eya.db < sql/03_views.sql
sqlite3 gam3eya.db < sql/04_queries.sql
```

`gam3eya.db` is a build artefact and is gitignored. `sql/outputs/` keeps the last proven run:

| Output | Meaning |
|--------|---------|
| `queries_output.txt` | All 12 results, exactly as printed |
| `row_counts.txt` | Rows per table |
| `schema.sql` | The schema as SQLite stores it |
| `foreign_key_check.txt` | Must be empty |

## Dialect notes

The model is standard SQL; the runnable script targets **SQLite 3**:

- Dates are `TEXT` in `YYYY-MM-DD`, enforced with `CHECK (x = date(x))` -- SQLite has no `DATE` type.
- `PRAGMA foreign_keys = ON;` must run on every connection (the scripts do it at the top).
- Triggers use `RAISE(ABORT, ...)` and `MIN()`.
- Money is `REAL` (see the solution document, design decision D11).

To port to PostgreSQL/MySQL: use `DECIMAL(12,2)` for money, a real `DATE` type, `SERIAL`/`AUTO_INCREMENT` keys, and rewrite the triggers in the target dialect. No table or relationship changes are needed.
