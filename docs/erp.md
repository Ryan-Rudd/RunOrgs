# Read ERPNext quotations

The optional reader lets the local owner inspect one ERPNext company from one RunOrgs workspace. It lists quotations and opens item details on request. ERPNext remains authoritative. RunOrgs never imports these rows, gives an AI employee access, submits a quotation, sends a message or posts an invoice through this reader.

## Pair a site

1. Open a real workspace, then **Settings → Connections → Open ERPNext → Operator details**. Copy the workspace ID. The offline example cannot use this connection.
2. In an existing user-managed test site, create a dedicated Frappe API user with read access to Quotation and its permitted line items. Restrict it to the intended company at the source. Inspect all effective roles. The pinned [Sales User definition](https://github.com/frappe/erpnext/blob/3eb2a9435466b6b12667f37d0ef8318ba4f0ca35/erpnext/selling/doctype/quotation/quotation.json) includes creation and submission rights. Use a narrower role. Check a forbidden company and confirm that the identity has no write, submit, delete, email or sharing permission.
3. Fully quit RunOrgs. Use your existing secret manager or a protected launcher to supply the following process environment to the installed app. Never paste tokens into a document, chat, launch argument, shell history or the repository. Other programs running under the same OS identity may be able to inspect environment variables. Use a dedicated trusted account and avoid launching untrusted subprocesses.
4. Start RunOrgs, return to **Open ERPNext** and choose **Load quotations**. Setup checks the binding locally. Only an explicit load tests site access. Compare the displayed company, quotation number, party and currency against the source before relying on any amount.

| Main-process variable | Required value |
| --- | --- |
| `RUNORGS_FRAPPE_WORKSPACE_ID` | Exact local workspace UUID. A restored company has its own ID and requires deliberate pairing. |
| `RUNORGS_FRAPPE_URL` | Canonical HTTPS origin, for example `https://erp.example`. Use a valid certificate and the exact site hostname. No path, login, query, fragment or redirect. HTTP is accepted only at literal loopback addresses `127.0.0.1` or `[::1]` for private fixtures. |
| `RUNORGS_FRAPPE_COMPANY` | Exact ERPNext Company document name. The workspace display name is never guessed as a match. |
| `RUNORGS_FRAPPE_API_KEY` | API key of the restricted reader account. |
| `RUNORGS_FRAPPE_API_SECRET` | Its API secret. Both credential fields accept 8–256 ASCII letters, digits, dots, underscores, hyphens and tildes. |

## What crosses the boundary

The trusted process sends the [Frappe token header](https://docs.frappe.io/framework/user/en/api/rest) to the configured origin. The only resource is `/api/resource/Quotation`. GET requests use a fixed field list, a company equality filter, source modification order, and page offsets. Twenty results appear per page. One additional row determines whether another page exists. The client limits browsing to 5,000 pages. Refresh from the first page after source changes because records can shift between pages.

Opening a row rechecks the filtered list for that exact name and revision before requesting the named document. The service rejects changed company, revision, document type or totals and hides mismatched children. The source can return a full permitted document to the trusted process. Only header fields, the total and selected line fields reach the temporary view. HTML is never rendered from a document. Invalid responses, redirects, network errors and source diagnostics never become raw UI messages. The connector writes no quotation cache, credentials, local activity or backup entries. Frappe and infrastructure logs may record reads.

The preview clears on navigation, on document visibility loss, on a failed refresh or after two minutes. Revocation cannot recall information already viewed. Check the source directly if access changes while someone is reading. To disconnect, revoke the dedicated API secret in Frappe, quit RunOrgs, remove the five variables and relaunch.

## Troubleshooting

- **Reader setup required** means the binding is absent, malformed or scoped elsewhere. Check the workspace UUID and exact origin.
- **No visible quotations** means the scoped query returned no rows. Confirm source role permissions, company name and data on the requested page.
- **Quotation changed** means a fresh lookup or detail no longer matches the selected revision. Reload the list. The reader never overwrites a competing edit.
- The request deadline is ten seconds. Each decoded response is limited to 1 MiB and each detail to 500 lines. The reader requires a supported quotation name beginning with a letter or digit, followed by letters, digits, spaces, dots, underscores or hyphens. Check unusually large, restricted or customized records in ERPNext directly. Never broaden access to make this preview work.

## Verification boundary

Run `node --test tests/frappe.test.mjs` from the repository root. The tests use synthetic data and a disposable HTTP server on a random loopback port. A host that forbids local sockets reports the HTTP case as skipped. The suite checks pagination, stale versions, denied access, redirects, malformed bodies, response projection and a workspace switch during a read.

The implementation follows the [Frappe v16.68.0 resource handlers](https://github.com/frappe/frappe/blob/1e59ebb8121933131de8bea83d58e8e6c80ac43b/frappe/api/v1.py) and the [ERPNext v16.64.1 item schema](https://github.com/frappe/erpnext/blob/3eb2a9435466b6b12667f37d0ef8318ba4f0ca35/erpnext/selling/doctype/quotation_item/quotation_item.json). The local HTTP fixture passed. A running Frappe site was unavailable for the integration test. Before production, repeat with a disposable site, verify the allowed quotation and a denied company, revoke the grant before opening details and inspect upstream logs for read-only traffic. If any assertion fails, keep the connection off.
