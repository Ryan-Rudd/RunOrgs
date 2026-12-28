# Desktop and cloud roadmap

[Project home](../README.md) · [Run the desktop](README.md) · [Commercial use](licensing.md)

Today RunOrgs is a single-owner desktop simulation. Open a company, assign work, inspect a workbook and review draft messages. Close the app and the scheduler stops. That last step is a useful way to understand what a hosted version could offer.

## What a managed service could add

Imagine asking for a morning report, closing your laptop and returning to a finished draft with the receipts for every action. A paid **RunOrgs Cloud** could operate the workers and computers that make that possible. There is no hosted product, pricing or launch date today.

| Need | Open-source desktop today | Possible managed service |
| --- | --- | --- |
| Run work overnight | Local timer while the primary window is open | Hosted workers with retries, usage limits and cancellation |
| Inspect an employee computer | Simulated apps, shared cells and owner takeover | Isolated remote sessions with temporary access and teardown |
| Share decisions | One owner reviews requests and activity | Team accounts, reviewer roles and approval routing |
| Recover a workspace | Local SQLite, manual exports and backups | Managed backups, tested restores and retention controls |

The desktop code remains available under [Apache 2.0](../LICENSE). Other operators may offer hosting too. The proposed business is to charge for reliable operations, compute and support. The current local demo needs no subscription.

## What needs to work first

These are proposed engineering milestones. Each has an observable test.

1. **Run one real, read-only task.** An opt-in model adapter should identify the data it will send, respect a budget, record usage and stop on cancellation. Keep deterministic demo mode available for development and tests.
2. **Authorize an external action safely.** A trusted process should check the exact recipient, payload, company, expiry and current policy immediately before dispatch. Change a draft after approval and the original approval must fail. A retry must never deliver twice.
3. **Isolate a remote computer.** A worker should receive only its own company’s scoped credentials. The owner must be able to step in, disconnect and revoke access. Verify that the next session cannot read the previous one’s files.
4. **Prove recovery and portability.** Restore a backup into an isolated workspace, export the records and test a clean exit from hosting. Exercise a failed job, a worker restart and a revoked team member.

The [service contracts](../src/services.ts), [approval rules](../src/operations/policy.ts) and [computer provider](../src/computer/provider.ts) are useful starting points. [Propose a workflow](https://github.com/Ryan-Rudd/RunOrgs/issues/new?template=feature.yml) with the specific decision you would want to keep under human control.
