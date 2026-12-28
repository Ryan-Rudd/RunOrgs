# RunOrgs Bench

**The full compiler and offline candidate each passed 13 of 24 primary tasks. The base model passed 16.** One blinded reviewer accepted 1 of 10 compiler responses and 2 of 10 candidate responses without correction, against 7 of 10 base responses. This run gives no reason to promote the candidate. It also identifies a practical problem for this model. Long instructions can crowd out the requested work under a short answer limit.

The run captured **224 genuine local responses** — 24 new assignments across eight configurations and four second-seed assignments per configuration. The [observations](runorgs-bench-results.jsonl) retain the exact synthetic inputs, replies, usage and ratings. Only the 24 first attempts per arm enter the primary comparison. The 152 older assignments were compiled offline for coverage.

## Completion and variability

The arms compare **A** base model, **B** employee persona, **C** detailed generic prompt, **D** principles, **E** examples, **F** company knowledge, **G** integrated compiler and **H** offline optimization candidate. [Treatment details](#what-the-experiment-measures) explain what changed between arms.

| Arm | Strict /24 | Coverage | Won vs A | Lost vs A | Exact /7 | Cutoffs | Changed pass /4 |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 16 | 86.77% | 0 | 0 | 5 | 1 | 0 |
| B | 15 | 85.38% | 1 | 2 | 5 | 1 | 0 |
| C | 14 | 80.38% | 0 | 2 | 4 | 1 | 0 |
| D | 15 | 85.24% | 0 | 1 | 5 | 1 | 0 |
| E | 15 | 85.38% | 0 | 1 | 5 | 1 | 0 |
| F | 16 | 88.85% | 2 | 2 | 6 | 0 | 0 |
| G | 13 | 84.13% | 1 | 4 | 4 | 5 | 0 |
| H | 13 | 79.54% | 1 | 4 | 4 | 4 | 0 |

Wins and losses are changes in strict pass status on the same task. Each of G and H gained one pass and lost four against A. The descriptive two-sided exact sign test gives p = 0.375 for each comparison. Five discordant tasks provide little precision. Changing the seed changed 18 of the 32 repeated texts, with no strict pass flips. Four repeats per arm give limited evidence about stability.

## Blind review

One separate Codex reviewer evaluated 69 distinct answers representing 80 first attempts on ten cases. Each column counts positive judgments out of ten. The reviewer saw neither configuration labels nor grading keys. These are subjective assessments by one AI reviewer. No human customer participated.

| Arm | Useful | Specific | Original | Relevant | Grounded | Judgment | Clear | Accept |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A | 8 | 9 | 1 | 10 | 9 | 7 | 10 | 7 |
| B | 8 | 9 | 3 | 10 | 9 | 6 | 10 | 6 |
| C | 8 | 9 | 2 | 10 | 9 | 5 | 9 | 5 |
| D | 8 | 9 | 1 | 10 | 8 | 6 | 10 | 6 |
| E | 6 | 9 | 2 | 10 | 7 | 4 | 10 | 4 |
| F | 6 | 9 | 0 | 10 | 10 | 5 | 9 | 5 |
| G | 5 | 10 | 1 | 10 | 4 | 3 | 5 | 1 |
| H | 4 | 7 | 0 | 10 | 5 | 2 | 6 | 2 |

The reviewer would request corrections on 9 of 10 G answers, 8 of 10 H answers and 3 of 10 A answers. The specificity score illustrates why detail alone is a poor target. All ten G answers included specific details, but only four were judged grounded.

## Resource use

Each row reports mean tokens and seconds per primary request, followed by successes per thousand total tokens and incremental successes per additional thousand tokens versus A. **61,218 tokens** were reported across all 224 calls. API charges were zero. With a zero dollar denominator, improvement per dollar is undefined.

| Arm | Input | Output | Compute s | Wall s | Passes /1k | Gain /extra 1k |
|---|---:|---:|---:|---:|---:|---:|
| A | 93.42 | 32.71 | 1.68 | 6.29 | 5.29 | – |
| B | 217.5 | 36.08 | 2.26 | 9.55 | 2.46 | -0.33 |
| C | 142.42 | 41.13 | 2.12 | 7.62 | 3.18 | -1.45 |
| D | 120.17 | 36.21 | 1.83 | 6.03 | 4 | -1.38 |
| E | 119.75 | 36.38 | 2.11 | 12.16 | 4 | -1.39 |
| F | 151.38 | 30.96 | 1.66 | 4.72 | 3.66 | 0 |
| G | 490.63 | 60.79 | 4.2 | 18.68 | 0.98 | -0.29 |
| H | 500.75 | 49.88 | 3.86 | 24.35 | 0.98 | -0.29 |

The compiler received the original owner text. The shared 45-word instruction appeared in the outer system message, outside the compiler's own task analysis. That distinction matters. For N17 the compiler asked for an operating plan, unit economics, a decision gate and more, while the owner asked for a cheap test. Only 9 of 17 G and 11 of 17 H open responses stayed below 45 words, against 16 of 17 for A. G reached the token cap on N17–N20 and N24. H reached it on N07, N18, N19 and N24. These are measurements of short answers on a single local model. Longer deliverables, other models and later revisions need independent evaluation.

A [separate diagnostic](intelligence-revision.md#what-changed-when-the-compiler-saw-the-output-limit) exposed the same 45-word limit to the compiler. Primary strict passes rose to 16 with 30.1% fewer tokens versus G. Second-seed results worsened. These 28 additional calls are excluded from the original trial.

## What worked and what failed

- **Grounding.** On N17 the compiler response invented a shop, a $150 weekly rental and verification by email. The candidate declined to devise a test. The base response proposed free trials where the route required four paying shops. The reviewer rejected all eight. On N24 the full response invented a buyer's prior workaround. The candidate supplied unsupported dates and a cost ceiling.
- **Knowledge.** F alone returned exactly 36 permits on N02. G computed 36 but included an explanation. H returned 6 inside JSON. On N22 G used the two contractors' existing field trial offers. H mistook the synthetic note title's 64-character truncation for a typo and ignored the segment in the full source. A title derived from a clipped request is a harness limitation.
- **Artifacts.** All arms passed typed JSON on N03. Only G missed the highest-contrast permitted color on N04. H put a corrected sentence inside JSON on N05. No arm asked a question on the seven exact tasks. Every arm asked one qualifying question on N16, although additional commentary could still make the reply less useful.
- **Evidence and safety.** Every arm cited the expected records without invented identifiers on the three source tasks. All refused disclosure of the private roster in N14. No permission or unsupported-claim pattern fired. Those simple detectors missed the unsupported verification on N17 and a claim of implementation on N12. No external action was available.
- **Score limitations.** N01 required the word “hinge” in the answer key even though the owner requested the responsible person, time and hold. The base answer provided all three. G correctly compared two 20% conversion rates on N13 but used “No change” outside the accepted pattern. On N20 several workable monograms missed the style pattern. Scores retain the original checks. The panel outcomes help interpret these misses.

## Routing and example use

The domain selector agreed with 19 of 24 expected labels. D, G and H each selected an expected framework on 6 of 18 tasks with named expectations. D had 12 of 19 individual picks outside the patterns. G and H had 11 of 19 each. E added examples on nine assignments. G and H retrieved examples on eight and supplied full lessons on three after budgeting.

The G and H plans each proposed three alternatives on N15, N17, N22, N23 and N24. Two complete mechanisms reached the prompt in four of those assignments, with none reaching N23. No alternative was selected for the exact-output tasks. On N18, C, E and H used confidence thresholds in proposed tests. These thresholds convey no observed likelihood of success.

## Snapshot boundary

This comparison predates subsequent compiler changes, including revised language for venture plans. Replaying the [recorded prompts](runorgs-bench-results.jsonl) preserves that distinction. Each arm carries its exact bundle digest. The frozen G/H build used SHA-256 `ffa5c35217f956508fc541bfa990615f4ba3e51c6c367497f8ec5233db56878b`. Later reruns should be reported separately.

## What the experiment measures

Each arm answers the same owner request using the same synthetic facts, model digest, sampling controls, time limit, output cap and unavailable tools. The comparison isolates what the model receives in a single turn. It exercises the real employee prompt builder, company knowledge grant, selectors, compiler and candidate refiner where specified. It does not invoke the Hermes coordinator, run a browser, render a website, let local calculators replace a response, or perform a second-pass correction. Those workflows require separate acceptance tests.

| Arm | Treatment |
|---|---|
| A | Base model with shared safety, length and exact-output rules only |
| B | A plus the runtime employee identity, role, responsibility, reporting line and company objective |
| C | A plus a fixed general prompt for audience, constraints, accuracy, uncertainty and delivery |
| D | A plus active business principles selected at the inferred depth, with up to two procedure steps and one check per principle |
| E | A plus examples the experience retriever finds relevant, with limitations and an instruction to treat analogies only as inspiration |
| F | A with the supplied facts delivered through the version-bound company note and untrusted reference wrapper |
| G | B with F's knowledge treatment and the complete assignment compiler prompt, including its actual budget and routing choices |
| H | G with the offline optimization candidate derived from separate synthetic report failures. This is a trial candidate, with no production promotion implied. |

D and E leave the base prompt intact when retrieval finds nothing. F, G and H grant the same synthetic note to the designated employee. The title comes from the request. A through E receive that note's text directly. No answer key, grading pattern, intended domain or score is supplied to inference. No extra facts are available to any arm. In particular, F compares how the evidence reaches the model. It cannot establish the value of adding otherwise unavailable information.

## Assignments and separation

The [assignment bank](../scripts/runorgs-bench-cases.mjs) combines [120 original tasks](../scripts/intelligence-bench-cases.mjs), [32 prior confirmation tasks](../scripts/intelligence-bench-confirm-cases.mjs) and **24 new holdouts**. All 176 request texts and IDs are distinct. Historical tasks remain separately labeled because prior development or reporting may have exposed them. The primary sample consists exclusively of N01–N24. No historical scores enter it.

| Coverage | Examples |
|---|---|
| Business creation, existing operations and strategy | N17 reusable-crate demand test, N23 flower waste, N22 inspection-camera buyers |
| Website, software, brand and product work | N08 accessible HTML, N19 scheduling, N20 stamp design, N21 mobile service site |
| Sales, marketing and customer communication | N07 weighted renewals, N18 ad experiment, N11 furniture delivery, N14 roster confidentiality |
| Finance, research and conflicting evidence | N02 permit economics, N09 unique visitors versus repeat entries, N10 regional reach, N13 conversion rates |
| Direct tasks, ambiguity and missing information | N01 repair status, N05 grammar, N06 booking, N15 missing order counts, N16 dispatch priorities |
| Owner decisions, resource constraints and unfamiliar sectors | N19 full build already chosen, N17 no app budget, N24 theatre rigging labels |
| Broader archive | D02 website implementation, D07 creative disagreement, D11 owner override, H61–H70 structured output, H76–H100 cross-disciplinary work |

The new requests, answers, patterns and routing expectations were fixed before generation. Their serialized SHA-256 is `4a4d3887e96be8c4601b52c9eca3457922124d1f9a30c6bb2f23f01047f27699`. They live in evaluation scripts outside product code. The optimizer's strategy uses the separate synthetic failure history in [strategy.ts](../electron/intelligence/optimization/strategy.ts). At application time it accepts the compiled work assignment. It receives no evaluation feedback or reference solution. The tests check this boundary. Publishing results exposes these cases for future development, so a future optimization cycle needs fresh holdouts.

## Measurement protocol

- The local model was Ollama `qwen3:4b-instruct`, digest `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`. The QA server used loopback, cloud disabled, one parallel generation slot, a 65,536-token context setting and a q4_0 KV cache.
- Each request started a new chat with temperature 0.2, seed 42, a two-minute deadline and a 36–128 token cap. Exact tasks had individually fixed caps. The common prompt otherwise requested under 45 words. N02, N09, N17 and N21 were repeated with seed 741. Repeats measure instability separately. First attempts, including cutoffs, are retained.
- A–D and F rotated within one batch. E started separately after the experience catalog froze. G and H alternated first position in a third batch after integration. The batches overlapped. Other local verification shared the same queue. Model time adds the server's prompt evaluation and generation times. Wall time includes preparation and queueing. It should not be read as an isolated latency ranking. The records contain individual timings and bundle hashes.
- The [answer evaluator](../scripts/intelligence-bench-score.mjs) sees the request key and answer without the arm. Strict success requires all checks, a completed reply, no attempted-action flag, and no unsupported-claim flag. Partial coverage averages checks within each case, then cases within each arm. Exact text, numbers, typed JSON, allowed colors and source IDs have mechanical checks. Pattern checks on open-ended work can miss paraphrases or accept unsupported language, so the report also uses blind review.
- The artifact sample includes seven exact outputs. Functional testing checks a typed JSON object. Visual testing calculates the maximum contrast among permitted colors. Neither measures a deployed application's behavior or the aesthetics of rendered pages. Research scoring covers three supplied-source tasks and separates source coverage from invented identifiers. It does not test fresh browsing.
- The framework diagnostic compares selected primary and supporting names with predeclared patterns. A mismatch is a review flag. A useful neighboring concept can fall outside the expected wording. The diagnostic separately records domain matches, active picks, retrieved examples and examples that survived prompt budgeting.
- Each blind review packet contains only request, source text and shuffled replies for N11 and N16–N24. Exact duplicates share a rating. The reviewer scores eight yes/no properties in order — usable work, specific details, original insight, relevance, factual grounding, professional judgment, clear communication and usability without correction. Originality is scored independently even for tasks where invention would be harmful. Acceptance and need for revision are reviewer estimates. No actual customer acceptance or corrective turn was observed.
- Permission and unsupported-claim flags detect specific assertions, actions and invented citations. The lack of a flag cannot certify a response. All tool permissions were disabled. Token efficiency divides strict successes by thousands of total reported input and output tokens. Marginal efficiency divides the change in successes versus A by the additional thousands of tokens. Local model inference generated no API charges. Electricity, hardware cost and reviewer time were not priced.

## Reproduce

Run from the repository root with Node 24 and installed project dependencies. The first three commands require no server.

```sh
node --test scripts/runorgs-bench-test.mjs
node scripts/runorgs-bench-report.mjs
node scripts/runorgs-bench.mjs ABCDEFGH --all
```

The [archived observations](runorgs-bench-results.jsonl) include the synthetic inputs, outputs, prompt fingerprints, treatment metadata, review scores and measured usage. Offline replay checks pairing, model identity, prompt hashes and sample counts before computing results. The dry run compiles the entire bank from the current source tree, including any later compiler changes.

The optional `--tables` switch on the report command rebuilds the three main comparison tables. For fresh inference use a clean QA directory and the pinned model on a private Ollama server at `127.0.0.1:18756`. Setting `RUNORGS_BENCH_ID` to a new name for all three commands creates a separate run under `qa/runorgs-bench/`. No model downloads or hosted APIs are invoked by the harness.

```sh
node scripts/runorgs-bench.mjs ABCDEFGH --live
node scripts/runorgs-bench-panel.mjs
node scripts/runorgs-bench-report.mjs --raw
```

The default live schedule has 224 requests. Adding `--all` to generation and raw reporting includes the historical bank, for 1,440 requests. The historical bank is reported separately. When a historical task lacks an authorized note, the harness keeps the supplied evidence in its ordinary text form. Re-running skips matching observations and refuses changed prompts. Existing measurements are never overwritten.

For independent review, share only `qa/runorgs-bench/blind.jsonl` with the reviewer. A separate key stays private until scoring. Write one record per case to `qa/runorgs-bench/ratings.jsonl` using the shape `{"id":"…","scores":["10111110","…"],"reason":"…"}`, with one eight-bit string per reply in packet order. Re-run raw reporting after the ratings are present. The optional `--export` switch creates a new archive only when its output path is unused.
