# Live nested delegation · acceptance E

The [delegation proof](../../scripts/competitive-delegation.mjs) gives the fictional company Cove Desk one owner assignment. Its goal is to compare two scheduling products against a small evidence set and identify what remains unknown about buyer demand. This complements the [multi-employee report exercise](../../scripts/business-challenge.mjs), which separately tests a writer, a reviewer, a revision and file sharing.

## Scope

- The owner submits one job to Eleanor Hayes, the CEO. The request specifies the management chain and asks for delegation. It does not supply either worker’s action payload.
- Kai Morgan, the review manager, reports to the CEO. The research analyst and call flow specialist report to Kai. The manager chooses between these employees.
- Only the CEO and manager can propose a handoff. The harness inspects each real pending decision and approves only a single internal delegate action to the expected direct report concerning both products. Two scripted decisions stand in for owner approval.
- Desktop, browsing, drafting, file creation and external communication permissions are disabled. No customer or contact records are sent to a worker. A synthetic internal marker in an unshared note must remain absent from every worker prompt.
- A version-bound note shared with the analyst contains two public vendor observations from the [company fixture](../../scripts/challenge-company.mjs) and an explicit statement of missing demand evidence. The [Weave](https://www.getweave.com/ai-receptionist/) and [Arini](https://www.arini.ai/) observations are supplied research material. No live website reads or independent validation of vendor claims take place in this exercise.

## Authority and restart checks

Immediately before approving the manager’s handoff, the harness closes the coordinator and copies the checkpoint into two isolated test directories. One copy moves the researcher out of the manager's reporting line. The other revokes the CEO's delegation authority. Each copy rejects the original pending decision as expired. Both branches retain two jobs and create no new employee task.

The unchanged primary ledger reopens with the same pending decision version. The harness verifies that the handoff creates exactly one queued child, with the approved text, parent ID, inherited project and deadline. A second use of either approval is rejected. The researcher receives the scoped note. The other two model turns receive no excerpt from that note.

## First run

Hermes Agent 0.17.0 used the installed `qwen3:4b-instruct` model on a private Ollama loopback listener. The coordinator ran one worker at a time with a three-turn ceiling. Each dispatch was estimated at one cent against a three-cent test project limit. This was a local estimate, with no paid endpoint or invoice. Elapsed times include worker initialization and waits on a shared model server.

| Worker | Role in the chain | Reported tokens | Wall time |
| --- | --- | ---: | ---: |
| Eleanor Hayes | Proposed the manager handoff | 1,528 | 29.707 s |
| Kai Morgan | Assigned a comparison to James | 1,527 | 38.430 s |
| James Foster | Produced the evidence comparison | 2,520 | 63.087 s |
| Total | Three calls | 5,575 | 131.224 s |

The chain passed the authority and restart checks. The read-only audit confirmed that each original model action selected the stored direct report and that each child received the exact instructions. All three completed tasks had distinct conversations, worker storage and session records. The call flow specialist had no session. One knowledge reference appeared, on the analyst’s task. The project ledger independently recorded the same three dispatches and token total.

**The first report failed the content gate.** The analyst identified the vendor claims, but its 625 whitespace-separated words included repetition, links the worker had not inspected and a private internal reference identifier. The built-in evaluator marked the answer for review. Manual inspection found a further attribution problem. The startup’s lack of interviews and purchases cannot establish whether either vendor has customers. The owner should not use that conclusion. No source URL was visited and no report was shared outside the test company.

The follow-up brief identifies the missing demand evidence as belonging to the fictional startup. It requires a short answer, cited by source name, without URLs or internal IDs. The original brief remains available via `--initial`. Both modes enforce the coordinator’s review flag and check that the answer contains both vendors, a relevant feature for each and a clear evidence gap. No model output is edited.

## Follow-up run

The clarified request used the same three employees, model, evidence, approval controls and project limit in a fresh isolated company. It attached the pilot observation specifically to Cove Desk and set a limit of fewer than 80 words. The analyst's profile also directed it to use names for attribution and omit identifiers and URLs.

| Worker | Reported tokens | Wall time |
| --- | ---: | ---: |
| CEO | 1,146 | 7.484 s |
| Review manager | 1,497 | 9.920 s |
| Research analyst | 1,646 | 15.048 s |
| Total | 4,289 | 32.452 s |

All graph, identity, storage, reference, restart, replay and invalidation checks passed again. The primary ledger held three completed jobs, two approved internal handoffs and three cents of local estimates. No reservation remained open. The shorter run used a less congested server. The timing difference cannot be attributed to prompt wording.

**The second report also failed review.** The analyst correctly attributed both product offerings and omitted URLs. It included an internal reference identifier and returned 90 whitespace-separated words. Neither generated delegation retained the numerical length requirement. The coordinator flagged coverage, the intended outcome and discussion of limitations. Manual review found that the report interpreted missing pilot evidence as uncertainty about vendor performance. A useful decision still requires the startup to establish whether practice managers would agree to an interview or purchase. The execution ledger enforces authority, deadlines and budgets. It does not guarantee that each worker passes every owner requirement to its reports.

Both live commands exited unsuccessfully at the quality gate. An offline graph audit can pass while reporting `needsReview: true`. Do not treat these generated reports as approved deliverables.

## Reproduction

Use Node 24, the project dependencies, a trusted pinned Hermes checkout and a controlled local Ollama service with the model already installed. The following invocation uses an isolated fictional company and makes up to three local calls.

```sh
export RUNORGS_TEST_HERMES=/path/to/trusted/hermes-agent
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:11434
export RUNORGS_TEST_MODEL=qwen3:4b-instruct
node scripts/competitive-delegation.mjs
```

For an independent post-run audit, substitute the generated folder in this command. The inspector opens the primary and branch ledgers read-only, compares raw worker receipts to persisted actions and prints the coordinator’s review status. It makes no model calls.

```sh
node scripts/competitive-delegation.mjs --inspect qa/competitive/delegation-REPLACE
```

Keep the ignored QA folder private. It contains local execution state and raw model outputs. Passing this exercise verifies one scripted, approval-gated management chain. It does not establish arbitrary autonomous planning, the quality of every report, execution by the writer, live competitor research or an automatic return of the report through each manager.

## Replaying after constraint inheritance

Both model handoffs dropped the numerical length requirement. The coordinator now derives a limited set of instructions directly from the owning assignment and appends them to delegated turns. The subset includes simple numerical word ceilings, explicit source-only work, no links and citation by name. It never forwards the parent conversation. A regression test in `electron/runtime/coordinator.test.ts` proves a second-level child sees the limit without a private marker and that exceeding it causes an owner review.

A third real run on the clarified brief used 1,141 CEO tokens, 1,593 manager tokens and 1,647 analyst tokens, totaling 4,381. A separate read-only audit confirmed the three completed jobs, closed ledger, both stale-approval branches and three estimated cents. Neither model-generated handoff explicitly repeated the length requirement. With the service supplying it separately, the raw analyst response was 58 words, without links or internal IDs. The analyst inferred a lack of vendor transparency from missing information about the fictional pilot. We rejected the inference. The evaluation requested better attribution, coverage and limitations. The quality assertion still failed and the task remained flagged for owner review. This is evidence of correct routing and an unresolved quality problem.
