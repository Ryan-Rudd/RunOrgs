def fork(key,s,cmd,y,n):
 b=box(3,18,368,86,cmd,s,True)+line(371,61,439,61)+line(439,29,439,92)
 for h,t,head in [(29,y,'Success'),(92,n,'Recovery')]:
  b+=label(463,h+7,head,19,'font-weight:600',anchor='start')+arr(439,h,455,h)
  words=textwrap.wrap(t,91)
  for j,w in enumerate(words):
   b+=label(596,h+6+(j-(len(words)-1)/2)*21,w,18,'',anchor='start')
 return svg(key,122,b,s+' · '+cmd+'. '+y+' Otherwise '+n)
def film(k,title,intro,states,body):
 tiles=[]
 for idx,(step,heading,rows,n,j) in enumerate(states,1):
  c=S[n]['controls'][j-1]
  tiles.append(mock('%02d   /   '%idx+step,heading,rows,c[0],cid(n,j)))
 page(k,title,intro,compare('trio',tiles)+paras(body),'','Proposed sequence')
film('BEGIN','Choose a real task or an example','Welcome has three routes. Resume setup replaces the welcome heading only when an encrypted setup checkpoint exists.',[
('New','Start with an idea',[('Describe','One sentence'),('First hire','Mia'),('Creates','A workspace')],20,1),
('Existing','Bring your records',[('Source','File or host'),('First step','Preview'),('Write access','None yet')],20,2),
('Practice','Open Forma Studio',[('Data','Synthetic'),('Output','Prerecorded'),('Connection','Offline')],20,3)],
[('One useful result','In the sample profile open the pricing exception, inspect E-22 and E-23, save the revised sample and reset. Use the same price review for a real draft only after a compatible worker has written a file and the trusted service has read back its hash.'),
('Keep the count honest','Sample review measures orientation. Real outcome time starts at Welcome on a clean launch and stops at the first opened, readable employee draft with its source. Record setup, model time, grant waits and errors separately. Neither elapsed result is measured here.')])
film('IMPORT','Make the duplicate visible before saving','The CSV includes internal deadlines, fictional contacts, source references and proposal terms. A second file is optional. The included brief is a test oracle for the reviewer.',[
('Preview','Six input rows',[('Company','Bloom Dental'),('Row','3 · L-104'),('Price','$1,500.00')],26,1),
('Confirm','Five new records',[('Row 7','Exact repeat'),('New leads','5'),('Rejected','0')],27,1),
('Connect','Mia · Local worker',[('Read','5 leads'),('Write','Draft folder'),('Send','Blocked')],24,1)],
[('Minimal grant','Use only the selected file. Source IDs in its rows bind to the selected values. Resolve E-22 and E-23 as separately verified cost components only when those inputs are available. If the split is missing, cite the CSV total and mark the split unknown. Never read adjacent files implicitly.'),
('Missing worker','Keep the import receipt. Show “Install the worker to create drafts on this device.” Offer Install worker… on SCR-029 or Finish later. Cancelling setup does not silently undo the import.')])
film('HANDOVER','Who can act after a connection breaks?','R2 proposal. Keep the owner outside a worker profile whenever the resulting signed-in session could exceed its permitted tools.',[
('Observe','Live · Mia',[('Last frame','1 second ago'),('Input','Mia'),('Clipboard','Off')],58,1),
('Take over','You have control',[('Worker tools','Paused'),('Recording','Off'),('Controller','Owner')],59,1),
('Confirm','Ready to hand back',[('Sign-in','Check scope'),('Secrets','Hidden'),('Next step','Read only')],60,2)],
[('Stay private on failure','Pause tool input before transferring exclusive control. Lock on close, expiry or uncertain handback. Do not resume until the service validates the handoff and the owner expressly chooses to continue. An unprovable screen boundary requires an official connection instead.'),
('Guard the equivalent path','A session that permits sending is unsafe for a draft-only employee. Neither masked pixels nor a controller lease stops an independent process. Isolate the process, deny alternate tools and recheck provider scopes.')])
def team_plates():
 b=box(6,6,286,74,'Owner','Human')+arr(149,80,149,179)+box(6,180,286,74,'Mia','AI · Proposals')
 b+=line(341,0,341,415,True)+box(723,6,280,69,'Owner','Human')
 b+=line(863,75,863,105)+line(553,105,1239,105)
 for x,name,job in [(553,'Olivia','AI · Coordination'),(863,'Reviewer','Human · Drafts only'),(1239,'Sophia','AI · Operations')]:
  b+=arr(x,105,x,132)+box(x-131,133,262,71,name,job,name=='Olivia')
 b+=line(553,204,553,252)+line(469,252,943,252)
 for x,title,job in [(469,'James','Research'),(706,'Mia','Proposals'),(943,'Daniel','Pricing'),(1239,'Alex','Support')]:
  b+=arr(x,252 if x!=1239 else 204,x,287)+box(x-106,287,212,78,title,'AI · '+job)
 page('TREE','One employee now, a team when needed','List is the default. This reporting view compares one employee with eight team members. A reporting edge does not grant access to files or approvals.',
 svg('reports',398,b,'Left, one owner and Mia. Right, an owner with a reviewer, Olivia and Sophia. James, Mia and Daniel report to Olivia. Alex reports to Sophia.')+
 table(['Scale','Efficient route','Keyboard and accountability'],[18,39,43],[
 ('One hire','Team → Mia · Proposals. Open the current result or permissions directly.','Tab to the row, Enter to open, Back restores focus. No chart setup.'),
 ('Eight people','SCR-044 shows the reporting chain. Choose Mia, then Change manager.','Open SCR-056 to compare current work and permission changes. Reject cycles. Revalidate pending decisions.'),
 ('Large team','Search by name or department. Load 50 siblings per branch. Show Unassigned work outside the tree.','Left collapses, Right expands, Up and Down traverse visible rows. Keep selected ID after reflow. Use List to transfer without dragging.')]))
 film('AUTH','Review the action that is actually possible','The no-send instruction ends at a local document. A new request can enter a separate delivery flow only in a release that has passed its enforcement tests.',[
 ('Draft','Approval for v4',[('Recipient','None'),('Action','Approve draft'),('Attempts','0')],15,4),
 ('New request','One email',[('To','buyer@bloom.example'),('From','quotes@forma.example'),('File','Q-104-v4.pdf')],17,1),
 ('Lost reply','Delivery unconfirmed',[('Operation','E-52'),('Attempts','1'),('Retry','On hold')],18,1)],
 [('Always visible at commitment','The middle tile is a summary. The actual SCR-017 review must also show the subject, full body, account, delivery time, policy, exact attachment preview and version. Changing any bound value cancels that authorization.'),
 ('Revocation wins before dispatch','An old window cannot override a revoked mailbox grant. If the provider has already accepted a request, preserve that receipt and block future use. Never report that revocation recalled the message.')])
def record_plates():
 page('DOCUMENT','What the approved document contains','R1 · Example customer copy, generated locally after approval. The owner can inspect a separate evidence view. No recipient is contacted.',
 '<div class="twocol"><div class="tile paper"><div class="sub">Forma Studio　　　 Proposal Q-104 · v4</div><h3>Website refresh for Bloom Dental</h3><p>Help new patients find the right service and reach the booking page.</p><hr><p>Refresh the website and make the booking link clear. The client supplies final text and images. One revision is included.</p><div class="pair"><b>Fixed fee</b><b>USD 2,000.00</b></div><p>Valid through January 22, 2027. Payment is due 15 days after invoicing. Hosting and ongoing maintenance are excluded.</p></div>'+
 paras([('Private review','Read cost $1,200, net price $2,000, margin 40%, the source rows and D-18 in the owner view only. No internal margin note, grant, local path, prompt, rejected price or audit attachment belongs in customer metadata.'),
 ('Local proof','Write to a temporary sibling of the chosen filename. Compare quote ID, approved version and rendered preview. Check each page for missing lines and selectable totals. Move into place only after validation. Show the folder and hash.'),
 ('Change after export','On revision, flag the saved export as an earlier version. Keep the prior receipt. Re-export to a new filename after review. No recall or replacement of copies already shared is implied.')])+'</div>'+note(a('CTL-019-01','Save PDF…')+'　　 '+a('CTL-019-02','Show in folder')+'　　 '+a('SCR-014','Check evidence')))
 film('SETTLE','A signed quote is still not a payment','Later · No tax in this synthetic example. Use separately authorized transitions. A customer response must match the content actually delivered.',[
 ('Acceptance','Bloom Dental',[('Quote','Q-104 · v4'),('Accepted','$2,000'),('Collected','$0')],94,5),
 ('Draft invoice','Review INV-104',[('Scope','SO-104'),('Total','$2,000'),('Posted','No')],83,2),
 ('Payment','Match the balance',[('Billed','$2,000'),('Applied','$750'),('Remaining','$1,250')],95,3)],
 [('Keep the dates distinct','Billed changes only on authorized posting. Applied payment changes after matching the correct invoice. The second payment is $1,250. Verify total collected $2,000 and outstanding $0 against the authoritative ledger.'),
 ('If two operators match the same payment','Use the provider reference, company, currency and amount to reopen its existing allocation. On a different target, compare the receipts and require a separate correction. No automatic second posting.')])
 film('RESTORE','A backup is useful only after a restore','Self-hosted recovery rehearsal. Keep schedules, external connectors and workers disabled in the recovery target until status checks finish.',[
 ('Select','Choose a backup',[('Source','Forma Studio'),('Mode','Read only'),('Target','Clean host')],31,2),
 ('Stage','New paused copy',[('Timers','Off'),('External access','Blocked'),('Original','Unchanged')],31,3),
 ('Check','Compare records',[('Leads','5 unique'),('Drafts','5 files'),('Issue','Verify D-18')],31,4)],
 [('Check before opening','Compare the manifest with file hashes and the authoritative record versions. Confirm owner access separately. Do not restore browser cookies, worker tickets or pending jobs as live sessions. Keep unresolved operations quarantined.'),
 ('Avoid two writers','Fence the previous writer, rebind the company location, check the read-only view and only then allow new work. If the new copy fails before cutover, retain the original. After new writes, reconcile differences before another migration.')])
