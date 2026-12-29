"""Proposed business workspaces and acceptance journeys. Only synthetic records."""
screens, flows, pages = [], [], []
R1, R2, L = "R1", "R2", "Later"

def view(num, title, route, phase, roles, entry, purpose, copy, focus, help, exit, writer, rows, controls, fields, extra):
    screens.append(dict(num=num, title=title, route='/business/'+route, phase=phase, roles=roles,
        entry=entry, purpose=purpose, copy=copy, focus=focus, help=help, exit=exit, writer=writer,
        rows=rows, controls=controls, fields=fields, extra=extra))

def journey(num, title, goal, *steps):
    flows.append(dict(num=num, title=title, goal=goal, steps=list(steps)))

def field(name, kind, default, when, error):
    return name,kind,default,when,error

def ref(name, source, when="Required on selection"):
    return field(name, "One active, permitted record ID", source, when, "Choose an available "+name.lower()+".")

def date(name, default, when="Required before save"):
    return field(name,"Local date · YYYY-MM-DD",default,when,"Choose a valid "+name.lower()+".")

def amount(name, default, when="Required before save"):
    return field(name,"USD · 0–999,999.99",default,when,"Enter a nonnegative amount in cents or dollars with up to two decimals.")

def note(name, default="Blank", when="Required before commit"):
    return field(name,"Plain text · 1–500 characters",default,when,"Add "+name.lower()+" in 500 characters or fewer.")

def choice(name, allowed, default, when="Required before save"):
    return field(name,allowed,default,when,"Choose a listed "+name.lower()+".")

def form(name, limit, default="Blank", when="Required before save"):
    return field(name,f"Text · 1–{limit} characters",default,when,f"Enter {name.lower()} in {limit} characters or fewer.")

local = "RunOrgs company record store"
erp = "Connected ERP site via trusted command service"
finance = "Connected ERP accounting ledger"
hr = "Restricted personnel store"
events = "RunOrgs decision and operation log"
delivery = "Provider for delivery status · RunOrgs for intent"

view(80,"Leads","leads/:id",R1,"Owner · permitted lead editor","Business → Leads → Bloom Dental",
"Match an inquiry to its source before assigning a draft.","Lead L-104 · No outreach authorized","Company",
"Show matching criteria and the original file row.","Back restores the lead filters and selected row.",local,
[("Company","Bloom Dental"),("Owner","Forma Studio · Owner"),("Source","Forma Studio.csv · Row 3"),("Possible duplicate","Row 7 · Repeats L-104 · Skip"),("Outreach","No marketing consent on file")],
[("Save lead","Editor · valid company and source","save_lead","Lead L-104 saved.","Compare the newer edit before saving.",80,False),
("Match company","Reader · company or domain","read.company_matches","Existing organizations ranked by match.","Keep unmatched if domains are shared.",80,False),
("Attach source","Editor · permitted file and row","attach_lead_source","Row preview linked.","Replace an inaccessible file.",80,False),
("Review duplicate","Owner · conflicting pair in this company","read.lead_diff","Side-by-side values and retained ID.","Refresh both versions if either changed.",80,False),
("Merge into L-104","Owner · reviewed pair and winning fields","merge_leads","One lead retained. Alias redirects.","Reload the changed field. Nothing merged.",80,True),
("Suppress outreach","Owner · identified party","suppress_contact","Future marketing outreach blocked.","Pause outbound work if status is uncertain.",80,True),
("Draft proposal","Editor · unique lead and source","local.quote_new","Draft editor opened. Nothing sent.","Resolve duplicate or request access.",82,False)],
[form("Company",120,"Imported name"),form("Contact",100,"Imported person","Optional on save"),
field("Email","Single address · 254 characters","buyer@bloom.example","If present, on blur","Enter one complete address."),
ref("Company match","C-21 · Confirm match","Optional until conversion"),ref("Source","Selected CSV row"),ref("Owner","Current owner"),
choice("Keep value","Existing / incoming / custom","Existing","Each differing field at merge")],
[("Concurrent edits","Mia's v2 contact draft cannot overwrite James's v3 source change. Compare both snapshots, reapply only chosen values and save against v3. An unresolved conflict blocks conversion."),
("Merge effect","Normalize domain and email for candidate search. Skip identical repeated IDs and email by default. Review changed fields before a merge. Preserve both source rows, links and the strictest suppression. A duplicate row remains staged until reviewed. Merge reversal requires a checked split and reassignment of later references.")])

view(81,"Sales pipeline","opportunities/:id",L,"Owner · sales editor","Business → Pipeline → Bloom Dental",
"Make the forecast explicit and keep it out of the ledger.","Opportunity O-104 · Proposal","Stage",
"Show probability assumptions and current quote.","Back restores the stage column and keyboard position.",erp,
[("Lead","Bloom Dental · L-104"),("Stage","Proposal"),("Expected value","$2,000.00"),("Probability","60% · Weighted $1,200.00"),("Recognized revenue","See accounts")],
[("Save opportunity","Sales editor · owner, amount and stage","save_opportunity","Forecast recalculated.","Reload the changed opportunity.",81,False),
("Qualify lead","Sales editor · fit note and contact","qualify_lead","Qualified · sales owner assigned.","Add a missing contact or rationale.",81,False),
("Move stage","Sales editor · open destination","move_opportunity","Stage updated. No posting.","Choose an allowed preceding stage.",81,False),
("Prepare quote","Sales editor · qualified lead","local.open_quote","Current draft or new proposal.","Open the existing draft on collision.",82,False),
("Mark won","Sales editor · accepted quote proof","close_won","Won · Removed from open forecast.","Link signed acceptance first.",81,True),
("Mark lost","Sales editor · reason","close_lost","Lost · History retained.","Supply a reason. Open work stays visible.",81,False),
("Reopen","Sales editor · closed opportunity and reason","reopen_opportunity","Qualified again. Orders unchanged.","Resolve duplicate open deal first.",81,False)],
[ref("Lead","Current lead"),ref("Salesperson","Lead owner"),amount("Value","Latest scoped estimate"),
field("Probability","0–100% · 0.01% steps","Unset","Before forecasting","Enter a probability from 0 to 100%."),
choice("Stage","Inquiry / Qualified / Proposal / Negotiating","Inquiry"),note("Reason","Blank","Qualification, loss or reopening"),ref("Acceptance","Selected response","Required for Won")],
[("Keyboard move","Focus the card and choose Move stage. Use arrows to pick a stage and Enter to commit. Escape retains the original position. Drag invokes the same command. Closing requires its own action."),
("Forecast","Expected value times probability contributes only to the open forecast. Won records count as bookings when an accepted order exists. Neither change creates a financial entry.")])

view(82,"Proposal draft","proposals/:id",R1,"Owner · assigned drafter","Business → Proposals → Q-104",
"Price one version against the current source costs.","Q-104 · Bloom Dental · Draft v3 · Nothing sent","Line item",
"Explain the gap between cost, price and margin.","Back offers to keep the local draft or discard the edit.",local,
[("Scope","Website refresh · Bloom Dental"),("Cost","$1,200.00"),("Net sales","$1,500.00"),("Margin","20% · At least 40% required"),("Delivery attempts","0")],
[("Save draft","Drafter · party, source and valid lines","save_quote_draft","New version saved. Nothing sent.","Compare edits against the current version.",82,False),
("Add line","Drafter · fewer than 100 lines","local.append_line","Blank line added.","Remove a line or split the proposal.",82,False),
("Preview PDF","Reader · saved version","read.quote_preview","Preview shows version and draft mark.","Rebuild from the saved version.",82,False),
("Review pricing","Reviewer · current quote","read.price_decision","Margin exception opened.","Reload the decision if superseded.",15,False),
("Request revision","Owner · correction and version","request_revision","Assigned drafter gets a revision request.","Reassign an unavailable employee.",13,False),
("Export PDF","Owner · approved version","local.export_preview","Choose a local destination.","Resolve open pricing issues.",19,False),
("Discard local edits","Editor · unsaved changes","local.discard","Saved version restored.","Reload the last saved version.",82,False)],
[ref("Party","Current lead"),ref("Source","Lead evidence"),form("Line item",160,"Proposed scope"),
choice("Charge type","Flat / Labor / Material","Flat"),
field("Quantity","0.001–9999.999 · hours or units","1","On blur","Enter a positive quantity with up to three decimals."),
amount("Unit cost","Source cost"),amount("Unit rate","Proposed rate"),amount("Discount","$0","Before save · no more than subtotal"),
choice("Tax treatment","No tax / Configured code","Unset","Before approval"),note("Terms","Company template","Before approval"),
date("Expiration","Unset","Before approval · after issue date"),note("Correction","Blank","Only for revision requests")],
[("Recalculate on edit","Multiply quantity by rate, round each line half up to cents, sum and subtract the discount. Apply the configured tax rules separately. Compare pre-tax net sales to total cost without rounding the margin. Zero price, missing costs or stale evidence block approval."),
("Boundary","A preview has no customer effect. An approved version is immutable. Any edit opens a successor draft and invalidates approval. R2 links an ERP draft. Conversion and delivery require later release gates.")])

view(83,"Sales invoice","invoices/:id",L,"Billing clerk · authorized poster","Business → Invoices → INV-104",
"Separate billing, posting and delivery.","INV-104 · Draft · No accounting entry","Order",
"Show the order, acceptance and any prior bill.","Back returns to the originating order.",finance,
[("Order","SO-104 · Accepted"),("Bill to","Bloom Dental"),("Line","Website refresh · $2,000.00"),("Tax","No tax · Fixture only"),("Posted","No")],
[("Save invoice draft","Clerk · accepted source and billable balance","save_invoice_draft","Draft saved. No posting.","Open the existing order installment.",83,False),
("Review posting","Poster · current draft and open period","read.posting_preview","Shows debits, credits and due date.","Correct missing accounts before posting.",83,False),
("Post to accounts","Poster · reviewed version and authority","post_invoice","Posted · Amount due updated. Nothing sent.","Query the ledger by operation key first.",83,True),
("Prepare delivery","Billing sender · posted version","preview_send","Delivery decision required.","Fix recipient or connector in Settings.",17,False),
("Record payment","Clerk · posted and outstanding","read.payment_entry","Open balance loaded.","Refresh on concurrent allocation.",95,False),
("Correct invoice","Poster · posted document","read.correction_options","Review reversal or credit.","Ask the period owner about a lock.",103,False)],
[ref("Company","Active ERP company"),ref("Order","Linked accepted scope"),ref("Customer","Order party"),
ref("Line items","Order installment"),choice("Currency","Company-approved currency code","Order currency"),
amount("Subtotal","Unbilled work"),ref("Tax rule","Order tax treatment"),ref("Receivable account","Company account map"),
date("Posting date","Current business date","Required in an open period"),date("Due date","Payment terms","Required · on or after posting")],
[("Idempotency","Reserve one billing key per company, accepted order revision and installment. A conflict opens the existing document. If a write times out, reconcile with the ERP before retrying."),
("Money and delivery","Payment status follows allocations, write-offs and credits. A posted invoice may be undelivered. A delivery receipt does not reduce the amount owed.")])

view(84,"Accounting","accounts/review",L,"Accountant · controller","Business → Accounting → Review",
"Inspect journals before closing a period.","Forma Studio · Open period · USD","Selected journal",
"Show source document, account mapping and missing checks.","Back returns to the reconciliation list.",finance,
[("Source","INV-104 · Posted"),("Receivable","Debit $2,000.00"),("Mapped credit account","Credit $2,000.00"),("Control difference","$0.00")],
[("Review journal","Accountant · posted or proposed entry","read.journal_lines","Balanced lines and source shown.","Resolve missing source or account.",84,False),
("Chart of accounts","Controller · company selected","read.chart","Posting accounts and parent groups.","Request chart access.",108,False),
("Add expense","Clerk · receipt available","local.expense","Draft expense opened.","Check duplicate receipt first.",108,False),
("Match bank line","Accountant · permitted statement","read.bank_candidates","Proposed allocations only.","Import a missing statement.",95,False),
("Lock period","Controller · reviewed cutoff and no unresolved lines","close_period","Cutoff saved. Earlier writes blocked.","Resolve unmatched lines or pending imports.",84,True),
("View report","Reader · approved report scope","read.ledger_report","Balances at selected cutoff.","Show last verified snapshot if offline.",93,False),
("Export journal","Accountant · selected period","export_journal","Local journal CSV prepared.","Choose another permitted destination.",84,True)],
[ref("Company","Current company"),date("Start","First day of fiscal period"),date("End","Period end","Required · not before start"),
ref("Journal","Selected transaction","Required to review"),note("Close evidence","Blank","Before locking")],
[("Review gate","No local shadow ledger. Controller validates fiscal calendar, chart, recognition policy, currency, rounding, tax treatment and permitted correction paths with qualified reviewers before enabling posting. Unsupported combinations remain read-only.")])

view(85,"Projects","projects/:id",L,"Project lead · contributor","Business → Projects → P-104",
"Turn accepted scope into milestones and track execution.","P-104 · Website refresh · Milestone 1","Milestone",
"Show baseline scope and requests to change it.","Back restores the project list and filters.",erp,
[("Customer","Bloom Dental"),("Baseline","SO-104 · $2,000.00"),("Milestone","Content handoff · Blocked"),("Waiting for","Client copy"),("Time logged","0.00 h")],
[("Save milestone","Project lead · scoped deliverable and owner","save_milestone","Milestone saved.","Break the dependency cycle.",85,False),
("Assign work","Lead · active contributor","local.assign_linked","Assignment composer linked to milestone.","Pick a permitted employee.",11,False),
("Log time","Contributor · open milestone","log_project_time","Time recorded. Nothing billed.","Resolve overlapping time entries.",85,False),
("Flag blocker","Contributor · reason","block_milestone","Owner sees blocker and due date.","Attach a reason and affected dependency.",85,False),
("Request amendment","Lead · changed scope","request_scope_revision","Baseline preserved. Draft change opened.","Resolve an existing amendment first.",82,False),
("Record sign-off","Lead · evidence for current deliverable","accept_milestone","Sign-off recorded.","Refresh changed deliverable.",85,True),
("Close project","Lead · all milestones accepted","close_project","Project closed. Billing unchanged.","Review open time or blocked tasks.",85,True)],
[ref("Order","Accepted order"),form("Milestone",100),ref("Owner","Project lead"),date("Due date","Order schedule"),
ref("Depends on","None","Optional · no cycles"),field("Hours","0.01–24.00 hours","Blank","Required to log time","Enter up to 24 hours without overlap."),
note("Blocker","Blank","Required to flag"),ref("Sign-off file","None","Required to accept")],
[("Work links","One milestone can have multiple AI assignments. A worker finishing does not close a milestone. Wait for the named reviewer, accepted artifact revision and evidence of sign-off. A revised budget requires fresh customer acceptance.")])

view(86,"Purchasing and stock","stock/:sku",L,"Stock clerk · purchasing approver","Business → Stock → ALT-110",
"Reserve only physically available parts.","Bay Auto Electric · Main store","SKU",
"Show stock movements and open purchase orders.","Back leaves placed orders intact.",erp,
[("SKU","ALT-110 · Alternator · Each"),("On hand","0"),("Reserved","0"),("Planned receipt","1 · Unconfirmed"),("Shortage","1 for RO-402")],
[("Reserve stock","Stock clerk · accepted order and free quantity","reserve_stock","Allocated units linked to order.","Request the missing quantity.",86,False),
("Request purchase","Buyer · justified shortage","request_purchase","Request pending approval. No order.","Open any existing request for this job.",86,False),
("Authorize purchase","Approver · approved supplier and cost limit","approve_purchase","Authorization bound to amount and supplier.","Refresh changed supplier terms.",86,True),
("Create order","Buyer · valid authorization","create_purchase_order","Purchase order recorded. Nothing sent.","Reconcile an uncertain order reference.",86,True),
("Receive or return","Clerk · open purchase line","read.stock_movements","Outstanding quantity shown.","Reopen the correct purchase line.",97,False),
("Transfer stock","Clerk · free units and two locations","transfer_stock","Both location balances updated.","Refresh if units became reserved.",86,True),
("Adjust quantity","Controller · recount and variance approval","post_stock_adjustment","Adjustment posted with reason.","Recount if another movement intervened.",86,True)],
[choice("Kind","Product / Service","Product"),form("SKU",48),form("Description",120),
choice("Unit","Each / Hour / Configured unit","Item master"),ref("Location","Current store","Required for products"),
ref("Destination","None","Transfers only · different store"),ref("Supplier","Preferred supplier","Purchases only"),
field("Quantity","1–99999 each or positive unit precision","Shortage","Before reservation or movement","Check quantity against free stock."),
amount("Purchase cost","Supplier quote","Before approval"),field("Reorder below","0–99999 units","0","Stocked items only","Enter a whole nonnegative threshold."),
ref("Job","Selected order","Reservations only"),note("Reason","Blank","Purchases and adjustments")],
[("Quantity rule","Free units equal on hand less reservations and quarantined units. Planned receipts never qualify. A low-stock warning proposes a request, never a purchase. Services carry no stock. Dispatching an order to a supplier needs separate outbound authorization.")])

view(87,"Campaigns","campaigns/:id",L,"Campaign editor · publisher","Business → Marketing → Campaigns",
"Build a permission-filtered audience and version the creative.","Spring portfolio · Draft · Nothing published","Brief",
"Explain exclusions using the current consent record.","Back keeps the unpublished draft.",local,
[("Audience","5 candidates · 1 suppressed"),("Eligible","4 before final recheck"),("Asset","Portfolio v2"),("Channel","Company newsletter · Not connected")],
[("Save campaign","Editor · audience rule and brief","save_campaign","Draft saved. No publishing.","Resolve conflicting edits first.",87,False),
("Preview audience","Editor · permission to inspect segment","read.eligible_audience","Counts include excluded contacts.","Reconnect to confirm current permissions.",87,False),
("Prepare content","Editor · approved source assets","local.assign_linked","Draft-only assignment opened.","Select assets the employee can read.",11,False),
("Review publication","Publisher · current version and verified account","read.campaign_review","Recipients, budget and preview shown.","Refresh audience and replace expired assets.",100,False),
("Campaign report","Reader · selected campaign","read.channel_receipts","Accepted and confirmed counts separated.","Mark unavailable metrics unknown.",93,False)],
[form("Name",100),note("Brief"),ref("Audience","Saved segment"),choice("Channel","Email / Connected social channel","Unset"),
ref("Account","None","Before publication review"),ref("Asset version","Library version"),note("Content","Blank","Before review"),amount("Spend cap","$0")],
[("Audience guard","Snapshot recipient IDs, permission source, suppression status and expiry for review. Recheck each before release. A changed audience voids authorization. A revoked recipient is always removed. Staff must configure the jurisdiction and channel rules before launch.")])

view(88,"Support","tickets/:id",L,"Support agent · supervisor","Business → Support → T-19",
"Identify the customer and separate a suggestion from a reply.","T-19 · Waiting for review · No reply sent","Customer",
"Show the incoming message and identity match.","Back leaves unsent replies in the ticket.",local,
[("From","support@bloom.example"),("Customer","Bloom Dental · Confirm match"),("Subject","Which files do you need?"),("Suggested reply","Please share the approved logo."),("Owner","Alex · Support")],
[("Save reply draft","Agent · ticket assigned","save_reply_draft","Reply saved privately.","Compare newer customer messages.",88,False),
("Confirm identity","Supervisor · matching source evidence","link_ticket_contact","Customer linked. No records disclosed.","Select the correct company or leave unlinked.",88,True),
("Ask Alex","Supervisor · approved thread scope","local.assign_linked","Draft reply requested.","Remove restricted attachments.",11,False),
("Escalate","Agent · reason and queue","escalate_ticket","Supervisor owns next response.","Select an active queue.",88,False),
("Review reply","Authorized responder · verified party","preview_send","Recipient and exact thread shown.","Redact private material before review.",17,False),
("Resolve","Agent · resolution evidence","resolve_ticket","Resolved · History retained.","Read new inbound activity first.",88,False),
("Reopen","Agent · resolved ticket","reopen_ticket","Open · Follow-up required.","Refresh current ticket status.",88,False)],
[ref("Thread","Inbound message ID"),ref("Customer","Suggested match","Required before external reply"),
ref("Owner","Assigned queue"),choice("Priority","Normal / Urgent","Normal"),field("Reply","Plain text · up to 8,000 characters","Suggested draft","Before review","Enter a reply within 8,000 characters."),
ref("Escalation queue","None","Escalation only"),note("Reason","Blank","Escalation or resolution")],
[("Inbound events","Deduplicate by mailbox and provider message ID. A new reply to a resolved thread reopens once. Unknown send status keeps the ticket waiting. Internal notes and private account information remain excluded from suggested replies.")])

view(89,"Calendar","calendar/:event",L,"Calendar owner · scheduler","Business → Calendar → New event",
"Check the right calendar before holding time or inviting anyone.","Availability shown in New York time","Calendar",
"Compare participant time zones and working hours.","Escape closes the local editor without canceling a meeting.","Calendar provider · local intent until confirmed",
[("Calendar","Forma Studio · Shared"),("Meeting","Bloom Dental review"),("Starts","15 Jan 2027 · 10 AM EST"),("Duration","30 minutes"),("Guests","1 · No invitation sent")],
[("Check availability","Scheduler · connected free/busy scope","read.availability","Open slots shown with freshness.","Reconnect or enter a tentative local hold.",89,False),
("Connect calendar","Owner · selected account type","local.connect","Calendar scopes and account shown.","Keep disconnected after denial.",7,False),
("Save local hold","Scheduler · valid local time","save_local_hold","Tentative · Calendar unchanged.","Choose one occurrence of a repeated hour.",89,False),
("Book privately","Calendar owner · current slot, no guests or notices","create_calendar_hold","Booking reference received.","Check provider before recreating.",89,True),
("Review invitations","Scheduler · explicit guests and update scope","read.invitation_review","Recipients, time and message shown.","Recheck conflicting time.",105,False),
("Edit occurrence","Owner · recurring event and instance","local.edit_occurrence","Only selected date changes locally.","Reload the changed series.",89,False),
("Review cancellation","Owner · saved event and scope","read.cancel_review","Affected dates and notices shown.","If absent, inspect provider history.",105,False)],
[choice("Calendar","Personal / Company","Current view"),form("Title",150),date("Start date","Calendar selection"),
field("Local time","HH:mm · 24-hour clock","Selected slot","Before availability check","Choose an existing local time."),
field("Duration","5–1440 minutes","30","Before save","Use 5 minutes to 24 hours."),
field("Zone","IANA time zone","Calendar zone","Always","Choose a recognized time zone."),
choice("Repeat","Never / Daily / Weekly / Monthly","Never"),date("Last occurrence","Unset","Required for repeats"),
field("Guests","Up to 50 verified addresses","None","Before invitation review","Remove invalid or duplicate guests.")],
[("Privacy","A personal calendar contributes free/busy slots only with consent. No personal titles enter the team calendar. If private booking cannot suppress provider messages, disable it and use explicit invitation review.")])

view(90,"Personnel","people/:person",L,"People administrator · restricted reviewer","Business → Personnel → Invite person",
"Onboard a human without exposing their private file to AI employees.","Person record · Restricted","Name",
"Show exactly which human roles can see this file.","Back returns to the restricted people list.",hr,
[("Person","Robin Lee · Human"),("Role","Contributor · Invitation pending"),("Private files","People administrators only"),("Leave","No pending request")],
[("Save person","People admin · unique human identity","save_person","Personnel draft saved.","Link the existing person before continuing.",90,False),
("Review invitation","Owner · verified email and role","read.person_invite","Invitation scope shown. Nothing sent.","Check the company and duplicate invites.",98,False),
("Restrict file","People admin · personnel file","restrict_person_file","Restricted · grant receipts listed.","Block access if propagation is delayed.",90,True),
("Request time off","Member · own start and end dates","request_leave","Pending manager decision.","Correct overlapping dates.",90,False),
("Approve leave","Manager · assigned review and current balance","approve_leave","Leave approved. Availability updated.","Recheck changed balance.",90,True),
("Change manager","People admin · eligible human manager","change_person_manager","Future reviews routed to new manager.","Resolve a cycle or unassigned request.",90,True),
("Review departure","Owner · successor selected","read.exit_plan","Open work and grants listed.","Choose a qualified successor.",98,False)],
[form("Name",120),field("Work email","One address · 254 characters","Invitation address","Before invitation","Enter a valid work address."),
choice("Role","Contributor / Manager / People admin","Contributor"),ref("Manager","Current department head"),date("Start date","Unset"),
ref("Restricted file","None","Optional on save"),date("Leave from","Unset","Leave requests only"),date("Leave through","Unset","Leave only · same or later"),ref("Successor","Unset","Departure only")],
[("Separation","Personnel files are inaccessible to AI profiles, company knowledge indexing and normal record search. Approved absence exposes unavailable time only. Leave eligibility and balances require configured local rules and human review.")])

view(91,"Payroll review","payroll/:period",L,"Payroll preparer · separate payroll approver","Business → Payroll → Open period",
"Review authorized inputs and hand off a locked version.","Preview only · Nothing filed or paid","Pay period",
"Show supported provider, jurisdiction and unresolved exceptions.","Back keeps the preview restricted.", "Configured payroll provider · local review snapshot",
[("Employer","Forma Studio"),("Period","1–15 Jan 2027"),("Exception","2 hours awaiting sign-off"),("Calculation","Unavailable until provider configured"),("Payments","0 instructed")],
[("Check inputs","Preparer · approved company and pay period","read.payroll_inputs","Unapproved time highlighted.","Return rejected entries to their owner.",91,False),
("Preview calculation","Preparer · supported jurisdiction and current inputs","preview_payroll","Provider estimate with timestamp.","Stop if provider would submit a filing.",91,False),
("Lock inputs","Approver · no exceptions and distinct preparer","lock_payroll","Version locked. No filing or payment.","Reconcile changed hours first.",91,True),
("Export inputs","Approver · locked version and local permission","export_payroll","Restricted export receipt saved.","Remove partial output and retry safely.",91,True),
("Hand off inputs","Approver · verified input-only provider endpoint","handoff_payroll","Provider receipt shown. Check next steps.","Query exact batch key before resubmission.",91,True),
("Start correction","Preparer · receipt and reason","correct_payroll","Linked correction draft created.","Ask provider about a closed period.",91,False)],
[ref("Employer","Active company"),date("From","Prior cutoff plus one day"),date("Through","Configured calendar","Required · no overlapping period"),
ref("Rule set","Approved jurisdiction mapping"),ref("Time entries","Signed entries only"),ref("Provider","None","For preview or handoff"),
ref("Approver","Policy reviewer"),note("Correction reason","None","Correction only")],
[("Hard boundary","No local payroll promise. Calculation, input transfer, filing, remittance and disbursement have independent authorities and receipts. Only input transfer is scoped here. If the provider combines it with payment or filing, disable handoff. Never email the export.")])

view(92,"Source files","files/:id",R1,"Owner · scoped reader","Business → Files → Forma Studio.csv",
"Trace a document back to its supplied bytes.","Forma Studio.csv · Private company source","File name",
"Explain which version informed the draft.","Back preserves the preview location.","Company file vault · immutable version manifest",
[("Current version","Forma Studio.csv · v2"),("Selected source","Row 3 · Bloom Dental"),("Depends on it","Proposal Q-104 · v3"),("Access","Owner and assigned drafter")],
[("Add file","Editor · supported local file","ingest_file","Version saved. Private until shared.","Review unsupported rows before resuming.",92,False),
("View source","Reader · current file grant","read.file_range","Original file and selected row shown.","Request the missing version.",92,False),
("Replace version","Editor · existing file and replacement","revise_file","New version saved. Prior drafts flagged.","Compare another editor’s update.",92,False),
("Show citations","Reader · linked artifact","read.citations","Affected drafts and versions listed.","Refresh stale references.",14,False),
("Remove file","Owner · no active dependency or hold","delete_file","Removed. Retention deadline shown.","Archive while references remain.",92,True)],
[form("File name",160,"Original base name"),ref("File version","Latest permitted revision"),note("Change reason","Blank","Replacement only")],
[("Reference integrity","Inspect type and size before ingest. A source pointer includes company, file, version and row or page. Keep original bytes, index status and hashes separate. Never replace a cited version in place. R2 role sharing and corrections use the knowledge view.")])

view(93,"Reports","reports/:id",L,"Owner · delegated analyst","Business → Reports → Receivables",
"Check the formula, scope and records behind a number.","Receivables · 20 Jan 2027 · New York","Question",
"Show included and excluded records.","Back restores the selected report cell and filters.","ERP ledger for posted totals · local report definition",
[("Billed","$2,000.00"),("Applied payments","$750.00"),("Outstanding","$1,250.00"),("Open forecast","$0.00 · Won excluded")],
[("Run report","Analyst · authorized sources and valid dates","read.report","Result shows as-of time and exclusions.","Mark incomplete sources and retry.",93,False),
("See calculation","Reader · selected measure","read.metric_formula","Formula and inputs shown.","Refresh stale snapshot.",93,False),
("View records","Reader · permitted drill-down","read.report_lines","Contributing records shown.","Recalculate after access changes.",93,False),
("Save report","Analyst · named view","save_report_definition","Saved filters. Access checked on each run.","Rename conflicting saved view.",93,False),
("Schedule briefing","Owner · permitted readers and schedule","schedule_report","Next private briefing shown.","Choose a valid local occurrence.",93,False),
("Reconcile total","Accountant · authorized journal","read.control_totals","Difference displayed by source.","Resolve missing or duplicate lines.",84,False)],
[form("Question",500,"How much is still owed?"),date("From","Start of reporting period"),date("Through","Today","Required · not before start"),
choice("Basis","Posted / Forecast / Operational","Posted"),form("View name",80,"Blank","Save only"),choice("Briefing","Daily / Weekly / Monthly","Weekly","Schedule only")],
[("Totals","Exclude unposted drafts from financial totals. Compare posted controls by currency and as-of time. Missing inputs display Unknown, never zero. Restricted inputs prevent revealing a total by subtraction. Scheduled output remains inside the authorized workspace.")])

view(94,"Quote and order","orders/from-quote/:id",R2,"Sales lead · ERP approver","Business → Proposals → Approved → Link ERP",
"Keep draft approval, ERP submission, sending and customer acceptance separate.","Q-104 v4 · Approved draft · Nothing sent","Current version",
"Explain which business record is editable.","Back preserves remote links without writing.",erp,
[("Quote","Q-104 v4 · $2,000.00"),("ERP record","Unlinked"),("Customer response","None"),("Delivery","0 attempts · Sending blocked")],
[("Link ERP draft","Authorized editor · mapped party, currency and item","link_erp_quote","Draft linked. Local version sealed.","Check for an existing external key.",94,True),
("Submit quotation","ERP approver · current linked version","submit_quotation","Submitted in ERP. Nothing sent.","Read current ERP status before retry.",94,True),
("Request delivery","Sender · new explicit request and enabled delivery","preview_send","Send 1 email · Review required.","Stay draft-only if delivery is restricted.",17,False),
("Record acceptance","Sales lead · matched response and exact version","record_acceptance","Customer acceptance linked.","Hold mismatched terms for clarification.",94,True),
("Prepare order","Sales lead · confirmed acceptance and customer","prepare_order","SO-104 draft linked.","Open existing order instead of duplicating.",94,False),
("Confirm order","ERP approver · reviewed order","submit_order","SO-104 confirmed. No invoice created.","Check source status before retry.",94,True),
("Plan fulfillment","Confirmed order · fulfillment permission","read.order_handoff","Project and billing choices shown.","Resolve incomplete order first.",102,False)],
[ref("ERP company","Current connector"),ref("Lead or customer","Q-104 party"),ref("Version","Latest approved quote"),
ref("Item map","Service catalog"),ref("Price list","Company default"),ref("Customer response","None","For acceptance only"),ref("Customer","Converted party","For order only")],
[("Gated rollout","R2 enables linking only after duplicate-write and restore drills. Submission, external delivery, acceptance and orders ship later behind separate gates. Disable ERP automation that would email on save or submit. Never interpret a send receipt as acceptance.")])

view(95,"Payment allocation","payments/:id",L,"Cash clerk · accountant","Invoice → Record payment",
"Apply an existing payment without initiating a transfer.","Received funds · No card or bank instructions","Receipt reference",
"Show unallocated, applied and matched balances.","Back retains the draft allocation.",finance,
[("Invoice","INV-104 · $2,000.00"),("Proposed payment","$750.00"),("Remaining after posting","$1,250.00"),("Bank match","Pending")],
[("Preview allocation","Clerk · unique payment reference","read.payment_preview","New balance shown. Nothing posted.","Check duplicate receipt and currency.",95,False),
("Post payment","Poster · reviewed external receipt and open period","post_payment","Applied amount and open balance updated.","Look up the reference before retry.",95,True),
("Match statement","Accountant · settled receipt and matching line","match_bank_line","Matched once. No additional payment.","Resolve date, fee or amount differences.",95,True),
("Apply deposit","Accountant · existing credit and same customer","allocate_deposit","Deposit applied. Cash unchanged.","Refresh available deposit balance.",95,True),
("Return to invoice","Invoice reader","read.invoice","Current balance refreshed.","Request invoice access.",83,False)],
[ref("Customer","Invoice party"),ref("Invoice","Selected invoice","Required except unapplied deposit"),
choice("Kind","Receipt / Deposit / Credit allocation","Receipt"),form("Receipt reference",80),date("Settlement date","Statement date"),
amount("Amount","Outstanding","Positive · no more than verified receipt"),ref("Cash account","Company default"),ref("Bank line","None","Required to match")],
[("Posting rule","Deduplicate by company, account and receipt. Overpayments remain unapplied with explicit confirmation. A bank match links an existing posting. A rejected deposit remains unallocated until a qualified correction.")])

view(96,"Repair estimate","repairs/:id",L,"Service adviser · shop manager","Business → Repairs → New estimate",
"Price parts and labor before authorizing work.","Bay Auto Electric · Two bays · Synthetic no-tax case","Vehicle",
"Explain cost markup separately from gross margin.","Back saves an estimate draft, never permission to repair.","Repair extension · ERP for stock and billing",
[("Vehicle","Fleet van V-12 · No crank"),("Labor","2.0 h × $135.00 = $270.00"),("Part","$110.00 × 1.20 = $132.00"),("Estimate E-402","$402.00 before tax"),("Customer approval","Pending")],
[("Save estimate","Adviser · inquiry, vehicle and rates","save_estimate","E-402 saved. Work not authorized.","Correct missing rates before saving.",96,False),
("Revise estimate","Adviser · changed specification","revise_estimate","New version needs customer acceptance.","Compare the latest accepted work.",96,False),
("Record acceptance","Adviser · signed version and total","accept_estimate","Accepted amount recorded.","Resolve additional conditions first.",96,True),
("Create repair order","Shop manager · exact accepted estimate","open_repair_order","RO-402 opened. Stock unallocated.","Open an existing order by estimate ID.",104,True)],
[ref("Customer","Incoming inquiry"),form("Vehicle",80,"Fleet van V-12"),note("Complaint","No crank"),choice("Bay","Bay 1 / Bay 2","Bay 1"),
field("Labor hours","0.1–99.9 h · tenths","2.0","On edit","Enter hours in tenths."),amount("Hourly rate","$135"),ref("Part","ALT-110"),
amount("Part cost","$110"),field("Markup on cost","0–999% · 0.01% steps","20%","Before save","Use a nonnegative markup on cost."),
ref("Tax setting","No tax · Fixture only"),ref("Acceptance","None","Before opening a repair order")],
[("Separate policy","The shop is a second company. Its parts markup is not Forma Studio’s proposal margin rule. Repair authorization by vehicle, bay scheduling, amendments and service history need a dedicated extension.")])

view(97,"Receiving","purchase-orders/:id/receipt",L,"Receiver · inventory controller","Stock → Receive or return",
"Record received units and unresolved shortages.","PO-402 · Ordered 1 · Received 0","Quantity",
"Explain available stock and quarantine.","Back keeps the unsaved count local.",erp,
[("Item","ALT-110 · Main store"),("Due","1 unit"),("Received","0 units"),("Available","0 units")],
[("Receive units","Receiver · open quantity and inspection","post_receipt","Received count posted. Remainder stays open.","Check the packing reference for duplicates.",97,True),
("Return units","Controller · received, unconsumed units","return_units","Return recorded. Supplier credit pending.","Release conflicting reservations first.",97,True),
("Reserve for order","Clerk · inspected units and accepted job","reserve_stock","Reserved for RO-402.","Refresh if another job claimed the units.",104,False)],
[ref("Order line","Selected PO line"),form("Packing reference",60),field("Quantity","Whole units · 1 to remaining","Open balance","Before posting","Count cannot exceed eligible units."),
choice("Inspection","Passed / Quarantine","Unset"),note("Reason","Blank","Returns or quarantine")],
[("Partial receipt","For an order of three, receiving two increases stock by two and leaves one planned. Returning one of those two creates a linked return. It never edits the original receipt or initiates a refund.")])

view(98,"Human access","people/:id/access",L,"Owner · people administrator","Personnel → Review invitation or Review departure",
"Preview the access change and any work transfer.","Robin Lee · Company access","Effective role",
"Explain what is revoked immediately and what must be reconciled.","Back returns to the person without changing access.",events,
[("Person","Robin Lee · Human"),("Role","Contributor"),("Open work","2 assignments"),("Proposed successor","Owner")],
[("Send invitation","Owner · reviewed role, account and exact address","issue_invitation","Invitation accepted by provider. Join pending.","Check invitation key before retry.",98,True),
("Activate role","Owner · verified membership acceptance","activate_member","Contributor access active.","Recheck the bound person and company.",90,True),
("Transfer responsibilities","Owner · qualified successor and work list","transfer_responsibility","Assignments moved. Grants unchanged.","Resolve inaccessible work before transfer.",98,True),
("Revoke access","Owner · member is not last owner","revoke_member","Access blocked. Session checks pending.","Keep denied while remote cleanup retries.",98,True),
("Archive person","People admin · revoked and no open responsibility","archive_person","Archived under retention policy.","Transfer remaining work.",90,True)],
[ref("Person","Current file"),ref("Effective role","Approved role"),ref("Successor","None","For transfer"),note("Reason","Blank","Revocation and archive")],
[("Emergency exit","Revoke immediately if necessary. Temporarily route orphaned work to an authorized owner queue. Invalidate access and pending decisions before reassigning. Invitation expiry or revocation cannot remove historical audit facts.")])

view(99,"Knowledge versions","knowledge/:id",R2,"Knowledge editor · access owner","Business → Knowledge → Rate card",
"Resolve conflicting sources and control who can reuse them.","Rate card · v3 conflicts with v2","Active version",
"Show which answers cite each version.","Back restores search results and the selected excerpt.","Versioned company vault · policy service for grants",
[("Index","v3 indexed · Review required"),("Conflicting value","$150/h in v3 · $135/h in v2"),("Audience","Proposal team only"),("Previous answers","2 affected")],
[("Index version","Editor · clean permitted file","index_knowledge","Current index revision shown.","Export rejected lines and resume import.",99,False),
("Compare sources","Reader · access to both versions","read.knowledge_diff","Conflicting passages shown together.","Request separate permission for hidden text.",99,False),
("Publish correction","Editor · reviewed version and reason","publish_correction","New answers cite v3. Prior outputs flagged.","Resolve newer conflict before committing.",99,True),
("Share with role","Access owner · role and scope","share_knowledge","Named role can read this version.","Check inherited access first.",99,True),
("Revoke role","Access owner · existing grant","revoke_knowledge","Access blocked. Index invalidation pending.","Keep retrieval denied while purging.",99,True),
("Archive version","Editor · superseded version","archive_knowledge","Hidden from new answers.","Replace active citations before removal.",99,False),
("Inspect file","Reader · active version grant","read.file","File history opened.","Ask the file owner for access.",92,False)],
[ref("Version","Current indexed version"),ref("Supersedes","Prior active version","Correction only"),note("Reason","Blank","Required to publish"),ref("Role","None","Share or revoke only")],
[("Contradictions","No winner by upload time. Until a reviewer decides, show both permitted sources with the conflict and withhold numeric answers. Revocation blocks future retrieval immediately. Already exported copies cannot be recalled.")])

view(100,"Publication review","campaigns/:id/review",L,"Publisher · budget reviewer","Campaign → Review publication",
"Show the exact channel, recipients and costs before release.","4 eligible recipients · 1 excluded","Audience difference",
"Explain permission, expiry and delivery uncertainty.","Back leaves the campaign unpublished.",delivery,
[("Account","Forma Studio newsletter"),("Campaign","Spring portfolio · v2"),("Eligible","4 confirmed recipients"),("Suppressed","1 · Never queued"),("Spend limit","$0.00")],
[("Schedule 4 emails","Publisher · verified batch, grant, time and costs","authorize_campaign","Scheduled. No message sent yet.","Refresh exclusions on any audience change.",100,True),
("Publish 1 post","Publisher · social account and exact asset","authorize_post","Provider reference recorded.","Check provider status if uncertain.",100,True),
("Cancel remaining","Publisher · pending recipients","stop_campaign","Stopping. Accepted messages unaffected.","Reconcile any in-flight item.",100,True),
("Check outcomes","Publisher · attempted operations","read.campaign_status","Accepted, delivered and unknown separated.","Inspect uncertain receipts.",18,False)],
[ref("Account","Selected verified channel"),ref("Version","Current reviewed creative"),ref("Audience snapshot","Current eligible IDs","Email only"),
field("Release time","Future RFC 3339 timestamp with zone","Unset","Required to schedule","Choose a future time and zone."),amount("Maximum spend","$0")],
[("Channels","Show only the selected channel’s action. Email authorization binds the exact recipient list, order-independent hashes, content, account and time. Count changes require review. Split batches into per-recipient keys. Never make up a missed release.")])

view(101,"Customer conversion","customers/from-lead/:id",R2,"Customer editor","Business → Leads → Related records → Customer",
"Link an existing party or create one customer.","Bloom Dental · L-104 · No duplicates pending","Customer match",
"Explain the source and permission history.","Back leaves the lead unconverted.",erp,
[("Source","L-104 · Imported"),("Possible match","Bloom Dental · Review"),("History","2 source rows · 1 active lead"),("Suppression","Preserve existing setting")],
[("Compare match","Editor · name or contact match","read.customer_diff","Party details shown together.","Do not link an uncertain identity.",101,False),
("Link existing","Editor · confirmed matching customer","link_customer","Existing party linked. No duplicate.","Review a changed record version.",101,True),
("Create customer","Editor · confirmed unique identity","create_customer","Customer linked. Lead history retained.","Resolve a new duplicate first.",101,True),
("View full history","Reader · party permission","read.party_history","Lead, merges and work shown chronologically.","Request missing source permissions.",101,False),
("Open opportunity","Later · Sales editor · customer linked","local.open_pipeline","Opportunity editor opened.","Select an eligible employee.",81,False)],
[ref("Lead","Imported lead"),form("Customer name",120,"Lead company"),ref("Customer group","ERP default"),ref("Territory","ERP default"),
ref("Matching party","None","Existing link only"),note("Match basis","Blank","Before linking")],
[("Link precedence","After conversion, customer identity edits go through the ERP. The lead keeps original source evidence and a customer reference. Preserve suppression on both paths. A customer match never implies permission to contact.")])

view(102,"Fulfillment","orders/:id/fulfillment",L,"Project lead · authorized billing clerk","Confirmed order → Plan fulfillment",
"Create separate linked records without silently posting.","SO-104 · Confirmed · $2,000.00","Scope",
"Explain the difference between planned work and billing.","Back preserves already created records.",erp,
[("Scope","Website refresh · v4"),("Project","None"),("Invoice","None"),("Customer","Bloom Dental")],
[("Create project","Project lead · accepted scope and owner","create_order_project","P-104 linked. Billing unchanged.","Open the project matching this order key.",102,False),
("Open project","Project reader · project exists","read.project","Milestones shown.","Refresh the project link.",85,False),
("Prepare invoice","Billing clerk · billable installment","prepare_invoice","INV-104 draft. Nothing posted.","Find existing installment before retry.",83,False)],
[ref("Order","Confirmed order"),ref("Project owner","Assigned project lead"),ref("Installment","Order billing plan","Required to bill")],
[("Partial recovery","A failed invoice write does not remove an existing project or require a second project. Show the existing project link and retry the unconfirmed step only after reconciliation.")])

view(103,"Invoice corrections","invoices/:id/correction",L,"Controller","Invoice → Correct invoice",
"Preserve the posted original and its allocations.","Choose a permitted correction","Reason",
"Show the period lock and linked documents.","Back leaves the posted invoice unchanged.",finance,
[("Invoice","INV-104 · $2,000.00"),("Applied","$750.00"),("Unpaid","$1,250.00"),("Cancellation","Blocked by allocation")],
[("Prepare credit","Controller · positive amount within remaining eligible basis","prepare_credit","Credit draft linked. Nothing posted.","Review existing credit allocations.",103,False),
("Post credit","Poster · reviewed credit and open period","post_credit","Credit posted. No refund initiated.","Confirm ledger reference before retry.",83,True),
("Cancel posting","Controller · permitted, unallocated and open period","cancel_invoice","Cancellation receipt and reversal linked.","Use a reviewed credit if cancellation is blocked.",83,True),
("Prepare replacement","Clerk · cancellation confirmed","prepare_replacement","Replacement draft references original.","Find existing replacement first.",83,False)],
[ref("Original","Selected invoice"),note("Reason"),amount("Credit","Unset","Positive for credits"),date("Effective date","Today","Open period only")],
[("Correction limits","A posted invoice cannot be deleted. Preserve the original number, authorization and dependent records. Block actions unsupported by the configured company rules and require an accountant to review any tax, refund or locked-period effect.")])

view(104,"Repair order","repairs/orders/:id",L,"Shop manager · technician","Accepted estimate → Create repair order",
"Track the customer-approved work through shortage and payment.","RO-402 · Bay 1 · Awaiting part","Work status",
"Show approved scope and remaining customer authorization.","Back leaves the repair order active.","Repair extension · ERP for stock and payments",
[("Vehicle","V-12 · Fleet van"),("Approved amount","$402.00"),("Part","ALT-110 · 1 short"),("Deposit","$0.00"),("Bay","Bay 1")],
[("Check parts","Technician · approved work order","read.part_balance","Available, reserved and missing shown.","Use the last count as read-only.",86,False),
("Record deposit","Clerk · documented receipt","read.deposit_entry","Payment allocation opened. No charge.","Request a verifiable receipt.",95,False),
("Amend scope","Adviser · changed labor or parts","local.amend_estimate","New estimate draft. Added work blocked.","Keep prior scope until reaccepted.",96,False),
("Complete repair","Technician · accepted revision, reserved stock and sign-off","complete_repair","Part issued once. Service entry recorded.","Resolve missing or duplicate stock movements.",104,True),
("Prepare invoice","Clerk · completed order and final estimate","prepare_repair_invoice","Draft invoice linked. Deposit separate.","Review previous invoice key.",83,False),
("Service history","Authorized reader · verified vehicle","read.vehicle_history","Estimates, repair and settlement links shown.","Recheck vehicle identity.",104,False)],
[ref("Vehicle","Original inquiry"),ref("Accepted version","Latest signed revision"),ref("Assigned technician","Current bay"),note("Repair notes","Blank","Before completion"),ref("Sign-off","None","Before completion")],
[("Amendment gate","Keep the same repair order when a replacement estimate is accepted. An incremental part requires a new reservation. Reject completion while any required customer acceptance is missing. Service notes never imply financial settlement.")])

view(105,"Meeting review","calendar/:event/review",L,"Meeting organizer","Calendar → Review invitations or cancellation",
"Check recipients, occurrence and update scope.","One guest · One occurrence","Change summary",
"Explain what guests will receive.","Back returns to the unsent calendar change.","Calendar provider for event and update receipt",
[("Guest","buyer@bloom.example"),("Scope","15 Jan 2027 only"),("Zone","10 AM EST · 3 PM UTC"),("Action","Send one invitation")],
[("Send 1 invitation","Organizer · one guest and verified account","authorize_invitation","Provider accepted. Attendance unknown.","Check event ID and notice status.",105,True),
("Send update","Organizer · reviewed changed occurrence or series","authorize_event_update","Update request accepted.","Read current event revision first.",105,True),
("Cancel and notify","Organizer · reviewed affected guests and scope","authorize_cancellation","Cancellation accepted. Delivery pending.","Reconcile provider response.",105,True),
("Change guests","Organizer · editable event","local.edit_guests","Returns to recipient list.","Refresh if another organizer changed it.",89,False)],
[ref("Organizer","Connected owner"),ref("Revision","Selected event version"),choice("Scope","This occurrence / Entire series","This occurrence"),
note("Message","Event summary","Before commitment")],
[("Provider limitations","Display only the current action and calculate the count from actual guests. If the provider cannot limit edits to one occurrence, block the edit. Recheck availability and guest list immediately before commit.")])

view(108,"Accounts and expenses","accounts/entries",L,"Accountant · permitted preparer","Accounting → Chart of accounts or Add expense",
"Check posting destinations separately from receipt capture.","Draft expense · No posting","Account",
"Show parent groups and duplicate receipts.","Back retains the expense draft only.",finance,
[("Group","Operating expenses"),("Account","Software expense"),("Receipt","R-78 · $60.00"),("Status","Awaiting review")],
[("Save expense","Preparer · receipt and expense account","save_expense","Draft receipt linked. No ledger effect.","Review the matching receipt first.",108,False),
("Add account","Controller · unique code and permitted parent","create_account","Posting account created.","Choose a unique code and valid parent.",108,True),
("Review journal","Controller · mapped proposal and evidence","read.expense_lines","Draft debit and credit shown.","Resolve an unbalanced entry first.",108,False),
("Post expense","Poster · fresh journal review and open period","post_expense","Journal reference linked.","Reconcile the receipt key before retry.",84,True),
("Disable account","Controller · no open dependency","retire_account","Closed for new postings. History retained.","Replace default mappings first.",108,True)],
[form("Account code",32,"Blank","When creating an account"),form("Account name",100,"Blank","When creating an account"),
ref("Parent group","Selected group","Account creation only"),ref("Expense account","Selected posting account","Expense only"),
ref("Offset account","Mapped payable","Expense only"),ref("Receipt","None","Expense only"),amount("Expense amount","Extracted from receipt","Expense only · positive"),date("Expense date","Receipt date","Expense only")],
[("Approver check","A receipt suggestion is untrusted. Review the supplier, amount, currency, duplicate warning and debit and credit destinations before posting. Never delete or reparent an account with historical postings.")])

# Release variants for commands that are not available on initial routes.
for s in screens:
    if s["num"]==94:
        s["controls"]=[s["controls"][0]]+[(a,'Later · '+b,c,d,e,f,g) for a,b,c,d,e,f,g in s['controls'][1:]]
    if s["num"]==81:
        s["controls"][4]=("Mark won","Later · accepted quote and sales authority","close_won","Won · Removed from open forecast.","Link signed acceptance first.",81,True)
    if s["num"]==101:
        s["controls"][2]=("Create customer","Later · approved master-data write and unique party","create_customer","Customer linked. Lead history retained.","Resolve a new duplicate first.",101,True)

# Each step names the additional fact specific to the branch. The control carries
# its permission test, verb, receipt and precise recovery.
def walk(num,title,goal,*steps):
    by_id={s["num"]:s for s in screens}
    picked=[]
    for t in steps:
        actor,n,a,effect,*override=t
        _,_,_,proof,repair,_,_=by_id[n]['controls'][a-1]
        picked.append((actor,n,a,override[0] if override else proof,effect,override[1] if len(override)>1 else repair))
    journey(num,title,goal,*picked)

walk(80,"Keep one customer identity","Handle a conflicting import. An exact duplicate takes the skip path instead.",
 ("Owner",80,2,"Compare company name, domain and source ID."),
 ("Owner",80,3,"Bind the file version and source line."),
 ("Owner",80,1,"Create one lead under the source key."),
 ("Owner",80,4,"Read the differing row without writing."),
 ("Owner",80,5,"Keep one ID and record both before-images."),
 ("Owner",80,6,"Test refusal on a separate contact.","Suppressed · Future marketing outreach blocked."))
walk(81,"Qualify a sales opportunity","Set an owner and forecast, then inspect the next proposal.",
 ("Sales",81,2,"Record contact evidence and rationale."),
 ("Sales",81,1,"Store $2,000 at 60% for one salesperson."),
 ("Sales",81,3,"Open stage changes to Proposal."),
 ("Sales",81,4,"Carry the linked party into the editor."))
walk(82,"Find the $500 pricing gap","Mia prepares a proposal. The owner checks it without sending.",
 ("Mia",82,2,"Stage the website refresh and source."),
 ("Mia",82,1,"Save $1,200 cost and $1,500 net on v3."),
 ("Owner",82,3,"Render a watermarked local preview."),
 ("Owner",82,4,"Open the current 20% exception in SCR-015."))
walk(83,"Post the authorized invoice","Later · Begin with the accepted service and billable order. Require explicit review.",
 ("Clerk",83,1,"Reserve invoice key for SO-104 and its installment."),
 ("Poster",83,2,"Read the current period and $2,000 split."),
 ("Poster",83,3,"Commit one journal. Record invoice ID and version."),
 ("Clerk",83,4,"Prepare a separate decision in SCR-017."))
walk(84,"Check an expense before close","Later · Test an expense journal independently of the customer sale.",
 ("Controller",84,2,"Read the company chart."),
 ("Controller",108,2,"Validate a unique code in the expense group."),
 ("Clerk",108,1,"Attach R-78 to a $60 proposal."),
 ("Controller",108,3,"Review both posting legs and evidence."),
 ("Poster",108,4,"Write one approved expense."),
 ("Controller",84,6,"Compare period totals with the ledger."))
walk(85,"Recover a blocked milestone","Later · Start P-104 from an accepted order, then request missing content.",
 ("Lead",85,1,"Save content handoff with assigned owner."),
 ("Contributor",85,4,"Record that approved client copy is missing."),
 ("Lead",85,2,"Propose a private checklist in the composer."),
 ("Contributor",85,3,"Record 0.50 h after content arrives."),
 ("Lead",85,6,"Link sign-off for the actual artifact version."),
 ("Lead",85,7,"Require zero open milestones. Leave billing alone."))
walk(86,"Handle a partial delivery","Later · In a separate stock test order three, receive two and return one.",
 ("Buyer",86,2,"Request three units against supplier cost."),
 ("Approver",86,3,"Bind quantity, supplier and maximum cost."),
 ("Buyer",86,4,"Create one order. Dispatch separately."),
 ("Receiver",86,5,"Load confirmed PO after vendor acknowledgment."),
 ("Receiver",97,1,"Record two inspected units, one still planned."),
 ("Controller",97,2,"Link one return to one received unit."))
walk(87,"Plan a newsletter with exclusions","Later · A suppressed lead stays out even when it matches the segment.",
 ("Editor",87,1,"Save a brief and content revision."),
 ("Editor",87,2,"Calculate four eligible people from five."),
 ("Publisher",87,4,"Read provider account and $0 cap."),
 ("Publisher",100,1,"Bind content and four eligible recipients."),
 ("Publisher",100,3,"Cancel pending items before release."))
walk(88,"Answer an inbound support request","Later · Review a reply and detect a follow-up after resolution.",
 ("Supervisor",88,2,"Verify address and customer source."),
 ("Alex",88,1,"Store proposed response privately."),
 ("Responder",88,5,"Open SCR-017 without releasing the reply."),
 ("Alex",88,6,"After confirmed handling, store resolution."),
 ("Alex",88,7,"Reopen with context for new information."))
walk(89,"Change only one meeting","Later · Use a connected calendar. Check for an overlap and review guest notices.",
 ("Organizer",89,1,"Compare permitted free/busy intervals."),
 ("Organizer",89,6,"Select 15 January only."),
 ("Organizer",89,5,"Read the occurrence and guest snapshot."),
 ("Organizer",105,2,"Commit one approved update. Preserve the series."))
walk(90,"Invite and later remove a person","Later · Separate human membership from employee provisioning.",
 ("Admin",90,1,"Create a restricted people record."),
 ("Owner",90,2,"Review contributor role and company."),
 ("Owner",98,1,"Issue a scoped one-time invitation."),
 ("Owner",98,2,"After acceptance bind verified membership."),
 ("Owner",90,7,"Inspect two open assignments on departure."),
 ("Owner",98,3,"Transfer both items to an eligible owner."),
 ("Owner",98,4,"Block future reads before token cleanup."))
walk(91,"Deliver a payroll input file","Later · A period has two hours of unapproved time.",
 ("Preparer",91,1,"Compare signed entries against the period."),
 ("Preparer",91,2,"After correction, obtain a read-only estimate."),
 ("Approver",91,3,"Freeze exact people, hours and period."),
 ("Approver",91,4,"Encrypt an approved export for local custody."))
walk(92,"Correct a cited rate card","R2 · Replace a version and flag affected answers.",
 ("Editor",92,3,"Save v3 while retaining v2 for citations."),
 ("Editor",99,1,"After opening Knowledge, index only permitted text."),
 ("Editor",99,2,"Compare versions and confirm authority."),
 ("Editor",99,3,"Apply the corrected rate to future answers."),
 ("Owner",99,4,"Grant the selected role version access."),
 ("Owner",99,5,"Revoke access and invalidate derived results."))
walk(93,"Check outstanding invoices","Later · Reconcile a balance against the posted source.",
 ("Owner",93,1,"Select the period at the $750 payment cutoff."),
 ("Owner",93,2,"Compute $2,000 minus $750."),
 ("Owner",93,3,"Read INV-104 and payment allocation."),
 ("Owner",93,4,"Store the query, scope and filter choices."),
 ("Owner",93,5,"Schedule a private weekly summary."),
 ("Accountant",93,6,"Compare $1,250 outstanding with the control."))
walk(94,"From approved quote to confirmed order","Story 3 · Later · After the owner approves v4, the original assignment still forbids sending.",
 ("Owner",94,1,"Freeze local edits. Use the tenant transfer key."),
 ("Poster",94,2,"Submit Q-104 without mail automation."),
 ("Owner",94,3,"Start a new request and open SCR-017."),
 ("Sales",94,4,"After separate authorization and delivery, verify signed v4."),
 ("Sales",94,5,"Produce one SO-104 for $2,000."),
 ("Poster",94,6,"Confirm without posting a receivable."),
 ("Sales",94,7,"Show the two independent follow-up paths."))
walk(95,"Collect $750 and reconcile $1,250","Story 3 · Later · Start with posted INV-104, no tax, no prior payments.",
 ("Clerk",95,1,"Select receipt A for $750."),
 ("Poster",95,2,"Allocate receipt A once.","$750 applied · $1,250 due."),
 ("Accountant",95,3,"Bind statement line A to receipt A."),
 ("Clerk",95,1,"Check receipt B for the remaining $1,250."),
 ("Poster",95,2,"Allocate receipt B once.","$2,000 applied · $0 due."),
 ("Accountant",95,3,"Bind statement line B to receipt B."),
 ("Clerk",95,5,"Read the source balance and receipt IDs."))
walk(96,"Estimate the repair","Story 4 · Later · Bay Auto Electric receives an inquiry about a van.",
 ("Adviser",96,1,"Use 2.0 hours at $135 plus the marked-up part."),
 ("Adviser",96,2,"Correct the vehicle note. Keep the price."),
 ("Adviser",96,1,"Seal v2 at $402 before tax."),
 ("Adviser",96,3,"Bind customer acceptance to v2."),
 ("Manager",96,4,"Create one job in Bay 1."),
 ("Technician",104,1,"Compare one required unit with zero available."))
walk(97,"Order and reserve the missing part","Story 4 · Later · Recheck the shortage before creating any supplier obligation.",
 ("Clerk",86,1,"Reject a negative balance.","1 short · 0 reserved.","Request 1 unit against RO-402."),
 ("Buyer",86,2,"Request one ALT-110 for $110."),
 ("Approver",86,3,"Commit the cost reservation."),
 ("Buyer",86,4,"Create the order. Require separate dispatch."),
 ("Receiver",86,5,"Inspect the acknowledged line on arrival."),
 ("Receiver",97,1,"Receive one usable unit."),
 ("Clerk",97,3,"Reserve one unit for RO-402. Free stock is zero."))
walk(98,"Revise and settle a repair","Story 4 · Later · Start with a recorded $100 deposit and one reserved part.",
 ("Adviser",104,3,"Clarify inspection scope. No extra charge."),
 ("Adviser",96,1,"Save v3. The previous acceptance stays historical."),
 ("Adviser",96,3,"Bind fresh signed acceptance to the existing job."),
 ("Technician",104,4,"Return to RO-402 and issue the reserved part."),
 ("Clerk",104,5,"Draft for $402. No automatic offset."),
 ("Poster",83,2,"Check no-tax test setting and open period."),
 ("Poster",83,3,"Post $402 before applying the deposit.","Posted · $402 due. Nothing sent."))
walk(99,"Apply the deposit without new cash","Story 4 · Later · Open the posted repair invoice and verify service history.",
 ("Clerk",83,5,"Read the existing deposit reference."),
 ("Accountant",95,4,"Apply $100 once. Balance becomes $302."),
 ("Clerk",95,1,"Check the new $302 receipt."),
 ("Poster",95,2,"Apply $302 against the open balance."),
 ("Accountant",95,3,"Match final settlement. Check prior deposit match."),
 ("Adviser",104,6,"Return to V-12. Show invoice and zero due."))
walk(100,"Recognize an existing customer","R2 · Open a matched lead from Related records. Preserve contact restrictions.",
 ("Customer editor",101,1,"Compare evidence and existing customer identity."),
 ("Customer editor",101,2,"Record one cross-reference without a second customer."),
 ("Customer editor",101,4,"Show the original import and identity review."),
 ("Sales",101,5,"Open the linked opportunity."))
walk(101,"Close or reopen a deal","Later · Test a lost quote, later acceptance and the Won transition.",
 ("Sales",81,6,"Remove this amount from open forecast."),
 ("Sales",81,7,"Restore to Qualified with a reason."),
 ("Sales",81,5,"After verified acceptance, close the deal. No billing."))
walk(102,"Create the project and invoice draft","Story 3 · Later · Fulfill the confirmed order without creating duplicate records.",
 ("Lead",102,1,"Bind P-104 to SO-104 and scope v4."),
 ("Clerk",102,3,"Check the first billable installment."),
 ("Clerk",83,1,"Persist the one INV-104 draft."),
 ("Poster",83,2,"Review the proposed journal."),
 ("Poster",83,3,"Record the bill before FLOW-095."))
walk(103,"Correct an already posted invoice","Later · Alternative correction case with an existing allocation.",
 ("Controller",83,6,"Read allocations and the period lock."),
 ("Controller",103,1,"Prepare a linked $50 credit for review."),
 ("Poster",103,2,"Post the approved credit. No automatic refund."))
walk(104,"Record the shop deposit","Story 4 · Later · Store actual receipt evidence before work starts.",
 ("Clerk",104,2,"Select Deposit and the RO-402 customer."),
 ("Clerk",95,1,"Check $100 and no previous allocation."),
 ("Poster",95,2,"Keep the funds as unapplied customer credit."),
 ("Accountant",95,3,"Link the statement line to the receipt."))
walk(105,"Cancel one meeting","Later · An organizer reviews only the selected date and guest.",
 ("Organizer",89,7,"Preview scope and notices."),
 ("Organizer",105,3,"Cancel the one instance. Leave the series unchanged."))
walk(106,"Approve personal leave","Later · A manager sees absence dates without personnel files.",
 ("Member",90,4,"Submit dates and check overlap."),
 ("Manager",90,5,"Update availability. Do not expose private reasons."))
walk(107,"Correct an input after handoff","Later · Only verified input-only payroll providers qualify.",
 ("Approver",91,5,"Transfer the locked period and record a provider reference."),
 ("Preparer",91,6,"Open a linked correction without editing the original."))
walk(108,"Record a transfer and recount","Later · Test an independent item with two units free in the main store.",
 ("Controller",86,6,"Move one unit and balance both locations."),
 ("Controller",86,7,"Record approved count variance without changing old movements."))

def menu(title, records):
    pages.append(dict(title=title, intro="Proposed · Use the shared Business menus. The rules here narrow visibility, import rights and destructive actions for each record type.",
        cols=["View and empty state","Find and organize","Intake and exit","Work allowed and prohibited"], widths=[20,26,26,28], rows=records))

menu("Customers, proposals and billing",[
 ["Leads · SCR-080\nNo leads yet. Import a CSV.","Search ID, company, contact or email. Filter owner, source and suppression. Sort newest first. Show company, contact, owner and last touch.","CSV mapping requires stable IDs. Skip repeated L-104 on row 7 of Forma Studio.csv. Export allowed fields only. Archive without deleting source history.","James may flag a match or suggest a next step. Only a human merges or lifts a restriction. Campaign suppression survives conversion. A separate transactional request needs its own grant."],
 ["Pipeline · SCR-081\nNo open opportunities. Qualify a lead.","Search deal ID or party. Filter stage, salesperson and close month. Sort probability descending. Show party, stage, owner, amount and weighted value.","Stage CSV imports as unqualified. Reject duplicate source keys. Export forecast by currency. Archive closed deals only. Keep loss reasons.","Sales assistants propose stages. A human closes deals. Neither stage changes nor deletion requests touch signed scope or accounting."],
 ["Proposals · SCR-082\nNo drafts. Choose a lead.","Search party, quote number or file. Filter reviewer, margin issue and version. Sort expiry ascending. Show party, price, stage and expiry.","Use accepted lead records. Block imports of approved states. Export reviewed PDFs. Discard unsaved edits only. Archive superseded versions with references.","Mia can draft. Daniel may flag pricing or prepare a revision. Current cost, recipient, files and version are reviewed again at the appropriate boundary."],
 ["Invoices · SCR-083\nNothing billed. Select accepted work.","Search number, party or order. Filter overdue, posted and outstanding. Sort due date first. Show party, date, billed, paid and balance.","Allow reviewed order installments, no CSV posting. Export selected invoices and a balance CSV under billing permission. Correct posted documents through SCR-103.","An employee can assemble draft lines and flag mismatches. Human posting, delivery, credits and collection each require their own authorization."]])

menu("Finance, delivery and purchasing",[
 ["Accounting · SCR-084\nNo entries in this period. Check the date range.","Search account, journal or reference. Filter entity, period and reconciliation. Sort posting date then journal ID. Show account, debit, credit and difference.","Stage statement CSV by bank ID and line ID. Reject duplicate references. Export reviewed journal lines. Disable unused accounts. Preserve posted history.","An assistant suggests matches using approved receipts. Only authorized humans post, reconcile or lock. Unlock requires qualified review through the authoritative system."],
 ["Projects · SCR-085\nNo projects yet. Open confirmed orders.","Search order, title or milestone. Filter owner, blocker and due date. Sort overdue first. Show scope, owner, milestone, due date and status.","Import milestones as drafts against one project. Reject cycles before saving. Export scope and time CSV. Close before archive. Keep signed versions.","Employees propose schedules or complete assigned work. They cannot certify customer acceptance or turn time entries into automatic invoices."],
 ["Stock · SCR-086\nNo items here. Check location.","Search SKU, supplier or order. Filter shortage, unit and store. Sort largest shortage first. Show on hand, reserved, planned and free.","Import item masters by SKU and unit. Block CSV quantity edits. Export counts as of a timestamp. Disable an item only after reservations and receipts clear.","Sophia suggests replenishment. Supplier commitment, physical receipt and count adjustments need separate evidence. Never count purchase requests as units on hand."],
 ["Campaigns · SCR-087\nNo campaigns yet. Start a brief.","Search title or asset. Filter channel, scheduled date and status. Sort next release first. Show owner, audience, excluded count and release time.","Stage contacts without consent by default. Export aggregate results. Archive completed drafts. Cancellation cannot retract accepted posts.","An employee can propose copy and exclusions. Only an authorized publisher releases content. Recheck revocations and daily cost holds at dispatch."]])

menu("People, conversations and calendars",[
 ["Support · SCR-088\nNo open tickets. Check connected channels.","Search ticket, verified party or permitted subject. Filter priority, queue and response due. Sort oldest deadline first. Show owner, party, status and last touch.","Ingest signed connector events by thread ID. Export redacted history with permission. Close resolved tickets only. Honor retention holds.","Alex can draft using the verified thread. Recheck account, latest message and attachments before any reply. An escalation shares no unrelated company files."],
 ["Calendar · SCR-089\nNo shared events. Connect a calendar.","Search permitted title or organizer. Filter personal, company and zone. Sort start time. Show date, event, organizer, calendar and response.","Preview imports by event UID and occurrence. Export permitted events only. Personal busy blocks omit titles. Delete a hold locally or authorize remote cancellation.","Sophia suggests times. External notices, booking and rescheduling each require permission. Never assume that editing an occurrence suppresses guest email."],
 ["Personnel · SCR-090\nNo team members in this view. Check role access.","Search authorized name or member ID. Filter department, manager and active status. Sort by name. Show role, manager and access state.","Restricted CSV staging only. No invitations from imports. Audit each export. Archive departures after revocation. Legal holds block deletion.","Keep AI employees out of personnel files. A scheduling worker can see approved busy intervals only, never reasons, documents or employee evaluations."],
 ["Payroll · SCR-091\nNo period open. Verify payroll setup.","Search period ID or restricted employee reference. Filter exception, employer and lock. Sort cutoff ascending. Show period, preparer, errors and state.","Import signed time and approved adjustments only. Encrypted export needs a receipt. Preserve locked snapshots and corrections. No general spreadsheet sharing.","Deny AI access to payroll identifiers, bank details and tax forms. The authorized human preparer checks provider inputs. A second human reviews changes."]])

menu("Files, reporting and operating boundaries",[
 ["Files · SCR-092\nNo source files. Add a file.","Search name, permitted text or source reference. Filter type, version and owner. Sort recently changed first. Show revision, owner, access and index state.","In R1 use the composer type and size limits. Export a permitted version with its digest. Never remove active evidence. Archive or revoke instead.","James can inspect assigned source excerpts. Citation opens the exact prior version. A changed version is a reason to recheck the result."],
 ["Knowledge · SCR-099\nNo approved answers. Index a file.","Search text or citation. Filter stale, unresolved and audience. Sort latest approved first. Show source, version, freshness and owner.","Index from vault only. Preserve failed line numbers. Export reviewed excerpts with citations. Remove archived passages from search. Keep a deletion tombstone.","An editor decides source precedence. Agents may flag contradictions. A policy change invalidates derived snippets before the next retrieval."],
 ["Reports · SCR-093\nNo report saved. Ask a question.","Search title, measure or owner. Filter basis, currency and freshness. Sort last run descending. Show as-of time, owner, source and status.","Save definitions without access tokens. Export snapshots with scope and missing inputs. Archiving pauses the attached briefing. No imports of executable expressions.","Assistants may summarize authorized aggregates. A saved view never grants access. Recheck every recipient and underlying field at the next scheduled run."],
 ["Repairs · SCR-096\nNo jobs for this vehicle. Start an estimate.","Search verified vehicle or repair order. Filter bay, part shortage and approval. Sort promised date first. Show vehicle, bay, technician, state and due date.","Stage past jobs as historical, never as active authorizations. Export a customer-safe service history. Preserve every signed estimate and stock movement.","A drafter suggests labor and parts. The adviser confirms scope. Only accepted work reaches parts reservation. Vehicle records stay inside the shop company."]])

pages.append(dict(title="What moves when Bloom Dental pays",intro="Story 3 · Proposed · Synthetic USD, no tax. Net billed means posted invoices less credits. Collected counts applied receipts. Each row replaces the preceding snapshot.",
cols=["Checkpoint","Open forecast","Net billed","Collected / due","Evidence and explicit next act"],widths=[24,15,14,17,30],rows=[
 ["Q-104 v4 approved","$1,200","$0","$0 / $0","O-104 at $2,000 × 60%. No delivery."],
 ["New delivery authorized and confirmed","$1,200","$0","$0 / $0","Verify account, buyer@bloom.example, document bytes and receipt in SCR-017 and SCR-018."],
 ["Signed acceptance and Won","$0","$0","$0 / $0","Match signed v4. Verify C-21. Close O-104. Do not post."],
 ["SO-104 confirmed and P-104 linked","$0","$0","$0 / $0","Confirm the order. Create the project separately. Prepare INV-104."],
 ["INV-104 posted","$0","$2,000","$0 / $2,000","Verify the ledger entry. Delivery remains a separate request."],
 ["Receipt A posted and matched","$0","$2,000","$750 / $1,250","Match $750 against one statement line."],
 ["Receipt B posted and matched","$0","$2,000","$2,000 / $0","Match $1,250 once. Re-read the balance before showing Paid."]],
blocks=[("Reconciliation check","Posting and matching are separate. Each bank line links to one existing allocation. An interrupted match cannot create more cash. Recognition follows the approved accounting configuration, never the stage label.")]))
pages.append(dict(title="Two bays, one estimate and a shortage",intro="Story 4 · Proposed · Bay Auto Electric is a separate tenant. All arithmetic uses a synthetic USD case with tax disabled. Enable only with configured tax, deposit and payment treatment.",
blocks=[
 ("Inquiry and price","A fleet van will not crank. In Bay 1, price 2.0 hours at $135.00 for $270.00 labor. A part costing $110.00 with 20% markup on cost adds $22.00, giving $132.00. The estimate is $402.00 before tax. The shop does not inherit Forma Studio's pricing floor."),
 ("Acceptance and deposit","Correct the vehicle note on v2. Link customer acceptance to E-402 v2 and open RO-402. Verify a real-world receipt would exist before recording a deposit. In this fixture record $100 as unapplied customer credit. No sale is inferred from the deposit."),
 ("Special order","Zero free units blocks allocation. Request one item at $110. Review, authorize and issue the supplier order separately. Accept one inspected unit into stock. Reserve it for RO-402. The store now has one unit on hand, one reserved and zero free."),
 ("Amendment","Clarify the inspection scope at no added charge. Require acceptance of v3 before issuing stock. If the customer declines, retain v2 and block the amendment. On acceptance, issue one part to the job. Free, reserved and on-hand counts are now zero."),
 ("Settlement","Post $402 after review. Allocate the existing $100 credit once. Confirm and record the remaining $302 and reconcile. Net billed $402, total cash received $402, balance $0. Service history links the vehicle, versions, sign-off, issued unit, invoice and both receipts.")]))
