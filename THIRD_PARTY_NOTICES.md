# Third-party notices

This repository is licensed under the **GNU Affero General Public License v3.0** (AGPL-3.0) -- see [`LICENSE`](LICENSE). Everything in it that was not written for this project is listed here, with its own license.

## Bundled at runtime

### sql.js -- SQLite compiled to WebAssembly

- **Where:** `site/assets/js/vendor/sql.js/sql-wasm-inline.js`
- **License:** MIT
- **Upstream:** <https://github.com/sql-js/sql.js>
- **Local license file:** `site/assets/js/vendor/sql.js/sql.js.LICENSE`

```text
MIT license

Copyright (c) 2017 sql.js authors (see AUTHORS)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Mermaid -- diagrams in the documentation pages

- **Where:** `site/assets/js/vendor/mermaid.min.js`
- **License:** MIT
- **Upstream:** <https://github.com/mermaid-js/mermaid>
- **Local license file:** `site/assets/js/vendor/mermaid.LICENSE`

```text
The MIT License (MIT)

Copyright (c) 2014 - 2022 Knut Sveidqvist

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The minified Mermaid bundle also contains Mermaid's own transitive dependencies; their notices travel with the upstream distribution and its license file.

## Build-time only (not distributed in `site/`)

| Tool | License | Used for |
|------|---------|----------|
| Python 3 | PSF-2.0 | Running the build scripts |
| Python-Markdown | BSD-3-Clause | Rendering `docs/*.md` into website pages |
| SQLite 3 CLI | Public domain | Building and querying `gam3eya.db` |
| Mermaid CLI / GitHub Mermaid | MIT | Rendering diagrams on GitHub |

## Original work

The business analysis, the model, the schema, the seed generator, the sample story, the queries, the documentation, the website and the ledger app are original work by Ahmed Abobakr. The sample people and circles are fictional. The images in `site/assets/img/` are the project's own logo, generated from the author's source mark.

If you reuse the model, the SQL or the sample data, keep the AGPL notice and cite the project -- see [`CITATION.cff`](CITATION.cff).
