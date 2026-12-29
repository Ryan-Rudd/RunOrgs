# One reference row per lettered screen control or shared menu placement.
order=['R1','R2','Later']
later={(51,1):'R2',(51,4):'R2',(13,7):'R2',(120,2):'Later'}
def phase(n,i,c):
 p=[S[n]['phase'],S[c[5]]['phase'],later.get((n,i),'R1')]
 for r in ('R2','Later'):
  if r in c[1]:p.append(r)
 return max(p,key=order.index)
def register_item(n,i,entry,phase,name,cond,cmd,response,fail,d,risk,loc,keys,pg,fig):
 s = S.get(n)
 ct=cid(n,i); test=ct.replace('CTL','TEST');evt=ct.replace('CTL','EVT')
 kind='inspect' if cmd.startswith('read.') else 'stage' if cmd.startswith('local.') else 'execute'
 rule='RULE-004' if risk else {'inspect':'RULE-001','stage':'RULE-002','execute':'RULE-003'}[kind]
 role=s['roles'] if s else 'Current authorized actor'
 recovery=fail
 success=response
 nextview=sid(d) if d else 'Current surface or native target'
 stage={'inspect':'Reading…','stage':'Update in place','execute':'Working…'}[kind]
 proof='With '+cond[0].lower()+cond[1:]+', activate “'+name+'”. Require “'+success+'” and '+nextview+'.'
 neg='Deny access and repeat with changed input. Reject the old authorization. Lose acknowledgement and confirm status before any new effect.' if risk else 'Remove access or invalidate the selection. Require no protected change. '+recovery
 item=dict(release=phase,route=s['route'] if s else '/shared',screen_id=sid(n),user_intent=s['purpose'] if s else name,entry=entry,control_id=ct,label=name,location=loc,parent_menu=entry if not s else s['title'],input=cond,permission=role+' · '+cond,keyboard=keys,pointer='Click or tap on release',immediate=stage,pending='Keep focus. Reject repeat activation until status resolves.' if kind=='execute' else 'Retain old value while reading. Announce failure in place.',command=cmd,next_state=nextview,visible_response=response,authoritative_change=(s['writer'] if s else 'Command owner')+' · '+cmd+' · '+response,failure_recovery=fail,retry_safety=rule,source_or_proposal_id=rule,figure=sid(n) if s else 'MENU',figure_page=fig,page=pg,test_id=test,event_id=evt,high_risk=risk,acceptance=proof,negative_test=neg)
 register.append(item)
 return item
def ref(k):return a(k,k,'mono')
def controls(s):
 n=s['num']; rs=[]; aliases=[]
 fields=s['fields']; labels=[]
 for i,c in enumerate(s['controls'],1):
  name,cond,cmd,response,fail,d,risk=c
  risk=risk or cmd in {'save_model_binding','provision_employee','activate_routine','run_routine_once','record_reconciliation','reassign_remaining','publish_instructions','reactivate_employee','issue_view_ticket','create_backup','write_export','begin_authorization','save_backup_policy','open_restored_copy','export_diagnostics','request_private_control','authorize_delivery','commit_import','pause_employee','stage_migration','reserve_stock'}
  r=register_item(n,i,s['entry'],phase(n,i,c),name,cond,cmd,response,fail,d,risk,'Main action' if i==1 else f'Action strip · {i}', 'Tab to '+name+', then Enter or Space',len(book)+1,targets[sid(n)])
  ct=r['control_id'];test=r['test_id'];ev=r['event_id']
  aliases.extend([ct,test,ev]);labels.append((ct,name))
  rs.append([f'<div class="mono">{ct}</div><strong>{e(name)}</strong>',e(cond)+'<br><small>'+r['release']+' · '+a(r['source_or_proposal_id'])+'</small>',f'<code>{e(cmd)}</code><br><small>{ev}</small>',e(response)+'<br>'+dest(d),e(fail)+'<br>'+a('CHECK',test,'mono')])
 b=grid(['Control · in order','Enabled when','Command / event','Required proof / next','Failure / test'],[19,21,19,21,20],rs,'reg')
 more=False
 if fields:
  more=len(fields)>4 or len(fields)+len(rs)>9
  fb=table(['Field in tab order','Type and bounds','Initial value / source','Required / validate','Error sentence'],[18,24,19,18,21],fields,'fields')
  if not more:b+=fb
  else:b+=note(a('FIELD-'+str(n),'Field order and validation  →'))
 b+=f'<div class="xref">{dest(n,"Open drawing")}　 {a("INT-09","State and access")}　 {a("RULES","Pending and retry")}　 {a("CHECK","Test procedure")}</div>'
 page('ACT-'+str(n),s['title']+'  /  Actions',sid(n)+'   ·   '+s['roles']+'   /   '+s['writer'],b,'actions','Interaction register',aliases)
 if more:
  page('FIELD-'+str(n),s['title']+'  /  Fields',sid(n)+'   ·   Validate on blur and at commit unless a field specifies a stricter check. Preserve the attempted value.',fb+note(dest(n,'Return to form')+'　'+a('ACT-'+str(n),'Save and cancel behavior')+'　'+a('INT-12','Drafts, exit and recovery')),'actions','Field dictionary')
def plate(s):
 n=s['num']; phaseName=s['phase']; ctrl=s['controls']
 sect='Company' if n<11 else 'Work' if n<20 else 'Setup' if n<36 else 'Team' if n<68 else 'Business' if n<110 else 'Settings'
 if n in (2,15,17,18,46,66,67):sect='Inbox'
 flags='Example · Offline' if n==23 else 'Forma Studio' if n<20 or n>=40 else 'RunOrgs'
 details=''.join(f'<div class="detail"><span>{e(x)}</span><b>{e(y)}</b></div>' for x,y in s['rows'])
 buttons=''.join(a(cid(n,i),name,'op') for i,(name,*_) in enumerate(ctrl,1))
 marks=''.join(f'<div class="call">{mark(n,i,f"{i:02}")}<div><b>{e(c[0])}</b>　{e(c[3])}</div></div>' for i,c in enumerate(ctrl,1))
 b=f"""<div class="twocol annotated"><figure aria-label="Proposed {e(s['title'])} view. Values followed by the ordered action strip."><div class="chrome">{e(flags)}　 /　{e(sect)}<span>{e(phaseName)}</span></div><div class="panel"><h3>{e(s['title'])}</h3><p>{e(s['copy'])}</p>{details}<div class="buttons">{buttons}</div></div></figure>
 <div class="annotations"><div class="sub">Revealed in order　/　visible response</div>{marks}</div></div>"""
 b+=f"""<div class="trip"><div><b>Entry · {e(s['roles'])}</b>{e(s['entry'])}</div><div><b>First focus</b>{e(s['focus'])}</div><div><b>Back and exit</b>{e(s['exit'])}</div></div>"""
 b+=note('<b>Help</b>　'+linktext(s['help'])+'　'+a('ACT-'+str(n),'Controls and tests  →'))
 for h,z in s.get('extra',[]):b+='<div class="ex"><b>'+e(h)+'</b>　'+linktext(z)+'</div>'
 page(sid(n),s['title'],s['route']+'    /    '+s['purpose'],b,'plate',phaseName+'   /   Proposed')
def workflow(f):
 rows=[]; path=[]
 for i,(actor,n,k,visible,change,recovery) in enumerate(f['steps'],1):
  c=S[n]['controls'][k-1]; d=c[5]
  rows.append([f'{i:02}<br>{e(actor)}',dest(n)+'　'+ref(cid(n,k))+'<br><b>'+e(c[0])+'</b>',linktext(visible),linktext(change),dest(d)+'<br>'+phase(n,k,c),linktext(recovery)])
  path.append(sid(n))
 b=grid(['Step / actor','Surface · activate','What appears','Background change','Next¹','Alternate or recovery'],[10,18,20,22,10,20],rows,'flow')
 ix=next((j for j,step in enumerate(f['steps'],1) if S[step[1]]['controls'][step[2]-1][-1]),len(f['steps']))
 _,rn,ri,resp,_,rec=f['steps'][ix-1]
 rc=S[rn]['controls'][ri-1]
 b+=fork(fid(f['num']),'Step %02d   /   '%ix+sid(rn),rc[0],resp,rec)
 b+=f'<div class="xref">¹ Immediate destination. For a new context, follow the next linked screen. Keyboard · Tab to the label, Enter to activate, Esc to return.　{a("INT-12","Preserve changes")}</div>'
 page(fid(f['num']),f['title'],f['goal'],b,'journey','Proposed workflow')
def menu():
 # Keep a common contract for all menu placements including local OS actions.
 acts=interaction.actions
 for start in range(0,len(acts),8):
  rows=[];aliases=[];pg=len(book)+1
  for i,g in enumerate(acts[start:start+8],start+1):
   c=g['command']; d=g['target'];ph=max([g['phase'],S[d]['phase'] if d else 'R1'],key=order.index)
   r=register_item(0,i,g['parent'],ph,g['label'],g['condition'],c,g['response'],g['failure'],d,not c.startswith(('read.','local.')),g['parent'],g['keys'],pg,targets.get('SCR-000',pg))
   aliases.extend([r['control_id'],r['test_id'],r['event_id']])
   rows.append([e(g['parent'])+'<br><small>'+r['control_id']+'</small>',f'<b>{e(g["label"])}</b><br>{e(g["keys"])}',e(g['condition'])+'<br><small>'+ph+' · '+a(r['retry_safety'])+'</small>',f'<code>{e(c)}</code><br>'+linktext(g['response']),e(g['failure'])+'<br>'+(dest(d) if d else 'In context')+'　'+a('CHECK',r['test_id'],'mono')])
  page('MENU-'+str(start//8+1),'Shared commands  /  %03d–%03d'%(start+1,start+len(rows)),'SCR-000    /    Menu order runs down the register. Group numbers mark dividers. Keep native platform labels and the current selection.',
       grid(['Menu · group','Label · shortcut','Visibility and scope','Command · success','Recovery · next · test'],[19,18,20,22,21],rows,'reg')+note(a('INT-14','Platform rules')+'　'+a('INT-15','Command aliases')+'　'+a('RULES','Events and retries')+'　'+a('MENU-1','First group')),'actions','Menu register',aliases+(['SCR-000'] if start==0 else []))
