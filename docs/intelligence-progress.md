# RunOrgs Intelligence implementation checklist

## Baseline

- [x] Inventory workspace, operations, roles, approval queue, computer tools, identity, provider routing, knowledge grants, schemas, UI and existing tests. Trace owner, schedule and manager jobs to the same Hermes ACP worker. Start at local commit `e9dd152`.
- [x] Reproduce lint, build, 265/265 tests including opt-in Chrome and pinned Hermes, and 29/29 Playwright tests before editing. Local log in `qa/intelligence/baseline.log`.
- [x] Review upstream [ACP turns](https://agentclientprotocol.com/protocol/v1/prompt-turn), [SQLite bindings](https://nodejs.org/api/sqlite.html), [Electron security](https://www.electronjs.org/docs/latest/tutorial/security), [Zod](https://zod.dev/api) and [Ollama telemetry](https://docs.ollama.com/api/generate). Keep existing execution and approval boundaries.

## Delivery

- [ ] 2. Versioned operational knowledge and service-side storage.
- [ ] 3. Classify intent, depth, ambiguity, risk and applicability. Test exclusions.
- [ ] 4. Compile bounded briefs for the live coordinator. Preserve restricted retrieval, tool policy and provider selection.
- [ ] 5. Professional playbooks and role procedures. Exercise the priority business, web, research, software, marketing, finance and document workflows.
- [ ] 6. Scoped company intelligence, conflicting evidence and owner decisions.
- [ ] 7. Independent checks, financial calculations, browser verification, revision limits and history.
- [ ] 8. Feedback, approval, scope, expiration, rollback and skill tests.
- [ ] 9. Business initiatives, experiments, research and manager assignments.
- [ ] 10. Desktop settings, expertise, evidence, inspection and review.
- [ ] 11. A–L scenarios, live Hermes examples, paired benchmark and regressions. Keep generated work separate from verified business outcomes.
- [ ] 12. Update README, publish local evidence and limitations in documentation, verify licensing and commit locally. No remote publication.

