# Test evidence and reproduction

Local macOS arm64 engineering checks on 2026-12-28. Tests used disposable workspaces, a trusted Hermes installation and local Ollama with `qwen3:4b-instruct` where identified. A user exercise, an API test with a scripted owner and a deterministic fixture are different evidence.

| Case | What ran | Result and qualification |
|---|---|---|
| A | [Founder](FOUNDER.md), [interview](../media/business/interview.png), [rehearsal](CHALLENGE.md) | The exact dental prompt yielded $1,000 and one hour. After checking the native interview, the harness loaded a separate reviewed company. Setup, real model turns, private files and one real guest ran. Research and approvals were supplied. No market validation. |
| B | [Commercial roof website](WEBSITE.md) | One Hermes turn, actual source, real browser renders, inspected screenshots and an exact button revision. Four widths passed interaction and download checks. Contact requests remain local. |
| C | [Sales department](SALES.md) | 25 public facility pages reviewed, CRM, duplicate rejection, personalized drafts and follow-ups, verified guest file. Scripted decisions. No delivery or buying-intent evidence. |
| D | [Profitability investigation](FINANCE-REPORT.md) | 16 fictional records yield $30,000 more net sales but $17,800 less operating profit. Mix cost $21,600 and overhead cost $10,000 against a $13,800 growth benefit. Deterministic reconciliation. |
| E | [Delegation](DELEGATION.md), [projects](PROJECTS.md) and [review](CHALLENGE.md) | Separate real paths verified nested CEO handoff, manager action, analyst, writer, private sessions, grant checks, revision and recovery. A 58-word replay still failed the report quality gate. No automatic sign-off. |
| F | [Employee teaching](AUTOMATION.md) | Real Docker desktop recorded allowlisted steps, excluded private input, rejected a zero prior price, restored an edited procedure and verified a new output byte for byte after restart. |
| G | [Recurring work](RELIABILITY.md) | Two real scheduled Hermes/Writer jobs a minute apart across fresh daemon processes, 2,317 tokens. Replayed decisions rejected. Guest idled to a stopped state with a restore point. |
| H | [Owner learning](LEARNING.md) | Four actual turns, 5,811 tokens. Baseline 250 words, approved preference 52, corrected 44, revoked 251. Six requested details persisted. Corrections, history and isolation worked. Review wording for unsupported additions. |
| I | [Business application](APPS.md) | Isolated Electron, eight forms, linked customer, quote, job and invoice, filters, grants, automatic follow-up, cold reload, edits, actual backup download and restore. |
| J | [Cost enforcement](FINANCE.md) | Real ledger and scheduler, controlled runner and cost outcomes. Simultaneous work, long attempt, failed retry, unknown usage, bound, holds, service restart and explicit recovery. No external charges. |
| K | [Reliability and resource observations](RELIABILITY.md) | Runs at 10, 25, 50, 100, 150 and 250 identities. Four concurrent fixture workers, 585 admitted completions, 591 resubmissions, no duplicate executions and six expected holds. The optional extension ran for 65 seconds. |

## Reproduction

Use [installation](INSTALL.md), [Hermes](../hermes.md), [computer setup](../computers.md) and the [challenge environment](CHALLENGE.md#reproduce). Tests can start local processes. Run only against isolated profiles with the local model installed. Real model outputs vary. The live worker comparison and delegation script keep quality assertions enabled. Their failures are diagnostic results. Do not use credentials or a paid model for these proofs.

```sh
npm run doctor
npm run lint
npm run build
npm run business:check
RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent" RUNORGS_TEST_CHROME=1 npm test -- --maxWorkers=2
npx --no-install playwright test --reporter=line
npm run smoke
npm run business:ui
node scripts/business-apps-desktop.mjs
node scripts/desktop-adapters.mjs
node scripts/team.mjs proof
node scripts/integration-proof.mjs
node scripts/integration-proof-desktop.mjs
npm run business:finance
npm run business:sales -- --desktop
npm run business:teaching
npm run business:reliability
```

After exporting the local Hermes checkout, Ollama endpoint and model for the live checks, run each command independently. Give one proof exclusive use of the model to compare latency.

```sh
RUNORGS_TEST_REMOTE=1 node scripts/test-daemon.mjs
npm run business:challenge -- --desktop
npm run business:ui
node scripts/competitive-recurrence.mjs
node scripts/competitive-memory.mjs
node scripts/competitive-delegation.mjs
npm test -- electron/runtime/adapters/live.test.ts
```

For rendered website instructions see [B](WEBSITE.md). For model-only experiments see [Bench](BENCHMARKS.md). The [local reviewer](TEAM.md) test used two browser contexts and no external invitations. [Public GitHub](INTEGRATIONS.md) used a fixed, unauthenticated read with test consent. Account-backed responses used fixtures.

## Evidence handling

The screenshots in [business media](../media/business/) are real local renders from fictional workspaces. The illustrative CRM and sales evidence include publicly listed businesses as research prospects only. Screens show no customer relationships, private contacts or account credentials. Never commit QA profiles, raw provider responses from personal accounts, service tokens, job databases, employee disk images or real customer data.
