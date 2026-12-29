# Optional local Paperclip journal

RunOrgs starts the employee and owns the assignment. If you explicitly connect a local Paperclip company, RunOrgs also records each attempt as one unassigned issue there. The normal workflow works without Paperclip. The offline example never uses the connection.

**Treat the board as another copy of the work.** People who can read it may see the task title, employee name and complete draft text. The title may contain the first part of an instruction. Use a company with matching access rules and retention. Do not connect a board with outbound automations or external webhooks. RunOrgs never forwards the board credential to Hermes.

## Connect one workspace

Use an existing private board on the same computer. Start the desktop app from an environment containing these values.

| Variable | Value |
| --- | --- |
| `RUNORGS_PAPERCLIP_URL` | A loopback origin such as `http://127.0.0.1:3100`. The optional `/api` suffix is accepted. |
| `RUNORGS_PAPERCLIP_COMPANY_ID` | Paperclip company UUID. Obtain the ID from the authorized company list at `GET /api/companies`. |
| `RUNORGS_PAPERCLIP_WORKSPACE_ID` | In the live company, open **Settings → Company details → Workspace ID** and copy its UUID. |
| `RUNORGS_PAPERCLIP_TOKEN` | Optional bearer credential from the service environment. Use a board principal with issue and document access. Verify this permission on the intended deployment before live use. |

A different local workspace or an absent workspace binding leaves the journal off. When the binding matches, an invalid URL or failed start blocks a new connected assignment. No redirects are followed. Remove the binding and restart the client to stop recording new work. Keep the original binding available until pending attempts have been reconciled. Disconnecting leaves existing documents in Paperclip.

## Why the board stays unassigned

The first test assigned a synthetic task directly to Paperclip’s Hermes gateway adapter. After the model returned plain text and left the task open, Paperclip recorded a completed `issue_assigned` wake, a completed `issue_disposition_repair` wake and a queued repair. Repeating work could incur duplicate model costs. The [upstream repair service](https://github.com/paperclipai/paperclip/blob/f5ed6c430eaae358e0312eaaebfc5c9ea036c9d7/server/src/services/recovery/service.ts#L3520-L3610) can start additional attempts until it has a durable task outcome.

RunOrgs uses the [issue and document API](https://github.com/paperclipai/paperclip/blob/f5ed6c430eaae358e0312eaaebfc5c9ea036c9d7/docs/api/issues.md) as a journal. Leave these issues unassigned. Do not add a Paperclip agent, a second cron job or another automation for them. Check actual progress in RunOrgs. The board shows `backlog` while the employee is working.

1. RunOrgs derives a correlation label and creation key from the workspace and attempt IDs. It looks up the label before creating an issue. Reusing the same attempt with a different task title or employee fails. Deliberate retries have their own IDs.
2. The trusted service checks and saves local results first. It writes a single Markdown document with key `runorgs-output` and reads it back. The entire snapshot must match before the service requests `done`. Local proposal edits after completion do not update this historical copy.
3. A final read checks the saved content against its recorded SHA-256 digest. Editing or removing the upstream document makes verification fail. A digest detects differences. Someone with full board access can edit the label as well as the document. The local saved copy remains authoritative.
4. On stop or failed generation the journal closes a pending attempt as `cancelled`. It never reopens a closed issue. Cancelling a journal entry does not stop a separate Hermes process. Use Stop in RunOrgs.
5. After a lost response, the runner keeps a pending receipt. Reconnect the original board. In **Work**, open the assignment and select **Check Paperclip receipt** once the worker stops. This calls `job.sync` and reads the existing document before any write. A changed draft, duplicate mapping, unexpected assignee or mismatched company needs review. Do not retry the employee to repair an existing document.

Each operation has a 12-second deadline. A snapshot includes file names and indented text and must fit the upstream limit of 524,288 characters. There is no transaction spanning both systems. If the app closes between writes, inspect the saved RunOrgs result and the board receipt independently. Retain the local workspace and the matching board database and attachment backups together.

## Isolated check for operators

Use a disposable, single-user environment with Node 24.11 or newer and an unused loopback port. The commands below use the tested macOS arm64 package and a fresh home. Do not use this trusted-local onboarding mode on a shared machine. The normal npm installation runs the bundled native PostgreSQL setup. If lifecycle scripts are disabled, inspect the packaged platform helper before restoring the required symlinks.

```sh
lab="$(mktemp -d)"
mkdir -p "$lab/home" "$lab/tmp"
npm install --prefix "$lab/cli" --no-audit --no-fund paperclipai@2026.1221.0
env -i HOME="$lab/home" PATH="$PATH" TMPDIR="$lab/tmp" \
  PAPERCLIP_HOME="$lab/home/.paperclip" PORT=46295 \
  PAPERCLIP_NO_BROWSER=1 PAPERCLIP_TELEMETRY_DISABLED=1 \
  node "$lab/cli/node_modules/paperclipai/dist/index.js" \
  onboard --bind loopback --yes --no-install-service
```

Wait for the private server to report ready. From the repository root, use another terminal. The second command creates one synthetic company and two issues on that server. It requires no model.

```sh
node --test tests/paperclip.test.mjs
node scripts/paperclip-check.mjs --create-synthetic-company http://127.0.0.1:46295
```

Expect one document revision, the same receipt after replay, a distinct cancelled task and no board runs.

To test the full application service, install Hermes and start local Ollama with the model used in [the live test](../tests/live.mjs). Prepare an empty company with the command below. This prints the environment and command needed to run the five-lead exercise. It does not run inference by itself.

```sh
node scripts/paperclip-check.mjs --prepare-live-test http://127.0.0.1:46295
```

Stop the temporary server with Ctrl+C after testing. Verify embedded PostgreSQL has stopped before discarding its isolated directory.

## What ran on 29 December 2026

On macOS 26.6.2 arm64, Node 24.24.0, Paperclip 2026.1221.0 and PostgreSQL 18.1, the checks above passed. The test install suppressed general lifecycle scripts and ran the packaged darwin-arm64 PostgreSQL symlink helper separately.

A separate run used the pinned [Hermes v1.1.2 API server](https://github.com/NousResearch/hermes-agent/blob/d8778557d325ba4ad5c7da02ec9717c7e7b72e66/gateway/platforms/api_server_runs.py) with Python 3.14.3, a fresh employee home and a local Ollama `llama3.2:1b` model. A synthetic Bloom Dental prompt yielded text, one issue and zero Paperclip runs. Replaying the same Hermes request returned the same run ID. The journal saved and verified the output after reopening the client. The raw model inserted a spurious file reference. The test proves transport and persistence only. It does not certify proposal quality. No customer messages or transactions were submitted.

The application service initially rejected an incomplete answer and cancelled its journal entry. After the worker prompt was adjusted, the one-employee test imported five leads, skipped one duplicate and saved five distinct drafts in a single issue. The digest matched after restart with zero board runs.

The expanded test adds a separate pricing review. Two early attempts stopped on invalid local responses. With the revised worker checks, Mia produced five drafts and Daniel reviewed only the permitted Bloom Dental quote. The successful trial created exactly two new issues, one per assignment. The owner corrected the quote from $1,500 to $2,000 locally before approval. Both receipts matched after restart, with no Paperclip runs. The board retained the original draft snapshot and review. Retrieve the approved revision from RunOrgs.

On the separate Electron test board, the initial attempt remained cancelled and the completed task had one verified document revision. The board reported zero heartbeat runs across both attempts. The temporary server and embedded PostgreSQL were stopped after verification.

The authenticated bearer deployment, other operating systems, external board edits during the final write, and restore across hosts remain separate acceptance tests.

## Alpha 2 repeat check

The fresh loopback instance passed issue replay, document digest verification, cancellation and refusal to publish a cancelled result. A separate local test company ran the full service test twice with the installed Hermes runtime and local Ollama. The first run exposed a bad model comment about a source label. After the review fix, the five-lead run saved five distinct drafts, bound the review to the one permitted record and reported the missing scope note. The test owner corrected and approved the one price exception. The service reopened and verified two additional issue documents. There were zero board heartbeat runs. The final pass took 15.1 seconds on this machine. That measurement excludes installation and server startup. The temporary server and embedded database were stopped after the test.

This is application-level duplicate prevention. RunOrgs is the dispatcher. The board remains an optional local journal. This check does not establish an upstream fix for timed-out runs or exercise a remote Paperclip-managed employee gateway.
