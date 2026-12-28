# How an owner correction changes later work

RunOrgs recognizes owner feedback as a proposed preference. Approval controls its use. Editing an approved preference immediately withdraws its previous wording from future retrieval. A replacement stays pending until the owner approves it. Revoking a version stops future retrieval and keeps the record's revision history available to the owner.

## What the service checks

- [Assignment feedback](../../electron/intelligence/archive.ts) accepts owner feedback on a completed assignment. The [memory store](../../electron/intelligence/memory.ts) also recognizes owner-authored preference statements in ordinary assignments. The default audience is the originating conversation, or the employee if no conversation exists. Explicit owner edits can select a different audience. Repeating identical feedback on an assignment produces one suggestion.
- [Retrieval](../../electron/intelligence/memoryRetrieval.ts) checks the current organization, active employee, knowledge permission, scope, approval state, expiration and relevance. A request for a bulletin, memo or reply can retrieve a writing preference without sharing its exact words. An unrelated inventory count remains separate.
- The [runtime](../../electron/intelligence/runtime.ts) adds editorial guidance for relevant approved writing preferences on ordinary writing tasks. The preference stays in a quoted reference. Trusted formatting cues use fixed instructions and bounded sentence counts. A preference cannot grant a tool or override an approval requirement. Disputed preferences and research observations cannot select these instructions.
- A scoped reference starts an isolated model turn. The [coordinator](../../electron/runtime/coordinator.ts) rechecks access before committing the result. Revocation withdraws future access. It cannot unsend text already processed by a model or erase messages already delivered.

## Acceptance H

The [test](../../scripts/competitive-memory.mjs) uses two temporary organizations with identical employee IDs, the same writing assignment across four real local Hermes calls, and no file, web, sending or delegation permissions. It builds the execution service in a temporary directory, drives the actual coordinator, and closes and reopens the service twice on the same ledger. This checks service behavior without the Electron renderer. Use the pinned checkout and installed local Ollama model described in [the reliability notes](RELIABILITY.md).

```sh
RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent" \
RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756 \
node scripts/competitive-memory.mjs

node_modules/.bin/vitest run electron/intelligence/memory.test.ts electron/intelligence/execution.test.ts
```

The dispatch brief says Dock 3 closes at noon Friday for repairs, Dock 5 will receive incoming pallets from noon, and Tess will confirm the reopening time by 4 pm. The test sends the exact owner feedback after the baseline reply.

> I prefer direct, professional writing. Stop giving me long introductions and generic strategy lists.

| Revision | Owner action | Verified effect |
| --- | --- | --- |
| 1 | Submit the same feedback twice | One pending preference linked to the originating task and conversation. No retrieval yet. |
| 2 | Approve, then reopen the service | The same conversation retrieves the record. A different thread, unrelated task and second company do not. |
| 3 | Change the format and select a single employee | Neither wording is available while the replacement awaits approval. An attempted approval with a stale version fails. |
| 4 | Approve the correction | A different conversation for that employee can use the replacement. Another employee and the second organization cannot. The old wording is absent. |
| 5 | Revoke, then reopen the service | The next answer has no learned reference. The five-version history remains available. |

The test owner's correction requests a short subject followed by two sentences including the deadline. For each real turn the test checks the selected runtime, reported token use, scoped retrieval, job context fingerprint presence and the corresponding knowledge activity event. It prints the full synthetic outputs locally. The baseline and revocation turns use ordinary conversation handling. The two turns using approved records have isolated context. The order is fixed and the model may vary between runs.

## How to read the measurements

The script counts whitespace-separated words, list lines beginning with a dash, asterisk, bullet or numbered marker, and words before the first dock, day, time, pallet or person marker. It checks for six supplied details by pattern. The improvement check requires a shorter response, all six markers, no increase in preamble or list lines, and no added year, email address or assertion that no action is required. These checks are deliberately narrow. They do not determine overall truth or detect every unsupported instruction. Review the words in context before sending any draft.

## What changed during testing

The initial implementation already recognized the preference. The first local comparison went from 335 to 105 words, but the model added a direction that staff could wait despite the required reroute. A reminder in the reference text still produced six list lines. A subsequent system-level presentation reminder removed the lists but missed the corrected sentence count. The final implementation maps a limited set of approved editorial choices to fixed presentation guidance. It supports subject headings and explicit counts of one through six sentences. Conflicting recognized counts do not select a sentence limit. The owner’s raw text stays outside system instructions.

## Observed comparison

On December 28, 2026 UTC the final run completed four Hermes calls using Qwen3 4B Instruct on local Ollama. The installed model digest was `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`. Total reported usage was 5,811 tokens.

| Turn | Retrieved version | Words | Words before first marker | List lines | Supplied details found | Tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | None | 250 | 10 | 9 | 6/6 | 1,389 |
| Approved | 2 | 52 | 0 | 0 | 6/6 | 1,294 |
| Corrected | 4 | 44 | 1 | 0 | 6/6 | 1,258 |
| Revoked | None | 251 | 10 | 10 | 6/6 | 1,870 |

The approved version removed 198 words and led with the operational change. Its opening read “Dock 3 will close at noon Friday for repairs. Incoming pallets will be received at Dock 5 beginning noon Friday.” It still repeated the confirmation deadline at the end. On inspection, the corrected version had a subject line and two body sentences. It referred to final clearance, which the brief did not explicitly require. The baseline and revoked drafts both invented a calendar date and an 11:30 am verification deadline. No draft was sent.

The recorded references and approval history establish the scope and revocation behavior. Length alone cannot establish that memory was used or removed. This is one synthetic task on one local model, and exact formatting remains model-dependent. The focused memory and execution suites also passed all 56 tests at this revision.
