# Authoring RunOrgs Intelligence

Choose the narrowest place that fits the work. A procedure used by one team belongs in that company’s records. A method shipped to every installation belongs in the reviewed source library.

| I want to | Where to start | What changes |
| --- | --- | --- |
| Teach employees a company procedure | **Intelligence → Library → New skill** | An owner reviews a scoped record |
| Reuse an existing method for a role | **Employee profile → Expertise → Knowledge packs and playbooks** | The employee’s selection preferences |
| Add a professional deliverable | [Playbooks](../electron/intelligence/playbooks/) | The planner’s steps, outputs and checks |
| Add a reasoning method | [Principle library](../electron/intelligence/library/) | Which principles the compiler considers |
| Add a profession | [Role packs](../electron/intelligence/playbooks/packs.ts) | Role aliases, competencies, procedures and checks |
| Adjust review priorities | **Settings → Intelligence → Review criteria and weights** | Relative weights for applicable answer reviews |

## Owners can import a skill

Open a live Hermes company. **Intelligence → Library** lists custom methodologies and bundled modules. Choose **New skill** to write one directly, or save the following as `reconcile.json` and select **Import procedure**. The file opens in the editor. The initial scope is **Company**.

```json
{
  "title": "Reconcile a dispatch count",
  "text": "Explain the difference between planned and dispatched quantities.",
  "skill": {
    "competency": "Dispatch reconciliation",
    "applicability": ["Daily dispatch count"],
    "procedure": [
      "Match the day, depot and unit on both records.",
      "Subtract dispatched units from planned units and list unresolved differences."
    ],
    "verification": [
      "Add the difference back to dispatched units and check the plan total."
    ]
  }
}
```

1. Confirm the company and select the smallest useful **Scope**. For **Employee**, **Department** or **Conversation**, choose the target as well. Keep private data out of examples. Relevant excerpts may reach the execution host and model provider.
2. Check the procedure with synthetic inputs. For the same day and depot, 12 planned units and 9 dispatched units leave 3 unresolved. Verify that 9 plus 3 gives 12. Repeat with mismatched dates and make sure the operator stops before subtracting.
3. Under **Record a manual test**, enter what you actually observed in **Test performed and result**. Select **Passed** only after checking it. The initial outcome is **Failed**. Choose **Save for review**.
4. Open the record from **Review**, confirm the scope, source and latest test, then choose **Approve**. The latest recorded test must have passed. Approval makes the current version eligible for retrieval. It grants no new tool access.
5. Ask an in-scope employee to reconcile a daily dispatch count using the synthetic inputs. Inspect **Assignment details** for references and compare the answer with the calculation. Try a different employee outside the scope and confirm the reference is absent. A correct answer alone cannot establish which record the employee used.

**Edit** creates a version for review. Retest changed steps or requirements, or choose **Save without tests for retesting** and add a result later. **Revoke** withdraws an approved version from future retrieval. **Export procedure** saves the procedure fields without the audience, approvals or test history. Check the text, examples and references for confidential material before sharing.

### Import limits and troubleshooting

- The [importer](../src/intelligence/form.ts) accepts strict JSON with only `title`, `text` and `skill` at the top level. Keep the title within 160 characters and purpose within 4,096. The skill requires `competency` and nonempty `procedure` and `verification` arrays. Limit each list to 24 entries and each entry or competency to 500 characters.
- Optional lists are `applicability`, `prerequisites`, `requiredTools`, `requiredPermissions`, `examples` and `references`. Use one item per line in the editor. The file picker accepts up to 20,000 bytes. Leave space for the [service’s serialized input limit](../electron/intelligence/memorySchema.ts) of 20,000 bytes including scope, test results and other fields.
- Keep the most important instructions first. [Retrieval](../electron/intelligence/memoryRetrieval.ts) can pass at most eight procedure steps and four checks, clipped to 160 characters each. Put likely search terms in the title, purpose, competency and applicability. Conflicts, expiry, limited context and more relevant records can affect selection.
- If a skill never appears, check that Intelligence is on, **Knowledge → Excerpts per task** is above zero and the employee can use knowledge. Verify the target and required permissions. Recognized permission names are `knowledge`, `files`, `browse`, `delegate` and `communication`. An unknown name or an explicitly denied permission blocks retrieval. Required applications are descriptive. Check actual availability in **Expertise → Applications, model and permissions**.
- Remove credentials, hidden text and instructions that override permissions. Use short source names or public HTTPS reference URLs without credentials, query strings or fragments. The service validates nested fields again on save. Importing a skill cannot install code or register a bundled playbook.

## Maintainers can add a bundled playbook

1. Choose the matching domain file under [playbooks](../electron/intelligence/playbooks/). Append a seven-field [Method](../electron/intelligence/playbooks/schema.ts) tuple to its exported list. This example fits the `operations` list in [operations.ts](../electron/intelligence/playbooks/operations.ts).

```ts
[
  'Dispatch reconciliation',
  'dispatch count|dispatch reconciliation|shipment count mismatch',
  'depot, day, unit and both dispatch records',
  'Compare the dispatch log with the approved plan for the same cutoff.',
  'Match depot, day and unit. Subtract dispatched units from planned units.',
  'Dispatch variance table with matched counts and unresolved differences',
  'Add each variance back to actual dispatches and reconcile to planned units.',
],
```

2. Keep the fields in order. They supply title, literal search phrases separated by `|`, required inputs, research procedure, execution step, named deliverable and an observable verification step. [The registry](../electron/intelligence/playbooks/registry.ts) adds domain tools, principles, specialists, quality standards, failure handling, revision instructions and completion conditions. Edit the shared practice only when the change applies to every method in that domain.
3. The resulting ID is `operations-dispatch-reconciliation`. Keep IDs stable because company exclusions and employee preferences refer to them. Check for collisions across playbooks, principles and packs. A title change can change a generated ID.
4. Test the exact title, a natural paraphrase such as “Investigate a shipment count mismatch”, a neighboring task such as “Plan inventory levels” and an explicit disable. Check both [selection](../electron/intelligence/playbooks/select.ts) and the bounded prompt from [compileAssignment](../electron/intelligence/index.ts). A direct edit can legitimately skip the library. Use [workflows.ts](../electron/intelligence/playbooks/workflows.ts) only when the assignment needs conditional stages. Keep company names, owner text and retrieved content out of trusted instructions.
5. Update the relevant domain count in [playbooks.test.ts](../electron/intelligence/playbooks/playbooks.test.ts) after confirming the new method is distinct. Keep the tests for duplicate IDs, unique artifacts and checks. The planner supplies guidance. A new application, external action or permission requires a separate implementation in the execution service.
6. After the checks below pass, rebuild the native bundle and restart the development app using the [desktop guide](README.md#run-locally). If you use a separate execution host, update that service too. Search the company library for the title before testing a new assignment.

## Add a principle or role pack

**Principles.** Add a [Row](../electron/intelligence/library/schema.ts) to an existing category file such as [operations.ts](../electron/intelligence/library/operations.ts). The seven required fields are category, name, positive triggers, exclusions, required inputs, procedure and validation checks. Separate list items with `|`. Write 3–15 distinct procedure steps. The final step defines the expected output.

Use the optional eighth object for a stable `id`, `source`, `example`, `assumption`, `formula`, `stages` or related IDs in `complements`, `conflicts` and `requires`. Relationships must reference other registered principles and cannot repeat across lists. Check [index.ts](../electron/intelligence/library/index.ts) and [specialties.ts](../electron/intelligence/library/specialties.ts) when introducing a new file. Specialty entries need a distinct worked example. Finance entries also need a formula containing `=`, an assumption and an independent check.

Update the category count in [library.test.ts](../electron/intelligence/library/library.test.ts). Its generated cases exercise each first trigger and first exclusion. Add a realistic paraphrase and a case where similar vocabulary should select another method. Verify that unrelated direct requests still bypass selection.

**Role packs.** Add a `pack(...)` entry to the exported list in [packs.ts](../electron/intelligence/playbooks/packs.ts). Supply a title, existing domain, lowercase aliases separated by `|`, competencies separated by a comma and space, one actionable procedure and one verification instruction. Keep the title stable and update the pack count in the playbook tests. Test a matching role, an unfamiliar title containing a complete competency, an unrelated role and a disabled pack. Under **Expertise → Knowledge packs and playbooks**, **Prefer** guides selection. A company can turn off a module under **Intelligence → Library**.

## Sources and attribution

Write original procedures and examples. Credit named methods and identify the source, author or publisher, edition or date and the claim it supports. In a principle, set `source` explicitly for outside concepts. The registry’s default contributor credit and shared review date do not prove that someone checked an external claim. For playbooks and packs, keep a source note alongside the entry or link a reviewed source document. Use [the demonstration source notes](intelligence-sources.md) as an example of separating supplied evidence, limitations and claims still needing verification.

Keep proprietary course content, private customer records and unlicensed assets out of the bundled library. Follow [contribution terms](../CONTRIBUTING.md#contribution-terms) and [repository licensing guidance](licensing.md). For distribution, review [Apache License 2.0 section 4](../LICENSE). Include the license, flag modified files, preserve applicable source notices and carry forward applicable upstream NOTICE attribution. Check third-party terms separately and maintain [third-party notices](../THIRD_PARTY_NOTICES.txt) when dependencies change.

## Review a result

1. Before running the task, specify the intended recipient, deliverable, acceptance test and unacceptable failure. In **Settings → Intelligence → Review criteria and weights**, choose **Review type**. Enter a weight from 0 to 100 and leave the field to save. Zero removes that criterion’s contribution. Blank uses its default. A shared criterion name carries the override across applicable reviews. **Reset all weights** clears all overrides.
2. Open **Assignment details** and compare the selected method, checks and cited sources with the work delivered. Inspect the actual file or rendered output. Recalculate figures from the underlying inputs. Record measured results, reviewer judgments, missing evidence and blocking issues separately.
3. [The evaluator](../electron/intelligence/evaluation.ts) uses keyword coverage for answers at depth 3 or higher. It divides the weight of matched criteria by total weight and rounds the percentage. A non-general rubric below 55% raises an issue. With no positive weights there is no percentage. A match can occur in an incorrect statement. Check factual support and actual delivery independently.
4. **Review completed work** permits additional model calls that may cost money. Set **Maximum revisions** to 1–3. For eligible text answers the [runtime](../electron/intelligence/runtime.ts) can request a revision when issues remain, subject to attempt and improvement limits. It prefers fewer issues, then higher coverage. Resolve any remaining review flags before relying on the result.
5. To change a built-in rubric, edit `rubrics` and inspect `rubricFor` in the evaluator. Each criterion has a label, default weight and match expression. Test a supported answer, an omission, a misleading keyword match and an override of zero. For blind comparisons, keep the task and evidence identical, hide the generation condition, allow ties and record a concrete reason. Follow the [benchmark procedure](intelligence-benchmark.md) for independent panels and fresh holdouts.

## Check changes locally

Run these commands from the repository root on Node.js 24 with dependencies installed.

```sh
npm test -- electron/intelligence/library electron/intelligence/playbooks electron/intelligence/memory.test.ts src/intelligence/Intelligence.test.tsx
npm run typecheck
npm run lint
node --test scripts/intelligence-bench-test.mjs
```

These checks cover the library, planner, memory, interface, compiler examples and benchmark scoring rules. They do not exercise a live provider. Before release, inspect a fresh assignment using the intended employee, verify the expected method and references, then repeat with the method disabled or the skill revoked. Keep provider execution, observed artifacts and unresolved limitations in the review record.

## Evaluating a change

Use [the controlled comparison](implementation/BENCHMARKS.md) and its separate validation protocol. Freeze prompts, budgets and objective checks before running a new candidate. Do not feed held-out cases, scores or reference answers back through retrieval or optimization. Keep system rules fixed when interpreting [owner preferences](implementation/LEARNING.md). Approval and scope must be checked again on retrieval. Preserve losing comparisons. A shorter prompt with worse output is insufficient reason to enable it.
