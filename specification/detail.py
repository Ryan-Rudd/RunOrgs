"""Large working examples complement the individual screen/key plates."""
def workbench(k,title,desc,nav,body,links):
 hd=['','Home','Inbox','Work','Team','Business'][nav]
 b=f"""<figure class="bench" role="group" aria-label="{e(desc)}"><div class="rail"><div class="brand">{a('SCR-009','Forma Studio')}</div>{shell_links(nav)}
 <div class="railfoot">{a('SCR-006','Search')}{a('SCR-007','Settings')}{a('SCR-008','Help')}</div></div><div><div class="tool"><b>{hd}</b><span>Forma Studio　　　 {a('SCR-010','Pause work','quietbtn')}</span></div><div class="scene">{body}</div></div></figure>"""
 page(k,title,desc,b+'<div class="anchors">'+''.join(a(dest,f"{i:02}   "+t,'mark') for i,(dest,t) in enumerate(links,1))+'</div>','benchpage','Proposed   /   Desktop detail')
workbench('ASSIGN','Give Mia one bounded instruction','Before execution · Review who receives the file and what the employee can do. Switching to Ask cannot authorize a delivery.',3,
f"""<div class="composecard"><div class="sub">New assignment</div><h3>What should Mia prepare?</h3>
 <div class="seg">{a('CTL-011-02','Ask')}{a('CTL-011-03','Save note')}<b>Assign work</b></div>
 <div class="writing"><span class="chip">Mia · Proposals　{a('CTL-011-05','Remove target')}</span>　<span class="chip">5 selected leads</span>
 <p>Draft proposals for these five leads. Keep at least a 40% margin. Don’t send anything.</p>
 <div class="attachment">{a('CTL-011-04','Attach file…')}　　　 Forma Studio.csv　 ·　 5 unique records</div></div>
 <div class="pair"><div><b>Drafts only</b><p>Read selected leads and save proposals. No delivery or purchases.</p></div>{a('CTL-011-01','Assign work','primary')}</div></div>""",
 [('SCR-011','Edit scope'),('SCR-012','Clarify a target'),('SCR-024','Check connection'),('FLOW-002','Review and export')])
workbench('RUN','Progress comes from files and events','During execution · This point in A-51 precedes the 9:04 AM snapshot. A partial result stays open even if a model call has ended.',3,
 f"""<div class="wide"><div class="sub">A-51　 /　 Mia · Proposals</div><h3>Five proposals</h3><div class="when">9:03 AM ET　 ·　 3 saved　 ·　 1 in progress　 ·　 1 waiting</div>
 <div class="prog"><span></span><span></span><span></span><i></i><i></i></div>
 <div class="split"><div class="lines">
 <div>Northline Roofing <b>Draft saved</b></div><div>Harbor Landscape <b>Draft saved</b></div><div>Oakwood Interiors <b>Draft saved</b></div><div class="selected">Bloom Dental <b>Checking price</b></div><div>Coastline Electric <b>Waiting</b></div></div>
 <div class="well"><b>Mia · Checked two cost records</b><p>Bloom Dental · $1,200.00</p>{a('CTL-013-02','Sources  ›')}<hr><b>Nothing sent</b><p>Sending is disabled for this assignment.</p></div></div>
 <div class="actionsline">{a('CTL-013-03','Deliverables','primary')} {a('CTL-013-04','Change instructions','quietbtn')} {a('CTL-013-05','Controls','quietbtn')} {a('CTL-013-06','Activity','quietbtn')}</div></div>""",
 [('CTL-049-01','Pause'),('CTL-049-03','Stop and check'),('SCR-050','Verify files'),('SCR-013','After all five save')])
workbench('PRICE','Review one exception in context','After execution · Selecting the row reads D-18. The owner sees the entire comparison before changing the quote. The inspector replaces the list at compact widths.',2,
 f"""<div class="decisionColumns"><div class="qleft"><div class="sub">Decision queue　 /　 1 outstanding</div><h3>Needs you</h3>
 <div class="choice"><b>Bloom Dental · Q-104</b><span>Today　4 PM</span><p>Price below your minimum</p><p>Mia · Waiting since 9:04 AM</p></div>
 <div class="pair"><b>Snoozed</b><span>0</span></div><div class="pair">{a('CTL-002-04','Resolved')}<span>Northline source checked</span></div>
 <div class="quiet">Opening the draft marks it read. It will stay here until someone resolves it.</div></div>
 <div class="qright"><div class="sub">Draft v3　 /　 Nothing sent</div><h3>Bloom Dental · Q-104</h3><p>Website refresh　 ·　 USD</p>
 <div class="pair">Cost {a('CTL-015-06','E-22 + E-23')} <b>$1,200.00</b></div><div class="pair">Proposed price <b>$1,500.00</b></div>
 <div class="pair">Current margin <b>20.00%</b></div><div class="pair">Minimum margin <b>At least 40%</b></div>
 <div class="math">($1,500 − $1,200) ÷ $1,500 = 20%<p>A price of $2,000 meets your rule.</p></div>
 {a('CTL-015-02','Use $2,000','primary')}　　 {a('CTL-002-02','Snooze…')}</div></div>""",
 [('SCR-066','Inspect D-18'),('RULE-008','Check the math'),('SCR-067','Handle a conflict'),('FLOW-001','Review and save')])
workbench('MAIL','A separate decision to send one email','Conditional R2 · A new request C-52 creates D-9. This view is unavailable under A-51. Decline has equal visual weight to the irreversible choice.',2,
 f"""<div class="split mail"><div><div class="sub">D-9　 /　 Request from owner　 /　 v1</div><h3>Send 1 email</h3>
 <div class="pair">From <b>quotes@forma.example</b></div><div class="pair">To <b>buyer@bloom.example</b>{a('CTL-017-02','Change recipient')}</div>
 <div class="pair">Subject <b>Bloom Dental proposal</b></div><div class="mailbody">Please review the attached proposal.</div>
 <div class="pair">{a('CTL-017-03','Preview attachment')}<b>Q-104-v4.pdf　 ·　 $2,000.00 USD</b></div></div>
 <div class="well"><b>External delivery · Now</b><p>One recipient. This email may be impossible to recall.</p><hr><p>Sales mailbox · M-6</p><p>Rule P-3 requires owner approval.</p><p>Expires at 10:46 AM ET today.</p>
 <p>Changing a file or address requires a new review.</p><hr>
 {a('CTL-017-04','Decline','quietbtn')}　 {a('CTL-017-01','Send 1 email','quietbtn')}</div></div>""",
 [('SCR-017','Review scope'),('FLOW-004','Revoke the grant'),('SCR-018','Check lost receipt'),('ENG-13','Delivery states')])
workbench('PEOPLE','A contact list with a shared history','Select a lead to open the same record that a proposal references. The highlighted lead is a selection, never an outreach grant.',5,
 f"""<div class="wide"><div class="sub">Contacts　 /　 Forma Studio.csv</div><h3>Leads</h3>
 <div class="when">5 records　 ·　 1 exact duplicate skipped　 ·　 No outreach scheduled</div>
 <div class="split"><div>"""+table(['Company','Source','Proposed'],[51,22,27],[[v[1].split(' · ')[0],v[0].split(' · ')[1],v[3]] for v in core.pages[1]['rows'][:5]],'leads')+
 f"""</div><div class="well"><b>Bloom Dental</b><p>L-104　 ·　 Source row 3</p><p>buyer@bloom.example</p><p>Marketing permission unknown.</p><hr><p>Row 7 contains the same lead.</p>{a('CTL-080-04','Review duplicate  ›')}<hr>{a('CTL-005-01','Open Q-104','primary')}</div></div><div class="when">Prices are proposed fees in USD. None have been billed.</div></div>""",
 [('SCR-080','Edit manually'),('SCR-082','Prepare quote'),('SCR-101','Convert customer'),('SCR-016','Open activity')])
