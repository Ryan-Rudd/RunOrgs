# Managing a project

**Business → Today** brings pending approvals, blocked assignments, deadlines, automation failures and recent work together. **All companies** combines the owner's open workspace data. Selecting an item switches to the source company before opening it. The feed uses task timestamps and local records. A recent update to a completed task may affect the 24-hour count. Sample companies contain scripted activity. No model call is needed to view the briefing.

## From a target to a deliverable

1. In **Projects**, add an objective, owner and deadline. Under **Measurement, scope and dependencies**, record the unit, starting value, target and observed value. The observation needs a source. Use a ledger or customer record, and label any estimate in its source. Manual entries are owner assertions. A closed task does not advance this metric.
2. Choose a level and an optional parent. A parent groups work. An objective in **Requires** must be complete to enable new work through this view. Circular references are excluded from the picker. Use the list's timeline order, status board with bulk priority changes, calendar, dependencies, activity or deliverables. The view shares records with Overview. Priority here helps the owner organize the list. It does not preempt an active worker.
3. Use **Assign task here** for live work under the selected employee's ordinary permissions. A model can propose approved child assignments. **Plan work** is for a bounded series of plain reports. Choose assignees, identify earlier submissions and specify required wording only when literal terms matter. Independent steps are eligible together, subject to available workers. Tool actions and desktop work are denied for report turns.
4. Read the delivered report, open the task, request a revision or ask a manager to inspect the submitted text. Add a reason to the decision log. A recorded decision does not approve a provider operation or send a message. A failed constraint check blocks automatic reuse. Revise the brief to request a fresh submission.
5. **Board** prepares two to six independent assessments, followed by one comparison of the actual reports. Include only evidence appropriate for every selected reviewer and the configured model. Inspect the briefs and number of calls before authorizing. The final answer is advice. Use **Records** for [cited company questions](ASK.md) and the relationships behind a decision.

[![Project assignments and evidence from three live turns](../media/business/reports.png)](../media/business/reports.png)

## Execution contract

The [scheduler](../../electron/runtime/coordinator.ts) admits up to 12 report steps in one transaction, with up to six distinct earlier references per step. An identical request can be repeated using the same IDs. A different payload with an existing ID fails. A fresh submission with a new ID is new work. Prior batches can supply only completed reports in the same company and project. Each model receives a new session. Private knowledge and prior conversation text are excluded. Content undergoes redaction and is treated as untrusted. An aggregate over 18,000 characters fails instead of silently shortening the material. Receipts include source identifiers, character counts and digests. Removing an author or changing the provider can invalidate pending work.

Tool-enabled delegation stays within a direct reporting line at each level, up to four ancestors. Independent branches can name four additional distinct reports. Sequential handoff remains separate. A restricted manager cannot authorize a child to perform its own prohibited operation. Reviews recheck lineage and current policies. Project and deadline propagate. A stopped or failed prerequisite prevents downstream report execution. Work already submitted to another system cannot be undone by stopping the local worker.

Deadlines for owner-entered dates use the device’s end of day when the assignment is submitted. Project budget fields are plans. Set strict controls separately in [Finance](FINANCE.md). A roster, assignment status or workspace import cannot grant provider authority. Scheduling is independent of project dates and new submissions do not rewrite prior attempts. Separate human review uses [explicitly shared reports](TEAM.md).

## Limits and tests

There is no general group chat, automatic sign-off, arbitrary dependency expression language, project-specific filesystem or independently authenticated manager desktop. Report inspection does not run arbitrary code or inspect an image. Website and computer verification have separate instruments. The graph is an on-demand owner view of local IDs, titles and events. It does not reconstruct private sessions.

Run `npm test -- src/business/project.test.ts electron/runtime/coordinator.test.ts electron/runtime/submission.test.ts` and `npm run business:ui` after a build. The optional local configuration in [the challenge](CHALLENGE.md) adds an actual panel, receipt inspection and persistence check. [Delegation](DELEGATION.md) tests nested handoffs under approval and changed authority.
