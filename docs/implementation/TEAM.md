# Local project review

An owner can invite people to review selected, completed reports in an existing RunOrgs execution database. Reviewers add comments, request changes and signal that a report is ready for the owner. Observers can read the same report and discussion. The owner can reply, inspect activity and revoke individual invitations. These review outcomes carry no authority over employee actions.

The [owner CLI](../../scripts/team.mjs) starts a [responsive review page](../../electron/team/page.html) only on explicit request. This is a local, same-computer workflow. It uses a separate HTTP listener on IPv4 loopback only. Keep the owner’s terminal, files, desktop session and credentials private. Use separate trusted browser profiles or separate local OS accounts with no access to the owner’s files. Never forward this port, place it behind a proxy or expose it to a network. There is no remote gateway, TLS endpoint, public URL or native mobile client.

## Owner workflow

Run from the source checkout with Node 24 and the project's dependencies installed. The owner needs filesystem access to the service's existing `control.sqlite`. Each command opens that file directly and checks its version and required tables. On first use, four companion tables and their indexes are created in that ledger. Use only a database you own and trust. Keep its file permissions and backups private.

1. From the desktop, complete a project analysis, review or revision using the live execution service. In one terminal start the page. Replace the example path throughout this guide with your service ledger.

   ```sh
   node scripts/team.mjs serve --db /path/to/control.sqlite
   ```

   Port 18761 is the default. Use `--port 0` to choose an available port and read the exact address printed by this process. Keep it running only while needed.

2. In a separate private terminal, find the company and project. Replace the sample IDs with values from your own output.

   ```sh
   node scripts/team.mjs projects --db /path/to/control.sqlite
   node scripts/team.mjs reports --db /path/to/control.sqlite --org ORG --project PROJECT --show
   ```

   Read the report title, author, full text and existing thread before sharing. Treat generated material as untrusted. The filters reject common credential patterns but cannot recognize every secret or confidential fact. Never share sensitive material. Each `shareRef` combines a report ID and the exact preview's digest. A changed report needs a fresh preview. Omit `--show` for the short list.

3. Choose one to twelve comma-separated `shareRef` values within one project. Use one invitation per person. Set the role to `reviewer` or `observer`.

   ```sh
   node scripts/team.mjs invite --db /path/to/control.sqlite --org ORG --project PROJECT --reports SHARE_REF --name "Review colleague" --role reviewer --minutes 30
   ```

   Retain the member `id` for revocation. Give only the printed address and one-time `code` to the intended recipient through a private channel. Treat the terminal output as sensitive. No invitation leaves the machine automatically. A name is an owner-assigned label. Possession of the code authenticates its first redeemer without checking the person's identity independently.

4. The recipient opens the exact loopback address on this machine, pastes the code, and selects **Open reports**. A reviewer chooses a review outcome, enters a note, and selects **Post note**. **Refresh** reloads all conversations and discards any unsent text. All viewers of a report version see the latest 50 notes for that version, including older comments and any new owner replies. **Sign out** invalidates the session. A used invitation cannot be reused.

5. Inspect activity, add an owner reply to a specific report, or revoke a membership. Use a report ID for `reply` and a member ID for `revoke`. Pass note text through standard input.

   ```sh
   node scripts/team.mjs history --db /path/to/control.sqlite --org ORG --project PROJECT
   node scripts/team.mjs reply --db /path/to/control.sqlite --org ORG --project PROJECT --report REPORT_ID < note.txt
   node scripts/team.mjs revoke --db /path/to/control.sqlite --org ORG --project PROJECT --member MEMBER_ID
   ```

   Stop the server with Ctrl+C. Stopping it closes the listener. Revoke unused or active grants before stopping if they should remain invalid after a restart.

## Access boundaries

- The [store](../../electron/team/access.ts) authorizes a company, project and exact report revision on the server. It accepts completed owner-submitted project work with an active employee and plain text up to 60,000 characters. It excludes jobs with private knowledge, outstanding review, desktop operations, artifacts, website or research reads. Pausing the company or employee suspends corresponding access. The companion uses the execution ledger's latest synchronized state. It cannot observe desktop-only changes such as removing a project from a separate workspace view. Revoke affected grants explicitly.
- The browser receives an opaque report ID, title, text, author name, update time and a scoped thread. It receives its own label, role and expiry. It has no file, company directory, model, raw assignment, conversation, employee session, approval or service-secret endpoint. The page renders report and comment text inertly. Owner CLI operations are unavailable over HTTP.
- Each invitation and session uses a separate 32-byte random bearer value. The ledger stores only domain-separated SHA-256 digests of those values. The invitation expires after 60 minutes by default, adjustable from 1 to 1,440 minutes. Redemption sets a session with the same absolute deadline and a 15-minute idle limit. Only successful authenticated reads and comments extend activity. Periodic checks do not. Secrets stay out of URLs, persistent browser storage and cookies. Reloading clears the page's key. The server still honors any previously copied key until sign-out, revocation or expiry.
- Revocation blocks future requests when committed. A displayed page checks access every 12 seconds and on returning to the tab. Browser throttling can delay clearing old content. Previously seen, copied or photographed information cannot be recalled.
- The [HTTP server](../../electron/team/server.ts) accepts direct loopback connections with an exact host. JSON submissions require a matching origin. Forwarding headers, oversized requests, unexpected fields and unrelated routes are rejected. The server permits 24 redemption attempts per minute. Notes are bounded to 2,000 characters and 12 per minute per author. Repeating a note request with the same author and request ID cannot duplicate it.
- The ledger retains memberships, report grants, comments and audit events locally. Comments and labels are ordinary database text. Audit history records successful invitations, selected reports, redemptions, report views, comments, sign-outs and revocations. The history command shows the latest 200 entries per category for the project. Discovery checks up to 200 recent projects and 200 recent completed jobs per project. There is no automatic purge or tamper-evident audit service.
- This scope covers human review of completed reports. Broader administrative roles, department management, human task assignment, raw file permissions, computer control, approvals, remote management, mobile voice and a dedicated identity provider remain outside the companion.

## Evidence

`node_modules/.bin/vitest run electron/team` passed eight SQLite-backed tests for report eligibility, organization and project isolation, version changes, hashed single-use invitations, role enforcement, duplicate note submission, pauses, idle and absolute expiry, rate limits, audit and revocation.

`node scripts/team.mjs proof` passed using two separate headless Chrome contexts at 390 and 1,040 pixels wide. It starts an ephemeral loopback listener against a disposable synthetic ledger. The [proof](../../electron/team/proof.mjs) exercises the actual CLI and browser, including a reviewer comment, observer read, owner reply, expired preview rejection after a change, revocation, sign-out, cross-origin rejection, inert HTML and reopening SQLite with all three notes intact. It uses no model, production data, public listener or external recipient. This verifies local browser behavior with simulated participants and viewport sizes. Set `RUNORGS_TEAM_CAPTURE=1` for synthetic screenshots in `qa`. A physical phone and remote transport were not tested.
