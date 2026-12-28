# Run employee computers on a Linux server

Run one native `runorgsd` service on a dedicated Linux machine. The owner uses Electron through an SSH tunnel and mutual TLS. The service schedules work, starts host-side Hermes workers and controls a local Docker Engine. Each employee desktop uses a private Linux home volume. This guide covers self-hosting. Windows guests, macOS guests and managed cloud provisioning are unavailable.

**Trust boundary.** The [system unit](../infra/computer/systemd/runorgs-computers.service) runs as a non-login user. Its supplementary [Docker group grants root-equivalent access](https://docs.docker.com/engine/install/linux-postinstall/). The coordinator and its host-side child processes must be trusted. Use a dedicated machine or VM with encrypted disks and one administrative trust domain. Keep the Docker socket on the host. Never pass it to a guest or the [coordinator-only Compose service](self-hosting.md#run-with-docker-compose). Do not expose either the daemon API or Docker API publicly.

Ordinary containers share the host kernel. Restrict them to trusted workloads. Guests have no external network. Model calls and policy-approved reads depend on the execution host's network. A private browser profile does not grant Internet access. Consult the [provider comparison](computer-options.md) before using sensitive data or untrusted applications.

## Install on a dedicated host

Use a systemd Linux distribution such as Debian 12 or Ubuntu 24.04 with Git, CA certificates, Node 24 at `/usr/bin/node`, npm, [uv](https://docs.astral.sh/uv/getting-started/installation/) on the system PATH and [Docker Engine](https://docs.docker.com/engine/install/) with `docker.service`, the `docker` group and `/run/docker.sock`. Check for enough free space for the image, each home, full snapshot copies and backups. Reserve headroom for host services, worker processes and any local model.

From a reviewed checkout pinned to the same revision as the client, build as an ordinary user. The Docker command below targets the local daemon explicitly. Use a trusted build host and record the resulting image ID. Package updates can change it.

```sh
npm ci --ignore-scripts
npm run desktop
sudo docker --host unix:///run/docker.sock build --pull -t runorgs-computer:1 infra/computer
sudo docker --host unix:///run/docker.sock image inspect --format '{{.Id}}' runorgs-computer:1
sudo sh infra/computer/systemd/install.sh --install
sudo -u runorgs env -i HOME=/var/lib/runorgs PATH=/usr/local/bin:/usr/bin:/bin /opt/runorgs/prepare-hermes.sh
```

The [installer](../infra/computer/systemd/install.sh) creates the account and private directories, installs the coordinator, license files, preflight and unit, and verifies the unit. It leaves startup to the operator. To inspect the payload without root or service registration, run `sh infra/computer/systemd/install.sh --stage /tmp/new-runorgs-tree` with an unused directory name. The separate [Hermes bootstrap](../infra/computer/systemd/prepare-hermes.sh) fetches the [pinned checkout](compatibility.md), creates a locked Python 3.11.15 environment and checks ACP. Keep this account free of personal credentials and login profiles.

### Optional Kata isolation

Configure [Kata Containers for Docker](https://github.com/kata-containers/kata-containers/blob/main/docs/how-to/how-to-use-kata-with-docker.md) on a compatible KVM host. Review the [runtime limitations](https://github.com/kata-containers/kata-containers/blob/main/docs/Limitations.md). Before enabling the service, run `sudo systemctl edit runorgs-computers.service` and supply this drop-in.

```ini
[Service]
Environment=RUNORGS_DOCKER_RUNTIME=io.containerd.kata.v2
```

The other supported name is `kata-runtime` for a registered alias. [Preflight](../infra/computer/systemd/check-host.sh) boots a temporary, disconnected container with the selected runtime and prints its kernel release. A failed runtime check blocks startup. Omitting the setting selects Docker's default runtime.

**Before allowing sensitive work**, manually inspect the daemon and shim configuration to confirm the alias points to the intended Kata installation. Start two disposable desktops with synthetic data, inspect each container's `HostConfig.Runtime`, and verify distinct guest kernels and corresponding VM processes on the host using the installed hypervisor's diagnostics. The name and `uname` output alone cannot prove isolation. Verify persistent mounts, network restrictions, limits, restore and shutdown under that runtime. Reject sensitive work if verification fails. Review host-side tools and backup helpers separately because a systemd drop-in only configures service processes.

## Pair the owner

Use a dedicated private PKI. Issue a server certificate with `localhost` in the DNS subject alternative names and server authentication usage, and a separate client certificate with client authentication usage. Keep signing keys offline. Install the server chain, private key and trusted client CA as root-owned files under `/etc/runorgs/tls`. The [systemd credential mechanism](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html#LoadCredential=) supplies them to the service at startup. Use absolute paths to your issued files.

```sh
sudo install -m 0600 /secure/path/server.crt /etc/runorgs/tls/server.crt
sudo install -m 0600 /secure/path/server.key /etc/runorgs/tls/server.key
sudo install -m 0600 /secure/path/client-ca.crt /etc/runorgs/tls/client-ca.crt
sudo systemctl enable --now runorgs-computers.service
sudo systemctl status runorgs-computers.service
sudo -u runorgs env RUNORGS_HOME=/var/lib/runorgs/execution /usr/bin/node /opt/runorgs/runorgsd.cjs --health
```

Use an authenticated private transfer to place a copy of `/var/lib/runorgs/execution/control.token` on the owner's machine. Treat the token as owner access. Never display it in a terminal or put it in a URL. Keep the token, client key, client chain and trusted server CA under `~/.config/runorgs`, directory mode 0700 and files 0600. Verify the host's SSH identity and keep the following tunnel open in a separate terminal while using Electron.

```sh
ssh -N -o ExitOnForwardFailure=yes -L localhost:18437:127.0.0.1:8437 operator@server.example
```

On the owner's machine, quit existing copies and use a built desktop checkout with its own dependencies.

```sh
export RUNORGS_REMOTE_HOST=localhost RUNORGS_REMOTE_PORT=18437
export RUNORGS_CLIENT_CERT="$HOME/.config/runorgs/client.crt"
export RUNORGS_CLIENT_KEY="$HOME/.config/runorgs/client.key"
export RUNORGS_CLIENT_CA="$HOME/.config/runorgs/server-ca.crt"
export RUNORGS_REMOTE_TOKEN_FILE="$HOME/.config/runorgs/control.token"
npm start
```

Confirm remote health and the intended workspace before syncing. Use a single owner workspace per coordinator. The client synchronizes enabled companies. Select an inference provider reachable from the **server** and send a harmless test assignment. Wake a test computer, make an edit and verify it after a stop and restart. For revocation, follow the [certificate and control-token rotation procedure](self-hosting.md#pair-a-remote-desktop-client).

## Operate and recover

- **Background execution.** The service starts at boot. Closing Electron or the tunnel leaves eligible server jobs running while the host and provider remain available. Owner input pauses on lease expiry. Reconnect for approvals, review and returning control. Re-enter memory-only provider keys after service restart. Check for stranded work before retrying external actions.
- **Capacity.** Start with one active computer and one worker. Check real workload demand before increasing limits. The [ten-desktop measurement](computer-benchmarks.md) used fractional CPU settings directly through the provider. The current app accepts whole CPU counts. That stress test excludes model inference.
- **Diagnostics.** Review `sudo journalctl -u runorgs-computers.service -n 100` privately. Check Docker, image ID, file ownership, certificate expiry and host time. Inspect the startup check before using `sudo systemctl reset-failed runorgs-computers.service` and `sudo systemctl start runorgs-computers.service`. A healthy local socket establishes coordinator availability only.
- **Maintenance.** Pause dispatch, save work, stop desktops and run `sudo systemctl stop runorgs-computers.service`. Confirm no remaining active desktops with `sudo docker ps --filter label=runorgs.desktop`. Back up the entire private execution directory including SQLite sidecars, [employee home volumes](computer-storage.md), snapshot volumes and the separate Electron workspace and vault. Preserve volume names, ownership and labels. Encrypt backups and verify restoration on an isolated, offline host.
- **Updates.** Preserve the current bundle, image ID and tag, Hermes revision, service configuration and matching backups. Rebuild from the reviewed revision and repeat installation with the service stopped. Prepare Hermes again if needed. A mismatched existing checkout requires deliberate replacement. Restore failed updates as a consistent set. Keep the original scheduler stopped throughout recovery. Start the unit, verify health, files and paused jobs, then resume dispatch. Avoid volume pruning.

## Validation scope

Disposable Debian containers passed installer staging, ShellCheck, `systemd-analyze verify` and authenticated health against a real unprivileged Linux Node process. Tests also rejected an existing staging tree, missing TLS credentials and an incorrect bootstrap user. The [standalone test](../scripts/test-daemon.mjs) passed on macOS with temporary certificates, TLS 1.3, rejected peers, token rotation and crash recovery. Live systemd startup, host-specific Hermes installation, cross-machine pairing and Kata isolation still require verification on the intended server.
