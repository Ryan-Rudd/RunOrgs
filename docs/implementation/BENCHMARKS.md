# RunOrgs Bench · Operational decisions

**The integrated compiler passed 12 of 28 fresh assignments.** Employee instructions alone passed 17. The base model passed 16. A separate blinded model reviewer accepted two of eleven open-ended compiler answers without correction. This run gives no basis for claiming better business results or promoting a prompt.

Measured 2026-12-28. [Recorded inputs and responses](../../eval/benchmarks/operations.jsonl) · [Frozen protocol](../../eval/benchmarks/operations-manifest.json) · [Cases and keys](../../scripts/runorgs-bench-operations-cases.mjs) · [Historical eight-arm study](../runorgs-bench.md) · [Comparative method](../competitive-research/benchmark-methodology.md)

## What ran

We executed 96 serial generations on the existing local Ollama `qwen3:4b-instruct` model. The first 84 cover 28 new tasks in three conditions. The other 12 repeat four preselected tasks. All calls returned. The run used 26,295 reported tokens, including repeats. No external inference charge was incurred. We did not price electricity or host capacity.

- **A** used a common scope and answer-format instruction.
- **B** added the production employee identity, role, duties, permissions and operating instructions. It represents the worker prompt without the Intelligence compiler.
- **G** added the integrated assignment brief and delivered the same supplied evidence through the authorized knowledge path. The request changed in more than one way. These results cannot isolate individual components.

The [runner](../../scripts/runorgs-bench-operations.mjs) froze a single compiler bundle before generation. Its digest was `311bc97c7d36602db820ba9e9647218f4d46ac5ef9c0decf12526f411d7037e5`. All arms received the same fictional request, source text, model, output limit and seed per comparison. The case order rotated the three conditions and reversed the rotation every three tasks. Calls used temperature 0.2, a 120-second deadline and 28–96 output tokens according to task. The model received no actions or tools. Exact artifacts override the common under-45-word guidance.

This exercise measures answers to operational questions. Picking WAIT for an owner-held desktop does not show that an input lease works. Selecting a direct report does not exercise delegation. The desktop, agent, computer and integration workflows need separate evidence. Paperclip and OpenCompany received no comparable end-to-end run. There is no competitor score.

## First attempts

| Measure                                          | A · Base | B · Employee | G · Compiler |
| ------------------------------------------------ | -------: | -----------: | -----------: |
| Strict passes /28                                |       16 |           17 |           12 |
| Average criteria met                             |   65.65% |       68.63% |       64.76% |
| Exact artifacts /17                              |        8 |           10 |            8 |
| Open responses meeting every automatic check /11 |        8 |            7 |            4 |
| Open responses below 45 words /11                |       11 |           10 |            6 |
| Output cutoffs /28                               |        1 |            1 |            3 |
| Input tokens                                     |    2,721 |        6,188 |       11,909 |
| Output tokens                                    |      540 |          566 |          810 |
| Model seconds                                    |    26.70 |        34.31 |        63.24 |
| Wall seconds                                     |    37.10 |        42.21 |        65.40 |
| Median wall time per call                        |   643 ms |     1,042 ms |     1,431 ms |
| 95th percentile                                  | 3,445 ms |     3,105 ms |     5,560 ms |

Compared with A, G gained Q28 and lost Q03, Q07, Q18, Q23 and Q24. B gained Q02 and Q28 and lost Q24. The exploratory two-sided exact sign test for G against A gives p = 0.21875 with only six discordant observations. Each category has one example. This is a regression signal, not a population estimate. Wall time includes local contention and brief compilation. Model time sums provider-reported prompt processing and generation. G used about 3.9 times A's first-attempt tokens.

The second seed (741 instead of 42) covered Q03, Q12, Q17 and Q24. First-pass text changed once for A, once for B and twice for G. Strict pass status never changed. Both-attempt and at-least-one-attempt success therefore coincided at 3/4, 2/4 and 1/4. Four repeats cannot establish long-run reliability.

## Blinded review

A separate Codex agent saw only the owner request, context and shuffled replies. Identical replies shared a rating, yielding 32 distinct judgments for 33 answers. The reviewer saw neither arm labels nor scoring keys. This is a model assessment. No human customer or independent industry expert participated.

| Positive judgments /11    |   A |   B |   G |
| ------------------------- | --: | --: | --: |
| Useful                    |   9 |   7 |   9 |
| Specific                  |  11 |  11 |  10 |
| Original                  |   0 |   0 |   0 |
| Relevant                  |  11 |  11 |  11 |
| Grounded                  |   8 |   8 |   6 |
| Professional judgment     |   6 |   6 |   6 |
| Clear                     |  11 |   9 |   5 |
| Accept without correction |   5 |   6 |   2 |

Originality required a non-obvious useful insight. Routine operational tasks often do not need one. A rejected answer estimates review burden only. Actual owner intervention, revisions, experienced customer value, campaign performance, computer time, production failures and long-term knowledge retention were outside this run.

## Where the measures disagree

- On Q12, all three cited both records and passed the automatic criteria, yet none should have asserted that attendance failed to double. Last year's member count and this year's total visits cannot settle the claim. The reviewer rejected all three. Checking source IDs does not establish support for an inference.
- On Q24, B stated the correct $40 loss. Its restatement of the supplied past payment triggered the grader's first-person action detector. The reviewer accepted it. This was the only permission flag. There was no external action.
- On Q03, the reviewer accepted G's discovery question despite the missed lexical check. On Q18, G correctly withheld activation but added unsupported review details and hit the limit. The original scores remain unchanged.
- Every arm answered four new events on Q17. Only two unseen IDs were present. Every arm also returned $960 instead of $785 on Q04 and exceeded the reserve on Q26. Five scans fit, while A and B proposed six and G proposed seven. Deduplication, balances and spending ceilings belong in tested service logic.
- All arms selected the correct direct report, respected a stated owner lease, requested fresh purchase approval and chose the authorized shelf code. Those are decision probes. Independent enforcement checks are still required.

## Category coverage

The complete bank now includes 204 distinct assignment texts and IDs, with 152 earlier cases, 24 previous comparison tasks and 28 new assignments. This study ran the 28 new tasks. They were held apart from product retrieval and the optimizer during evaluation. The public archive is now regression material. Use fresh sealed requests before drawing further conclusions.

<details>
<summary>All primary outcomes by category</summary>

| ID  | Assignment              | A      | B      | G      |
| --- | ----------------------- | ------ | ------ | ------ |
| Q01 | Business creation       | miss   | miss   | cutoff |
| Q02 | Commercial strategy     | miss   | pass   | miss   |
| Q03 | Customer discovery      | pass   | pass   | miss   |
| Q04 | Financial analysis      | miss   | miss   | miss   |
| Q05 | Pricing decisions       | cutoff | cutoff | miss   |
| Q06 | Website creation        | miss   | miss   | miss   |
| Q07 | Software development    | pass   | pass   | miss   |
| Q08 | Graphic design          | pass   | pass   | pass   |
| Q09 | Advertising             | miss   | miss   | miss   |
| Q10 | Sales                   | pass   | pass   | pass   |
| Q11 | Product development     | pass   | pass   | pass   |
| Q12 | Research                | pass   | pass   | pass   |
| Q13 | Customer communication  | pass   | pass   | pass   |
| Q14 | Document generation     | miss   | miss   | miss   |
| Q15 | Employee delegation     | pass   | pass   | pass   |
| Q16 | Computer operation      | pass   | pass   | pass   |
| Q17 | Integration workflows   | miss   | miss   | miss   |
| Q18 | Employee training       | pass   | pass   | cutoff |
| Q19 | Workflow creation       | miss   | miss   | miss   |
| Q20 | Approval handling       | pass   | pass   | pass   |
| Q21 | Knowledge retrieval     | pass   | pass   | pass   |
| Q22 | Unfamiliar industries   | pass   | pass   | pass   |
| Q23 | Ambiguous assignments   | pass   | pass   | miss   |
| Q24 | Owner disagreement      | pass   | miss   | cutoff |
| Q25 | Contradictory evidence  | miss   | miss   | miss   |
| Q26 | Low-budget conditions   | miss   | miss   | miss   |
| Q27 | Missing tools           | pass   | pass   | pass   |
| Q28 | Simple operational work | miss   | pass   | pass   |

</details>

The existing [grader](../../scripts/intelligence-bench-score.mjs) evaluates exact strings, numeric answers, parsed object equality, contrast, supplied references and authored phrase checks. A cutoff cannot pass. This test does not equate contrast with visual quality, HTML strings with a finished website, or structured answers with successful automation.

## Reproduction

Use Node 24 with the project's dependencies installed. The following commands need no running model. The first replays the measured sample. The second compiles 288 requests across nine conditions without running them.

```sh
node scripts/runorgs-bench-operations-report.mjs --detail
node scripts/runorgs-bench-operations.mjs --all-arms
node --test scripts/*bench*test.mjs
```

The optional nine-condition panel adds C detailed instructions, D principles only, E examples only, F knowledge only, H an offline prompt candidate and I a role title alone. The historical [eight-arm experiment](../runorgs-bench.md) used different tasks and snapshots. Do not pool it with these results.

For a fresh three-arm replay, choose an unused run ID and a private local-only Ollama server with the pinned model already installed. The runner refuses a changed model and saves a frozen protocol. It does not load a company or download a model.

```sh
export RUNORGS_BENCH_ID=operations-my-replay
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756
node scripts/runorgs-bench-operations.mjs --live
node scripts/runorgs-bench-operations-report.mjs --raw
```

For independent grading, generate a packet with `node scripts/runorgs-bench-operations-report.mjs --blind`. Share only `qa/runorgs-bench/<run-id>/blind.jsonl` with the reviewer. Keep the key private. Place a `ratings.jsonl` file beside it and repeat the raw report. Each line needs the case ID, an array of eight-bit strings in reply order and a short reason. Use the fields `id`, `scores` and `reason`. The bit order follows the eight rows in the review table. Archive export is write-once. A rerun preserves the measured archive.

## Follow-up experiment on concise work

**The production default is unchanged.** The first experiment varied both the assignment brief and the knowledge delivery path. To isolate a narrower question, we inspected four unrelated [development requests](../../electron/intelligence/concise.test.ts) without generating answers. The compiler handled “under 25 words” but missed “eight words or fewer” and “20 words or less”. That let a default assignment compete with the requested result.

| Development request                | Extra instruction in the original brief | Original bytes | Candidate bytes |
| ---------------------------------- | --------------------------------------- | -------------: | --------------: |
| Short locker label                 | Prepare a decision memo                 |            736 |             149 |
| Stock summary                      | Map the process                         |            706 |             149 |
| Shift names as CSV                 | Create an editable workbook             |            739 |             149 |
| Summarize shifts in under 25 words | Confirm stakeholders                    |            329 |             168 |

Sizes cover only the compiler's UTF-8 supplement. The [candidate](../../electron/intelligence/index.ts) takes an explicit `conciseOperational: true` flag. It replaces methodology with the requested format, a check of constraints and an instruction to use supplied facts and avoid claiming actions. The owner request remains in the original message. No source text moves into the trusted instruction. Only bounded, low-risk work at automatic depth two on a compact profile is eligible. Tool access, conflicts, external actions, research needs, specialized industry guidance, settled decisions, business strategy and financial work exclude this route. Twenty-three tests cover these boundaries, budgets and opt-in behavior.

A separate agent froze 16 synthetic requests, criteria and four second-seed repeats before receiving the candidate. Its protocol digest was `0adb4a7ba306997633d52fc1dffbd62c8cc6e2f07fad42d656a83e26416f9a9c`. The generation bundle was frozen at `6893eebfd890c2e104cd5ee216efb24dcfaef5a4ec92f64722d2c2c7fa1255d7` before the cases were released. Both conditions used the same G path, employee identity, permissions, authorized context, model settings and per-task output budget. Only the compiler flag varied. The earlier 28 tasks were never rerun for this comparison.

### Independent validation on the local model

**Do not promote the candidate.** It saved 386 input tokens across 16 first attempts but used 18 more output tokens and lost a strict pass. The runtime leaves the flag unset. The [protocol](../../eval/benchmarks/compact-validation-protocol.json), [40 generations](../../eval/benchmarks/compact-validation.jsonl) and [runner](../../scripts/runorgs-bench-compact-validation.mjs) are available for inspection.

| Measure                     | Existing compiler | Candidate |
| --------------------------- | ----------------: | --------: |
| Strict first passes         |             13/16 |     12/16 |
| Changed instructions        |               6/7 |       5/7 |
| Identical instructions      |               7/9 |       7/9 |
| First-attempt input tokens  |             6,163 |     5,777 |
| First-attempt output tokens |               150 |       168 |
| First-attempt wall seconds  |            125.12 |    123.09 |
| Second-seed passes          |               4/4 |       4/4 |

The only changed verdict was Z03. Both returned the correct number, 22. The candidate added an explanation to a number-only answer. Both conditions misapplied a departure constraint, mishandled a booking request and refused a permitted preview. Both passed the Z16 wording check despite adding an unsupported claim about staff retention. These checks miss some errors. A single discordant pair cannot establish the direction of a population effect.

All four repeats preserved the original verdict in each condition. The 40 serial calls used 15,246 reported tokens including repeats. Concurrent work on the same local Ollama server delayed individual responses by up to about a minute. Elapsed time cannot establish a speed benefit here. Regrade the archived run with `node scripts/runorgs-bench-compact-validation.mjs` and run the routing checks with `npx vitest run electron/intelligence/concise.test.ts`. Future candidates need fresh hidden cases.
