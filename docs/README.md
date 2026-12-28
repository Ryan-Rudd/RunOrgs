# RunOrgs desktop guide

[Project home](../README.md) · [Compare tools](comparison.md) · [Cloud direction](cloud.md) · [Native runtime](../electron/README.md)

RunOrgs is a single-owner desktop workspace for supervising teams across independent organizations. Version 0.1.0 is a local simulation. You can create companies, direct employees in chat, watch them work on shared files, and decide which actions to approve. You can use every local workflow without a subscription or API key.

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

## Start with the demo

1. Choose **Explore a demo workspace** on first launch and confirm **Enter demo workspace**. The four sample organizations are StrideACI, Uncle Liability Games, Statkin and SRDreams. The people and sample records are illustrative. The bundled staff portraits are synthetic.
2. StrideACI opens with Eleanor Hayes and a simulated computer assigned to James Foster. Expand the three delegations. Open the workbook in the conversation or choose **Take control** in the computer panel to edit its cells. Changes are shared with Files and detached views. Choose **Return control** to let work continue.
3. Try “Find 10 potential customers and draft outreach”, “Prepare a weekly report”, “Have Marcus review our operating expenses”, “Show me James's computer” or “Schedule a daily briefing”. These phrases select deterministic local workflows. The scheduler advances every five seconds in the primary window. The seeded research scenario holds its initial state for two minutes. Newly assigned work can start immediately.
4. Review email drafts under **Approvals**. Select a subset and approve it. The remainder stays pending. Edits to material details invalidate the old request. Approval history, related conversations and activity stay local. No mail is sent.
5. Open **Governance → Cross-company access** to review directional relationships. Approved messages can cross a configured relationship. Private files, credentials and memory stay in their original organization. Use the command palette for **Pause all companies** or **Emergency controls**.
6. Use **Settings → Developer settings → Reset demo** to restore the four sample companies. It replaces changes in demo companies and preserves separately created organizations and the owner profile. Export first to keep changed demo records.

To start with your own organization, choose **Get started**. Enter a profile and select the demo provider and environment or skip optional connections. Create an internal workspace, choose a team, review reporting lines and permissions, and confirm. This does not form a legal entity. Business spending starts disabled. Use the plus button in the title bar to add another company.

### Navigation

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
| AI providers | **Settings → AI providers** supports real model-catalog tests from Electron for OpenAI, Anthropic, Google Gemini, OpenRouter, Ollama and OpenAI-compatible hosts. Enter the appropriate key or endpoint, test, select or enter the model, then save. Testing can contact the selected server. No conversations are submitted for inference. |
| Computers | The local simulated browser, sheets, documents and drafts use shared workspace records. The address bar selects simulated content. Isolated VM provisioning, server connections and WebRTC or noVNC streaming require separate providers. |
| Communications and finance | Drafting, approvals, access requests, budgets, billing examples and payment metadata are simulated. Real OAuth grants, managed email provisioning, publishing, banking, card tokenization, execution of custom API or MCP calls, and payment processing are absent. Custom endpoint checks validate configuration locally. |
| Files and knowledge | Files are stored in workspace data, with a 5 MB limit per upload. XLSX exchange focuses on cell values. The reader bounds declared uncompressed input. Formulas, macros and workbook styling are outside its scope. PDF previews use PDF.js. Knowledge editing uses Markdown with formatting controls, previews and version history. |
| Employee execution | Internal typed workflows, schedules, delegation reviews, approval rules and emergency holds run locally. Daily briefings repeat while open. Free-form reporting, recurring instructions and some infrastructure policies are configuration for future adapters. Voice notes record audio without transcription. |

The application stores business data locally. SQLite, IndexedDB and exported workspaces contain readable business information. The lock screen hides the workspace. Touch ID can additionally protect resume on supported Macs. Protect the operating-system account and disk. Do not put secrets in ordinary messages, attachments or metadata. Enter secrets only in dedicated desktop credential fields. API keys and Vault secrets use secure storage when available with session-only fallback. Employees never receive plaintext secrets. Payment methods use masked demonstration references. Never enter a complete payment card or security code.

**Settings → Storage** shows the workspace location and offers a private `.runorgs` export. Import validates the version, structure, identifiers and hierarchy before replacing workspace data. The import limit is 128 MB. Export before importing over an existing workspace. Reconfigure provider credentials after import. A browser profile is independent of the desktop database. Use a single primary window and its detached views. Concurrent edits to the same field can overwrite each other.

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
