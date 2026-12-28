# RunOrgs desktop guide

[Project home](../README.md) · [Compare tools](comparison.md) · [Cloud direction](cloud.md) · [Native runtime](../electron/README.md)

RunOrgs is a single-owner workspace. **Hermes** companies use an execution service and a configured model. **Demo** companies run scripted tasks locally without an account. The browser preview is limited to demonstration workflows.

For persistent Linux computers, see [setup and verification](computers.md). Choose the [dedicated Linux service](computer-host.md) for a separate execution host. Computer homes and the versioned Company Drive require [separate backups](computer-storage.md) from ordinary workspace exports.

[![Take control of LibreOffice Calc in a real Linux desktop](media/computer-control.webp)](computers.md)

## Start or operate a business

Use the [installation check](implementation/INSTALL.md) for required and optional dependencies. Choose **Get started**, enter a name and a goal, then select **Create business**. For a more detailed plan, **Get started → More options → Start a new business** opens the [founder interview](implementation/FOUNDER.md). A plan creates records and draft tasks. The owner selects an assignment and submits it separately. To assess an existing business, review an exported table under [Integrations → Owner tools](implementation/INTEGRATIONS.md).

**Business** contains [projects, decisions and board reviews](implementation/PROJECTS.md), [applications](implementation/APPS.md), [money and scenarios](implementation/FINANCE.md), [procedure teaching](implementation/AUTOMATION.md) and [local evidence queries](implementation/ASK.md). Employees can inherit or override a [worker preference](implementation/RUNTIMES.md). The [local reviewer page](implementation/TEAM.md) shares only selected completed submissions.

[Implementation and test status](implementation/CURRENT-STATUS.md) · [Fictional business exercise](implementation/CHALLENGE.md) · [Known limits](implementation/BLOCKERS.md)

## Guide an employee’s work

[RunOrgs Intelligence](intelligence.md) runs in live companies. Start in **Intelligence → Company** to review the objective and add known customer facts. Use **Evidence** for assumptions and the sources behind decisions. Under **Experiments**, record what would change your mind before collecting results. In **Review**, verify who should be able to use a proposed change before approving it.

Open an assignment to inspect requirements, evidence, checks and feedback. The [employee walkthroughs](intelligence-demonstrations.md) show full assignments, including failed attempts. See [how to contribute a playbook or import a skill](intelligence-authoring.md) and [the paired benchmark](intelligence-benchmark.md).

The [revised engineering report](intelligence-revision.md) covers the experience library, alternatives, review checks, approval and versioning. See [recorded employee runs](intelligence-revised-demonstrations.md), [RunOrgs Bench](runorgs-bench.md), [independent quality tests](intelligence-quality.md), [blinded comparisons](intelligence-comparison.md) and [prompt optimization](intelligence-optimization.md).

## Run locally

Use Node.js 24, npm, and a graphical desktop. An initial network connection is needed to install dependencies and the Electron binary. Run these commands in the repository root.

```sh
npm ci
npm run dev
```

The development command bundles the main process and isolated preload, starts Vite on 127.0.0.1 port 5186, and opens Electron. Restart the command after changing the native process. Stop any separately running browser preview before starting desktop development.

| Command | Result |
| --- | --- |
| `npm run preview` | Browser development preview at [127.0.0.1:5186](http://127.0.0.1:5186). Uses IndexedDB in that browser profile. |
| `npm run build` | Strict TypeScript check and production bundles in `dist/` and `dist-electron/` |
| `npm start` | Open the bundles in Electron after building |
| `npm run package` | Build an unpacked application under `release/` for the host architecture |
| `npm run dist` | Build the configured host distribution target. macOS uses a ZIP, Windows uses NSIS and Linux uses AppImage. |

The macOS configuration uses an ad hoc signature for local evaluation. On Apple silicon the unpacked app is `release/mac-arm64/RunOrgs.app`. Public distribution requires a Developer ID, entitlement review, notarization and release testing. Windows and Linux targets need native verification. No auto-updater is configured. See [.env.example](../.env.example) for optional development overrides. Pass these to the process environment. Keep secrets out of environment files.

## Start with live employees

Follow [local setup](execution-report.md#run-it-locally). Review the [compatibility matrix](compatibility.md) and [provider setup](authentication.md) before sharing company information. Use **Settings → Execution** for schedules, activity limits and background operation.

A live chat shows status while Hermes works. It waits for the complete response before showing prose or a confirmed action summary. Expand the team to see assignments and dependencies. Use the monitor beside an employee to view their computer. **Allow once** authorizes the exact public page shown. **Review draft** opens the full recipient and text for a decision. Saving a draft does not send email.

Expand **Activity** for the timeline. **Task details** contains instructions, dependencies and usage. **Developer details** reveals raw model output and execution events. Treat these as private when sharing screenshots or bug reports.

The [Fieldwork Press walkthrough](../README.md#from-a-request-to-a-draft) follows three employees from a CEO assignment to an unsent draft. It shows how to inspect the URL, take control of the reader and check the result against the saved source.

[Architecture](architecture.md) · [Browsers](browser-environments.md) · [Governance](governance.md) · [Self-hosting](self-hosting.md) · [AWS](aws.md) · [Recovery](troubleshooting.md)

## Start with the demo

1. Choose **Explore a demo workspace** on first launch and confirm **Enter demo workspace**. The four sample organizations are StrideACI, Uncle Liability Games, Statkin and SRDreams. The people and sample records are illustrative. To change a character, open an employee’s Settings and click the pencil on their avatar. Pick a shape, expression and color, choose **Use avatar**, then save changes. Your own avatar is under **Settings → Profile**.
2. StrideACI opens with Eleanor Hayes and a simulated computer assigned to James Foster. Expand the three delegations. Open the workbook in the conversation or choose **Take control** in the computer panel to edit its cells. Changes are shared with Files and detached views. Choose **Return control** to let work continue.
3. Try “Find 10 potential customers and draft outreach”, “Prepare a weekly report”, “Have Marcus review our operating expenses”, “Show me James's computer” or “Schedule a daily briefing”. These phrases select deterministic local workflows. The scheduler advances every five seconds in the primary window. The seeded research scenario holds its initial state for two minutes. Newly assigned work can start immediately.
4. Review email drafts under **Approvals**. Select a subset and approve it. The remainder stays pending. Edits to material details invalidate the old request. Approval history, related conversations and activity stay local. No mail is sent.
5. Open **Governance → Cross-company access** to review directional relationships. Approved messages can cross a configured relationship. Private files, credentials and memory stay in their original organization. Use the command palette for **Pause all companies** or **Emergency controls**.
6. Use **Settings → Developer settings → Reset demo** to restore the four sample companies. It replaces changes in demo companies and preserves separately created organizations and the owner profile. Export first to keep changed demo records.

To start with your own organization, choose **Get started**. Enter a profile and select the demo provider and environment or skip optional connections. Create an internal workspace, choose a team, review reporting lines and permissions, and confirm. This does not form a legal entity. Business spending starts disabled. Use the plus button in the title bar to add another company.

### Navigation

Use the panel button beside the company name to collapse the sidebar to icons. Click **People** to show or hide the reporting tree. Use the arrow beside a manager to expand their team. A folded branch shows its direct report count. Click a name to chat or **View all** for the directory. Hover over a name to see the role. **More tools** contains Integrations, Vault and Governance. The sidebar remembers which groups are open for the session.

Use Command on macOS, Control on Windows and Linux. K opens global search, N starts a thread, Shift+N creates a company, T opens an existing company, W closes the active tab, and 1–9 switch tabs. B toggles the sidebar, Shift+C toggles the computer, F searches chat, L focuses the composer, and comma opens Settings. Drag tabs to reorder, right-click for context actions, or double-click pane dividers to restore their defaults. The owner menu contains the full shortcut list.

## Take over a sheet and review one draft

The demo starts with an existing request for 25 prospects. James has entered 18 rows and Sofia has prepared 11 messages. Both records are part of the example. Editing a company name in the sheet leaves the existing draft text intact.

1. In James’s computer, select **Take control**. Double-click cell **A3**, change the value to **Banyan Logistics Group** and press Enter. Open the same session in a detached window to check the change. Choose **Return control**.
2. Open **Approvals → Send 11 personalized outreach emails**. Choose **Deselect all**, check Julian’s address and expand the message. Read the draft before you decide.
3. Choose **Approve 1**. The other ten move into a pending request titled **Review 10 remaining outreach drafts**. Open **Approved** to inspect the decision. Nothing leaves the workspace.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/control-dark.webp">
    <img src="media/control-light.webp" width="42%" alt="James’s simulated computer with Banyan Logistics Group in cell A3 and the Return control action.">
  </picture>
  &nbsp;
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/review-dark.webp">
    <img src="media/review-light.webp" width="50%" alt="Sofia’s draft review with one of eleven messages selected and the Approve 1 action.">
  </picture>
</p>

[Inspect the sheet](media/control-dark.webp) · [Read the approval](media/review-dark.webp) · [See the automated review test](../tests/operations.e2e.ts)

## Connections, privacy and limits

| Area | Local behavior |
| --- | --- |
| Desktop | Native window controls, menus, SQLite, file selection, downloads, optional notifications, audio recording with permission, launch preferences on supported builds, and OS-backed secret handling when available |
| AI providers | Live companies can [choose their own provider and model](authentication.md#choose-a-model-for-one-company) or inherit the shared default. A catalog test checks model visibility. A completed task verifies inference. [Provider matrix](compatibility.md) |
| Computers | Live companies support isolated Chromium profiles, a streamed display and supervised reads. The demo uses simulated pages, documents and spreadsheets. |
| Communications and finance | Hermes can propose an unsent draft. Approval stores a file. Sending, publishing, spending, bank accounts and real MCP calls are disabled. The demo illustrates financial and delivery decisions. |
| Files and knowledge | Files are stored in workspace data, with a 5 MB limit per upload. XLSX exchange focuses on cell values. The reader bounds declared uncompressed input. Formulas, macros and workbook styling are outside its scope. PDF previews use PDF.js. Knowledge editing uses Markdown with formatting controls, previews and version history. |
| Employee execution | The coordinator runs direct text conversations, dependent assignments and scheduled jobs. Model calls can consume quota. Demo workflows run in the desktop or browser simulator. |

SQLite, Hermes transcripts, browser profiles, IndexedDB and exports contain readable data. A remote host holds its own execution records. A lock screen hides the interface while execution can continue. Protect the account and disk. Never put passwords, payment information or tokens in chat, notes or attachments. Live provider API keys last for the service session. Device login uses a separate Hermes profile. See the [security model](../SECURITY.md).

**Settings → Storage** shows the workspace location and exports a readable `.runorgs` file. Imports validate structure and identity relationships, clear credential references and note grants, and pause live companies. Back up the execution root separately. Review [recovery instructions](troubleshooting.md) before moving a workspace.

## Architecture and migrations

- [Electron](../electron/README.md) owns the trusted application protocol, windows, lifecycle, SQLite repository, migrations, endpoint validation, notification delivery and protected credentials. The sandboxed preload exposes typed operations. Renderer Node integration is disabled.
- [Shared model](../src/model.ts), [workspace store](../src/store.ts) and [storage adapters](../src/storage.ts) separate durable records from transient overlays. Zustand receives immutable edits. The native adapter batches patches into transactions. Child rows use scoped identifiers, foreign keys and timestamps. Acknowledged changes propagate to sibling windows.
- [Entry point](../src/main.tsx), [layout](../src/layout.tsx), [design tokens](../src/base.css) and [UI primitives](../src/ui.tsx) compose React, Tailwind, Radix, Motion and Lucide. Feature directories contain onboarding, people, chat, computers, operations and resources. TanStack Query handles native settings information. Forms use Zod, React Hook Form and local controls.
- [Service contracts](../src/services.ts) and the [computer provider](../src/computer/provider.ts) define adapter boundaries. [Simulation](../src/simulation/) contains fixtures, task scheduling and workflows. [Governance](../src/operations/policy.ts) evaluates restrictions and approval changes. The main process must reauthorize all operations before a future real external transport is enabled.

Before updating, export a backup and quit the application. On desktop startup, [migrations](../electron/migrations.ts) run in version order under SQLite transactions. A failed upgrade rolls back. Newer unknown schemas are rejected. See [database maintenance, migration development and recovery](../electron/README.md) for the detailed procedure. No database server or separate migration CLI is required.

## Troubleshooting

- **The desktop window does not open.** Check your Node version with `node --version`, run `npm ci` on that machine, and stop any preview using port 5186. A display is required for Electron.
- **The demo looks different.** Browser and desktop profiles are independent. Check the company tab first. Use the demo reset only after saving anything you want to keep.
- **A test can’t start Chrome.** Install Chrome or set `PW_CHANNEL` to a Playwright channel installed on the machine. Keep port 5199 free for the test server.
- **An imported connection needs a key.** Exports omit stored credential blobs. Confirm the endpoint and enter a fresh credential using the desktop settings.
- **The database will not upgrade.** Preserve the original profile. Read [recovery instructions](../electron/README.md#local-storage-and-migrations) before trying an older build.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run e2e
npm run smoke
node electron/check.mjs
```

Vitest includes component, workflow, database and scale tests. Playwright rebuilds the app, starts an isolated production preview on port 5199 and uses installed Chrome. A different installed channel can be selected using `PW_CHANNEL`. The load test imports ten organizations, 100 employees, 1,000 conversations, 50,000 messages and 500 tasks. Its timings depend on hardware and other activity.

The smoke and IPC scripts require the production bundles and a graphical session. They use disposable desktop profiles. Run `npm run visual` while the browser development preview is running to capture review screens in the ignored `qa/` directory. Neither test fixtures nor application data belong in source control.

Review the [license and distribution guide](licensing.md) before distributing a build. See [artwork and screenshots](media/README.md) to regenerate the documentation assets.
