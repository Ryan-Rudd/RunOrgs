# Troubleshooting and recovery

Start in **Settings → Infrastructure**. Check the runtime and model separately. **Settings → Execution** shows whether the service responds, active workers, queued work and daily limits. Open the relevant task and company Activity for the last attempt. **Save diagnostics** exports basic system and service counters. Review even a redacted export before sharing it.

| Symptom | What to check |
| --- | --- |
| Only the demo is available | Use the desktop build. Browser preview has separate IndexedDB storage and cannot start workers. Existing demo companies stay in demo mode. Create a new live organization. |
| Offline service | For a standalone host, run `node dist-electron/runorgsd.cjs --health` as the service account with the same `RUNORGS_HOME`. Check that the private directory is writable, owned by that user and mode 0700 on Unix. Use a short absolute path. Check the server certificate hostname, CA, client key and control token on a remote setup. |
| An existing Hermes install is rejected | The source must match the [supported revision](compatibility.md) with a clean tracked tree and supported Python environment. Choose the repository directory. Keep local changes and personal credentials in your personal installation. Use **Install managed Hermes runtime** for a separate copy. Check Git, uv, disk space and firewall permissions. |
| The provider is connected but inference fails | Check the selected model ID, account permissions and quota. A model list is a discovery result. For Ollama use a model and server that support at least 64,000 tokens of context. Run `ollama ps` during inference. Stop and restart the dedicated server with sufficient context if necessary. |
| A device code expired | Start the [device flow](authentication.md) again from the primary desktop window. Never share the code. Check that the account is eligible. API keys must be re-entered after service restart. |
| A queued job has no worker | Inspect company and employee holds, working hours and time zone, dependency completion, service limits and model readiness. A disabled schedule after a model change needs explicit recreation. The next daily quota window starts at midnight UTC. |
| A worker stopped mid-task | Inspect Activity, Files and provider usage first. Use **Retry** for a failed or cancelled task when it is safe. A changed connection needs a new submission. Approval changes require a fresh proposal. An earlier model request may already have been billed. |
| An action was refused | Review the exact request, employee permissions, manager relationship and company rules. If the model supplied invalid JSON, narrow the assignment to one supported action. Read the source before using generated quotations. |
| No browser stream | Verify Chrome availability on the execution host, employee browser permission and current capacity. Close a separate headed session before an employee read. Choose **Return control** in another viewer or wait for its lease to expire. Private sites, redirects and authenticated reads can fail by design. |
| Schedules stop with the laptop | Local workers need an awake host. Closing to background keeps the app open. Explicit Quit stops a desktop-managed service. Use [self-hosting](self-hosting.md) for a separate lifetime. |
| An AWS check failed | Read [AWS setup](aws.md). Check the chosen CLI profile, region and session expiry. No worker depends on AWS for local execution. |

## Back up and restore

1. Pause organizations and inspect active requests. Quit the desktop. Stop any standalone daemon or user service. Confirm no profile is still in use.
2. Copy the **whole desktop user data directory** shown in Storage, plus the entire execution directory if separate. Include SQLite sidecars. The execution root contains control credentials, organization data, approvals, browser profiles and isolated Hermes homes. Encrypt backups and restrict file permissions. A workspace export is readable and omits the execution database.
3. On upgrade the desktop keeps a versioned SQLite copy before migrating an older schema. For rollback restore a matched pre-upgrade backup and app version to a separate private location. Avoid running a restored scheduler alongside the original. Do not downgrade by editing the SQLite version.
4. Start with network access restricted and companies paused. Check identities, files, pending approvals and schedules. Reconnect authorized providers, rotate control tokens if the host changed and resume deliberately. Managed Python environments may require reinstalling on a different machine.

## Uninstall

- Pause work and remove recurring schedules. Stop browsers. Disconnect provider accounts and revoke any external credentials at the issuing provider. Check [AWS teardown](aws.md) if you independently deployed resources.
- Quit RunOrgs. Unregister only user services you installed using [the self-hosting instructions](self-hosting.md). Stop any Compose project you deployed. Retain the volume until its backup is verified.
- Remove the app bundle. If you also intend to erase data, first identify the exact desktop profile and execution root. The usual macOS profile is `~/Library/Application Support/RunOrgs`. The standalone default is `~/.runorgs`. The managed runtime resides under the execution root. Remove only dedicated RunOrgs directories after backing up. Keep personal Hermes installations, Ollama models shared with other apps and ordinary Chrome profiles intact. Browser preview data can be cleared separately for its origin.
- Removing a company or resetting the desktop leaves retained execution records on the host. Revoking a grant blocks future retrieval. It cannot withdraw earlier transcripts, backups, files or data already sent to a provider.
