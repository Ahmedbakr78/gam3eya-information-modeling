#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Print docs/10-system-design-submission.md to submission/system-design.pdf (A4).

Needs the `markdown` package and Google Chrome (override the binary with $CHROME);
`pdfinfo` (poppler) is used to enforce the 8-page limit when it is installed.
Not part of run.sh: the PDF is a committed artefact, rebuild it only when the
source document changes. Run: python3 tools/build_submission_pdf.py
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs" / "10-system-design-submission.md"
OUT = ROOT / "submission" / "system-design.pdf"
MERMAID = ROOT / "site" / "assets" / "js" / "vendor" / "mermaid.min.js"
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
REPO = "https://github.com/Ahmedbakr78/gam3eya-information-modeling/blob/main/docs/"
MAX_PAGES = 8

CSS = """
@page { size: A4; margin: 12mm 13mm; }
body { font: 9.3pt/1.38 -apple-system, "Helvetica Neue", Arial, sans-serif; color: #111; margin: 0; }
h1 { font-size: 17pt; margin: 0 0 6px; }
h2 { font-size: 12pt; margin: 12px 0 5px; border-bottom: 1px solid #bbb; break-after: avoid; }
p, ol { margin: 5px 0; }
a { color: #111; }
code { font: 8.2pt Menlo, monospace; }
table { border-collapse: collapse; width: 100%; font-size: 8.4pt; margin: 5px 0; }
th, td { border: 1px solid #ccc; padding: 2.5px 4px; text-align: left; vertical-align: top; }
th { background: #f0f0f0; }
td code, th code { font-size: 7.6pt; }
tr { break-inside: avoid; }
.mermaid { text-align: center; break-inside: avoid; margin: 6px 0; }
.mermaid svg { max-width: 100% !important; max-height: 235mm; height: auto; }
@page wide { size: A4 landscape; margin: 10mm; }
.mermaid.wide { page: wide; }
.mermaid.wide svg { width: 100% !important; max-height: 186mm; }
.lead { page: wide; }
.lead .mermaid.wide svg { max-height: 168mm; }
.pair { display: flex; gap: 10px; align-items: center; break-inside: avoid; }
.pair .mermaid { flex: 1; min-width: 0; }
.pair .mermaid svg { max-height: 82mm; }
"""


def main():
    html = markdown.markdown(SRC.read_text(), extensions=["tables", "fenced_code", "md_in_html", "sane_lists"])
    html = re.sub(r'<pre><code class="language-mermaid">(.*?)</code></pre>',
                  r'<pre class="mermaid">\1</pre>', html, flags=re.S)
    # The two wide diagrams get a landscape page each so their labels stay readable.
    html = re.sub(r'<pre class="mermaid">(?=flowchart|sequenceDiagram)', '<pre class="mermaid wide">', html)
    # A heading and its lead-in move to the landscape page with their diagram,
    # so neither is left alone at the foot of the page before.
    html = re.sub(r'(<h2>[^\n]*</h2>\s*<p>(?:(?!</p>).)*</p>\s*<pre class="mermaid wide">(?:(?!</pre>).)*</pre>)',
                  r'<div class="lead">\1</div>', html, flags=re.S)
    html = re.sub(r'href="(\d\d-[^"]+)"', rf'href="{REPO}\1"', html)
    doc = f"""<!doctype html><html lang="en"><meta charset="utf-8">
<title>Gam'eya: System Design Document</title><style>{CSS}</style>
{html}
<script src="{MERMAID.as_uri()}"></script>
<script>mermaid.initialize({{startOnLoad: true, theme: "neutral"}});</script>
</html>"""
    OUT.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / "doc.html"
        page.write_text(doc)
        pdf = Path(tmp) / "out.pdf"
        subprocess.run([CHROME, "--headless", "--disable-gpu", "--allow-file-access-from-files",
                        f"--user-data-dir={tmp}/profile", "--no-first-run", "--no-pdf-header-footer",
                        "--virtual-time-budget=30000", f"--print-to-pdf={pdf}", page.as_uri()],
                       check=True, capture_output=True, timeout=180)
        data = pdf.read_bytes()
        # Fixed dates (same length, so the xref offsets stay valid).
        data = re.sub(rb"/(CreationDate|ModDate) \(D:\d{14}", rb"/\1 (D:20261217000000", data)
        pdf.write_bytes(data)
        if shutil.which("pdfinfo"):
            info = subprocess.check_output(["pdfinfo", str(pdf)], text=True)
            pages = int(re.search(r"^Pages:\s+(\d+)", info, re.M).group(1))
            if pages > MAX_PAGES:
                sys.exit(f"ERROR: {pages} pages, the brief allows at most {MAX_PAGES}; {OUT} not replaced")
            print(f"{pages} pages (limit {MAX_PAGES})")
        shutil.copyfile(pdf, OUT)
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
