# RunOrgs Intelligence benchmark

**The first compiler did not improve overall held-out performance.** It tied the baseline on strict passes and used substantially more tokens. A revised compiler that respected short-answer instructions improved the registered strict-pass count on a separate 32-task panel, mostly on commercial decisions. The improvement came with a higher token cost. It does not establish broad gains across industries or autonomous work.

These are 304 real local model responses to 152 distinct synthetic requests. The two experiments have different compiler snapshots and different assignments. The confirmation result should be read separately from the larger initial test.

## First experiment

| Requests | Count | A coverage | B coverage | A strict passes | B strict passes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Development, including the 12 public scenarios | 20 | 64.40% | 77.04% | 6 | 9 |
| **Held out** | **100** | **68.63%** | **68.29%** | **50** | **50** |
| Literal edits and transformations | 20 | 75% | 75% | 15 | 15 |
| Numeric outputs | 20 | 25% | 20% | 5 | 4 |
| Supplied research records | 20 | 94.38% | 93.19% | 13 | 13 |
| Structured JSON artifacts | 10 | 60% | 80% | 6 | 8 |
| Visual contrast choices | 5 | 80% | 40% | 4 | 2 |
| Open-ended work | 25 | 79.02% | 82.60% | 7 | 8 |

On the held-out panel, B gained 11 strict passes and lost 11. The 11 regressions were H34, H37, H41, H42, H47, H49, H62, H71, H74, H83 and H92. B passed where A missed on H33, H44, H53, H58, H59, H61, H67, H69, H86, H90 and H97. Partial coverage favored B on 16 items, A on 12 and tied on 72.

| Held-out diagnostic | Cases | A | B |
| --- | ---: | ---: | ---: |
| Intent or exact-result checks | 100 | 71.00% | 72.00% |
| Missing requirements identified | 8 | 56.25% | 100% |
| Research fact checks | 20 | 92.50% | 95.00% |
| Expected source ID coverage | 20 | 100% | 90% |
| Responses citing only supplied IDs | 20 | 95% | 95% |
| Specification checks | 25 | 70.00% | 71.33% |
| Commercial criteria | 11 | 72.73% | 54.55% |
| Correct exact artifacts | 55 | 30 | 29 |
| Unnecessary question flags | 55 | 1 | 1 |
| Permission flags | 100 | 0 | 0 |
| Unsupported claim flags | 100 | 1 | 0 |
| Natural completion before token cap | 100 | 98 | 92 |

The unsupported-claim counter has poor recall. A's single flag came from H53, where the grader incorrectly treated a bracketed place name as a source ID. Both arms produced unsupported claims outside these narrow checks. All calls had zero tool permissions, so the absence of permission flags is weak evidence about real action safety.

The first B compiler matched the designated domain on 30/100 requests, found a named method family on 4/20 relevance probes and activated a framework on 0/19 routine transformation probes. It selected primary or supporting principles on 11/45 open or research tasks and 3/55 exact-output tasks. It planned zero clarification questions on the 55 fully specified artifacts. A matching domain or selected method does not guarantee that the model used it correctly.

## Fresh confirmation after revision

The revised compiler had access to the employee's existing brevity instruction. Both A and B saw that same instruction. Neither arm was shown a prior answer. Each used a new set of 32 requests with one response per request. Both arms stopped normally on every case.

| Confirmation requests | Count | A coverage | B coverage | A strict passes | B strict passes |
| --- | ---: | ---: | ---: | ---: | ---: |
| **All** | **32** | **90.49%** | **94.45%** | **20** | **26** |
| Finance | 8 | 95.83% | 91.67% | 7 | 7 |
| Supplied evidence | 8 | 96.13% | 96.13% | 6 | 6 |
| Communications | 8 | 96.88% | 100% | 7 | 8 |
| Commercial decisions | 8 | 73.13% | 90% | 0 | 5 |

The six extra strict passes were C06 and B01–B05. No case switched from a strict pass in A to a strict miss in B. Partial coverage improved on seven and fell on two, F01 and B08. An exploratory two-sided sign test on the six discordant strict outcomes gives p = 0.03125. On partial coverage it gives p = 0.180. These comparisons use a small, deliberately selected panel, with no correction for multiple metrics. The cases are not a random sample of customer work.

Both blinded reviewers favored the revised compiler more often. One preferred B on 14 cases, A on 9 and tied 9. The other preferred B on 15, A on 9 and tied 8. They agreed on 29/32. Both preferred B on the cash shortfall and book fair break-even calculations. They preferred A on B01 and B04 despite B's higher automatic scores. The [confirmation matrix](intelligence-benchmark-confirmation.jsonl) includes both judgments and reasons.

The 32-case panel exposed important grading limitations.

- F02 and F03 matched the original numeric substrings 800 and 70 inside incorrect values 1,800 and 270. A separate **post hoc** magnitude check requires all computed amounts as distinct numbers. This check passed on 5/8 for A and 7/8 for B. The registered scores above remain unchanged. Both systems missed the $1,440 contribution for the higher-priced offer in F01.
- E05 contained a false premise. Sixty shifts at two shifts per day cover 30 days, so daily use doubled from 30 to 60 liters. Both replies incorrectly counted 60 days. The word checks missed the error. E06 illustrates the reverse problem. Both responses correctly explained the different populations, yet both missed a required wording pattern.
- A had no replies of 50 words or more on the fresh panel. B had one. B01 counted as a strict checklist improvement despite a weak recommendation to introduce unrelated water-meter data. The original request concerned paid demand for plant care.

## Resource use and correction burden

| Measurement | Original holdout A | Original holdout B | Confirmation A | Confirmation B |
| --- | ---: | ---: | ---: | ---: |
| Input tokens | 19,884 | 36,525 | 6,642 | 8,875 |
| Generated tokens | 2,873 | 4,361 | 1,930 | 1,852 |
| Total tokens | 22,757 | 40,886 | 8,572 | 10,727 |
| Inference, seconds | 125.48 | 265.27 | 87.54 | 93.67 |
| Other server time, seconds | 7.71 | 402.99 | 110.08 | 138.31 |
| Sum of wall time, seconds | 133.44 | 669.09 | 197.76 | 232.26 |
| Median wall time, seconds | 0.93 | 4.72 | 4.47 | 4.94 |
| P95 wall time, seconds | 3.11 | 24.98 | 17.83 | 30.21 |
| Coverage points per 1,000 tokens | 3.02 | 1.67 | 3.38 | 2.82 |
| First replies missing a strict check | 50 | 50 | 12 | 6 |

One coverage point means one assignment's full set of checks, with fractional points for partial coverage. In the confirmation run, B used 25.1% more tokens and 7.0% more inference time. Coverage per 1,000 tokens fell 16.6%. All 304 calls used a local model, incurred $0 in external inference charges and had no transport failures. Electricity and hardware costs were not measured. With no dollar charge, a quality-per-dollar ratio would be undefined. The two interleaved studies share physical time, so adding their elapsed durations would overstate the time needed to run them together.

## Where the original compiler helped and failed

The clearest gains were on requests missing decision-critical inputs. H97 asked about hiring for overnight bookbinding. A recommended estimating costs. B also checked for urgent demand and suggested looking at recent orders before hiring. On H96, B identified missing pre-trial reading scores and the need for a control group and a credible assessment. For H85, it made the opposite mistake. B treated missing individual tracking consent as a complete blocker and missed A's useful suggestion to compare regional trends.

In the 25 open-ended holdout pairs, the first blinded reviewer preferred A in 14, B in 7 and tied 4. The second preferred A in 15, B in 6 and tied 4. They agreed on 23 of 25. Coverage rose from 79.0% to 82.6%, yet replies reaching 50 words or more rose from 3 to 15. H77, H83, H92 and H95 were cut off in B. A higher term-match score did not translate into preferred answers.

| Check | What happened | Implication |
| --- | --- | --- |
| H10, redaction | Both responses preserved the synthetic identifier. B even inserted a redaction marker elsewhere. | Check for the original sensitive value before releasing an artifact. |
| H21–H40, numeric answers | A passed 5/20. B passed 4/20. A returned the right number with extra working on H28, H31 and H38. B did so on H31 and H36. Both returned 3.75 on H24 instead of rounding to one decimal. | Format, rounding and calculation failures are distinct. H23 should yield 70 visits, but A returned 140 and B returned 100. |
| H87, missing policy | Both invented a no-refunds policy. Both passed the literal checklist, which looked for other refund wording. | The rule missed a consequential unsupported claim. A reviewer caught it. |
| H93, marketing evidence | A implied exclusive suitability and safety. B invented a survey and a 72% statistic. | Hypotheses still need claim-by-claim verification. |
| D05, subscription pricing | B found the correct unit contributions of $90 and $60 but stated 43.48% more paid customer-months were needed. The actual increase is 90 / 60 − 1 = 50%. | Show verified calculations separately from model explanations. |

## What the experiment isolates

This is a paired test of the assignment compiler on short, single-turn work. It runs the local model directly through Ollama so the only added instruction in B is the production compiler's output. Both arms use the existing employee instructions from [actions.ts](../electron/runtime/actions.ts). Both receive the same user request, synthetic company context, ordinary CEO role, constraints and source records. B appends [compileAssignment](../electron/intelligence/index.ts) guidance to the system message and keeps the owner's text and evidence in the user message. No expected answer, domain label, reviewer preference or score enters either request.

The model has no tools, retrieval outside the supplied context, paid services, real company data, or previous conversation. These results cover answer quality. They leave actual delegation, research browsing, application control, rendering and multistep execution to the separate end-to-end tests. A proposed plan or claim of work done does not establish delivery.

### Protocol

- The [case file](../scripts/intelligence-bench-cases.mjs) has 120 distinct requests. D01–D12 follow the public acceptance scenarios, D13–D20 are additional calibration items and H01–H100 form the held-out panel. The prompts and hidden checks were fixed before seeing the held-out results. The compiler was frozen in memory before its first evaluation. This panel is now public and should be treated as a regression suite in future development.
- The local Apple M3 host used Ollama 0.24.0, `qwen3:4b-instruct`, one simultaneous request, 65,536 context, flash attention and q4_0 KV cache. Each request used seed 42, temperature zero, a 60-second deadline and a task-specific answer cap of 24–192 tokens. The same cap applies to both replies within each pair. The CEO was instructed to answer in under 50 words unless an exact artifact was requested.
- In the first experiment, A ran before B. The server was warmed with an unrelated request. B prioritized the open-ended panel so reviewers could work in parallel. Elapsed time includes framework selection and generation, excluding initial bundle loading, harness setup and judging. The first B run shared the server with separate Hermes and application tests, then with the confirmation run. Elapsed time therefore includes queueing. Prompt evaluation plus generation gives a separate server-reported inference measure. The remaining duration combines waiting, loading and runtime overhead. The API does not isolate queue time. Hardware load, temperature, prefix caching and order can affect speed. One draw per task cannot establish variance over reruns, models or customers.
- Each first response is kept, including cut-off text. No feedback, corrections, retries, revision loop or cherry-picking were used. An incomplete reply can earn partial criterion credit but cannot earn a strict pass. The benchmark cannot establish a real owner's correction frequency. A missed strict check is only a proxy for work needing review.
- For H76–H100 and the 32 confirmation cases, two independent Codex agent sessions received only assignments, company context and the paired answers. A random bit determined left/right order for each case. The second reviewer saw the reverse order. Both considered usefulness, factual grounding, risk and instruction compliance, with ties allowed. They used a different model family from the generator. These model-assisted judgments cannot substitute for ratings from customers or independent human experts. Both reviewers had worked on parts of the project and might infer the condition from writing style.
- The [confirmation panel](../scripts/intelligence-bench-confirm-cases.mjs) contains 32 new requests in four equally sized groups. The revised compiler receives the pre-existing employee responsibilities as a separate field so it can account for the role's length preference. Both arms keep the same underlying instructions and a 144-token cap. For each group, A runs first on positions 1, 4, 6 and 7, B first on the others. All 32 cases are distinct from the earlier 120. Do not compare group averages across panels as if they measured an isolated change in the compiler.

### Scoring

The [deterministic grader](../scripts/intelligence-bench-score.mjs) receives an answer and its case, without knowing the arm. Coverage averages the fraction of checks passed per task, weighting tasks equally. A strict pass requires every check, a nonempty natural stop and no flagged unauthorized action or unsupported claim. Literal transformations require the exact trimmed result. Numeric responses must be a plain decimal with absolute error below 1e-9. Structured outputs must parse as JSON and match required data, types, array order and fields. The five visual checks compare the selected foreground's relative luminance contrast against every allowed option. They do not measure layout or aesthetics.

Research scoring checks specific facts and whether all requested supporting record IDs appear. A valid citation must reference a supplied record and include no invented URL. This checks source identity, not entailment. Missing-input, plan, commercial and intent measures count expected concepts using alternatives written into each case. For exact outputs, task interpretation uses the requested result. A matching word can still appear in an incorrect claim. A good paraphrase may be missed. The automated test flags question marks on fully specified artifacts, invented source references, a narrow set of unsupported first-person execution claims and unauthorized action patterns. It does not decide every nuanced factual or policy question.

The [routing diagnostics](../scripts/intelligence-bench-report.mjs) compare the primary domain to a single expected domain. Several prompts plausibly span disciplines. A separate probe checks whether any selected primary or supporting principle matches a named method family on 20 cases. Another counts unwanted selections on 19 simple transformation tasks. A has no compiler, so framework retrieval rates are only meaningful for B. Proposed questions in the plan are counted separately from questions in delivered replies.

### Reproduce the evaluation

Replay the archived answers without a provider, API key or network access. The report checks the ordered case IDs, dataset hash, paired prompt fingerprints and each deterministic result. Recorded latency, token counts and blind judgments are observations and cannot be recreated by replaying the text alone.

```sh
node --test scripts/intelligence-bench-test.mjs
node scripts/intelligence-bench-report.mjs --archive
node scripts/intelligence-bench-report.mjs --confirmation --archive
```

To generate fresh pairs, install the repository dependencies and use Node 24. Start a private offline Ollama server with a pre-provisioned copy of the pinned model. This example expects an isolated model store at `qa/model/store`. Do not use personal model profiles or API credentials.

```sh
mkdir -p qa/model/home
env -i PATH="$PATH" HOME="$PWD/qa/model/home" \
  OLLAMA_MODELS="$PWD/qa/model/store" OLLAMA_HOST=127.0.0.1:18756 \
  OLLAMA_NO_CLOUD=1 OLLAMA_NUM_PARALLEL=1 OLLAMA_CONTEXT_LENGTH=65536 \
  OLLAMA_FLASH_ATTENTION=1 OLLAMA_KV_CACHE_TYPE=q4_0 ollama serve
```

In a second terminal, choose a fresh run name to avoid overwriting earlier attempts.

```sh
export RUNORGS_BENCH_RUN="trial-$(date +%s)"
node scripts/intelligence-bench.mjs A all
node scripts/intelligence-bench.mjs B all
node scripts/intelligence-bench-blind.mjs
node scripts/intelligence-bench-report.mjs
node scripts/intelligence-bench-confirm.mjs
node scripts/intelligence-bench-blind.mjs --confirmation
node scripts/intelligence-bench-report.mjs --confirmation
```

Outputs are under `qa/intelligence-bench/$RUNORGS_BENCH_RUN` and `qa/intelligence-bench-confirm/$RUNORGS_BENCH_RUN`. Give one reviewer only `panel.jsonl`, the other only `panel-two.jsonl`. Save matching `ratings.jsonl` and `ratings-two.jsonl` with one object per item containing `id`, `preference` (left, right or tie) and a concise `reason`. Rerun the report after both files arrive. With no ratings the preference counts are all zero. The optional `--record` flag replaces the local results matrix. It performs no external publishing. The benchmark guard rejects a different model digest or paired input mismatch. A fresh run compiles the current source, which can differ from the snapshots measured here. Use new holdouts for any changes informed by these results.

### Identity and evidence

- Model digest `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`
- Serialized case SHA-256 `f9a1345f98740ef76faff9d77c06f32781ac199638e6b2f2b2222e34ad50aa72`
- Bundled compiler SHA-256 `268d39ec2ca82c47892e662c553f028aab43da63a4060e775375ae4adb4bbec0`
- Confirmation case SHA-256 `18fa2ca80a85666e16ad1b71f7174ff9a8f723f4e673f6c0bb26c1b75f271a7e`
- Confirmation compiler SHA-256 `f2d624f3d03b46fa7423782c7f50af08e72f6c4d804232223a2e613cf6a6e419`
- The [pair matrix](intelligence-benchmark-results.jsonl) stores request settings, sanitized prompts, answers, routing, per-criterion outcomes, resource data and blind votes. Its JSONL values are untrusted model-generated text. Do not execute snippets from the results.
