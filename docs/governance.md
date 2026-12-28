# Governance and approvals

RunOrgs uses the background service for a company when `settings.execution` is `hermes` and `demo` is false or absent. The service owns task execution and approval records. The desktop can show the last synchronized records while disconnected. A failed service call leaves the outcome unconfirmed. Reconnect and check the task before retrying.

Demo companies keep their local policy simulator, sample integrations and mock approvals. A desktop containing both kinds of company separates them in the Inbox, Activity and Approvals filters. A relationship in a demo company cannot deliver content to a Hermes company.

## Supported employee actions

| Action                      | Policy and employee permission key | Scope and review                                                                                                                                       |
| --------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Delegate work               | `delegate`                         | Active direct reports in the same company. The proposal can include a second dependent assignment.                                                     |
| Read a public page          | `browse`                           | Always requires approval for the proposed URL. Only public HTTPS pages within the reader restrictions qualify. The read can still fail after approval. |
| Create a text file          | `files`                            | A new workspace artifact. The employee cannot overwrite an arbitrary file on the host.                                                                 |
| Propose an external message | `communication`                    | Always requires review. Consent saves the recipient and draft locally. External delivery is disabled.                                                  |

Under **Governance → General policies**, set a capability to **Block** or **Require owner approval** for all employees, a department, or one employee. The editor stores these rules as `org.policies[].data` with `enabled`, `action`, `condition: "always"`, `behavior`, and `scope`. Scope is `all`, `d:<department name>`, or `e:<employee ID>`. A matching block takes precedence. The preview uses the current local settings. The service checks authorization on its synchronized copy.

An employee permission of `false` denies that capability. Advisory autonomy for the employee or company and `employee.permissions.approval` require review for all supported proposals. **Governance → Approvals** adds company review requirements for delegation and new files through `approveDelegation` and `approveFiles`. A communication hold sets `suspendCommunication`, which blocks new external draft proposals. Policies cannot enable purchases, subscriptions, delivery, public posting, account registration, cloud deployment, unrestricted tools, or sharing across companies.

## Owner decisions

Open the notification or **Approvals** to inspect the employee, originating task, parameters and expiration. A change to an open pending request requires reviewing the new snapshot. The desktop submits only the company ID, review ID, action and version. The service stores a single-use snapshot and checks the task, expiration, permissions and policy at decision time. An approval authorizes the specific operation. Check its task and Activity for the actual result.

**Request changes** declines the current proposal and prepares an unsent message in the employee conversation after acknowledgement. Review the feedback and send it manually to request a replacement. The desktop does not create a replacement approval.

## Pausing work

Use **Governance → Emergency controls** to pause one company or all companies. This sends an immediate service request. Acknowledgement can include active workers receiving cancellation. Check Activity and running tasks before assuming cancellation is complete. A pause cannot reverse prior model usage. **Resume** is a separate action. Individual employee holds remain in place. Employee, department and draft restrictions apply after synchronization.

## Sharing a knowledge document

Documents start private. Write and save a new text document in **Knowledge**, reopen it and choose **Sharing**. Choose up to 32 employees or departments, or the whole company. Department and company grants include future members. Review the exact text, check the consent box and click **Share this version**. No audience or consent is preselected.

**The execution host receives the full shared title and text. The model provider may receive the title and matching excerpts.** Never include credentials, payment details or confidential content that either party must not receive. The application rejects recognizable credential formats, but cannot identify every secret in arbitrary text. Only notes with owner authorship recorded by the editor are eligible. Uploads, linked files, earlier versions, Vault items and cross-company documents are excluded.

- **Excerpts per task** allows one to three matching notes, with two by default. **Off** pauses sharing for this company. Turning it back on restores existing grants. A company can share up to 24 notes. Each can have a 160-character title and 8,192 text characters.
- The desktop and service check a grant against the company, document ID, revision, title, text and audience. Imported workspaces clear the grant. At dispatch the service checks employee membership and current scope, then ranks notes by matching words in the task. It sends at most 420 characters of body text per match, marked as untrusted reference material. The Activity entry records the document ID, revision and scope without quoting the text.
- The coordinator uses a separate model session for a task with excerpts. Any resulting action requires review. A changed or revoked source invalidates the pending action when the service reevaluates it.
- Use **Revoke sharing** before changing the audience. Saving an edit, restoring an earlier version and saving it, or deleting a document also ends the old grant. Changes take effect after synchronization. Revocation cannot withdraw text already received by a provider or recorded in task results. Deleting a document removes its versions and references from the library. Files remain in Files.

## Resources and financial limits

- **Integrations** checks the Hermes installation and provider configuration and previews employee access to the supported actions. External connectors, personal Hermes tools and MCP servers are disabled in the restricted profile.
- **Vault** keeps descriptive metadata in the workspace. Metadata can appear in exports. Use the dedicated protected input for desktop secrets and check the indicated storage status. On local employee computers, an owner can grant [manual access or site-specific saved sign-in](computers.md#reuse-a-saved-login) for a login. The credential broker submits the password during private control. Payment entry and processing are unavailable in Hermes companies.
- **Files** displays workspace copies of employee artifacts with their originating task. Owner edits to the copy do not revise the task record. Employee grants and attaching workspace files to a live conversation are unavailable.
- **Settings → Execution** governs daily worker attempts and concurrency. These limits do not impose a currency cap. Provider inference charges can apply. Business spending and employee provisioning of paid infrastructure are disabled. There is no payment processor, per-resource financial reservation system or consolidated billing ledger.

## Verification

Run `npx vitest run src/operations src/resources src/simulation electron/runtime/knowledge.test.ts` for the renderer and simulation tests. The Hermes UI tests use an isolated desktop bridge double. They verify decision payloads, failure handling, mode separation, emergency acknowledgements and resource restrictions. The knowledge integration test exercises the coordinator and SQLite ledger with a test model to verify provenance and revocation before approval. Live provider authentication and browser execution require separate desktop verification.
