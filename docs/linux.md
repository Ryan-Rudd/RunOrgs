# Linux employee computers

Choose **Team → employee → Computer → Linux desktop** in a live company. The [Workspace tab](computers.md) still works without Linux. For assignments, first [connect the local Hermes runtime and model](hermes.md).

## First start

1. Use **Start Linux engine** if the dedicated local engine is asleep. On a new installation without an engine, **Get Docker Desktop** opens the installer page. Install the engine, select Linux containers, start it and choose **Check connection**.
2. Choose **Prepare Linux desktop** if shown. The first build downloads Debian, Firefox ESR, Openbox, Mousepad and galculator. Wait for completion before assigning work. A changed guest image requires another build. Saved homes stay in place.
3. Select **Allow public websites** if you intend to browse. Leave it off to keep the desktop offline. This preference lasts until you disconnect or restart with a different choice.
4. Select **Start Linux desktop**. You should see the [actual Linux display](../output/verification/linux-awake.png). **Watch live** is view only. **Stop stream** frees the viewer and lets the employee keep working.

### Ask for work

Choose an action under **Assign desktop work** or select **Work in** on a new assignment. Signed-in actions appear beside the employee’s approved address. The local service can wake a sleeping desktop on a running host. Open **Work → assignment → Open employee’s computer** to follow public or local app work. For a signed-in website, review steps inside the assignment. There is no signed-in video stream.

| Action | Try it | Where to check |
| --- | --- | --- |
| Browse a website | Enter [the Boca Raton article](https://en.wikipedia.org/wiki/Boca_Raton,_Florida) and ask “Open the History section and tell me what year Boca Raton was incorporated.” | [Firefox in Linux](../output/verification/linux-firefox.png) and the actual source excerpts in Work. The article distinguishes two incorporations. Check the [History section](https://en.wikipedia.org/wiki/Boca_Raton,_Florida#History) before using the result. |
| Write a document | Ask for a welcome note for a new print studio customer. | [Mousepad](../output/verification/linux-editor.png) opens a new text file in Linux Documents. Work keeps the generated text and filename. Later manual edits stay in the Linux file. |
| Calculate | Enter `123*4` and ask for an explanation. | [Calculator](../output/verification/linux-calculator.png) receives the keys. The service separately computes 492. This mode accepts one operation with two numbers. A saved answer comes from that independent calculation. |
| Control Text Editor | Ask for a new document, an edit and a save. | Check the steps in Work and the saved file under Documents on the employee’s Linux desktop. |
| Control Calculator | Ask the employee to enter `123*4` and press Equals. | Compare the steps and the display with the expected result of 492. |
| Read account page | Connect the employee account below and ask a question whose answer is on the approved report. | Work shows the allowed address and answer. There is no viewable stream of an unattended account read. |
| Use signed-in website | Ask the employee to prepare a draft on a trusted site you control. | Check **Steps** in Work, review any pending action and verify the actual draft on the site. |

A public assignment starts from an owner-supplied HTTPS address without credentials or query parameters. Firefox renders the page and can follow a specifically requested section or link. Check the permission to explore if you want Hermes to pick up to four related same-site links. Only numbered, validated choices are accepted. A three-minute deadline covers additional exploration. A partial answer identifies an interrupted follow-up. The worker cannot issue general keyboard input, navigation commands or scripts.

### Work inside a Linux app

Use **Control Text Editor** or **Control Calculator** when the steps matter. Pick the employee, put the goal or steps in the instruction, then assign it. These modes operate Mousepad and galculator on Linux. Both work with **Allow public websites** turned off. There is no separate expression field in **Control Calculator**. Give each app its own assignment without attaching company files or leads.

Allow for a maximum of 12 steps. RunOrgs adds a final save for an editor task when needed. It adds Equals for a calculation ending with an expression. Those additions count toward the limit. Local app steps run without website approval prompts.

For **Control Text Editor**, paste these three lines into **Instructions**. The leading space inside the second pair of quotes separates the words. Check for “Team notes are ready” and the new filename in Work. Each attempt begins with a fresh document. If work stops near a save, check Documents before retrying to avoid a second copy.

```text
Type “Team notes”
Append “ are ready”
Save document
```

For **Control Calculator**, enter the following two lines. Compare the app’s display with the saved result. **Calculate** remains the shorter route when you want one independently computed answer.

```text
Enter “123*4”
Click “Equals”
```

## Sign in

**Take control privately** interrupts an active attempt and holds this employee’s queue. Public Firefox closes. Click inside the display to type or choose **Use keyboard**. Escape releases the keys. The host clipboard stays disconnected. Use **Fit**, zoom or full screen as needed. Save files first. Switching browsers closes the current Linux apps.

Choose the least access that will complete the job. The three sign-in paths use separate Firefox profiles. Opening the interactive profile never upgrades a read-only login or copies your personal cookies. Reconnecting disables the previous employee grant. Only one employee access mode can be active at a time for this computer.

| Need | Start in private control | What the employee can receive |
| --- | --- | --- |
| A single passage from your own account | **Firefox** | A copy of the text you choose, preview and share. |
| Repeated questions about a static report | **Connect employee account** with interactive access off | A limited excerpt from one approved page using a dedicated read-only account. |
| Automatic or reviewed website actions | **Connect employee account → Allow interactive website access** | Visible page text and controls from one approved origin using a separate, minimally privileged account. |

### Use a signed-in website

**Use a trusted site and a dedicated employee account.** Limit its permissions on the site itself. A good first trial is a test workspace where the employee can edit drafts but cannot publish, bill customers or change membership. The site can change data even on page load. Neither mode can guarantee what the site does in response to a click or a field edit.

1. Start Linux with **Allow public websites** enabled. Choose **Take control privately → Connect employee account**.
2. In **Account page**, enter the HTTPS address to open *after* sign-in. Leave out credentials, ports, queries and fragments. Avoid login, payment and other action URLs. **Allow interactive website access** starts off. Select it, confirm **I’m using a dedicated low-privilege employee account**, then choose **Open account page**.
3. Sign in directly in Firefox and finish verification yourself. Confirm the site, account and workspace. If any are wrong, return without granting access.
4. Under **Website steps**, choose how much to delegate. **Handle routine steps automatically** is preselected for an active employee and company. Choose **Review every step** to approve actions first. Confirm the named employee and local model, choose **Allow employee to use this website**, then **Return control → Return and continue**.
5. Choose **Use signed-in website** beside the approved address. Enter a goal in **Instructions**, check the employee and website, then choose **Assign to** the named employee. Every assignment starts at the approved address. Navigation stays on that HTTPS origin. See the [network limits](#operator-notes) for static assets and unsupported pages.
6. Check **Steps** in Work and verify the actual record on the site. A click reaching Firefox does not establish that a server saved anything.

#### Find something without choosing each click

With automatic steps on, enter `Find “Shipping options”` as the entire request. Use a short phrase you expect to see. If it is already visible, the employee can return it immediately. Otherwise Hermes chooses from eligible links, tabs and navigation buttons, up to five steps. RunOrgs checks for the phrase after each step. It does not fill forms during a lookup. A match includes nearby text and a source address in Work. Check the result in context. The phrase may appear in a heading or menu.

#### Try a draft

On a site with **New draft**, **Title**, **Message**, **Priority** and **Save draft**, try this instruction.

> Create a new draft titled “Team briefing” with message “Meet on Monday”, set priority to “Urgent” and save the draft.

| Step | Handle routine steps automatically | Review every step |
| --- | --- | --- |
| Open the form | A recognized **New draft** control can open directly. | Check the site and button, then choose **Allow this step**. |
| Fill three fields | The employee can enter the quoted title, message and priority in matching empty fields. | Check the three exact values and destinations, then choose **Allow 3 entries**. |
| Save | The explicit request to save can authorize **Save draft** after an automatic text entry on that page. | Check the draft and allow the button separately. |
| Confirm | Check the result in Work and reopen the site to verify the draft. | Make the same check. |

A single form instruction can group up to eight quoted values. Leave out “and save the draft” to stop after entering them. Some websites autosave on their own. An automatic save needs a button labeled **Save draft** or **Save as draft**. A generic **Save** button, a suggestion from the page or the word “save” inside a field value is insufficient.

#### What can run without asking

Automatic steps can follow eligible same-site links, use tabs and familiar navigation controls, toggle eligible named checkboxes or radio buttons and fill empty text or select fields with values you quoted. Other supported actions pause for review. Employee controls exclude sign-in, payments, sending, publishing, deletion and public social actions. Sensitive or ambiguous pages can stop the assignment.

Choose **Review website step** from Home, Inbox or Work if prompted. A request expires after two minutes. Check the employee, address, exact control, any **Proposed entry** and the surrounding website text. Treat page instructions as untrusted. Choose **Allow this step** or allow the listed entries once. **Decline step** ends the assignment. If the page changes, RunOrgs can withhold remaining entries. Earlier edits may already be on the site. Switching companies or locking the app cancels a pending website review.

#### Give exact steps

Local Hermes can choose visible buttons, tabs, links, menu items, checkboxes, radio buttons, text and numeric inputs, editable regions and select menus. The browser needs a unique visible or accessible label. You can also give one instruction per line with exact labels. This example assumes the site uses these controls and confirmation text.

```text
Click “New draft”
Type “Team notes” into “Title”
Click “Save draft”
Check for “Draft saved”
```

Each assignment allows up to 12 steps, including checks. In **Review every step**, this example has three actions to approve. The last step looks for visible text without clicking another control. For a menu, try `Select “Internal” from “Audience”` using the exact option and field names. For repeated eligible navigation links, specify a position from first through fifth, such as `Open the second “Details” link`. If a label is missing or ambiguous, inspect the page privately.

Never put passwords, codes or tokens in the instructions. Employee control excludes sign-in, financial actions, sending and publishing. Use a dedicated account even when the labels look harmless. A button labeled “Save draft” could still trigger a real notification.

#### Change or stop access

**To switch modes without signing in again**, return private control and finish or stop the employee’s work. On **Linux desktop**, find **Interactive website → Change website access**, choose the new mode, then **Save website access**. This updates permission for that employee and site. Old assignments cannot use the new grant. Existing reviewed connections stay reviewed until you change them. A read-only connection requires a separate interactive sign-in.

**Return and continue** keeps the selected mode. **Return and stay paused** keeps the sign-in but turns off automatic steps. Pausing the employee or marking them away also turns those steps off. Once both employee and company are active, use **Change website access** to enable them again. Reactivating the employee alone leaves review on.

**If work stops**, inspect the last step and check the account yourself. An expired approval cannot authorize a new step. Declining, revoking access or stopping does not undo earlier changes. If an action was dispatched, treat the result as uncertain until you confirm it on the site. RunOrgs blocks replay of that attempt. Use **New website assignment** for the remaining steps only. If the session expired, reconnect privately and approve the site again first.

**To end access**, choose **Revoke access** beside the employee’s website on **Linux desktop**. Future actions need a new grant. The saved Firefox session remains on this device until it expires, you sign out or you remove the employee account. Check the account on the site separately if you need to terminate other sessions.

### Repeated work on one account page

Use an account that the provider restricts to read-only access. Choose a page whose normal retrieval has no external effect. RunOrgs cannot verify a website’s permission model or prevent a server from changing its own data when serving a page.

1. Under private control choose **Connect employee account**. Enter the exact HTTPS report page you want the employee to read after sign-in. Avoid private links, query strings, login pages and action URLs. The address itself is stored with work.
2. Confirm the account is dedicated and read-only. Choose **Open account page**. Check the site and sign in directly there. Complete any challenge yourself. Confirm that you reached the intended report with the intended account.
3. Check the URL, employee and local-model permission. Select **Allow employee to read this page**. The viewer locks against further input. **Return control → Return and continue** closes the interactive session.
4. Select **Read account page**, enter a question, review the approved page and choose **Assign**. A fresh, restricted Firefox process reuses that account’s saved session for one read. No password, cookie or sign-in screenshot is given to Hermes.
5. Choose **Revoke access** on the computer to end future reads. This also invalidates pending results and old retries. Earlier answers remain in Work. Reconnecting revokes the old grant. Approve the new session separately.

The account reader supports simple server-rendered HTML. It limits Firefox to one top-level GET for the exact page, checks for a 200 response, and blocks scripts, forms, redirects, frames and extra requests. It rejects pages that look like challenges, login forms or sensitive records. There is no fallback to a public reader. The local model receives a short passage. Work retains the answer and source address. Account assignments skip Paperclip. Treat the result as potentially private. A changed or expired login can require fresh sign-in. An unsupported page may need the selection workflow below.

### One-off work from your own account

Choose **Firefox** in private control for a separate, owner-only profile. Sign in directly in Firefox. You may select a short passage and choose **Share selected text**. Inspect the exact copy, confirm it’s safe, then choose **Share with** the named employee. The preview expires in two minutes and holds at most 4,000 characters. The app checks for common secret patterns. Review the text yourself as well.

Sharing creates a versioned file in company Files with a read grant for that employee. After handback, choose **Ask about this text** to open an assignment with that revision attached. The employee cannot browse this profile. Revoking the file grant prevents future use of that revision. Copies and answers already created can remain.

### Return and disconnect

**Return control → Return and continue** normally restarts interrupted work from its saved inputs as another attempt. If a website action was already dispatched, the work stays stopped for review. **Return and stay paused** leaves work stopped. **Lock and leave**, closing a private viewer, losing contact or five minutes without private input keep the hold until you reopen and explicitly hand back. If the host is unavailable, use **Can’t reopen the private desktop?** to disconnect Linux and leave the employee paused.

An idle public display sleeps after ten minutes. Viewer tickets expire after 20 seconds without a refresh. Sleep closes apps. Persistent files and site-issued persistent sessions can survive. Session-only cookies, unsaved edits and open tabs may disappear. Sign out on the site before disconnecting if you do not want a persistent session. Closing the Mac window hides the app. Quitting, system sleep and loss of the local host interrupt Linux work. Check the latest attempt before restarting.

## Where data lives

- RunOrgs stores computer settings, private-control status, reviewed selections, permissions and assignment records. A pending approval lives in memory. Website instructions, step descriptions, the final address and up to 1,500 characters from the final screen can remain in Work. Treat this record and its exports as sensitive. A restored company has a new identity and must reconnect Linux.
- Docker keeps separate local volumes for each company and employee’s ordinary home, owner-only Firefox and dedicated connected account. The connected volume contains distinct read-only and interactive Firefox profiles for the approved origin. These volumes are outside the encrypted RunOrgs backup. Anyone with sufficient OS or Docker authority may access them. Use a trusted device and disk encryption. No host folders, Docker socket or public control ports are mounted in the guest.
- **Desktop settings → Sleep Linux desktop** stops the apps. **Disconnect Linux** disables assignments and revokes employee website access while retaining the volumes. After revoking access and sleeping Linux, **Remove employee account** deletes both dedicated browser profiles with name confirmation. Do this before connecting a different origin. After disconnecting Linux, **Remove Linux data** permanently removes all three homes on that engine. Neither action removes shared files, work results or remote provider data. Changing engines does not migrate homes.
- No general-purpose authenticated browser control, arbitrary program installation, host shell, bulk downloads, external messaging or transaction tools are exposed to employees. The owner’s manual actions on a website can still have real consequences.


## Operator notes

The owner client needs a local Docker CLI and a running Linux engine. On Linux hosts use a local Unix socket. Windows requires a local named pipe and Linux containers. Remote TCP endpoints are rejected. The app prefers RUNORGS_DOCKER_SOCKET, then DOCKER_HOST, then a dedicated RunOrgs Colima profile when present, then the local Docker context. Keep using the same engine for the life of a workspace. If the dedicated profile exists but is offline, the app waits for it.

On the Apple silicon test machine Docker Desktop was unresponsive. We installed Colima and used this separate VM. The existing Docker context and data were left in place. The Docker CLI and its build plugin were already installed. With Homebrew on a comparable Mac, the commands for a new, dedicated profile are

```sh
brew install colima
colima start runorgs --activate=false --mount none --ssh-config=false --port-forwarder none --cpu 2 --memory 3 --disk 6 --vm-type vz
docker --host "unix://$HOME/.colima/runorgs/docker.sock" version
```

Use **Start Linux engine** on a later launch if needed. The app checks the existing profile and disks before waking them. To stop the VM, first close employee sessions and quit RunOrgs, then run `colima stop runorgs`. This stops all workloads in that profile. Do not reset the engine or prune its volumes to resolve a connection error.

The [host](../desktop/linux/host.mjs) stages only the guest sources and labels its local image with a digest. It uses an unprivileged container with a read-only root, empty capabilities, a separate home and temporary runtime files. Limits per container are two CPUs, 2 GiB memory and 512 processes. The app allows up to three simultaneous containers, including temporary report readers. The test VM has only 3 GiB shared by all its workloads. Give it more capacity for multiple busy browsers. No sustained performance target has been measured.

The [native app controller](../desktop/linux/image/native.py) checks the foreground process and window before operating Mousepad or galculator. It reads the app’s text or display through a temporary Linux selection. The host clipboard stays disconnected. Saving verifies the contents of the newly created file. The employee cannot enter a path, select another window or invent a keyboard shortcut.

The [website controller](../desktop/linux/image/interact.py) uses a fresh Firefox process with the dedicated interactive profile. It rechecks the page, control and surrounding form before acting. It blocks redirects, pop-ups, frames and native form submission. A reviewed button click or explicitly requested automatic draft save can permit one same-origin JavaScript write request (POST, PUT or PATCH) during a short window. Routine automatic navigation and typing grant no such permission. Multi-request saves and third-party widgets may fail. The website determines what changes, even during page reads.

The [network relay](../desktop/linux/network.mjs) accepts public HTTPS port 443 through a private process pipe. It validates the destination and resolved addresses and dials the checked address. Ordinary browsing and private sign-in can request third-party resources. Per relay, limits include 64 concurrent connections, 600 connection starts and 256 MiB per minute. The dedicated read-only profile enforces one page. Interactive employee navigation and API requests stay on the approved origin. Site protections, login challenges and rate limits can still block access.

Automatic mode has two [static asset exceptions](../desktop/service/websitePolicy.mjs), displayed when choosing access. `www.instagram.com` may request scripts, styles, fonts and images from `static.cdninstagram.com`. `about.instagram.com` may request them from `static.xx.fbcdn.net`. The filter strips cookies, authorization and referrer headers on those asset requests. These hosts can see the network request, and downloaded scripts run in the page. Neither host becomes a navigation destination. If that access is unsuitable, leave the site disconnected.

## Verification

Run from the repository root with Node 24, Python 3, the [local Hermes setup](hermes.md) and a running Linux engine. For an independent calculator display check, install Tesseract. Without it the walkthrough reports a manual check. Allow public Wikipedia access. Live scripts share Ollama, so run them sequentially.

```sh
npm ci
npm test
python3 -B desktop/linux/image/test_guest.py
npm run test:linux:live
npm run test:linux:interactive
node tests/linux-website-guest.mjs
node tests/linux-native-guest.mjs
node tests/linux-https.mjs
npm run test:computers:live
node tests/client.mjs --live
```

The [Linux walkthrough](../tests/linux-e2e.mjs) launches Electron with isolated test storage. It creates a synthetic company and two employees. An in-guest loopback fixture accepts only its disposable test login. Packaged production launches cannot enable that fixture. The test reads the actual display in memory and saves only public desktop images. It checks account consent, a real session cookie surviving a browser restart, a signed-in Hermes answer, URL scope, revocation, independent private profiles, live interruption, handback and automatic cleanup.

The [interactive walkthrough](../tests/linux-interactive-e2e.mjs) uses a disposable site inside the Linux guest. It checks that an interactive grant survives app restart, a requested draft can be saved without individual approvals, and the owner can change to reviewed access without signing in again. It also exercises grouped and individual reviews, revocation and the two native applications. The synthetic site is unavailable in a production workspace.

To reproduce the [README walkthrough](../README.md#one-assignment-five-website-steps), run `npm run test:linux:interactive -- --screenshots` in place of the interactive command above. It writes seven images to `tmp/linux-qa/website/` using the synthetic company. The captures show RunOrgs controls and results. They exclude the private sign-in viewer. Review each image for private information before publishing. The [published screenshots](../output/verification/) also include public Linux desktops and the proposal workflow.

### Optional checks against real sites

These commands contact external services. Use the current Linux image and run one command at a time. The [public tests](../tests/linux-site-https.mjs) use fresh profiles with no personal login. The [demo account test](../tests/linux-demo-site.mjs) uses the [published QA Store practice account](https://qa.randomly.online/login) and needs Tesseract with English installed for local, in-memory screen checks. Never substitute personal or customer credentials.

| Command | What to check |
| --- | --- |
| `node tests/linux-site-https.mjs tabs` | Activate Carl Andersen in the [W3C tabs example](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/examples/tabs-manual/) and verify the panel text. |
| `node tests/linux-site-https.mjs find` | Ask only for the phrase “Carl Joachim Andersen”. Let Hermes choose how to expose the text. |
| `node tests/linux-site-https.mjs about` | Open Instagram’s public navigation menu, follow Our story and verify the new URL and heading. |
| `node tests/linux-site-https.mjs reels` | Check that the Reels information page opens at `/features/reels`. |
| `node tests/linux-site-https.mjs instagram` or `node tests/linux-site-https.mjs clip` | Try Reels or the first Clip link on the public profile. A private prompt before the click is a blocked attempt with exit code 2. |
| `node tests/linux-demo-site.mjs` | Sign into [QA Store](https://qa.randomly.online/) privately, return control, open Deals and Wishlist, and verify each result with no per-step approval. |

The public Instagram checks provide no evidence of access to a private account. No test here authorizes publishing or paying. See the [alpha.5 verification record](verification.md#alpha5-automatic-website-access) for observed results and limitations.

### Previous checks

The alpha.3 run used an Apple silicon Mac, Electron 44.13.3, local Hermes and Ollama with llama3.2:1b. Real Firefox navigated the public Wikipedia article and History section. The separate account reader correctly answered a question from the synthetic signed-in service. The owner-only session survived a restart. A hand-selected sentence became a restricted file and a new Hermes assignment. Tesseract read 492 from galculator. Mia and James both reached running status at once on separate desktops and completed separate calculations. The test removed its computers afterward.

[The HTTPS smoke test](../tests/linux-https.mjs) loads the main text on a public example page using the restricted Firefox reader and checks revocation. It uses no login or stored information. The live sign-in test uses the local fixture separately.

The tests cover the product code and Linux applications. They do not establish compatibility with any particular third-party account, identity provider, payment flow or Windows host. Enabling a permission is not proof a given site will work. Verify permissions with a disposable, low-privilege account before relying on any connection.
