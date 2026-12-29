# RunOrgs product manual · editable source

Open **manual.html** in a desktop browser for an offline, linked copy. For an interactive figure, open **figures/price-review.html**. It requires no account, makes no external requests and stores no edits after reload. It illustrates a single proposal decision. The full RunOrgs desktop client remains a proposed product.

## Where to edit

| File | Purpose |
| --- | --- |
| opening.py, detail.py, walkthroughs.py, visual.py | First six decisions, working examples, handoffs, screen layouts and style samples |
| core.py, setup.py, team.py, business.py | Record fixtures, screen data, ordered controls, fields and workflows |
| interaction.py, ux.py | Shared behaviors, menu registry, research sources and moderated tests |
| engineering.py, upstream.py, erp.py, validation.py | System design, integration evidence, platform options and testing gates |
| make.py, registry.py, export.py | Page order, drawings, links, HTML and data generation |
| book.css, fit.js, print.mjs | Page geometry, type, layout preflight and tagged browser print |
| figures/ | 81 individually editable SVGs plus one offline HTML interaction. SVGs are rebuilt from the Python drawing functions. Preserve hand edits in a separate file or update the drawing function. |
| fonts/ | Inter Tight and IBM Plex Mono with their license texts |
| fixtures/ | Fictional import CSV and supplemental test brief. Neither belongs in an employee's live profile. |

**register.json** contains screens, the shared menu surface, controls with test and event IDs, named transitions, workflow steps, example requests, authority mappings, state machines, figure descriptions, sources and a page index. **RunOrgs-Coverage.csv** contains the same flattened action assertions for spreadsheets. A row is a proposed test case. Only the bounded tests described in the manual and QA report have been run.

The screen and control suffixes are stable references. Preserve order when changing a label. Append new actions and keep retired IDs reserved. Check all incoming references before moving an action. SCR-000 groups shared menu placements. A release gate on a destination takes precedence over an earlier parent screen. A figure may show a sequence of available controls in one strip. Its adjacent ordered annotations and control rows give the actual conditions.

## Rebuild

From the directory containing package.json, use Python 3.14, Node.js 24, npm and an installed stable Google Chrome. The package lock captures Playwright 1.66.1. The edition was printed with Chrome 159.0.8154.113. Install dependencies first. The source generation itself uses the Python standard library.

```sh
npm ci
python3 -B specification/make.py
node specification/print.mjs
node specification/check-figure.mjs
python3 -B specification/fixture_checks.py
python3 -B specification/proofs.py
python3 -B specification/erp.py
```

The print step writes into **output/pdf**. Use Chrome's layout diagnostics in **tmp/pdfs** to catch clipped boxes. Do not infer release readiness from an HTML or fixture test. The upstream gateway probe is separate. Its header and the worker evidence chapter give the installation, isolation and network requirements. Never run it in a real employee home.

## Check the export

Use a Python environment with pypdf 6.21.4, pypdfium2 5.13.0 and Pillow 13.0.0. Run these commands from the same root.

```sh
python3 specification/audit.py output/pdf/RunOrgs-Product-Specification.pdf output/pdf/RunOrgs-Coverage.csv tmp/pdfs/audit.json
python3 specification/contact.py
```

The price scanner uses a broad page-level heuristic. Read its flags in context. In the published edition pages 10 and 93 contain other leads' prices and aggregate values. On page 108, the extracted “02” after $2,000 is the next annotation number. Page 317 includes separate budget and workshop tests. The submitted price remains $1,500 before correction and $2,000 after it. The stricter alternative uses $2,000.01.

The bundle includes a **verification** directory with this edition's evidence. Browser diagnostics and PDF structure checks do not establish PDF/UA conformance, real assistive-technology usability, employee productivity, provider approval or a successful production integration.
