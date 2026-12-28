# Skill Studio and automation

## Verified scope

The [studio](../../src/business/automation/index.tsx) stores employee procedures, tests, demonstrations, revisions, pending events, and review decisions inside the current organization. A strict schema validates those records on workspace load. The shared store persists them through the existing workspace repository. The main window runs the [event pump](../../src/business/automation/events.tsx) while unlocked. Recurring employee assignments use the execution service's existing SQLite schedule table and runtime checks.

### Teach an employee

1. In a live company, enable an employee desktop with computer and file access. Start it and take control. Choose **Teach employee** in the toolbar.
2. Pick the sample packaging prices. Start a demonstration, run **Compare prices**, then **Save document**, **Open document**, and **Verify document**. Review the recorded actions and save an editable skill.
3. Return control. In Business → Automation, edit the threshold, save a new version, test it, and approve the tested version. A shadow run has no disk or network access.
4. Take control again and select the approved skill in Teach employee. Provide non-sensitive rows such as `PART-7,40,46` and `KIT-3,50,51`. Approve the replay. A 15% threshold includes PART-7 and excludes KIT-3. A zero or missing previous price stops processing.

The [training interface](../../src/business/automation/teaching.ts) accepts only explicit semantic operations on approved sample data. It does not subscribe to raw keys, mouse coordinates, screen images, existing documents, passwords or clipboard data. Desktop operations recheck the owner lease, employee, organization, privacy and file rights. Each file is a new, exclusively created text document under Documents. Open and read commands are restricted to this run's file. A readback mismatch fails verification. No source file can be overwritten. The procedure engine performs these steps deterministically under owner control. It does not teach a general-purpose model to operate arbitrary applications.

The current recorder supports plain-text lists and three-column price data in Mousepad. It does not record websites, private input, accessibility trees, desktop screenshots, third-party logins or arbitrary interactions. Secret-like patterns and contact details are rejected as a second safeguard. Operators must supply non-sensitive inputs. Samples, approved inputs, outputs and shortened step previews are retained in the workspace.

### Create and run a procedure

Start from a description, an editable template, or an exported procedure. The local parser recognizes common schedule, quote, file, price and approval phrases. Unrecognized requests use an explicit general review template. The ordered editor provides value fields, movement, deletion, conditional outcomes, filters, a bounded 50-row formatter, checklist checks, test data, manual replay and event delays. Changing a version resets approval. Up to 20 previous versions and 12 demonstrations are retained per skill. Restore makes a draft that needs a new test. Export omits assignment, authority, expectations, sample data, permissions and execution history. Review the remaining instructions before sharing.

Quote workflows require a customer and a request. They compare the supplied name against active customer tables readable by that employee in this company. The match result feeds the branch. The procedure drafts a response for owner review. No CRM writes, outside research or delivery occur in the local interpreter. The optional live handoff sends the reviewed procedure and authorized input through the normal employee assignment service. It may consume model quota. Existing approval rules still apply.

Observe allows recording and testing. Shadow runs a saved procedure without committing proposed actions. Assisted adds explicitly approved computer replay. Supervised and Delegated allow publishing recurring assignments subject to normal runtime authorization. Selecting a higher level never edits employee permissions. Review counts are computed from retained successful proposals and owner decisions. Test records show input, expected text, output, step checks, errors, duration and whether a real file was created. Costs for live work depend on the configured service.

## Event and scheduling boundaries

Workspace events consume only metadata for eligible documents, spreadsheets, completed employee jobs, approval decisions, approaching objective deadlines and supported rows in employee-authorized business apps. The app routes cover customers, opportunities, invoices, meetings, inventory, tickets, milestones and generic records. The other source labels support owner-submitted events. There is no external webhook listener, mailbox polling or third-party account authorization in this feature. The authenticated desktop boundary supplies organization access.

The queue retains up to 200 runs and a 1,000-key deduplication window per company. A key binds a skill, version and source identifier. The pump flushes before evaluation, rechecks access, handles up to five due items per organization per tick and never performs external actions. The rate limit is 30 new event runs per minute per organization. Retries wait 5, 10 and 20 seconds when configured. Exhausted work becomes a dead letter with an owner notification. A disabled procedure cancels pending work. Manual replay uses a new event ID. Polling observes the most recent 100 rows per table and 200 activity records. Older events may be missed. It is a bounded workspace queue, without an exactly-once external-delivery guarantee.

Recurring publication submits a fixed assignment snapshot to the coordinator with a local start time, interval in minutes, and skip or run-once recovery. It requires live execution and explicit owner confirmation. The service handles route changes, wake-up, quotas, overlapping work and restart recovery. Disabling removes future schedule entries. It leaves previously submitted jobs for the normal stop controls. The employee receives a written procedure. A schedule cannot launch supervised desktop replay. Live schedules are administered separately from workspace backup and should be checked in Execution after a restore. Intervals use elapsed minutes and can shift local clock time across daylight-saving changes.

## Evidence and gaps

- `node_modules/.bin/vitest run src/business/automation src/computer/desktopSession.test.tsx` passed 16 checks including the rendered editor, approval gates, empty and malformed inputs, CRM scoping, shadow review, event deduplication, backoff, cancellation and private-input denial.
- `node scripts/automation-proof.mjs` used a disposable, disconnected Docker Linux employee desktop with the real coordinator, SQLite and production computer transport. It recorded and verified a Mousepad document, rejected an operation during private input, saved and edited a procedure, tested and approved it, round-tripped its serialized state, restarted the service, rejected a malformed price, and verified a different saved report from new input. The proof calls the same handlers as the UI. It does not drive Electron or call a model.
- Full arbitrary graph execution, generic subworkflows, broad application recording, autonomous external delivery, a shared public skill marketplace and employee-authored approvals remain unsupported. Structured ordered steps were used so every visible operation has bounded behavior and an inspectable result.
