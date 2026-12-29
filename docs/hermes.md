# Local employees in RunOrgs

A live assignment starts an installed Hermes Agent process. It uses a local Ollama model for text only. The practice company never starts Hermes. RunOrgs keeps the lead records, prices, review decisions and approved documents.

## Start a real assignment

1. Install [Hermes Agent](https://github.com/NousResearch/hermes-agent) and [Ollama](https://ollama.com/download) on this computer. Use a trusted, clean Hermes installation. The desktop looks for the standard Hermes Python environment under your home directory.
2. In Ollama, install an instruction model with at least 64,000 tokens of advertised context. The tested model is [Llama 3.2 1B](https://ollama.com/library/llama3.2:1b). In a terminal, the equivalent is `ollama pull llama3.2:1b`. Review the model license before downloading. The app never pulls a model during discovery.
3. Start or connect a real company. Open the local model picker, choose the installed model and run the connection check. It asks Hermes for one short synthetic response. The check sends no company records.
4. Select an employee and describe the work. A plain question with no selected leads produces a text reply. For an app task, choose the relevant Linux mode under **Work in**. A proposal assignment produces one draft per selected lead. Inspect every draft against the source before approving it.

A tiny model may add claims, omit details or misunderstand an instruction. A successful connection proves that a text response came back. It does not establish that a proposal is accurate. A generated document gives the employee no permission to deliver it.

## What runs

- The service accepts only `127.0.0.1:11434`. Discovery reads Ollama's local tags and model details, excluding remote entries, embeddings and models below the installed Hermes context minimum. The selected name must be present when work starts. No remote model fallback is configured. The [runtime context](https://docs.ollama.com/faq) can be smaller than the model's advertised limit.
- An existing Ollama server takes precedence. If it is absent and a local model cache exists, RunOrgs can start an installed Ollama binary on loopback with its cloud features disabled. It checks `~/.runorgs/ollama/.ollama/models` first, then `~/.ollama/models`. Quit stops only the server started by this process. If an independently launched Ollama uses a different cache, run the model check against that server.
- RunOrgs looks for Python in `~/.hermes/hermes-agent/venv`, `~/.hermes/hermes-agent/.venv`, `~/.local/share/uv/tools/hermes-agent` and `~/.runorgs/hermes`. A trusted operator can set `RUNORGS_HERMES_PYTHON` to an absolute path to the interpreter that imports `run_agent.AIAgent`. Never accept an executable path from a company record, chat or import.
- Each attempt has its own working directory, profile, environment, temporary files and session IDs under the company's workers folder. The worker receives an employee name, responsibility, instructions, active memory, the owner's instruction, and the current customer's name and brief. The worker omits common pricing and margin clauses from the owner’s proposal prompt. Standard Net payment windows and numeric offer expirations stay in the original brief under View sources. Check terms and dates before approving and add them in the draft editor when required. Use the assignment’s margin control for enforcement. During proposal generation, structured costs, prices, sources, email fields and other customers’ rows stay in the service. A separate pricing review receives the saved proposal, brief, cost, price and policy result for the single authorized lead. The evidence label remains in the owner view. Unsupported quotations and numeric references are filtered before the scope note is shown. A missing note still requires manual scope review. Any sensitive text embedded directly in a brief or instruction is still part of the prompt.
- Prompts travel over standard input. Output is parsed as bounded result events. Work shows the final text, app steps and reviewed actions. The worker requests no tools, rejects unexpected tool access and declines fallback providers. It ignores ambient memory and project context. A Python audit hook denies shell launches, non-Ollama socket connections and reads of personal credential files. No personal model key or browser session is copied.
- These controls separate employee state under one OS user. They cannot contain a compromised interpreter, plugin, local model server or privileged process. Use a trusted machine. [Employee computers](computers.md) show the actual employee application window. The trusted reader can fetch a requested public HTTPS source and pass bounded excerpts to Hermes. It can ask the model to select a related link from an allowed list. Hermes has no general web session, command shell, paid provider or external send tool.

**Team → employee → Usage → Compare models** tests an installed compatible local model and saves an employee override. The employee can also follow the company default. Active attempts keep the selected model. New attempts, including a retry, resolve the current selection. Routines pause for review after a model change. A restored company needs a new connection. Up to three employees can run at a time, with one active attempt per employee. Local inference can still serialize when the machine is busy.

## Linux applications

The [Linux desktop](linux.md) adds a trusted controller. It checks the employee, assignment type and computer permissions before dispatch. For a goal, local Hermes can choose from the visible controls offered by the app. For explicit steps, quote the labels and values in **Instructions**, one step per line. RunOrgs resolves them against the current view. The model has no direct keyboard, network or browser session.

**Control Text Editor** and **Control Calculator** operate real Linux applications. The controller limits input to the intended foreground window and reads the result back. [Try the exact steps](linux.md#work-inside-a-linux-app). A simple **Write a document** or **Calculate** assignment still uses the shorter, single-purpose path.

### Signed-in work

Keep passwords and verification codes in the private browser. Choose the narrowest workflow in [Linux desktop](linux.md#sign-in).

- **Firefox** under private control uses the owner’s profile. Only a passage you deliberately share and attach becomes source material for an employee.
- **Read account page** uses a dedicated read-only profile and a fixed address. Hermes receives a text excerpt from the approved server-rendered page. Scripts and further browsing are blocked.
- **Use signed-in website** requires its own interactive sign-in and an explicit grant to one employee for one site. Local Hermes can receive visible text and control labels. The employee can take up to 12 steps, including checks. [See setup and the draft example](linux.md#use-a-signed-in-website).

The [website policy](../desktop/service/websitePolicy.mjs) checks the action separately from the model’s suggestion. **Handle routine steps automatically** is preselected when you deliberately grant interactive access to an active employee in an active company. Existing reviewed grants stay reviewed. Supported links, navigation buttons and tabs can run without a prompt. Automatic field entries need literal values in quotes in your instruction. A draft save requires your explicit instruction and a preceding automatic text entry on that page. A suggestion from the model or page cannot authorize a save.

With **Review every step**, or when a supported step needs review, the [review service](../desktop/service/interaction.mjs) binds a two-minute decision to that attempt, employee, company and grant. **Allow this step** permits only the displayed action. You can review several quoted form entries together. **Decline step** ends the assignment. A changed page can stop the remaining entries. Earlier edits may already be visible to the site.

Use **Change website access** on the idle Linux desktop to switch modes without signing in again. **Return and continue** preserves the selected mode. **Return and stay paused** disables automatic actions until you explicitly re-enable them after reactivation.

Use only a trusted site and a dedicated account with minimal permissions. Site scripts can change data on page load. See the [network limits](linux.md#operator-notes) for static asset exceptions. Employee controls exclude sign-in, financial transactions, sending and publishing. If the outcome is unclear, check the account before creating a new assignment. RunOrgs blocks replay after dispatch.

## Limits and recovery

One attempt accepts up to 25 distinct leads. Each prompt including guidance and active memory must fit 12,000 UTF-8 bytes. The worker requests up to 512 output tokens per response. A malformed answer gets one corrective turn with the same model, a new session and the same output checks. Only rejected entries are retried. Cancellation, tool violations, service errors and timeouts stop work without a rewrite. The worker has two minutes per response and 15 minutes per assignment, including corrections. Stop terminates the worker and waits for process exit. The model server may briefly finish work already accepted. An incomplete set never publishes as complete. Review the failed attempt before starting a new one.

RunOrgs removes the private attempt folder after exit. A crash or failed cleanup can leave temporary files in the workers folder. Durable records, active notes and outputs live in the service store. A restarted attempt gets fresh model context. A paused or unavailable employee cannot begin another job until the service permits it.

## Repeat the checks

Run `node --test tests/hermes.test.mjs` for isolated validation tests. Run `node tests/hermes-live.mjs` to exercise an installed local model using five fictional customers, a second employee and cancellation. Override the test model with `RUNORGS_TEST_MODEL` if needed. Neither command creates a live business or contacts a real customer.

The local integration was exercised on Apple silicon with Node 24.7.0, Python 3.11.15, Hermes commit [9259d1e](https://github.com/NousResearch/hermes-agent/tree/9259d1e5dacbaae8f6692d9e910c190e64f234a9), Ollama 0.24.0 and `llama3.2:1b`. The installed Hermes version rejected a 32,768-token model before inference. Windows and native Linux clients remain unverified. The Linux guest was exercised on Apple silicon.
