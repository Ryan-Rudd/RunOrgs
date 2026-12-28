import { useState, type ReactNode } from 'react'
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock3,
  FolderOpen,
  LockKeyhole,
  MessageSquare,
  Monitor,
  Plug,
  Plus,
} from 'lucide-react'
import { log, status, uid, type Item, type Org } from '../model'
import { close, edit, go, message, open, toast, useOrg } from '../store'
import { Avatar, Dialog, OrgIcon, PageView } from '../ui'
import { active, Choices, Identity, list, OwnerPicker, personName, Tabs } from './common'
import { OrgChart } from './Directory'
import { live, useRuntimeConnected } from '../runtime/client'
import { canLink, refs } from '../business/project'
import { RuntimeUsage } from './RuntimeModel'

export function Objective({ id }: { id?: string }) {
  const org = useOrg()
  const item = org.objectives.find((x) => x.id === id)
  const [draft, change] = useState<Item>(
    () =>
      item || {
        id: uid(),
        name: '',
        employeeId: active(org)[0]?.id,
        data: { status: 'Active', priority: 'Normal' },
      },
  )
  const data = draft.data ?? {}
  const choices = org.objectives.filter((i) => canLink(org.objectives, draft.id, i.id))
  const changeData = (key: string, value: string | string[]) =>
    change({ ...draft, data: { ...data, [key]: value } })
  const needsSource =
    data.actual !== undefined &&
    data.actual !== '' &&
    (!String(data.source || '').trim() || !String(data.metric || '').trim())
  return (
    <Dialog title={item ? 'Objective details' : 'Add objective'} width={550}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!draft.name.trim() || needsSource) return
          edit((o) => {
            const objective = { ...draft, name: draft.name.trim(), at: Date.now() }
            if (
              data.actual !== undefined &&
              data.actual !== '' &&
              (data.actual !== item?.data?.actual || data.source !== item?.data?.source)
            ) {
              objective.versions = [
                ...(objective.versions || []),
                { at: Date.now(), text: 'Owner · ' + data.metric + ' ' + data.actual + ' · ' + data.source },
              ]
            }
            const index = o.objectives.findIndex((t) => t.id === draft.id)
            if (index >= 0) o.objectives[index] = objective
            else o.objectives.push(objective)
            if (o.objective === item?.name || !o.objective) o.objective = objective.name
            log(
              o,
              (item ? 'Updated objective · ' : 'Added objective · ') + objective.name,
              'Objective',
              draft.employeeId,
              draft.id,
            )
          })
          close()
          toast(item ? 'Objective updated.' : 'Objective created.')
        }}
      >
        <label className="field">
          Title
          <input required value={draft.name} onChange={(e) => change({ ...draft, name: e.target.value })} />
        </label>
        <label className="field">
          Description
          <textarea
            rows={3}
            value={draft.text ?? ''}
            placeholder="Describe the outcome and success criteria"
            onChange={(e) => change({ ...draft, text: e.target.value })}
          />
        </label>
        <div className="pe-pair">
          <OwnerPicker org={org} value={draft.employeeId} set={(employeeId) => change({ ...draft, employeeId })} />
          <label className="field">
            Deadline
            <input
              type="date"
              value={String(data.deadline || '')}
              onChange={(e) => change({ ...draft, data: { ...data, deadline: e.target.value } })}
            />
          </label>
          <label className="field">
            Priority
            <select
              value={String(data.priority || 'Normal')}
              onChange={(e) => change({ ...draft, data: { ...data, priority: e.target.value } })}
            >
              <option>High</option>
              <option>Normal</option>
              <option>Low</option>
            </select>
          </label>
          <label className="field">
            Status
            <select
              value={String(data.status || 'Active')}
              onChange={(e) => change({ ...draft, data: { ...data, status: e.target.value } })}
            >
              <option>Proposed</option>
              <option>Approved</option>
              <option>At risk</option>
              <option>Blocked</option>
              <option>Cancelled</option>
              <option>Planned</option>
              <option>Active</option>
              <option>Paused</option>
              <option>Complete</option>
            </select>
          </label>
        </div>
        <div className="pe-pair">
          <label className="field">
            Level
            <select
              value={String(data.level || (data.founder ? 'Milestone' : 'Project'))}
              onChange={(e) => changeData('level', e.target.value)}
            >
              {[
                'Mission',
                'Strategy',
                'Annual',
                'Quarterly',
                'Monthly',
                'Department',
                'Employee',
                'Project',
                'Milestone',
                'Experiment',
                'Performance indicator',
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Parent
            <select
              value={draft.parentId || ''}
              onChange={(e) => change({ ...draft, parentId: e.target.value || undefined })}
            >
              <option value="">Top level</option>
              {choices.map((i) => (
                <option value={i.id} key={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <details open={needsSource || undefined}>
          <summary>Measurement, scope and dependencies</summary>
          <div className="stack">
            <div className="pe-pair">
              {Object.entries({
                metric: 'Measure',
                baseline: 'Baseline',
                target: 'Target',
                actual: 'Observed value',
                source: 'Measurement source',
                budget: 'Planned budget',
                department: 'Department',
                labels: 'Labels',
              }).map(([key, label]) => (
                <label key={key} className="field">
                  {label}
                  <input
                    type={['baseline', 'target', 'actual', 'budget'].includes(key) ? 'number' : 'text'}
                    min={key === 'budget' ? 0 : undefined}
                    step="any"
                    value={String(data[key] ?? '')}
                    onChange={(e) => changeData(key, e.target.value)}
                  />
                </label>
              ))}
            </div>
            {needsSource && <p className="muted">Enter a measure and a source for this observation.</p>}
            {Object.entries({
              criteria: 'Acceptance criteria',
              assumptions: 'Assumptions',
              risks: 'Risks and blockers',
            }).map(([key, label]) => (
              <label key={key} className="field">
                {label}
                <textarea
                  rows={2}
                  value={String(data[key] ?? '')}
                  onChange={(e) => changeData(key, e.target.value)}
                />
              </label>
            ))}
            <Choices
              label="Requires"
              items={choices.filter((i) => i.id !== draft.parentId)}
              value={refs(data.requires)}
              set={(ids) => changeData('requires', ids)}
            />
            {draft.versions
              ?.slice(-5)
              .reverse()
              .map((v, i) => (
                <small key={i}>
                  {new Date(v.at).toLocaleDateString()} · {v.text}
                </small>
              ))}
          </div>
        </details>
        <Choices
          label="Related work"
          items={org.tasks.map((t) => ({ id: t.id, name: t.title }))}
          value={data.tasks}
          set={(tasks) => change({ ...draft, data: { ...data, tasks } })}
        />
        <Choices
          label="Relevant files"
          items={org.files.filter((f) => !f.trashed && f.type !== 'folder')}
          value={data.files}
          set={(files) => change({ ...draft, data: { ...data, files } })}
        />
        <div className="dialog-actions">
          <button type="submit" className="primary" disabled={!draft.name.trim() || needsSource}>
            {item ? 'Save changes' : 'Add objective'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function Priorities({ org, items }: { org: Org; items: Item[] }) {
  return !items.length ? (
    <p className="pe-hint">No objectives here yet.</p>
  ) : (
    items.map((item) => {
      const e = org.employees.find((p) => p.id === item.employeeId)
      const data = item.data
      const count = list(data?.tasks).length
      return (
        <button className="pe-line" key={item.id} onClick={() => open('objective', item.id)}>
          {data?.status === 'Complete' ? <CheckCircle2 /> : <Circle />}
          <span className="grow pe-copy">
            <span>{item.name}</span>
            <small>
              {[
                data?.status,
                data?.priority && data.priority + ' priority',
                data?.deadline,
                count ? count + (count === 1 ? ' task' : ' tasks') : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </span>
          {e && <Avatar person={e} size={22} />}
          <span className="muted truncate pe-label">{e?.name || 'Owner'}</span>
          <ChevronRight size={14} />
        </button>
      )
    })
  )
}

function LinkedResources({ org }: { org: Org }) {
  return (
    <>
      <button className="pe-line" onClick={() => go('Computers')}>
        <Monitor />
        <span className="grow">Computers</span>
        {
          org.computers.filter(
            (c) =>
              c.status !== 'Terminated' &&
              (!live(org) || org.employees.some((e) => e.id === c.employeeId && !e.archived)),
          ).length
        }{' '}
        {live(org) ? 'assigned' : 'available'}
        <ChevronRight />
      </button>
      <button className="pe-line" onClick={() => go('Files')}>
        <FolderOpen />
        <span className="grow">Company files</span>
        {org.files.filter((f) => !f.trashed && f.type !== 'folder').length} files
        <ChevronRight />
      </button>
      <button className="pe-line" onClick={() => go('Integrations')}>
        <Plug />
        <span className="grow">Integrations</span>
        {org.integrations.length} configured
        <ChevronRight />
      </button>
      <button className="pe-line" onClick={() => go('Governance')}>
        <LockKeyhole />
        <span className="grow">Operating policy</span>
        {org.autonomy}
        <ChevronRight />
      </button>
      {live(org) ? (
        <RuntimeUsage orgId={org.id} />
      ) : (
        <p className="pe-hint">
          Demo activity uses local resources. No paid compute or business expenditure is incurred.
        </p>
      )}
    </>
  )
}

function Section({
  title,
  children,
  expanded = false,
}: {
  title: string
  children: ReactNode
  expanded?: boolean
}) {
  return (
    <details className="pe-section" open={expanded}>
      <summary>
        <ChevronRight size={15} />
        {title}
      </summary>
      {children}
    </details>
  )
}

function Briefing({ org, choose }: { org: Org; choose: (s: string) => void }) {
  const team = active(org)
  const working = team.filter((e) => status(org, e) === 'Working')
  const pending = org.approvals.filter((a) => a.status === 'Pending')
  const priorities = org.objectives.filter((x) => (x.data?.status || 'Active') === 'Active')
  const finished = org.tasks.filter((t) => t.status === 'Complete')
  const review = live(org) ? org.tasks.filter((t) => t.status === 'Needs review') : []
  if (live(org)) finished.reverse()
  const scheduled = live(org) ? [] : team.filter((e) => e.profile?.reporting || e.profile?.recurring)
  const queued = org.tasks.filter((t) => t.status === 'Queued' || t.data?.schedule)
  const sheet = live(org) ? undefined : org.files.find((f) => !f.trashed && f.sheets?.Prospects)?.sheets
  const goal = priorities[0]?.name || org.objective
  return (
    <div className="pe-brief">
      <p className="pe-summary">
        {goal ? (
          <>Current focus · {goal.replace(/[.!]+$/, '')}. </>
        ) : (
          'Add an objective to set the direction for your team. '
        )}
        {sheet?.Prospects?.length && sheet['Outreach Drafts']?.length ? (
          <>
            Your team has identified {sheet.Prospects.length - 1} prospects and prepared{' '}
            {sheet['Outreach Drafts'].length - 1} outreach drafts.
          </>
        ) : pending.length > 0 ? (
          <>You have {pending.length === 1 ? 'one request' : pending.length + ' requests'} to review.</>
        ) : (
          org.description
        )}
      </p>
      <div className="pe-stats">
        <button onClick={() => go('Employees')}>
          {team.length} {team.length === 1 ? 'employee' : 'employees'}
        </button>
        <button onClick={() => go('Computers')}>{working.length} working</button>
        <button onClick={() => go('Approvals')}>
          {pending.length} {pending.length === 1 ? 'approval' : 'approvals'}
        </button>
        <button onClick={() => choose('Objectives')}>
          {priorities.length} active {priorities.length === 1 ? 'objective' : 'objectives'}
        </button>
      </div>
      <div className="pe-heading">
        <h3>Current priorities</h3>
        <button className="btn" onClick={() => open('objective')}>
          <Plus />
          Add objective
        </button>
      </div>
      <Priorities org={org} items={priorities.slice(0, 3)} />
      {priorities.length > 3 && (
        <button className="pe-more" onClick={() => choose('Objectives')}>
          All objectives
          <ChevronRight />
        </button>
      )}
      <Section title="Items requiring attention" expanded={!!pending.length || !!review.length}>
        {!pending.length && !review.length && <p className="pe-hint">You're all caught up.</p>}
        {review.map((t) => (
          <button key={t.id} className="pe-line" onClick={() => open('task', t.id)}>
            <Clock3 color="var(--warning)" />
            <span className="grow">{t.title}</span>
            <span className="muted pe-label truncate">Needs review · {personName(org, t.employeeId)}</span>
            <ChevronRight />
          </button>
        ))}
        {pending.map((a) => (
          <button key={a.id} className="pe-line" onClick={() => open('approval', a.id)}>
            <Clock3 color="var(--warning)" />
            <span className="grow">{a.title}</span>
            <span className="muted pe-label truncate">{personName(org, a.employeeId)}</span>
            <ChevronRight />
          </button>
        ))}
      </Section>
      <Section title="Recent accomplishments">
        {!finished.length && <p className="pe-hint">Completed tasks will appear here.</p>}
        {finished.slice(0, 6).map((t) => (
          <button key={t.id} className="pe-line" onClick={() => open('task', t.id)}>
            <CheckCircle2 />
            <span className="grow">{t.title}</span>
            <span className="muted pe-label truncate">{personName(org, t.employeeId)}</span>
          </button>
        ))}
      </Section>
      <Section title="Executive leadership">
        {team
          .filter((e) => !e.managerId || /^(chief|head of|director|c.o\b)/i.test(e.role))
          .map((e) => (
            <button key={e.id} className="pe-line" onClick={() => open('employee', e.id)}>
              <Identity org={org} person={e} />
              <ChevronRight />
            </button>
          ))}
        {!team.length && (
          <button className="btn" onClick={() => open('appoint')}>
            Appoint employee
          </button>
        )}
      </Section>
      <Section title="Resource usage">
        <LinkedResources org={org} />
      </Section>
      <Section title={live(org) ? 'Queued work' : 'Upcoming scheduled work'}>
        {!scheduled.length && !queued.length && (
          <p className="pe-hint">{live(org) ? 'No queued tasks.' : 'No upcoming scheduled work.'}</p>
        )}
        {live(org) && (
          <button className="btn" onClick={() => open('settings', undefined, 'Execution')}>
            Manage recurring work
          </button>
        )}
        {scheduled.map((e) => (
          <button key={e.id} className="pe-line" onClick={() => open('employee', e.id, 'Schedule')}>
            <span className="grow">{e.name}</span>
            {[e.profile?.reporting, e.profile?.recurring].filter(Boolean).join(' · ')}
          </button>
        ))}
        {queued.map((t) => (
          <button key={t.id} className="pe-line" onClick={() => open('task', t.id)}>
            {t.title}
          </button>
        ))}
      </Section>
    </div>
  )
}

export function Overview() {
  const org = useOrg()
  const connected = useRuntimeConnected()
  const offline = live(org) && !connected
  const [tab, choose] = useState('Briefing')
  const team = active(org)
  const lead =
    team.find((e) => /^(chief executive officer|ceo)$/i.test(e.role)) || team.find((e) => !e.managerId) || team[0]
  return (
    <PageView
      title={
        <span className="pe-org-title">
          <OrgIcon org={org} size={30} />
          {org.name}
          <small>
            <span className="ro-dot" data-state={org.paused ? 'Paused' : offline ? 'Offline' : 'Working'} />
            {org.paused ? 'Paused' : offline ? 'Disconnected' : live(org) ? 'Connected' : 'Operating'}
          </small>
        </span>
      }
      actions={
        lead ? (
          <button className="primary" onClick={() => message(lead.id)}>
            <MessageSquare />
            Message {/^(chief executive officer|ceo)$/i.test(lead.role) ? 'CEO' : lead.name.split(' ')[0]}
          </button>
        ) : (
          <button className="primary" onClick={() => open('appoint')}>
            Appoint employee
          </button>
        )
      }
    >
      <Tabs options={['Briefing', 'Objectives', 'Organization', 'Resources']} current={tab} choose={choose} />
      {tab === 'Briefing' ? (
        <Briefing org={org} choose={choose} />
      ) : tab === 'Resources' ? (
        <LinkedResources org={org} />
      ) : tab === 'Organization' ? (
        <OrgChart />
      ) : (
        <>
          <div className="pe-heading">
            <h3>All objectives</h3>
            <button className="btn" onClick={() => open('objective')}>
              <Plus />
              Add objective
            </button>
          </div>
          <Priorities org={org} items={org.objectives} />
        </>
      )}
    </PageView>
  )
}
