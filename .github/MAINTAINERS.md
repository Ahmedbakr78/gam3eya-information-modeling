# Repository presentation & release playbook

Everything that lives in GitHub's settings rather than in a file: the About box, topics, social preview and releases -- plus the checklist for cutting a release.

## Identity

| Setting | Value |
|---------|-------|
| Repository | `Ahmedbakr78/gam3eya-information-modeling` |
| Profile | <https://github.com/Ahmedbakr78> |
| Website | <https://ahmedbakr78.github.io/gam3eya-information-modeling/> |
| Default branch | `main` |
| License | AGPL-3.0 |

**About / description** (paste into the repo's About box):

> Gam'eya (ROSCA) information model in 3NF: 14 relations, SQLite schema with 27 triggers, 102,459 sample rows, 12 proof queries, bonus system design (6 services, 4 patterns), full data dictionary, and an offline 11-view ledger app (68 features) running SQLite in the browser.

**Topics** (20, the GitHub maximum):

```text
information-modeling  data-modeling     database-design   entity-relationship
er-diagram             normalization    3nf               sql
sqlite                 sqlite-wasm      indexeddb         offline-first
vanilla-js             rosca             gam3eya           rotating-savings
egypt                  fintech          system-design     software-architecture
```

**Social preview:** upload `docs/assets/social-preview.png` in Settings -> General -> Social preview (1280x640).

Apply the description and topics with the GitHub CLI:

```bash
gh repo edit Ahmedbakr78/gam3eya-information-modeling \
  --description "Gam'eya (ROSCA) information model in 3NF: 14 relations, SQLite schema with 27 triggers, 102,459 sample rows, 12 proof queries, bonus system design (6 services, 4 patterns), full data dictionary, and an offline 11-view ledger app (68 features) running SQLite in the browser." \
  --homepage "https://ahmedbakr78.github.io/gam3eya-information-modeling/"

gh repo edit Ahmedbakr78/gam3eya-information-modeling \
  --add-topic information-modeling --add-topic data-modeling --add-topic database-design \
  --add-topic entity-relationship --add-topic er-diagram --add-topic normalization \
  --add-topic 3nf --add-topic sql --add-topic sqlite --add-topic sqlite-wasm \
  --add-topic indexeddb --add-topic offline-first --add-topic vanilla-js \
  --add-topic rosca --add-topic gam3eya --add-topic rotating-savings \
  --add-topic egypt --add-topic fintech --add-topic system-design \
  --add-topic software-architecture
```

To remove a topic that no longer fits: `--remove-topic <name>`.

## Release checklist

1. **Green build.** `./run.sh --no-serve` ends with `Build complete` and `check_links` reports 0 problems.
2. **Proof.** `sql/outputs/` is current; `./tools/test_constraints.sh` ends with `N passed, 0 failed`.
3. **Numbers.** Every count in the README and docs matches `sql/outputs/row_counts.txt` and the query output.
4. **Version.** Move the `Unreleased` entries in `CHANGELOG.md` under the new version and date; update `CITATION.cff` (`version`, `date-released`); update the release badge in `README.md`.
5. **Commit and tag.**

   ```bash
   git add -A
   git commit -m "release: v1.7.0 -- ..."
   git push origin main
   git tag -a v1.7.0 -m "v1.7.0"
   git push origin v1.7.0
   ```

6. **Publish the release** with notes taken from the changelog:

   ```bash
   gh release create v1.7.0 --title "v1.7.0 · Ten views, a hardened schema, and a full audit" --notes-file .github/releases/v1.7.0.md
   ```

7. **Verify Pages** deployed from `site/` (`.github/workflows/pages.yml`) and that the app link on the homepage opens.

## What the workflows do

| Workflow | Trigger | Job |
|----------|---------|-----|
| `ci.yml` | push / pull request | Rebuilds the database, runs the queries, checks links and the constraint test |
| `pages.yml` | push to `main` | Publishes `site/` to GitHub Pages |

## Issue and PR templates

`.github/ISSUE_TEMPLATE/` has a bug report and a feature request; `.github/PULL_REQUEST_TEMPLATE.md` asks what changed, why, and what was tested. Keep them short -- a template nobody reads is worse than none.

## Rules for the README

- It is the front door: keep the first screen (title, badges, one paragraph, links) intact.
- Every number must be reproducible from the repository.
- Diagrams are Mermaid in the Markdown itself, not screenshots -- they stay readable and editable.
- The README and the website tell the same story; when one changes, rebuild the other.
