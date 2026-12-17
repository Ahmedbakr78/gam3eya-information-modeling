# SPDX-License-Identifier: AGPL-3.0-only
# Gam'eya Model -- common tasks
# Usage: make db | make site | make app-data | make all | make serve | make clean

PY ?= python3
DB ?= gam3eya.db

.PHONY: all db site app-data serve check test coverage clean

all: db site

db:            ## rebuild the database, run the checks and refresh sql/outputs/
	./tools/run_all.sh $(DB)

site: app-data ## rebuild site/*.html from the docs and src fragments
	$(PY) tools/build_site.py

app-data:      ## bundle the SQL (schema, views, sample) the browser app runs
	$(PY) tools/export_app_sql.py

serve:         ## serve the website at http://localhost:8000
	$(PY) -m http.server 8000 --directory site

check:         ## verify links and anchors in the built site and docs
	$(PY) tools/check_links.py

test:          ## try to break the schema on a disposable copy (needs gam3eya.db)
	./tools/test_constraints.sh

coverage:      ## mutation-test every trigger against the constraint suite
	./tools/test_trigger_coverage.sh

clean:
	rm -f $(DB) $(DB)-journal $(DB)-wal
