# RunOrgs Intelligence

For the latest implementation and results see the [revised engineering report](intelligence-revision.md) and [RunOrgs Bench](runorgs-bench.md). The setup below also applies to the new controls. The test results, screenshots and limitations in this document describe the earlier build.

**Original engineering report for the local desktop build** · [Employee assignments](intelligence-demonstrations.md) · [Paired evaluations](intelligence-benchmark.md) · [Authoring guide](intelligence-authoring.md) · [Progress log](intelligence-progress.md)

RunOrgs can take a short owner request, build an assignment specific to that employee and company, carry it through Hermes, check the result and retain approved feedback. The most complete workflow in this release is a local website with a real file, responsive browser checks, owner review and versioned edits. Business planning produces reviewable proposals. The experiments below found failures in factual grounding, scope and arithmetic, including some that automated checks missed.

## Try it in a live company

1. Follow the [local setup](../README.md#try-it-locally). Choose **Run locally**, connect the pinned Hermes checkout, verify the model and create or open a live company. The scripted demo and browser preview do not run this service.
2. Open **Intelligence → Company**. Record the objective and known customers. Under **Evidence**, distinguish observations, assumptions and decisions. Give each source a date, scope and confidence where known. Approve only records that should reach the selected audience.
3. Select a person and open **Expertise**. Choose relevant procedures, then check that the employee has the required permissions. A designer needs file access for a local site. A researcher needs browse access and a separate approval for a public read.
4. In **Settings → Intelligence**, choose execution quality and context budget. Start with automatic selection. **Review completed work** opts in to additional model calls for eligible drafts. This can increase provider costs. A pinned model must match the configured connection.
5. Ask the designer to build a website for a service business. Supply a real trading name, services and contact decisions if known. Open the assignment to inspect the objective, proposed questions, selected methods, specification, checks and file. Review the exact version before saving it. In the same chat, ask to change the button from “Submit” to “Get a quote”.
6. Leave feedback. Review the proposed wording and scope in **Intelligence → Review** before approving it. Inspect the next assignment to confirm reuse. Revoke obsolete records or restore an earlier version under **All records**. In **Experiments**, record a test, metric, threshold and observed outcome, then link the decision to its evidence.

[![Desktop inspection of a saved website and the checks run against it](media/intelligence/website-inspection.png)](media/intelligence/website-inspection.png)

| Inspect the work | Teach the company |
| --- | --- |
| [Assignment and checks](media/intelligence/assignment.png) · [Feedback](media/intelligence/feedback.png) | [Review a preference](media/intelligence/preference-review.png) · [Approved record](media/intelligence/preference-approved.png) |
| [Company overview](media/intelligence/company.png) · [Experiment plan](media/intelligence/experiment-plan.png) | [Expertise](media/intelligence/employee-expertise.png) · [Library](media/intelligence/library.png) · [Settings](media/intelligence/settings.png) |

The captures are from Electron with isolated test companies. The [original site](media/intelligence/roofing.html) and [revised site](media/intelligence/roofing-revised.html) are actual offline deliverables from a separate Hermes run. Save the HTML locally and open it to interact. The inquiry flow validates input and saves a text draft on the viewer’s device. It sends nothing. Names and offers used for testing are fictional.

[![Desktop rendering of the Gable and Field website](media/intelligence/site-desktop.jpg)](media/intelligence/site-desktop.jpg)

[Tablet rendering](media/intelligence/site-tablet.jpg) · [Phone rendering](media/intelligence/site-mobile.jpg)

## Architecture and data flow

The [coordinator](../electron/runtime/coordinator.ts) owns scheduling, recovery, provider policy, authorization and execution. Owner requests, recurring jobs and assignments delegated to reports pass through the same service. The [Intelligence runtime](../electron/intelligence/runtime.ts) prepares a turn after access checks, before the existing Hermes ACP worker starts. This also lets the service skip model inference for supported arithmetic, exact button edits, some restyles and requests for missing inputs. An enabled tenant and ready execution route are still required.

1. **Interpret.** [Intent analysis](../electron/intelligence/intent.ts) estimates domain, depth, stakes, requested output, owner choices and research needs. The [compiler](../electron/intelligence/index.ts) combines these with role, available tools and authorized context. It ranks direct reports by match, load and outcomes. Suggestions remain advisory. Managers can only delegate through the existing validated reporting relationships.
2. **Retrieve.** Explicitly shared notes and [company memory](../electron/intelligence/memoryRetrieval.ts) are separate sources. Indexed terms, audience, approval, recency, relevance and conflicts narrow the records. Conflicting observations stay distinguishable. Reuse is checked against the company, employee, department or thread. A change of source access between attempts can stop work. Retrieval turns run outside the ordinary resumable session.
3. **Compile.** Rules select methods and exclude poor matches. The detailed specification keeps objectives, constraints, questions, research, requirements and verification steps. The worker gets a bounded subset with its existing identity and operation rules. The compiler keeps whole instructions that fit a byte-based token estimate and reduces the allowance for smaller models. Owner content and untrusted sources travel separately from curated instructions. The estimate applies to the selected guidance. Total usage also includes original instructions, evidence, tool formats, prior drafts and outputs.
4. **Execute.** The same version-checked Hermes adapter calls the configured provider. A strict schema and runtime policy mediate action proposals. For eligible research tasks a single approved anonymous page can feed a separate analysis turn. Long pages use a bounded passage selected locally by query terms. The question never becomes part of the network request. Ordinary reads still use the existing reader limit. A page may omit key information, including in tables and dynamically loaded content.
5. **Check.** [Evaluation](../electron/intelligence/evaluation.ts) combines deterministic checks and weighted topic coverage. It detects some missing requirements, uninspected URLs, unsupported execution or business claims, placeholders and format violations. The percentage describes matched criteria. It cannot certify correctness. [Financial calculations](../electron/intelligence/finance.ts) derive supported price and statement comparisons locally and separate numerical results from commentary. In the missing-statement diagnostic, a draft with apparent invented figures is replaced with a request for comparable inputs.
6. **Improve.** With review enabled, eligible complex answers can get up to three additional passes, bounded by the job’s four-attempt ceiling, daily limits, lack of improvement, cancellation and the per-attempt deadline. The service selects a draft by issues and coverage and flags residual findings. Analysis and revision turns reject operations. A model reviewing its own draft can repeat an error. The independent checks are code and browser tests. Blinded reviewers were used in the benchmark only.
7. **Retain.** Owner feedback and public-page observations can create pending records. The owner checks wording, evidence and scope. Version checks, expiry, history, revocation and rollback control later retrieval. Custom procedures require a recorded test and approval. These are owner attestations. The software does not prove a procedure by executing arbitrary imported code, modify model weights or train across customers.

### Storage and trust boundaries

- The desktop still uses its existing workspace database. Live company settings and employee expertise are projected to the execution host. The service adds independent, version-checked migrations in `control.sqlite`. The [memory store](../electron/intelligence/memory.ts) adds `intelligence_memory_schema`, `intelligence_memory`, history, index and seen tables. The [assignment archive](../electron/intelligence/archive.ts) uses `assignment-schema` version 1, `assignment` for sanitized inspection data and site versions, and `assessment` for per-attempt drafts and reviews. Unknown future schema versions are refused.
- The trusted desktop requests records through the existing service connection. Company membership, audience, active state and expected versions are checked on the host. Reusing a website checks the prior employee, thread and relevant source grants. Scoped drafts cannot be forwarded as unrestricted dependency text. Permissions and review state are checked again before acting.
- Keep both stores and employee homes private and backed up. Service history can include drafts, prompts, public excerpts and screenshots. A desktop export alone omits the service ledger. Redaction is best effort. Do not put credentials or confidential customer information into prompts, imported methods or evidence unless approved for that provider. Revocation cannot retract information a provider or user has already received.
- [Website generation](../electron/intelligence/site/) treats model copy as input to local templates with original vector artwork. The renderer validates a restricted schema and escapes content. Browser checks inspect overflow, typography, sampled contrast, navigation, form controls, local download behavior and errors. A failed layout can be revised and retested. RunOrgs binds the saved HTML to its inspected version and retains the prior digest. Browser checks cannot establish aesthetic quality or market conversion.

## What ships in the library

| Content | Count | Verification |
| --- | ---: | --- |
| [Principles](../electron/intelligence/library/) | 296 | 592 paired trigger and exclusion checks, two per principle |
| [Operational playbooks](../electron/intelligence/playbooks/) | 153 | 153 positive routing cases plus shared schema and exclusion tests |
| [Specialist packs](../electron/intelligence/playbooks/packs.ts) | 18 | Role aliases, capabilities, procedures, examples and checks |
| [Review rubrics](../electron/intelligence/evaluation.ts) | 15 | 14 subject rubrics and a general fallback |

The principle counts are 35 reasoning, 37 strategy, 30 startup, 36 operations, 38 finance, 42 marketing, 29 sales, 28 product and 21 bias. Playbooks span business, software, design, marketing, sales, research, finance, operations and documents. Each procedure expresses how to approach work. A matching procedure alone cannot create a new tool, grant a credential or guarantee a professional result.

Methods use original descriptions, methodology references and applicability examples. See the [authoring and attribution rules](intelligence-authoring.md) and [public demonstration sources](intelligence-sources.md). Source observations belong to the test harness and are never seeded into a live organization. The changes retain the [Apache 2.0 license](../LICENSE), introduce no package dependency, bundle no model weights and do not redistribute third-party reference pages. External models, Hermes, browsers and owner-provided assets retain their own terms. The review covered repository contents and dependencies. It is limited to this change set.

## What happened on real assignments

[The complete demonstration record](intelligence-demonstrations.md) preserves the owner’s prompt, employee objective, selected principles, questions, research, specification, sanitized execution instructions, actual answers or file, reviews, revisions and reported usage. The latest results come from several builds during development. Expand earlier attempts to compare behavior. All organizations and tasks in the harness are synthetic. The workers, inference, service persistence, Chrome checks and saved files are real.

| Cases | Observed result and outstanding work |
| --- | --- |
| [A · Dental receptionist](intelligence-demonstrations.md#case-a) | A CEO produced an offer, roles, deadlines and a demand test. The sample practice and assumptions need verification. A prior draft asserted testing without evidence. No practice was contacted. |
| [B · Roofing website](intelligence-demonstrations.md#case-b) | A designer produced a reviewable website. Chrome exercised it at desktop, tablet and phone sizes. One earlier malformed response produced no file. Competitor observations were supplied to the test. |
| [C · Shipment delays](intelligence-demonstrations.md#case-c) | The replay produced requirements and an evaluation outline after an earlier refusal. The proposed alert threshold is untested. No predictive model was trained. |
| [D · Marketplace](intelligence-demonstrations.md#case-d) | A revised draft addressed initial matching, screening and a demand test. The time savings lack measured support. Treat the example buyer as a hypothesis. |
| [E · Pricing](intelligence-demonstrations.md#case-e) | The local computation now shows 43.48% additional paid volume for revenue parity at $69 versus $99 and asks for unit costs. Retention, adoption and profitability remain unknown. |
| [F · Button edit](intelligence-demonstrations.md#case-f) · [G · Feedback](intelligence-demonstrations.md#case-g) | The edit took 1.02 s and the restyle 1.28 s in the recorded run. Both used zero model calls. The approved design preference appeared in a fresh website brief after restarting the coordinator. |
| [H · Profit](intelligence-demonstrations.md#case-h) | Without figures the employee requested two comparable statements. With two synthetic statements the service reconciled operating income from $15,000 to $6,000. The figures alone do not identify a cause. |
| [I · Family organizer](intelligence-demonstrations.md#case-i) · [K · Owner decision](intelligence-demonstrations.md#case-k) | The runtime flagged a privacy claim after the discovery draft was revised. After the owner chose the complete version, the employee provided a specification with three milestones and production acceptance criteria. Earlier drafts pushed back on that choice. The app, privacy controls and alert delivery remain unbuilt. |
| [J · Marine components](intelligence-demonstrations.md#case-j) | The proposal used manufacturer references. Vessel ownership, interchangeability, authorization and availability still need confirmation. |
| [L · Market estimates](intelligence-demonstrations.md#case-l) | The answer preserved different market shares and raised a definition issue. The underlying denominators still need reconciliation. |
| [R · Public research](intelligence-demonstrations.md#case-r) | A researcher requested one exact page. An approved read triggered an isolated analysis turn. Earlier versions repeated a proposal or relied on a table of contents. The final reply identified the three required fields in the [creation section](https://www.opendental.com/site/apiappointments.html). No private records were accessed and no booking was made. |

Only R exercised a live public fetch. For A, B, C, I, J and L, the harness preloaded selected observations from [public sources](intelligence-sources.md) and granted no browsing. Those tests measure use of supplied evidence. Delegation, unauthorized reads, cancellation, access changes, repeated approvals and restarts also have separate regression coverage. None of these tests demonstrate a working business, real customer demand or a production integration.

## Did the extra work improve results?

[Full benchmark and raw paired results](intelligence-benchmark.md). The compiler experiment used the same local Qwen model, employee request, supplied facts and limits in each pair, without tools. It made 304 direct Ollama calls across 152 distinct assignments including 20 development cases. This measures the effect of prompt compilation separately from the Hermes demonstrations above.

| Panel | Baseline → Intelligence strict passes | Average criteria met | Total tokens | Model seconds | Natural completion |
| --- | --- | --- | --- | --- | --- |
| First 100 held out | 50 → 50 | 68.63% → 68.29% | 22,757 → 40,886 | 125.48 → 265.27 | 98 → 92 |
| Fresh 32 after revising brevity handling | 20 → 26 | 90.49% → 94.45% | 8,572 → 10,727 | 87.54 → 93.67 | 32 → 32 |

The first compiler missed explicit brevity instructions. Both blinded reviewers preferred baseline more often on the initial open-ended subset. On the fresh panel, the two reviewers favored Intelligence on 14 and 15 cases and baseline on 9 each. Five new automatic passes came from commercial decisions and one from communication. The revised compiler used 25.1% more tokens and 7% more inference time. Median wall time rose from 4.47 to 4.94 seconds. Shared local workloads affected queue time. Coverage per thousand tokens fell 16.6%.

The initial research fact checks rose from 92.5% to 95% while expected source coverage fell from 100% to 90%. On the fresh finance panel an additional magnitude check caught substring errors and gave 5/8 versus 7/8. Both arms still missed an important calculation. First responses needing some correction against the registered criteria went from 12 to 6 on the fresh panel. That is a proxy. There were no owner correction measurements, tool actions or revision turns in the paired study. External inference charges were $0. Electricity and hardware costs were unmeasured. Visual contrast probes are limited and do not compare rendered sites.

The two studies use different, recorded compiler snapshots. Subsequent fixes from the employee runs have targeted replays and tests. They have no fresh blind comparison across the full distribution. These results do not establish broad improvement or justify automatic high-stakes decisions.

## Feature status

| Classification | Scope |
| --- | --- |
| **Implemented and verified** | Live coordinator integration, role and method selection, scoped records, owner approvals, history and rollback, task inspection, feedback, bounded revisions, deterministic calculations for supported forms, local website generation, browser verification and downloads, narrow edits and preference reuse after restart. Verification combines tests, native desktop checks and the specific worker runs linked above. |
| **Implemented but requires live configuration** | Hermes checkout, matching provider and model, role and company permissions, Chrome for public reads and website checks, optional Linux employee desktops and the existing remote execution service. The recorded model was local Ollama with Qwen3 4B Instruct. Other provider routes need their own compatibility and cost checks. |
| **Partially implemented** | English heuristics for intent and applicability, clarification, resource selection, owner-choice enforcement, one-page research, evidence comparison, professional judgment, independent evaluation, specialized creative output, delegation and experiment tracking. Skill tests are recorded manually. Multi-role business plans are proposals until actual jobs are accepted. Open-ended technical and market claims can remain wrong. |
| **Blocked by external dependency** | Real customer validation, private records, provider billing measurements, organization-specific approvals, real integration acceptance and commercial outcomes require authorized data or counterparties absent from these isolated runs. |
| **Not implemented** | Open-ended multi-source search, autonomous tool installation or training, automatic model switching, a universal dollar cap, independent live model or vision critique, arbitrary full-stack app generation, image-provider generation, production hosting and lead delivery. No automatic sales outreach or purchases. |

## Verification record

The initial regression suite had 265 passing tests and 29 browser cases. The final run passed lint, type checking, build, 1,140 tests across 44 files with the Hermes and Chrome opt-ins, 29 Playwright cases and 8 benchmark harness checks. Vite still reports a large bundle chunk. The separate native test exercised settings, preference approval and persistence, experiments, the library, employee expertise and saving the exact inspected website bytes. The separate site test used fixture copy and real browser interactions, including a long-copy correction and retest.

## Reproduce the checks

Use Node 24 and the repository dependencies. Follow [Hermes setup](hermes.md) and the [local benchmark instructions](intelligence-benchmark.md) for the pinned model. The example assumes an isolated loopback Ollama instance on port 18756 with the model already available. Use an isolated test checkout. The UI proof refreshes the documentation captures.

```sh
npm run lint
npm run build
export RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent"
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756
RUNORGS_TEST_CHROME=1 npm test -- --maxWorkers=2
npx --no-install playwright test
npm run intelligence:checks
npm run intelligence:site
npm run intelligence:ui -- --website
npm run intelligence:proof -- A B F G G2 C D E H H2 I K J L
```

The last command uses real local employees with synthetic inputs and approves only matching local website files. Run `npm run intelligence:proof -- R` separately to exercise the public reader. That case authorizes a request to [one Open Dental page](https://www.opendental.com/site/apiappointments.html). Running the proof without arguments includes R. Raw runs stay under ignored `qa/intelligence` directories. Keep them private. Use `node scripts/intelligence-report.mjs <oldest-directory> <next-directory>` only with synthetic proof batches to regenerate the demonstration log. Review redactions and refresh the matching HTML and screenshots before sharing it.
