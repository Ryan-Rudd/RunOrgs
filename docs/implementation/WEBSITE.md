# Commercial roofing website · acceptance B

[Open the self-contained preview and source](./website/index.html) · [Desktop](./website/desktop.jpg) · [Mobile](./website/mobile.jpg) · [Completed draft](./website/mobile-review.jpg)

The fictional company Gable & Field received the exact request “Build a professional website for my commercial roofing company.” Its designer had access to approved research notes and could propose a file. The test granted no authority to publish, contact customers or browse the web.

The preview runs from a local copy of `index.html` in a browser. The visitor can enter project details, review the draft and save a text file. The page has no submission endpoint, analytics, payment flow or external assets. Nothing was published.

## Research and scope

Three observations were approved in an isolated test company. The compiled request contained all three. This test exercises evidence retrieval. Research was curated for the test, and the employee did not independently visit these pages.

- [Baker Roofing](https://bakerroofing.com/commercial-roofing-company/) organizes commercial work by building type and roof system. The inquiry asks about both.
- [CentiMark](https://www.centimark.com/) separates emergency assistance from new project intake. The draft avoids promising emergency service or any other unconfirmed offer.
- [W3C’s form labeling guidance](https://www.w3.org/WAI/tutorials/forms/labels/) informed the check that controls have programmatically associated labels.

The owner still needs to confirm public contact details, service area, the list of services and brand assets. The commercial audience is inferred. Specific roof examples and phrasing need editorial review by the business. No conversion or local market research was measured.

## Implementation and inspection

The compiler prepared design alternatives, a page specification and separate instructions for a hero illustration, brand mark and navigation arrow. The selected direction uses deep teal and copper, an architectural drawing with a 30 by 23 aspect ratio, a three-step process and a single form. An audited local renderer built the HTML, CSS, inline SVG and scripted interactions. The model supplied structured copy. The drawing depicts no real project and uses no third-party imagery.

An earlier run introduced a seasonal focus without supporting evidence and an unsupported repair promise. A general copy check now filters first-person offers and season references absent from the approved brief. Regression tests check an explicitly supplied seasonal offer and a borrowed competitor claim. The final run replaced an unsupported introduction with directions for preparing a request.

We reviewed the actual full-page captures. The mobile layout stacks the drawing below the primary action. The original “Submit” label could imply transmission, so a follow-up task changed only the button to “Review request.” The version check and independent source comparison confirmed that this was the only HTML change.

| Stage | Observed result |
| --- | --- |
| Initial site | Hermes 0.17.0 using local Ollama `qwen3:4b-instruct`, 1 turn, 2,191 reported tokens, 15.157 s elapsed |
| Copy revision | Deterministic button edit, 0 model turns, 1.018 s elapsed |
| Initial offline Chrome audit | 1,440, 820 and 390 px widths. Lowest sampled contrast was 6.72 to 1. No runtime errors or external requests observed |
| Revised page audit | Native Chrome controls checked at 320, 390, 820 and 1,440 px widths. No horizontal overflow before or after reviewing the draft |
| Interactions | Keyboard focus, mobile menu open and Escape, inquiry navigation, blank input rejection, review focus, downloaded filename and exact UTF-8 content, clearing a stale download on further edits |
| Final HTML SHA-256 | `2c2e36d205fb2fafdec32fb30e5a559ab0ca8a78cab41adf8ab0c7bbae83ee5d` |

Chrome used isolated profiles. The checks cover desktop viewport emulation and local file generation. They do not constitute physical-device testing, a full accessibility audit or model-based visual evaluation. The employee’s browser checks inspect rendered geometry, accessibility and behavior. Screenshot review was performed separately.

## Reproduction

Use a trusted pinned Hermes checkout, a loopback Ollama server with the installed model and Chrome. Run from the project root. The harness uses synthetic company records and approves only the expected local HTML file action for these two cases. It writes working records under the ignored `qa/intelligence/` folder. Keep this directory private.

```sh
export RUNORGS_TEST_HERMES=/path/to/trusted/hermes-agent
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:11434
export RUNORGS_TEST_MODEL=qwen3:4b-instruct
node scripts/intelligence-proof.mjs --commercial B F
node scripts/verify-commercial-website.mjs qa/intelligence/proof-REPLACE
```

Use the printed proof folder for the last command. Model output and execution times can vary. The checked-in files contain only the final fictional page and selected screenshots.
