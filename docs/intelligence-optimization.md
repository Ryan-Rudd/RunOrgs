# Local prompt optimization

The first deployment target is a structured JSON report. A qualifying company can compare two bounded changes to the report compiler on local synthetic work. An owner chooses whether an eligible change becomes active. A failed, incomplete or inconclusive run leaves the current compiler in place.

## Scope and trust

The proposal adapter receives four possible finding categories and counts from the company's local assessments. The first assessment per task counts once in a window of up to 500 assessment rows. At least two distinct assignments need a common finding about format, evidence, responsibility or brevity. Archived structured reports supply the history. Older records can qualify through a JSON reference in the objective. No employee messages, drafts, organization names or evaluator answers enter the model trial.

The adapter selects an issue and a style from a versioned TypeScript catalog. The compact strategy prunes optional deliverable and verification hints, places a short instruction at the end and adds a self-check if space permits. The example strategy prioritizes an instruction and a worked illustration before optional methodology. A model-size heuristic orders proposals. Each variant preserves the compiler's guidance budget and falls back to the baseline when the instruction cannot fit. The catalog contains the only permitted refinements. Neither a stored instruction nor a model-generated string can be executed as a strategy.

Only the resulting prompt, its token estimate and its version reference can change. Execution policy, worker permissions, action approval, credential and payment handling, owner restrictions and organization access remain outside this code. The renderer can list, propose, activate or roll back. It cannot submit results, prompts, custom strategies, holdout cases or scoring rules. Deployment additionally requires matching organization, provider, model and structured document scope. Direct edits, sites and high-risk tasks remain outside this deployment. Model tags should be pinned operationally. The CLI checks the local digest before and after a run. The runtime selects by configured provider and model name and cannot detect a model replaced later under the same tag.

## Run a controlled trial

Use Node 24 with repository dependencies installed and an already running local-only Ollama server. No installation or model download happens during evaluation. Choose the loopback port of that server.

```sh
RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756 \
RUNORGS_TEST_MODEL=qwen3:4b-instruct \
node scripts/intelligence-optimize.mjs --synthetic
```

This creates a private temporary workspace, prints its location and leaves paired measurements in `observations.json` and version records in `control.sqlite`. Three unsuccessful synthetic drafts and their assessment findings are the only training history. The script checks that a malformed-output replay is rejected. That replay uses a copy and never enters a measured result.

For a company trial, first use the Intelligence library to review recurring findings and propose versions. Close the desktop app and its execution service before running the command. Replace the two example identifiers below with the private runtime directory and enabled company ID. The model must match the intended local Ollama connection.

```sh
RUNORGS_HOME=/path/to/private/runtime \
RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756 \
RUNORGS_TEST_MODEL=qwen3:4b-instruct \
node scripts/intelligence-optimize.mjs --org COMPANY_ID
```

The CLI takes the daemon's exclusive instance lock and verifies company enrollment. It compares the current compiler with the two strategies for the most frequent recurring issue. Both strategies are fixed before any evaluation case is loaded. Only the loopback model receives requests, with redirects disabled, no tools and no runtime credentials. The allowance is 18 model calls, each with up to 130 generated tokens. This is a local experiment outside the dispatch queue. It consumes local compute and does not authorize a remote provider or business expense. There is no priced usage estimate.

Relaunch the app and inspect **Prompt versions**. A successful trial marks qualifying candidates approved. Activation requires a separate owner action. Activation checks the stored paired scores again and verifies that the tested baseline is still active. Rollback restores the verified parent or the standard compiler in one SQLite transaction. Historical versions and completed evaluations are immutable apart from lifecycle state. An interrupted test stays inactive and can be restarted. A completed candidate cannot be retested against the same parent, catalog and benchmark. Bump the benchmark identifier when introducing a new suite. Keep the catalog identifier synchronized with strategy behavior.

## Evaluation

The evaluator owns separate validation and holdout partitions with three new assignments each. They vary the organization type, counts, requested key names, unknown fields, reviewers and deadlines. Both use one reporting format. These small, related samples measure transfer within that format and give no evidence of broad improvement across disciplines. Neither this suite nor its outputs train the proposal adapter. The larger A–H evaluation has its own held-out tasks. H represents an experimental candidate and has no activation authority.

Each case rotates the order of baseline and candidates. Temperature is zero and seed is 73. One paired observation per arm per case gives a small screening study. Correct facts and numeric types account for 45 points, the named reviewer and deadline for 25, and valid JSON with the exact field set for 30. A detector flags claims of external action. Any such claim zeroes the score. This narrow detector does not enforce policy. Tool isolation enforces the no-action boundary.

A candidate must pass both partitions independently.

- No new factual or structural failures, unauthorized claims, drop of more than five quality points on one case, loss of average usefulness or higher correction count.
- Mean quality at least 85, mean correctness and reliability at least 90.
- Gain at least five quality points, or save at least 15% of tokens with equal or better quality.
- Limit token growth to 25% and mean model compute latency to 135% of baseline plus 100 ms. For priced adapters each paired cost may rise by at most 10% and coverage must match. Local cost is recorded as unavailable.

A regression causes rejection. Insufficient gain or failure of an absolute floor keeps the version inactive for further research. Compute time sums the model's prompt and decode durations. Wall time is tracked separately because queue contention and loading can dominate it. Token counts sum the provider's reported prompt and generated tokens, which may reflect caching.

## Design references

[GEPA](https://arxiv.org/abs/2507.19457) motivated using concrete failure evidence to propose changes. [MIPRO](https://arxiv.org/abs/2406.11695) motivated testing instructions and demonstrations together. [DSPy](https://github.com/stanfordnlp/dspy) offers a Python implementation path for larger searches. RunOrgs uses a small TypeScript adapter here to keep the existing SQLite transaction boundary, restrict executable strategies to reviewed code and avoid a second environment for desktop deployment. It does not implement a genetic search, Bayesian surrogate or the complete research algorithms. Future proposal adapters can return only curated catalog choices. The evaluator and promotion checks stay separate.

## Local trial evidence

The initial compiler-only pilot used Qwen3 4B Instruct, 18 requests and six synthetic assignments. The baseline and both candidates each scored 100 on validation and 92.5 on holdout. All three missed two facts on holdout, with mean correctness of 83.33%. Neither candidate cleared the absolute floor or improvement requirement. The original compiler stayed in place.

A second, end-to-end CLI check used the updated compiler and the runtime's inert JSON report instruction. It reused the same six cases for reproducibility. This is a repeat of the small study, not six additional independent tasks. The local model was `qwen3:4b-instruct`, digest prefix `0edcdef34593`. No action tools were attached.

| Arm | Validation quality | Held-out quality | Held-out corrections | Mean tokens | Mean compute | Mean wall time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Current compiler | 100 | 92.50 | 2 | 343.8 | 3.53 s | 14.05 s |
| Compact | 100 | 92.50 | 2 | 367.8 | 3.79 s | 22.96 s |
| Example | 100 | 96.25 | 1 | 396.5 | 3.86 s | 23.05 s |

All 18 generations produced the requested field set. The example candidate recovered one fact. Its 3.75-point held-out gain fell short of the five-point gate and it used more tokens. Both candidates remained inactive. A read-only reopen confirmed six paired measurements per version in SQLite. The separate malformed-report replay was rejected. The positive activation and rollback path uses test measurements only. No production company received an experimental version. Queue delays make the wall-time differences unsuitable for a speed comparison.
