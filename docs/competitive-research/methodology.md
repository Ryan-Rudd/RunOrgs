# Method and evidence scale

## Snapshot

We inspected public release histories, official documentation, source paths and selected user reports on 2026-12-28 UTC. Paperclip uses its tagged release. OpenCompany uses the later inspected source snapshot because a matching manifest version alone cannot establish binary equivalence. Provider documentation may change independently. The [source index](sources.md) gives the pins and links.

RunOrgs is evaluated at `8f4b2260c66e7698bb04d45f47bdddff4c4b8b9f`. Links point to repository evidence for convenience. Use `git show 8f4b226:docs/computers.md` or the corresponding path to inspect the original. Later computer and intelligence reports supersede early execution-preview statements in those areas. A scripted demo, a saved configuration and a completed live task carry different weight. New development belongs in [the implementation tracker](../implementation/COMPETITIVE-PARITY.md).

## Reading a record

The unit is an owner-visible capability with a testable outcome. A row groups related integrations where no individual provider operation was established. Each evidence entry names a version or examined snapshot, date, local evidence reference and a boundary. Competitor references link to audit sections with original URLs. Unknowns point to the relevant search area. They make no absence claim.

| Status       | Evidence method and interpretation                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| verified     | `component-test` exercises a specific function. `workflow-test` refers to recorded RunOrgs behavior within its stated fixture and environment.                                                    |
| documented   | `source` identifies a code path or configuration inspected directly or through the linked engineering record. `documentation` identifies an official description. Neither requires a live result. |
| experimental | The project describes an opt-in or changing implementation.                                                                                                                                       |
| partial      | Only an adjacent or narrower capability was established. A `static-check` projects declared data without running upstream code.                                                                   |
| not-found    | The inspected RunOrgs inventory gives no working path for the specified scope.                                                                                                                    |
| unknown      | The audit lacked adequate evidence to classify the behavior.                                                                                                                                      |

The top-level status applies **only to RunOrgs at baseline**. Missing means no working path was established in the inspected scope. Partial means meaningful work remains. Implemented indicates an available implementation or distribution rule without a corresponding workflow result. Verified is limited to the recorded acceptance boundary. Blocked names an external dependency. Intentionally excluded records a deliberate design choice. Acceptance criteria describe further work or regression checks and can exceed the current proof.

Scores are engineering judgments rather than measurements. Owner value ranges from convenience (1) to protecting money, data or completion (5). Complexity ranges from one bounded change (1) to multiple services, providers or trust boundaries (5). Strategic importance ranges from peripheral (1) to essential to the business objective (5). Priority accounts for dependencies. A low-complexity control can outrank a visible product feature. Dependencies indicate prerequisites for the proposed next step, even when an existing subset works independently.

## Maintaining the matrix

Edit [capabilities.json](capabilities.json) with reviewed evidence. Run these commands at the repository root with development dependencies installed.

```sh
node scripts/check-competitive-research.mjs --write
node scripts/check-competitive-research.mjs
```

The [checker](../../scripts/check-competitive-research.mjs) validates the schema, evidence methods, pins, dates, local links, IDs, category coverage, dependency graph and rendered summary. It does not verify external page contents or rerun product tests. Preserve this snapshot when refreshing versions. Recheck sources, update the pins and retain counterexamples in the next review.
