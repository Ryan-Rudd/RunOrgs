# Desktop verification · 29 December 2026

See [Linux desktop verification](linux.md#verification) for the commands and dedicated Colima environment.

## Alpha.5 automatic website access

Follow Mia’s test run from the [connected website](../output/verification/website-connected.png) through the [assignment](../output/verification/website-assignment.png) and [five completed steps](../output/verification/website-result.png). The owner then [changed the access mode](../output/verification/website-access.png) and [reviewed three entries together](../output/verification/website-review.png). Separate assignments verified the [text editor save](../output/verification/linux-editor-result.png) and [calculator display](../output/verification/linux-calculator-result.png).

Tests ran on an Apple silicon Mac with the installed Hermes Agent, local Ollama `llama3.2:1b`, Firefox on the employee’s Linux desktop, and disposable companies and browser profiles. The live HTTPS checks used the RunOrgs service and Linux controller. The UI walkthrough launched the packaged Mac resources in Electron with an isolated test profile outside the production keychain. Owner input in these tests was automated.

| Check | What happened |
| --- | --- |
| [Signed-in external site](../tests/linux-demo-site.mjs) | The owner signed in privately with the [QA Store practice account](https://qa.randomly.online/login), granted one employee automatic access and returned control. With the private viewer closed, a fresh Firefox process reused the session. Hermes responded twice. The employee opened **Deals**, verified a discount label, opened **Wishlist**, and verified **My Wishlist** and the page address. No per-step decision, cart change or purchase. The test checked that the practice login values stayed out of model instructions and company records. |
| [Public Instagram](../tests/linux-site-https.mjs) | On [About Instagram](https://about.instagram.com/), Hermes opened the navigation menu and followed **Our story**. The test checked [the new address](https://about.instagram.com/about-us) and its heading. A separate run opened the [Reels information page](https://about.instagram.com/features/reels) and checked the address and changed text. Neither needed step approvals. These are public information pages. No feed playback was tested. |
| Public profile limit | The [main Instagram profile](https://www.instagram.com/instagram/) triggered private inspection. The final profile run stopped before input. No Instagram account was used. A prior attempt to open a clip could not verify the result. Signed-in Instagram navigation remains unverified. |
| [Goal-only navigation](../tests/linux-site-https.mjs) | On the [W3C tabs example](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/examples/tabs-manual/), the instruction was `Find “Carl Joachim Andersen”`. The starting panel lacked the phrase. Hermes selected navigation and RunOrgs verified the phrase in the final visible text. A separate run with the tab named explicitly also passed. |
| [Signed-in draft and access changes](../tests/linux-interactive-e2e.mjs) | After a restart, Mia opened a form on a synthetic signed-in site, filled Title, Message and Priority, and saved a requested draft from one instruction. Five actions, no step approvals. The returned text included the saved values. Changing to **Review every step** preserved the sign-in and invalidated the old grant. |
| Restart and revocation | The walkthrough then declined an action, reviewed a group of fields and saved a second draft with individual reviews. After another restart, Firefox showed the saved draft. Revoking the grant while a review was open blocked the stale decision. Mousepad file creation and galculator display checks passed. |
| [Guest checks](../tests/linux-website-guest.mjs) | Isolated Firefox withheld POST, PUT and PATCH during automatic navigation and typing. It distinguished an omitted login link from a private prompt, rejected a replaced control, detected truncation and flagged a second click that did not change the page. |
| [Failure tests](../tests/linux-interaction-runner.test.mjs) | Synthetic endpoints exercised missing or changed forms, repeated labels, changed destinations, lost acknowledgements, stopping, revocation, company switching and a lookup that could not verify its target. 385 Node tests and 23 Python guest tests passed across the suites. The register check matched 682 controls. |

An initial trial on SauceDemo reached its catalog during private sign-in. The direct catalog URL returned HTTP 404 on a fresh visit. The employee browser requires a successful HTML response, so that route remains unsupported. The external signed-in test used QA Store instead. Run the [live checks](linux.md#optional-checks-against-real-sites) sequentially with the current image. A blocked profile check is separate from a passing navigation test.

The final QA Store rerun also passed. The dedicated Docker 29.5.2 engine reported zero containers and zero volumes after cleanup. Routine navigation has no write permit. A site may still change account state when a page loads. Use a dedicated account with limited permissions. No test sent messages, posted, followed accounts, paid, or used a personal login. The Mac signature is ad hoc. The unsigned Windows x64 package was built and compared with the Mac resources but has not run on Windows. Both ZIP archives passed integrity and checksum checks.

## Alpha.4 interactive computers

Apple silicon Mac, Electron 44.13.3, local Hermes Agent with Ollama and `llama3.2:1b`, Linux containers on the dedicated RunOrgs engine. The Electron walkthrough used the packaged app resources and disposable company storage. The owner actions in these tests were automated. No production login, customer data or external delivery was used.

| Check | Observed result |
| --- | --- |
| [Interactive desktop walkthrough](../tests/linux-interactive-e2e.mjs) | The owner signed into a synthetic site in private Firefox and granted Mia interactive access. Declining the first step sent no input. Given “Start a fresh draft”, Hermes selected **New draft**. With one longer instruction it opened a form, filled three reviewed entries and clicked **Save draft** after a separate review. |
| Explicit steps and persistence | Mia entered a title and message, selected Urgent, checked Include summary, clicked Save draft and verified the result. After restarting RunOrgs, a fresh Firefox session displayed all four saved values from the guest service. Revoking access stopped the next review and invalidated its token. |
| [Public HTTPS interaction](../tests/linux-site-https.mjs) | On the [W3C manual tabs example](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/examples/tabs-manual/), the initial panel lacked “Carl Joachim Andersen”. The employee clicked **Carl Andersen** and verified the newly visible text. This used a public site without an account. |
| Real Linux apps | The packaged walkthrough entered “Team notes”, appended “ are ready” and verified a saved Mousepad file. It entered 123 × 4 and pressed Equals in galculator. The guest read back 492 from the app. [Additional native checks](../tests/linux-native-guest.mjs) ran offline. |
| [Parallel employees and handback](../tests/linux-e2e.mjs) | The packaged regression passed private takeover, restart, handback, reading Wikipedia, sharing a reviewed sentence and checking the calculator by OCR. Mia and James ran simultaneous assignments on separate Linux computers and returned independent results. The second employee did not inherit the first browser profile. The dedicated Docker 29.5.2 engine had zero containers and zero volumes after cleanup. |
| [Browser controls](../tests/linux-website-guest.mjs) | A network-isolated Firefox test exercised a menu, tab, editable region, numeric field and radio controls. It rejected an unapproved write, truncated entry, replaced element and password challenge. |
| [Recovery and permissions](../tests/linux-interaction-runner.test.mjs) | Automated tests with synthetic endpoints covered a changed form, switching companies, revocation, expired approval, restart, missing acknowledgment, an old success message, a negative save result and a delayed confirmation. The full Node suite passed 352 tests. The guest suite passed 21 Python tests. The coverage register matched 682 rows. |

Hermes suggests a control from the current observation. RunOrgs validates the grant and dispatches input through the Linux guest. A unique exact owner label can resolve a malformed suggestion. The owner supplies the website field values. The tests establish specific actions on these pages and apps. They do not establish that a personal account, arbitrary web application, external identity provider or general desktop program will work.

The Apple silicon ad hoc signature and both ZIP integrity checks passed. Packaged resources matched across Mac and Windows. The Mac build is unnotarized. The Windows x64 package is unsigned and has not been run on Windows. The disposable profile bypassed production keychain setup.

## Alpha.3 Linux verification

- 312 Node tests passed. 13 guest Python tests passed. The register check matched 682 controls. Coverage counts describe implementation scope separately from test results.
- The Electron walkthrough ran against the packaged Apple silicon resources using a separate test profile. It exercised the installed Hermes agent with local Ollama, real Linux applications, two concurrent employee assignments, and public Wikipedia over HTTPS. The browser sign-in form used synthetic data on a local guest service. After restarting RunOrgs the employee read the authorized page again, with no further input. Another URL and the revoked grant were refused. The dedicated account profile was then removed.
- The walkthrough also verified the private-selection workflow, fresh public browser after handback, independent employee profiles, actual Mousepad file creation and the galculator display. A separate HTTPS smoke test verified the single-document request filter against a public page without credentials.
- Public desktop captures show [startup](../output/verification/linux-awake.png), [Firefox](../output/verification/linux-firefox.png), [Text Editor](../output/verification/linux-editor.png) and [Calculator](../output/verification/linux-calculator.png). No private login capture is included.
- The ad hoc Mac signature passed local verification. The application resources matched in the Apple silicon and Windows x64 packages. Both archives passed integrity checks. The production keychain and Windows execution were outside this test. No personal website account, live business record, payment or paid provider was used.

## Earlier baseline

Build 1.0.0-alpha.2 on an Apple silicon Mac. Node 24.7.0, Electron 44.13.3, Python 3.11.15, [installed Hermes revision](https://github.com/NousResearch/hermes-agent/tree/9259d1e5dacbaae8f6692d9e910c190e64f234a9), Ollama 0.24.0 and local `llama3.2:1b`. The checks used fictional leads and a disposable company. No real mailbox, card, bank, payroll or cloud service was connected.

## What happened in the app

| Step | Evidence | Observed result |
| --- | --- | --- |
| Launch and practice | [Welcome](../output/verification/first.png) · [Home](../output/verification/home.png) · [Calculation](../output/verification/sample-calc.png) | Opened the offline example, reviewed the prerecorded Q-104 v3, approved the corrected v4 and exported a [marked practice PDF](../output/verification/Offline-example.pdf). Dismissing its FYI left approval intact. |
| Create a separate company | [Six-row preview](../output/verification/import.png) | The new company contained five unique leads, no generated documents and no sample history. |
| Run the employee | [Five results](../output/verification/results.png) | The real connection check passed. Mia wrote five distinct drafts. Four met the minimum. A new company numbers proposals in import order, so Bloom Dental was Q-102. |
| Review actual work | [Owner view](../output/verification/owner.png) · [Source comparison](../output/verification/compare.png) | Hired Daniel and ran a second Hermes assignment with one authorized proposal. The price engine showed 20% on $1,500 with $1,200 cost and a $2,000 minimum. The owner test edited scope and terms after the price change. |
| Approve and export | [Customer PDF](../output/verification/Bloom-Dental.pdf) | The test acted as the owner, saved corrected wording, checked the terms and approved Q-102 v3. Extracted PDF text contained the booking link, one revision, payment window, expiry and $2,000.00. It omitted the internal cost and margin. No customer delivery was attempted. |
| Read one granted file | [File grant](../output/verification/files.png) | Mia read the approved text version and identified the welcome page and the first-visit guidance in the Bloom Dental brief. The check rejected other company details and prices. |
| Restart | [Compact view](../output/verification/narrow.png) | Enabled the app passphrase, quit and reopened. The locked view returned no company. Unlock restored the approved amount and unsent instruction. Switching to the example exposed no live draft. The 390 px layout passed the horizontal overflow check. |

Run `npm run build` followed by `node tests/client.mjs --live` to repeat the [walkthrough](../tests/client.mjs). The harness uses an isolated development profile and injects paths at the native file dialogs. It writes actual encrypted state and PDFs. An earlier packaged Mac build reached Welcome through the device key store. The Alpha 2 computer walkthrough ran the packaged application payload in Electron with a disposable profile. It did not exercise a fresh signed installation or the production keychain prompts. The login, permission prompts and end-to-end screens of a Windows installation have not been tested.

## Live employee computers

[Computer](../output/verification/computer.png) · [Work result](../output/verification/research.png) · [Reader](../output/verification/reader.png) · [Operating guide](computers.md)

The computer walkthrough ran against both the working tree and the packaged Mac application resources. Its viewer uses a separate Electron renderer per employee. The test opened a real guest window and checked the actual reader after inference. No remote guest OS or third-party sign-in was involved.

| Check | Evidence and limit |
| --- | --- |
| [Computer walkthrough](../tests/computer-e2e.mjs) with `--live` | Opened a live display, stopped watching, viewed the previous frame, saved and recovered a private note, closed and reopened with a durable hold, granted a file to Mia and denied access to James. Selected and probed the installed model through Team. Interrupted the live worker, returned control, saw attempt 2 complete with “Tuesday” from the authorized copy. Recreating a display cleared the page. A revoked file closed private control. Another viewer and a stale ticket after company switch were denied. |
| [Research](../tests/research-live.mjs) with `--wikipedia` | Local Hermes answered a two-document test with 1963 and chose the relevant link from three synthetic options to find 1958. In the live application test, the reader opened the [History section](https://en.wikipedia.org/wiki/Boca_Raton,_Florida#History). The worker reported both dates in the source. The owner found 1925, followed Timeline and returned to History. Owner-only navigation stayed out of company state. |
| [Two employees](../tests/concurrent-live.mjs) | Separate active homes and identities. Observed at least 602 ms of overlapping process lifetimes on the final run. Stopped one employee while the other answered. Reopened the encrypted workspace, checked isolation and explicitly retried. This measures process overlap, not simultaneous GPU throughput. |
| [Settings](../tests/settings.mjs), [maintenance](../tests/maintenance.mjs) and [inspector](../tests/inspection.mjs) | Passed recovery, cancellation of stale checks, backup verification and restore, export checks, sign-out, lock, separate read-only windows and company switching. Update metadata was stubbed. No installed app was removed. |

Run the live scripts sequentially. The scripts share the local Ollama service. A failed immediate restart during development exposed a race in managed server shutdown. The reconnect and concurrency tests passed after the fix. The local Docker service did not answer the availability check, so these results establish no Linux VM, container or remote viewer compatibility.

## What the tests establish

| Check | Result |
| --- | --- |
| `npm test` | 246 passed, zero failures or skips with local listener access. Includes concurrency, stale inputs, cancellation, retries, revocation, schedule boundaries, cents, strict margins, encrypted backups, restore and incorrect company access. The ERPNext test used a loopback fixture. |
| `node tests/tray.mjs` · `node tests/find.mjs` | Both passed in Electron. Keyboard and pointer mentions, Back, Forward, refresh, window activation, pause, lock, stale actions after switching, Find and narrow layout were exercised. |
| `node tests/hermes-live.mjs` | Two employee directories, five distinct drafts, a second employee’s answer, cancellation and attempt-folder cleanup passed. Also ran with the service imports redirected to the packaged Mac application’s resource directory under Node. |
| [Paperclip trial](paperclip.md) · [test script](../tests/live.mjs) | A fresh Paperclip 2026.1221.0 install passed journal replay and cancellation. The final live exercise added exactly two verified issue documents for two real Hermes assignments and no board heartbeat runs. Receipts matched after restart. The final Electron walkthrough used Hermes without a board. |
| Packaged builds | Both app payloads matched. Mac code-sign verification and ZIP integrity checks passed. Windows was cross-packaged only. |
| Website | All 2,998 baseline checksums matched. Its separate site check reported five passing tests and no browser errors at the tested widths. |

## Failures that changed the implementation

- In a live Paperclip run, Daniel called an evidence identifier a deliverable. The model no longer receives that identifier. The review now filters unsupported quotations, numeric tokens and comments lacking matching words. A regression test exercises false evidence labels and quantities. On the rerun the service displayed the verified calculation and an explicit missing scope note. This filter cannot establish semantic accuracy. The owner still checks scope against the original brief.

- A plain-text success in the native Paperclip adapter left an issue open and triggered repair attempts. RunOrgs now owns dispatch. Its optional journal verifies the output before closing an unassigned issue. A lost receipt can be reconciled independently of inference. No upstream Paperclip software was changed.
- The small model sometimes added a booking system or omitted terms. The comparison underlines changed words, including harmless paraphrases. The test owner corrected the text. Anyone using the app still needs to check each generated draft against the brief.
- One model review produced an incorrect price floor. Money and eligibility now come from the local calculation. At a cost of $1,200 the inclusive floor is $2,000. A strict threshold above 40% requires $2,000.01. Model commentary is advisory and may be absent.
- When given several customer sections, the model mixed in unrelated amounts. Single-customer references now use matching passages and show excerpts. A passing fixture does not guarantee every answer is grounded.
- The packaged app initially waited for macOS Keychain access. That earlier launch reached Welcome. This build uses a local ad hoc signature and may prompt again after a rebuild.

The [control register](coverage.md) distinguishes implemented actions, partial behavior, missing screens and deliberate restrictions. No claim is made for a fully isolated remote desktop, arbitrary software access, external transaction safety, screen-reader certification, sustained fleet performance or a production multi-user deployment.
