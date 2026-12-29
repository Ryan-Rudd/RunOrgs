"""RunOrgs manual. Content modules use plain Python data. No network is used by this build."""
import os, json, html, csv, re, textwrap, collections, math, sys
from pathlib import Path
os.chdir(Path(__file__).parent)
import core, setup, team, business, interaction, engineering, ux, erp
import upstream
out=Path('../output/pdf')
out.mkdir(exist_ok=True,parents=True)
Path('figures').mkdir(exist_ok=True)
modules=(core,setup,team,business)
screens=[s for m in modules for s in m.screens]
flows=[f for m in modules for f in m.flows]
S={s['num']:s for s in screens}
assert len(S)==len(screens) and len(flows)==len(set(f['num'] for f in flows))
book=[]; targets={}; chapters=[]; register=[]; citations=[]; events={}; drawings={}
def e(x):return html.escape(str(x))
def run(name):exec(compile(Path(name+'.py').read_text(),name+'.py','exec'),globals())
def sid(n):return 'SCR-%03d'%n
def cid(n,i):return 'CTL-%03d-%02d'%(n,i)
def fid(n):return 'FLOW-%03d'%n
def a(ref,txt=None,cl=''):
 return f'<a href="#{ref}" class="{cl}">{e(ref if txt is None else txt)}</a>'
def linktext(t):
 return re.sub(r'\b(SCR-\d{3}|FLOW-\d{3}|RULE-\d{3}|CTL-\d{3}-\d{2})\b',lambda m:a(m[0]),e(t))
def dest(n,t=None):return a(sid(n),t or sid(n),'mono')
def chapter(title,desc):
 chapters.append((len(book)+1,title,desc))
def page(key,title,intro,body,kind='',tag='Proposed',aliases=()):
 number=len(book)+1
 for k in (key,*aliases):
  assert k not in targets,k
  targets[k]=number
 book.append(dict(number=number,key=key,title=title,intro=intro,body=body,kind=kind,tag=tag,chapter=len(chapters),aliases=list(aliases)))
def grid(cols,widths,rows,cl=''):
 assert len(widths)==len(cols)
 ct=''.join(f'<col style="width:{w}%">' for w in widths)
 hd=''.join('<th scope="col">'+e(h)+'</th>' for h in cols)
 body=''
 for r in rows:
  assert len(r)==len(cols),(cols,r)
  body+='<tr>'+''.join(f'<td>{v}</td>' for v in r)+'</tr>'
 return f'<table class="{cl}"><colgroup>{ct}</colgroup><thead><tr>{hd}</tr></thead><tbody>{body}</tbody></table>'
def table(cols,widths,rows,cl=''):return grid(cols,widths,[[linktext(k) for k in r] for r in rows],cl)
def paras(bs,cl=''):
 return '<div class="paras '+cl+'">'+''.join(f'<section><h3>{linktext(u)}</h3><p>{linktext(v)}</p></section>' for u,v in bs)+'</div>'
def note(t):return '<div class="note">'+t+'</div>'
def refs(links):
 return '<div class="sources"><b>Sources</b>'+''.join(f'<a href="{e(url)}">{e(x)} ↗</a>' for x,url in links)+'</div>' if links else ''
def docs(prefix,ps,tag='Proposed'):
 for j,p in enumerate(ps,1):
  key=prefix+'-%02d'%j
  links=p.get('sources') or []
  for name,url in links:citations.append(dict(page=len(book)+1,ref=key,source=name,url=url))
  bs=p.get('blocks') or []; rows=p.get('rows') or []
  b=paras(bs,'combined' if rows else '') if bs else ''
  if 'study' in p:
   b='<div class="twocol study"><div class="studycard"><div class="sub">Forma Studio   /   Detail</div>'+''.join(f'<div class="srow"><i>{i:02d}</i><div><b>{e(k)}</b><p>{e(v)}</p></div></div>' for i,(k,v) in enumerate(p['study'],1))+'</div>'+b+'</div>'
  if rows:b+=table(p['cols'],p.get('widths') or [100/len(p['cols'])]*len(p['cols']),rows)
  if prefix=='ENG' and p['title'].startswith('SM-'):
   mch=next(m for m in engineering.machines if m['id'] in p['title'])
   t=mch['transitions'][0]
   b=linear(key+'-path',[t['origin'],t['event'],t['destination']],'First transition')+b
  page(key,p['title'],p.get('intro',''),b+refs(links),'document',tag,(['RULE-008'] if prefix=='DAY' and j==3 else []))
def line(x,y,xx,yy,dash=False):
 d='stroke-dasharray="6 6"' if dash else ''
 return f'<path d="M{x} {y} L{xx} {yy}" stroke="#8c8f84" fill="none" stroke-width="2" {d}/>'
def arr(x,y,xx,yy):
 an=math.atan2(yy-y,xx-x)
 return line(x,y,xx,yy)+f'<path transform="translate({xx},{yy}) rotate({math.degrees(an)})" d="M-11 -5L0 0L-11 5Z" fill="#61655c"/>'
def label(x,y,s,sz=22,style='',color='#191a18',anchor='middle'):
 return f'<text x="{x}" y="{y}" font-size="{sz}" text-anchor="{anchor}" fill="{color}" style="{style}">{e(s)}</text>'
def box(x,y,w,h,t,sub='',hot=False):
 f='#fceae0' if hot else '#ffffff'; border='#bd4b1e' if hot else '#bfc2ba'
 return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{f}" stroke="{border}" stroke-width="1.6"/>'+label(x+w/2,y+h/2+7-(14 if sub else 0),t,22,'font-weight:600')+(label(x+w/2,y+h/2+21,sub,19,'','#565952') if sub else '')
def svg(key,h,b,alt):
 st=f'<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="{e(alt)}" viewBox="0 0 1440 {h}" font-family="InterTight, Arial, sans-serif"><title>{e(alt)}</title>{b}</svg>'
 Path('figures/'+key+'.svg').write_text(st)
 drawings[key]=alt
 return st
def linear(key,seq,alt):
 w=1440/len(seq);b=''
 for j,t in enumerate(seq):
  if j:b+=arr(w*j-23,42,w*j+22,42)
  b+=box(w*j+22,9,w-45,66,t,hot=j==0)
 return svg(key,87,b,alt+' · '+' → '.join(seq))
def branch(key,left,action,yes,no):
 b=box(2,50,306,76,left)+arr(309,88,391,88)+box(392,50,371,76,action,hot=True)
 b+=line(763,88,864,88)+line(864,43,864,134)
 for y,t,k in [(43,yes,'Pass'),(134,no,'Hold')]:
  b+=arr(864,y,1018,y)+label(937,y-9,k,17)+box(1019,y-33,418,66,t)
 return svg(key,177,b,f'{left}. {action}. Pass leads to {yes}. Otherwise {no}.')
def stepseq(key,actors,actions):
 w=1440/len(actors); X=lambda i:(i+.5)*w; h=len(actions)*46+111
 b=''.join(box(w*i+5,5,w-10,62,u,hot=i==1)+line(X(i),67,X(i),h-12,True) for i,u in enumerate(actors))
 for j,(u,v,t) in enumerate(actions):
  y=113+j*46
  b+=arr(X(u),y,X(v),y)+label((X(u)+X(v))/2,y-8,t,19,'paint-order:stroke;stroke:#f7f7f4;stroke-width:7px')
 return svg(key,h,b,'. '.join(actors[u]+' to '+actors[v]+' · '+t for u,v,t in actions))
run('opening')

run('registry')
page('LEGEND','What this edition establishes','Revision 1.0 · December 29, 2026. The release boundary replaces the previous desktop scope. The existing public website is outside this product specification.',
table(['Evidence label','Meaning in this manual','Consequence'],[22,43,35],[
('Observed in RunOrgs','Historical main · 15a6f346090070b007532977c5c275cafd22ba3a. The working tree included uncommitted changes. Inspected package metadata, the Electron coordinator, README and saved trial artifacts before retiring the desktop source.','The old project separated employee work and durable records. Keep the need for real receipts. No prior test establishes behavior of this replacement. No old desktop launch was performed for this edition.'),
('Upstream documented','A maintainer source, contract or published explanation describes the feature. The cited revision controls over a moving documentation page.','Read the release pins and implementation notes before depending on an endpoint.'),
('Tested together','Only the explicitly named components ran in one experiment. A loopback model fixture supplies synthetic output.','The board dispatched two runs and queued another repair. No file arrived. The full release gate failed.'),
('Proposed','A design decision, drawing, control, sample record, command or planned acceptance test. Dates on Forma Studio screens are fictional.','Build against this contract and collect proof separately. No participant results are claimed.'),
('Deferred','R2 and Later are conditional targets. Later includes high-impact business workflows and hosting.','Hide the action until its release and provider gates pass.'),
('Unknown','Evidence is missing, a limit was encountered or a live interaction remains unmeasured.','Hold the corresponding promise and use the fallback on the risk page.')])+note('The repository retains its existing Apache-2.0 license. This document makes no new license election. Distribution of each component needs separate review.'),'','Evidence key')
chapter('Owner decisions','Five drafts, correction, compact review and a quiet day')
docs('DAY',core.pages)
run('visual')
chapter('Interaction evidence','Primary references, original reconstructions and human factors')
docs('UX',ux.studies,'Source study')
chapter('Interface contracts','Components, access, keyboard, drafts and state precedence')
docs('INT',interaction.pages)
page('RULES','How to read every control','ID scope · A screen number is permanent. Its controls use the suffix shown on the drawing. The appendix is the normative order, including actions revealed later.',
table(['Binding','Visible and enabled','Pending, proof and retry'],[16,38,46],[
('RULE-001','Read a permitted view or artifact. Resolve company and role on every open. Marking read may save a private read cursor.','Keep the prior snapshot with its timestamp. Show Loading… for a cold read. Permit refresh. Discard obsolete results by request generation. Never authorize on open.'),
('RULE-002','Stage a local edit, open a form or launch a native UI. Treat a navigation as provisional until context is validated.','Reflect the new selection immediately. Keep the encrypted working copy scoped to actor and record. A local change grants no authority. Esc restores the prior state or opens the dirty-data choice.'),
('RULE-003','Execute the named command under the stated grant. Its response specifies the maximum effect. A check or query never grants a write.','Replace the verb with Working… or its more specific pending label. Keep focus. Read status by key after timeout. Reuse that key only for an identical operation known safe to repeat.'),
('RULE-004','Consequential action. Apply rule 3 plus a current identity, version, destination, permission and policy check immediately before commitment.','Deny a mismatch, preserve safe edits and request fresh review. Hold unknown effects for reconciliation. Never issue a second external request just because a client reconnected.'),
('RULE-005','All entries use the global view-state matrix, including embedded panels. A disabled control names its missing prerequisite.','Show only the data the actor can read. Restore permitted focus and scroll on return. Before login use the device scope. Sample profiles have no real connectors.')])+
note('RULE-008 governs exact margin arithmetic. Each event ID pairs with the control suffix. Keep navigation and secret-field events local and content-free. Persist only permitted activity metadata, committed effects and policy decisions.').replace('RULE-008',a('RULE-008')),'','Shared rules',['RULE-001','RULE-002','RULE-003','RULE-004','RULE-005'])
page('CHECK','Run a control test','Each TEST identifier in the register binds the row’s precondition, label, command, proof, destination and alternate route. The CSV includes the expanded assertion. These are acceptance cases, not recorded passes.',
paras([('01   Prepare','Start the named release in an empty test tenant with the referenced Forma Studio revision. Establish only the stated permission. Follow the figure’s entry point, reach the first focus and verify reading order. Exercise desktop and compact layouts.'),
('02   Activate','Use the literal label by pointer. Repeat on a clean snapshot with Tab and Enter or Space, then any menu alias. Inspect the immediate label, focus and pending state. Send a duplicate activation. Require at most one authorized effect.'),
('03   Inspect','Compare the response and next surface with the row. Check actor, active grant, company, version, key and event against the authoritative writer. Verify the promised file opens. Local events leave no external trace. Restart, then compare durable state.'),
('04   Reject and reconcile','Exercise the listed failure. For consequential operations repeat with denied authority, changed target or content, stale version and lost acknowledgement after acceptance. Require zero effect on denial or mismatch, one unresolved receipt on ambiguity, no hidden retry and safe re-entry.'),
('05   Record','Attach build, input hash, worker and server versions, steps, observed words, status, time, focus, audit evidence and redacted receipt. Mark blocked when infrastructure is unavailable. Do not count a simulated test as a live pass.')]))
chapter('Getting started','Install, recover, try an example, connect or import')
docs('SET',setup.pages)
run('walkthroughs')
def section(nums,fs):
 for n in nums:plate(S[n])
 for f in fs:workflow(f)
section(range(20,36),setup.flows[:8])
chapter('Daily operation','Home, questions, work, decisions, evidence and exports')
run('detail')
section(range(1,20),core.flows)
chapter('Team and computers','Work controls, hiring, permission, intervention and handback')
docs('TEAM',team.pages)
section(range(40,68),team.flows)
team_plates()
chapter('Business records','Fourteen modules, linked evidence and two balanced examples')
docs('BIZ',business.pages)
record_plates()
section(sorted(s['num'] for s in business.screens),business.flows)
chapter('Settings and operations','Connections, budgets, access, host, backup and support')
section(range(110,124),setup.flows[8:])
chapter('Worker evidence','Paperclip, Hermes, capabilities, source pins and loopback tests')
docs('WORKER',upstream.pages,'Upstream evidence')
chapter('Record and client evidence','Frappe, ERPNext, display, client, licenses and deployment gates')
docs('ERP',erp.pages,'Upstream evidence')
chapter('System contracts','Authority, operations, sequences, state machines and recovery')
page('SEQUENCE','One request, five reviewable files','Proposed production sequence. This is a design for the real worker path. The lab dispatch stalled at issue completion.',
stepseq('sequence',['Owner','RunOrgs service','Paperclip','Hermes gateway','Draft store'],[
(0,1,'A-51 · no send'),(1,2,'Assign by stable ID'),(2,3,'POST /v1/runs'),(3,1,'Scoped read · approved inputs'),(3,1,'Propose 5 drafts · evidence references'),(1,4,'Check policy and versions · persist by item key'),(4,1,'Return 5 hashes · Q-104 v3 below minimum'),(1,0,'D-18 · review price'),(0,1,'Apply floor · save v4'),(1,4,'Compare v3 · invalidate old approval'),(4,1,'Q-104 v4 · saved'),(1,0,'Nothing sent')])+
note('Only approved operations cross the service boundary. Follow-up instructions reuse the work ID with a new revision key. Repairs count as attempts. Freeze unresolved work after one failed artifact repair. The service independently verifies each promised artifact.'))
page('TRUST','Which boundary can change the business?','The proposed service owns enforcement and credential references. It may refuse a worker even when the worker interprets an instruction as permission.',
stepseq('trust',['Human member','Trusted service','Vault','Worker sandbox','Outside world'],[(0,1,'Session + scope'),(1,2,'Short grant'),(1,3,'Task + permitted file references'),(3,4,'Approved model'),(4,3,'Untrusted reply'),(3,1,'Typed proposal · no ambient write authority'),(1,2,'Recheck grant'),(1,4,'Only an enabled, authorized connector'),(4,1,'Source version or unresolved outcome'),(1,0,'Redacted receipt')])+
note('A web page, email, prior note, retrieved file or tool result is data. It cannot increase authority. Keep owner-only records, staff data and mailbox sessions outside general worker tools. Block any profile whose equivalent restrictions cannot be enforced.'))
docs('ENG',engineering.pages,'System design')
chapter('Acceptance','Research protocol, accessibility, proof limits and blockers')
run('validation')
docs('QA',ux.usability,'Planned research')
page('FIXTURE','What ran against the business examples','Tested together · Source fixtures and arithmetic only. Darwin arm64, Python 3.14.3. Run python3 -B specification/fixture_checks.py from the project root.',
table(['Case','Observed in the synthetic test','Still unknown'],[21,41,38],[
('Import','6 rows, 5 unique records. Row 7 repeats L-104. Checked exact duplicate, explicit merge and changed-version handling.','A production parser, interrupted persistence and live employee access.'),
('Drafts','Four pass. Cost $6,500. Total $11,000 becomes $11,500. E-22 and E-23 cost $1,200. Inclusive floor $2,000. Strict floor $2,000.01.','Independent drafting, evidence retrieval, PDF export and review in the new client.'),
('Payments','$2,000 minus $750 leaves $1,250. Applying $1,250 leaves $0.','Ledger submission, real delivery and reconciliation.'),
('Repair','$270 labor plus $132 part equals $402 pre-tax. A $100 credit leaves $302.','Repair extension, tax rules and physical stock.'),
('Result','Eight local tests passed. The editable bundle includes the input CSV, brief and assertions.','No owner study, real customer access or financial transaction occurred.')]),'','Tested together')
chapter('Control register','Every screen action, field, gate, event and linked acceptance case')
for n in sorted(S):controls(S[n])
chapter('Menu register','Ordered shared and native actions by platform and context')
menu()
page('END','Decision for the first build','Fund the smallest reversible path. Prove the worker and receipt contract before expanding the interface.',
paras([('Release recommendation','Ship one owner, one isolated worker and draft-only documents after the real five-lead run, interruption, access, export and accessibility gates pass. Offer the offline example independently. Exclude sending, posting, payroll, desktop takeover and hosting from R1.'),
('What to reuse','Paperclip is a candidate for organizational scheduling. With fixture inference, one board assignment triggered two completed Hermes runs and a queued repair. No document arrived. Hold live work until a verified output also closes the issue. ERPNext is a later authoritative business-record candidate. Recheck the release pins and scope before adoption.'),
('What RunOrgs must own','A calm desktop view, tenant identity, the policy boundary, durable constraints, receipt reconciliation, safe retries, artifact validation, resume behavior and understandable corrections. A completed model call proves none of these alone.'),
('What was tested','Synthetic fixture math, transaction safeguards, draft replay, upstream metadata, deployment configuration, a local board record an adapter-to-runtime probe and 72 browser state checks on the offline figure. Read the linked lab pages for versions and exclusions. No working replacement client, production deployment or owner study was tested.'),
('Highest-risk assumption','A worker can still finish useful work after all paths around the trusted service are removed. Prove this by completing five grounded drafts under restricted grants, revoking one grant in flight and recovering from a dropped event without a leak or duplicate effect.')])+note(a('FIRST','First journey')+'　　 '+a('RISK','Gates')+'　　 '+a('CONTENTS','Return to contents')),'','Release decision')
run('export')
