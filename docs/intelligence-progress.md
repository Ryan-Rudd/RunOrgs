# RunOrgs Intelligence implementation checklist

## Baseline

- [x] Inventory workspace, operations, roles, approval queue, computer tools, identity, provider routing, knowledge grants, schemas, UI and existing tests. Trace owner, schedule and manager jobs to the same Hermes ACP worker. Start at local commit `e9dd152`.
- [x] Reproduce lint, build, 265/265 tests including opt-in Chrome and pinned Hermes, and 29/29 Playwright tests before editing. Local log in `qa/intelligence/baseline.log`.
- [x] Review upstream [ACP turns](https://agentclientprotocol.com/protocol/v1/prompt-turn), [SQLite bindings](https://nodejs.org/api/sqlite.html), [Electron security](https://www.electronjs.org/docs/latest/tutorial/security), [Zod](https://zod.dev/api) and [Ollama telemetry](https://docs.ollama.com/api/generate). Keep existing execution and approval boundaries.

## Delivery

- [x] 2. Versioned operational knowledge and service-side storage.
- [x] 3. Classify intent, depth, ambiguity, risk and applicability. Test exclusions.
- [x] 4. Compile bounded briefs for the live coordinator. Preserve restricted retrieval, tool policy and provider selection.
- [x] 5. Professional playbooks and role procedures. Exercise the priority business, web, research, software, marketing, finance and document workflows.
- [x] 6. Scoped company intelligence, conflicting evidence and owner decisions.
- [x] 7. Independent checks, financial calculations, browser verification, revision limits and history.
- [x] 8. Feedback, approval, scope, expiration, rollback and skill tests.
- [x] 9. Business initiatives, experiments, research and manager assignments.
- [x] 10. Desktop settings, expertise, evidence, inspection and review.
- [x] 11. A–L scenarios, live Hermes examples, paired benchmark and regressions. Keep generated work separate from verified business outcomes.
- [x] 12. Update README, record local evidence and limitations in documentation, verify licensing and commit locally. No remote publication.

## Verification notes

- Registry checks cover 296 principles, 153 professional procedures and 18 role packs. Enrollment of a procedure does not grant a new tool.
- The initial model trial exposed word-limit regressions and unsupported actions. Preserve the initial comparison, shorten guidance for explicit formats and run a new counterbalanced comparison.
- The first full assignment run exposed incorrect generated arithmetic, scope pushback and an unusable software answer. Move the arithmetic into local code, check compliance/test claims, preserve the chosen scope and repeat the same cases.
- The verified roofing site and two local edits now have a checked digest chain. An earlier malformed payload failed safely. After repair, replaying the generation, narrow edit, restyle and preference retrieval passed. The native inspector saved the exact checked bytes in a separate Electron run.
- The approved reader first selected index text or a neighboring topic and the model repeated a research proposal. Review-only turns now omit action examples. A locally ranked, bounded excerpt and the latest employee reply matched the required fields in the public creation section.
- The family product assignment exposed contradictory instructions to honor a decision and ask what might change it. The compiler now separates implementation unknowns from settled scope and recognizes an explicit choice of smaller scope.
- The final local verification passed lint, TypeScript, build, 1,140 tests in 44 files with the Hermes and Chrome opt-ins, 29 Playwright cases and 8 benchmark harness tests. The remaining Vite warning concerns chunk size. The Chrome site proof and native UI checks ran separately.
- See [report and reproduction](intelligence.md), [actual runs](intelligence-demonstrations.md) and [benchmark](intelligence-benchmark.md). Checked phases indicate completed development and verification work. Individual feature status and known limits are listed in the report.

## Outstanding work

- [ ] Gather a new independent evaluation panel after the last compiler, evidence selection and answer validation changes. Quantify real correction burden and retain regression cases.
- [ ] Extend research beyond single approved reads. Improve source fidelity and calibration on unfamiliar markets, ambiguous facts, unsupported claims and owner scope.
- [ ] Extend independent verification to more artifact types and subjective design, and test additional configured model routes.
- [ ] Validate business recommendations and experiment outcomes with authorized first-party records before using them for real decisions.
