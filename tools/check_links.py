#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Check internal links and anchors in the built site and the Markdown docs.

External links (http/https) are reported but not fetched.
Run: python3 tools/check_links.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
DOCS = ROOT / "docs"

HREF = re.compile(r'href="([^"]+)"')
MD_LINK = re.compile(r"\]\(([^)\s]+)\)")
ID = re.compile(r'\bid="([^"]+)"')


def anchors(path):
    return set(ID.findall(path.read_text(errors="ignore")))


def check_html_pages():
    problems, checked = [], 0
    pages = sorted(SITE.glob("*.html"))
    known = {p.name: p for p in pages}
    for page in pages:
        ids = anchors(page)
        for href in HREF.findall(page.read_text(errors="ignore")):
            if href.startswith(("http://", "https://", "mailto:", "javascript:")):
                continue
            checked += 1
            target, _, frag = href.partition("#")
            target = target.split("?")[0]
            dest = page if not target else known.get(target) or (SITE / target if (SITE / target).exists() else None)
            if dest is None:
                if target.endswith(".html"):
                    problems.append(f"{page.name}: missing page {target}")
                continue
            if frag and frag not in anchors(dest):
                problems.append(f"{page.name}: missing anchor #{frag} in {dest.name}")
    return checked, problems


def check_docs():
    problems, checked = [], 0
    for doc in sorted(DOCS.glob("*.md")):
        for href in MD_LINK.findall(doc.read_text(errors="ignore")):
            if href.startswith(("http://", "https://", "mailto:")):
                continue
            checked += 1
            target, _, frag = href.partition("#")
            target = target.split("?")[0]
            if not target:
                continue
            if target.startswith("../"):
                dest = (DOCS / target).resolve()
            else:
                dest = DOCS / target
            if not dest.exists():
                problems.append(f"{doc.name}: missing {target}")
            elif frag and dest.suffix == ".md":
                text = dest.read_text(errors="ignore")
                heads = re.findall(r"^#+\s+(.*)$", text, re.M)
                slug = lambda h: re.sub(r"[^a-z0-9 -]", "", h.lower()).replace(" ", "-")
                if frag not in {slug(h) for h in heads}:
                    problems.append(f"{doc.name}: missing anchor #{frag} in {target}")
    return checked, problems


def main():
    c1, p1 = check_html_pages()
    c2, p2 = check_docs()
    for p in p1 + p2:
        print("WARN", p)
    print(f"checked {c1} site links and {c2} doc links -- {len(p1) + len(p2)} problem(s)")
    raise SystemExit(1 if p1 or p2 else 0)


if __name__ == "__main__":
    main()
