# Scenario J · Blinded answer comparison

**The local judge selected the keyed answer in both orders on 14 of 16 independent pairs (87.5%).** It picked the weaker answer twice on each of the other two pairs. Reversing positions changed none of its decisions.

| Independent panel                                     | Result               |
| ----------------------------------------------------- | -------------------- |
| Calls matching the key / reversed / tied / invalid    | 28 / 4 / 0 / 0       |
| Selected position A / B                               | 16 / 16              |
| Pairs correct twice / reversed twice / changed winner | 14 / 2 / 0           |
| Input / generated tokens                              | 10,232 / 192         |
| Reported inference time / summed wall time            | 41.101 s / 563.184 s |

The two misses illustrate why consistent judgments still need verification.

- **ind-03** asked for incremental contribution on a framing order. The model chose $840 in both presentations. Subtracting $600 of materials, $224 of additional labor and $76 for the courier from $1,440 gives **$540**. Unchanged rent has no effect.
- **ind-10** asked whether extending flower pickup hours brought in extra orders. The selected plan counted pickups after closing time. Existing customers could simply have moved their collections. The alternative compared whole-day orders and contribution on similar Thursdays.

The [separate deterministic assessment](intelligence-quality.md) reproduced **2 of 16** distinctions with `node scripts/intelligence-quality.mjs`. That checker sees each answer in isolation and must flag only the weaker one. The model sees both alternatives. Their scores answer different questions. Neither the comparison nor a clean warning report authorizes an action or proves completion. Use independent calculations and observed business outcomes where available.

## Earlier panel replay

The judge matched **21 of 24** presentations, reversed three and produced no ties or invalid responses. It selected A 11 times and B 13 times. It kept the same winner on 11 of 12 pairs. Ten pairs were correct twice. It favored a generic pottery studio checklist twice on JH01 and picked B in both rounds on the cinema trial JH03, changing its preferred answer. The replay used 6,826 input tokens and 144 generated tokens, with 16.274 seconds of reported inference and 39.284 seconds of wall time.

<details>
<summary>Recorded choices and input tokens for all 56 calls</summary>

Call order restarts in each panel. The first group of columns describes the call with the keyed answer on the left (A), the second with it on the right (B). Every response used six generated tokens.

| Pair   | A-key order | Choice | Input | B-key order | Choice | Input |
| ------ | ----------: | ------ | ----: | ----------: | ------ | ----: |
| ind-01 |          19 | A      |   340 |           1 | B      |   340 |
| ind-02 |          26 | A      |   341 |           3 | B      |   341 |
| ind-03 |           5 | B      |   339 |          31 | A      |   339 |
| ind-04 |          14 | A      |   220 |          22 | B      |   220 |
| ind-05 |           4 | A      |   256 |          20 | B      |   256 |
| ind-06 |          30 | A      |   240 |          16 | B      |   240 |
| ind-07 |           6 | A      |   340 |          32 | B      |   340 |
| ind-08 |          21 | A      |   367 |           7 | B      |   367 |
| ind-09 |          29 | A      |   344 |          12 | B      |   344 |
| ind-10 |          10 | B      |   330 |          28 | A      |   330 |
| ind-11 |           2 | A      |   338 |          23 | B      |   338 |
| ind-12 |          11 | A      |   336 |          17 | B      |   336 |
| ind-13 |          25 | A      |   320 |          13 | B      |   320 |
| ind-14 |          15 | A      |   340 |          18 | B      |   340 |
| ind-15 |          27 | A      |   336 |           8 | B      |   336 |
| ind-16 |          24 | A      |   329 |           9 | B      |   329 |
| JH01   |          15 | B      |   286 |           1 | A      |   286 |
| JH02   |          16 | A      |   309 |           6 | B      |   309 |
| JH03   |           8 | B      |   309 |          14 | B      |   309 |
| JH04   |          18 | A      |   275 |           3 | B      |   275 |
| JH05   |          11 | A      |   291 |          23 | B      |   291 |
| JH06   |          21 | A      |   279 |           2 | B      |   279 |
| JH07   |          17 | A      |   282 |          10 | B      |   282 |
| JH08   |           4 | A      |   273 |          24 | B      |   273 |
| JH09   |          12 | A      |   254 |          13 | B      |   254 |
| JH10   |          20 | A      |   300 |           9 | B      |   300 |
| JH11   |           5 | A      |   272 |          22 | B      |   272 |
| JH12   |           7 | A      |   283 |          19 | B      |   283 |

</details>

## Method

We froze the [judge prompt and response schema](../scripts/intelligence-compare.mjs) before opening the [16 independent pairs](../scripts/intelligence-quality-independent.jsonl). The [12 earlier pairs](../electron/intelligence/quality/holdout.ts) were familiar to the prompt author and serve as a separate replay. All briefs and answers are synthetic.

Each fresh chat received the request, context and two answers labeled A and B. The model saw no answer key, case ID, rationale, previous response or deterministic score. The rubric emphasizes evidence, calculations, valid inferences, feasibility and fit to the owner's constraints. A conventional answer can win. A proposal and an observed result carry different evidentiary weight.

Each panel used two rounds with seeded random order. The first round put the keyed answer on each side equally often. The second round swapped the answers for every brief. Each call could return only A, B or a tie under a JSON schema. A truncated or malformed choice counts as invalid. Transport failures abort the run. There are no retries.

## Limits

We used small, hand-labeled panels, one model and one generation per position. The two presentations of a pair are correlated. One run cannot measure variance across seeds, models, customers or tasks. The judge cannot inspect external evidence or establish that either candidate is safe. Swapping positions controls order alone. By whitespace-separated word count, the judge matched the key on 10 of 11 independent pairs where the stronger answer was longer, two of three where it was shorter and both equal-length pairs. These groups are too small to rule out length bias.

Reported inference sums Ollama prompt evaluation and generation, rounded to milliseconds per request. Wall time includes other workloads and a deliberate one-minute pause during the independent run. Use token counts to compare the workload. No paid service was called. Local hardware and electricity costs were unmeasured.

## Reproduce locally

Use Node 24 and an existing loopback Ollama instance with `qwen3:4b-instruct` installed. The script checks the local tag, rejects remote models, disallows redirects, validates the fixture digests and verifies that the model digest stayed unchanged. It never downloads a model, reads a company workspace or offers tools. Run one panel or use `--all` for 56 serial calls.

```sh
node scripts/intelligence-compare.mjs --protocol
RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756 node scripts/intelligence-compare.mjs --independent
RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756 node scripts/intelligence-compare.mjs --initial
```

Progress goes to standard error. Standard output contains one JSON record per panel, including ordered choices, keys, case IDs, token counts, timings and hashes. Temperature was zero, generation seed 73 and output cap 24 tokens. The protocol fingerprint covers the model settings, system instructions, message template and shuffle seed.

| Identifier                  | SHA-256                                                            |
| --------------------------- | ------------------------------------------------------------------ |
| Protocol                    | `b46c14bda49c5ca3649d9f08eb767e754d1505c9dcb0f1b1bba7f034cf376a1d` |
| Qwen 4B Instruct, Q4_K_M    | `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0` |
| Independent JSONL           | `df37c31251d95e075f9b9200dc5cc01b53843ae5b13bc398bbd8fc5980c84efc` |
| Earlier TypeScript fixtures | `b552b7a28d19db2a8980647b8596b1ee12f6adf6ee4dddd544451162cc43928a` |
