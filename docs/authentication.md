# Connect a model to RunOrgs

The desktop service runs Hermes locally. An external model provider can still receive the employee's instructions, messages and relevant context. Check the provider's terms, permissions and usage limits before enabling work. For a walkthrough that sends no prompts, choose demonstration mode.

## Prepare Hermes

The desktop checks for Hermes during setup. If prompted, choose **Download and install** or **Create and connect later**. The installer needs Git and network access. On macOS, approve Apple’s installation prompt if Git is missing. On supported platforms RunOrgs downloads and verifies a private copy of uv if needed. The installer fetches the [tested Hermes source revision](https://github.com/NousResearch/hermes-agent/commit/9259d1e5dacbaae8f6692d9e910c190e64f234a9) from GitHub, verifies its commit and tracked files, and runs `uv sync --frozen` with Python 3.11.15 and the ACP, Anthropic, CLI and MCP extras. The checkout, Python environment and uv storage live in a private installation directory under the daemon's data root.

RunOrgs tests Python imports, `hermes acp --check` and the authentication CLI before activating a managed installation. A failed or cancelled install leaves the previous selection in place. Retry starts in a new directory. To roll back to a previously verified compatible copy, choose its `runtimes/hermes-<revision>-<suffix>/source` directory. Keep its adjacent `home` directory with the interpreter. A failed upgrade to a different compatibility pin may also require reinstalling the previous RunOrgs build.

For an existing installation, select the repository containing `.git`, `uv.lock` and `venv`. [Hermes 0.17.0 declares support for Python 3.11–3.13](https://github.com/NousResearch/hermes-agent/blob/9259d1e5dacbaae8f6692d9e910c190e64f234a9/pyproject.toml). RunOrgs was tested on 3.11.15. A checkout with a project `.env` is rejected because Hermes loads that file as a fallback. Keep personal settings intact and install a managed copy if needed. Git checks cover tracked files. Only use trusted local environments, as installed packages and untracked files can contain executable code.

## Choose a model for one employee

Open an employee’s chat and click **Choose model** or the model name beside the message box. Connected models appear under their account names. Choose **Add connection** to set up another provider. Select **Verify and use model** on the first connection. After that, open the dropdown, pick a model and confirm with **Use model**. For supported ChatGPT and OpenAI API models, drag the slider to change reasoning effort or use the reset arrow for the provider default. Click the model name above the slider to browse alternatives. The chat bar shows the saved selection.

This choice applies to that employee’s direct, delegated and scheduled work. Other employees keep their settings. **Use company default** clears the employee override. An offline override stays offline until you reconnect it or remove it. If you reuse an inherited API key, the service keeps a separate copy in memory until restart. Changing the parent key does not update that copy.

## Choose a model for one company

1. Open a live company. Choose **Organization settings → Provider and model → Change** or **Change model** in a live chat’s menu. In **Settings → AI providers**, check that the company name is selected. **Shared default** controls the default for new companies and those that still inherit it.
2. Select a provider. Enter its key or endpoint if required. **Load models** requests the provider’s catalog through the execution service without sending any conversation or running inference. Search the list and select a model.
3. For example, choose **OpenAI** and select `gpt-6.3-astra` if available. The optional **Reasoning effort** control applies to this API model. [OpenAI lists five fixed levels](https://developers.openai.com/api/docs/models/gpt-6.3-astra), up to **Max**. Higher effort can increase usage and latency. **Provider default** leaves the effort unspecified. RunOrgs does not translate “Ultra” into a model or reasoning level.
4. Confirm the company name and choose **Verify and use model**. API and Ollama connections require the exact ID in the catalog. A catalog match cannot confirm chat compatibility, billing or successful inference. Sign-in through ChatGPT has a separate verification process below.
5. **Use shared default** removes this company’s override. If the shared connection is unavailable, connect it first or expect work to wait. An unavailable override stays separate even when a shared connection works.

[View the company model form](implementation/runtime/company-model.png) with a local test catalog before verification. The current model remains active until you save.

Finish or stop running work in the affected companies before switching. Existing model locks and local-only employee requirements still apply. A changed connection starts a fresh model session while the desktop keeps your chat history. Review previous actions before resubmitting queued requests or recreating schedules bound to an old connection. A schedule created before any model is selected binds on its first eligible run.

## OpenAI Codex

1. In **AI providers**, open **Shared default** if a company tab is selected, then choose **Sign in with ChatGPT**. All Codex connections on a service use the same login. A company can select **OpenAI Codex** to choose its own model using that login.
2. RunOrgs checks for an existing session when you open the picker, even before you save a model. If you see **ChatGPT connected**, open it and skip to step 5. You can also choose **Use existing Hermes connection** to check again. This checks the service's private Hermes profile. Your personal Hermes and Codex profiles remain separate.
3. For a new connection choose **Start device sign-in**. Use **Open verification page** to visit [OpenAI's device page](https://auth.openai.com/codex/device) in your browser. Enter only the code issued for your own request. Keep the code out of messages, screenshots and issue reports.
4. Return to the app. Hermes handles polling, token exchange, storage and refresh. The countdown follows the 15-minute polling window in the pinned release. **Cancel sign-in** stops the local login process.
5. After Hermes reports a connected account, select a model from the account catalog. Use **Refresh models** to retry if the list is unavailable. Confirm the employee scope and select **Verify and use model**. Successful sign-in alone does not establish access to a particular model.

If ChatGPT rejects a model list request with HTTP 401, RunOrgs asks Hermes to refresh the saved sign-in and retries once. If the second request is rejected, reconnect ChatGPT in **Shared default**.

The desktop broker uses [the pinned Hermes authentication commands](https://github.com/NousResearch/hermes-agent/blob/9259d1e5dacbaae8f6692d9e910c190e64f234a9/hermes_cli/auth_commands.py) for `hermes auth add openai-codex --label RunOrgs` and removal. It uses [Hermes status and refresh handling](https://github.com/NousResearch/hermes-agent/blob/9259d1e5dacbaae8f6692d9e910c190e64f234a9/hermes_cli/auth.py) to check the outcome. [Current Hermes documentation](https://hermesagent.com/docs/integrations/providers) describes an additional browser callback flow. This pinned CLI lacks the Codex `--browser` flag. If your account disables device login, choose a different permitted provider or wait for a compatible runtime update.

| Situation                         | Action                                                                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Expired code or cancelled sign-in | Start a new sign-in. If authorization finished at the same time, check the existing connection first.                         |
| Reauthentication required         | Disconnect the stale ChatGPT connection and authorize again.                                                                  |
| Usage limit reached               | Wait for the provider to reset the limit. RunOrgs does not switch to a billable fallback.                                     |
| Multiple accounts detected        | The broker refuses to choose or pool credentials. Resolve the extra entries in the isolated Hermes profile before continuing. |
| Unsupported model or account      | Check account eligibility and organization policy, then refresh the model list. A separately configured API key has its own billing.             |

**Disconnect ChatGPT** removes the single device credential from the RunOrgs Hermes profile and checks the result. This is a local removal. Use the provider's account controls if you also need to revoke remote access. Stop active jobs before disconnecting, as a running process may already have received an access token.

## API keys and local models

Live companies can use OpenAI API, Anthropic, Google Gemini, OpenRouter, Ollama or an OpenAI-compatible endpoint. Enter a key if needed, choose **Load models**, then select a model. A custom endpoint must use HTTPS or local loopback HTTP. Only use a server you trust with the prompts and key. Live API keys are held by the service in memory. Reconnect after a service restart. The desktop's separate catalog test checks model discovery and does not prove that inference works.

**Reuse current session key** is available only for the same provider and endpoint. Saving an override with the shared key gives that company its own in-memory copy. Rotating or removing the shared key leaves that copy in place until the company changes it or the service stops. Re-entered keys after a restart count as new connections for pending work. Model settings are separate from business integrations, browser logins and AWS credentials. This build does not issue per-employee subscriptions, enforce provider-side spending limits or export local OAuth to remote machines.

## Storage and verification

The broker uses `<service-data>/codex` for its private home and `<service-data>/codex/.hermes` for Hermes state. Hermes owns the auth file and may store readable credentials. Protect the OS account, disk and backups. Never copy that directory into a worker profile or attach it to a report.

The daemon serializes status, connection changes and credential resolution for each data root. It calls the [pinned provider resolver](https://github.com/NousResearch/hermes-agent/blob/9259d1e5dacbaae8f6692d9e910c190e64f234a9/hermes_cli/runtime_provider.py) and checks the expected Codex route. The authorized model client receives the access token over a private process pipe. Refresh credentials remain in Hermes. Private runtime directories isolate normal application state. They do not isolate hostile code running as the same OS user.

Run the fixture suite with `npm test -- electron/runtime/auth.test.ts electron/runtime/discovery.test.ts`. Set `RUNORGS_TEST_HERMES` to a trusted absolute checkout path to enable the optional CLI check. It uses temporary homes and an inert fixture to exercise the real credential pool, resolver and removal command. No account login, real refresh or paid inference is attempted. To confirm a live account, complete the device flow yourself and verify a permitted employee request against your provider's usage history.
