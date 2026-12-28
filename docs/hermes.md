# Run Hermes employees

RunOrgs uses [Hermes Agent](https://github.com/NousResearch/hermes-agent) for model execution. The local service owns the work queue, policy checks, browser leases and approvals. The [compatibility matrix](compatibility.md) separates the tested release from newer upstream versions.

## Start locally

1. Install Git. For a managed installation, install [uv](https://docs.astral.sh/uv/getting-started/installation/) as well. Start RunOrgs and choose **Install managed Hermes runtime** during setup. Keep the app open until the runtime checks finish. Downloads include source, Python and dependencies.
2. Alternatively, choose an existing trusted source directory at [revision 9259d1e5](https://github.com/NousResearch/hermes-agent/commit/9259d1e5dacbaae8f6692d9e910c190e64f234a9). It must have a clean tracked tree, Git metadata, `uv.lock`, a working `venv` and no project `.env`. Choose the source directory, not a wrapper executable. If a personal installation differs, keep it intact and install a private copy.
3. Check the detected version and ACP readiness. Discovery runs with isolated homes and probes the installed CLI, including `hermes acp --check` and `hermes auth add --help`. A readiness check uses no employee prompt.
4. [Connect a provider](authentication.md). For local inference, start Ollama separately and select **Ollama**. Enter its base address, typically `http://127.0.0.1:11434`, and the exact installed model name. The verified model was `qwen3:4b-instruct` with a server context of 65,536 tokens. Hermes rejected a 32,768-token model. Use a model and runtime with at least 64,000 tokens available.
5. Add an employee to an enabled company. Send a short request and wait for a real reply. A provider connection or model catalog alone does not demonstrate employee inference.

If discovery fails, verify that the runtime is the pinned checkout and has the ACP extra. Use [the recovery instructions](authentication.md#prepare-hermes) for a managed install. For a failed turn, check the model ID, endpoint, provider status and quota before retrying. A failed session load needs a new conversation or restoration of its matching local files. Do not manually copy a session between employees.

## Identity and retention

Each participating organization and employee has a dedicated directory. Its name is a digest of the stable internal identifier. Changing an employee's name leaves the directory in place.

```text
<service-data>/
  control.sqlite
  organizations/<organization digest>/employees/<employee digest>/
    .hermes/state.db
    sessions/<conversation digest>.json
    workspace/
    tmp/
```

The process receives this employee's home, a private `HERMES_HOME` and an allowlisted environment. Its working directory is `workspace/`. The service keeps a per-conversation ACP session binding and a digest of the provider, model and endpoint. A route change starts a new session before any old transcript can be sent to the new route. Reusing another employee's or thread's session ID fails. A restarted worker can reload the same transcript and receive updated role instructions.

The Hermes database stores conversation content. The service database holds work records, reviews, role configuration and results. Local file permissions protect these directories from other ordinary OS accounts on POSIX. These files may contain sensitive business data. Use disk encryption and access-controlled backups. Keep matching service data and employee profiles together when backing up or restoring a stopped service. Closing a turn releases its worker process and retains its transcript. Clearing app caches does not erase service data.

## Protocol and authority

The [TS client](../electron/runtime/acpClient.ts) starts the trusted checkout's Python in isolated mode. The [launch shim](../electron/runtime/acpLauncher.ts) reads provider configuration through a private stdin preamble. The provider credential stays out of command arguments, worker environment variables and role instructions. Raw stderr is discarded. A separate [Codex broker](authentication.md#storage-and-verification) owns refresh state.

After the worker signals readiness, the client speaks newline-delimited JSON-RPC over stdio to the official Hermes ACP server and Python SDK. The client follows [initialization](https://agentclientprotocol.com/protocol/initialization), [session setup](https://agentclientprotocol.com/protocol/session-setup) and [prompt-turn](https://agentclientprotocol.com/protocol/prompt-turn) semantics.

1. `initialize` verifies ACP protocol 1, agent identity, version and session-loading capability.
2. `session/new` creates an isolated conversation. `session/load` restores an authorized conversation. The client discards history replay updates during loading.
3. `session/prompt` submits text with a fixed prefix so owner text such as `/model` cannot become a local CLI command. The client forwards current-session assistant text from `session/update`, suppresses reasoning and records provider-reported token totals when available.
4. An abort sends `session/cancel` during generation and closes stdin. A grace period bounds shutdown and a hung child is killed. The client waits for process closure before releasing its slot. A cancelled generation can still consume provider resources. It cannot undo an already completed external action.

### Token reporting

The adapter uses the final [ACP prompt usage](https://github.com/NousResearch/hermes-agent/blob/9259d1e5dacbaae8f6692d9e910c190e64f234a9/acp_adapter/server.py#L1659-L1672) from the worker serving that turn. An estimated context-window update cannot establish usage. Each worker starts with fresh counters, even when restoring a conversation. Hermes [includes cached tokens in prompt input](https://github.com/NousResearch/hermes-agent/blob/9259d1e5dacbaae8f6692d9e910c190e64f234a9/agent/usage_pricing.py#L31-L46). Add input and output for the total. A reported cache read is already part of input. The pinned server omits cache writes as a separate field. Missing telemetry can appear as zero, so the adapter omits a zero total, a zero cache counter or inconsistent breakdowns. It never forwards reasoning content. Check provider usage records for authoritative billing, including interrupted turns.

### Limits on actions

The stock [ACP session factory](https://github.com/NousResearch/hermes-agent/blob/9259d1e5dacbaae8f6692d9e910c190e64f234a9/acp_adapter/session.py#L558-L632) selects the broad `hermes-acp` toolset. The shim supplies the same Hermes `AIAgent` with an explicit empty toolset, checks the resulting schemas and callable names, and rejects fallback routes. It disables project context, shared memory, extra model discovery, request dumps and auto-generated titles. An additional Python audit hook limits subprocess creation and socket destinations. This is defense in depth for trusted dependencies. Running untrusted Python requires OS isolation beyond this adapter.

Only a validated [RunOrgs proposal](../electron/runtime/actions.ts) can enter the [coordinator](../electron/runtime/coordinator.ts). It checks capabilities and organization policy independently. A research request is one owner-approved HTTPS document read in the [managed browser](browser-environments.md). A draft requires review and has no send transport. Shell, raw filesystem access, external MCP servers, native unrestricted browser tools and arbitrary URLs remain unavailable to the model.

## Verify the implementation

Run the regular tests with `npm test`. For opt-in integration checks use Node 24 and a trusted checkout. The first command below starts real Hermes workers and substitutes a local streaming fixture for inference only.

```sh
export RUNORGS_TEST_HERMES="/absolute/path/to/hermes-agent"
npm test -- electron/runtime/acp.test.ts
```

For a complete live service test, have Chrome or Chromium installed and an Ollama model already available. The following command explicitly permits **one anonymous public read of [example.org](https://example.org/) per run**. The script restricts inference to IPv4 loopback and never approves or sends the draft.

```sh
export RUNORGS_TEST_OLLAMA="http://127.0.0.1:11434"
export RUNORGS_TEST_MODEL="qwen3:4b-instruct"
node scripts/hermes-poc.mjs --approve-example-org
```

[The proof script](../scripts/hermes-poc.mjs) bundles the production TypeScript modules into a fresh private directory under `qa/`. It creates three synthetic employees. The CEO must propose a real dependent assignment, the analyst must request the exact page, and the business development specialist must quote source text in a pending draft addressed to a reserved invalid domain. It checks the Chromium frame, owner takeover and release, closes and reopens the coordinator, compares persisted records, and asks the CEO to recall the original URL. The script exits with an error if the model does not complete these steps. The resulting `proof.json`, SQLite files and browser profiles stay local. Review or remove the specific test directory after the service has closed.

A successful macOS run used four ACP turns across three distinct Hermes sessions. The captured research became a local artifact and reached the specialist's prompt. The pending draft contained a sentence from that document. The CEO recovered the URL through the original session after restart. The coordinator reported zero active workers. This check restarts the service coordinator within Node. It does not drive Electron, sign into a hosted account or test mail delivery. Earlier runs exposed a Chromium startup interruption and a model that repeated an unsupported quote. Exact-source assertions and owner review remain important even with a valid action schema.
