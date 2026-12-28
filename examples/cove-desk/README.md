# Cove Desk

This is a fictional, offline service concept for the RunOrgs founder challenge. Open [index.html](index.html) directly in a browser with the adjacent files intact. No server, installation, model connection or account is required.

- [The callback prototype](index.html#intake) turns predefined office-hours or directions choices into a locally reviewed callback note. “Speak with a person” bypasses the time question. Refreshing or choosing “Start over” clears the example.
- [The practice brief](brief.html) prints as one US Letter page.
- [The presentation](deck.html) offers a five-slide walkthrough. Follow the links or scroll. The print stylesheet uses a wide slide format.
- [The sales guide](sales.md) contains a ten-minute discovery exercise, outreach drafts, an evaluation outline and evidence guidance.

The illustration is drawn locally in [coast.js](coast.js). The pages have no external assets, text entry, microphone, analytics, persistence, calling, booking, charges or clinical functionality. The proposed $199 monthly price is unvalidated. The calculator rounds the number of incremental useful callbacks up to a whole count, assuming a positive contribution after costs. Actual contribution could be zero.

## Verification

With the repository dependencies and Playwright Chromium or local Chrome available, run this command from the repository root.

```sh
node examples/cove-desk/verify.mjs
```

The verifier blocks and reports any attempted HTTP request. It tests all six routine request and time combinations, direct human routing, editing, review, reset, calculation, navigation, printing and document width at 320, 390, 820 and 1440 CSS pixels. Print checks verify one handout page and five slides at desktop width. Narrow viewports exercise responsive behavior in desktop Chrome. No physical device or live receptionist is involved.

See [desktop](proof/desktop.png), [mobile](proof/mobile.png), [callback note](proof/intake.png), [direct handoff](proof/handoff.png), [full site](proof/full.png) and [presentation](proof/presentation.png).
