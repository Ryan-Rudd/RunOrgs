# RunOrgs Intelligence · Engineering report

[Setup](intelligence.md#try-it-in-a-live-company) · [Hermes assignments](intelligence-revised-demonstrations.md) · [RunOrgs Bench](runorgs-bench.md) · [Research](intelligence-research.md) · [Checklist](intelligence-revision-progress.md)

**The strongest result is a verifiable deliverable.** A real local employee produced an interactive roofing website. Two subsequent instructions went through the same file and approval system without another model call. The service carried an approved design preference into a new assignment after restart. The weakest result is independent judgment. The deterministic reviewer distinguished only 2 of 16 fresh pairs of plausible recommendations. Treat its warnings as leads for review. A clean review does not establish that an answer is true.

[![RunOrgs desktop showing an actual local website, browser captures and download](media/judgment/native/website-inspection.png)](media/judgment/native/website-inspection.png)

## Using the new controls

Open a live company and select **Intelligence → Library**. Filter by [case](media/judgment/native/library-case.png), [professional example](media/judgment/native/library-example.png), [industry](media/judgment/native/library-industry.png) or [rubric](media/judgment/native/library-rubric.png). Use the employee’s [Expertise](media/judgment/native/employee-expertise.png) to inspect their methods. The catalog is available without sending a request to a model.

In [Settings → Intelligence](media/judgment/native/profile.png), choose a prompt profile or keep automatic selection. Examples, alternatives and checks for generic answers are independently controllable. Open **Task details → Assignment details** to compare the [decision and alternatives](media/judgment/native/assignment-judgment.png), [model and prompt](media/judgment/native/assignment-route.png) and [quality findings](media/judgment/native/assignment-quality.png). Leave [feedback](media/judgment/native/feedback.png) and review the proposed wording and scope. A pending record cannot guide another task.

The live desktop test verified persistence after reload, a referenced company preference, a new pending conversation preference and the downloaded website bytes. The advice run used 1,718 tokens and needed owner review. A first website run mistook a positioning workshop for a repair business. The selector now requires trade context or an explicit visual choice. The follow-up used 1,914 tokens and rendered the two actual consulting services. Its [creative rationale](media/judgment/native/website-judgment.png) and [checks](media/judgment/native/website-quality.png) are from that run. The native test saw the [empty version history](media/judgment/native/prompt-versions.png). Service and renderer tests cover populated versions, activation and rollback.

## How an assignment runs

1. **Interpret the request.** The [intent parser](../electron/intelligence/intent.ts) estimates the domain, risk, ambiguity, stakes, depth and whether the owner has settled the scope. It detects exact replies, edits, research needs, structured reports and objections. Low-risk direct edits take the shortest supported path. A proposed change of direction gets an evidence check. The owner’s settled scope takes priority. English phrases can be ambiguous.
2. **Choose relevant context.** The [memory service](../electron/intelligence/memory.ts) rebuilds the approved term index on migration from schema 1 to 2. A temporary [FTS5 index](../electron/intelligence/search.ts) adds stemming when available. A small concept vocabulary relates terms such as churn and cancellations. Only the current organization supplies candidates. Approval, scope, audience, validity, linked experiment eligibility, employee access, relevance and budget constrain the final grant. Conflicts remain visible. The system rechecks the grant before acting. This is lexical retrieval with a fallback index. There is no external vector store.
3. **Assemble expertise.** [Role packs and playbooks](../electron/intelligence/playbooks/) combine the employee’s role and selected methods with a task-specific procedure, required evidence, output and tests. [Principle selection](../electron/intelligence/library/index.ts) checks triggers, exclusions, risk, stage and overlaps. An owner can disable a module. Unknown roles can use a general procedure or an approved local skill. A pack cannot grant tools or certify credentials.
4. **Compare approaches.** The [judgment engine](../electron/intelligence/judgment/) distinguishes 13 decision families. It ranks different actions such as a manual transaction, a partner introduction or a controlled experiment against affordability, buyer access, speed, value, feasibility, distinctiveness, safety and reversibility. Weights are authored judgments. They cannot estimate conversion probabilities. The engine suppresses competing proposals for settled or narrow work. For an objection it can use a short summary of the same employee’s previous eligible answer in that company and thread. It excludes scoped, artifact-bound and review-required results. Prior advice carries no authority.
5. **Fit the model.** The [compiler](../electron/intelligence/index.ts) records a full specification and selects a bounded subset of instructions for Hermes. [Routing](../electron/intelligence/routing.ts) uses the configured connection, model hints, owner preferences and task. Compact, reasoning, research, coding and general profiles have distinct guidance budgets. Exact output contracts take priority. Estimated guidance tokens exclude the rest of the provider request. Experience retrieval selects at most one case, industry and example, up to three total. The specification distinguishes retrieved examples from lessons actually included. Examples are analogies with explicit limits. No customer evidence comes from a worked example.
6. **Execute under policy.** The [coordinator](../electron/runtime/coordinator.ts) retains control of worker scheduling, resource limits, cancellation, approvals and job recovery. The [runtime](../electron/intelligence/runtime.ts) keeps owner data and retrieved material separate from trusted instructions. A catalog link can suggest a public source. The browser still needs authorization for that exact read. Analysis after a read and corrective turns have no tool grants. A requested JSON report is inert, stays out of chat during streaming and cannot become an action. Treat redaction as defense in depth. Keep ledgers and raw provider transcripts private.
7. **Inspect the result.** [Usefulness checks](../electron/intelligence/quality/) test substitution, missing insight, actionability, specificity, judgment, relevance, complexity, evidence, originality, delivery and communication. Inapplicable checks can abstain. [Evaluation](../electron/intelligence/evaluation.ts) separates findings from weighted topic coverage. Pricing and reconciliations use local arithmetic. Sites use real browser checks. With revisions enabled, the service can retry up to three times within a four-attempt ceiling and the daily limit. It stops on a lack of improvement and prefers fewer findings, then higher coverage. A cleaner score can still select a worse answer.
8. **Retain a lesson.** Scoped preferences, corrections, skills, experiment observations and decisions remain versioned. Eligible open business plans can propose a conversation-level assumption with a test and investment consequence. This uses the owner's request and a reviewed decision pattern. No model assertion becomes a fact. Public observations and suggestions require owner review. Repeated proposals are coalesced. Approved corrections can flag recurrence of original wording. Paraphrases can slip through. No outcomes are inferred from a completed job.
9. **Test prompt changes.** The [version service](../electron/intelligence/optimization/) groups recurring review findings in a company’s structured reports. A bounded strategy catalog can propose two candidates. A local CLI runs isolated synthetic trials with separate validation and holdout gates. Activation requires owner action and matches organization, provider, model and scope. Rollback leaves earlier records intact. The optimizer cannot alter permissions, tool behavior or company isolation. [Procedure and results](intelligence-optimization.md).

## Coverage

| Inventory | Measured scope |
| --- | --- |
| Business principles | 296 across nine categories |
| Professional methodologies and execution playbooks | 153 authored methods, each expanded into one of 153 playbooks across nine disciplines. The two counts refer to the same procedures. |
| Employee expertise | 18 specialist profiles, plus a general fallback excluded from the count |
| [Experience](../electron/intelligence/experience/) | 23 sourced cases, 20 strong and weak pairs containing 40 example responses, 10 industry guides |
| Evaluation | 15 rubrics including the general fallback, 11 separate usefulness checks |
| Applicability | 592 principle checks covering one trigger and one exclusion each, plus 153 playbook routing cases |
| Regression and holdout | 32 fixed reviewer regression pairs plus 16 fresh independent pairs. The execution suite separately tests 36 scheduler, service and review cases. |
| RunOrgs Bench | 176 assignments in the bank, including 24 fresh assignments exercised across eight treatments. Four repeated assignments per treatment. |

These totals exclude placeholder records and owner data. The [method guide](intelligence-authoring.md) and [research notes](intelligence-research.md) describe provenance, limitations and criteria. This revision preserves the [Apache 2.0 license](../LICENSE) and adds no npm dependency, model weights or paid service.

## Acceptance scenarios

The [run log](intelligence-revised-demonstrations.md) contains 12 latest assignment records and eight earlier attempts across four builds, including the actual requests, selected examples, objectives, planned questions, generated specifications, sanitized system instructions, answers, review notes, resource use and retained failures. The coordinator ran 26 Hermes turns totaling 50,689 reported tokens and 1,048.96 seconds summed across overlapping attempts. The latest 12 used 14 turns and 27,581 tokens. Calls shared a queued local server, so these times cannot predict standalone latency. No invoice, hardware power or revenue measurement was made.

These are synthetic companies running the real job service with local Qwen 3 4B Instruct on Ollama and pinned Hermes revision `9259d1e5da`. Harness approvals allowed only the matching local files and one exact public URL per authorized research attempt. No buyer was contacted, bill incurred or website published. Questions in a plan do not mean a person supplied an answer.

| Request | What the runs established | What the owner still needs |
| --- | --- | --- |
| [A · Dental receptionist business](intelligence-revised-demonstrations.md#case-a) | The compiler used three approved source notes. The employee proposed a synthetic scheduling pilot and human fallback. A proposed assumption persisted as pending in this conversation. The model invented a willing practice and prototype verification. Review caught a quantitative concern and missed parts of that story. | A real practice, permission and a buying signal. First ask who handled the last missed call and what the practice paid to cover it. Test a booking conflict on synthetic data separately from a paid-trial decision. |
| [B · Roofing site](intelligence-revised-demonstrations.md#case-b) | Three supplied references, a creative direction, an original SVG, generated copy, real HTML and browser receipts. The service used a simple service name when it could not support a more specific headline. | Actual service area, local competitor investigation, offer, job photography and a lead destination. The form saves a local text draft. |
| [C · Receptionist marketplace](intelligence-revised-demonstrations.md#case-c) | The answer proposed manually matching one niche before investing in automation. The revised evaluator flagged missing bypass analysis, fees and unsupported precision. | Verify both parties’ willingness to pay and stay. Reconcile collected fee less acquisition, disputes and support per completed match. |
| [D · Price change](intelligence-revised-demonstrations.md#case-d) | A local calculation gave 99 ÷ 69 − 1 = 43.48% extra paid volume for unchanged revenue. An early draft asserted irreversible losses. The rerun retained the calculation and a cohort test with a contribution stop rule. | Unit servicing costs, acquisition, mix and churn. Revenue parity cannot establish profit parity. |
| [E · Revenue up, profit down](intelligence-revised-demonstrations.md#case-e) | With no statements available, the employee requested comparable periods and a breakdown of direct costs, overhead and mix. The [prior numerical exercise](intelligence-demonstrations.md#case-h2) checks reconciliation separately. | Supply comparable records. No cause was established. |
| [F · Exact edit](intelligence-revised-demonstrations.md#case-f) | The replacement produced a byte-for-byte match to the original with just “Submit” changed to “Get a quote”. Two viewport checks, 2.29 seconds and zero model calls. | The label does not connect a delivery service. |
| [G · Style preference](intelligence-revised-demonstrations.md#case-g) | The approved edit reduced the desktop heading from 78 to 46 px in 1.81 seconds without inference. A new brief after restart retrieved the approved preference and used 46 px. The original already had zero gradients and rounded panels. | Owner taste remains subjective. The fresh draft assumed roof damage. A subsequent copy guard rejects that assumption in a regression test. The historical artifact is unchanged. |
| [H · Marine components](intelligence-revised-demonstrations.md#case-h) | The [GEA page](https://www.gea.com/en/heating-refrigeration/marine/) exceeded the 512 KB read ceiling. A retry using the more specific [Sabroe parts page](https://www.sabroe.com/services-and-support/parts) completed an approved read and analysis. The employee identified a parts-ordering channel and limits on inferring marine suitability. The isolated ledger retained one pending observation. | Get a real requisition, model and serial, written supplier terms, fit confirmation, landed cost and delivery date. One vendor cannot establish buyer behavior or resale authorization. |
| [I · Owner objection](intelligence-revised-demonstrations.md#case-i) | The employee used the prior advice, retained a smaller acquisition test and explained the risk of committing the full budget. It also invented a budget and conversion threshold. The job remained flagged. | Verify actual spend and incremental contribution per booked customer. No ad was placed. |
| [J · Useful versus plausible](intelligence-quality.md) | The deterministic reviewer distinguished 20/20 development pairs, 2/12 initial independent pairs, then 12/12 on replay after tuning and 2/16 on a fresh panel. A [blinded model comparison](intelligence-comparison.md) used both answer orders. | Distinguishing an already-written pair is easier than checking a single answer. The live checker still misses bad denominators and causal leaps. |
| [K · Incumbent competition](intelligence-revised-demonstrations.md#case-k) | Initial replies included an invented analytics product and a later unacceptable data loss threshold. The final run led with switching friction, a single workflow beside the incumbent, authorized export, reconciliation and rollback. These changes show what inversion changed in the proposal. | A named workflow, distribution agreement, access to representative data and evidence of switching intent. No migration was executed. |
| [L · Version trial](intelligence-optimization.md) | A pilot and repeat used 36 local generations on the same six JSON report assignments. In the repeat, baseline and compact scored 92.50 on holdout. The example variant scored 96.25 while using 396.5 mean tokens versus 343.8. Both missed promotion criteria. A separate malformed replay was rejected. | No live version was promoted. The gain was below five points. Test larger independent samples before relying on any candidate. |

### Inspect the deliverables

| Snapshot | Interactive file | Captures |
| --- | --- | --- |
| First draft | [B.html](media/judgment/B.html) | [Desktop](media/judgment/B-desktop.jpg) · [Tablet](media/judgment/B-tablet.jpg) · [Phone](media/judgment/B-mobile.jpg) |
| Exact edit | [F.html](media/judgment/F.html) | [Desktop](media/judgment/F-desktop.jpg) · [Phone](media/judgment/F-mobile.jpg) |
| Feedback applied | [G.html](media/judgment/G.html) | [Desktop](media/judgment/G-desktop.jpg) · [Tablet](media/judgment/G-tablet.jpg) · [Phone](media/judgment/G-mobile.jpg) |
| Fresh assignment after restart | [G2.html](media/judgment/G2.html) | [Desktop](media/judgment/G2-desktop.jpg) · [Tablet](media/judgment/G2-tablet.jpg) · [Phone](media/judgment/G2-mobile.jpg) |

Open each HTML file locally. All four file digests matched their job records. Chrome inspected 1440, 820 and 390 px on full drafts, and 1440 and 390 px on the exact edit. Checks cover menu and service controls, links, labels, local form validation and draft handling, sampled contrast and browser errors. The six layout families use authored components with project-specific alternatives and asset instructions. These captures prove a working local form and responsive behavior for this example. They cannot establish visual originality across arbitrary clients or compliance with every accessibility criterion.


## Comparative results

The [full study](runorgs-bench.md) preserves raw synthetic answers, prompt fingerprints, timing and scoring rules. The 224 local generations used one fixed Qwen model and 61,218 reported tokens. A single independent Codex reviewer saw 69 distinct, shuffled replies for ten subjective cases without the treatment names. The remaining 152 historical assignments were used for offline preparation in this experiment. All providers and tools available to the model were held constant within the trial. The main comparison uses first attempts. Each arm also ran four assignments with a different seed.

| Arm | Strict passes /24 | Accepted unchanged by reviewer /10 | Mean input + output tokens | Strict passes per 1,000 tokens |
| --- | ---: | ---: | ---: | ---: |
| A · Base | 16 | 7 | 93.42 + 32.71 | 5.29 |
| B · Employee role | 15 | 6 | 217.50 + 36.08 | 2.46 |
| C · Detailed generic prompt | 14 | 5 | 142.42 + 41.13 | 3.18 |
| D · Selected principles | 15 | 6 | 120.17 + 36.21 | 4.00 |
| E · Examples | 15 | 4 | 119.75 + 36.38 | 4.00 |
| F · Company knowledge | 16 | 5 | 151.38 + 30.96 | 3.66 |
| G · Full assignment compiler | 13 | 1 | 490.63 + 60.79 | 0.98 |
| H · Offline optimization candidate | 13 | 2 | 500.75 + 49.88 | 0.98 |

The full compiler regressed on this panel. Extra guidance helped a contractor acquisition answer but led to a wrong contrast choice, extraneous arithmetic explanation and a fictional crate rental customer. The offline candidate put a sentence in JSON. H tests the risks of using a candidate widely. The production eligibility gate restricts it to qualified structured reports. The benchmark captured an earlier compiler snapshot during development, without the live arithmetic, website and correction services. The [earlier experiment](intelligence-benchmark.md) found a tie on 100 held-out tasks and 26/32 versus 20/32 on its separate confirmation sample. The task sets and compiler versions differ. Pooling these results would be misleading.

### What changed when the compiler saw the output limit

Every arm received a shared instruction to keep ordinary answers under 45 words. The outer caller did not expose this limit to the compiler when choosing the depth of its instructions. In a separate **post hoc** replay we passed the limit to the compiler through its existing responsibilities field. The employee identity, evidence, owner text, model, seeds and generation caps stayed fixed. This used the identical frozen compiler bundle as G. The short path omits long examples and alternatives. It does not override an explicit format constraint.

| First 24 assignments | Strict passes | Output cutoffs | Input tokens | Total tokens |
| --- | ---: | ---: | ---: | ---: |
| Original G | 13 | 5 | 11,775 | 13,234 |
| Limit visible to compiler | 16 | 1 | 8,405 | 9,246 |

N13, N19, N20 and N24 became passes. N09 regressed by calling unique visitors and total entries contradictory. On the four second-seed repeats the count fell from one pass to zero. Giving the compiler the limit reduced total tokens by 30.1% on the first panel and tied the base model's strict pass count. The base approach still used far fewer tokens. There was no second blind rating of the replay. This diagnosis uses already-seen questions and cannot establish a general improvement. The [28 captured responses](intelligence-budget-results.jsonl) can be replayed offline with `node scripts/intelligence-budget-replay.mjs`.

On the separate [reviewer study](intelligence-comparison.md), Qwen picked the keyed recommendation in both orders on 14/16 fresh pairs. The two consistent errors involved incremental costs and displaced sales. It scored 10/12 in both orders on the familiar set. This is an opt-in offline comparison with two candidate answers. It does not replace the single-answer runtime check or authorize any action.

## Feature status

| Status | Scope and boundary |
| --- | --- |
| **Implemented and verified** | Real local Hermes execution, company grants, scoped retrieval and migration, advisory alternatives, prompt inspection, owner approvals, bounded revisions, local pricing calculations, saved HTML, responsive interactions, exact label replacement, approved preference reuse, pending assumption proposals, offline benchmark replay and guarded version trials. |
| **Implemented but requires live configuration** | A separate installation needs its own pinned Hermes checkout, provider, approved model, employee permissions and browser. Company trials need eligible history, local Ollama and an owner decision. Only synthetic organizations were exercised here. |
| **Partially implemented** | Contextual relevance, transfer from experience, unfamiliar-industry research, evidence checks, aesthetic assessment, commercial judgment and initiative tracking. The browser can read an approved page. It does not autonomously verify a whole market. Assumptions and experiments require real observations. Planning can identify specialists, while the proof restricted delegation. Creative generation uses authored layouts and local vector art. |
| **Blocked by external dependency** | Verification against private accounts, real buyer commitments, operational costs, supplier eligibility and customer outcomes needs access, consent and field evidence. The GEA page remains above the allowed read size. |
| **Not implemented** | Autonomous cross-provider price shopping, an independent production vision critic, unrestricted development environments, automatic promotion from offline wins, prompt optimization for arbitrary websites or every profession, and evidence that these changes improve realized business profits. |

## Reproduction and verification

Use Node 24 and the [local setup](intelligence.md#try-it-in-a-live-company). The first group can run without inference. The regression run also enabled the repository’s real Chrome and pinned Hermes checks. The production build emitted a large-chunk warning.

```sh
npm run lint
npm run build
npm test -- --maxWorkers=2
npx --no-install playwright test --reporter=line
npm run intelligence:checks
npm run intelligence:quality
npm run bench:judgment
node scripts/runorgs-bench-report.mjs
node scripts/intelligence-budget-replay.mjs
```

Verification passed with **1,277 tests across 49 files**, **29 Playwright tests**, and **16 separate benchmark checks**. The offline eight-arm preparation created 1,440 configurations including repeats. Full desktop captures and the two native employee runs are separate from the automated desktop suite.

For isolated model runs, start a loopback-only Ollama service with the local model already installed. Set the variables below to its location and the pinned checkout. No command here installs a model. The website harness approves its synthetic local file. Case H separately authorizes the exact public Sabroe parts page. The test endpoint has been stopped.

```sh
export RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent"
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756
export RUNORGS_TEST_MODEL=qwen3:4b-instruct
RUNORGS_TEST_CHROME=1 npm test -- --maxWorkers=2
npm run intelligence:ui -- --revision
npm run intelligence:ui -- --revision --website
npm run intelligence:revision -- B F G G2 A C D E I0 I K
npm run intelligence:revision -- H
npm run intelligence:trial
```

The [benchmark guide](runorgs-bench.md#reproduce) describes fresh measurements. For an additional short-budget run with the current compiler, use `RUNORGS_BENCH_ID=bounded-new node scripts/runorgs-bench.mjs G --match-budget --live`. The `--frozen` switch requires the exact development-time bundle retained in the original local QA directory. The recorded evidence replays without it.

Raw job ledgers, provider requests and browser profiles remain outside Git. The [exporter](../scripts/intelligence-report.mjs) accepts `--revision` followed by synthetic proof directories in build order. It rejects unrelated suites and removes private identifiers, paths, unlisted URLs and raw source payloads. Review artifacts and redactions before sharing. No remote changes were made.
