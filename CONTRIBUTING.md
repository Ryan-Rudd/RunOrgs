# Contributing to RunOrgs

A good first patch makes a real step in the demo easier to complete. Try the [walkthrough](docs/README.md#start-with-the-demo). Look for a confusing label, an action you cannot reach with the keyboard, or a state that disappears after a restart.

[Report a bug](https://github.com/Ryan-Rudd/RunOrgs/issues/new?template=bug.yml) or [propose a feature](https://github.com/Ryan-Rudd/RunOrgs/issues/new?template=feature.yml). For a vulnerability, use [private reporting](SECURITY.md). Discuss changes to the workspace format, access policies or external services before investing in a large implementation.

## Work on a small change

Fork the repository, clone your fork, and create a branch. Use Node.js 24, npm and a graphical desktop.

```sh
git switch -c fix/describe-your-change
npm ci
npm run dev
```

Use demo records in a disposable profile. The [development guide](docs/README.md) covers ports, the browser preview and supported checks. Run the following from the repository root.

```sh
npm run lint
npm test
npm run build
```

- For user-facing work, run `npm run e2e` with Chrome installed. Add a Playwright case in [tests](tests/) when a workflow changes. Check a small window, both themes and keyboard navigation.
- For native changes, run `npm run smoke` and `node electron/check.mjs` after building. Follow the [migration procedure](electron/README.md#local-storage-and-migrations) for schema changes.
- For dependency or bundled asset changes, regenerate `npm run notices` and inspect the result. Keep the lockfile in sync. Follow [the artwork guide](docs/media/README.md) when a screenshot changes.

## Review before opening a pull request

Explain what changed for a user and how someone can reproduce it. Include the commands you ran, plus any checks you skipped. Use only demo data in examples. Remove exports, credentials, identifiers, personal paths and logs from the diff and attachments.

Keep simulated behavior explicit. A provider connection check should never silently enable inference or delivery. Any future external operation needs authorization at the point of execution, with tests for denial, cancellation and changed requests.

## Contribution terms

Contributors retain their copyright. Under section 5 of the [Apache License 2.0](LICENSE), contributions intentionally submitted for inclusion are offered under the project license unless explicitly stated otherwise or covered by a separate agreement. Submit only work you have the right to share, identify third-party materials and preserve their notices. There is no separate contributor agreement required for a standard pull request.

## Working on live execution

Read [architecture](docs/architecture.md), [compatibility](docs/compatibility.md) and [security](SECURITY.md) before modifying the execution path. Preserve the user's ability to run the preview without credentials. A failure in a Hermes company must remain visible. Never invoke a demo workflow for a failed real job.

```sh
npm run test:daemon
npm run build
npm run smoke:runtime
```

The daemon test uses Node 24, OpenSSL, private temporary directories and loopback sockets on Unix. The runtime smoke needs a graphical desktop. Without the opt-in variables in [.env.example](.env.example) it makes no model request. For the full local workflow see [desktop verification](docs/execution-report.md#repeat-the-acceptance-test). Keep API keys, browser profiles, logs, workspaces and test evidence out of commits.

When editing worker behavior, exercise failure, cancellation, restart and isolation across two companies. Changes to sensitive actions should include one test proving the policy check runs again at execution time. Record which calls reached a live service and which used fixtures. Do not run live provider, AWS or account tests in public CI.

## Business and worker changes

Run `npm run business:check` for the evidence inventory, benchmark invariants and offline setup tests. Use [the verification guide](docs/implementation/VERIFICATION.md) for isolated Electron and worker exercises. Scope new data to the company, validate restore paths and preserve existing task IDs. Put secrets, execution decisions and reservations behind the service boundary. Add a denied case, a restart case and evidence of the effect. Avoid sending real mail or committing profiles, credentials, mounted volumes or customer records.

Update the [implementation register](docs/implementation/CHECKLIST.md) and preserve both positive and negative benchmark results. Keep comparator code out of the implementation and record sources in the [competitive inventory](docs/competitive-research/README.md).
