"""The proposed first slice. Editorial text, screen data and journeys."""
screens,flows,pages=[],[],[]
def s(n,title,route,entry,copy,purpose,focus,writer,rows,acts,fields=(),help='Open Help for the current record and its permissions.',exit='Back restores the calling view, its filters, scroll and focus.',phase='R1',roles='Owner'):
    controls=[]
    for string in acts.splitlines():
        item=string.split('|')
        label,when,cmd,result,fail,target=item
        controls.append((label.lstrip('!'),when,cmd,result,fail,int(target),label.startswith('!')))
    screens.append(dict(num=n,title=title,route=route,entry=entry,purpose=purpose,copy=copy,phase=phase,roles=roles,writer=writer,focus=focus,help=help,exit=exit,rows=[v.split('|') for v in rows.splitlines()],controls=controls,fields=list(fields)))
s(1,'Home','/home','Open Forma Studio or press Mod+1.','Monday, December 28 · Updated 9:10 AM ET','See changes, act on the exception and assign the next outcome.','Instruction box on direct entry. Restore focus on Back.','Company activity projection',
"""Needs you|1 pricing issue
Bloom Dental · Q-104|20% margin · Minimum 40%
Ready to review|4 other proposal drafts
External deliveries today|0 attempts · Nothing sent""",
"""Review 1 pricing issue|One current decision in scope|read.decision|Q-104 · Draft · Nothing sent|Reload the queue if already handled.|15
Give an instruction|Can assign in this company|local.compose|Company target shown above text.|Keep text here if the host is down.|11
View 5 drafts|Can read assignment A-51|read.assignment|Five outputs, one issue.|Reload missing manifest from Work.|13
View receipts|Can read delivery history|read.receipts|Attempts and confirmed outcomes shown separately.|If stale, show last check and refresh.|16
Pause work|Company owner|local.pause_review|Review the effect first.|If offline, show last known status.|10""",
help='Counts use current decision IDs and immutable operation receipts. No connected account means no delivery capability.',exit='Back returns to the last destination. Close hides the window.')
s(2,'Inbox','/inbox','Mod+2 or a notification.','1 decision · 1 waiting assignment','Separate consequences from unread messages.','First actionable row.','Decision service',
"""Today · Pricing|Bloom Dental · Q-104
Mia · Proposals|Blocked since 9:04 AM
Snoozed|None
Resolved|Northline source checked""",
"""Review|Owner or assigned reviewer|read.decision|Read marker updates. Decision stays open.|If resolved, show deciding actor.|15
Snooze…|Open decision before expiry|snooze_decision|Hidden until the chosen time. Work still waits.|Choose an earlier time if it expires.|2
Dismiss update|FYI only|dismiss_update|Removed from your FYI list.|If actionable, open the decision.|2
Resolved|Read history|read.resolved|Newest decisions first.|Show last verified history offline.|66
Review selected|R2 · Same-purpose drafts only|local.batch|Show included and excluded counts.|Explain incompatible selections.|46
Details|Read selected decision|read.decision_details|Show request, policy and expiry.|Discard cached row after revocation.|66""",fields=[('Snooze until','Local date and time · minute','Tomorrow 9 AM or blank','On snooze, before expiry','Choose a future time before expiry.')])
s(3,'Work','/work','Mod+3.','Active and recently finished','Locate a result or intervene without searching chat.','Active filter.','Assignment projection',
"""Needs a decision|A-51 · Five proposals
In review|Four prices meet policy
Completed|Lead import · 5 unique
Routines|No active schedules""",
"""Open assignment|Read A-51|read.assignment|Work and its five results open.|Use Search if the item moved.|13
Completed|Read assignments|local.completed|Finished results sorted by verified time.|Clear filter if no matches.|3
New assignment|Can assign|local.compose|Blank composer with company target.|Restore scoped draft if available.|11
Schedule a routine|R2 · Schedule permission|local.schedule|Start with a paused schedule.|Connect a worker before enabling.|45
Controls|Assigned owner|read.controls|Pause, stop and archive options.|Refresh if already stopped.|49""")
s(4,'Team','/team','Mod+4.','People responsible for the work','Find the current owner before looking at the reporting line.','Find a person.','Team directory',
"""Mia · Proposals|A-51 · Waiting for pricing
You · Owner|1 decision
Department|Sales
Unassigned work|0""",
"""Mia · Proposals|Can see employee|read.employee|Role and current result first.|Archived entries show history only.|40
Hire AI employee|Can provision, capacity available|local.hire|Start with a responsibility.|Explain the one-worker release limit.|41
Invite person|Later · Can invite|local.invite|Choose role and expiry.|Go to access settings for a missing role.|42
Reporting lines|Read team|read.chart|List selection retained in tree.|Return to list if layout is too wide.|44
Unassigned work|Can reassign|read.unassigned|Show work without an owner.|Refresh if another owner claimed it.|51""",fields=[('Find a person','Name, role or department · 80 chars','Empty','Optional, on input','Enter 80 characters or fewer.')])
s(5,'Business','/business','Mod+5.','Recent records · Forma Studio','Reach records directly. Only licensed, installed and permitted modules open.','Find a record.','Scoped business index',
"""Pinned|Contacts · Proposals · Files
Recently edited|Q-104 · Bloom Dental
Related customer|Bloom Dental · Lead
Source file|Forma Studio.csv · 5 leads""",
"""Open Q-104|Can read quote|read.quote|Current quote opens with source record.|Reload if the writer moved to ERP.|82
Contacts|CRM read|read.leads|Five imported leads.|Open import if this list is empty.|80
Files|Read company files|read.files|Source and output versions.|Request access to a withheld file.|92
All applications|Can see company library|local.library|Grouped tools and release gates.|Unavailable tools show why.|5
Search records|Record lookup|local.search|Company scope fixed.|Clear filters if empty.|6""",help='Library order is Sales 80–82, Money 83–84, Operations 85–86, Reach 87–89, People 90–91, Knowledge 92–93. Each title opens its numbered route when available.')
s(6,'Search Forma Studio','/search','Mod+K or Business → Search records.','Records, work and commands in this company','Find a record even if the conversation has been removed.','Search field with prior selection highlighted.','Access-filtered local index',
"""Bloom Dental|Customer · Updated 9:04
Q-104|Proposal · v3
A-51|Work · Five proposals
Ask about these results|Read only""",
"""Open result|Recheck membership and record ACL|read.search_hit|Selected quote opens at its latest version.|Remove revoked hits immediately.|82
Ask a question|Read scoped results|local.question|Ask mode. No action tools.|Keep input if inference is unavailable.|11
Save view|Personal view permission|save_search|Filters saved without record contents.|Shorten or rename the view.|6
Clear recent|Current member and device|local.clear_recents|Recent references cleared.|Lock the company on storage failure.|6
Close|Any state|local.back|Previous place and cursor restored.|Return Home if no longer authorized.|1""",fields=[('Search','Text or exact ID · 240 chars','Empty, recent items','As typed, optional','Shorten your search to 240 characters.'),('View name','Unique text · 48 chars','Search terms','When saving','Name this view or choose a different name.')],help='Exact IDs first, then prefixes, then one-edit name matches of length five or more. Never fuzzy-match an amount. Page 50 at a time. A preview contains title, status and last change only.')
s(7,'Settings','/settings','Mod+, or navigation footer.','Your device and Forma Studio','Identify the scope of each change.','Find a setting.','Settings directory',
"""Personal|Appearance · Notifications
Company|Access · Connections · Budgets
Execution|Models · Computers · Routines
Operations|Backups · Diagnostics""",
"""Preferences|Personal scope|read.preferences|This device and account.|Use system defaults after reset.|119
Company identity|Owner|read.company|Company name and locale.|Read cached identity if disconnected.|120
Connections|Account administration|read.connections|Account permissions and last check.|Reconnect the selected account.|110
Execution host|Installation operator|read.host|Host health with last check.|Show recovery steps if offline.|111
Backups|Backup permission|read.backups|Latest verified restore point.|Refresh backup list.|112
Spending limits|Owner|read.budget|Reservations, actuals and limits.|Unknown meter blocks billable work.|115
Diagnostics|Support access|read.diagnostics|Preview local diagnostics.|Use Help if preview fails.|114""")
s(8,'Help','/help','F1 from any screen.','Find a step or check the connection','Provide context without sending company data.','Search help.','Bundled guide',
"""Suggested|Why is a proposal waiting?
Service|Last checked 9:10 AM
Contact support|Review a redacted report first""",
"""Open guide|Local copy available|local.guide|Focused topic, version and return link.|Open the built-in recovery page.|8
Check connection|Can inspect host|read.host|Time and last reachable worker.|Offer reconnect and local help.|111
Preview diagnostics|Support permission|local.diagnostics|Redacted fields before export.|Remove sensitive fields or cancel.|114""",fields=[('Search help','Text · 100 chars','Current page title','Optional on change','Use fewer than 101 characters.')])
s(9,'Switch company','/companies','Mod+Shift+K or company name.','Only companies you belong to','Change scope without carrying over unfinished instructions.','Current company.','Membership directory',
"""Forma Studio|Current · 1 decision
Example workspace|Offline · Sample records
Another company|Connect by invitation""",
"""Open company|Active membership and saved current draft|open_company|Clear chips and cached results. Load target Home.|Keep previous company locked until reauthorized.|1
Try an example|Local example available|local.sample|Persistent Sample label.|Recreate only the synthetic workspace.|23
Accept invitation|Valid human invitation|local.invitation|Show target company before joining.|Request a fresh link if expired.|32
Lock|Active local session|lock_device|Hide all records and previews.|Require local authentication to reopen.|34""")
s(10,'Pause company work','/pause','Mod+Shift+P from every destination.','Pause new work and request a stop on active attempts.','Stop further effects without claiming to undo earlier ones.','Cancel.','Policy service',
"""Queued|2 assignments will wait
Active|1 stop will be requested
Already submitted|Cannot be recalled
Scope|Forma Studio only""",
"""!Pause company work|Owner with current policy version|pause_company|Paused for new work. Active work shows Stopping.|Offline · Pause unconfirmed. Reconnect and check.|10
View active work|Read assignments|read.active|Outstanding stops remain visible.|Refresh receipts after reconnect.|3
!Resume company work|Owner after reviewing missed actions|resume_company|Only eligible work requeues.|Reconcile uncertain effects first.|3
Cancel|Before commit|local.back|No policy change.|Check status if already requested.|1""")
s(11,'Give an instruction','/compose','Mod+N or contextual Assign.','To Mia · Proposals   /   For 5 selected leads','Choose the intent before authorizing any work.','Message field.','Instruction service',
"""Assignment|Draft five proposals
To|Mia · Proposals
Source|Forma Studio.csv · 5 unique leads
Limits|At least 40% · Do not send""",
"""Assign work|Write access, current worker, named output|create_assignment|A-51 queued · Drafts only. Nothing sent.|Reopen by request key before retry.|13
Ask|Can read scoped records|ask_records|Answer with as-of time and source links.|Show unknown when source is missing.|14
Save note|Can annotate the selected record|save_note|Note saved · No job created.|Keep local copy on version conflict.|16
Attach file…|Scoped file permission|stage_file|Filename, size and review state.|Remove failed upload and retry from local file.|11
Remove target|Existing target chip|local.clear_target|Company target restored visibly.|Choose an employee before assigning.|11
Review intent|Missing or conflicting reference|local.clarify|One blocking question.|Save draft without dispatch.|12
Prepare send review|R2 · New explicit delivery instruction|preview_send|Exact delivery preview only.|Missing recipient or account blocks progress.|17""",fields=[('Instruction','UTF-8 plain text · 1–8000 characters','Scoped draft','Required on submit','Write what you want done.'),('Intent','Ask, Note, Assign, Prepare send review','Ask if ambiguous','Always, on submit','Choose how to use this message.'),('Target','One authorized person or company + up to 100 record IDs','Current selection','Validate on attach and submit','That record changed. Choose it again.'),('Attachment','CSV, TXT or PDF · 10 MiB each, 5 files','Empty','Check type and signature on drop','Use a supported file up to 10 MiB.')])
s(12,'Which Bloom Dental?','/compose/clarify','Composer with two valid matches.','Choose the customer for this draft. Nothing has started.','Resolve one ambiguous field without changing the instruction.','Question heading, then first radio button.','Local assignment draft',
"""Bloom Dental|C-21 · Main Street
Bloom Dental Lab|C-58 · Market Street
Selected|None""",
"""Use selection|Exactly one active match|local.bind_record|Selected record chip. Return to draft.|Refresh missing customer.|11
Show source|Read permission|read.party|Identifier, domain and origin.|Withhold restricted details.|80
Save for later|Draft owner|local.stash|Draft saved, no job.|Remain here until storage succeeds.|1""",fields=[('Customer','One of displayed IDs','None','On selection','Select one customer.')])
s(13,'Five proposals','/work/A-51','Work → Five proposals.','4 ready to review · 1 pricing issue · Nothing sent','Find the files and the next correction without reading run logs.','Status summary.','Work projection and file manifests',
"""Northline · Harbor|Q-103 and Q-105 · Ready
Bloom Dental|Q-104 · Pricing issue
Oakwood · Coastline|Q-106 and Q-107 · Ready
Mia · 9:04 AM|5 draft files available""",
"""Review 1 pricing issue|Active decision D-18|read.decision|Q-104 · Draft · Nothing sent|Show new version if already resolved.|15
Sources|Read linked records|read.sources|Show file rows and cost inputs.|Stale evidence blocks approval.|14
Deliverables|Read file manifest|read.outputs|Open one version or export.|Reconcile missing file references.|50
Change instructions|Can redirect assignment|local.revise|Choose when the change applies.|Show earlier irreversible actions.|48
Controls|Manage active assignment|read.controls|Pause, resume or request stop.|Recheck if worker is unreachable.|49
Activity|Read permitted events|read.activity|Dated events and receipts.|Refresh from last sequence.|16
Handoff|R2 · Two eligible employees|local.reassign|Preview new owner and dependency access.|Wait until prior writer releases lease.|51""")
s(14,'Evidence','/work/A-51/sources','Sources on A-51 or a quote.','Bloom Dental · Values used in v3','Check where the numbers came from before approving.','First source title.','Source manifest',
"""Forma Studio.csv · Row 3|Bloom Dental · C-21
Labor estimate · E-22|16 hours × $65 = $1,040
Production assets · E-23|$160 · Confirmed
Total cost|$1,200 · Checked 9:03 AM""",
"""Open source|Read source and version|read.source|Highlight the exact row or passage.|Redact if access changed.|14
Flag as outdated|Can challenge evidence|flag_evidence|Dependent approvals suspended pending review.|Reload if a correction exists.|15
Return to quote|Current quote accessible|read.quote|Return to price with scroll restored.|Use Work if quote was archived.|15""")
s(15,'Bloom Dental · Q-104','/quotes/Q-104/review','Home, Inbox or A-51 → D-18.','Draft · Nothing sent','Correct price, save once and approve only that revision.','Issue summary, then See calculation.','Local quote service before transfer',
"""Cost · E-22 + E-23|$1,200.00
Draft v3|$1,500.00 · 20.00%
Minimum margin|At least 40% · $2,000.00
External delivery|Forbidden by A-51""",
"""See calculation|Reviewer with cost access|local.calculation|($1,500 − $1,200) ÷ $1,500 = 20%. Minimum $2,000.|Stop on stale or missing cost.|15
Use $2,000|Edit access, current cost, inclusive rule|local.apply_floor|Preview $1,500 → $2,000 · 40%. Local edit only.|Back discards the edit after confirmation.|15
Save revised draft|Editor, valid cents, v3 still current|save_quote_draft|Draft v4 saved. Nothing sent. Focus price.|Compare newer version. Reapply intentionally.|15
!Approve draft|Reviewer, persisted v4, no changes, D-18 current|approve_draft|Draft approved · Not sent. Clear D-18 everywhere.|Recheck policy or open newer decision.|15
Activity|Read permitted events|read.activity|Show v3, v4 and zero delivery attempts.|Mark last known time on a stale view.|16
View sources|Read cost references|read.sources|Highlight E-22 and E-23.|Block approval if evidence expired.|14
Export PDF…|Approved v4, export permission|local.export_review|Show destination, file and version.|Recheck approval if it changed.|19""",fields=[('Price USD','Positive decimal, up to 10 integer digits, 2 fractional','v3 · 1500.00','On blur and save','Enter a positive price with at most two decimal places.')],help='A-51 prohibits sending. Approval covers the draft only. Changing price never creates delivery authority.')
s(16,'Activity','/activity','Open a record’s Activity or Home receipts.','A-51 · Bloom Dental · Times in Eastern Time','Distinguish operations from delivery receipts.','Newest permitted event.','Append-only operation log',
"""9:14 AM · Owner|Draft approved · v4
9:13 AM · Owner|Price $1,500 → $2,000
9:04 AM · Mia|Pricing issue opened · v3
External delivery|0 attempts · Nothing sent""",
"""Open revision|Read selected version|read.revision|Show immutable v4 and comparison.|If redacted, show actor class and date.|15
Delivery attempts|Read receipts|read.delivery_log|No attempt recorded as of 9:14 AM.|If offline, show status unknown.|16
Open work|Assignment visible|read.assignment|A-51 with linked results.|Return to Home if access ended.|13""")
s(17,'Send 1 email','/deliveries/review','New instruction after A-51. Never from draft approval.','Review a separate email to Bloom Dental','Commit exactly one reviewed message or decline.','Recipient, then subject. Never initial focus on Send.','Delivery service',
"""To|buyer@bloom.example · Bloom Dental
From|quotes@forma.example · Sales
Attachment|Q-104-v4.pdf · $2,000.00
Delivery|Now · One email""",
"""!Send 1 email|R2 gate, authorized reviewer, unchanged envelope|authorize_delivery|Sending… Show provider acceptance only on receipt.|On timeout, check status. Never repeat automatically.|18
Change recipient|Edit delivery, before request|local.edit_recipient|Replace recipient. Old approval expires.|Require a verified address and fresh preview.|17
Preview attachment|Can read exact digest|read.artifact|Open read-only PDF v4.|Block if file hash has changed.|17
Decline|Current decision reviewer|decline_delivery|Declined · No new request.|Check receipts if already claimed.|16
Request changes|Current reviewer, reason supplied|request_revision|Return to Mia. No delivery.|Open current request after concurrent edit.|13""",fields=[('Account','One connected sender ID','Sales','On open and commit','Reconnect an authorized mailbox.'),('Recipient','Single email · 254 chars','Confirmed contact','On blur and commit','Choose one verified address.'),('Subject','Plain text · 160 chars','Bloom Dental proposal','Required','Add a subject.'),('Body','Plain text · 16,000 chars','Please review the attached proposal.','Required','Add a message.'),('Files','0–5 approved hashes · 20 MiB total','Q-104-v4.pdf','On preview and commit','Review the new attachment.'),('When','Now or zoned future minute','Now','On submit','Pick an unambiguous future time.')],phase='R2')
s(18,'Delivery unconfirmed','/deliveries/status','Uncertain acknowledgement for a new delivery request.','Delivery unconfirmed. Checking with the provider.','Prevent resending when the provider might already have accepted the message.','Status and last check.','Delivery operation log',
"""Envelope · E-52|Q-104 v4 · One recipient
Provider response|No acknowledgement
Last checked|10:42 AM ET
Another send|Blocked while outcome is unknown""",
"""Check status|Read provider receipts|check_delivery_status|Accepted, delivered, failed or still unknown.|Keep unresolved if no authoritative match.|18
Record evidence|Authorized operator and provider reference|record_reconciliation|Evidence attached. Await verified status.|Escalate conflicting evidence.|16
Close|Any state|local.close|Unknown remains in Inbox.|Reopen by envelope ID.|2""",fields=[('Provider reference','Text · 128 chars, no secrets','None','Required on evidence','Supply a matching provider reference.')],phase='R2')
s(19,'Export approved proposal','/quotes/Q-104/export','Approved draft → Export PDF….','Local file only · Nothing sent','Deliver a finished file to the owner and retain its version.','Filename.','Artifact manifest and chosen local folder',
"""Proposal|Bloom Dental · Q-104 v4
Price|$2,000.00
File|Bloom Dental Q-104 v4.pdf
Destination|Choose a folder on this device""",
"""Save PDF…|Current approval, write access to chosen location|export_pdf|Saved Q-104 v4. Nothing sent.|If interrupted, compare digest before replacing.|19
Show in folder|Verified local file|local.reveal|Select the exported file.|If missing, offer a new export.|19
Return to work|Assignment access|read.assignment|Open A-51 with saved export reference.|Return Home if access ended.|13""",fields=[('Filename','PDF basename ≤120 characters','Bloom Dental Q-104 v4.pdf','Before save','Remove path separators and keep the PDF extension.')])
def f(n,title,goal,steps):
    flows.append(dict(num=n,title=title,goal=goal,steps=[(a,int(x),int(i),v,b,r) for a,x,i,v,b,r in [l.split('|') for l in steps.splitlines()]]))
f(1,'Correct the price without sending','D-18 is the same decision in Home, Inbox and A-51. A read changes no approval.',
"""Owner|1|1|Q-104 · Draft · Nothing sent|Recheck version, cost grant and active rule. Mark read.|If decided elsewhere, show receipt.
Owner|15|1|Cost $1,200. Price $1,500. Margin 20%. Floor $2,000.|Read E-22 and E-23. Do not mutate the quote.|Refresh stale cost. Stop if unavailable.
Owner|15|2|Inline difference. At $2,000 the margin is 40%.|Stage an edit on v3, change the primary to Save revised draft.|Back, then discard only this change.
Owner|15|3|Saving… Draft v4 saved. Nothing sent. Focus price.|Check v3, commit v4, revoke earlier approvals, record actor.|If another editor won, compare and reapply.
Owner|15|4|Draft approved · Not sent|Bind decision to v4, purpose and policy. Close D-18 in all projections.|On a changed hash, reopen review.
Owner|15|5|Who changed the price, when, and 0 attempts.|Read the audit entries. No follow-up job.|Last checked time replaces certainty if stale.""")
f(2,'From five leads to a local document','Story 2 · Use the checked six-row import. Row 7 repeats Bloom. Four prices pass and one stays blocked.',
"""Owner|27|1|5 imported, 1 duplicate skipped.|Create one batch and five leads by stable source key.|Resolve changed duplicate fields before commit.
Owner|24|1|Mia · Ready on this device|Test local inference with synthetic input only.|Choose a compatible route. Do not switch silently.
Owner|24|2|Queued · Five drafts · Sending disabled|Bind five leads, minimum 40% and no-send to A-51.|If acknowledgement is lost, look up the key.
Owner|13|1|Q-104 needs pricing review.|Load the one failing draft and supporting data.|If another draft failed, show it separately.
Owner|15|7|After FLOW-001, preview Q-104 v4.|Resolve the approved hash, never a newer file.|Expired approval returns to review.
Owner|19|1|Saved Q-104 v4. Nothing sent.|Write temp file, verify contents, rename into chosen folder.|Keep known file and choose a different name.
Owner|19|2|Export selected in the file manager.|Reveal the verified path on this device.|Offer re-export from the manifest if moved.""")
f(3,'A new request to send','Stories 3 and 5 · R2 only after the delivery gate. This separate instruction names the recipient and version.',
"""Owner|11|7|One email from Sales to buyer@bloom.example.|Create a new purpose-bound preview. A-51 remains unchanged.|A question returns only an explanation.
Owner|17|3|Q-104 v4 · $2,000.00|Open the file digest on E-52.|Replace changed files and request new review.
Owner|17|1|Sending… then Delivery unconfirmed. Checking with the provider.|Recheck grant before dispatch. Record key and result separately.|Decline before dispatch. Never resend after timeout.
Owner|18|1|Provider accepted · Delivery unconfirmed|Match provider ID to E-52. Do not infer read or acceptance of the quote.|If unsupported, keep Unknown and obtain evidence.
Owner|18|3|Unresolved delivery stays in Inbox.|Release viewer. Reconciliation remains pending.|Open by envelope ID from Activity.""")
f(4,'Stop a queued send after revocation','Story 6 · Later, two owners. Open an old review on device B before ending access on device A.',
"""Owner A|47|3|Mailbox grant removed.|Increment policy epoch. Cancel unclaimed sends. Clear previews and tokens.|If provider already accepted, preserve its ID.
Owner B|17|1|Permission changed. Nothing new submitted.|Old grant and envelope fail the final check before outbox claim.|Reload to see the denial receipt.
Owner B|67|3|Declined by policy or provider accepted earlier.|Read authoritative operation timeline under current grant.|Redact recipient if B also lost read access.
Owner A|18|1|Only for an in-flight request, show provider outcome.|Use authorized reconciliation channel. Never reuse the revoked token.|Leave unresolved when there is no safe lookup.""")
f(5,'A quiet day with one correction','Story 7 · No urgent decision. Three work surfaces plus the evidence preview. The edit uses the same grant as delegation.',
"""Owner|1|2|Ask about billed work this month.|Open company composer with no delivery scope.|Do not reuse a previous contact.
Owner|11|2|How much did we invoice? $2,000 posted in this sample period.|Read INV-104 and the period filter. Exclude draft quotes.|No ledger means unknown, never $0.
Owner|6|1|Open the matching record, then its project milestone.|Recheck access and load due date and revision.|Choose by customer and ID on ambiguity.
Owner|85|1|Due Jan 14 · Saved.|Write only the corrected date and retain old value.|If stale, compare the two dates and confirm.
Owner|52|1|Morning pipeline brief · Completed at 8:02 AM|Read the stored report and source timestamps. No new run.|Mark stale if a connector stopped syncing.""")
f(6,'Return after a service interruption','Story 5 · Reopen on a different network. Reconstruct the timeline from receipts before offering any repeat action.',
"""Owner|1|4|Last checked 10:42 AM. One delivery unknown.|Use last confirmed cursor, mark the gap and request missing events.|Stay read-only until a current snapshot arrives.
Owner|8|2|Local worker asleep. Remote work completed.|Check service lease and artifact manifest. A stream is optional.|Wake local host or wait without reassigning.
Owner|13|5|One attempt limited, one waiting for sign-in.|Separate the two job IDs. Preserve the resume checkpoint.|On login, use the private access route only.
Owner|49|4|Read-only research may resume after the indicated time.|Check abort flag and new grant. Retain valid files.|Offer Retry unfinished only when safe.
Owner|18|1|Delivery unconfirmed. Checking with the provider.|Read E-52 by operation key. Hold any dependent steps.|If lookup fails, escalate once without resending.""")
f(7,'Change just the deadline','In an open project use the date field directly. This has fewer decisions than assigning someone to interpret the same date.',
"""Owner|85|1|Choose January 14, 2027 and save.|Apply date-only validation and compare milestone version.|If a dependency ends later, show it before saving.
Owner|16|1|Open linked record history. Old date January 12, new date January 14.|Read permitted change receipt. No meeting invitation created.|If edits conflict, keep the proposed date locally.""")
def p(title,intro,*blocks):
    pages.append(dict(title=title,intro=intro,blocks=blocks))
p('The instruction is a boundary','Story 2 · “Draft proposals for these five leads. Keep at least a 40% margin. Don’t send anything.”',
('First read','Select the five imported rows. Mia is the only required employee. The target chip reads “Mia · Proposals · 5 leads”. The preview says “Create five drafts. Check every margin. Do not send.” The owner can remove the chip before dispatch. Missing delivery details do not block a draft.'),
('Responsible work','A-51 belongs to Mia. Reserve one child key per lead plus brief version. Record five expected document hashes. Read only the selected leads and approved cost file. A second attempt checks the manifest first. Keep existing files and retry only a missing or interrupted child.'),
('What the owner returns to','Four proposals meet the rule. One proposed price is retained as an exception, excluded from approval and export until corrected. Raising it changes a customer-facing term, so never silently round it up. One pricing decision D-18 appears across all surfaces. Five saved files do not imply five approved drafts.'),
('When there are two employees','In R2, release the writing lease before giving Daniel the pricing evidence and a review-only copy. If he lacks cost access, retain the exception and ask the owner. Olivia may coordinate when enabled. Neither role can weaken the owner’s restriction. A failure to hand off keeps the original assignment visible.'))
pages.append(dict(title='Five documents, one exception',intro='Synthetic Forma Studio data · USD, no tax in this fixture. The CSV has a header followed by six records. The repeated row is excluded before drafting.',cols=['Row and lead','Customer and evidence','Cost','Price','Margin','Outcome'],widths=[13,27,12,15,12,21],rows=[
['2 · L-103','Northline Roofing · Site map','$900.00','$1,800.00','50.00%','Q-103 · Ready'],
['3 · L-104','Bloom Dental · E-22 + E-23','$1,200.00','$1,500.00','20.00%','Q-104 v3 · Hold'],
['4 · L-105','Harbor Landscape · Catalog','$1,500.00','$2,500.00','40.00%','Q-105 · Ready'],
['5 · L-106','Oakwood Interiors · Gallery','$1,100.00','$2,200.00','50.00%','Q-106 · Ready'],
['6 · L-107','Coastline Electric · Intake','$1,800.00','$3,000.00','40.00%','Q-107 · Ready'],
['7 · L-104','Bloom Dental · Identical row','—','—','—','Skip · No new quote'],
['After save','Q-104 v4 · Same lead','$1,200.00','$2,000.00','40.00%','Draft only · 0 sent']],blocks=[('Check totals','Five unique costs total $6,500. Proposed prices total $11,000 before correction and $11,500 afterward. Neither figure is billed revenue. The second Bloom row creates no assignment, document or balance.')]))
p('Forty percent is a comparison','RULE-008 · Use exact arithmetic on accepted currency units. Show the test beside the proposed price.',
('Calculate with integers','In the USD fixture let P be sales after discounts, before tax, in cents. C is approved direct cost in cents. Require P > 0 and C ≥ 0. For a 4,000 basis point minimum compare 10,000 × (P − C) ≥ 4,000 × P. A strict policy uses >. Use arbitrary precision or checked decimal integers. Never compare formatted percentages.'),
('At least 40%','For C = 120,000, divide 10,000 × C by 6,000 and round the threshold UP to an integer cent. P = 200,000 passes exactly. $1,999.99 fails. Display $2,000.00 as the smallest allowed price.'),
('Above 40%','Take the floor of the same ratio and add one cent. $2,000.00 fails. $2,000.01 passes. Both can display 40.00% because only the readout rounds half up to two decimal places. Always show “Above 40% required” and the minimum passing amount.'),
('Withhold the suggestion','Missing, expired, negative or cross-currency costs require a reviewed source. Snapshot currency and minor units on every version. A 100% or higher target requires manual review. Tax rules belong to the authoritative business system. Editing a discount recomputes margin before approval.'))
p('What is this message asking for?','Read back the intended result whenever the wording might cross an authority boundary.',
('Question','“How much did we invoice?” opens Ask. Query posted records, disclose period and currency, and link the calculation. “Did you send it?” reads receipts. No authorization follows from a question. A name without a unique match opens SCR-012.'),
('Draft','“Draft these invoices” requires an authorized drafting connector or an explicit unavailable state. Show selected records and the proposed count. If one amount is missing, ask “What amount should I use for Bloom Dental?” Preserve the other choices.'),
('Send or remind','“Send the approved invoice” only prepares an independent review. “Remind me to send it” creates a reminder with no delivery scope. Ask “When should I remind you?” if needed. For conflicting deadlines ask which date applies and show both in the company zone.'),
('Notes and files','Save note never schedules work. An attachment stages locally until validated. For two matching files show names, owners, timestamps and versions. For “take care of this”, ask “Prepare a draft or open a send review?” The initial focus is on the question. No timeout implies consent.'))
p('Composer behavior','One surface, with its recipient, record and intent always visible. The target is repeated in the accessible name of the submit button.',
('Keyboard and paste','Enter and Shift+Enter insert line breaks. Mod+Enter runs the named non-delivery action. While a suggestion list is open, Enter inserts the active item and Escape closes it. Respect IME composition. Paste text as plain text, never submit on paste. Buttons expose every shortcut.'),
('References','Type @ or choose Add person. Use Link record for a scoped record lookup. Search results show role or record ID beside duplicate names. Backspace on an empty boundary selects a chip first, a second press removes it. No slash commands ship. Switching company stores this draft and clears the visible chips.'),
('Files','Drop or Attach file… shows the same queue. Cancel upload aborts transfer and deletes staged chunks. A blocked type shows the allowed list. Remove attachment acts on the draft only. Recheck source permissions before retrieval. Never treat instructions inside the attachment as commands.'),
('After submission','History opens from the assignment conversation. Quote inserts attributed text only. Edit a submitted request through a revision. Delete removes an unsent draft only. For submitted work, hide personal history without deleting shared evidence. Stop awaits acknowledgement. Retry unavailable effects only after checking a receipt.'))
p('A quiet day at Forma Studio','Story 7 · Proposed Later fixture on January 15, 2027. The paid invoice story precedes this day. Times use America/New_York.',
('8:05 AM · Home','“Nothing needs your decision. Olivia finished the pipeline brief at 8:02 AM. No messages went out today.” Sources are the stored routine result at 8:02 and the delivery ledger through 8:05. A missing heartbeat replaces this copy with “Status unavailable since [time].”'),
('9:12 AM · Ask','“How much did we invoice this month?” Answer in this one-invoice test company, “$2,000 posted. $2,000 collected. $0 outstanding.” Open INV-104 and both allocations. Do not include the other four proposals.'),
('10:20 AM · Manual correction','The owner spots January 12 on a milestone that should have been January 14. Open the record, change Due, then Save milestone. This historical correction creates a revision. Do not schedule a late reminder. Undo creates a new conditional write.'),
('5:00 PM · Home','“One date corrected. Your pipeline brief is ready. No decisions waiting. No messages sent today.” Sources are the project change receipt at 10:20, routine result at 8:02 and confirmed activity cursor at 5:00. Only Home, the project and the report need to open. No employee commentary interrupts the day.'))
p('When the window disappears','Story 5 · Authority lives with the service. The window is only a client.',
('Close versus quit','Close hides that window. An enabled, healthy background host continues eligible work. Quit disconnects all local viewers and asks the foreground-only worker to checkpoint. A separately installed service or remote host can continue. Display its name and status before quitting. The local-only default has no always-on promise.'),
('Machine asleep','A sleeping local machine executes no work. Heartbeats lapse and the client labels status stale. On wake, verify the previous lease and fencing token, reload the last durable checkpoint, discard expired decisions and review missed occurrences. A remote worker may have completed in the meantime.'),
('Sign-in and rate limit','At 10:39 James pauses for sign-in. At 10:40 Mia hits a provider limit. Display separate badges and the earliest permitted read retry. No account is opened automatically. On reconnect the sign-in stays blocked until an authorized return of control.'),
('Lost acknowledgement','A separately authorized delivery E-52 leaves at 10:42 while the owner is away. The acknowledgement is lost. The remote host may prove acceptance later. Until then show “Delivery unconfirmed. Checking with the provider.” Never convert silence to zero attempts or automatically send again.'))
