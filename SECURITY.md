# Reporting a security problem

[Report a vulnerability privately on GitHub](https://github.com/Ryan-Rudd/RunOrgs/security/advisories/new). Choose **Report a vulnerability** from the repository's Security tab if you need to navigate there. Please keep the details out of public issues, pull requests and screenshots.

Tell us which commit or version you tested, the operating system, whether you used Electron or the browser preview, and what a user would have to do to trigger the issue. Describe the expected protection and what you observed. Use a new demo profile with invented data. Never include credentials, customer records, an exported workspace, a database, a real provider response or an unredacted diagnostic log.

During the preview, fixes target the latest code on `main`. There is no automatic updater. Check the repository for fixes and [back up your data](electron/README.md#local-storage-and-migrations) before rebuilding. We can coordinate a fix and disclosure with you in the private report.

## Where data goes

- Company data, attachments and recordings live in readable local storage. Exports are readable too. A workspace lock hides the interface. Use OS account controls and disk encryption to protect the files.
- Desktop provider checks contact the selected endpoint with the credentials you supply. Only test endpoints you trust. Enter credentials in the dedicated desktop fields and keep them out of chats, documents and environment files.
- The demo records approvals locally. Mail, payments, external computer sessions and employee inference are simulated. Unexpected transmission of company data, access across company boundaries or a bypass of a native permission check are all appropriate reasons to report privately.

See [native boundaries and credentials](electron/README.md) for implementation details.

## Execution threat model

Use the preview on a trusted, single-owner machine. Treat the OS account, local service, configured remote host, chosen Hermes checkout and Python environment as privileged. Use a separate OS account or machine for mutually untrusted workloads. Encrypt disks and backups.

| Boundary | Protection | Remaining exposure |
| --- | --- | --- |
| Desktop to service | Isolated preload, sender and schema checks, a private control token and local socket. Optional TLS requires client and server certificates. | Possession of local owner access or the remote client credentials grants control across companies on that host. There are no team roles or hardware-backed service identities. The lock screen does not pause jobs. |
| Worker to tools | A restricted ACP session disables general tools. RunOrgs checks proposals against current company scope, permissions and review versions. | An untrusted interpreter or installed plugin could act with local user privileges. Separate directories and an environment allowlist provide logical isolation only. |
| Worker to model | The selected route receives prompts, selected context and authorized content. Live API keys stay in service memory and are supplied to the trusted worker process. Codex login uses a separate Hermes home. | Provider retention, quota and billing rules apply. Token redaction and sensitive-text detection cannot guarantee removal of arbitrary secrets. Never paste credentials into notes, tasks, model IDs or endpoint paths. |
| Browser and documents | The employee reader checks public HTTPS destinations, makes an anonymous request and renders inert text. Owner control has an exclusive lease. No raw debugging TCP listener is exposed. | Content can be wrong or adversarial. Check quotations and destinations. Owner-operated Chrome may reach authenticated sites. An owner action can have immediate external effects. Treat browser profiles, frames and cookies as sensitive. |
| Durable state | Scoped keys, version checks, parameterized SQL, one-time immutable review snapshots and a pre-migration backup. Imported live companies start paused. | Both databases, event history, browser profiles, worker files and ordinary workspace exports can contain readable private data. A host administrator could change them. Activity is an operational record and cannot prove tamper resistance. |
| Availability | Capacity limits, attempt limits, cancellation, stop controls, timeouts and restart detection. | Stopping cannot retract a request already sent to a provider. During disconnection a remote service may run its last authorized configuration. Use the execution host to stop it directly if a command goes unacknowledged. |

Keep the service behind a private network. Restrict access to the control token and TLS files. Avoid sharing the execution root or reusing a browser profile across installations. For recovery, stop work, disconnect questionable providers, revoke access at their source and follow [recovery instructions](docs/troubleshooting.md). [Self-hosting](docs/self-hosting.md) covers credential rotation and listener configuration.

## Linux employee computers

The [desktop provider](docs/computers.md) trusts the owner, coordinator, host administrator and local Docker engine. Docker authority is effectively host administrator access. Keep it on a dedicated execution host. Do not give a guest the host socket, personal mounts or a privileged container. The standard provider shares a kernel. Keep hostile programs and real high-value credentials out of it. The optional Kata path requires independent isolation verification.

A stopped volume can retain browser cookies and document contents. Encrypt the host disk and protect [backups](docs/computer-storage.md). Revoking a Vault grant prevents future broker input but cannot invalidate existing sessions or recover shared copies. Private mode limits viewer access and caching. It cannot protect a password from the guest application receiving it. Revoke sessions at their source before offboarding.

The public reader checks exact approved URLs. Guest egress is disabled. Review office documents as untrusted input, including hidden or embedded data. A file grant can transfer complete document bytes. The owner controls access across the whole company. Keep raw execution records, desktop images, screenshots, private keys and unreviewed acceptance evidence out of public reports.

## Business data and local review

Workspace exports, downloaded app backups, reports, CSV files, unsent mail and calendar files can contain readable business data. Protect them like the original records. Keep API keys in the OS-backed Vault. Do not paste credentials into a founder brief, report, recorded example or kit. A credential revoked in RunOrgs may still need rotation at the provider.

Use [private owner transfers](docs/implementation/INTEGRATIONS.md) only with data you intend to disclose. Review every version before sharing. [Project invitations](docs/implementation/TEAM.md) grant access to the approved text and discussion. Keep the page on loopback, use a private browser profile and revoke access when work ends. Removing access cannot recall copied text. Do not forward this listener to a public interface. See the [worker boundaries](docs/implementation/RUNTIMES.md) before enabling fallback.
