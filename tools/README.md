# Tools

Four build scripts, one PDF script, one runner and two tests. They are the "build system" of the repository.

| Script | Command | Produces |
|--------|---------|----------|
| [`generate_seed.py`](generate_seed.py) | `python3 tools/generate_seed.py` | `sql/02_seed.sql` -- the whole messy story, deterministically |
| [`export_app_sql.py`](export_app_sql.py) | `python3 tools/export_app_sql.py` | `site/assets/js/app-sql.js` -- the schema, views and sample the browser app runs |
| [`build_site.py`](build_site.py) | `python3 tools/build_site.py` | `site/*.html` from `site/_layout.html`, `site/src/` and `docs/*.md` |
| [`check_links.py`](check_links.py) | `python3 tools/check_links.py` | A report of broken internal links/anchors (exit 1 if any) |
| [`build_submission_pdf.py`](build_submission_pdf.py) | `python3 tools/build_submission_pdf.py` | `submission/system-design.pdf` from `docs/10-system-design-submission.md`; fails above 8 pages. Needs Google Chrome, so it is not a `run.sh` step: the PDF is committed and outside the byte-identical rebuild |
| [`run_all.sh`](run_all.sh) | `./tools/run_all.sh` | Rebuilds the database, checks FKs, runs all queries and refreshes `sql/outputs/` |
| [`test_constraints.sh`](test_constraints.sh) | `./tools/test_constraints.sh` | Runs 59 checks on a disposable copy: seed chronology, bad writes that must be rejected, valid ones that must pass |
| [`test_trigger_coverage.sh`](test_trigger_coverage.sh) | `./tools/test_trigger_coverage.sh` | Mutation test: drops each trigger in turn and proves the constraint suite notices |

## Order matters

```text
generate_seed.py  ->  02_seed.sql
run_all.sh        ->  gam3eya.db + sql/outputs/
export_app_sql.py -> app-sql.js       (reads the SQL files)
build_site.py     ->  site/*.html     (needs docs + src)
check_links.py    ->  link report     (needs site/*.html)
test_constraints.sh -> constraint report (needs gam3eya.db)
```

`make all` runs the database and the site; `make app-data` refreshes the SQL bundle the browser runs; `make check` runs the link checker; `make test` runs the constraint test.

## Rules

- Generated files are **never** edited by hand. Change the generator, then regenerate.
- The seed must stay deterministic: same input, same SQL, byte for byte.
- Keep the story coherent: if you change a person, a share or a round, update the affected numbers in the docs.
- Requirements: Python 3 and SQLite 3. `build_site.py` needs the `markdown` package.
