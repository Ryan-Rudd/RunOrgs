# Desktop and cloud roadmap

[Project home](../README.md) · [Run the desktop](README.md) · [Commercial use](licensing.md)

RunOrgs supports local employees and an optional self-hosted service. A team can run its own coordinator on an awake host. The proposed paid service would take responsibility for operating, protecting and recovering that infrastructure.

## What a managed service could add

Imagine asking for a morning report, closing your laptop and returning to a finished draft with the receipts for every action. A paid **RunOrgs Cloud** could operate the workers and computers that make that possible. There is no hosted product, pricing or launch date today.

| Need | Open-source desktop today | Possible managed service |
| --- | --- | --- |
| Run work overnight | Awake desktop in background mode or a separately operated coordinator | Managed workers, capacity planning and incident response |
| Inspect an employee computer | Private Chrome profiles and [persistent Linux desktops](computers.md) with owner takeover and approved public text | Managed remote desktops with temporary access and teardown |
| Share decisions | One owner reviews requests and activity | Team accounts, reviewer roles and approval routing |
| Recover a workspace | Local SQLite, exports, home snapshots and [encrypted volume backups](computer-storage.md) | Managed backups, tested restores and retention controls |

The desktop code remains available under [Apache 2.0](../LICENSE). Other operators may offer hosting too. The proposed business is to charge for reliable operations, compute and support. The current local demo needs no subscription.

## What needs to work first

These are proposed engineering milestones. Each has an observable test.

1. **Control cost across tenants.** Extend measured attempts and token counts to verified provider charges and reservations. Test a worker failure across a billing boundary.
2. **Authorize an external action safely.** A trusted process should check the exact recipient, payload, company, expiry and current policy immediately before dispatch. Change a draft after approval and the original approval must fail. A retry must never deliver twice.
3. **Isolate a remote computer.** A worker should receive only its own company’s scoped credentials. The owner must be able to step in, disconnect and revoke access. Verify that the next session cannot read the previous one’s files.
4. **Prove recovery and portability.** Restore a backup into an isolated workspace, export the records and test a clean exit from hosting. Exercise a failed job, a worker restart and a revoked team member.

The [service contracts](../src/services.ts), [approval rules](../src/operations/policy.ts) and [computer provider](../src/computer/provider.ts) are useful starting points. [Propose a workflow](https://github.com/Ryan-Rudd/RunOrgs/issues/new?template=feature.yml) with the specific decision you would want to keep under human control.

## Gates before a paid pilot

The source release includes [per-host reservations](implementation/FINANCE.md), [runtime policy](implementation/RUNTIMES.md), [private connector transfers](implementation/INTEGRATIONS.md) and [a loopback reviewer](implementation/TEAM.md). Reuse their execution contracts and retain a fully local path. The current desktop is a single-owner trust domain. Do not put untrusted tenants in one ledger or expose the local reviewer.

Before a managed trial, isolate tenant identities, encryption keys, compute, secrets, logs and backups. Test restore into a clean tenant and deletion with a retained audit receipt. Require tenant-aware authorization on every transport, pooled cost reservations before dispatch, duplicate-safe provider reconciliation and a verified export and exit path. Run load, incident and rollback exercises. No tenant service, payment collection or managed hosting was deployed.
