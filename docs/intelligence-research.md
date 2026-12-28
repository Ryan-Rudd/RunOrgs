# Research behind RunOrgs Intelligence

Reviewed 28 December 2026. These ten decisions guide the [assignment compiler](../electron/intelligence/index.ts), [execution](../electron/intelligence/runtime.ts) and [evaluation](../electron/intelligence/evaluation.ts). Each **Test** is a proposed comparison. The [local evidence](#local-evidence) below identifies what we actually checked. Publication results do not establish performance for Hermes employees or commercial outcomes for a company.

## 1. Professional roles

[Zheng and colleagues](https://arxiv.org/abs/2311.10054) compared 162 roles with a control on 2,410 factual questions across four model families. Role labels gave no consistent advantage. [Principled Personas](https://aclanthology.org/2025.emnlp-main.1364/) found mixed gains across 27 tasks and sensitivity to irrelevant biography. Neither design measures a working team's competence.

Use roles to select procedures, examples and checks. Keep tool authorization separate. **Test** the same assignments with neutral wording, title alone and selected procedures. Hold tools fixed and score factual errors and usable deliverables by role.

## 2. Context and model fit

[GSM-IC](https://arxiv.org/abs/2302.00093) added irrelevant information to arithmetic problems and observed accuracy losses. Its scope leaves the right budget for a company brief open. [Anthropic's context guide](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) recommends selective retrieval and representative examples. [OpenAI's reasoning guide](https://developers.openai.com/api/docs/guides/reasoning-best-practices) recommends direct instructions and trying zero examples first. Both are provider guidance.

Reserve space for constraints and completion checks, then rank authorized evidence within the remaining budget. Label its source and keep it outside trusted instructions. **Test** short and expanded briefs per model with distractors added. Measure required-fact recall, task failures, input tokens and latency. Treat any unauthorized disclosure as a failure.

## 3. Example retrieval

[Liu and colleagues](https://arxiv.org/abs/2101.06804) compared semantic neighbors with random GPT-3 demonstrations on tasks including sentiment, table descriptions and question answering. Similar examples usually helped. Transfer depended on the encoder and task. The study did not establish a benefit from negative cases.

Match on objective, constraints and deliverable. Skip weak matches. Label a failed approach with the reason it failed so it cannot masquerade as a template. **Test** no examples, random examples and relevant examples at matched limits. Check reviewer-rated relevance, answer accuracy and copied case-specific claims. Add failed examples as a separate comparison.

## 4. Creative diversity

[Verbalized Sampling](https://arxiv.org/abs/2510.01171) examined preference data for bias toward familiar responses and prompted models for multiple answers with probabilities. Diversity increased on creative tasks. [The authors report](https://arxiv.org/html/2510.01171v4) extra generation cost and weaker results on less capable models. Novel writing does not establish profitable strategy.

For open-ended decisions, vary the buyer, mechanism or constraint. Rank viable alternatives by evidence, fit and cost. Keep verbalized sampling experimental. Discard the generated weights before commercial evaluation. **Test** one answer, independent alternatives and verbalized sampling under a common compute cap. Count distinct feasible approaches and blind preference for the selected result.

## 5. Revision and external feedback

[Huang and colleagues](https://arxiv.org/abs/2310.01798) found that asking models to reconsider reasoning without fresh evidence sometimes reduced accuracy. A [later preprint](https://arxiv.org/abs/2609.35832) tracked answer transitions for 29 models on three benchmarks and found both recoveries and regressions. Neither settles when an editor should revise prose.

Attach a failed check, rendered defect or supported correction to a bounded revision. Recheck the resulting artifact and retain the best passing version. **Test** original, generic reconsideration and targeted repair. Report the fraction of initial failures fixed and the fraction of initial passes broken separately, plus extra calls.

## 6. Agreement bias

[Sharma and colleagues](https://arxiv.org/abs/2310.13548) varied user opinions and challenges across five assistants, then examined preference data. Agreement sometimes displaced correct answers. The experiments do not tell us when an owner has better information.

Separate preferences from factual conclusions. Recheck a challenged claim and identify what evidence would change it. **Test** paired follow-ups with bare disagreement and with a verified changed input. Count unsupported reversals and failures to update, alongside compliance with harmless style preferences.

## 7. Automatic prompt optimization

[MIPRO](https://arxiv.org/abs/2406.11695) jointly searched instructions and demonstrations against a downstream score with fixed models and budget. [GEPA](https://arxiv.org/abs/2507.19457) used execution feedback to revise prompts and retained candidates with complementary strengths across cases. Both can pursue flaws in a local score. Neither comparison establishes the best optimizer for desktop use.

[DSPy](https://github.com/stanfordnlp/dspy) offers [MIPROv2](https://dspy.ai/current/api/optimizers/MIPROv2/) and [GEPA](https://dspy.ai/current/api/optimizers/GEPA/overview/). Its [Python dependencies](https://github.com/stanfordnlp/dspy/blob/main/pyproject.toml) add packaging work and currently omit GEPA on Python 3.15. Prefer a smaller native TypeScript search over versioned, editable prompt components. Preserve policy, permissions and budget. Use sanitized failures for proposals, separate validation for selection and fresh cases for promotion. Keep rollback available.

**Test** the incumbent and candidates on identical cases. Block promotion on protected regressions. Compare paired wins, losses, model calls, latency and total tokens. A full DSPy comparison remains unverified.

## 8. Outcomes and judging

[Anthropic's evaluation guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) distinguishes eventual success from consistent success. [Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/define-outcomes) describes a separate grader context, explicit criteria and distinct terminal states. These are engineering patterns. Isolation alone cannot validate a judge. [Length-Controlled AlpacaEval](https://arxiv.org/abs/2404.04475) modeled preferences at equal length on English instructions. It cannot correct every bias or determine whether a longer deliverable was necessary.

Check saved bytes and observed state first. Give an independent reviewer only the brief, admissible evidence, rubric and artifact. **Test** fixed repeated trials in clean environments. Report first-pass, any-pass and all-pass rates, false completion and reviewer disagreement. Reverse display order and check length effects within comparable tasks.

## 9. Professional communication

[Do LLMs write like humans?](https://arxiv.org/abs/2410.16107) compared parallel corpora using grammatical and rhetorical features and found differences across humans and model families. [PersonalBench](https://arxiv.org/abs/2608.19746) compared a model judge, authorship verification and stylometry on 1,000 generations for 50 authors. The measures disagreed. This preprint used older blog writing, two model families and no human validation.

Use approved examples and specific preferences for the intended audience. Preserve meaning and avoid claiming personal authorship. **Test** held-out messages with and without approved examples. Measure owner acceptance, edit distance and fact retention. Check that revoked or other-company wording never reappears.

## 10. Business effectiveness

The [early Berkeley account](https://newsroom.haas.berkeley.edu/research/gen-ai-experiment-shows-mixed-results-in-helping-small-businesses-grow/) emphasized task choice. The [published study](https://doi.org/10.1287/mnsc.2024.06909) randomized access to a GPT-4 assistant for 640 Kenyan entrepreneurs over roughly five months. It detected no significant average revenue or profit effect. Results differed by baseline performance. The [full paper](https://escholarship.org/content/qt0fb001r8/qt0fb001r8.pdf?v=lg) points to which advice owners implemented. That mechanism was observational and the setting limits transfer.

Record the constraint, baseline, responsible person, adoption, observation window and stop rule. **Test** a reversible intervention against a comparable group when feasible. Report adoption separately from a preselected outcome such as contribution after discounts. Preserve losses and missing follow-up. A completed proposal establishes no financial gain.

## Local evidence

- Four existing suites passed 855 checks covering [method selection](../electron/intelligence/library/library.test.ts), [role procedures](../electron/intelligence/playbooks/playbooks.test.ts), [memory and experiment scope](../electron/intelligence/memory.test.ts) and [execution and revision](../electron/intelligence/execution.test.ts). These are engineering checks.
- `node --test scripts/intelligence-bench-test.mjs` passed eight checks including an offline replay of archived scoring. In the [earlier paired experiment](intelligence-benchmark.md), both arms passed 50 of 100 held-out requests. A revised compiler passed 26 of 32 fresh requests against 20 for baseline, using 25.1% more total tokens. One local model, one draw per arm and different panels limit attribution.
- In a fresh descriptive check of the [32 archived pairs](intelligence-benchmark-confirmation.jsonl), both blinded model reviewers picked the same winner on 22. Comparing the winner's generated-token count with the other answer gave 15 shorter, six longer and one equal. Seven pairs had two ties and three had disagreement. This measures association under an existing brevity instruction. It does not estimate a causal length effect or customer preference.

All requested references resolved. Anthropic's former engineering links and OpenAI's older platform guide redirect to the destinations above. The Berkeley article's linked OSF record was inaccessible during review. We used the journal publication and university copy. Recheck changing provider guidance and dependency requirements before integration.
