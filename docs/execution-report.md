# RunOrgs execution preview · engineering report

**The local desktop acceptance workflow passed.** Three genuine Hermes employees completed a supervised research handoff in Electron using a local Ollama model. The owner reviewed a public URL and took control of a streamed Chrome session. The resulting message remained an unsent draft. This is a single-owner preview for supervised use. Cloud execution, live subscription sign-in and unattended external delivery are outside the verified envelope.

[Architecture](architecture.md) · [Hermes compatibility](compatibility.md) · [Authentication](authentication.md) · [Governance](governance.md) · [Measurements](benchmarks.md) · [Recovery](troubleshooting.md)

## Run it locally

Use Node.js 24, npm, a graphical desktop, Git, a trusted Chrome or Chromium installation and a supported model provider. RunOrgs downloads a private copy of uv if needed on supported platforms. The desktop can run with no RunOrgs server account.

For the local model path, use a dedicated Ollama instance. The following example uses a separate port and model directory. Use a local model you are licensed to run. The pull downloads model weights. Keep the first terminal running.

```sh
export OLLAMA_HOST=127.0.0.1:18756
export OLLAMA_MODELS="$HOME/.runorgs-ollama/models"
export OLLAMA_NO_CLOUD=1
export OLLAMA_NUM_PARALLEL=1
export OLLAMA_CONTEXT_LENGTH=65536
export OLLAMA_FLASH_ATTENTION=1
export OLLAMA_KV_CACHE_TYPE=q8_0
ollama serve
```

In a second terminal, from the repository root, run the following commands.

```sh
OLLAMA_HOST=127.0.0.1:18756 ollama pull qwen3:4b-instruct
npm ci
npm run build
npm start
```

1. Choose **Get started → More options → Run locally**. Accept a detected compatible installation or choose **Install managed Hermes runtime**. Wait for the actual CLI and ACP checks. The supported combination is [Hermes Agent 0.17.0](https://github.com/NousResearch/hermes-agent/tree/9259d1e5dacbaae8f6692d9e910c190e64f234a9), Python 3.11.15 and ACP SDK 0.9.0. A newer installation can coexist separately.
2. Create a company with **Founding team**. In **Settings → AI providers**, select **Ollama**, enter `http://127.0.0.1:18756` and `qwen3:4b-instruct`, review the shared scope and choose **Verify and use model**. The service verifies the catalog. A real reply confirms inference. Other providers have different [verification boundaries](compatibility.md#provider-matrix).
3. Confirm that its CEO has two direct reports, that the analyst can read public pages and that the specialist can propose drafts. Open the CEO conversation and try the following request.

> Delegate two tasks in order. Ask the research analyst to request a public read of https://example.org/. Ask the business development specialist to use that result to draft a short email to documentation@example.invalid quoting one complete sentence from the source. Do not send it.

4. Inspect the proposed URL in **Approvals**. Approve only if the destination and action are correct. Open the analyst under **Computers**, inspect the reader and try **Take control → Return control**. Verify the source in **Files** and review the unsent draft. A model can choose a different plan, answer in prose or make a factual error. Check the actual records.
5. **Settings → Execution** controls concurrency, daily attempts, schedules and background behavior. **Governance → Emergency controls** requests a stop. Confirm acknowledgement. A standalone [self-hosted coordinator](self-hosting.md) can continue after desktop Quit. An awake execution host and provider remain necessary.

## What changed

The original Electron shell, React layout, company tabs, visual system, onboarding, people, chat, computers, approvals, files, settings, local SQLite repository, IndexedDB preview and demonstration workflows remain. The live path introduces a separate `runorgsd` process, authenticated IPC, an execution ledger, short-lived worker processes and actual Chromium sessions. Desktop schema v2 marks existing companies as demonstrations and preserves a backup before upgrading v1 data. Resetting a demo cannot turn fictional history into live work.

RunOrgs owns identity, work selection, permissions, review, scheduling, service health, event replay and files. [Hermes](hermes.md) owns the agent and model turn, with **Agent Client Protocol 1 over stdio**. The adapter uses an explicit, version-specific restricted session factory. It disables the stock broad toolset. A validated proposal can request one supported action. The owner or company policy determines whether that action can proceed. See the [source and CLI review](compatibility.md) for why the system avoids a second gateway, scheduler or competing dispatcher.

## Observed desktop run

The [acceptance script](../scripts/desktop-proof.mjs) started Electron with a temporary profile. It used the normal workspace persistence boundary to create a blank company with a CEO, research analyst and business development specialist. The input fixture contains roles, instructions and permissions. It contains no model outputs, prior jobs or source content. The [separate onboarding test](../scripts/desktop-setup.mjs) exercised the wizard from a fresh install through three live identities and a blank CEO conversation.

| Step | Observed evidence |
| --- | --- |
| Discover and connect | Pinned checkout verified. Local Ollama 0.24.0 served Qwen3 4B Instruct at 65,536 context. Local inference required no account. |
| Assign | CEO returned a two-step delegation. Both child tasks referenced the real parent. The second waited for the analyst. |
| Review and inspect | The analyst requested the exact URL. There was no artifact before owner approval. The service performed one anonymous HTTPS read and opened escaped document text in a private Chrome reader. |
| Take and return control | The Electron viewer displayed a decoded Chromium frame. The test took the input lease, checked address input, returned it and checked that input was disabled. Separate browser tests exercised actual mouse and keyboard events. |
| Draft | The analyst’s source file contained the URL and page text. The draft quoted a complete source sentence. The review was pending after reopening. No email transport was available. |
| Restore | Closing and relaunching the app preserved the company, three identities, three distinct Hermes session handles, three tasks, conversation replies, the source file and both review outcomes. The service reported zero queued jobs and zero active workers. |
| Usage | 34.039 seconds including app startup, three turns, owner interactions, screenshots and cold reopen. Three reported attempts used 2,723 input and 96 output tokens, 2,819 total. The test used no billable endpoint. |

The screenshot below shows the same reader step in a later run with the SVG avatars enabled.

[![Owner controlling the analyst’s Chrome reader inside RunOrgs](media/hermes-live.webp)](media/hermes-live.webp)

An earlier small-model run invented a quotation. The test now compares the actual quotation with the saved page. This assertion belongs to the acceptance test. The product has no general fact-checking guarantee. A separate coordinator run reopened the CEO session and verified recall of the original URL without including the URL in the follow-up.

## Feature status

| Area | Status | Evidence or remaining work |
| --- | --- | --- |
| Existing desktop and migration | Implemented and verified | Native IPC, sibling windows, durable edits, backup, v1 upgrade and demo regression coverage on macOS. |
| Runtime discovery and managed install | Implemented and verified | Existing trusted checkout, clean pinned Git and frozen uv install in a disposable root, cancellation and retention of the prior selection. Arbitrary upgrades are unsupported. |
| Local model and real employees | Implemented and verified | Ollama catalog and inference, isolated profiles, ACP streaming, normal history replay, cancellation, persistent sessions and idle process cleanup. |
| CEO delegation and dependency | Implemented and verified | One direct assignment plus an optional dependent assignment, bounded depth and child counts, cycle and policy checks. |
| Team communication | Partially implemented | Direct text threads, task handoffs and bounded dependency context. Free-form agent groups, unlimited workflows and live cross-company messages remain unavailable. |
| Browser stream and takeover | Implemented and verified | Real headless and headed Chrome tests. JPEG frames and an exclusive owner lease. Employee research supports approved public text. Authenticated interaction remains owner-only. |
| Real desktop environments | Not implemented | No VM per employee, full OS viewer, WebRTC desktop, EC2 desktop, GPU or VNC broker. |
| Queue, leases and recovery | Implemented and verified | SQLite transactions, priority, scheduled work, dependencies, explicit retry, stale attempt recovery, restart and event replay. |
| Scheduling and capacity | Partially implemented | Verified a one-time model task while the desktop window was hidden, then reopened the app and counted both completed replies exactly once. Interval scheduling supports skip or run once after missed periods, wall-clock employee shifts and service limits. No advanced calendar rules, automatic migration to a second host or multi-day soak result. |
| Approvals and emergency controls | Implemented and verified | Scoped immutable review, expiry, single use, changed-policy denial, company suspension, cancellation and resource shutdown. External delivery stays disabled even after draft approval. |
| Memory and knowledge | Partially implemented | Private conversation history, owner-approved versioned notes, employee, department and company audience checks, bounded retrieval and provenance. Retrieval and revocation tests used a controlled model. No cross-company knowledge exchange or automatic import of arbitrary files. |
| Usage and cost | Partially implemented | Concurrency and UTC attempt caps. ACP total, input, output and cached-read counts when reported. No cost reservations, verified currency charges, subscription pooling or role-specific automatic model selection. |
| OpenAI Codex OAuth | Implemented but requires live configuration | CLI checks and controlled tests for the device broker. No real account authorization, live token refresh, plan entitlement or paid turn was verified. |
| Hosted APIs | Implemented but requires live configuration | OpenAI API, Anthropic, Google Gemini, OpenRouter and custom routes. Authenticated custom streaming was fixture-tested. Hosted model availability and billing remain unverified. |
| AWS profile discovery | Implemented and verified | Local AWS CLI enumerated profiles. No account identifiers are recorded in this report. |
| AWS STS and account confirmation | Implemented but requires live configuration | Requires an authorized profile, explicit identity check and account confirmation. No live STS request was made. |
| AgentCore Browser and IAM | Partially implemented | [CloudFormation plan](aws.md), scoped policy and offline lifecycle tests. Installed AWS CLI 2.23.15 lacked the required AgentCore Browser command. Provisioning, signed streaming, session access and teardown were not tested on AWS. |
| Standalone service and remote channel | Implemented and verified | Local Node service and mutual TLS over loopback with ephemeral certificates, token rotation, unauthorized peer rejection, crash restart and replay. A genuine scheduled Hermes task ran while the client was disconnected. |
| Deployment and hybrid operation | Partially implemented | Choose one local or remote service per workspace. Service templates and Compose configuration exist. No external host, persistent installation, cross-host failover, split execution or 24/7 service guarantee. |
| Container runtime test | Blocked by external dependency | Docker Desktop engine was stopped. Both Compose configurations passed static validation. Container build and boot remain unverified. |
| Payments, sending and full integrations | Not implemented | No purchases, public publishing, real mail, account signup, broad terminal access, arbitrary MCP servers or automated authenticated browsing. Demo workflows illustrate some of these actions. |
| Distribution | Partially implemented | Local Apple silicon app built and ad hoc signature verified. Developer ID signing, notarization, Windows and Linux packaging remain outstanding. |

## Verification and sizing

- **185 tests passed across 30 files** with the real Hermes and Chrome flags enabled. This includes deterministic, fixture-backed and genuine subprocess checks. **28 browser workflows passed** against the production preview. Native Electron smoke and isolated IPC fixtures passed.
- TypeScript, ESLint, the production build and the notice inventory check passed. The inventory covers 288 JavaScript package versions. `electron-builder --dir` produced the arm64 application. Strict recursive signature verification passed. The packaged app completed a genuine local chat turn and reopened with one persisted answer.
- The daemon test exercised its private socket, exclusive lock, limits, schedule persistence, abrupt restart, graceful shutdown, TLS 1.3, invalid tokens, missing client certificates and a rejected CA. The macOS LaunchAgent passed static property-list validation. No login item was installed.
- On the 16 GiB Apple M3, 100 sleeping profiles used zero Hermes processes. In a separate series with the model unloaded, ten concurrent ACP sessions reached readiness in 3.01 seconds and peaked at 1,824 MiB aggregate RSS. Three Chrome sessions peaked at 2,658 MiB. 100 queued jobs took 20.45 ms to store with audit events, about 0.205 ms each. The 50,000-message workspace reopened in 148.77 ms. [Full measurements and reproduction](benchmarks.md) distinguish process startup from inference.

## Repeat the acceptance test

Run from the repository root after building. Substitute the absolute path of your own **tested** Hermes checkout. The loopback model must already be running. These settings are for local testing only.

```sh
export RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent"
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756
export RUNORGS_TEST_MODEL=qwen3:4b-instruct
RUNORGS_TEST_CHROME=1 npm test -- --no-file-parallelism
RUNORGS_TEST_REMOTE=1 npm run test:daemon
npm run smoke:setup
RUNORGS_TEST_BACKGROUND=1 npm run smoke:runtime
npm run proof:desktop -- --approve-example-org
```

The last command explicitly allows one read of the public example document. It uses an invalid recipient domain, checks that the draft stays pending and stores evidence under the ignored `qa/` directory. The separate [coordinator test](../scripts/hermes-poc.mjs) can perform another read only with its own explicit approval switch. Repeated model runs can produce different results. Never supply a cloud model to these tests.

## Production boundary

Use this build to evaluate supervised work with non-sensitive data on a trusted machine. The local workflow is functional. No multi-tenant production certification, independent security audit, availability commitment or managed cloud service is provided. The service account can read its files, the selected provider receives prompts and authorized context, and a screen lock leaves execution active. A remote service can continue under stale permissions while disconnected. Confirm that a stop was acknowledged. See the [threat model](../SECURITY.md) and [backup and removal guide](troubleshooting.md).
