#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Build the static website from the Markdown deliverables.

- docs/*.md  ->  site/*.html   (one source of truth, no drift)
- site/src/*.html fragments   -> custom pages
- site/_layout.html           -> shared shell

Run:  python3 tools/build_site.py
"""
import re
from datetime import date
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
DOCS = ROOT / "docs"
SRC = SITE / "src"
REPO_URL = "https://github.com/Ahmedbakr78/gam3eya-information-modeling"

NAV = [
    ("index", "Home", "index.html"),
    ("model", "Model", "model.html"),
    ("database", "Database", "database.html"),
    ("queries", "Queries", "queries.html"),
    ("problems", "Problems", "problems.html"),
    ("app", "Ledger app", "app.html"),
    ("about", "About", "about.html"),
]

DOC_PAGE = {
    "01-solution-document.md": "model.html",
    "03-er-diagram.md": "database.html",
    "04-logical-model.md": "database.html",
    "05-normalization.md": "database.html",
    "06-problems-faced.md": "problems.html",
    "07-query-results.md": "queries.html",
    "10-system-design.md": "system-design.html",
    "11-data-dictionary.md": "data-dictionary.html",
}

MERMAID_RE = re.compile(r'<pre><code class="language-mermaid">.*?</code></pre>', re.S)
MERMAID_SCRIPTS = ('<script defer src="assets/js/vendor/mermaid.min.js"></script>\n'
                   '  <script defer src="assets/js/mermaid-init.js?v=2"></script>')


def nav_html(active):
    out = []
    for key, label, href in NAV:
        current = ' aria-current="page"' if key == active else ""
        out.append(f'        <a href="{href}"{current}>{label}</a>')
    return "\n".join(out)


def demote_headings(html):
    for level in (5, 4, 3, 2, 1):
        html = re.sub(rf"<h{level}(\s[^>]*)?>", lambda m, l=level: f"<h{l+1}{m.group(1) or ''}>", html)
        html = html.replace(f"</h{level}>", f"</h{level+1}>")
    return html


def rewrite_links(html):
    # site source -> built page
    html = html.replace('href="../site/index.html"', 'href="index.html"')
    html = html.replace('href="../site/"', 'href="index.html"')
    # repo files -> GitHub
    html = re.sub(r'href="\.\./([^"]+)"',
                  lambda m: f'href="{REPO_URL}/blob/main/{m.group(1)}"', html)

    def doc_link(m):
        filename, anchor = m.group(1), m.group(2) or ""
        return f'href="{DOC_PAGE.get(filename, "index.html")}{anchor}"'

    html = re.sub(r'href="(\d\d-[^"#]+\.md)(#[^"]*)?"', doc_link, html)
    return html


def render_docs(filenames, toc=True, demote=True):
    text = "\n\n---\n\n".join((DOCS / f).read_text() for f in filenames)
    if toc:
        text = "[TOC]\n\n" + text
    html = markdown.markdown(
        text,
        extensions=["tables", "fenced_code", "toc", "sane_lists", "attr_list"],
        extension_configs={"toc": {"toc_depth": "2-3"}},
    )
    if demote:
        html = demote_headings(html)
    html = rewrite_links(html)
    return html


def split_toc(html):
    """Return (toc_html, rest) so a diagram can be placed after the TOC."""
    m = re.match(r'(<div class="toc">.*?</div>)\s*', html, re.S)
    if not m:
        return "", html
    return m.group(1), html[m.end():]


def replace_mermaid(html, svg):
    seen = [0]

    def repl(m):
        seen[0] += 1
        if seen[0] == 1:
            return '<div class="diagram-wrap">' + svg + "</div>"
        return m.group(0)  # later diagrams are rendered by the vendored Mermaid

    return MERMAID_RE.sub(repl, html)


def page(key, title, description, content, scripts=""):
    layout = (SITE / "_layout.html").read_text()
    replacements = {
        "{{TITLE}}": title,
        "{{DESCRIPTION}}": description,
        "{{PAGE}}": key,
        "{{NAV}}": nav_html(key),
        "{{YEAR}}": str(date.today().year),
        "{{SCRIPTS}}": scripts,
    }
    for token, value in replacements.items():
        layout = layout.replace(token, value)
    layout = layout.replace("{{CONTENT}}", content)
    (SITE / f"{key}.html").write_text(layout)


def custom(name):
    return (SRC / name).read_text()


def main():
    svg = (SRC / "er-core.svg").read_text().strip()
    built = []

    # -- home --
    home = custom("index.html").replace("{{ER_SVG}}", svg)
    page("index", "Home",
         "A gam'eya modeled in 3NF: 14 relations, 12 SQL proof queries, an interactive light/dark ledger.",
         home)
    built.append("index.html")

    # -- solution document --
    model = render_docs(["01-solution-document.md"])
    page("model", "Solution document",
         "The gam'eya story, client questions, assumptions, entity identities, relationships and design decisions.",
         doc_shell("Deliverable 01 · Solution document", "Solution document", "The business problem, the questions we would ask the client, every entity and relationship, and the decisions behind them.",
                   model, '<a class="btn btn-secondary" href="database.html">Database design</a><a class="btn btn-ghost" href="app.html">Open the app</a>'))
    built.append("model.html")

    # -- database design: ER + logical + normalization --
    db_html = render_docs(["03-er-diagram.md", "04-logical-model.md", "05-normalization.md"])
    db_html = replace_mermaid(db_html, svg)
    page("database", "Database design",
         "Conceptual E-R, logical relational model in 3NF and the full normalization walk-through.",
         doc_shell("Deliverable 02 · Database design", "Database design", "Conceptual E-R, the logical model in relational notation, and two raw forms normalized all the way to 3NF.",
                   db_html, '<a class="btn btn-secondary" href="queries.html">Proof queries</a><a class="btn btn-ghost" href="model.html">Design decisions</a>'),
         MERMAID_SCRIPTS)
    built.append("database.html")

    # -- query results --
    queries = render_docs(["07-query-results.md"])
    page("queries", "Query results",
         "Twelve SQL queries with their saved results on the seeded gam'eya database.",
         doc_shell("Deliverable 04 · Data &amp; queries", "Data &amp; queries", "Twelve queries -- the four required ones and eight extra -- with the saved console output and the story each one proves.",
                   queries, '<a class="btn btn-secondary" href="app.html">Run the proofs in the app</a><a class="btn btn-ghost" href="database.html">See the schema</a>'))
    built.append("queries.html")

    # -- problems faced --
    problems = render_docs(["06-problems-faced.md"])
    page("problems", "Problems faced",
         "Thirteen real problems from the build: cause, fix and lesson -- including three unsolved.",
         doc_shell("Deliverable 03 · Problems faced", "Problems faced", "What went wrong, why, how we fixed it and what we learned -- with the unsolved ones explained instead of hidden.",
                   problems, '<a class="btn btn-secondary" href="model.html">The model</a><a class="btn btn-ghost" href="app.html">Open the app</a>'))
    built.append("problems.html")

    # -- demo app --
    page("app", "Ledger app",
         "The Gam'eya ledger: record payments, swap turns, waive penalties, open statements -- light and dark, mobile-first.",
         custom("app.html"),
         '<script src="assets/js/vendor/sql.js/sql-wasm-inline.js"></script>\n'
         '  <script src="assets/js/app-sql.js"></script>\n'
         '  <script src="assets/js/app.js"></script>')
    built.append("app.html")

    # -- architecture (rendered Mermaid diagrams) --
    arch = render_docs(["08-architecture.md"])
    page("architecture", "Architecture",
         "How the story becomes a database and the database becomes the site: four diagrams and the file map.",
         doc_shell("Deep dive · Architecture", "Architecture &amp; data flow", "One story, three layers: the model, the database and the web. Every arrow below is generated, not copied.",
                   arch, '<a class="btn btn-secondary" href="database.html">Database design</a><a class="btn btn-ghost" href="about.html">About</a>'),
         MERMAID_SCRIPTS)
    built.append("architecture.html")

    # -- defense guide --
    defense = render_docs(["09-defense-guide.md"])
    page("defense", "Defense guide",
         "Expected discussion questions with short answers and a change-request drill.",
         doc_shell("Deep dive · Defense", "Defense guide", "Questions we expect in the individual discussion, with answers that point to the file or query that proves them.",
                   defense, '<a class="btn btn-secondary" href="model.html">Solution document</a><a class="btn btn-ghost" href="database.html">Database design</a>'))
    built.append("defense.html")

    # -- system design (bonus) --
    sysdesign = render_docs(["10-system-design.md"])
    page("system-design", "System design",
         "The gam'eya as a platform: six services, their tables, architecture, patterns, the payment flow and security roles.",
         doc_shell("Bonus · System design", "System design", "The book split into six services: who owns which table, how they talk, which patterns hold it together, the critical payment flow and who may see what.",
                   sysdesign, '<a class="btn btn-secondary" href="database.html">Database design</a><a class="btn btn-ghost" href="architecture.html">Architecture &amp; data flow</a><a class="btn btn-ghost" href="' + REPO_URL + '/blob/main/submission/system-design.pdf">Submission PDF (6 pages)</a>'),
         MERMAID_SCRIPTS)
    built.append("system-design.html")

    # -- data dictionary --
    dictionary = render_docs(["11-data-dictionary.md"])
    page("data-dictionary", "Data dictionary",
         "Every relation, column, rule and owner service in the Gam'eya model.",
         doc_shell("Reference · Data dictionary", "Data dictionary",
                   "All 14 relations column by column: meaning, constraints, triggers and the service that owns each table.",
                   dictionary, '<a class="btn btn-secondary" href="database.html">Database design</a><a class="btn btn-ghost" href="system-design.html">System design</a>'),
         MERMAID_SCRIPTS)
    built.append("data-dictionary.html")

    # -- story of circle 1 --
    story = render_docs(["12-story-of-circle-one.md"])
    page("story", "Circle 1 story",
         "Gam'eya El-Nour told through its real rows: cast, swaps, dropout, guarantees, pot funding and Tarek's fixed statement.",
         doc_shell("Deep dive · Circle 1 story", "The story of Circle 1",
                   "Twelve people, twelve shares, two swaps, one dropout, three guarantees and nine opened rounds -- Gam'eya El-Nour told through its real rows and diagrams.",
                   story, '<a class="btn btn-secondary" href="queries.html">Query results</a><a class="btn btn-ghost" href="app.html">Open the ledger</a>'),
         MERMAID_SCRIPTS)
    built.append("story.html")

    # -- about --
    page("about", "About",
         "About the Gam'eya information-modeling project, its author, tools and license.",
         custom("about.html"))
    built.append("about.html")

    print("built " + ", ".join(built))


def doc_shell(eyebrow, title, lead, content, actions=""):
    return (
        '<header class="doc-hero"><div class="doc-hero-inner">'
        f'<span class="eyebrow">{eyebrow}</span>'
        f'<h1>{title}</h1>'
        f'<p>{lead}</p>'
        f'<div class="doc-actions">{actions}</div>'
        "</div></header>"
        f'<div class="doc-body"><article class="prose">{content}</article></div>'
    )


if __name__ == "__main__":
    main()
