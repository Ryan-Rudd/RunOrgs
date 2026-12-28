# Employee runtimes

A **runtime** takes a compiled assignment, runs a turn, streams output and reports a result. A **provider** supplies inference for a selected model. Both workers below ran the same installed Ollama model on macOS. Switching providers does not replace an employee’s ID, reporting line, notes, files, assigned work or history.

| Capability | Hermes Agent · default | RunOrgs Local · opt in |
| --- | --- | --- |
| Engine | Pinned Hermes 0.17.0 via [Agent Client Protocol](https://hermesagent.com/docs/user-guide/features/acp) | RunOrgs worker over [Ollama chat](https://docs.ollama.com/api/chat) |
| Provider and models | The company’s verified Hermes-compatible connection, including Ollama | Installed GGUF text model at the approved Ollama loopback endpoint, verified by [tag and model digest](https://docs.ollama.com/api/tags) |
| Environment | macOS, Linux and Windows targets, with a trusted checkout and isolated environment | Same daemon targets, with a local Ollama service. Current connection setup also checks Hermes availability |
| Authentication | Credential from the approved connection or supported sign-in inside its managed profile | No credentials. No cloud aliases, remote hosts, redirects or unrelated paths |
| Stream and session | ACP text events, scoped session checkpoint, route-aware resume | [NDJSON events](https://docs.ollama.com/capabilities/streaming), stateless turn. No ACP handle, home path or conversation transcript sent |
| Usage | Provider-reported token totals and breakdown when available | Prompt and completion counts from the final record when available |
| Computer and tools | Typed proposals through existing approval and desktop services | Same proposal gate. No native tool calls, binary input or direct host actions |
| Stop | Abort the ACP turn and terminate its worker | Cancel HTTP and stop accepting output. The server controls its own cleanup |
| Incompatibilities | Untrusted checkout or worker-local credentials and plugins | No raw CLI, native agent tools, hosted inference, automatic continuation or oversized local prompts |

The two target OS lists describe code paths. The live comparison below covered macOS only. Neither adapter reports confirmed dollar charges from token counts. Configure financial controls in **Finance → Model budgets → Edit limits**. The daemon reserves and settles through its budget ledger independently of worker choice.

## Selecting a company provider

[AI providers](../authentication.md#choose-a-model-for-one-company) resolves a company override before the shared default. The service retains the selection and a nonsecret credential identifier in SQLite. Keys stay in memory. A company that needs to reconnect does not borrow another company’s credentials. ChatGPT device authorization is shared by the execution service.

The coordinator binds work to the approved provider, endpoint, model and any credential identifier and reasoning effort. A mismatch prevents dispatch under a different connection. A model change preserves the employee and the visible conversation but starts a fresh worker session. Previously saved sessions without a binding also start fresh.

After building, set `RUNORGS_HERMES_CHECKOUT` to the trusted installation and run `node scripts/desktop-company-model.mjs`. The Electron check uses two disposable live companies, local catalog fixtures, a failed verification, cold restarts and a confirmed return to the shared default. It makes no inference requests. With the [local model test environment](../execution-report.md#run-it-locally), `RUNORGS_TEST_BACKGROUND=1 npm run smoke:runtime` separately verifies a real Hermes chat reply and scheduled run using a company override with no shared connection. Under the same environment, `RUNORGS_TEST_REMOTE=1 node scripts/test-daemon.mjs` verified catalog discovery, selection and a scheduled reply over loopback mutual TLS without a desktop client running.

## Selecting a worker

In a live employee’s **Settings → Intelligence**, choose a runtime and save. **Shared defaults** applies a separate setting for the entire workspace, this company or the employee’s department. An unassigned employee skips the department layer. The effective order is assignment override, coding preference, employee, department, company, global and default Hermes. Overrides for individual requests are in **Assign task → Runtime**. The usage panel and task details show the selected worker and its selection reason.

[Inherited department choice](./runtime/inheritance.png) · [Local inference restriction after restart](./runtime/privacy.png)

The native macOS Electron check opened an isolated company with no configured provider, verified the inherited department choice, saved a local override and Thorough quality, restarted the application and checked the assignment selector. Both workers correctly reported unavailable. The service reported one employee, zero calls and zero queued jobs. Reproduce after building the development app with `node scripts/desktop-adapters.mjs`.

Primary, research and vision preferences are requirements on the company’s effective connection. Pinning a model blocks mismatches. A vision pin also requires a verified vision capability. This does not give a text-only worker binary input. Company and assignment model locks remain in effect. Training, knowledge and action approvals stay with the organization. Select **Require RunOrgs Local** with either Local or Automatic for employees restricted to inference on the execution host. With a remote daemon, that host is the server.

Automatic routing is opt in. It considers role, field of work, assignment length, desktop needs, quality, urgency, available memory and recent outcomes. Low-risk requests up to 900 characters can use an approved local model. Fast mode, time pressure or low memory allow up to 1,800. Research, software work, review, complex topics and Thorough mode normally prefer Hermes. If at least one third of the last 3–12 local outcomes on the employee’s model route failed or needed review, Automatic normally avoids that worker. These heuristics are not calibrated confidence estimates. An employee’s local restriction takes priority. With a remote provider, Automatic cannot silently change to local inference. Arithmetic and eligible site edits still use the existing deterministic path without a model call.

Fast and Thorough add brief response guidance. The local output limits are 768, 2,048 and 4,096 tokens for Fast, Balanced and Thorough. The worker bounds request size against an explicit context setting, caps response bytes and rejects malformed, oversized, incomplete and token-truncated streams. The daemon applies its existing deadline, lease, employee, concurrency and budget checks. Silent truncation of inputs by an incompatible provider cannot be fully detected. Use a trusted local installation.

## Provider fallback and recovery

1. Verify an installed local Ollama model in **AI providers** under the desired company or shared default. The daemon remembers its endpoint, model and digest. A deliberate disconnect clears this fallback.
2. When a different provider is configured, an employee with **Offer a local fallback** enabled can expose the switch through **Assign task → Runtime** in the main local window.
3. Complete or stop outstanding work. The native dialog asks the owner to confirm the affected company or shared default. Companies with overrides are excluded from shared switches. The daemon rechecks the exact saved model and digest, employee consent and idle state before switching.
4. Review the assignment and submit it separately. Reconnect the previous provider in AI providers when needed.

Each company has one effective connection. No fallback replays a failed attempt, moves a queued task or transfers its transcript. Remote callers cannot invoke the fallback switch. A changed selection policy or digest invalidates an accepted assignment. Review previous actions before submitting a new request. An interrupted worker leaves its durable task available for recovery under normal retry rules.

The direct worker checks installed weights before every prompt. A loopback server is still a trust boundary. The checks cannot attest to a malicious local server or prevent it from forwarding data. Run an operator-controlled service and [disable cloud functionality](https://docs.ollama.com/faq) where required.

## Extension and research status

The registry in [adapters/index.ts](../../electron/runtime/adapters/index.ts) is daemon-owned. An adapter declares capabilities, validates the route, consumes an abortable turn, streams through callbacks and returns a final receipt. The coordinator owns checkpoint persistence, job cancellation, event records and approval decisions. The renderer can select built-in IDs and read the public capability list. It cannot provide a worker binary, arguments, model key, plugin package or executable script.

The following interfaces were investigated in official documentation. No external agent was signed into or granted tools in this work.

| Candidate | Supported integration surface | RunOrgs status |
| --- | --- | --- |
| OpenAI Codex | [Non-interactive execution and JSON events](https://developers.openai.com/codex/noninteractive/) | CLI detected. External CLI execution unverified. The existing Hermes Codex provider is separate |
| Claude Code | [Programmatic headless use](https://code.claude.com/docs/en/headless) | CLI detected. No isolated authorization and permission proof |
| Gemini CLI | [Headless output formats](https://geminicli.com/docs/cli/headless/) | CLI detected. No worker profile or scoped tool proof |
| OpenClaw | [ACP bridge](https://docs.openclaw.ai/cli/acp) and [HTTP gateway](https://docs.openclaw.ai/gateway/openai-http-api) | CLI detected. No approved isolated gateway or account |
| OpenCode | [ACP server](https://opencode.ai/docs/acp/) | No executable detected in this environment |
| OpenAI Agents SDK | [Programmatic agents, tools and sessions](https://openai.github.io/openai-agents-python/) | Documented only. No authorized live provider test |
| Custom processes, authorized HTTP agents and packages | [ACP session setup](https://agentclientprotocol.com/protocol/session-setup) or a reviewed vendor API | No generic executable loader. Require isolated credentials, identity binding, scoped tools, cancellation, output validation and a reviewed adapter for each engine |

## Live local comparison

An isolated synthetic company used the real daemon service, trusted Hermes checkout and `qwen3:4b-instruct` on loopback. No browser, communication, files or delegation rights were granted. Two prompts tested simple comprehension and alphabetical sorting. The assignment compiler was disabled for this controlled transport comparison. Each turn started with a fresh conversation. Runtime order was reversed on the second prompt.

| Quality | Worker | Comprehension · ms / tokens | Sorting · ms / tokens | Correct |
| --- | --- | --- | --- | --- |
| Balanced | Hermes | 6,532 / 839 | 6,629 / 838 | 1 of 2 |
| Balanced | Local | 2,240 / 180 | 516 / 175 | 1 of 2 |
| Thorough | Hermes | 4,504 / 869 | 10,262 / 869 | 1 of 2 |
| Thorough | Local | 2,644 / 206 | 721 / 203 | 1 of 2 |

All eight measured turns returned completed receipts. **Both workers failed the sorting quality assertion** with “apple, plum, pear.” The expected order was “apple, pear, plum.” The initial exploratory local run also failed this prompt. Lower local sampling temperature and Thorough guidance did not resolve it. The live quality test deliberately retains this failing criterion. The local worker used fewer reported tokens in this small comparison. Wall time includes worker startup, model loading, polling and shared server contention. No external charges were measured. This sample does not establish general cost or accuracy improvements.

To reproduce the separate quality gate, set all three test variables only for a trusted checkout and local server. The test will exit unsuccessfully if a response misses its grading rule.

```sh
export RUNORGS_TEST_HERMES=/path/to/trusted/hermes-agent
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:11434
export RUNORGS_TEST_MODEL=qwen3:4b-instruct
./node_modules/.bin/vitest run electron/runtime/adapters/live.test.ts
RUNORGS_TEST_QUALITY=thorough ./node_modules/.bin/vitest run electron/runtime/adapters/live.test.ts
```

Offline tests exercise a real temporary ledger with a substituted provider transport, permission and file approval checks, model changes, cancellation, malformed streams, privacy, fallback, inherited settings and task overrides. See the [commercial website exercise](./WEBSITE.md) for a separate live compiled assignment and deterministic revision.
