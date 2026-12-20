# Changelog

All notable changes to this project are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioning on [SemVer](https://semver.org/).

## [Unreleased]

### Fixed

- Query 10 Part B counted overdue contributions whose penalty was already posted when the round closed, so the same 300 EGP showed as posted and again as accruing. It now skips contributions that already carry a penalty (38 rows instead of 2,171); the saved log is 18,767 lines / 2.6 MB. P6 records the follow-up.
- Seed data: `person.joined_on` is no longer later than the person's first activity in the book (1,500 memberships started before it), and circle 1's rounds 4 and 7 now close on the day the guarantor settled their last late contribution, not before it. No query result or row count changes.
- The home-page mock showed old balances for Khaled (2,340) and Youssef (2,300); they are 2,520 and 2,600.
- The bonus submission PDF now has a class diagram for every pattern (API Gateway and Publish–Subscribe were missing); still 6 of 8 pages.
- Ledger app: the Proofs check "payment exceeds amount due" now counts unwaived penalties (the fresh sample showed a false "needs attention"), and the Dashboard payout count is for the selected circle (8 for circle 1, not 3,776 across all circles).
- Query 11 and the app's payout-receiver check accept a receiver who transferred the share after the pot was paid.
- The payment sequence diagrams call `PenaltyPolicy.penalty(...)`, the name in the Strategy class diagram (they said `lateFee`).
- The bonus submission PDF keeps the "Architecture diagram" and "The critical flow" headings on the same page as their diagrams.

## [1.8.1] - 2026-12-17

Readiness release: two more integrity triggers (29 in total), 59 constraint checks with mutation coverage, and documentation brought in line with the schema.

### Added

- `trg_swap_not_paid`: the database itself rejects a swap that involves a turn whose pot was already paid out (until now only the app blocked it).
- `trg_turn_share_unique_upd`: an `UPDATE` can no longer point two turns of a circle at the same share; `trg_swap_apply` still exchanges shares normally.
- Thirteen constraint tests covering the triggers the suite had never exercised (55), plus tests for the two new triggers (57 in total).
- Two constraint checks on the seed data itself (59 checks in total): no swap is dated on or after a payout of either of its turns, and every payout went to the person who held the share on `paid_on`.
- `tools/test_trigger_coverage.sh`, a mutation test that drops each trigger in turn and proves the suite notices. All 29 are covered.
- The result of a functional-dependency scan of the final database, recorded in the 3NF audit (nullable and snapshot cases).
- A submission version of the bonus system design within the brief's limit of 8 pages including diagrams: `submission/system-design.pdf`, printed from `docs/10-system-design-submission.md` by `tools/build_submission_pdf.py`. The full document is unchanged.

### Changed

- Relationships R3-R20 in the solution document are written as two sentences each, one per direction, like R1 and R2, and R21-R24 add the four relationships that were only in the E-R diagram. R10, R11 and the diagram now agree: a scheduled round has no contributions yet, and a share may owe none yet.
- One wording for normal forms everywhere: all 14 relations are in 3NF, 12 are also in BCNF, `share` and `turn` are 3NF but not BCNF.
- The proof log is regenerated with the current SQLite CLI and the corrected seed. Row counts are unchanged; Q1 now totals 2,696,715 EGP, Q4 returns 3,389 rows (1,865 people), and some Q1, Q2, Q4, Q7 and Q10 rows name different members.

### Fixed

- Seed data: in the generated circles, 99 of 142 swaps were dated after a payout of one of their turns, and 43 payouts were credited to a replacement who did not hold the share yet. Swaps and share transfers are now dated before the affected payouts.
- The 3NF audit table marked `share` and `turn` as not 3NF; they are 3NF and not BCNF. P8 named v1.7 as the fix version; it was v1.8.0.
- Problems log P8 (and the summaries of it in the README, solution document, logical model and normalization document) said the payout receiver was not enforced; `trg_payout_valid` enforces it.
- The logical E-R diagram shows the `notes`/`note` columns and its share-to-turn reading matches relationship R6.
- Smaller documentation errors: automatic penalties per contribution, the Khaled penalty figure, the scope of "two swaps and one transfer", a truncated receipt number, "JSON" for what is an SQL bundle, a `UK` abbreviation.
- Documented that a non-guarantor payment may carry a `guarantee_id`, and that many Q1 rows owe only penalties. Lighthouse scores quoted in old changelog entries are marked unverified.

## [1.8.0] - 2026-12-15

Power edition: 11 views, 68 features, white light mode and refined dark mode, plus the complete extra documentation set (bonus system design, data dictionary, Circle 1 story).

### Added

- **SQL console view** (11th view): run read-only `SELECT`, `WITH`, `PRAGMA`, `EXPLAIN` or `VALUES` statements with `Ctrl + Enter`, eight one-click sample queries, row count and timing, and CSV export of the result. A guard blocks writes and multiple statements.
- **Undo last change**: every write stores the database image from before the transaction; the last ten snapshots stay in memory. Undo from the toolbar, the Account card, or `U`.
- **Guarantee actions**: call an active guarantee and release a guarantee with an end date, both audited SQL updates.
- **New appearance controls**: clean white light mode, refined deep ink dark mode, seven accents (added sky and violet), three presets (Paper, Ink, High contrast), normal/large text size, rounded/square corners.
- **New behaviour controls**: default payment method (cash, bank, wallet), statements oldest or newest round first, privacy mode (`H`) that masks every amount, compact icon-only sidebar, silent reload, and one-click diagnostics.
- **Searchable feature list**: the Account view lists all 68 features in 10 groups, with a search box, per-group counts and a live shown count.
- **Mobile and layout fixes**: pill tab strip keeps its labels, toolbars wrap instead of hiding buttons, tighter tables and KPI grid, no visible scrollbars anywhere.
- README, site guides and release notes updated for v1.8.0, plus a GitHub topics/About section and a new release badge.
- SPDX license headers on the first-party source files and a [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) covering the bundled MIT components (sql.js, Mermaid).
- [`docs/10-system-design.md`](docs/10-system-design.md): the bonus system design -- six services and their table ownership (plus the internal tables), a complete architecture diagram (every arrow labelled, direct service calls drawn), the Q2 cross-service query, four design patterns (API Gateway, Publish–Subscribe, State, Strategy), the payment flow with the payment provider and a failure table, and the role/security model -- trimmed to fit the 8-page bonus limit and published as `system-design.html`.
- [`docs/11-data-dictionary.md`](docs/11-data-dictionary.md): every relation and column with its meaning, constraints, triggers and owner service, plus the five views and the 27 triggers grouped -- published as `data-dictionary.html`.
- [`docs/12-story-of-circle-one.md`](docs/12-story-of-circle-one.md): Gam'eya El-Nour told through its real rows, with a timeline, swap diagram, dropout flow, guarantee sequence, pot-funding chart, cast and balance tables and Tarek's fixed statement -- published as `story.html` (the 12th built page).
- README sections "Meet Circle 1: the story in rows", "The platform behind the book (bonus system design)" and "Data dictionary at a glance"; the topics/About section now lists the 20 real GitHub topics.
- Site footer links to all 12 pages; the homepage gains an "extra chapters" section for the system design, data dictionary, story and architecture/defense pages; the About page counts match the files.
- Ledger app power controls: privacy mode (`H`) that masks every amount, a compact icon-only sidebar, a silent reload from the database, and one-click diagnostics; the in-app feature list and README describe them.
- Real screenshots of the website and app (light, dark and a 390 px phone view) in the README, and [`SUBMISSION.md`](SUBMISSION.md), a cover sheet plus one-page project summary.
- `round.closed_on`, `payment.penalty_id` and 20 new integrity triggers (27 in total, every validation also on `UPDATE`).
- `swap_stage`, an internal buffer used by `trg_swap_apply` (not a model table).

### Changed

- `sql/README.md` is now a full object catalogue: every table with its row count and key, the five views, the 27 triggers, the indexes and the twelve queries.
- `site/README.md` now documents all eleven app views, the write operations (including guarantee call/release and undo), keyboard shortcuts, the mobile layout and the app data flow.
- The site footer links to the AGPL-3.0 license.
- `tools/run_all.sh` accepts an output directory; `run.sh` suggests a virtualenv for `markdown` and finds the LAN IP on macOS as well as Linux.
- The normalization document now states the controlled duplication honestly: all 14 relations are in 3NF and 12 are also in BCNF; `share` and `turn` are 3NF but not BCNF because each keeps one trigger-checked circle column.

### Fixed

- **Database audit, Stage 1**
  - C1: a late payment in a zero-rate circle no longer fails on the `amount > 0` rule.
  - C2: a payment can settle a penalty (`payment.penalty_id`); Q11 now allows amount due plus unwaived penalties.
  - C3: closing a round posts a penalty for members who still owe, so people who never pay are no longer invisible.
  - C5: `turn_swap` no longer stores `circle_id`; `share`/`turn` circle copies are checked by triggers.
  - M1: recording a swap exchanges the two turns' shares; two turns can no longer point at one share.
  - M2: every validation trigger also runs on edits.
  - M3: a payout must go to the round's turn holder, for exactly the pot, no earlier than the due date.
  - M7: transfers to dropped members and self-guarantees are rejected.
  - M8: a guarantor payment must name a guarantee.
  - M9: a payment may not exceed amount due plus unwaived penalties.
  - m18: no payment predates its membership, guarantee periods contain their payments, and audit events reference real entity ids.
- **Queries (m19):** Q1 shows charged, paid, still owed and net explicitly; Q4 groups by `person_id`; Q10's penalty-rate comment is correct.
- **Q8 scope (P11):** Q8 filtered by `person_id` but not by circle, merging Tarek Nabil's seven circles into a 6,350 EGP running balance. It now filters by `circle_id = 1` too; the statement ends at 3,090 EGP after round 9 and the Q8 saved-output block was regenerated (README, `docs/07-query-results.md` and the Circle 1 story updated).
- **Mermaid class diagrams (P12):** diagram source was copied with `innerHTML`, eating the `<<interface>>` stereotype; the page script now reads `textContent`, sets `data-kind`, caps class diagrams at 500 px (420 px print) and uses a tight flowchart config.
- **App, Stage 2:** paid-out turns cannot be swapped (C4); opening a round also closes `paid_out` rounds (M4); the shortfall figure ignores penalty money (M5); creating a circle looks people up by phone first (M6); transfers exclude dropped members and `called` guarantees still count (M7/M8); the payer list is scoped to the circle and plural labels are fixed (m20).
- **Docs, Stage 3:** the 1NF key is corrected and the 2NF step redone; five misclassified dependencies are reclassified and the non-dependency deleted; the E-R diagram gains the approver, agreer, swap-circle, second turn-share and second transfer-member links with role names and is relabelled as crow's-foot (the detailed part as logical); state diagrams match the schema enums; the backwards BCNF question is corrected; the unverified Lighthouse claim is removed; the "10 EGP/day" wording now says the circle's rate (5, 10 or 15); duplicated relationship sentences removed; example rows use real receipts and dates; a "Sources and tools used" section is added; "one circle = one cycle" is stated as assumption 15; every query-result figure is regenerated.

## [1.7.0] - 2026-12-13

Ten views, a hardened schema and a documentation audit.

### Added

- **Activity log view** -- the audit trail with search, paging and CSV export.
- **In-app feature inventory** -- Account & settings now lists every implemented feature, grouped by the part of the book it serves.
- **Proof SQL viewer** -- every Q1-Q4 panel (and the integrity checks) opens the exact SQL it runs, with copy-to-clipboard.
- **Integrity checks panel** -- the six cross-checks run in the browser and show pass or violations.
- **More account controls** -- start view, rows loaded per table, contrast, storage estimate, schema download and copy-DDL.
- **JSON export and a console API** -- every table as JSON, plus `window.Gam3eyaApp` (`query`, `run`, `views`, `prefs`, `open`, `refresh`) for power users.
- **More filters** -- member sort, penalty search/state, guarantee status, payment and activity paging.
- **Constraint test** -- `tools/test_constraints.sh` (also `make test`) tries 20 bad writes on a disposable copy and requires every one to be rejected.

### Changed

- **Silent by default** -- the app renders instantly: no view transitions, no smooth scrolling and no animation unless motion is explicitly enabled.
- **Mobile navigation** -- the sidebar becomes one horizontally scrolling tab strip; tabs no longer wrap, and the active tab keeps its label on phones.
- **Design pass** -- icons on KPIs, panels, tabs, badges and settings; refined light/dark tokens; safe-area padding; sticky modal heads and feet.
- **No visible scrollbars anywhere** -- the brief is enforced globally, including the new mobile tab strip.
- **Labelled query log** -- `sql/outputs/queries_output.txt` now prints a `Qn` heading before each result.

### Fixed

- Clearing the as-of date threw a `ReferenceError` (`DATA.as_of` did not exist); it now falls back to today.
- Guards against missing people, memberships, rounds or shares in imported databases.
- The payment toast now reports only a penalty posted by that payment, not an older one.
- Guarantor payments recorded in the app are linked to the member's active guarantee.
- Duplicate chart helper definitions were removed.
- A date `CHECK (x = date(x))` accepted impossible dates because SQLite treats a NULL check result as a pass; all 13 date checks now use `x IS date(x)`.
- Documentation audit: Q4 is 3,391 member-circle rows (1,864 people), Q10 is 5,755 penalties of which 819 are waived, the interview note no longer says "question 13", and the E-R cardinalities match the written relationships.

## [1.2.1] - 2026-12-09

Brand identity: the app and the repository get a logo.

### Added

- **The logo mark**, generated from the source image with rounded corners: `site/assets/img/logo.png` (512 px), favicons (`.ico` with 16/32/48, 32 px, 180 px apple-touch, 192 px) and a refreshed `favicon.svg` that embeds the rounded mark.
- **Web app manifest** -- `site/site.webmanifest` with the 192 px and 512 px icons, theme colour and standalone display.
- **Social preview card** -- `docs/assets/social-preview.png` (1280×640), also uploaded as the repository's social preview image.

### Changed

- Every page (and `site/_layout.html`, the single source) now declares the icon set -- `.ico`, `.svg`, `apple-touch-icon` -- and the manifest.
- The README title carries the logo mark.

## [1.6.0] - 2026-12-10

A hundred thousand rows, and a dashboard that shows them.

### Added

- **100,327-row sample book** -- 422 circles, 2,010 people, 3,800 shares/turns/rounds, 36,166 contributions, 36,276 payments, 5,755 penalties, 3,776 payouts, 144 guarantees, 105 transfers, 142 swaps and 253 audit events.
- **Cash-flow line chart** -- money collected vs pots paid, last 12 months.
- **Arrears ageing** -- outstanding balance bucketed by days past due (not due, 1-30, 31-60, 61-90, 90+).
- **Collection quality** -- a gauge with assessed, collected, outstanding and on-time rate.
- **Database snapshot** -- every table's live row count as a bar list.
- **Two more KPIs** -- on-time payment rate and guarantor cover.

### Changed

- The wider book now uses middle names when a first+last combination is taken, instead of placeholder names like "Member 1274".
- Every count in the README, the solution document, the query results and the homepage was resynced with the new book.

### Verified

- The 100,327-row sample loads into the browser database in ~1.1 s; the 17-panel dashboard renders in ~43 ms.
- Lighthouse on the app: Accessibility 100, Best Practices 100, SEO 100 (unverified).
- No horizontal overflow on any of the nine views at 320 px; all twelve queries and six integrity checks still pass.
- The app still performs every write against the real database: a share transfer moved the holder, a guarantee and a payout were inserted, the next round created 12 contributions, and CSV export produced 98 rows.

## [1.5.0] - 2026-12-09

The app becomes a complete ledger, and its feature list moves inside it.

### Added

- **Pot payouts** -- record who received the pot and mark the round paid out.
- **Open the next round** -- close the current round and assess every share in the next one.
- **Share transfers** -- move a share to a new holder; arrears stay with the old holder and future rounds follow the share.
- **Guarantees** -- add a guarantor to a membership from the app.
- **Circle settings** -- edit the name, monthly contribution and penalty per late day; scheduled rounds are re-priced.
- **CSV export** -- download the table in the current view.
- **Shortcut help** -- press `?` for the full list; `G` adds a guarantee and `R` refreshes from SQLite.
- **The feature inventory inside the app** -- Account & settings lists everything the app can do, grouped and checked.

### Changed

- The Features and Library pages were removed from the site and the navigation.
- The collapsible "What can I do here?" block on the app page was removed; the list is now part of the app.
- The homepage embeds the live app.

### Verified

- Every new operation was exercised against the real browser database: settings update, guarantee insert, round opening (12 new contributions), payout, share transfer (holder changed) and CSV export (98 rows).
- Lighthouse on the app: Accessibility 100, Best Practices 100, SEO 100 (unverified).
- No horizontal overflow at 320 px.

## [1.4.0] - 2026-12-09

More data, more diagrams, more of the book.

### Added

- **A much bigger sample book**: 23,887 rows (490 people, 102 circles, 920 shares and turns, 8,646 contributions, 8,599 payments, 1,293 penalties, 896 payouts), generated from 80 more circles with varied amounts, share counts, dates and penalty rates.
- **Live dashboard strip** showing the SQLite database, its row count, table count and the as-of date, with a "refresh from database" action.
- **Share-status donut** (paid, partial, overdue, pending) and **payment-method donut** with amounts.
- **Posted-penalties chart** per round.
- **Circle-health list** across all 102 circles, ordered by outstanding.
- **"What the numbers say" insights**: collection rate, organizer shortfall, pot receivers who still owe, guarantor coverage, waived penalties.
- **Upcoming rounds** and **recent activity** from the audit log.

### Changed

- Every count in the README, docs and site was resynced with the expanded book (query headlines, row-count table, banner, stat strip, features).
- The app's SQL bundle now carries the full sample (1.4 MB, generated).

### Verified

- The full 23,887-row sample loads into the browser database in ~270 ms; all nine app views render in under 60 ms.
- Dashboard Lighthouse: Accessibility 100, Best Practices 100, SEO 100 (unverified).
- No horizontal overflow at 320 px; all 12 queries still return the six integrity checks at zero.

## [1.3.0] - 2026-12-09

The app becomes real: it now runs the database itself, with no fake data layer.

### Added

- **SQLite in the browser** -- the app runs sql.js (SQLite compiled to WebAssembly, MIT, vendored locally), executing the same DDL, views and triggers as the command-line database.
- **IndexedDB persistence** -- the database file survives a reload; no server, no account, no upload.
- **Setup wizard** -- on an empty database you create a real circle: organizer, members, multiple shares, turns, rounds and the first contributions, all in one transaction.
- **Optional course sample** -- the 4,899-row book can be loaded explicitly and cleared again; it is never preloaded.
- **Real `.sqlite` import/export** -- the backup is the database file, not a JSON imitation.
- **SQL proofs in the app** -- Q1-Q4 execute the same SQL as the proof pack against the browser database.
- **Console handle** -- `window.Gam3eyaApp.query(sql)` for inspection.

### Changed

- The app's data layer, mutations and proofs now go through SQL; the old exported snapshot (`demo-data.js`) and its exporter were removed.
- The sample book grew to 4,899 rows (110 people, 22 circles, 200 shares); every count in the README and docs was updated.
- The site's app page now describes the real database instead of a demo.

### Verified

- Create a circle, record a late payment (the trigger posted the penalty), swap turns, waive a penalty, reload (data persisted), export the SQLite file, import it again, load the sample, clear it -- all exercised in a real browser.
- All 11 pages still have zero horizontal overflow at 320 px.

## [1.2.0] - 2026-12-09

Deep-dive documentation edition -- no model changes.

### Added

- Architecture document with six Mermaid diagrams: context, build pipeline, the life of a late payment, the membership and share lifecycles, the producer/consumer map and the runtime shape.
- Defense guide: expected discussion questions with short answers and the "instructor adds a rule" drill.
- Library page on the website gathering every document.
- Per-folder READMEs for `docs/`, `sql/`, `site/` and `tools/`.
- Offline Mermaid rendering on the site (vendored Mermaid, MIT), so the documentation diagrams display without a CDN.

## [1.1.0] - 2026-12-09

Documentation edition: the model did not change, the way it is presented did.

### Added

- **A much longer README** with new diagrams (Mermaid): the build pipeline, the entity clusters, one round as a sequence, the life of a transferred share, how a balance is derived, the query map, the normalization ladder, the app views and the website map -- plus a FAQ, a glossary, a roadmap and a releases section.
- **Folder guides** -- `docs/README.md`, `sql/README.md`, `tools/README.md`, `site/README.md` -- each with its own index, diagram and conventions.
- **Community files** -- `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CITATION.cff`, issue forms for bugs and features, and a pull request template.
- **GitHub Actions** -- `pages.yml` deploys the website to GitHub Pages on every push that touches `site/`; `ci.yml` rebuilds the database and verifies that the saved proof in `sql/outputs/` is byte-for-byte reproducible.
- **Published website** at <https://ahmedbakr78.github.io/gam3eya-information-modeling/>.

### Changed

- Repository About: refined description and the website URL.
- Discussions enabled on the repository.

### Verified

- `./tools/run_all.sh` is green and leaves `sql/outputs/` unchanged (the proof reproduces exactly).
- The site keeps zero runtime dependencies; only the build needs the `markdown` package.

## [1.0.0] - 2026-12-09

First complete release: the information-modeling deliverables, the database, the proof pack and the web app.

### Added

- **Model** -- 14 entity classes for the gam'eya domain: people and roles, circles, memberships, shares, transfers, turns, swaps, rounds, contributions, guarantees, payments, penalties, payouts and audit events.
- **Solution document** -- problem statement, 12 client questions with assumed answers, 14 assumptions, identity of every entity, 20 relationships written as two sentences, 14 design decisions with rejected alternatives, difficult-case table.
- **Database** -- SQLite DDL with primary, candidate and foreign keys, `CHECK` constraints, referential actions, 7 triggers (same-circle checks, transfer application, automatic late penalty, guarantee payment check) and 5 reporting views.
- **Normalization** -- two raw forms (the notebook page and the turn/swap sheet) taken from UNF to 3NF step by step, plus a 3NF audit of all 14 relations.
- **Sample data** -- 409 rows across 14 tables: 15 people, 2 circles, 18 shares and turns, 18 rounds, 144 contributions, 133 payments, 13 penalties, 14 payouts, generated deterministically by `tools/generate_seed.py`.
- **Queries** -- 12 queries, including the 4 required ones (pot received but not fully paid, total owed per member per circle, turn order after swaps, late payments per member) and 8 extras (pot funding, guarantee exposure, transfer trail, member statement, multi-share holders, penalty ledger + accrual, integrity checks, current round).
- **Proof pack** -- saved query output, schema dump, row counts and foreign-key check in `sql/outputs/`.
- **Web app** -- interactive ledger with 9 views, real business rules in the browser (automatic penalty, swaps, waivers), light/dark/auto themes, five accents, density and motion settings, as-of date, export/import/reset, statements and Q1-Q4 proofs.
- **Website** -- 8 pages generated from the Markdown deliverables, custom SVG E-R diagram, reading progress, copy buttons, print styles, no visible scrollbars, mobile-first, zero runtime dependencies.
- **Repository** -- README, AGPL-3.0 license, contributing guide, this changelog, GitHub topics and a tagged release.

### Fixed (during development, documented in `docs/06-problems-faced.md`)

- Round/turn circle mismatch that aborted a multi-row insert and cascaded into three foreign-key errors.
- Original turn holder showing the replacement after a share transfer.
- Share 12 assigned to the wrong member.
- CLI parameter `2026-12-09` evaluated as the integer `2005`.
- Late-payment classification mixing principal and penalties.
- Penalty accrual charged on penalties.
- `acquired_on` renamed to `holder_since` to match what the trigger stores.

### Known limitations

- Money is stored as `REAL` (production: integer piasters).
- Guarantee exposure does not filter by the guarantee period.
- Payout receiver vs turn holder is checked by a query, not by a constraint.
- Single-user demo without authentication.
