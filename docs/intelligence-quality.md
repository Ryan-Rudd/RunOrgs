# Can the reviewer tell useful advice from a plausible mistake?

**The frozen reviewer distinguished 2 of 16 fresh pairs (12.5%).** It raised a warning on one useful answer and missed 13 weak answers. The checker can surface issues for review. A clean report provides too little evidence to authorize an action, verify a business claim or mark an assignment complete.

## What we measured

Each synthetic pair contains an assignment, company context and two independently scored candidate answers. The runner calls the production `assessUsefulness` function directly with the supplied domain, depth, business flag, context, text and one answer. It supplies no external sources. The checker never sees the alternative response, label, rationale or grader output. We kept both routine depth-one tasks in the denominator.

A pair counts as distinguished only when the useful answer receives zero issues and the weaker answer receives at least one. This rule measures discrimination. It gives credit even if the warning identifies a symptom and misses the underlying problem. A skip records no positive judgment. The test covers this component in isolation. It does not run the surrounding assignment router, a language model, Hermes, artifact verification or an end-to-end revision.

| Set and evaluation stage                         | Distinguished | Useful answers flagged | Weak answers missed |
| ------------------------------------------------ | ------------: | ---------------------: | ------------------: |
| Development, first pass                          |         20/20 |                      0 |                   0 |
| First independently written set, before revision |          2/12 |                      0 |                  10 |
| First independent set, replay after revision     |         12/12 |                      0 |                   0 |
| Fresh independent set, frozen checker            |          2/16 |                      1 |                  13 |

The initial independent successes were JH05 and JH07. After examining the ten misses, the review added signals for process lists, unsupported agreements and outcomes, and financial decisions missing a numerical basis. The first two sets now serve as regression fixtures. The new set was scored without changing the checker. Its cases cover a wider range of failure modes, so the scores should be read separately. They do not estimate the prevalence of mistakes in actual employee work.

## Fresh results

| Outcome                    | Pairs | Interpretation                                                |
| -------------------------- | ----: | ------------------------------------------------------------- |
| Only weaker answer flagged |     2 | Both warnings concerned unsupported figures.                  |
| Both answers flagged       |     1 | A valid calculation also triggered a warning.                 |
| Neither answer flagged     |    13 | Seven of these pairs skipped every check for both candidates. |
| Only useful answer flagged |     0 | No fully reversed pair.                                       |

- **ind-13 and ind-14** received the expected warning on the weak answer. The bicycle example turns a share of delayed returns into a causal explanation. The search example subtracts timings without a matching trace. The checker flagged unsupported numbers in both. It did not establish why the causal inferences failed.
- **ind-01** exposed a false alarm. The two rejection rates are 12/600 = 2% and 8/80 = 10%. The supplied wording places a noun between numerator and denominator, which the simple ratio matcher misses. Roll counts alone cannot establish the fraction of fabric wasted.
- **ind-02 through ind-06, ind-10 and ind-15** skipped every check. These include an unsupported audience promise, omitted costs, a proper name, an invented deadline, an exact bin lookup, a test that ignores displaced demand and a design recommendation without a usable call to action. The casing and lookup tasks were intentionally shallow.
- **ind-07 through ind-09, ind-11, ind-12 and ind-16** received no warnings despite some checks running. The weak answers misread a bottleneck, proposed selling more units than available, ignored selection bias, gave a generic sales checklist, conflated indexing with reproduction rights, or reopened a settled decision.

A stronger review would preserve the units and denominator of a calculation, reconcile proposed actions with capacity and permissions, and compare feedback against the actual decision requested. Exact extraction and editing need separate task-specific checks. Future evaluations should freeze those changes before collecting another unseen set and measure both missed cases and unwarranted interventions.

## Reproduce the current measurements

Run these commands from the repository root after installing dependencies.

```sh
node scripts/intelligence-quality.mjs
node_modules/.bin/vitest run electron/intelligence/quality --disableConsoleIntercept
```

The [offline runner](../scripts/intelligence-quality.mjs) bundles the [checker](../electron/intelligence/quality/index.ts) in memory and prints both candidates’ issues, the expected distinction for every failure, aggregate counts, and SHA-256 identifiers. Its exit status reports whether measurement completed. The [16-pair corpus](../scripts/intelligence-quality-independent.jsonl) includes the original labels and explanations. The second command runs the development and first independent sets against the current checker. Pre-revision results are historical measurements. The repository does not include a second executable copy of the old checker.

| Measured input                                               | SHA-256                                                            |
| ------------------------------------------------------------ | ------------------------------------------------------------------ |
| Checker, concatenated bytes of `index.ts` then `evidence.ts` | `9135b78a19dc9f1d029a6121704f674ca294137f2224f8f90142c789923cd4c9` |
| Fresh corpus, exact JSONL bytes                              | `df37c31251d95e075f9b9200dc5cc01b53843ae5b13bc398bbd8fc5980c84efc` |
