# RunOrgs engineering report

**2026-12-28 · Local source preview · Apache 2.0**

RunOrgs can now take a founder through a reviewed operating plan, assign work to employees, assemble reports for a board decision, run an internal CRM, teach a narrowly supported computer procedure and explain recorded costs. These paths share a company, existing employee IDs and the normal task and approval system. A single desktop owner controls live execution. Selected text reports can be reviewed by other people on the same computer.

[Seven-day rehearsal](CHALLENGE.md) · [Acceptance A–K](VERIFICATION.md) · [Competitive evidence](COMPETITIVE-PARITY.md) · [Benchmark results](BENCHMARKS.md) · [Open work](CHECKLIST.md)

## Findings that affect a release decision

- **Keep an owner in the loop.** A genuine nested delegation reached the intended analyst and both stale authorization tests prevented execution. The analyst's claim about competitors exceeded the evidence. The coordinator marked the response for owner review. The [detailed trace](DELEGATION.md) includes three live attempts.
- **Keep the existing prompt default.** With the same local model, strict passes on the new 28-task panel were 16 for base, 17 for simple employee instructions and 12 for full compilation. An independent additional panel favored the existing compiler over a proposed concise variant, 13 to 12 out of 16. The experiment remains disabled. A model judge is not a human reviewer. No competitor received an equivalent run.
- **Treat generated business outputs as drafts.** The [dental rehearsal](CHALLENGE.md) recorded zero customers, zero outreach and zero purchases. It used supplied public facts and scripted owner decisions. The [roofing page](WEBSITE.md) rendered and saved a request locally. The [profit diagnosis](FINANCE-REPORT.md) reconciled the full $17,800 decline on fictional records.
- **Do not use the local build as a public release.** Local signing verification passed for an ad hoc Apple silicon package. The project has no verified public installers, hosted multi-tenant boundary or billing service.

## What changed

The [architecture notes](ARCHITECTURE-DECISIONS.md) describe optional validated payloads for applications, procedures, finance and founder data. The existing SQLite workspace, organization tabs, SVG identities, hierarchical roster, demo, private browser and Linux home lifecycle, approval checks, restricted tool proposals, conversation filtering and separate execution host remain in use. The worker ledger owns report dependencies, leases and budget attempts. The renderer exposes one Business entry with eight sections.

| Capability | Status | Verification or remaining work |
|---|---|---|
| Founder idea extraction, four milestones, draft assignments, editable hiring and local kits | Implemented and verified | [Founder](FOUNDER.md) and [interview](../media/business/interview.png). Twelve built-in manifests. A reviewed plan alone starts no model call. |
| Native operational briefing, objective relationships, task links, calendar, board and scoped record search | Implemented and verified | [Projects](PROJECTS.md), [live submissions](../media/business/reports.png) and [sourced answers](../media/business/ask.png). Nine question families plus search. |
| Automatic expert judgment, professionally reliable output and general company reasoning | Partially implemented | [Bench](BENCHMARKS.md), [scoped learning](LEARNING.md) and [website verification](WEBSITE.md). No guarantee of accuracy or complete coverage. |
| Two employee workers, policy inheritance, model locks and deliberate local switching | Implemented and verified | [Runtime comparison](RUNTIMES.md). Both returned actual receipts. Both failed the alphabetical sorting quality assertion. |
| Arbitrary CLI, HTTP and third-party employee adapters | Not implemented | Vendor compatibility was investigated. No transparent access to personal accounts. |
| Nested and independent delegation, ordered reports, authorized review and recorded decisions | Implemented and verified | [Graph and permission checks](DELEGATION.md). An action approval is distinct from accepting its result. |
| General multi-user workspace, departmental chat, autonomous managerial acceptance and full replay | Partially implemented | Existing conversations, role-limited handoffs and [local comments](TEAM.md) cover part of this scope. No hosted workgroup management. |
| Persistent guest workflows, teaching, approved replay, shadow runs and scheduled Writer tasks | Implemented and verified | [Teaching](AUTOMATION.md) and [recurrence](RELIABILITY.md). Supported operations only. No unconstrained observation of private typing. |
| Universal application access and long-running event orchestration | Partially implemented | Typed workflows and a bounded event pump need the desktop for local events. The daemon can run approved schedules independently. |
| Public GitHub read and reviewed local document, calendar and mail transfers | Implemented and verified | [Integrations](INTEGRATIONS.md). Native confirmation was exercised with fixtures. An unsent draft remains local. |
| Vercel project names and Stripe restricted test balance | Implemented but requires live configuration | Fixture transports and access controls tested. No authenticated third-party account used. |
| Additional SaaS write connectors, public webhooks and transaction delivery | Not implemented | Requires provider-specific idempotency, review and reconciliation. |
| CRM, quote-to-invoice records, imports, grants, backup and restore | Implemented and verified | [Native app proof](APPS.md). Employees can receive approved extracts. Autonomous app writes remain unavailable. |
| Model reservations, strict holds, owner journal, margin attribution, scenario and outcome views | Implemented and verified | [Finance](FINANCE.md), [case D](FINANCE-REPORT.md) and [scenario UI](../media/business/scenarios.png). Single-host model bounds and manual USD data. |
| Real cost and invoice matching across hosted providers | Blocked by external dependency | No trusted provider maximum, billed usage receipts or connected accounts. |
| Local report-based invitations, comments, version pinning and revocation | Implemented and verified | [Reviewer and observer](TEAM.md), [reviewer view](../media/business/reviewer.png). Two automated browser contexts. |
| Remote mobile management, production identity and customer-facing marketplace | Not implemented | A responsive local page and declarative kit imports do not provide these services. |
| First-run checks, native Electron development build and authenticated daemon | Implemented and verified | [Setup](INSTALL.md) and [service](../self-hosting.md). Local worker, crash recovery and loopback mutual TLS. |
| Signed public distribution and real customer operations | Blocked by external dependency | Requires publisher identity, platform tests, approved customer access and commercial evidence. |
| Managed cloud infrastructure, fleet billing and backups | Not implemented | [Roadmap](../cloud.md). No hosting resources provisioned. |

## Verification summary

The final regression pass completed lint and the TypeScript, Vite and Electron builds. **1,447 Vitest checks passed**, one opt-in live quality test was skipped by that command, **29 Playwright tests passed** and **26 doctor and benchmark checks passed**. The separately enabled [live comparison](RUNTIMES.md) exposed the sorting failures. The controlled delegation quality assertion also failed as described above. Vite still warns about a large JavaScript chunk.

The local daemon started in 106 ms at 92.4 MiB RSS on the last verification. It recovered from a crash, validated a scheduled Hermes task over TLS, rejected missing or invalid credentials and rotated the test token. The [load measurements](RELIABILITY.md) are separate coordinator trials using test workers. They establish neither simultaneous active desktops at roster scale nor multiday uptime.

## Comparison and continuation

The [Paperclip](../competitive-research/paperclip.md) and [OpenCompany](../competitive-research/opencompany.md) audits trace version, license, architecture, evidence and independently exercised subsets. The [77-capability baseline](../competitive-research/capability-matrix.md) and [post-implementation assessment](COMPETITIVE-PARITY.md) identify stronger incumbent coverage, intentional exclusions and [what owners can verify here](DIFFERENTIATION.md). No unsupported superiority claim or matched comparator score is made.

[Verification commands](VERIFICATION.md) · [Dependencies and gaps](BLOCKERS.md) · [Priority order](NEXT-STEPS.md) · [Implementation plan](MASTER-PLAN.md)
