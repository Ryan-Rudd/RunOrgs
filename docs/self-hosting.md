# Self-host the RunOrgs coordinator

**Running employee computers?** Follow the [dedicated Linux host guide](computer-host.md). The controller-only container does not provide an employee desktop engine. Keep Docker sockets out of guests.


Use one `runorgsd` process per workspace. The coordinator owns execution identities, scheduled jobs, attempts, approvals and event history. Electron remains the management client. It retains the desktop workspace, including conversations and files. Back up both stores.

Choose **one** execution host for each company. Pause work and check pending actions on the old host before changing hosts. The SQLite ledger supports a single coordinator. There is no distributed lock, replicated database, automatic failover or migration between independent hosts. Work depends on an awake host, a configured provider and available capacity. Closing a laptop that runs the coordinator interrupts progress.

## Run in the foreground

Use Node 24 and a dedicated, unprivileged OS account. Run these commands in a trusted checkout.

```sh
npm ci
npm run desktop
node dist-electron/runorgsd.cjs
```

In another terminal under the same account, run `node dist-electron/runorgsd.cjs --health`. Use Ctrl+C to stop foreground operation. Use the [Hermes and provider setup guide](authentication.md) before assigning real work.

**Point the desktop at the same private directory.** A standalone daemon defaults to `~/.runorgs`. The desktop normally manages its own coordinator under the app's user data directory in `execution`. For a local standalone service or a login service, start it first, verify health, quit any existing desktop copy, then launch Electron with the matching directory. For a fresh desktop build on macOS or Linux, use the following commands.

```sh
npm run build
RUNORGS_HOME="$HOME/.runorgs" npm start
```

In PowerShell, set `$env:RUNORGS_HOME = Join-Path $HOME ".runorgs"` before `npm start`. If a company already has a desktop-managed history, choose its existing execution directory on both sides. Never connect multiple independent desktop profiles to one service. The client synchronizes its enabled company list to the coordinator.

| Setting                                                          | Meaning                                                                                                                                 |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `RUNORGS_HOME`                                                   | Private absolute state directory. The native default is `~/.runorgs`. Keep the path short for Unix sockets.                             |
| `RUNORGS_HERMES_CHECKOUT`                                        | Trusted absolute checkout containing the pinned source and its `venv`.                                                                  |
| `RUNORGS_TLS_CERT`, `RUNORGS_TLS_KEY`, `RUNORGS_TLS_CA`          | Server certificate chain, server private key and CA that authenticates clients, as PEM file paths. Omit the entire group for local IPC. |
| `RUNORGS_TLS_HOST`, `RUNORGS_TLS_PORT`                           | Native TLS listener defaults to `127.0.0.1` on port `8437` when enabled.                                                                |
| `RUNORGS_REMOTE_HOST`, `RUNORGS_REMOTE_PORT`                     | Server name and port used by the desktop client.                                                                                        |
| `RUNORGS_CLIENT_CERT`, `RUNORGS_CLIENT_KEY`, `RUNORGS_CLIENT_CA` | Client certificate chain, client private key and CA that authenticates the server, as PEM file paths on the desktop.                    |
| `RUNORGS_REMOTE_TOKEN_FILE`                                      | Private, local copy of the server's `control.token` used in addition to mutual TLS.                                                     |

The state directory contains `control.sqlite`, employee profiles and a persistent control token. Unix clients use `control.sock`. Treat the token as owner access. Keep provider credentials, runtime state, TLS materials and backups outside the repository. Restrict directories to the coordinator account and encrypt the storage and backups.

## Run with Docker Compose

The [Compose file](../compose.yaml) starts one unprivileged service with a read-only root filesystem. The [image](../Dockerfile) uses Node 24. The local health check runs every 30 seconds. A [named volume](https://docs.docker.com/engine/storage/volumes/) persists the state directory at `/var/lib/runorgs`. The default service publishes **no ports**. It is useful for local diagnostics. Use the TLS overlay below for a desktop client outside the container.

```sh
docker compose config --quiet
docker compose up --build --detach --wait
docker compose ps
docker compose exec -T runorgsd node runorgsd.cjs --health
```

The default `core` image contains the coordinator only. For Hermes execution, set the following before building and keep it set for subsequent Compose commands.

```sh
export RUNORGS_IMAGE_TARGET=hermes
docker compose up --build --detach --wait
```

That target fetches the [pinned Hermes 0.17.0 source](https://github.com/NousResearch/hermes-agent/commit/9259d1e5dacbaae8f6692d9e910c190e64f234a9), verifies the revision, and uses [uv 0.13.14](https://github.com/astral-sh/uv/releases/tag/0.13.14) with Python 3.11.15, the frozen lockfile and the same ACP, Anthropic, CLI and MCP extras as the native installer. It runs an ACP check during the build. Review dependencies and pin trusted image digests for distribution following the [uv image guidance](https://docs.astral.sh/uv/guides/integration/docker/). Build-time network access is required.

Neither image includes Chrome, a GPU model, AWS CLI or a virtual desktop. Use a native host for browser work. Do not mount the Docker socket, use privileged containers, copy personal login profiles or disable a browser sandbox. The Docker restart policy applies after explicit startup and stops restarting a manually stopped service.

## Pair a remote desktop client

The example keeps the server behind an SSH tunnel. Use a dedicated private CA and a different certificate and key pair for the client and server. Have your certificate administrator issue a server certificate covering the name used by the client. In this example the name is `localhost` with a dedicated server CA. Issue the client certificate for client authentication. Keep CA signing keys off both hosts. Use a separate CA or trust boundary for each independent installation.

**On a native server**, set the three server certificate paths, leave the listener on loopback and run the coordinator.

```sh
export RUNORGS_TLS_CERT="$HOME/.config/runorgs/tls/server.crt"
export RUNORGS_TLS_KEY="$HOME/.config/runorgs/tls/server.key"
export RUNORGS_TLS_CA="$HOME/.config/runorgs/tls/client-ca.crt"
node dist-electron/runorgsd.cjs
```

**For Compose**, use the [TLS overlay](../infra/services/compose.tls.yaml) instead. Create the three server files above in a dedicated host directory, readable only as required by the container account (UID 1000 in the standard Node image). Check UID mapping for rootless Docker. Only those three files are mounted read-only. Use Docker Engine 28 or newer and firewall the host. [Docker documents a loopback publication caveat in older engines](https://docs.docker.com/engine/network/port-publishing/).

```sh
export RUNORGS_IMAGE_TARGET=hermes
export RUNORGS_TLS_DIR="$HOME/.config/runorgs/tls"
export COMPOSE_FILE="compose.yaml:infra/services/compose.tls.yaml"
docker compose config --quiet
docker compose up --build --detach --wait
docker compose port runorgsd 8437
```

Expect `127.0.0.1:8437` on the host. The listener accepts traffic on container interfaces inside the bridge. Keep untrusted containers off that network. Do not expose the port publicly. Keep the same Compose project name, files and settings for maintenance.

**Enroll the client.** Transfer a copy of `control.token` using a trusted, authenticated file transfer. Never print the token, paste it into chat or embed it in a URL. For Compose, export it into a new private directory on the server first.

```sh
umask 077
pairing="$(mktemp -d)"
docker compose cp runorgsd:/var/lib/runorgs/control.token "$pairing/control.token"
chmod 600 "$pairing/control.token"
```

Transfer only this file to the intended owner. Remove the temporary copy after transfer. On the desktop keep the token and client key readable only by the account running Electron. Verify the server's SSH host identity before opening the tunnel in a separate terminal.

```sh
ssh -N -o ExitOnForwardFailure=yes -L localhost:18437:127.0.0.1:8437 operator@server.example
```

Build the desktop with `npm run build` on the client, quit running copies, then launch it from the configured shell.

```sh
export RUNORGS_REMOTE_HOST=localhost
export RUNORGS_REMOTE_PORT=18437
export RUNORGS_CLIENT_CERT="$HOME/.config/runorgs/client.crt"
export RUNORGS_CLIENT_KEY="$HOME/.config/runorgs/client.key"
export RUNORGS_CLIENT_CA="$HOME/.config/runorgs/server-ca.crt"
export RUNORGS_REMOTE_TOKEN_FILE="$HOME/.config/runorgs/control.token"
npm start
```

Verify remote health and the target workspace before submitting work. Keep the tunnel open while managing the service. The remote coordinator can retain queued work while the client is disconnected. The remote interface blocks Hermes installation, checkout selection, OpenAI Codex sign-in and AWS management. Set up Hermes on the server first.

Provider configuration applies on the execution host. A loopback Ollama URL in Docker points inside that container. Use an allowed HTTPS model endpoint reachable from that host, or run the coordinator natively alongside Ollama. API keys held in memory require reconnection after a restart. Never copy a personal OAuth cache to a server.

**Revoke access** by stopping the service, retiring the compromised certificate and replacing the trusted client CA if needed. Move the old token out of the state directory under secure custody, restart to generate a new one and pair permitted clients again. This rotates access for all clients sharing the token. It cannot selectively revoke one device by token.

## Optional login services

Use these templates only if you want the coordinator to start at login. They do not register anything during app installation. Stop other coordinators for this workspace first. Keep the compiled file on a private, persistent path and replace it while stopped when upgrading. Check user service policies on managed machines.

**Linux and macOS** can stage a standalone bundle from the repository root.

```sh
install -d -m 700 "$HOME/.local/share/runorgs"
install -m 600 dist-electron/runorgsd.cjs "$HOME/.local/share/runorgs/runorgsd.cjs"
```

On Linux, check that the [user unit](../infra/services/runorgsd.service) points to your Node 24 binary before enabling it. The [systemd service restart policy](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html) handles failures.

```sh
install -d "$HOME/.config/systemd/user"
install -m 600 infra/services/runorgsd.service "$HOME/.config/systemd/user/runorgsd.service"
systemctl --user daemon-reload
systemctl --user enable --now runorgsd.service
systemctl --user status runorgsd.service
```

To uninstall, run `systemctl --user disable --now runorgsd.service`, remove the installed unit and run `systemctl --user daemon-reload`. User sessions may end at logout according to local policy.

On macOS, customize the [LaunchAgent](../infra/services/com.runorgs.runorgsd.plist) as the logged-in user. [Apple describes the login and logout lifecycle](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/CreatingLaunchdJobs.html).

```sh
install -d "$HOME/Library/LaunchAgents"
plist="$HOME/Library/LaunchAgents/com.runorgs.runorgsd.plist"
install -m 600 infra/services/com.runorgs.runorgsd.plist "$plist"
plutil -replace ProgramArguments.0 -string "$(command -v node)" "$plist"
plutil -replace ProgramArguments.1 -string "$HOME/.local/share/runorgs/runorgsd.cjs" "$plist"
plutil -lint "$plist"
launchctl bootstrap "gui/$(id -u)" "$plist"
```

To uninstall, run `launchctl bootout "gui/$(id -u)/com.runorgs.runorgsd"` and remove the installed plist.

On **Windows**, run PowerShell as the intended owner. The [task template](../infra/services/runorgsd.task.ps1) returns a definition using the [interactive, limited principal](https://learn.microsoft.com/en-us/powershell/module/scheduledtasks/new-scheduledtaskprincipal). Registration is explicit. Keep the checkout at a stable path.

```powershell
$task = & .\infra\services\runorgsd.task.ps1 -BundlePath .\dist-electron\runorgsd.cjs
Register-ScheduledTask -TaskName "RunOrgs" -InputObject $task
Start-ScheduledTask -TaskName "RunOrgs"
Get-ScheduledTaskInfo -TaskName "RunOrgs"
```

To uninstall, stop active work, run `Stop-ScheduledTask -TaskName "RunOrgs"`, then `Unregister-ScheduledTask -TaskName "RunOrgs"`. The task requires a signed-in user and local Task Scheduler permissions.

## Back up, restore and upgrade

1. Pause dispatch. Resolve critical approvals and wait for active workers to exit. Export the desktop workspace separately. Stop the service before copying any SQLite files.
2. For a native installation, back up all of `RUNORGS_HOME`, including any SQLite sidecar files. For Compose, use the following commands on the server. Store archives outside the checkout on protected encrypted storage.

```sh
docker compose stop runorgsd
umask 077
backup="$(mktemp -d)"
docker compose run --rm --no-deps -T --entrypoint tar runorgsd -C /var/lib/runorgs -cf - . > "$backup/state.tar"
tar -tf "$backup/state.tar" > /dev/null
```

3. Verify the archive and move it to protected backup storage. It can contain readable business data, access tokens and authentication state. Keep private TLS keys in separately managed storage.
4. Test recovery into an **empty**, offline state directory or a new Compose project with a fresh volume. For example, use `docker compose -p runorgs-restore run --rm --no-deps -T --entrypoint tar runorgsd -C /var/lib/runorgs --no-same-owner -xf - < "$backup/state.tar"` with a trusted archive. Keep the original coordinator stopped during recovery. Do not start a duplicate scheduler against copied work.
5. On startup the [execution ledger](../electron/runtime/ledger.ts) initializes or upgrades its schema inside a transaction. A newer unsupported schema stops startup. Keep the previous bundle or image and its matching backup together. Restore both to roll back. Recheck health, model configuration, pending approvals and interrupted jobs before resuming.

For Compose, `docker compose down` removes the running service and keeps the named state volume. Avoid `--volumes` unless you intend to erase the stored state. On a native host, uninstall the login service before removing the standalone bundle. Preserve the state directory until a verified backup exists.

## Troubleshooting and validation

- **Health fails** — Check the selected data directory, file ownership, socket path length and whether an existing coordinator owns the workspace. For Compose, inspect `docker compose ps` and review logs privately.
- **TLS fails** — Check the tunnel, server name, time, certificate chains, file permissions and token copy. Keep peer verification enabled.
- **Worker unavailable** — Verify the image target, pinned checkout, host-side model reachability and provider connection. A healthy coordinator alone does not establish inference access.
- **Recovery after a crash** — Inspect interrupted jobs before retrying. An external operation may have completed before its acknowledgement arrived.

Run `npm run desktop` followed by `node scripts/test-daemon.mjs` on a Unix host with OpenSSL 3. The test uses a private temporary directory, disposable certificates and loopback only. It checks authenticated health, socket permissions, a competing startup, crash recovery, event replay, local-only operations, rejected peers and token rotation. It does not use a provider account.

The standalone test passed on macOS using real Node processes and TLS 1.3 on loopback. Both Compose configurations and the LaunchAgent property list passed static validation. The container build, cross-machine deployment, OS startup registration and backup restoration still require verification in the target environment.

## Worker and business workspace boundaries

Rebuild the desktop and daemon from the same revision. Protect and restore the service directory independently of workspace exports. Strict [model limits](implementation/FINANCE.md) belong to one execution host. They do not coordinate multiple ledgers. A scheduled responsibility can run through the daemon without Electron. The [local event pump](implementation/AUTOMATION.md) needs an unlocked primary workspace. The [review page](implementation/TEAM.md) remains loopback only. Do not forward its port or share the service secret with reviewers.

The [verification log](implementation/VERIFICATION.md) includes a local mutually authenticated TLS test, crash recovery and a scheduled Hermes task after restart. It does not establish cross-host failover or hosted multitenancy.
