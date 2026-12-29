# RunOrgs

Give an AI employee a task, follow the work on their Linux computer and check the result alongside your business records. RunOrgs is an open-source desktop app for one owner on a trusted computer. The current build uses **Hermes Agent** and a **local Ollama model**.

**1.0.0-alpha.5** · [Quick start](#quick-start) · [Automatic computer use](#automatic-computer-use) · [Screenshots](#screenshots) · [Test results](docs/verification.md) · [Apache 2.0](LICENSE)

## One assignment, five website steps

> New draft, title “Team briefing”, message “Meet on Monday”, priority “Urgent” and save it.

After the owner signed in and granted access, Mia opened the form, entered the title and message, chose the priority and saved the draft. **No per-click approvals.** We reopened Firefox after a restart and checked the saved data on the test site.

![Mia’s completed assignment in Work with the saved draft, the five actions and the site address](output/verification/website-result.png)

*Captured in RunOrgs with the installed Hermes Agent, Firefox and a disposable signed-in test site. The account and data are fictional. [How we verified it](docs/verification.md#alpha5-automatic-website-access)*

## Quick start

Install [Node.js 24](https://nodejs.org/) on a computer with a graphical desktop. Quit any older instance of RunOrgs, then run the following.

```sh
git clone https://github.com/Ryan-Rudd/RunOrgs.git
cd RunOrgs
npm ci
npm start
```

| What you want to do | Where to start | What you need |
| --- | --- | --- |
| Practice reviewing a proposal | **Try an example** | Works offline after installation. The separate sample company uses prerecorded drafts. |
| Work with your own records | **Start a company** or **Connect my business** | [Hermes Agent and Ollama](docs/hermes.md) for live assignments. We used `ollama pull llama3.2:1b`. |
| Give an employee a computer | **Team → employee → Computer → Linux desktop** | [A running Linux container engine](docs/linux.md#first-start) and a live company. The [Workspace reader](docs/computers.md) works without Docker. |

## Automatic computer use

### Sign in once and hand back control

1. **Start the desktop.** In **Team → employee → Computer → Linux desktop**, select **Prepare Linux desktop** if prompted. Turn on **Allow public websites**, then choose **Start Linux desktop**.
2. **Connect the account.** Choose **Take control privately → Connect employee account**. Enter the HTTPS page the employee should open *after* sign-in. Enable **Allow interactive website access** and confirm that the account has only the permissions this task needs.
3. **Sign in privately.** Choose **Open account page**. Finish sign-in and any verification yourself in Firefox. Check the site, account and workspace. Keep passwords and codes out of chat.
4. **Choose how much to delegate.** Under **Website steps**, keep **Handle routine steps automatically** or choose **Review every step**. Confirm the employee and model, choose **Allow employee to use this website**, then **Return control → Return and continue**.
5. **Assign the work.** Choose **Use signed-in website**, enter the instruction and assign it. Open **Work → assignment → Steps** to see what happened. Reopen the site to verify important changes. The signed-in browser stays out of the live stream.

| Choose how much to delegate | Give Mia one instruction |
| --- | --- |
| ![Change website access with automatic steps selected and review available](output/verification/website-access.png) | ![New assignment for Mia on the approved website with a request to create a draft](output/verification/website-assignment.png) |

**Already connected?** While the employee is idle, select **Change website access**, choose a mode and select **Save website access**. The existing sign-in stays in place. **Revoke access** blocks future use of the grant. **Return and stay paused** turns off automatic steps.

### What can run on its own?

| Request | What the employee can do | What you should check |
| --- | --- | --- |
| `Find “Shipping options”` | Follow up to five eligible navigation steps on the approved site. Stop when the phrase appears. | Read the nearby text and source address. A missing phrase stays unresolved. |
| Create a draft like the example above | Open a recognized form, enter quoted values into matching empty fields and save when explicitly requested. | Check the saved record. Some sites autosave as you type. |
| Follow named steps | Use eligible links, tabs, controls and fields in a sequence of up to 12 steps. | An action outside automatic mode may pause for **Review website step**. Ambiguous or sensitive pages can stop the task. |

Interactive access is off by default. Once you opt in for an active employee and company, the routine steps option is preselected. Use a dedicated, low-privilege account. Sites control what their pages do, even on a visit. Employee website controls exclude sign-in, sending, posting, payments, deletion and public social actions. If a dispatched action loses confirmation, check the site before starting over. RunOrgs blocks replay of that attempt.

[Website instructions and limits](docs/linux.md#use-a-signed-in-website) · [Read-only account access](docs/linux.md#repeated-work-on-one-account-page) · [Real-site checks](docs/linux.md#optional-checks-against-real-sites)

We tested signed-in navigation on **QA Store** and public navigation on **About Instagram**. The main Instagram profile stopped for private inspection. Signed-in Instagram and feed playback remain unverified.

### Watch public browsing and Linux apps

![Mia’s Linux desktop showing the History section of the public Boca Raton article in Firefox](output/verification/linux-firefox.png)

- **Browse a website** opens a public HTTPS page in Firefox. Try the [Boca Raton article](https://en.wikipedia.org/wiki/Boca_Raton,_Florida) and ask “Open the History section and tell me what year Boca Raton was incorporated.” Compare the evidence in Work with the [original section](https://en.wikipedia.org/wiki/Boca_Raton,_Florida#History).
- **Control Text Editor** and **Control Calculator** operate Mousepad and galculator. They work with website access off. **Write a document** saves a draft in Documents. **Calculate** handles a single arithmetic expression.
- **Read account page** lets an employee read one approved report page while the session remains valid. For private owner-only work, use **Take control privately** and share only a selected excerpt with the employee.

Linux homes and browser profiles live in local Docker volumes outside the RunOrgs backup. [Desktop setup, persistence and recovery](docs/linux.md)

## From five leads to an approved PDF

**Try an example** opens a separate offline company with prerecorded drafts. Choose **Review pricing → See calculation → Use $2,000 → Save revised draft → Approve draft → Export PDF**. This path needs no server or model. The [example PDF](output/verification/Offline-example.pdf) is labeled for practice.

**Connect my business** starts the real workflow.

1. Install [Hermes and a compatible local Ollama model](docs/hermes.md). No API key or shared subscription is needed. The app checks the connection with a short synthetic task.
2. Enter a company name, choose **Create & import leads**, then choose the [fictional lead CSV](specification/fixtures/Forma%20Studio.csv). Preview six rows. Keep one copy of the duplicate, then choose **Import 5 leads**.
3. Choose an installed model, select **Test connection**, then **Create 5 drafts**. Leave the app running. Open **Work** to inspect each result.
4. Open the pricing issue on **Home**. Check the source, edit the text and amount, then save. **Compare wording with the brief** highlights literal differences. A model can add extra promises or omit terms. Check the customer copy yourself before approving it.
5. Export the approved version. See the [test PDF](output/verification/Bloom-Dental.pdf) after the test owner corrected the wording and price. Approval stays internal. Customer delivery is disabled.

![Five proposals generated by a local Hermes employee, with one pricing issue flagged and nothing sent](output/verification/results.png)

## Screenshots

These are app captures using fictional companies. **Forma Studio** is the offline example in the review walkthrough. **Studio North** uses real local inference. The Linux walkthrough uses a separate test company. Open an image for the full-size view.

<details>
<summary>Computer access, optional review and native apps</summary>

| Connected employee account | Optional grouped review |
| --- | --- |
| ![Mia’s connected website, access mode and revoke control](output/verification/website-connected.png) | ![Review the three proposed field values together before entering them](output/verification/website-review.png) |
| **Linux desktop awake** | **Workspace viewer** |
| ![Live Linux desktop ready for work](output/verification/linux-awake.png) | ![View-only employee workspace](output/verification/computer.png) |
| **Public page reader** | **Research result** |
| ![Boca Raton article open in the employee reader](output/verification/reader.png) | ![Research answer and the source excerpts in Work](output/verification/research.png) |
| **Mousepad on Linux** | **Saved document** |
| ![Employee text editor showing a draft](output/verification/linux-editor.png) | ![Text entry, append and save confirmed in Work](output/verification/linux-editor-result.png) |
| **Calculator on Linux** | **Verified display** |
| ![Linux calculator showing 492](output/verification/linux-calculator.png) | ![The assigned steps and the calculator readback in Work](output/verification/linux-calculator-result.png) |

</details>

<details>
<summary>First launch, practice company and compact review</summary>

| First launch | Practice Home |
| --- | --- |
| ![Start, connect or try an example](output/verification/first.png) | ![Practice company with one pricing exception](output/verification/home.png) |
| **Margin calculation** | **Practice PDF preview** |
| ![How the minimum price is calculated](output/verification/sample-calc.png) | ![Offline proposal labeled for practice](output/verification/sample-preview.png) |
| **Inbox** | **Work** |
| ![Draft decisions ready for review](output/verification/Inbox.png) | ![Recent assignments and status](output/verification/Work.png) |
| **Team** | **Business** |
| ![Employee and owner in Team](output/verification/Team.png) | ![Records and business applications](output/verification/Business.png) |
| **Settings** | **Compact views** |
| ![Settings and appearance options](output/verification/Settings.png) | [Home at 390 px](output/verification/narrow.png) · [Business at 390 px](output/verification/narrow-business.png) |

</details>

<details>
<summary>Live Hermes workflow, evidence and corrections</summary>

| Lead import | Local model |
| --- | --- |
| ![Preview a CSV of leads with duplicate handling](output/verification/import.png) | ![Test the installed local model before starting](output/verification/connect.png) |
| **Assignment starting** | **Owner’s Home** |
| ![Run starting for five proposals](output/verification/running.png) | ![One pricing issue on Home after real generation](output/verification/owner.png) |
| **Second employee’s review** | **Margin check** |
| ![Daniel’s pricing review alongside the draft](output/verification/second.png) | ![Price and cost with the minimum allowed price](output/verification/live-calc.png) |
| **Compare with the source** | **Approved PDF preview** |
| ![Changes between the brief and the proposal](output/verification/compare.png) | ![Preview the revised Bloom Dental proposal](output/verification/live-preview.png) |
| **File access** | **Exported documents** |
| ![File version and the employee’s read grant](output/verification/files.png) | [Bloom Dental](output/verification/Bloom-Dental.pdf) · [Practice example](output/verification/Offline-example.pdf) |

</details>

## Everyday use

- **Home** accepts assignments, questions and private notes. Mention an employee with @ or choose one on the review screen. Ask “Did anything go out?” for the local delivery record. Check an interactive website separately for changes made there.
- **Inbox** separates pricing and evidence issues from ready drafts and completed updates. Dismissing an update leaves the work intact.
- **Work** shows actual progress, saved outputs, follow-ups, pauses and recovery. A restart after an interrupted attempt requires review. Ordinary retries start again from the saved inputs. A dispatched website action requires a separate check.
- **Team** holds responsibilities, reporting relationships, local notes, schedules, file grants and attempt limits. Choose **Usage → Compare models** to set an employee-specific local model. Up to three different employees can run concurrently. Each employee runs one assignment at a time.
- **Business** holds leads, saved list views, opportunities, itemized proposals, orders, projects, invoice drafts and local worksheets for account review, repair estimates, inventory, support and reporting. Recorded payments are owner-entered references. Accounting, payroll, marketing and calendar tools do not submit, file, publish or pay.
- **Settings** controls the local model, app lock, appearance, alerts, data export, file retention and encrypted backups. Restore creates a separate paused workspace. Keep the backup passphrase separately. A readable JSON export is for inspection only.

The application stores encrypted company data in the operating system’s application data directory under `RunOrgs Workspace`. Keep the database and its device key together. Use an encrypted backup to move data to another machine. Exported PDFs and JSON files are readable by anyone with file access.

Closing the Mac window hides it. Quit exits the service. Closing the last Windows window exits the app. Upcoming routines are checked for the selected company while the app runs and the device is awake. No remote daemon takes over. A local app lock hides the workspace while existing work can continue.

## Verify and package

[Implementation status](docs/coverage.md) · [Test evidence](docs/verification.md) · [Paperclip](docs/paperclip.md) · [ERPNext reader](docs/erp.md) · [Contributing](CONTRIBUTING.md) · [Report a security issue](SECURITY.md)

The source tree excludes packaged apps. The Apple silicon build uses an ad hoc signature. The Windows x64 package is unsigned and still needs testing on Windows. Extract the entire archive before opening the executable.

<details>
<summary>Build, test and package commands</summary>


```sh
npm test
npm run test:e2e
node tests/inspection.mjs
node tests/settings.mjs
node tests/maintenance.mjs
node tests/tray.mjs
node tests/find.mjs
node tests/hermes-live.mjs
node tests/client.mjs --live
node tests/concurrent-live.mjs
node tests/research-live.mjs --wikipedia
npm run test:computers:live
python3 -B desktop/linux/image/test_guest.py
npm run test:linux:live
npm run test:linux:interactive
npm run package
npm run package -- --platform=win32 --arch=x64
```

Run the live checks one at a time with local Hermes and Ollama. The computer and Wikipedia checks also need network access to public Wikipedia. Use `npm run test:computers` for the offline window checks. See [the separate website checks](docs/linux.md#optional-checks-against-real-sites) for external sites and requirements. Use [the Paperclip procedure](docs/paperclip.md) for the separate board test. The app dispatches assignments and verifies optional board receipts. Leave those board issues unassigned to avoid duplicate work.

</details>

## Scope and design

[Product specification](output/pdf/RunOrgs-Product-Specification.pdf) · [Original register](output/pdf/RunOrgs-Coverage.csv) · [Implementation register](docs/coverage.csv) · [Editable manual](output/pdf/RunOrgs-Editable-Source.zip) · [Rebuild the manual](specification/README.md)

The manual describes a larger target. This build offers local Linux desktops and a limited set of employee actions. Remote desktop hosts, general-purpose employee access to signed-in accounts, multi-user operation, external delivery, ledger posting and payments remain outside this build. The model runs under the local OS account with restricted tools. Separate employee state does not isolate a compromised runtime. Test with fictional records first.

## Website

The website is separate. Run `npm --prefix website ci`, then `npm run build:site` and `npm --prefix website start`. With the site serving on port 4832, run `npm run test:site` in a second terminal. See the [website instructions](website/README.md).

[Apache License 2.0](LICENSE) applies to RunOrgs. External runtimes, models and dependencies retain their own terms.
