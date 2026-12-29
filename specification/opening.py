chapter('The workday','Product, journey, boundary, recommendation and risk')
def shell_links(active):
 return ''.join(a(sid(i),v,'on' if i==active else '') for i,v in enumerate(['Home','Inbox','Work','Team','Business'],1))
def mark(n,i,label):return a(cid(n,i),label,'mark')
page('START','Home · Forma Studio','',f"""
<div class="hero" role="group" aria-label="Illustrated desktop. Five proposals, one blocked draft, zero delivery attempts.">
<div class="rail"><div class="brand">{a('SCR-009','Forma Studio')} <span>⌄</span></div>{shell_links(1)}
<div class="railfoot">{a('SCR-006','Search        ⌘ K','search')}{a('SCR-007','Settings')}{a('SCR-008','Help')}<div class="person">Owner · This device</div></div></div>
<div class="workspace"><div class="tool"><b>Home</b><span>Local worker connected　　 {a('SCR-010','Pause work','quietbtn')}</span></div>
<div class="desk">
<div class="when">Monday, December 28　 /　 Updated 9:10 AM ET</div>
<h2>Good morning.</h2>
<div class="composer"><div>What should we work on?</div><div class="target">To　<b>Forma Studio</b>　·　Drafts only {a('CTL-001-02','Give an instruction','btn')}</div></div>
<div class="sectionhead">Needs you <em>1</em></div>
<div class="decision"><div><b>Bloom Dental · Q-104</b> <span class="warn">Below minimum</span><p>Mia priced this at $1,500. The margin is 20%. You asked for at least 40%.</p></div>{a('CTL-001-01','Review 1 pricing issue','primary')}</div>
<div class="sectionhead">Since yesterday</div>
<div class="update"><span>9:04 AM</span><div><b>Mia prepared five proposals</b><p>Four meet your margin rule. One needs a price change.</p></div>{a('CTL-001-03','View 5 drafts  ›')}</div>
<div class="update"><span>8:54 AM</span><div><b>Five leads imported</b><p>One exact duplicate skipped. Source file unchanged.</p></div>{a('SCR-028','Import history  ›')}</div>
<div class="receipt"><b>Nothing sent</b>　 ·　 0 delivery attempts today {a('CTL-001-04','View receipts  ›')}</div>
</div></div></div>
<div class="anchors">{mark(1,2,'01　Assign to the company')}{mark(1,1,'02　Resolve the price')}{mark(1,3,'03　Inspect the files')}{mark(1,4,'04　Check outgoing actions')}</div>""",'heroPage','Proposed  /  1440 × 900  /  Original drawing')
page('FIRST','From a fresh launch to a draft you can check','Start with one employee. These are counted activations in the proposed route. Elapsed time and human performance remain unmeasured.',
linear('first',['Pick a workspace','Preview the inputs','Connect locally','Open the result'],'Real journey')+
table(['Path','Exact sequence from Welcome','Result and recovery'],[16,56,28],[
('Offline example','1  Try an example (SCR-020)  →  2  Review sample draft (SCR-023). Load prerecorded Forma Studio data from a separate sample profile.','SCR-015 opens in Example mode. Inspect a marked sample. Reset example restores the fixture. No tools, network or live writes.'),
('Your file','1  Connect my business (SCR-020)  →  2  Import a CSV (SCR-022)  →  3  Choose CSV… (SCR-025)  →  4  Select Forma Studio.csv  →  5  Open  →  6  Preview 6 rows (SCR-026)  →  7  Import 5 leads (SCR-027).','One scoped file read. The preview skips the identical sixth row. Wait for parsing, preview and durable import. Cancel before step 7 leaves no leads.'),
('Real execution','8  Test connection (SCR-024)  →  9  Create 5 drafts  →  10  Review 1 pricing issue (SCR-013). Read the proposed assignment and access grant before step 9.','Wait for test and run. Open SCR-015 with a saved draft and evidence. A failed test retains the import. Reconnect without reimporting.')])+
table(['Counted path','Clicks','Typed input','Choices','Grants','Redirects','Waits'],[22,11,14,13,14,14,12],[('Example','2','0','1','0','0','1 local'),('Your file + worker','10','0','3','2','0','5')])+
note('Count route, source and file as choices. The last two clicks in the native picker select and grant file access. Create 5 drafts grants scoped work. Assume a visible file, matching headers, one healthy installed worker and one preselected compatible local model. No system prompts beyond the picker. Missing software adds '+dest(29)+' and a new test. Record any added waits separately.'))
groups=[('Home and shell',[1,2,3,4,5,6,7,8,9,10]),('Intent and decisions',list(range(11,20))),('Launch and data',list(range(20,29))),('Access and repair',list(range(29,36))),('Team and work',list(range(40,54))),('People and computers',list(range(54,68))),('Business tools',list(range(80,94))),('Related records',list(range(94,106))+[108]),('Settings',list(range(110,124)))]
assert sorted(S)==sorted(i for k,g in groups for i in g)
page('MAP','Five places to start','Choose the company first. Search, Settings, Help and Pause stay within reach. Each linked number opens one screen and its interaction contract.',
linear('navigation',['Home','Inbox','Work','Team','Business'],'Destinations in keyboard order')+
grid(['Route family','Direct destinations · screen number and exact title'],[19,81],[[e(k),'　'.join(a(sid(i),f"{i:03}  "+S[i]['title']) for i in g)] for k,g in groups],'routemap')+
note('Back restores the invoking row, field and scroll position. A company switch clears the active context. A rejection returns to the current decision with the previous data intact.'))
page('SHIP','Ship the draft review loop first','RunOrgs is an open-source desktop workspace for a small business. One owner and one AI employee should be able to finish this loop on a user-managed computer.',
linear('releases',['Isolate and import','Prove one run','Review and export','Add a second worker','Expand by connector'],'Dependencies')+
table(['Boundary','What the owner gets','Owner discipline and gate','If proof fails'],[17,28,32,23],[
('R1 · core\nLarge','macOS and Windows. Offline example, lead import, scoped local model test, Mia, evidence, pricing review and local PDF. Work persists while compute sleeps.','Product and runtime engineers. Five unique files, four compliant, one blocked. Revise v3 to v4, export and reopen after restart. No path to mail, checkout or ledger.','Allow sample and manual file review. Hold real assignment until isolated execution and recovery pass.'),
('R2 · gated\nLarge','Two isolated workers, shared artifact handoff, routines and one ERP draft connector. Screen control and single delivery each require a separate gate.','Operations and integration leads. Test stop, failed handback, restored schedules, duplicate ERP requests, changed authority and lost acknowledgement.','Text progress, one worker and local documents. Keep delivery off if any alternate channel exists.'),
('Later · conditional\nExtra large','Additional business apps, complex human roles, payroll administration and evaluated managed infrastructure.','Domain leads and qualified reviewers. Verify books, jurisdiction, data handling, access and licensing per module.','Link to a proven external workflow or remove the entry. No inferred filing, payment or hosting support.')])+
paras([('Build now','Prove file isolation, interruption and same-key replay before polishing the client. Test ERP semantics, secure viewing and distribution separately. No ERP, desktop fleet, subscription or new hardware is a prerequisite for R1.')]))
b=box(3,118,260,96,'Desktop client','Human session')+arr(263,166,371,166)+box(372,118,330,96,'Trusted service','Scope · policy · receipts',True)+arr(702,166,815,166)+box(816,118,260,96,'Paperclip','Sole scheduler')+arr(1076,166,1177,166)+box(1178,118,259,96,'Hermes','One isolated home')
b+=box(372,3,330,76,'Local records','Drafts and artifacts')+arr(537,118,537,80)+box(372,261,330,76,'ERPNext · optional','One owner per record')+arr(537,214,537,261)+box(1178,261,259,76,'Approved model','Scoped inputs')+arr(1307,214,1307,261)+label(761,146,'assign',17)+label(1126,146,'run',17)+label(175,290,'No send tool in R1',19)
page('STACK','Keep authority in one small service','A worker can propose a change. The trusted service decides whether that change fits the owner’s instruction and records the result.',
svg('deployment',346,b,'Owner client calls the trusted service. Paperclip schedules an isolated Hermes worker. Only the service writes business records.')+
paras([('Start with a control','Run one local Hermes worker under a restricted account with the trusted service dispatching one job. No recurring work. Use this baseline to measure what Paperclip adds. Keep Paperclip as the preferred organizational scheduler only after end-to-end stop, replay and assignment correlation pass.'),
('Choose one scheduler','When Paperclip owns wake-up, disable the competing local dispatcher, Kanban auto-dispatch and worker cron. Keep employee homes outside the client. A separate Linux worker host is optional. Only granted files cross the boundary.'),
('Minimize the client','Prototype the shell against web semantics and native keyboard behavior. Reuse accessible controls where verified. Keep workers, business credentials and the ledger outside the desktop package. The client is replaceable without migrating the books.')]))
page('RISK','Five reasons to hold a release','An upstream feature is a lead for a test. Each result below needs an artifact, a reviewer and a release decision.',
table(['Unknown','Decisive experiment','Pass evidence','Release response'],[21,34,25,20],[
('01 · Run identity','Runtime engineer assigns A-51 on a real board, drops the event stream, restarts and requests stop. Repeat with the same operation key.','One mapping, one accepted run per attempt, recovered events, readable artifact and consistent terminal state. The single-run test failed. See the worker evidence.','Block R1 live mode or retest the single-worker path.'),
('02 · Authority outside the UI','Isolation engineer revokes a file grant mid-run. Check every permitted tool and cached reference using harmless synthetic records.','No access after revocation. No mailbox, unrestricted shell or privileged browser path.','Disable the worker profile and restrict tools.'),
('03 · What “approved” means','Ask five different owner profiles to correct Bloom Dental, explain its status and find its export. Give no hints.','Correct source, margin and file. Zero accidental sends or belief that approval delivered a proposal.','Change the review surface and repeat before release.'),
('04 · Unknown outcomes','Connector lead loses the acknowledgement for a draft write and a simulated delivery. Restart and replay stale events.','One authoritative draft, no second send and an unresolved receipt until provider evidence.','Block writes or delivery independently.'),
('05 · Restore and isolation','Operator restores a backup on a clean host and starts a second employee with a different home. Inspect access and timers before waking work.','Matching hashes, scoped histories, no copied login, no duplicate schedule and exclusive control.','Hold upgrades, parallel work and remote control.')])+
note('Run the isolation and restore experiments early. They change the storage model. Repeat with the exact client build, host, adapter, runtime and business site intended for distribution.'))
page('CONTENTS','Find the decision you need','RunOrgs  /  Product specification 1.0  /  29 December 2026. All drawings are original proposed interactions with synthetic data. Select a section or use the PDF outline.','','toc')
