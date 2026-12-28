# How RunOrgs executes a task

The owner works in the original Electron desktop. A single service called `runorgsd` keeps work moving across company switches and while the window is hidden. Employees retain a private identity on disk. Starting a task allocates a Hermes process. The restricted browser and [persistent Linux computers](computers.md) are separate resources. A desktop assignment requests a guest only when a permitted operation requires it. Closing the managed desktop with **Quit** stops its service. A [standalone service](self-hosting.md) has its own lifetime.

```mermaid
flowchart LR
  UI["React desktop"] -->|narrow preload| Main["Electron main"]
  Main --> W[("workspace.sqlite")]
  Main -->|private socket or mutual TLS| Service["runorgsd"]
  Service --> L[("control.sqlite")]
  Service --> Planning["Scope, intent, methods and brief"]
  L -->|approved records| Planning
  Planning -->|ACP over stdio| Worker["Hermes worker"]
  Planning -->|local calculations or edits| Checks["Checks and version history"]
  Worker -->|draft| Checks
  Checks --> L
  Worker -->|explicit model| Provider["Ollama or configured provider"]
  Worker -->|proposal| Review["RunOrgs policy + approval"]
  Review -->|permitted local actions| Service
  Review -->|approved public read| Reader["Restricted HTTPS reader"]
  Reader --> Chrome["Isolated Chrome"]
  Chrome -->|JPEG frames| Service
  UI -. demo only .-> Demo["Local workflows"]
```

## Existing application and migration

- The React and Zustand workspace, Immer edits, Radix controls, company tabs, detached views, design system and [native persistence](../electron/README.md) remain in place. Browser preview uses a separate IndexedDB workspace. The [simulator](../src/simulation/scheduler.ts) skips live companies.
- Version 2 of the [desktop schema](../electron/migrations.ts) marks all v1 organizations as demonstrations. User-created companies keep their identities and histories. The seeded demo flag still identifies records reset by **Restore demo**. The repository creates a consistent SQLite backup with `VACUUM INTO` before updating a prior schema. A failed backup or migration prevents opening the upgraded workspace.
- The [service ledger](../electron/runtime/ledger.ts) has its own version, foreign keys, WAL, private directory and an exclusive process lock. It can reside on another machine. It keeps the enabled companies, role and permission projections, durable jobs, parent and dependency links, attempts, leases, approvals, schedules, session handles, provider metadata and ordered events. It never opens the desktop database. An export of one store cannot restore the other.
- The trusted main process sends the execution host an extract of live company settings, policies, duties, working hours, employee IDs, reporting structure and explicitly shared notes. Credentials, unrelated conversations, attachments, photos and Vault contents stay out of this projection. A remote execution host also receives submitted prompts and stores results. Operate one desktop workspace per service.
- Imports clear knowledge grants and put imported live companies on hold. Check the connected host, retained jobs, provider, schedules and all permissions before resuming. Matching IDs can reconnect retained service history. Use a fresh private execution directory to explore a copy. Never import untrusted data into a working profile.

## Intelligence on the execution host

[RunOrgs Intelligence](intelligence.md) runs inside the coordinator. Live settings and employee expertise travel with the company projection. Versioned records, retrieval history, assignments, assessments and website bytes stay in the service ledger. The desktop reads them through scoped requests. Back up both stores. An ordinary workspace export omits the service archive.

Before invoking Hermes the coordinator checks scope and compiles a brief. A local calculation, missing input or a supported edit can finish without a model. Review turns use separate sessions, suppress tool proposals and reject attempts to act. An approved research result can queue an analysis turn. The [website renderer](../electron/intelligence/site/) accepts a bounded copy schema, builds the HTML locally, exercises it in offline Chrome and submits the exact version for file review. Individual procedures cannot grant permissions.

## From chat to completion

1. The desktop flushes edits, validates the company and submits a UUID, employee, conversation and instructions. The service checks membership, holds and route readiness before persisting a job. Repeating the same request ID does not run it twice.
2. A deterministic timer checks due work every 500 ms. It handles one-time or fixed-interval schedules, skipped or single missed runs, employee wall-clock shifts, capacity, priorities and dependencies. It makes no model calls for idle employees. The service counts attempts per UTC day. The default is 100 attempts and one worker on hosts with up to 16 GiB of RAM, otherwise two. Change these under **Settings → Execution**. A daily attempt cap cannot enforce a dollar budget.
3. A transaction claims an eligible job and records an attempt. One employee runs one turn at a time. A 30-second lease is refreshed while active. A four-minute worker deadline and cancellation bound the attempt. Interrupted work becomes visible for inspection and manual retry, with up to four total attempts. An interrupted external request is never automatically replayed.
4. The [Hermes adapter](hermes.md) verifies the pinned checkout and starts a process with separate home, workspace and transcript storage. It speaks ACP 1 over stdio. A live turn can resume only the matching employee, company, conversation and provider route. Short-lived retrieval turns recheck note access and use an independent session. See [knowledge permissions](governance.md).
5. The service accepts ordinary text or validates one structured action against a closed schema. Supported operations include delegation to direct reports, local files, public document reads, unsent drafts and separately gated desktop actions. A second delegation can depend on the first. Only a bounded source excerpt is passed onward. Results derived from scoped notes cannot be forwarded automatically as dependency context. Model output has no direct command channel.
6. A review binds the proposal to the task, policy and one version. It expires after 24 hours. The service checks the current policy again at decision time and atomically consumes the request. A reader task fetches the approved document anonymously, renders escaped text in [Chrome](browser-environments.md) and records its source. Approving a draft saves a file. There is no mail transport.
7. The renderer polls the service cursor more quickly during active jobs. Streaming text is transient. The primary window materializes messages, tasks, events, notifications and artifacts using stable IDs. Other windows receive persisted edits and can display live status. A new service session requests a fresh snapshot.

## Trust and deployment

The [host](../electron/runtime/host.ts) checks the desktop caller, workspace lock and primary-window privilege. Only the host can select a trusted checkout or open the fixed device verification page. The [transport](../electron/runtime/transport.ts) sends one size-bounded request per connection and requires a per-service random control token. Standard operation uses a private Unix socket or Windows named pipe. Remote operation additionally requires mutual TLS 1.3. Remote installation, AWS setup and device login are disabled.

The service assumes one trusted owner and host. The account running it can read its files and control its workers. A malicious provider can return misleading text. Treat drafts, quotations and files as untrusted even if their actions were authorized. Review [security boundaries](../SECURITY.md), [compatibility](compatibility.md) and [verification results](execution-report.md) before using real business data.

## Business records and service decisions

[Implementation decisions](implementation/ARCHITECTURE-DECISIONS.md) describe the optional organization payloads, one task identity across views, isolated report sessions, owner-granted evidence and worker-independent reservations. The workspace holds app tables, procedures, finance entries and founder state. Control SQLite holds leases, model charges, Drive revisions, human review records and execution authority. The local review process receives no general remote token. [Project contracts](implementation/PROJECTS.md) and [runtime choices](implementation/RUNTIMES.md) describe the handoff.
