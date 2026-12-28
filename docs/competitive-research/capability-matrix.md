# Competitive capability matrix

Observed 2026-12-28 · RunOrgs baseline `8f4b226` · [Current implementation](../implementation/COMPETITIVE-PARITY.md)

Read [the method](methodology.md) for the evidence scale. The links identify the basis for each finding. A source review can establish that code exists. A workflow test applies only within its recorded limits. [The full records](capabilities.json) include limitations, dependencies, implementation steps and acceptance criteria.

The three scores give owner value, implementation complexity and strategic importance on a 1–5 scale. Priority is a sequencing recommendation.

## Architecture

| Capability                 | Paperclip                                  | OpenCompany                                  | RunOrgs evidence                           | Baseline status | Scores | Priority |
| -------------------------- | ------------------------------------------ | -------------------------------------------- | ------------------------------------------ | --------------- | ------ | -------- |
| Desktop onboarding         | [documentation](paperclip.md#experience)   | [source](opencompany.md#architecture)        | [workflow-test](../execution-report.md)    | verified        | 5/3/5  | P0       |
| Durable state              | [source](paperclip.md#architecture)        | [source](opencompany.md#architecture)        | [partial](../architecture.md)              | partial         | 5/4/5  | P0       |
| Independent worker service | [source](paperclip.md#architecture)        | [source](opencompany.md#architecture)        | [partial](../self-hosting.md)              | partial         | 5/4/5  | P0       |
| Horizontal execution       | [partial](paperclip.md#architecture)       | [documentation](opencompany.md#architecture) | [not-found](../computer-implementation.md) | missing         | 3/5/4  | P2       |
| Managed deployment         | [documentation](paperclip.md#architecture) | [documentation](opencompany.md#architecture) | [not-found](../cloud.md)                   | missing         | 4/5/5  | P2       |
| Distribution and updates   | [documentation](paperclip.md#architecture) | [documentation](opencompany.md#architecture) | [partial](../execution-report.md)          | partial         | 4/4/4  | P1       |
| Independent distribution   | [source](paperclip.md#scope)               | [source](opencompany.md#scope)               | [source](../licensing.md)                  | implemented     | 5/2/5  | P0       |

## Agents

| Capability                | Paperclip                                  | OpenCompany                            | RunOrgs evidence                        | Baseline status | Scores | Priority |
| ------------------------- | ------------------------------------------ | -------------------------------------- | --------------------------------------- | --------------- | ------ | -------- |
| On-demand workers         | [source](paperclip.md#agents)              | [source](opencompany.md#execution)     | [workflow-test](../execution-report.md) | verified        | 5/3/5  | P0       |
| Execution adapters        | [source](paperclip.md#agents)              | [source](opencompany.md#execution)     | [partial](../compatibility.md)          | partial         | 5/5/5  | P1       |
| Session isolation         | [partial](paperclip.md#checks)             | [source](opencompany.md#organization)  | [partial](../execution-report.md)       | partial         | 5/3/5  | P0       |
| Provider and model choice | [documentation](paperclip.md#agents)       | [source](opencompany.md#execution)     | [partial](../intelligence-revision.md)  | partial         | 5/4/4  | P1       |
| Hiring and configuration  | [source](paperclip.md#organization)        | [source](opencompany.md#organization)  | [partial](../execution-report.md)       | partial         | 5/3/4  | P1       |
| Pause and offboarding     | [documentation](paperclip.md#organization) | [partial](opencompany.md#organization) | [partial](../computers.md)              | partial         | 5/4/4  | P0       |
| Tool capability discovery | [documentation](paperclip.md#business)     | [source](opencompany.md#organization)  | [partial](../governance.md)             | partial         | 5/4/5  | P0       |

## Organization

| Capability                | Paperclip                                  | OpenCompany                            | RunOrgs evidence                       | Baseline status | Scores | Priority |
| ------------------------- | ------------------------------------------ | -------------------------------------- | -------------------------------------- | --------------- | ------ | -------- |
| Reporting lines           | [documentation](paperclip.md#organization) | [source](opencompany.md#organization)  | [partial](../governance.md)            | partial         | 5/3/5  | P0       |
| Human collaborators       | [documentation](paperclip.md#organization) | [partial](opencompany.md#organization) | [not-found](../execution-report.md)    | missing         | 5/5/5  | P1       |
| Project teams             | [partial](paperclip.md#organization)       | [partial](opencompany.md#organization) | [not-found](../../src/model.ts)        | missing         | 3/3/4  | P2       |
| Objectives and outcomes   | [source](paperclip.md#execution)           | [unknown](opencompany.md#organization) | [partial](../intelligence-revision.md) | partial         | 5/4/5  | P1       |
| Projects and dependencies | [source](paperclip.md#execution)           | [partial](opencompany.md#execution)    | [partial](../execution-report.md)      | partial         | 5/4/5  | P1       |
| Team communication        | [experimental](paperclip.md#business)      | [source](opencompany.md#execution)     | [partial](../execution-report.md)      | partial         | 4/4/4  | P1       |

## Execution

| Capability             | Paperclip                                | OpenCompany                          | RunOrgs evidence                        | Baseline status | Scores | Priority |
| ---------------------- | ---------------------------------------- | ------------------------------------ | --------------------------------------- | --------------- | ------ | -------- |
| Dependent handoff      | [documentation](paperclip.md#execution)  | [source](opencompany.md#execution)   | [workflow-test](../execution-report.md) | verified        | 5/3/5  | P0       |
| Multi-level execution  | [documentation](paperclip.md#execution)  | [source](opencompany.md#execution)   | [partial](../execution-report.md)       | partial         | 5/5/5  | P1       |
| Manager review         | [documentation](paperclip.md#execution)  | [source](opencompany.md#execution)   | [partial](../intelligence-revision.md)  | partial         | 5/4/5  | P1       |
| Calendar and intervals | [documentation](paperclip.md#execution)  | [source](opencompany.md#execution)   | [partial](../execution-report.md)       | partial         | 5/3/5  | P0       |
| Event triggers         | [documentation](paperclip.md#execution)  | [source](opencompany.md#execution)   | [not-found](../governance.md)           | missing         | 5/4/5  | P0       |
| Retry and recovery     | [partial](paperclip.md#execution)        | [source](opencompany.md#execution)   | [partial](../execution-report.md)       | partial         | 5/5/5  | P0       |
| Activity and replay    | [documentation](paperclip.md#governance) | [partial](opencompany.md#governance) | [partial](../architecture.md)           | partial         | 4/3/5  | P1       |
| Workflow editor        | [partial](paperclip.md#execution)        | [source](opencompany.md#business)    | [not-found](../execution-report.md)     | missing         | 4/5/4  | P2       |
| Stalled work detection | [documentation](paperclip.md#execution)  | [source](opencompany.md#execution)   | [partial](../execution-report.md)       | partial         | 4/3/4  | P1       |

## Development

| Capability                | Paperclip                           | OpenCompany                                 | RunOrgs evidence                                      | Baseline status | Scores | Priority |
| ------------------------- | ----------------------------------- | ------------------------------------------- | ----------------------------------------------------- | --------------- | ------ | -------- |
| Skill authoring and tests | [source](paperclip.md#development)  | [partial](opencompany.md#development)       | [partial](../../electron/intelligence/memory.test.ts) | partial         | 5/4/5  | P1       |
| Demonstration learning    | [unknown](paperclip.md#development) | [unknown](opencompany.md#development)       | [not-found](../computer-implementation.md)            | missing         | 4/5/4  | P2       |
| Shadow execution          | [unknown](paperclip.md#development) | [unknown](opencompany.md#development)       | [not-found](../intelligence-revision.md)              | missing         | 4/4/4  | P2       |
| Scoped knowledge          | [partial](paperclip.md#agents)      | [source](opencompany.md#development)        | [workflow-test](../intelligence-revision.md)          | verified        | 5/4/5  | P0       |
| Professional examples     | [partial](paperclip.md#development) | [partial](opencompany.md#development)       | [partial](../intelligence-revision.md)                | partial         | 4/3/4  | P1       |
| Brief compilation         | [partial](paperclip.md#agents)      | [partial](opencompany.md#development)       | [partial](../runorgs-bench.md)                        | partial         | 5/3/5  | P1       |
| Evidence and usefulness   | [partial](paperclip.md#development) | [source](opencompany.md#development)        | [partial](../intelligence-quality.md)                 | partial         | 5/5/5  | P0       |
| Prompt experiments        | [partial](paperclip.md#development) | [unknown](opencompany.md#development)       | [partial](../intelligence-optimization.md)            | partial         | 4/4/4  | P2       |
| Coaching and corrections  | [source](paperclip.md#development)  | [documentation](opencompany.md#development) | [partial](../intelligence-revision.md)                | partial         | 4/3/5  | P1       |

## Business

| Capability                      | Paperclip                                  | OpenCompany                                | RunOrgs evidence                                      | Baseline status | Scores | Priority |
| ------------------------------- | ------------------------------------------ | ------------------------------------------ | ----------------------------------------------------- | --------------- | ------ | -------- |
| Persistent Linux home           | [partial](paperclip.md#business)           | [partial](opencompany.md#business)         | [workflow-test](../computers.md)                      | verified        | 5/5/5  | P0       |
| Live owner takeover             | [unknown](paperclip.md#business)           | [documentation](opencompany.md#business)   | [workflow-test](../computers.md)                      | verified        | 5/4/5  | P0       |
| Public web research             | [partial](paperclip.md#business)           | [documentation](opencompany.md#business)   | [workflow-test](../execution-report.md)               | verified        | 5/3/5  | P0       |
| Shared files and versions       | [source](paperclip.md#business)            | [partial](opencompany.md#business)         | [workflow-test](../computers.md)                      | verified        | 5/4/5  | P0       |
| Computer resource limits        | [partial](paperclip.md#architecture)       | [partial](opencompany.md#business)         | [partial](../computer-benchmarks.md)                  | partial         | 5/4/4  | P1       |
| Connector framework             | [documentation](paperclip.md#business)     | [source](opencompany.md#business)          | [not-found](../governance.md)                         | missing         | 5/5/5  | P0       |
| Mail, calendar and documents    | [partial](paperclip.md#business)           | [partial](opencompany.md#business)         | [not-found](../governance.md)                         | missing         | 5/5/5  | P0       |
| Repository and deployment tools | [partial](paperclip.md#business)           | [partial](opencompany.md#business)         | [not-found](../governance.md)                         | missing         | 4/4/5  | P0       |
| Payment operations              | [unknown](paperclip.md#business)           | [source](opencompany.md#business)          | [not-found](../governance.md)                         | missing         | 5/5/5  | P0       |
| Sales and marketing tools       | [documentation](paperclip.md#business)     | [source](opencompany.md#business)          | [partial](../execution-report.md)                     | partial         | 4/4/4  | P1       |
| Creative production             | [documentation](paperclip.md#business)     | [unknown](opencompany.md#business)         | [partial](../intelligence-revision.md)                | partial         | 4/4/4  | P1       |
| Website delivery                | [unknown](paperclip.md#business)           | [unknown](opencompany.md#business)         | [workflow-test](../intelligence-revision.md)          | verified        | 5/4/5  | P1       |
| Accounting and analytics tools  | [unknown](paperclip.md#business)           | [unknown](opencompany.md#business)         | [not-found](../governance.md)                         | missing         | 4/5/4  | P2       |
| Generated applications          | [experimental](paperclip.md#business)      | [partial](opencompany.md#business)         | [not-found](../intelligence-revision.md)              | missing         | 5/5/5  | P2       |
| Sales pipeline                  | [partial](paperclip.md#business)           | [unknown](opencompany.md#business)         | [not-found](../../src/model.ts)                       | missing         | 5/4/5  | P2       |
| Company formation               | [documentation](paperclip.md#experience)   | [documentation](opencompany.md#experience) | [partial](../intelligence-revision.md)                | partial         | 5/5/5  | P1       |
| Commercial experiments          | [unknown](paperclip.md#business)           | [unknown](opencompany.md#business)         | [partial](../../electron/intelligence/memory.test.ts) | partial         | 5/4/5  | P1       |
| Business performance            | [unknown](paperclip.md#business)           | [unknown](opencompany.md#business)         | [partial](../intelligence-revision.md)                | blocked         | 5/4/5  | P1       |
| Employee performance            | [partial](paperclip.md#development)        | [unknown](opencompany.md#development)      | [partial](../intelligence-revision.md)                | partial         | 4/3/4  | P2       |
| Strategic review                | [unknown](paperclip.md#business)           | [unknown](opencompany.md#business)         | [partial](../intelligence-revision.md)                | partial         | 4/3/4  | P2       |
| Business knowledge graph        | [partial](paperclip.md#business)           | [partial](opencompany.md#development)      | [partial](../intelligence.md)                         | partial         | 4/4/5  | P2       |
| Existing business import        | [unknown](paperclip.md#business)           | [unknown](opencompany.md#business)         | [partial](../governance.md)                           | partial         | 4/4/5  | P2       |
| Business kits                   | [documentation](paperclip.md#organization) | [partial](opencompany.md#experience)       | [partial](../execution-report.md)                     | partial         | 4/3/4  | P2       |
| Package marketplace             | [partial](paperclip.md#organization)       | [unknown](opencompany.md#business)         | [not-found](../cloud.md)                              | missing         | 3/5/3  | P3       |
| Scenario planning               | [unknown](paperclip.md#business)           | [unknown](opencompany.md#business)         | [partial](../intelligence-revision.md)                | partial         | 4/3/4  | P2       |

## Governance

| Capability               | Paperclip                                | OpenCompany                                | RunOrgs evidence                  | Baseline status        | Scores | Priority |
| ------------------------ | ---------------------------------------- | ------------------------------------------ | --------------------------------- | ---------------------- | ------ | -------- |
| Single-use decisions     | [source](paperclip.md#governance)        | [source](opencompany.md#governance)        | [workflow-test](../governance.md) | verified               | 5/4/5  | P0       |
| Effect-aware retry       | [unknown](paperclip.md#governance)       | [component-test](opencompany.md#checks)    | [partial](../governance.md)       | partial                | 5/4/5  | P0       |
| Account grants           | [documentation](paperclip.md#governance) | [source](opencompany.md#governance)        | [partial](../computers.md)        | partial                | 5/5/5  | P0       |
| Company isolation        | [partial](paperclip.md#governance)       | [partial](opencompany.md#governance)       | [partial](../governance.md)       | partial                | 5/5/5  | P0       |
| Budget reservation       | [source](paperclip.md#governance)        | [source](opencompany.md#governance)        | [partial](../governance.md)       | partial                | 5/5/5  | P0       |
| Emergency controls       | [documentation](paperclip.md#governance) | [documentation](opencompany.md#execution)  | [partial](../governance.md)       | partial                | 5/4/5  | P0       |
| Shared account shortcuts | [unknown](paperclip.md#governance)       | [documentation](opencompany.md#governance) | [source](../governance.md)        | intentionally-excluded | 5/2/4  | P3       |

## Experience

| Capability            | Paperclip                                | OpenCompany                                | RunOrgs evidence                       | Baseline status | Scores | Priority |
| --------------------- | ---------------------------------------- | ------------------------------------------ | -------------------------------------- | --------------- | ------ | -------- |
| Owner briefing        | [documentation](paperclip.md#experience) | [documentation](opencompany.md#experience) | [partial](../governance.md)            | partial         | 5/3/5  | P1       |
| Owner communication   | [experimental](paperclip.md#business)    | [documentation](opencompany.md#experience) | [partial](../intelligence-revision.md) | partial         | 4/3/5  | P0       |
| Notifications         | [documentation](paperclip.md#experience) | [partial](opencompany.md#experience)       | [partial](../governance.md)            | partial         | 4/3/4  | P1       |
| Mobile supervision    | [documentation](paperclip.md#experience) | [unknown](opencompany.md#business)         | [not-found](../self-hosting.md)        | missing         | 4/5/4  | P2       |
| Accessible review     | [unknown](paperclip.md#experience)       | [partial](opencompany.md#experience)       | [partial](../README.md)                | partial         | 5/3/4  | P1       |
| Troubleshooting       | [documentation](paperclip.md#experience) | [partial](opencompany.md#experience)       | [partial](../execution-report.md)      | partial         | 4/3/4  | P1       |
| Comparable evaluation | [unknown](paperclip.md#checks)           | [unknown](opencompany.md#checks)           | [partial](../runorgs-bench.md)         | partial         | 5/4/5  | P1       |
