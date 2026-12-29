import React,{useContext} from 'react'
import {Action,Area,BusinessContext,Day,date,versionOf} from './BusinessActions'

export function ProjectWork({record:r,open}) {
  const {org,go}=useContext(BusinessContext)
  const group=org.records.filter(p=>p.kind==='project'&&p.orderId===r.orderId)
  const root=group[0]
  const dependency=group.find(p=>p.id===r.dependsOn)
  const jobs=(r.assignments || []).map(id=>org.jobs.find(j=>j.id===id)).filter(Boolean)
  const employeeChoices=org.employees.filter(e=>!e.archived&&!e.paused&&!e.awayUntil&&!e.modelBlocked&&e.access?.draft &&
    (e.access.leadIds===null||e.access.leadIds.includes(r.leadId)))
  const base={command:'projectAction',record:r}
  const unsigned=group.filter(p=>!p.signedAt)
  const active=jobs.some(j=>['queued','running','stopping'].includes(j.status)||j.journal?.pending)
  const editable=!r.signedAt&&!r.closedAt&&!r.amendment
  return <>
    <p>{r.company} · {r.owner} · Due {date(r.due)}</p>
    {r.notes && <p>{r.notes}</p>}
    {r.internalScope && <p>Internal scope · {r.internalScope}</p>}
    {dependency && <small>Depends on {dependency.title} · {dependency.signedAt?'Signed off':'Awaiting sign-off'}</small>}
    {!!jobs.length && <div className="biz-actions">{jobs.map(j=><button key={j.id} onClick={()=>go('task',j.id)}>
      {org.employees.find(e=>e.id===j.employeeId)?.name || 'Assignment'} · {j.status}
    </button>)}</div>}
    {r.amendment && <div className="notice stack">
      <strong>Internal change awaiting review</strong>
      <p>Current · {r.internalScope || r.title}</p>
      <p>Proposed · {r.amendment.scope}</p>
      <p>Reason · {r.amendment.reason}</p>
      <div className="row">{['accept','decline'].map(action=><Action {...base} key={action}
        label={action==='accept'?'Approve change':'Decline change'} action={action} extra={{amendmentId:r.amendment.id}}>
        <p>{r.amendment.scope}</p>
        <p>{action==='accept'?'Return this milestone to Planned with the revised internal scope.':'Keep the previous plan.'} Customer terms and billing stay unchanged.</p>
      </Action>)}</div>
    </div>}
    {r.signedAt && <p className="notice">Owner recorded sign-off for v{r.signedVersion} · {r.evidence} · {date(r.signedAt)}</p>}
    <div className="biz-actions">
      {editable && <button onClick={()=>open('project',r)}>Edit milestone</button>}
      {editable && r.status!=='Complete' && !org.sample && (org.settings?.verifiedAt ?
        <Action {...base} action="assign" label="Assign work" confirm="Assign draft">
          <label className="field">Employee<select name="employeeId" defaultValue="" required>
            <option value="">Choose an employee</option>
            {employeeChoices.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
          </select></label>
          {!employeeChoices.length && <p>Review this customer’s access in Team before assigning.</p>}
          <Area name="instruction" label="Instructions" limit={4000}/>
          <small>Only your instructions go to the employee for a written reply. No automatic sign-off or customer delivery.</small>
        </Action>:<button onClick={()=>go('connect')}>Connect to assign work</button>)}
      {editable && <Action {...base} action="time" label="Log time" confirm="Save time">
        <label className="field">Contributor<input name="contributor" required defaultValue={r.owner} maxLength={120}/></label>
        <Day name="date" label="Work date (UTC)" max={new Date().toISOString().slice(0,10)}/>
        <div className="biz-two">
          <label className="field">Start (UTC)<input name="start" required type="time"/></label>
          <label className="field">End (UTC)<input name="end" required type="time"/></label>
        </div>
        <Area label="Work summary" name="note"/>
        <small>Use a single UTC day. Time stays on the project and creates no billing.</small>
      </Action>}
      {editable && !active && <Action {...base} action="amend" label="Request amendment" confirm="Save for review">
        <p>Current plan · {r.internalScope||r.title}</p>
        <Area name="scope" label="Revised internal scope" limit={1000}/>
        <Area name="reason" label="Reason for change"/>
        <small>This change is for internal review. Price and accepted terms stay locked.</small>
      </Action>}
      {editable && !active && r.status==='Complete' && <Action {...base} action="sign" label="Record sign-off">
        <p>{r.internalScope||r.title} · {r.notes}</p>
        <Area name="evidence" label="Delivery and acceptance reference"/>
        <label><input type="checkbox" required/> I verified the deliverable and sign-off for this version.</label>
        <small>Locks this milestone. RunOrgs does not verify the customer’s identity.</small>
      </Action>}
      <button onClick={()=>go('quote',r.quoteId)}>Accepted scope</button>
    </div>
    {active && <small>Resolve the linked work before changing scope or recording sign-off.</small>}
    {r.times?.length>0 && <details><summary>Time · {r.times.reduce((s,t)=>s+t.minutes,0)} minutes</summary>
      {r.times.map(t=><p key={t.id}>{date(t.start)} · {t.start.slice(11,16)}–{t.end.slice(11,16)} UTC · {t.person} · {t.note}</p>)}
    </details>}
    {r.amendments?.length>0 && <details><summary>Amendments</summary>
      {r.amendments.map(m=><p key={m.id}>{date(m.decidedAt)} · {m.accepted?'Approved':'Declined'} · {m.scope} · {m.reason}</p>)}
    </details>}
    {root===r && !r.closedAt && <div className="between">
      <small>{group.length-unsigned.length} of {group.length} milestones signed</small>
      <div className="biz-actions"><button onClick={()=>open('project',{orderId:r.orderId,company:r.company,addTo:r.id})}>Add milestone</button>
        {!unsigned.length && <Action {...base} action="close" label="Close project" extra={{milestones:group.map(versionOf)}}>
          {group.map(p=><p key={p.id}>{p.title} · {p.evidence}</p>)}
          <p>Close and lock these milestones. No billing or customer message.</p>
        </Action>}
      </div>
    </div>}
    {root!==r && <button className="text-link" onClick={()=>go('modules','projects',{recordId:root.id})}>View project · {root.title}</button>}
  </>
}
