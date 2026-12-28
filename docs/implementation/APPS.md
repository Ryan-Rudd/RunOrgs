# Business apps

Open **Business → Apps**. Enter “Create a system to track our customers, quotes, jobs, invoices and follow-ups.” Choose **Preview app**, check the fields and use **Test and activate**. A matching existing CRM is offered first so you can keep its customer history. Saving a draft leaves data entry disabled.

## Operating the CRM

1. Add a customer. Select them in a quote and enter a quantity and unit price. The total updates as you type. Marking a quote Sent records a status supplied by the operator. It schedules one follow-up, even after repeated edits. It does not send the quote.
2. Link a job to its customer and quote, then an invoice to the job. The app rejects missing and mismatched references. Reassign dependent records before deleting a parent.
3. Search by field values or linked names. Select a status, sort by a column heading and save the view. The board and count chart group by status. The calendar groups matching records by date in an agenda. Records without a date are shown separately.
4. **Settings** manages app access, local follow-up rules, activity, backups and archive. The default rules create open follow-up records three days after a prospect import and seven days after a quote is marked sent. Dates use the operator’s local calendar. These are local work items without a scheduler or external messaging.
5. Open any saved record from its first column to edit or delete it. A document reference links to a local workspace file. The app does not copy the file or grant anyone access to its contents.

The sales example includes [25 cited prospects, unsent drafts and a reproducible CRM proof](SALES.md).

## Generation and data model

[Templates](../../src/business/apps/templates.ts) map the request and business context to a bounded declarative schema. A construction CRM includes site addresses and permit references. Marketing agencies get brand attachments and channels. Other starting points include project tasks, suppliers and inventory, property research, bids, onboarding, campaigns, recruiting, support tickets, maintenance and catalogs. Unrecognized requests start with an editable tracker. This is local template selection, with no remote model call or unrestricted code generation.

[The schema](../../src/business/apps/schema.ts) stores optional company state at `org.apps` as `{version: 1, items: [...]}`. Earlier workspaces without this field continue to load. Each app owns stable table and field IDs, typed records, explicit forms, relations, workflows, saved views, grants and a revision. Activation inserts test records into a throwaway copy of every form, validates the linked result and discards the test data. App changes flow through the existing company workspace and persistence layer.

The field editor supports text, rich text with Markdown preview, email, public web URLs, numbers, currency, dates, choices, employee and file references, relations and calculations. Calculations combine two numeric fields from the same row with one arithmetic operation. Numeric inputs support up to six decimal places, currency up to two. Results round to two decimal places with ties away from zero. Missing operands yield an empty result. Zero divisors, unsafe magnitudes, references to other calculated fields and executable expressions are rejected. Currency uses the company setting and no exchange rates.

## Permission and disclosure boundaries

The owner creates, activates, edits and archives apps. The [local command API](../../src/business/apps/domain.ts) requires a company and actor supplied by a trusted caller. Access checks deny inactive employees, mismatched companies and ungranted requests. Read can query records. Write adds and edits records and imports staged data. Review permits independent review. Only the owner can grant access, delete records, export, alter schema, restore and approve a reviewed draft. Treat this as local application policy. An API caller must establish the actor identity outside untrusted input.

The entire database stays in the owner workspace. Local permissions alone do not transmit data to Hermes. For an authorized read-only excerpt in a Hermes company, give the employee access in **Settings**, open a record and select **Share excerpt**. Choose one employee and individually select fields. Inspect the exact text and approve sharing. The existing Knowledge flow binds consent to the version and recipient. Matching passages can reach the employee’s configured provider after synchronization. File contents, direct email and phone fields and linked records are omitted. Review free text carefully. Revoke the note in Knowledge to stop future retrieval. Changing disclosed values, removing access in the app, archiving or restoring withdraws the corresponding grant on synchronization. Earlier disclosures cannot be recalled.

For a real review, grant Review to an independent manager and ask them to examine the draft in Chat. In Outreach, locate their response after the last edit and confirm that it covers the exact draft. The app records the owner’s attestation and message ID. An owner can then approve the wording or request changes. Editing the message or customer clears decisions. There is no automatic mail delivery, direct Hermes write tool or autonomous authorization to create apps.

## Imports, migrations and recovery

- **Import CSV** accepts a header and up to 500 rows in 1 MiB. It supports quoted commas, doubled quotes and multiline fields. Named links must resolve to one record. Read the skipped rows and preview the rest before committing. Calculations and review metadata are system-managed. CSV export protects spreadsheet formulas and uses record identifiers for links. Use backups for lossless restoration.
- In Customers, choose **Prepare unsent outreach** to stage leads. Each needs a business name, public source URL and observed signal. A normalized name, email, phone or website host shared with an existing customer or earlier row flags a possible duplicate. Resolve branch locations sharing a domain manually. The evidence is provided by the operator and is not independently fetched or verified on import.
- **Fields** previews changes, reports affected values and dependent views, then validates the resulting schema against existing rows. Built-in labels can change. Their field types and underlying identifiers are protected. Incompatible migrations fail without changing the original.
- Before importing, removing a record, editing a schema or restoring, the app keeps one rollback checkpoint. The next such operation replaces it. In **Settings**, choose **Preview rollback**, inspect the record counts and choose **Restore version**. Downloaded JSON backups contain plain-text records, schema, workflows and views. Store them privately. Restore only trusted backups from this same company and app. Restoration takes a fresh checkpoint, clears permissions and returns outreach to Draft. A backup excludes linked file bytes and cannot recreate an entire deleted company.
- Limits are 12 apps per company, 16 tables per app, 32 fields per table, 2,000 total rows per app, 150 recent activity entries, 2 MiB of live data per app and 6 MiB per company with additional space reserved for recovery. Stale form revisions and staged imports are rejected when a newer version has reached the active workspace. There is no multi-user transaction server.

## Verification

Run the focused tests and the native acceptance replay from the repository root. The latter requires a current Electron build and opens a disposable workspace with fictional records.

```sh
npx vitest run src/business/apps
node scripts/business-apps-desktop.mjs
```

[Acceptance I](../../scripts/business-apps-desktop.mjs) passed with the exact request above in the local Electron build. It generated eight linked forms and entered a customer, a quote for three units at 42.50, a job and an invoice. It verified the 127.50 total, automatic follow-up, linked customer search, empty and matching status filters, a reviewer grant, cold application restart, actual CSV and JSON downloads, a schema preview, a custom field edit and file-based restoration. The restored customer survived and employee grants were cleared. The replay uses no model and makes no claim about hosted deployments.
