# Desktop control coverage

29 December 2026 · Source review of the desktop workspace

Use [coverage.csv](coverage.csv) to look up a control by ID. It retains all 682 rows from the [specification register](../output/pdf/RunOrgs-Coverage.csv) in order, including repeated labels in different menus. The `spec_` fields, release and risk flags describe the original assignment. The last three columns document the current implementation. Paths start at the repository root. A source path on an unavailable action points to the nearest reviewed surface or enforcement boundary.

## What the owner can do

Import leads, review duplicate choices, run a local drafting assignment after verification, check proposal evidence, correct a price, approve that revision and save its PDF. The offline example is prerecorded. Its five drafts are independent of a live company. Generated drafts require individual text confirmation. Batch approval excludes them. Approval records an internal decision. **Zero proposal deliveries** counts the proposal workflow only. Check website actions separately in Work.

A reported acceptance can lead to a local order, milestone and draft invoice. Owners can annotate that draft with receipt and statement references. Matching or correcting a note changes informational totals only. RunOrgs does not charge a customer, move funds, submit a filing or post to a ledger.

## Employee computers

Open **Team → employee → Computer**. [Workspace](../desktop/ui/Computer.jsx) retains the local reader, files and scratchpad. [Linux desktop](../desktop/ui/LinuxDesktop.jsx) adds an optional computer with real apps. The [Linux guide](linux.md) covers setup, sign-in and recovery. A Linux assignment links directly to that tab from Work. The offline example has no live worker.

1. **Start** · If Docker is missing, **Get Docker Desktop** opens its download page. **Start Linux engine** can wake an existing RunOrgs Colima profile. **Prepare Linux desktop** builds the image. Choose **Allow public websites** at startup to permit public HTTPS traffic. Leave it off for offline apps.
2. **Assign** · After setup, choose **Work in** on a new assignment. The [runner](../desktop/service/runner.mjs) can wake the desktop. The [controller](../desktop/linux/controller.mjs) limits the host to three awake desktops. Hermes runs on the host. A fixed set of [app operations](../desktop/service/linuxWork.mjs) runs inside Linux.
3. **Watch** · **Watch live** shows public browsing and local apps. **Stop stream** leaves work running. Signed-in employee tasks have **no video stream**. Check their progress in Work. **Take control privately** interrupts the current attempt and closes public Firefox before enabling owner input. Use the pointer or keyboard. Escape releases keys. The host clipboard stays disconnected.
4. **Sign in** · Save open files first. Opening either sign-in browser closes the current apps. Choose **Firefox** for your own account or **Connect employee account** for a dedicated account. Sign in on the website and complete any challenges yourself.
5. **Return** · **Lock and leave** keeps work on hold across restart. **Return control** lets the owner restart eligible work from saved inputs or stay paused. Website steps already dispatched cannot replay. Handback closes apps. If a locked desktop cannot reopen, recovery disconnects Linux and keeps the employee paused.

| Work in | Evidence of completion | Boundary |
| --- | --- | --- |
| Browse in Firefox | Work shows a response, public page addresses and excerpts. [Firefox](../desktop/linux/image/browser.py) can load scripts and follow a requested link or section. | Supply a public HTTPS address and enable web access. Optional exploration permits up to four related same-site links. A sign-in challenge stops public work. |
| Read a signed-in page | **Read account page** opens a new assignment tied to one employee, one exact URL and the current permission version. Work keeps the answer and address with no source excerpt or Paperclip journal. | One restricted read of a simple server-rendered page. No interactive stream, script execution, form submission, redirects, further links or handoff. Unsupported pages stop the request. |
| Use signed-in website | [Work](../desktop/ui/Work.jsx) shows progress, any action awaiting review, the address and up to 1,500 characters from the final screen. Verify a saved record on the site. | A dedicated account on one HTTPS origin. [Firefox](../desktop/linux/image/interact.py) runs site scripts. A page can send data or make changes as it loads. Third-party dependencies, embedded frames and redirects can prevent a task from completing. |
| Write in Text Editor | A plain-text draft opens in Mousepad. Work identifies the copy saved in Documents. | Edits to that copy stay in Linux. Retrying may create another copy. |
| Use Calculator | The [guest](../desktop/linux/image/bridge.py) confirms entry in galculator. Work reports the result computed independently by RunOrgs. | One expression with two numbers. The app does not read the screen to calculate the answer. |
| Control Text Editor | The [app controller](../desktop/linux/image/native.py) types and appends text in Mousepad, saves a new document and checks its contents on disk. Work records the text and filename. | Limited to the assigned document. No arbitrary file paths or access to other windows. |
| Control Calculator | The employee enters an expression and presses Equals in galculator. Work records the app’s display. | Put the calculation in the instruction. These app controls run offline without website reviews. |

### Which account can the employee use?

**Personal account** · The employee cannot access your private Firefox profile. **Share selected text** previews up to 4,000 characters for two minutes. Check the copy and confirm the employee. Sharing creates a granted text file. After handback, attach it to an assignment. Revoking the file grant stops future use of that revision.

**Dedicated employee account** · Limit permissions on the website first. RunOrgs cannot verify the account’s role. Enter the HTTPS address in **Account page** without credentials, queries or fragments. Choose one scope per employee. Confirm the account type, choose **Open account page**, sign in privately and check the identity before granting access. Both scopes lock viewer input when granted and require **Return control → Return and continue** before work can run.

- **One page** · Leave **Allow interactive website access** off. Use a read-only account. **Allow employee to read this page** lets the employee and local model read the exact page without another prompt while the session and grant remain valid. The saved answer can contain private information.
- **Interactive website** · Select **Allow interactive website access** before opening the page. Use a dedicated account with minimal rights, such as saving drafts only. Choose the level of review, confirm the employee and local model, then select **Allow employee to use this website**. The employee starts at the approved URL and stays on that origin. The local model receives filtered text and available controls. The separate sign-in session stays private.

**Revoke access** blocks further use of the grant. Earlier results, outside changes and saved sign-ins can remain. Reconnecting requires a fresh grant and assignment. To change sites, revoke access, finish work and put Linux to sleep. Choose **Desktop settings → Remove employee account…** and type the employee’s name. This removes both dedicated local browser profiles. End any remaining sessions at the website.

**Storage** · The [local engine](../desktop/linux/host.mjs) keeps employee files, personal Firefox and the dedicated account in separate Docker volumes. The dedicated volume separates the two access modes. Sleep closes apps. Login persistence depends on the website. Disconnect revokes account access and retains saved profiles. After disconnecting, **Delete Linux data** requires the employee’s name and removes all three volumes. Work results and copies in Files remain. The Workspace scratchpad snapshot cannot restore Linux.

### Choose when a website needs you

Interactive access is opt-in. New interactive grants for an active employee and company start with **Handle routine steps automatically** selected. Changing the selection clears the confirmation checkbox. Existing grants without automatic permission still require review.

| Choice | What happens on the website |
| --- | --- |
| Handle routine steps automatically | The [website policy](../desktop/service/websitePolicy.mjs) permits eligible links, routine controls, exact quoted entries in empty fields, matching choices and requested draft saves. Other eligible actions pause in Work. A generic **Save** needs review. |
| Review every step | Each action waits for a decision. One review can cover several named fields on the same form. Buttons, including **Save draft**, require separate decisions. |

Automatic draft saving requires an explicit request, an earlier qualifying text entry on that page and a **Save draft** or **Save as draft** button. Routine automatic navigation and typing grant no write request. A qualifying draft save or an individually reviewed button may allow one brief same-origin write. Public actions, messaging and financial transactions are unsupported. Site code still determines the consequences of loading a page or activating a control. Restrict the account on the website.

In automatic mode two origins have a disclosed exception for static assets. `www.instagram.com` can request assets from `static.cdninstagram.com` and `about.instagram.com` from `static.xx.fbcdn.net`. These hosts cannot become navigation destinations. This permission alone establishes no account compatibility.

**Change website access** (`CTL-110-04`, `CTL-122-03`) · Return private control and finish or stop queued and running work. On **Linux desktop**, select **Change website access**, choose a mode, then **Save website access**. The owner changes the permission version without signing in again. Start new assignments with the new permission. **Cancel** keeps the prior choice. Pausing the employee, setting time away or choosing **Return and stay paused** turns off automatic actions. Reactivating keeps review on until the owner changes it.

### Follow a website assignment

1. **Assign** (`CTL-011-01`) · Choose **Use signed-in website**. Describe a goal with exact quoted field values or give up to 12 short steps. In automatic mode, `Find “Shipping options”` lets the employee choose up to five navigation steps. The phrase must be visible to finish. Keep passwords and codes out of instructions. Check the employee and address before assigning.
2. **Check progress** (`CTL-002-01`, `CTL-003-01`) · Automatic steps appear in Work. If the employee needs a decision, **Review website step** opens that assignment from Home or Inbox. Check the address, control, proposed input and surrounding text. Treat website text as untrusted. The [review](../desktop/service/interaction.mjs) lives in memory for two minutes and applies to this attempt and permission version only.
3. **Decide if asked** (`CTL-013-05`) · **Allow this step** grants one action. A single form request can group up to eight visible text and selection fields. Check every field and quoted value before choosing a button such as **Allow 3 entries**. **Decline step** ends the assignment. Expiry or an unexpected change to the page prevents remaining input. Earlier edits may persist.
4. **Verify** (`CTL-013-06`, `CTL-049-04`) · Read **Steps** and check the account directly. A website’s success message can be misleading. After a dispatched step, stopped or failed work requires **New website assignment** for the remaining actions. No automatic replay or undo.

## Reading the counts

| Planned release | Available | Partial | Absent | Gated | Controls |
| --- | ---: | ---: | ---: | ---: | ---: |
| R1 | 310 | 86 | 1 | 9 | 406 |
| R2 | 72 | 32 | 1 | 14 | 119 |
| Later | 59 | 44 | 1 | 53 | 157 |
| All | 441 | 162 | 3 | 76 | 682 |

- **Available** means the reviewed UI and its local implementation support the principal action. Labels may differ. This classification does not establish that every specified acceptance condition passed.
- **Partial** identifies a narrower workflow, another entry point, or a local substitute for a requested integration. Read the limitation before depending on it.
- **Absent** means the reviewed build has no corresponding action. An adjacent implementation may still help with a related task.
- **Gated** means an effect or trust boundary is unavailable in this build. Examples include built-in proposal delivery, employee access to an owner’s signed-in profile, unrestricted model control of the OS, remote host migration and multi-user authority.

One outcome can have multiple controls. For example, different menu entries can open the same export review. Counts measure the specified interaction inventory. They are unsuitable as a percentage of release readiness.

**Employee access** (`CTL-110-04`) and **Save access** (`CTL-122-03`) are partial. Computer offers a single-page read or one interactive website per employee. Central provider authorization, verified scopes and shared account delegation remain unavailable.

## R1 decisions still needed

| Owner task | Current gap | Next proof |
| --- | --- | --- |
| Finish or redirect work | Pause interrupts the attempt. Resume from start reuses saved inputs without a runtime checkpoint. Website activity after dispatch needs manual verification and a new assignment. | Stop mid-run, close the app and reopen it. Check that the first attempt cannot write after a replacement succeeds. |
| Explain a proposal decision | Mark read or unread, decline with a reason and reopen operate on one version. Snooze supports an hour, tomorrow, a week or a custom local time. Dismissing a completed update in FYI keeps the result in Work. | Open one item through Home and Inbox. Require one current version, a visible refusal receipt and no implicit approval. |
| Inspect a draft | The editor totals labor, material and flat lines. The editor handles discounts and explicit tax inputs. The owner remains responsible for the correct terms. | Compare source and revision, catch a stale cost, verify strict and inclusive thresholds and verify the exported bytes. |
| Run work with files | Written assignments accept granted short text files, including reviewed copies from private Firefox. Proposal drafting uses lead fields. The [computer](computers.md) shows permitted text and results. General PDF intake and arbitrary host file transfer remain unavailable. | Revoke a grant during a queued request and verify a stale result cannot enter another company. |
| Recover or leave a device | Encrypted backups and separate restore exist. Optional app lock protects all companies on this device. Workers may continue. Sign-out is local. File retention applies to new files. Other record families have no retention editor. | Test a clean restore, inspect the paused queue and require fresh grants. Test native lock and accessibility independently. |
| Install and maintain | Local repair and update checks exist. Automatic installation, rollback and remote deployment pairing are unavailable. Leads has saved views and column controls. Other lists lack the full editor and batch editing. | Rehearse a failed update on a disposable installation. Check keyboard operation of recovery, large lists and wide data. |

## Evidence and limits

- [Files](../desktop/ui/Files.jsx) and [file grants](../desktop/service/files.mjs) support bounded UTF-8 TXT, Markdown and CSV files. Employees need an explicit grant. Revisions invalidate earlier access. [The runner](../desktop/service/runner.mjs) rechecks selected versions.
- [Settings](../desktop/ui/Settings.jsx) and [the service](../desktop/service/service.mjs) limit concurrent employees and daily attempts. No monetary limits, token billing or charge receipts follow from these counts. [Native diagnostics](../desktop/native.mjs) require an unchanged company-scoped preview before a local save.
- [ERPNext](../desktop/service/frappe.mjs) permits status, paged quotation lists and a version-checked detail read for an operator-configured company. The review did not verify a live ERPNext deployment. There is no write or ongoing sync path.
- [Company Search](../desktop/service/search.mjs) stores named queries and recent items. [Find in view](../desktop/ui/FindBar.jsx) searches the current page. [Proposal activity](../desktop/ui/Quote.jsx) compares earlier drafts with the current version.
- [Native menus](../desktop/native.mjs) include Electron roles. Native activation, assistive technology and Windows behavior require platform tests. The CSV distinguishes an implemented role from a missing app-specific submenu.

## Verification record

The service suite runs with `node --test tests/*.test.mjs`. The ERPNext listener uses a synthetic fixture. Live runner scripts and Electron walkthroughs run separately. The rows below identify test coverage. Individual specification tests still need release review.

| Test files | Checks represented |
| --- | --- |
| [Session](../tests/session.test.mjs) | Encrypted setup recovery and app lock across requests and restart |
| [Import](../tests/import.test.mjs), [business](../tests/business.test.mjs) | Column mapping, duplicates, edit conflicts, approval invalidation, recovery, owner-reported payment arithmetic and corrections |
| [Quotes](../tests/quote.test.mjs), [files](../tests/files.test.mjs), [backups](../tests/backup.test.mjs) | Exact price rules, revision validity, file ownership, grant revocation and separate restore |
| [Team](../tests/team.test.mjs), [runner](../tests/runner.test.mjs) | Employee permissions, handoff, recurrence, company isolation, daily limits, pause and restart, decline and reopen |
| [Modules](../tests/modules.test.mjs), [Frappe](../tests/frappe.test.mjs) | Local worksheet transitions, report consistency, quotation filtering, stale or denied reads and synthetic endpoint behavior |
| [Hermes](../tests/hermes.test.mjs), [Paperclip](../tests/paperclip.test.mjs) | Adapter boundaries, input shape, scoped work and lost-response handling |
| [Linux host](../tests/linux-host.test.mjs), [network](../tests/linux-network.test.mjs), [controller](../tests/linux-controller.test.mjs) | Image setup, engine checks, volume isolation, network restrictions, viewer ownership and takeover races |
| [Linux assignments](../tests/linux-work.test.mjs) | Public page selection, exact page and grant version checks, revocation during a read or model call, denial of account handoff, editor receipts and arithmetic |
| [Interactive grants](../tests/linux-interactive-grants.test.mjs), [review and recovery](../tests/linux-interaction-runner.test.mjs) | Automatic and reviewed grants, owner-only changes, resets on pause, blocked controls, stale steps, decline, timeout, loss of acknowledgement, revocation and restart without unsafe replay |

The [Linux walkthrough](../tests/linux-e2e.mjs) passed with installed Hermes, a local model and the Linux desktop. Its sign-in tests used a synthetic local site. A separate [live account check](../tests/linux-demo-site.mjs) passed on the QA Store practice account with no per-step reviews. The [public website checks](verification.md#alpha5-automatic-website-access) verified Instagram information pages and W3C tabs. Signed-in Instagram access remains unverified.

- **Dedicated account** · After the owner signed in and granted one page, Hermes correctly answered that the studio opens Tuesday. The assignment retained the approved address and grant version, an empty source excerpt and no Paperclip journal. Attempts to assign another page or reuse the revoked grant were rejected.
- **Personal account** · The walkthrough interrupted work, signed in privately, restarted RunOrgs, recovered the private session and shared one reviewed sentence. Hermes answered from the shared file. A second employee had a separate profile.
- **Public work and apps** · After handback, the second attempt found 1925 in the History section of the public Wikipedia article on Boca Raton. Hermes drafted a document for Mousepad. The test checked 123 × 4 = 492 in Work and read the galculator display using local OCR. Two employees ran concurrently on separate Linux computers.

The [interactive walkthrough](../tests/linux-interactive-e2e.mjs) passed with real Hermes and a separate, isolated signed-in test website.

- **Automatic** · After a RunOrgs restart, Hermes opened a new draft, entered the requested title and message, set the priority and saved without step approvals. The test checked the website’s confirmation and returned values.
- **Change access** · The owner switched the idle employee to **Review every step** without signing in again. Reusing the older permission version failed.
- **Reviewed** · Hermes matched a plain-language request to **New draft**. For a form request, the owner reviewed opening the form, three exact entries together and **Save draft** separately. The website confirmed the saved values.
- **Individual steps** · With individual reviews the employee opened a form, entered text, selected a priority, checked a box and saved. After a RunOrgs restart, a fresh Firefox session read the saved draft from the test server.
- **Stopping** · Declining a proposed click stopped that assignment. Revoking access during another review blocked a late decision.
- **App control** · The employee typed, appended and saved a Mousepad document. A second assignment entered 123 × 4 in galculator, pressed Equals and read 492 from the display.

The [computer walkthrough](../tests/computer-e2e.mjs) covers live window observation, takeover during a model run, close and restart with a durable hold, handback, a public page, revocation and another employee’s denied access. The [concurrency test](../tests/concurrent-live.mjs) uses two real Hermes processes. [Verification evidence](verification.md) distinguishes service tests, native UI tests and real model runs.

Run `python3 scripts/check-coverage.py` from the repository root. This verifies unique control IDs, row order, release counts and referenced source paths. For review, compare the matching specification test ID with the local behavior and its failure route. Recheck the row whenever either surface changes.

Input register SHA-256 `bd1fa1318aecdae019b9dccf507797d90597db32a7e4fd76fdf85326d0333cb1`.
