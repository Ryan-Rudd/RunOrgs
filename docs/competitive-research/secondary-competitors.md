# Secondary competitors and execution infrastructure

Reviewed 28 December 2026 UTC. This is a public-source technical review. No competitor was installed, signed into, benchmarked or given business data. A linked source file establishes a mechanism in that tree. Documentation describes vendor-supported behavior. Issue reports suggest tests and do not establish defect prevalence or the behavior of a later release.

For repositories, the release links below are the latest stable releases returned by GitHub during review. An explicitly named branch can move independently of its release. For services, the references identify public releases, distribution channels and accessible API versions. Deployed builds, private server code, databases, incident rates, isolation strength and customer-specific entitlements remain unverified. A missing observation is an unknown.

## What matters to a business owner

| Owner question | Evidence to compare | RunOrgs acceptance criterion |
| --- | --- | --- |
| Will the weekly report still run if I close my laptop? | Claude separates cloud work from computer access. Power Automate queues work for a machine group. | Show the execution host, online requirement, next due time, missed-run behavior and actual last report. |
| Can a manager trust the work is done? | OpenClaw has a team preset. CrewAI offers managerial delegation. | Resolve every child to a reviewed result, explicit exception or cancellation before accepting the parent. |
| Will approving twice cause two purchases? | Manus identifies confirmations by event. LangGraph resumes by replaying a node. | Bind decisions to the action and version. Persist an operation ID, record external receipts and reconcile an uncertain outcome before retry. |
| How many computers will I pay for? | Orgo distinguishes machine capacity from account access. UiPath allocates runtimes to machine templates. | Separately count identities, workers, computer leases, active machines, model usage and spend. Reject over-budget work before allocation. |
| Can I see what happened without exposing a private session? | Perplexity offers enterprise activity logs. AgentOS supports roles. | Record scoped evidence of who triggered, approved, executed and reviewed each action. Keep credentials and private transcript contents out of routine audit views. |

These are criteria for evaluation. Local inference, an agent team, a desktop or a scheduler alone offer little basis for an exclusive product claim.

## End-user agents

### OpenClaw

[Release v2026.12.21](https://github.com/openclaw/openclaw/releases/tag/v2026.12.21) · [MIT](https://github.com/openclaw/openclaw/blob/v2026.12.21/LICENSE)

The [gateway routing guide](https://docs.openclaw.ai/concepts/multi-agent) describes per-agent workspaces, state and channel bindings. Its team preset routes a coordinator to research, writing and review roles. The documented preset stops delegation at those helpers. A workspace defines a default directory. Stronger isolation requires sandbox controls. [Automations](https://docs.openclaw.ai/automation/cron-jobs) cover schedules and event triggers. The [cron service](https://github.com/openclaw/openclaw/blob/v2026.12.21/src/cron/service.ts) exposes guarded updates and reauthorization. Test changing a schedule and revoking a worker while a job waits. Recheck authority at dispatch.

### Manus

[Manus 2.0](https://manus.im/en/blog/introducing-manus-2-0) · [API v2](https://open.manus.im/docs/v2/task-lifecycle) · [Service terms](https://manus.im/terms)

Automations can start from a schedule or events such as mail, calendar and Slack changes. API tasks run asynchronously. Poll the message stream for status or receive [lifecycle webhooks](https://open.manus.im/docs/v2/webhooks-overview). A stop notification can mean a question is pending. A confirmation targets the waiting event ID, distinct from a tool action ID. [My Computer](https://manus.im/blog/manus-my-computer-desktop) extends cloud work to a local terminal with one-time or standing approvals. Preserve separate task, attempt, action and approval IDs. A waiting task needs an owner and a route to resume.

### Claude Cowork

[September 16 rollout](https://claude.com/changelog/cowork-and-chat-are-one-claude) · [Current plan and rollout distinctions](https://support.claude.com/en/articles/16761823-claude-cowork-and-chat-are-one-claude) · [Commercial terms](https://www.anthropic.com/legal/commercial-terms)

Cowork and chat share a conversation on accounts with the unified experience enabled. [Recurring tasks](https://support.claude.com/en/articles/13854387-schedule-recurring-tasks-in-claude-cowork) use connectors and account files. Eligible schedules migrate to the cloud. The [safety guide](https://support.claude.com/en/articles/13364135-use-claude-cowork-safely) describes temporary cloud sessions, a desktop bridge and broader computer access than a folder grant. A disconnected desktop blocks access to local resources. An owner needs to see which files may leave the machine, the scope of computer control and which steps can continue offline.

### Perplexity Computer

[Release history](https://www.perplexity.ai/changelog) · [Teammates and local compute](https://www.perplexity.ai/changelog/teammates-fully-local-computer-on-mac-and-voice-mode) · [Service terms](https://www.perplexity.ai/en-GB/hub/legal/terms-of-service)

[Computer](https://www.perplexity.ai/help-center/en/articles/13837784-what-is-computer) combines research, deliverable creation, connectors and scheduled work. [Personal Computer](https://www.perplexity.ai/help-center/en/articles/14659663-what-is-personal-computer) supports local models on selected hardware, including full local and hybrid execution on supported Macs. [Enterprise controls](https://www.perplexity.ai/help-center/en/articles/13901210-computer-for-enterprise) cover available connectors, credits and activity logs for eligible organizations. Show the actual model route per attempt and require authorization before crossing from local to hosted processing.

## Orchestration and operating environments

### CrewAI

[Release 1.15.56](https://github.com/crewAIInc/crewAI/releases/tag/1.15.56) · [MIT](https://github.com/crewAIInc/crewAI/blob/1.15.56/LICENSE)

[Processes](https://docs.crewai.com/en/concepts/processes) support sequential execution and hierarchical delegation through a manager model or manager agent. [Flows](https://docs.crewai.com/en/concepts/flows) orchestrate stateful event handlers, with SQLite as the default persistence backend when persistence is enabled. The [SQLite implementation on main](https://github.com/crewAIInc/crewAI/blob/main/lib/crewai/src/crewai/flow/persistence/sqlite.py) stores flow state for later lookup. Keep a separate record of external operations and the manager's decision. Test restore with multiple revisions of the same assignment.

### LangGraph

[Python release 1.3.6](https://github.com/langchain-ai/langgraph/releases/tag/1.3.6) · [MIT](https://github.com/langchain-ai/langgraph/blob/1.3.6/LICENSE)

[Execution types](https://github.com/langchain-ai/langgraph/blob/1.3.6/libs/langgraph/langgraph/types.py) expose synchronous, asynchronous and exit-time durability. [Interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts) require a checkpoint store and a stable thread ID for resumption. Resuming re-enters the interrupted node from its beginning. Move irreversible work behind approval and make replay safe. Include a test where one sibling has completed before another requests input.

### OpenAI Agents SDK

[Python release v0.30.0](https://github.com/openai/openai-agents-python/releases/tag/v0.30.0) · [MIT](https://github.com/openai/openai-agents-python/blob/v0.30.0/LICENSE)

The [approval loop](https://openai.github.io/openai-agents-python/human_in_the_loop/) suspends selected tool calls. The application obtains a [RunState](https://github.com/openai/openai-agents-python/blob/v0.30.0/src/agents/run_state.py), applies approval or rejection and resumes with the original top-level agent. [Sessions](https://openai.github.io/openai-agents-python/sessions/) handle conversation history. Treat a session, an interrupted run and a durable decision as separate records. Validate that a restored decision still applies to the same employee, organization, arguments and policy revision. This assessment covers the Python SDK. Provider API access and model charges have separate terms.

### n8n

[Release 3.7.6](https://github.com/n8n-io/n8n/releases/tag/n8n@3.7.6) · [Sustainable Use License and enterprise exclusions](https://github.com/n8n-io/n8n/blob/n8n@3.7.6/LICENSE.md)

In [queue mode](https://docs.n8n.io/hosting/scaling/queue-mode/), the main process receives triggers, a Redis queue carries execution IDs, workers read and write database state, and completion signals go back through Redis. The [scaling service on master](https://github.com/n8n-io/n8n/blob/master/packages/cli/src/scaling/scaling.service.ts) illustrates worker coordination. Test queue wait, worker loss and result visibility separately. The source license limits use and reserves specified content under enterprise terms. Keep the scheduler and any future hosted workflow editor independently implemented. No n8n code or UI was imported.

### Agno AgentOS

[Release v3.3.6](https://github.com/agno-agi/agno/releases/tag/v3.3.6) · [Apache-2.0](https://github.com/agno-agi/agno/blob/v3.3.6/LICENSE)

[AgentOS](https://docs.agno.com/agent-os/introduction) exposes agent services with authentication, roles and channels such as Slack. Its [application lifecycle](https://github.com/agno-agi/agno/blob/v3.3.6/libs/agno/agno/os/app.py) uses FastAPI and manages service startup and shutdown. Separate local employee execution from optional network access. Test access revocation at the service boundary even when a client keeps a stale view.

### Hermes Agent

[Upstream release v1.1.1](https://github.com/NousResearch/hermes-agent/releases/tag/v1.1.1) · [MIT](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/LICENSE)

The upstream [cron scheduler](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/cron/scheduler.py) describes gateway ticks and a file lock to prevent overlapping schedulers. RunOrgs uses a [separate pinned checkout](../../docs/licensing.md#optional-execution-software). No upgrade was made here. Use one scheduling authority for an assignment, derive stable occurrence IDs and test multiple service starts. An exclusive timer lock alone gives no proof that an external operation committed exactly once.

## Computers and unattended automation

### Microsoft Power Automate

[Desktop release table](https://learn.microsoft.com/power-platform/released-versions/power-automate-desktop) · [User and capacity licensing](https://learn.microsoft.com/en-us/power-platform/admin/power-automate-licensing/types)

The latest desktop entry observed was 2611, installer build 2.74.191.26302, dated November 10. A cloud flow can start an [unattended desktop flow](https://learn.microsoft.com/en-us/power-automate/desktop-flows/run-unattended-desktop-flows) via a Windows remote desktop session. Windows 10/11 user sessions, including locked ones, can block this. [Machine groups](https://learn.microsoft.com/en-us/power-automate/desktop-flows/manage-machine-groups) queue work until capacity is available. Maintenance can leave queued jobs subject to timeout. Surface an occupied machine and a timed-out queue separately from a model failure.

### UiPath

[Orchestrator Automation Cloud December releases](https://docs.uipath.com/orchestrator/automation-cloud/latest/release-notes/december-2026) · [Unattended runtime allocation](https://docs.uipath.com/orchestrator/automation-cloud/latest/user-guide/how-is-unattended-automation-performed)

The release log includes a December 23 entry and general availability of access policies earlier in the month. An unattended runtime consumes licensed tenant capacity assigned to a machine template. [Time triggers](https://docs.uipath.com/orchestrator/automation-cloud/latest/user-guide/time-triggers) carry their own time zone and calendar constraints. [Job management](https://docs.uipath.com/orchestrator/automation-cloud/latest/user-guide/managing-jobs) can request a graceful stop and escalate to a forced termination. Test a missed due time, schedule edits and a hung process. Retain an uncertain-result state when termination interrupts an external operation.

### Orgo

[Platform changelog](https://www.orgo.ai/changelog/orgo-ai) · [Service terms](https://www.orgo.ai/terms) · [Python SDK 0.0.47, MIT as listed by publisher](https://pypi.org/project/orgo/)

The platform log showed a November 10 entry. The SDK package has its own release cycle. [Orgo's architecture guide](https://docs.orgo.ai/introduction) describes Linux and Windows virtual machines with separate disks, desktop, browser and terminal, reachable by HTTP and VNC. The [capacity API](https://docs.orgo.ai/api-reference/account/capacity) uses an account-wide key. Workspace credentials cannot read that account resource. Keep capacity purchases and account limits under operator authority. Test disposal, state restoration and per-employee access separately. A Linux container and a VM have different isolation boundaries.

### Browser Use

[Release 1.0.12](https://github.com/browser-use/browser-use/releases/tag/1.0.12) · [MIT](https://github.com/browser-use/browser-use/blob/1.0.12/LICENSE)

The [pinned README](https://github.com/browser-use/browser-use/blob/1.0.12/README.md) describes a persistent Python interpreter and Chrome DevTools Protocol. Its [agent service](https://github.com/browser-use/browser-use/blob/1.0.12/browser_use/agent/service.py) includes cancellation handling and screenshot-based judging. Prefer narrowly scoped browser operations, controlled navigation and an independent read-back of the business result. A visual match alone cannot establish that a payment or delivery succeeded.

### OpenHands Agent Canvas

[Release v1.60.0](https://github.com/OpenHands/OpenHands/releases/tag/v1.60.0) · [Repository root MIT](https://github.com/OpenHands/OpenHands/blob/v1.60.0/LICENSE)

The [current project overview on main](https://github.com/OpenHands/OpenHands/blob/main/README.md) describes agents speaking Agent Client Protocol. [Backend documentation](https://docs.openhands.dev/openhands/usage/agent-canvas/backends) distinguishes local, self-hosted, remote and managed execution. The root license does not establish rights to separately offered products or connected agents. Expose an employee's runtime, host, workspace, available operations and health before assignment. Fail visibly when a required capability disappears.

## Failure reports worth testing

The following issues were read as reports. Open status can change, and a closed issue may reflect a design decision, a fix or an incomplete reproduction. None of these cases was independently reproduced against the linked release.

| Report and observed status | Regression scenario for RunOrgs |
| --- | --- |
| OpenClaw [delegation waiting #234491](https://github.com/openclaw/openclaw/issues/234491), in progress | Finish a parent's own command while a helper remains active. Require a resolved handoff. |
| OpenClaw [schedule edit #27996](https://github.com/openclaw/openclaw/issues/27996), closed | Edit the time zone just before dispatch. Reject jobs from the superseded schedule revision. |
| LangGraph [parallel interrupt #9106](https://github.com/langchain-ai/langgraph/issues/9106), closed | Resume one decision and count effects produced by completed siblings. |
| OpenAI Agents SDK [approval replay #5409](https://github.com/openai/openai-agents-python/issues/5409), closed | Terminate after an approved effect and before recording completion. Reconcile the existing receipt. |
| CrewAI [SQLite handles #7510](https://github.com/crewAIInc/crewAI/issues/7510), closed | Close the service and immediately reopen, migrate or remove a disposable state directory. |
| n8n [execution waiting #37792](https://github.com/n8n-io/n8n/issues/37792), closed | Remove a worker with a nonempty queue. Measure time to redispatch and oldest job age. |

## RunOrgs distribution boundary

The repository's [Apache-2.0 license](../../LICENSE), [contribution terms](../../CONTRIBUTING.md#contribution-terms) and [commercial distribution notes](../licensing.md) remain in place. See the [Apache text, particularly sections 4 and 6](https://www.apache.org/licenses/LICENSE-2.0). The comparisons above introduce no competitor code, models, brand assets or dependencies. Review each actual component and its transitive dependencies again before adoption. A permissive SDK license does not include a hosted service, provider account or model weights.

At the baseline checkout, `node scripts/third-party-notices.mjs --check` passed against [the notice inventory](../../THIRD_PARTY_NOTICES.txt). The [generator](../../scripts/third-party-notices.mjs) covered **288 versions**, including 283 distinct production package versions after exclusions and five runtime or build helpers. This counts package versions, not files shipped by the bundler.

| Production lockfile declaration | Versions |
| --- | ---: |
| MIT | 253 |
| ISC | 11 |
| BSD-3-Clause | 10 |
| Apache-2.0 | 3 |
| 0BSD, BlueOak-1.0.0, CC0-1.0, OFL-1.1 | 1 each |
| MIT or GPL-3.0-or-later, JSZip using the MIT option | 1 |
| MIT and Zlib, pako | 1 |

The inventory includes Inter's font license and separate icon notices. Check provider brand guidance before using marks. The inspected local runtime macOS bundle contained matching project, third-party, Electron and Chromium notices. Recheck each new release artifact. The npm comparison excludes optional native canvas packages outside the configured distribution. It does not cover a computer image, its OS and office applications, optional Hermes Python environment, external browser, model weights or hosted accounts. Inventory those independently before redistribution. This check establishes notice consistency for the reviewed desktop packaging scope only.
