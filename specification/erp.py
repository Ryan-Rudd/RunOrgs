"""Source review of optional ERP, desktop and display components. Reproduce the local probe with python3 erp.py."""
PIN = {'erpnext': ('frappe/erpnext', 'v16.64.1', '3eb2a9435466b6b12667f37d0ef8318ba4f0ca35', '2026-12-24', 'license.txt'),
 'frappe': ('frappe/frappe', 'v16.68.0', '1e59ebb8121933131de8bea83d58e8e6c80ac43b', '2026-12-22', 'LICENSE'),
 'frappe_docker': ('frappe/frappe_docker',
                   'v5.0.0+f16',
                   'e2432ea51c43dfcff39a080cbbdd2465f39443c5',
                   '2026-12-16',
                   'LICENSE'),
 'helpdesk': ('frappe/helpdesk', 'v16.4.0', '251c77ee432d943c5bba371a517c7b3c858e8346', '2026-12-23', 'LICENSE'),
 'hrms': ('frappe/hrms', 'v16.62.0', 'e1cfb4c16c6370ef857a32c7898effe4c5387c2d', '2026-12-23', 'license.txt'),
 'mcp': ('frappe/mcp', 'HEAD', 'b5c9730d18401c85d4b3ea68d20e2ba6f2bb7e7c', '2026-10-27', 'LICENSE'),
 'noVNC': ('novnc/noVNC', 'v1.7.0', '63107bd06d9e1f6136ff21aeda8cd62cbf0d433e', '2026-04-28', 'LICENSE.txt'),
 'react-spectrum': ('adobe/react-spectrum',
                    'react-aria-components@1.23.0',
                    'dc1ebd8570b660daea0af0212b12fe1e3b348fa0',
                    '2026-12-02',
                    'LICENSE'),
 'sandbox': ('agent-infra/sandbox', 'v1.11.0', '6bd4b52bbfcbc629040aac1f72abfb7989de970b', '2026-06-23', 'LICENSE'),
 'tauri': ('tauri-apps/tauri',
           'tauri-v2.13.1',
           'e8a798648533627cda58889c09ec970a47e56dc8',
           '2026-12-12',
           'LICENSE-APACHE-2.0')}


def src(key, path, label):
    repo, tag, sha, date, license_file = PIN[key]
    return label, f'https://github.com/{repo}/blob/{sha}/{path or license_file}'


def issue(key, number):
    return f'{key} #{number}', f'https://github.com/{PIN[key][0]}/issues/{number}'


def index(key, terms, verdict):
    repo, tag, sha, date, license_file = PIN[key]
    return [repo, f'{tag} · {sha[:12]}', date, terms, verdict]


def license_link(key):
    return src(key, '', key + ' terms')


FW = 'frappe'
ERP = 'erpnext'
DK = 'frappe_docker'
HD = 'helpdesk'
HR = 'hrms'
AR = 'react-spectrum'
NV = 'noVNC'
F = 'https://docs.frappe.io/framework/user/en/'
E = 'https://docs.frappe.io/erpnext/'
B = F + 'bench/reference/'
Q = 'erpnext/selling/doctype/quotation/quotation.'
WH = 'frappe/integrations/doctype/webhook/webhook.py'
P = 'pyproject.toml'
pages = [
dict(
 title='Which business components merit a pilot?',
 intro='Upstream documented · Sources inspected 29 Dec 2026. The pins identify source evidence. Installation remains unproven. Every source link into a repository file includes the full commit.',
 cols=['Owner / repository','Tag or branch tip · commit','Snapshot','Root terms','Decision for Forma Studio'], widths=[17,23,12,13,35],
 rows=[
  index(FW,'MIT','R2 · One site per company for the pilot. Keep permission checks and validation in the source.'),
  index(ERP,'GPL v3','R2 · Try one Quotation. Defer accounting writes until duplicate and restore drills pass.'),
  index(DK,'MIT recipes','Operator option · Measure one isolated Linux host. The example image differs from the ERP candidate.'),
  index(HR,'GPL v3','Deferred · Separate personnel authority. Requires payroll review in each proposed jurisdiction.'),
  index(HD,'AGPL v3','Deferred · First test whether an Issue in the existing site meets the support need.'),
  index('mcp','MIT','Omit · No published release found in the release feed. This is the source tip inspected. Internal version 0.1.1.'),
 ],
 blocks=[('Pin the release line deliberately','The release feeds included parallel v15 and v16 builds. Record the installed apps and commits before pairing. Dates reflect release metadata or the inspected source tip. Project issue trackers are the escalation path. Response times and vendor support for this combination remain unknown.')],
 sources=[license_link(k) for k in (FW,ERP,DK,HR,HD,'mcp')]),
dict(
 title='Read the real Quotation form before mapping it',
 intro='Upstream documented · Static inspection of the pinned form, client script and controller. The upstream form was unavailable for interaction. These are proposed RunOrgs reductions.',
 cols=['Source area','What an owner sees immediately','Reveal on request or derive from the site'], widths=[21,36,43],
 rows=[
  ['Customer or lead','Bloom Dental · Q-104 · Draft v4 · Nothing sent. Display the matching customer and company.','The client can also address a prospect or CRM Deal. Resolve an exact party type and foreign ID. Block two matches. Never rely on the displayed name.'],
  ['Dates and scope','One website service, 1 × $2,000 USD. Show validity and any missing terms.','Use site series, company, transaction date, order type, price list, its currency and both conversion rates. Recheck defaults after a party change.'],
  ['Items','Show quantity, unit, rate, discount, tax and total. Keep cost evidence private.','Map a service item, item name, unit and conversion factor. Leave ordered quantity to ERPNext. Compare totals after price rules. Never force a default zero tax onto a live site.'],
  ['Authorization','Show “Draft approved · Not sent” only for the locally reviewed version.','The pinned Sales User role includes submit permission. Create a narrower role and test all effective grants. Block submit, cancel, delete, share and email in the draft pilot.'],
 ],
 blocks=[('Observed source counts','Python counted 130 parent and 78 child schema entries, including layout elements. Of these, 12 and 5 carry the required flag. The visible question count depends on layout and conditions. The parent is submittable. Test the site’s custom fields, link restrictions and defaults before enabling editing.')],
 sources=[('Quotation guide',E+'quotation'),src(ERP,Q+'json','Parent fields'),src(ERP,Q+'js','Form script'),src(ERP,Q+'py','Controller'),src(ERP,'erpnext/selling/doctype/quotation_item/quotation_item.json','Item fields')]),
dict(
 title='Keep submission separate from a draft save',
 intro='Upstream documented · Frappe v16.68.0 and ERPNext v16.64.1. Trace the public calls to their handlers. Treat all Python symbols below as version-specific implementation details.',
 cols=['Boundary','Pinned behavior','Proposed connector restriction'],widths=[27,37,36],
 rows=[
  ['GET /api/resource/Quotation','v1.document_list invokes client.get_list. Default page length is 20. Request names, docstatus and modified explicitly.','Use a dedicated site identity and a fixed field list. Traverse with explicit pagination and deterministic ordering. Recheck changed rows after listing.'],
  ['GET /api/resource/Quotation/{name}','read_doc checks read permission and applies field restrictions. The response carries a data object.','Encode each path segment. Exclude query-driven method execution and link expansion. Match the site and company on every response.'],
  ['POST /api/resource/Quotation','create_doc uses new_doc and insert. It returns fields allowed for the caller. No built-in retry key is established here.','Exercise this generic path only on disposable fixtures. Require docstatus 0. Re-read the resulting name, currency, lines and totals.'],
  ['PUT on the named resource','update_doc obtains the current row for update, checks write, applies the request and saves. Document.check_if_latest compares timestamps.','No If-Match contract was found in this route. A preceding GET cannot close the race. Require a server-side expected-version check.'],
  ['POST /api/method/frappe.client.submit','The whitelisted function accepts doc, reconstructs the document and calls submit. A site workflow may require other transitions.','Outside the draft pilot. Never forward arbitrary client documents. Authorize separately, lock and reload at source, then follow the configured workflow.'],
 ],
 sources=[('REST contract',F+'api/rest'),src(FW,'frappe/api/v1.py','v1 handlers'),src(FW,'frappe/model/document.py#L1382','Version check'),src(FW,'frappe/client.py#L304','Submit RPC'),src(FW,'frappe/model/document.py#L1686','Submit implementation')]),
dict(
 title='A disposable Quotation contract fixture',
 intro='Proposed · Unrun. Use a fresh restricted site and synthetic masters. These are input values for testing the stock resource endpoint before replacing it with a transactional command.',
 cols=['Request or assertion','Literal fixture fields','What the readback must establish'],widths=[22,40,38],
 rows=[
  ['Seed once','Company Forma Studio, currency USD, customer CUST-BLOOM, selling price list Forma USD, item WEB-SERVICE, unit Service.','Each link resolves uniquely on this site. Seed a non-stock service, unit conversion 1, no tax template, no discounts and a $2,000 list rate.'],
  ['POST /api/resource/Quotation','company = Forma Studio, quotation_to = Customer, party_name = CUST-BLOOM, order_type = Sales, docstatus = 0.','Send a JSON object with fields at the top level. Site supplies a permitted naming series and Draft status. Stop on a required missing value.'],
  ['Header values','transaction_date = 2026-12-29, valid_till = 2027-01-28, currency = USD, selling_price_list = Forma USD, price_list_currency = USD.','Use a fixed test clock. Set conversion_rate and plc_conversion_rate to 1. Preserve the date interval if replayed at another date.'],
  ['One row in items','item_code = WEB-SERVICE, item_name = Website service, qty = 1, uom = Service, conversion_factor = 1, rate = 2000.','Verify one item, zero ordered, net_total and grand_total 2000 USD. Record the returned data.name and data.modified. Do not send private cost notes.'],
  ['Read and deny','Read the returned name. Attempt a submission only under the restricted role on the isolated fixture. Inspect queues and linked records.','Expect denial. Require docstatus 0, unchanged contents, no outbound queue item and no downstream posting. A surprising success quarantines the site.'],
 ],
 sources=[src(ERP,Q+'json','Quotation fields'),src(ERP,'erpnext/selling/doctype/quotation_item/quotation_item.json','Line fields'),src(ERP,Q+'py','Validation'),src(FW,'frappe/api/v1.py','Resource endpoint')]),
dict(
 title='Move one draft to ERPNext without a second writer',
 intro='Proposed · R2 connector contract. The employee supplies a structured suggestion. Only the trusted service can call the approved site operation. The example uses fictional IDs.',
 blocks=[
  ('01    Verify the site','Select the site already paired to Forma Studio. Check the company, USD price list, 1:1 rates, service item, unit, customer mapping, local calendar, validity, tax template and absence of unintended automatic email. Test a denied submission. Keep the connection read-only if any check fails.'),
  ('02    Freeze the reviewed document','Show “Create ERP draft · Bloom Dental · $2,000 · Nothing sent”. On confirmation, freeze Q-104 v4 and its attachments. Store source version, policy version, party, exact payload, operation key forma-q104-link-4 and digest. The $1,200 cost evidence stays internal.'),
  ('03    Write at the source','Propose a small site extension. In one transaction claim a unique key scoped by company and command, enforce role and company, check the unchanged payload and insert a Quotation through normal validations. Commit the site name, modified value and response alongside the claim. Permit no premature commits or external hooks.'),
  ('04    Resolve ambiguity','If the response disappears, show “Checking whether the draft was created.” Look up the claim at source. Return its stored result for matching input. Reject a changed digest. If lookup is unavailable, keep both editors locked and offer reconciliation. A timeout cannot unlock the original.'),
  ('05    Change authority once','Read the authoritative total, parties, status and revision. Map the immutable local ID to site, DocType and name. Open the ERP draft and retain v4 as a read-only snapshot. Re-review any recalculated total. Future changes lock the remote row, compare the reviewed revision and revalidate. Restore local editing only on proven non-creation.'),
 ],
 sources=[src(ERP,Q+'py#L340','Quotation submission'),src(FW,'frappe/api/v1.py','Write handlers'),('Frappe sites',F+'basics/sites')]),
dict(
 title='Reconcile signed updates with business records',
 intro='Upstream documented · A webhook can announce a change. It cannot approve a quote, prove delivery or settle an invoice. Proposed receiver and reconciliation rules follow.',
 blocks=[
  ('01    Authenticate the sender','The pinned webhook code signs serialized JSON when security is enabled. Require HTTPS and a unique per-site secret. Compare the X-Frappe-Webhook-Signature header with base64 of HMAC-SHA256 over the exact body bytes using a constant-time library comparison. Reject missing, duplicate or invalid signatures before parsing. Audit custom headers for collisions.'),
  ('02    Record arrival','The sender allows up to three attempts. Commit a receipt before acknowledgment. Suppress repeat work by site, type, name, modified value, event and body digest. A valid old signature can recur. Re-read the current source under today’s grants before changing any view. Avoid logging the body.'),
  ('03    Repair gaps','Maintain a cursor per site and type. Scan modified time and name in stable order with an overlap window. Re-read equal timestamps, deduplicate versions and periodically inventory names to detect removals. On denial, immediately conceal the old value. Distinguish access loss from confirmed deletion.'),
  ('04    Preserve the business sequence','Quotation submission can check authorization and update lead or opportunity state. Customer acceptance needs independent evidence. For a later invoice, validate the customer, accepted scope, company, fiscal period, currency, receivable and income accounts, cost center, due date and applicable taxes before review.'),
  ('05    Require ledger proof','Sales Invoice submission invokes ledger logic and can affect stock when configured. A separate authorized posting needs a freshly read submitted document and expected ledger entries. A $750 receipt against the $2,000 example leaves $1,250 outstanding. Count collection only from allocated, verified entries. Never infer bank settlement from a webhook.'),
 ],
 sources=[('Webhook guide',F+'guides/integration/webhooks'),src(FW,WH+'#L156','Dispatch'),src(FW,WH+'#L227','Signature'),src(ERP,Q+'py#L340','Quote effects'),src(ERP,'erpnext/accounts/doctype/sales_invoice/sales_invoice.py#L563','Invoice effects'),('Invoice guide',E+'sales-invoice')]),
dict(
 title='Check compatibility before adding another service',
 intro='Upstream documented · Package constraints are necessary conditions. They give no assurance about site customizations, operating cost, safe upgrades or a working integration.',
 cols=['Layer','Version constraint or boundary','State, setup and reversal'], widths=[18,35,47],
 rows=[
  ['Frappe site','Python 3.14.x for the framework. ERPNext requires Python 3.14 or newer and Frappe ≥16.60, below 17.','High effort. Dedicated Linux site, MariaDB, Redis, workers and persisted site files. Pilot read access first. Roll back by disabling the connector and restoring the matched site snapshot if migration changed it.'],
  ['Frappe HR','Frappe ≥16.60 and ERPNext ≥16.50, both below 17. These pins meet the declared ranges.','High effort. HR records and slips live in the site database. Use a restricted personnel site or equivalent tested separation. Remove access before restoring the matched app set.'],
  ['Helpdesk','Frappe ≥16.68, below 17. The pinned framework meets the floor exactly.','High effort. Tickets, communications and attachments persist in the site. Disable inbound channels and queued acknowledgments before migration or rollback. Avoid a second customer directory.'],
  ['Frappe MCP','The separate Python package is deprecated. Its documented decorators register HTTP tools. The current framework guide points to built-in support.','Omit. No extra record store is needed. Revisit only for a specific client that cannot use typed commands. Require the same grants, input restrictions and receipts. Disable endpoint and revoke tokens on rollback.'],
 ],
 blocks=[('What would change the decision','For R1, local leads and drafts remove the entire site dependency. For R2, compare a read-only connection plus manual draft import with the transactional extension. Choose manual import if the site operator cannot install or maintain that extension.')],
 sources=[src(FW,P,'Framework'),src(ERP,P,'ERPNext'),src(HR,P,'HR'),src(HD,P,'Helpdesk'),src('mcp','README.md','Deprecation'),src('mcp','frappe_mcp/__init__.py','MCP code'),('Current MCP guide','https://docs.frappe.io/framework/guides-integration/mcp')]),
dict(
 title='Payroll and support can trigger work on save',
 intro='Deferred · Payroll and support require separate pilots. The upstream controllers expose useful behavior and consequences that an owner would be unlikely to infer from a generic Save button.',
 blocks=[
  ('Payroll    Trace the actual transition','Payroll Entry.on_submit sets the entry to Submitted and creates salary slips. The controller separately checks for existing slips, submits slips and handles accruals. Inspect jobs and their outcomes before claiming completion. No RunOrgs payroll calculation, filing, payment or remittance has been verified.'),
  ('Payroll    Run a shadow period','Create synthetic workers and one pay period in an isolated site. Disable outbound channels and banking. Have a payroll specialist supply expected inputs and totals. Test overlapping entries, duplicate submission, one rejected employee and a corrected period. Compare the slips, jobs and ledger before enabling even a preview. Fall back to a reviewed input export.'),
  ('Support    Treat creation as a possible send','HD Ticket.after_insert triggers telemetry and a new-ticket event. It can create a linked communication, process inline media and send acknowledgment for an email ticket under configured conditions. A “Draft replies only” promise fails if the source itself can send on insert.'),
  ('Support    Prove silence','Use a synthetic ticket with a redacted attachment. Disable telemetry, outbound mail, notifications and automations, and deny external egress. Inspect queues as well as traffic after import, reply preparation and reopening. Require zero attempted deliveries, one linked customer and a clear explanation of missing access.'),
  ('Choose the least invasive integration','Try the existing site’s Issue record against assignment, history, redaction and reopen requirements. Add Helpdesk only for a demonstrated gap, such as routing that cannot be represented safely. Migrate IDs once and disable the old writer before redirecting inbound tickets.'),
 ],
 sources=[src(HR,'hrms/payroll/doctype/payroll_entry/payroll_entry.py#L81','Payroll entry'),src(HR,'hrms/payroll/doctype/payroll_entry/payroll_entry.py#L337','Slip submission'),src(HD,'helpdesk/helpdesk/doctype/hd_ticket/hd_ticket.py#L216','Ticket insert'),src(HR,'README.md','HR project'),src(HD,'README.md','Helpdesk project')]),
dict(
 title='Linux operator preflight · inspect before launch',
 intro='Tested together · Compose configuration only. Apple silicon macOS, Docker Compose v2.31.0-desktop.2 and the pinned Frappe Docker files. No container was started and no image availability was proven.',
 blocks=[
  ('01    Prefer an existing deployment','Ask its operator for the site host, installed app versions, custom fields, test company and restricted read identity. Verify TLS and a denied cross-site read. For a new pilot use an isolated Linux AMD64 machine. Keep the ERP optional. The upstream pwd.yml is a disposable demonstration.'),
  ('02    Recreate the source tree','Run git clone --depth 1 --branch v5.0.0+f16 https://github.com/frappe/frappe_docker.git then cd frappe_docker and git rev-parse HEAD. Expect e2432ea51c43dfcff39a080cbbdd2465f39443c5. Stop on mismatch. The original inspection used individual files from this commit.'),
  ('03    Resolve without pulling','Run docker compose --env-file example.env -f compose.yaml config --services. Seven services resolved. The example environment selected ERPNext v16.63.0. For this probe only, set ERPNEXT_VERSION=v16.64.1 in the shell environment.'),
  ('04    Add both data services','Run docker compose --env-file example.env -f compose.yaml -f overrides/compose.mariadb.yaml -f overrides/compose.redis.yaml config --services. Ten resolved, adding db, redis-cache and redis-queue. Repeat with --images instead of --services. Image references included frappe/erpnext:v16.64.1, mariadb:11.8 and redis:8.6-alpine.'),
  ('05    Interpret the limit','Initial inspection found no bench executable or local Frappe images and about 997 MiB free at that point. No full stack was installed. A successful configuration parse establishes neither a working Quotation form nor a compatible framework inside the image. Never start this example environment with its default credentials.'),
 ],
 sources=[src(DK,'README.md','Operator overview'),src(DK,'compose.yaml','Base'),src(DK,'example.env','Dry-run settings'),src(DK,'overrides/compose.mariadb.yaml','MariaDB'),src(DK,'overrides/compose.redis.yaml','Redis'),src(DK,'pwd.yml','Disposable demo')]),
dict(
 title='Provision and restore a quarantined ERP test site',
 intro='Proposed · Unrun Linux procedure for a dedicated pilot host. Requires Docker Engine, Compose, private DNS and a reviewed image set. The commands apply to upstream services.',
 blocks=[
  ('01    Prepare','In the pinned checkout, create a private .env from the reviewed settings. Restrict it to the operator. Replace sample secrets with generated credentials and remove conflicting environment overrides. Pin all images by verified digest in a final lock.yaml override. Deny Internet egress, inbound public traffic and access to the host socket.'),
  ('02    Start only the pilot','In Bash run export COMPOSE_FILE=compose.yaml:overrides/compose.mariadb.yaml:overrides/compose.redis.yaml:lock.yaml. Run docker compose config --images. After verifying digests, run docker compose up -d db redis-cache redis-queue configurator backend. Require a successful configurator exit. Check docker compose exec backend bench version against both app pins. Stop if they differ.'),
  ('03    Initialize once','Run docker compose exec backend bash. In the Bench directory, run bench new-site forma.test --install-app erpnext. Use secure prompts. On interruption, inspect the site and database before continuing. Never force a second create. Allow the frontend only through a private TLS proxy with a fixed site mapping. Verify the company defaults and source roles before testing.'),
  ('04    Capture and restore','Quiesce writers. Run bench --site forma.test backup --with-files. Preserve configuration, encryption keys, app manifest and checked file hashes securely off-host. On a clean matched site with jobs paused, run bench --site forma.test restore /restore/db.sql.gz --with-public-files /restore/public.tar --with-private-files /restore/private.tar using the actual archive paths.'),
  ('05    Prove rollback','In a quarantined upgrade clone run bench --site forma.test migrate. Verify the draft, attachments, foreign keys, permissions and empty outbound queues. If migration fails, restore the pre-upgrade snapshot onto the previous image set. Never point an older binary at upgraded data. Re-enable schedules only after reconciling outstanding operations.'),
 ],
 sources=[('Site model',F+'basics/sites'),('New site',B+'new-site'),('Backup',B+'backup'),('Restore',B+'restore'),('Migrate',B+'migrate'),src(DK,'compose.yaml','Service layout')]),
dict(
 title='Client and remote display candidates',
 intro='Upstream documented · Release pins inspected 29 Dec 2026. The shell runs the interface. Private work and control leases stay with the execution service.',
 cols=['Owner / repository','Tag · commit','Published','Terms','Decision and support boundary'],widths=[18,23,12,13,34],
 rows=[
  index('tauri','MIT or Apache 2.0','Pilot the v2 line for desktop packaging. Exclude v3 prereleases. Verify on both operating systems before adopting.'),
  index(AR,'Apache 2.0','Pilot selected React Aria Components. The pin names the package within the larger Adobe project. Keep original RunOrgs styling.'),
  index(NV,'MPL 2.0 core','Deferred. Consider when an approved private display already speaks RFB and the native viewer fails a tested need.'),
  index('sandbox','Apache 2.0','Deferred. Compare only for a gap in the existing isolated desktop. Treat provided deployment examples as development assets.'),
 ],
 blocks=[
  ('Maintenance evidence','Use the per-package tag, repository issue history, dependency notices and upgrade tests together. No vendor response time, supported Hermes pairing or compatible binary matrix was established. Require an internal owner for each shipped dependency.'),
  ('Minimal fallback','Keep a browser-based prototype of the same local views for evaluation. Omit interactive screens and the alternate sandbox if the text workflow is sufficient. No business role acquires new powers by installing a different client.'),
 ],
 sources=[license_link('tauri'),src('tauri','LICENSE-MIT','Tauri MIT'),license_link(AR),src(AR,'NOTICE.txt','Adobe notices'),license_link(NV),license_link('sandbox')]),
dict(
 title='A small desktop shell and ordinary controls',
 intro='Proposed · Test the hardest interaction first. Open a pricing issue, edit a rate, save, export the PDF to a chosen folder and return focus to the revised price.',
 cols=['Decision','Upstream contract or implementation','RunOrgs proof and fallback'],widths=[18,38,44],
 rows=[
  ['Package the client','Tauri v2 capabilities scope commands by context. The authority implementation resolves access against origin and window or webview labels. Its workspace declares Rust 1.92.','Medium effort. Build signed macOS and Windows installers against WKWebView and WebView2. Test first run, offline restart, denied file access and update rollback. Compare an Electron build if platform webviews diverge.'],
  ['Minimize native access','Treat public capabilities as configuration. Private framework IPC internals can change. Register only the export dialog, scoped write and other reviewed commands.','Never give a remote preview native privileges. Bind export to the selected file. Use the OS credential store and a per-company local draft cache. Keep the prior signed client until schema compatibility is verified.'],
  ['Select a table','React Aria Components exports Table. Its implementation imports internal collection helpers. Use the public package and lock compatible React and React DOM peers.','Low initial effort. Prefer ordinary HTML for read-only totals. Add the component for sortable, selectable records. Key selection to record IDs and company. On unmount, clear transient rows and focus state.'],
  ['Require accessible results','Keyboard behavior depends on the rendered children and application handlers. The package supplies neither business state nor access checks.','Check VoiceOver and NVDA, keyboard-only sorting, selection announcements, focus after a conflict and 200% zoom. Revert to a labeled HTML table and row actions on failure.'],
 ],
 sources=[('Tauri prerequisites','https://v2.tauri.app/start/prerequisites/'),('Capabilities','https://v2.tauri.app/security/capabilities/'),src('tauri','Cargo.toml','Workspace'),src('tauri','crates/tauri/src/ipc/authority.rs#L462','Resolution'),('Table API','https://react-aria.adobe.com/Table'),src(AR,'packages/react-aria-components/src/Table.tsx','Table source'),src(AR,'packages/react-aria-components/package.json','Peers')]),
dict(
 title='A viewer and a worker solve different problems',
 intro='Deferred · Use Hermes first. Neither fallback changes the employee’s authorized accounts. Expose text progress and a separate official connection flow until isolation and handback pass.',
 blocks=[
  ('A display protocol','The public noVNC RFB object consumes an RFB stream over a WebSocket. The presence of a WebSocket alone proves no compatibility. Test real frame and resize handling, layout, reconnect, keyboard release, pointer coordinates and international input. A viewOnly client flag cannot enforce exclusive control.'),
  ('A private relay','Medium effort only if the protocol matches. Run one authenticated relay on the private host. Bind each short-lived ticket to viewer, lease generation, company, employee and operation. Verify input server-side, block clipboard by default and close stale sockets. Persist no frames or credentials. Roll back to text and revoke every ticket.'),
  ('An alternative desktop','Agent-infra Sandbox exposes a broader API for files, shell and other tools. Its example Compose file uses a floating image, unconfined seccomp, a host gateway and a published port. These settings do not establish a company boundary. No ordinary employee should receive direct debug, shell, VNC or administrative endpoints.'),
  ('A replacement experiment','High effort. In an isolated Linux VM, pin a reviewed build, restrict network and system calls, and mount only one synthetic workspace. Recreate the process. Verify file checksums and separately check profile continuity. Measure peak memory, disk, idle cost and restart latency against the same Hermes workload.'),
  ('Exit test','Remove the alternative image and discard the experimental session. Restore only reviewed files through the artifact service. Block adoption if it requires broad credentials, loses permission enforcement, exposes sensitive frames or changes the authority model.'),
 ],
 sources=[src(NV,'docs/API.md','RFB API'),src(NV,'core/rfb.js','RFB implementation'),src('sandbox','docker-compose.yaml','Sandbox Compose'),src('sandbox','sdk/python/README.md','Python SDK'),src('sandbox','README.md','Sandbox scopes')]),
dict(
 title='Turn upstream reports into regression tests',
 intro='Unknown · Issue history reviewed 29 Dec 2026. Reports are leads from their respective projects. None was reproduced in RunOrgs. An issue’s state alone cannot establish a fix in a pinned build.',
 cols=['Reported case','Exercise on a disposable fixture','Required result'],widths=[25,40,35],
 rows=[
  ['ERPNext #73046 · asset duplication','Use a synthetic fixed-asset order. Compare invoicing before receipt with receipt before invoicing. Inspect references and ledger entries.','Exactly one intended asset and matching value. Quarantine out-of-order postings until verified.'],
  ['Frappe #50012 · zero-valued filters','Save one draft and one submitted test record. Filter on numeric docstatus 0. Compare a named read with collection results.','Only drafts appear. Reject a response that includes a submitted document in the editable draft list.'],
  ['Docker #2156 · open','Start several services sharing the same empty test sites volume. Interrupt asset setup once. Retry after the configurator exits.','All expected assets resolve once. Preserve the site and diagnose a failed start before retrying.'],
  ['Helpdesk #4060 · open','Apply an unsaved ticket filter, open a ticket and go Back. Repeat after revoking the ticket grant.','Restore the filter and scroll position. Recheck access before restoring the row.'],
  ['HR #5818 · open','Seed a carried leave balance. Add two compensatory leave requests in succession. Compare entitlement rows and remaining days.','Carry forward once. A repeat request cannot increase the prior period balance.'],
  ['noVNC #2091 · closed','Exercise both native and relay-wrapped WebSockets in each target webview before lease transfer.','If the transport is unsupported, deny input and return to the text summary. No phantom live badge.'],
  ['Sandbox #278 · open','Run the evaluation harness against an empty selection and a missing file. Check test IDs and executed counts.','Zero executed cases must fail the gate even when a process exits successfully.'],
 ],
 sources=[issue(ERP,73046),issue(FW,50012),issue(DK,2156),issue(HD,4060),issue(HR,5818),issue(NV,2091),issue('sandbox',278)]),
dict(
 title='Choose a maintenance path before writing glue',
 intro='Proposed · Make each upstream release replaceable behind a small contract. A stable upstream URL alone does not guarantee the behavior of a custom installation.',
 cols=['Strategy','Use it for','Ownership, update and exit'],widths=[19,34,47],
 rows=[
  ['Wrap a service','Frappe list and record reads. Start from documented REST. Introduce a site app only for atomic command claims and source validation.','Connector owner records app versions, site customization and fixtures. Re-run read, denial, replay and stale-write checks after every patch. Disable writes on drift. Keep original remote identifiers for manual recovery.'],
  ['Embed a library','A selectable table or desktop shell. Import public exports only. Keep noVNC conditional on protocol proof.','Desktop owner pins dependencies and rebuilds a signed client. Mount and unmount the decision view twice. Check listener cleanup, keyboard behavior and access after switching companies. Swap the component behind the same view contract.'],
  ['Contribute upstream','If numeric zero filters fail on the supported release, reduce the failure to a standalone request and its expected result.','Maintainer submits a synthetic regression and focused fix. Keep a documented workaround with an expiry review. Adopt a released fix only after replaying the original case.'],
  ['Temporary narrow fork','Only for a release blocker with no safe wrapper and no timely upstream fix. For a reproduced transport mismatch, scope changes to noVNC’s socket adapter and its transport tests.','Record the base SHA, changed paths, patch, license obligations, named maintainer and removal condition. Reapply against each security release in isolation. Exit on an upstream passing release. If the patch grows into a second viewer, remove the viewer.'],
  ['Omit the layer','No ERP for first drafts. No desktop stream for text work. No MCP when typed operations suffice.','Product owner records the missing capability, states its effect in the UI and tracks the test that would justify adding it. Do not run two writers or wake the same job twice.'],
 ],
 sources=[issue(AR,11160),src(FW,'frappe/api/v1.py','Document reads'),src(NV,'docs/API.md','Transport API'),src('mcp','README.md','Deprecated package')]),
dict(
 title='What can leave the build system?',
 intro='Proposed · Distribution review for qualified counsel and release engineering. Record terms per artifact and deployment. This review makes no new RunOrgs license decision.',
 cols=['Artifact or route','Evidence to retain','Gate before shipping'],widths=[21,36,43],
 rows=[
  ['Desktop installer','Inventory actual binaries, JS, plugins, Rust crates, fonts and icons by version, digest and origin. Retain Tauri’s chosen license and relevant Adobe notices.','Check transitive notices, modified files, redistribution and signing. Preserve an offline third-party notices view. Verify OS webview redistribution separately from the shell.'],
  ['Viewer bundle','noVNC core uses MPL 2.0. Its HTML and CSS are BSD-2-Clause, Orbitron uses OFL 1.1 and image assets have separate share-alike terms.','Review covered files, bundled dependencies and corresponding source access for distributed code. Prefer original assets. Ship no upstream logos by default.'],
  ['Containers and appliances','The Docker recipes use MIT. ERPNext and HR use GPL v3. Preserve each image digest, source tree, changes, dependencies, build instructions and included notices.','Review the complete distribution for corresponding source and installation-information duties. An MIT deployment recipe does not settle the contents of an image.'],
  ['Customer-hosted','Record who supplies each binary, custom app and patched component. Distinguish an operator pulling upstream images from receiving a prebuilt appliance.','Review plugins, linking, combined works and applicable source delivery. A network boundary alone cannot settle these questions. Verify the customer can rebuild or obtain required source.'],
  ['Managed service','Helpdesk carries AGPL v3. Keep modifications traceable to each deployed revision. Inventory browser-delivered code too.','Review remote interaction with modified versions and provide required source access before hosting. Reassess on every change in packaging or customer access.'],
  ['Assets and accounts','Track trademark policies, font embedding, SVG provenance, model weights, provider terms, OAuth clients, redistribution, regional restrictions and retention separately.','Confirm commercial and delegated rights per provider and client. Remove uncertain assets or integrations. A successful sign-in gives no evidence of rights to redistribute a client or pool accounts.'],
 ],
 sources=[('Apache 2.0','https://www.apache.org/licenses/LICENSE-2.0'),('MPL guidance','https://www.mozilla.org/en-US/MPL/2.0/FAQ/'),license_link(NV),license_link(ERP),license_link(HD),src(ERP,'TRADEMARK_POLICY.md','Marks'),src(ERP,'attributions.md','Attributions')]),
dict(
 title='Replay a lost draft response without sending',
 intro='Tested together · Synthetic command model only. Run python3 erp.py in the editable source folder. Python 3.14.3 on macOS. This probe uses temporary SQLite data, no ERP server and no external account.',
 cols=['Case','Synthetic input','Observed assertion'],widths=[22,43,35],
 rows=[
  ['Lost response','Commit a claim and a linked draft at $2,000. Discard the returned ID and close the database. Reopen it and submit the same key and input.','Recovered the same draft. One quote remained after reopening.'],
  ['Changed input','Reuse the key at a different price, then submit against an earlier local revision.','Rejected both. Neither write changed the saved amount.'],
  ['Competing operation','Use another key to create the same company and source document again.','The second link failed the unique document constraint. Its claim rolled back.'],
  ['Authority','Remove the grant and replay an existing key. Exercise a prohibited submission.','Both were denied. One claim, one draft and zero postings remained.'],
 ],
 blocks=[
  ('Reproduce the field inspection','Optionally append the path to a checkout of ERPNext v16.64.1. The script reads the parent and item JSON, checks field counts and verifies the Sales User submit flag. It does not import ERPNext.'),
  ('Next proof · unrun','Repeat against a clean site through the real connector. Race two clients, cut the link after commit and kill one worker. Require one Quotation, one recoverable result, no email queue entry and no invoice or ledger entry. Any unexplained result disables ERP writes. A serial SQLite probe cannot establish network or concurrent behavior.'),
 ],
 sources=[src(ERP,Q+'json','Parent schema'),src(ERP,'erpnext/selling/doctype/quotation_item/quotation_item.json','Item schema'),src(FW,'frappe/api/v1.py','Upstream REST boundary')]),
]


def probe():
    """Tiny executable model of claims, not production ERP permissions or code."""
    import sqlite3
    import tempfile
    from pathlib import Path

    def apply(key, cents=200000, revision=4, permission=True, action='draft'):
        if not permission or action != 'draft':
            raise PermissionError('denied')
        tenant, record = 'forma', 'Q-104'
        with db:
            existing = db.execute(
                'SELECT record, revision, cents FROM claims WHERE tenant=? AND key=?',
                (tenant, key)).fetchone()
            if existing:
                if existing != (record, revision, cents):
                    raise ValueError('changed')
                return existing[0]
            if revision != db.execute(
                    'SELECT revision FROM source WHERE tenant=? AND record=?',
                    (tenant, record)).fetchone()[0]:
                raise ValueError('stale')
            db.execute('INSERT INTO claims VALUES (?, ?, ?, ?, ?)',
                       (tenant, key, record, revision, cents))
            db.execute('INSERT INTO drafts VALUES (?, ?, ?)', (tenant, record, cents))
            return record

    with tempfile.TemporaryDirectory() as folder:
        location = Path(folder) / 'fixture.sqlite'
        db = sqlite3.connect(location)
        db.executescript("""
            CREATE TABLE claims(tenant TEXT, key TEXT, record TEXT, revision INT, cents INT, PRIMARY KEY(tenant,key));
            CREATE TABLE source(tenant TEXT, record TEXT, revision INT, PRIMARY KEY(tenant,record));
            INSERT INTO source VALUES ('forma','Q-104',4);
            CREATE TABLE drafts(tenant TEXT, record TEXT, cents INT, PRIMARY KEY(tenant,record));
            CREATE TABLE postings(record TEXT);
        """)
        apply('forma-q104-link-4')
        db.close()
        db = sqlite3.connect(location)
        ref = apply('forma-q104-link-4')
        if ref != 'Q-104':
            raise AssertionError('Recovery failed')
        errors = []
        for key, fields, expected in [
            ('forma-q104-link-4', {'cents': 200001}, ValueError),
            ('stale', {'revision': 3}, ValueError),
            ('another', {}, sqlite3.IntegrityError),
            ('forma-q104-link-4', {'permission': False}, PermissionError),
            ('new', {'action': 'submit'}, PermissionError),
        ]:
            try:
                apply(key, **fields)
            except expected as exc:
                errors.append(str(exc))
            else:
                raise AssertionError('Unexpected success for ' + key)
        counts = [db.execute('SELECT count(*) FROM '+table).fetchone()[0]
                  for table in ('claims', 'drafts', 'postings')]
        amount = db.execute('SELECT cents FROM drafts').fetchone()[0]
        db.close()
        if counts != [1, 1, 0] or amount != 200000:
            raise AssertionError((counts, amount))
        print(ref, 'checks:', errors, 'claims/drafts/postings:', counts, 'amount:', amount)


def inspect_fields(root):
    import json
    from pathlib import Path
    folder = Path(root) / 'erpnext' / 'selling' / 'doctype'
    for name, count, required in [('quotation', 130, 12), ('quotation_item', 78, 5)]:
        doc = json.loads((folder / name / (name+'.json')).read_text(encoding='utf8'))
        counts = len(doc['fields']), sum(bool(f.get('reqd')) for f in doc['fields'])
        if counts != (count, required):
            raise AssertionError((name, counts))
        print(name, 'fields/required:', counts)
        if name == 'quotation':
            if not any(g.get('role') == 'Sales User' and g.get('submit') for g in doc['permissions']):
                raise AssertionError('Review Sales User permissions again')
            print('Sales User submit flag found')


if __name__ == '__main__':
    import sys
    probe()
    if len(sys.argv) == 2:
        inspect_fields(sys.argv[1])
