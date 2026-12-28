import { useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  Folders,
  LayoutGrid,
  Wallet,
  Workflow,
  Compass,
  Users,
  Archive,
  ClipboardList,
  Clock3,
  FileText,
  GitPullRequest,
  Plus,
  Search,
  CheckCircle2,
  ChevronRight,
} from 'lucide-react'
import { PageView, Dialog, Avatar } from '../ui'
import { edit, open, go, switchOrg, useOrg, useApp, toast, saveText } from '../store'
import { type Item, log, uid } from '../model'
import { live, runtimeCall, useLiveJobs, type LiveJob } from '../runtime/client'
import { displayText } from '../runtime/presentation'
import { areas, type Area, openBusiness } from './navigate'
import { metric, briefing, deadline, ancestors, refs, advisory, graph, matches, type Step } from './project'
import { Founder } from './founder'
import { Finance } from './finance'
import { Automation } from './automation'
import { ProjectViews } from './ProjectViews'
import { Ask } from './Ask'
import { Apps } from './apps'
import './business.css'

const labels = {
  today: 'Today',
  projects: 'Projects',
  apps: 'Apps',
  finance: 'Finance',
  automation: 'Automation',
  founder: 'Founder',
  review: 'Board',
  records: 'Records',
}
const icons = {
  today: CalendarDays,
  projects: Folders,
  apps: LayoutGrid,
  finance: Wallet,
  automation: Workflow,
  founder: Compass,
  review: Users,
  records: Archive,
}
const hints = {
  today: 'Decisions, deadlines and recent work',
  projects: 'Set objectives and assign work',
  apps: 'Manage customers and business data',
  finance: 'Track revenue, expenses and budgets',
  automation: 'Turn recurring tasks into workflows',
  founder: 'Review your plan and next steps',
  review: 'Ask employees for independent advice',
  records: 'Search company history and sources',
}
const views = {
  today: Today,
  projects: Projects,
  apps: Apps,
  finance: Finance,
  automation: Automation,
  founder: Founder,
  review: Board,
  records: Records,
}
export function Business() {
  const o = useOrg()
  const area = areas.find((x) => x === o.settings.businessView) || 'today'
  const View = views[area]
  return (
    <PageView
      title="Business"
      actions={
        <button className="btn row" onClick={() => open('assign')}>
          <Plus size={15} />
          Assign task
        </button>
      }
    >
      <nav aria-label="Business" className="biz-nav">
        {areas.map((key) => {
          const Icon = icons[key]
          return (
            <button
              key={key}
              title={hints[key]}
              aria-current={area === key ? 'page' : undefined}
              onClick={() => openBusiness(key)}
            >
              <Icon aria-hidden="true" size={16} />
              {labels[key]}
            </button>
          )
        })}
      </nav>
      <View />
    </PageView>
  )
}
function Today() {
  const o = useOrg(),
    orgs = useApp((s) => s.ws.orgs)
  const [all, showAll] = useState(false)
  const list = all ? orgs : [o],
    now = Date.now(),
    pending = list
      .flatMap((org) => briefing(org, now).map((item) => ({ ...item, org })))
      .sort((a, b) => a.priority - b.priority)
  const active = list.flatMap((org) =>
    org.tasks.filter((t) => t.status === 'Working' || t.status === 'Queued').map((t) => ({ org, t })),
  )
  const finished = list.flatMap((org) =>
    org.tasks
      .filter((t) => t.status === 'Complete' && Number(t.data?.updated || t.at) > now - 86400000)
      .map((t) => ({ org, t })),
  )
  const failures = list.flatMap((org) =>
    (org.automation?.runs || [])
      .filter((r) => ['Failed', 'Dead letter'].includes(r.status))
      .map((r) => ({ org, r })),
  )
  const [count, more] = useState(6)
  const change = (id: string) => {
    if (id !== o.id) {
      switchOrg(id)
      openBusiness('today')
    }
  }
  return (
    <section className="biz-page">
      <header>
        <div>
          <small>
            {new Date(now).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
          </small>
          <h2>{all ? 'Across ' + orgs.length + ' companies' : o.name}</h2>
        </div>
        {orgs.length > 1 && (
          <button className="btn" onClick={() => showAll(!all)}>
            {all ? 'This company' : 'All companies'}
          </button>
        )}
      </header>
      <div className="biz-counts">
        {[
          [pending.length, 'Need attention'],
          [active.length, 'In progress'],
          [finished.length, 'Completed in 24h'],
        ].map(([n, label]) => (
          <div key={label} data-empty={!n}>
            <strong>{n}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="biz-columns">
        <div>
          <h3>Needs your attention</h3>
          {!pending.length && !failures.length && (
            <p className="biz-quiet">
              <CheckCircle2 size={17} />
              No pending decisions or overdue items.
            </p>
          )}
          {pending.slice(0, count).map((a) => (
            <button
              className="biz-item"
              key={a.org.id + a.id}
              onClick={() => {
                change(a.org.id)
                open(a.type, a.id)
              }}
            >
              <Clock3 size={15} />
              <span>
                {displayText(a.name)}
                <small>
                  {all ? a.org.name + ' · ' : ''}
                  {a.reason}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
          {pending.length > count && (
            <button className="btn" onClick={() => more(count + 12)}>
              Show more
            </button>
          )}
          {failures.slice(0, 3).map(({ org, r }) => (
            <button
              className="biz-item"
              key={org.id + r.id}
              onClick={() => {
                change(org.id)
                openBusiness('automation')
              }}
            >
              <span>
                {org.name} · {r.kind} {r.status.toLowerCase()}
                <small>{new Date(r.at).toLocaleString()}</small>
              </span>
              <ArrowRight size={14} />
            </button>
          ))}
          <h3>Recent work</h3>
          {![...active, ...finished].length && <p className="muted">Assignments appear here as work starts.</p>}
          {[...active, ...finished]
            .sort((a, b) => Number(b.t.data?.updated || b.t.at) - Number(a.t.data?.updated || a.t.at))
            .slice(0, 6)
            .map(({ org, t }) => {
              const e = org.employees.find((x) => x.id === t.employeeId)
              return (
                <button
                  key={org.id + t.id}
                  className="biz-item"
                  onClick={() => {
                    change(org.id)
                    open('task', t.id)
                  }}
                >
                  {e && <Avatar person={e} size={24} />}
                  <span>
                    {displayText(t.title)}
                    <small>{[all && org.name, e?.name, t.status].filter(Boolean).join(' · ')}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              )
            })}
        </div>
        <aside>
          <h3>Company goal</h3>
          <p className="muted">{o.objective || 'Set a measurable goal to guide the team.'}</p>
          {(
            [
              ['projects', 'Review objectives'],
              ['founder', o.founder ? 'Check assumptions' : 'Build a founder plan'],
              ['review', 'Ask the board'],
              ['records', 'Find supporting records'],
            ] as [Area, string][]
          ).map(([area, label]) => (
            <button className="biz-item" key={area} onClick={() => openBusiness(area)}>
              <span>{label}</span>
              <ArrowRight size={14} />
            </button>
          ))}
          <h3>Operations</h3>
          <div className="row">
            <button className="btn" onClick={() => go('Computers')}>
              Computers
            </button>
            <button className="btn" onClick={() => go('Governance')}>
              Controls
            </button>
          </div>
        </aside>
      </div>
    </section>
  )
}
function Projects() {
  const o = useOrg(),
    jobs = useLiveJobs(o.id)
  const [query, search] = useState(''),
    [selected, select] = useState(''),
    [timeline, sort] = useState(false)
  const [compose, plan] = useState<Step[]>()
  const [view, show] = useState('List')
  const current = o.objectives.find((x) => x.id === selected) ?? o.objectives[0]
  const items = o.objectives.filter((x) =>
    [x.name, x.data?.labels, x.data?.status, x.data?.department]
      .join(' ')
      .toLowerCase()
      .includes(query.toLowerCase()),
  )
  if (timeline) items.sort((a, b) => (deadline(a) ?? Infinity) - (deadline(b) ?? Infinity))
  else {
    const order = o.objectives.map((x) => x.id)
    const path = (x: Item) =>
      [...ancestors(o.objectives, x)]
        .reverse()
        .map((id) => String(order.indexOf(id)).padStart(8, '0'))
        .join('.')
    items.sort((a, b) => path(a).localeCompare(path(b)))
  }
  return (
    <section className="biz-page">
      <header>
        <h2>Projects & objectives</h2>
        <div className="row">
          <select aria-label="Project view" value={view} onChange={(e) => show(e.target.value)}>
            {['List', 'Board', 'Calendar', 'Dependencies', 'Deliverables', 'Activity'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button className="btn row" onClick={() => open('objective')}>
            <Plus size={14} />
            Add objective
          </button>
        </div>
      </header>
      {view !== 'List' ? (
        <ProjectViews
          view={view}
          choose={(id) => {
            select(id)
            show('List')
          }}
        />
      ) : !current ? (
        <p className="muted">Add a project or goal, then connect assignments and evidence.</p>
      ) : (
        <div className="biz-columns biz-project">
          <aside>
            <div className="row">
              <input
                className="grow"
                type="search"
                aria-label="Find objectives"
                placeholder="Find objectives"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <button className="btn" onClick={() => sort(!timeline)}>
                {timeline ? 'Hierarchy' : 'Timeline'}
              </button>
            </div>
            {items.map((item) => (
              <button
                key={item.id}
                className="biz-item"
                aria-current={current.id === item.id ? 'true' : undefined}
                style={{
                  paddingLeft: timeline ? 10 : 10 + Math.min(5, ancestors(o.objectives, item).size - 1) * 13,
                }}
                onClick={() => select(item.id)}
              >
                <span>
                  {item.name}
                  <small>
                    {[item.data?.status, item.data?.deadline, item.data?.level].filter(Boolean).join(' · ')}
                  </small>
                </span>
              </button>
            ))}
          </aside>
          <div>
            <Detail key={current.id} item={current} jobs={jobs} plan={plan} />
          </div>
        </div>
      )}
      {compose && current && (
        <Composer item={current} initial={compose} jobs={jobs} dismiss={() => plan(undefined)} />
      )}
    </section>
  )
}
function step(employeeId: string, mode: Step['mode'] = 'analysis', after: string[] = [], text = ''): Step {
  return { id: uid(), employeeId, mode, title: '', text, after }
}
function Detail({ item, jobs, plan }: { item: Item; jobs: LiveJob[]; plan: (s: Step[]) => void }) {
  const o = useOrg(),
    d = item.data || {}
  const e = o.employees.find((a) => a.id === item.employeeId)
  const tasks = o.tasks.filter((t) => t.data?.projectId === item.id || refs(d.tasks).includes(t.id))
  const [logging, setLogging] = useState(false)
  const [comment, write] = useState(''),
    [decision, setDecision] = useState('Note'),
    [target, choose] = useState('')
  const missing = refs(d.requires).filter(
    (id) => !o.objectives.some((x) => x.id === id && x.data?.status === 'Complete'),
  )
  const canRun =
    live(o) &&
    !o.paused &&
    !missing.length &&
    !['Cancelled', 'Paused', 'Complete', 'Blocked'].includes(String(d.status))
  return (
    <>
      <header>
        <h2>{item.name}</h2>
        <button className="btn" onClick={() => open('objective', item.id)}>
          Edit
        </button>
      </header>
      <p className="muted">
        {[e?.name, d.department, d.priority && d.priority + ' priority', d.deadline].filter(Boolean).join(' · ')}
      </p>
      {item.text && <p>{item.text}</p>}
      <p className="biz-quiet">{metric(item)}</p>
      {['criteria', 'assumptions', 'risks', 'budget'].map(
        (k) =>
          d[k] && (
            <p key={k}>
              <strong>{k === 'budget' ? 'Planned budget' : k[0].toUpperCase() + k.slice(1)} </strong>
              {d[k]}
            </p>
          ),
      )}
      {missing.map((id) => (
        <button className="biz-item" key={id} onClick={() => open('objective', id)}>
          Waiting on {o.objectives.find((x) => x.id === id)?.name || 'missing dependency'}
        </button>
      ))}
      <h3>Assignments</h3>
      {tasks.map((t) => {
        const j = jobs.find((j) => j.id === t.id)
        const emp = o.employees.find((a) => a.id === t.employeeId)
        return (
          <div key={t.id}>
            <button className="biz-item" onClick={() => open('task', t.id)}>
              <ClipboardList size={15} />
              <span>
                {displayText(t.title)}
                <small>
                  {emp?.name} · {t.status}
                  {t.dependencies?.length
                    ? ' · After ' +
                      t.dependencies
                        .map((x) => {
                          const owner = o.tasks.find((i) => i.id === x)?.employeeId
                          return o.employees.find((person) => person.id === owner)?.name || 'prior work'
                        })
                        .join(', ')
                    : ''}
                </small>
              </span>
              <ChevronRight size={14} />
            </button>
            {j?.work && j.result && j.status === 'completed' && (
              <details>
                <summary>
                  Read submission{j.work.sources?.length ? ' · ' + j.work.sources.length + ' sources' : ''}
                </summary>
                <p className="biz-text">{displayText(j.result)}</p>
                {j.needsReview ? (
                  <div className="row">
                    <button
                      className="btn"
                      disabled={!canRun}
                      onClick={() =>
                        plan([{ ...step(t.employeeId, 'analysis', [], j.text), required: j.work?.required }])
                      }
                    >
                      Revise brief
                    </button>
                    <small>Review needed. This report cannot be forwarded.</small>
                  </div>
                ) : (
                  <div className="row">
                    <button
                      disabled={!canRun}
                      className="btn"
                      onClick={() =>
                        plan([
                          step(
                            emp?.managerId || e?.id || '',
                            'review',
                            [t.id],
                            'Inspect this submission against the following criteria. Cite specific evidence and request changes where needed. ' +
                              String(d.criteria || ''),
                          ),
                        ])
                      }
                    >
                      Manager review
                    </button>
                    <button
                      disabled={!canRun}
                      className="btn"
                      onClick={() =>
                        plan([step(t.employeeId, 'revision', [t.id, ...(j.work?.after || []).slice(0, 5)])])
                      }
                    >
                      Request revision
                    </button>
                  </div>
                )}
              </details>
            )}
          </div>
        )
      })}
      <div className="row">
        <button className="primary row" disabled={!canRun} onClick={() => plan([step(e?.id || '')])}>
          <Plus size={14} />
          Plan work
        </button>
        <button
          className="btn"
          disabled={!canRun}
          onClick={() => open('assign', item.employeeId, 'project:' + item.id)}
        >
          Assign task here
        </button>
        <button className="btn" onClick={() => openBusiness('review')}>
          Board
        </button>
      </div>
      {!canRun && (
        <p className="muted">
          Planning needs an active live company and an open objective with its prerequisites complete.
        </p>
      )}
      {o.files
        .filter((f) => !f.trashed && refs(d.files).includes(f.id))
        .map((f) => (
          <button key={f.id} className="biz-item" onClick={() => open('file', f.id)}>
            <FileText size={14} />
            {f.name}
          </button>
        ))}
      <h3>
        Decision log{' '}
        <button className="btn" aria-expanded={logging} onClick={() => setLogging(!logging)}>
          {logging ? 'Close' : 'Add decision'}
        </button>
      </h3>
      {logging && (
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault()
            if (!comment.trim()) return
            edit((org) => {
              const objective = org.objectives.find((x) => x.id === item.id)!
              const entry = [decision, tasks.find((t) => t.id === target)?.title, comment.trim()]
                .filter(Boolean)
                .join(' · ')
              objective.versions = [...(objective.versions || []), { at: Date.now(), text: entry }]
              log(org, decision + ' · ' + objective.name, 'Owner', undefined, item.id)
            })
            write('')
            setLogging(false)
          }}
        >
          <div className="row">
            <select aria-label="Decision" value={decision} onChange={(e) => setDecision(e.target.value)}>
              {['Note', 'Accepted', 'Changes requested', 'Evidence required', 'Escalated', 'Rejected'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select className="grow" aria-label="Subject" value={target} onChange={(e) => choose(e.target.value)}>
              <option value="">Project</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
          <textarea
            aria-label="Decision rationale"
            rows={2}
            placeholder="Record the evidence or ask for a change"
            value={comment}
            onChange={(e) => write(e.target.value)}
            maxLength={2000}
          />
          <div>
            <button className="btn" disabled={!comment.trim()}>
              Record decision
            </button>
          </div>
        </form>
      )}
      {item.versions
        ?.slice()
        .reverse()
        .map((v, i) => (
          <div className="biz-item" key={i}>
            <span>
              {v.text}
              <small>{new Date(v.at).toLocaleString()}</small>
            </span>
          </div>
        ))}
    </>
  )
}
function Composer({
  item,
  initial,
  jobs,
  dismiss,
}: {
  item: Item
  initial: Step[]
  jobs: LiveJob[]
  dismiss: () => void
}) {
  const o = useOrg()
  const [steps, change] = useState(initial),
    [busy, wait] = useState(false),
    [error, setError] = useState('')
  const people = o.employees.filter((e) => !e.archived && !e.paused)
  const reports = jobs.filter(
    (j) => j.projectId === item.id && j.work && j.status === 'completed' && !j.needsReview && j.result,
  )
  const set = (id: string, patch: Partial<Step>) =>
    change(steps.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  return (
    <Dialog title="Plan work" width={640} onClose={dismiss}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          wait(true)
          setError('')
          try {
            await runtimeCall('enqueue', {
              orgId: o.id,
              projectId: item.id,
              deadline: deadline(item),
              work: steps.map((t) => ({ ...t, title: t.title.trim() || t.text.trim().slice(0, 85) })),
            })
            toast('Submitted ' + steps.length + ' assignments.')
            dismiss()
          } catch (e) {
            setError((e as Error).message)
          } finally {
            wait(false)
          }
        }}
      >
        <p className="muted">
          Each employee receives their brief and the selected reports in full. These are private model sessions
          without tools or other company records. Your configured model rates apply.
        </p>
        {steps.map((t, i) => {
          const previous = [...reports, ...steps.slice(0, i)]
          return (
            <fieldset key={t.id} className="stack biz-step" disabled={busy}>
              <legend>Step {i + 1}</legend>
              <div className="row">
                <select
                  className="grow"
                  required
                  aria-label="Employee"
                  value={t.employeeId}
                  onChange={(e) => set(t.id, { employeeId: e.target.value })}
                >
                  <option value="">Choose employee</option>
                  {people.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} · {e.role}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Assignment type"
                  value={t.mode}
                  onChange={(e) => set(t.id, { mode: e.target.value as Step['mode'] })}
                >
                  <option value="analysis">Analysis</option>
                  <option value="review">Review</option>
                  <option value="revision">Revision</option>
                </select>
              </div>
              <label className="field">
                Brief
                <textarea
                  required
                  rows={3}
                  maxLength={16000}
                  value={t.text}
                  onChange={(e) => set(t.id, { text: e.target.value })}
                />
              </label>
              <label className="field">
                Required wording (optional)
                <input
                  placeholder="Separate phrases with a | character"
                  value={t.required?.join('|') || ''}
                  maxLength={960}
                  onChange={(e) => set(t.id, { required: e.target.value ? e.target.value.split('|') : undefined })}
                />
              </label>
              {!!previous.length && (
                <details open={!!t.after.length}>
                  <summary>
                    {t.after.length
                      ? 'Wait for ' + t.after.length + ' reports'
                      : 'Independent · choose prerequisites'}
                  </summary>
                  {previous.map((r) => (
                    <label className="row" key={r.id}>
                      <input
                        type="checkbox"
                        checked={t.after.includes(r.id)}
                        disabled={t.after.length >= 6 && !t.after.includes(r.id)}
                        onChange={(e) =>
                          set(t.id, {
                            after: e.target.checked ? [...t.after, r.id] : t.after.filter((x) => x !== r.id),
                          })
                        }
                      />
                      {r.title || r.text.slice(0, 85) || 'Earlier step'}
                    </label>
                  ))}
                </details>
              )}
            </fieldset>
          )
        })}
        <div className="row">
          <button
            className="btn"
            type="button"
            disabled={busy || steps.length >= 12}
            onClick={() => change([...steps, step('')])}
          >
            Add step
          </button>
          {steps.length > 1 && (
            <button className="btn" type="button" disabled={busy} onClick={() => change(steps.slice(0, -1))}>
              Remove last
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={dismiss}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={
              busy ||
              !live(o) ||
              steps.some(
                (t) =>
                  !t.text.trim() ||
                  !people.some((e) => e.id === t.employeeId) ||
                  (t.mode !== 'analysis' && !t.after.length),
              )
            }
          >
            Authorize {steps.length} {steps.length === 1 ? 'assignment' : 'assignments'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
function Board() {
  const o = useOrg(),
    jobs = useLiveJobs(o.id),
    people = o.employees.filter((e) => !e.paused && !e.archived)
  const [question, ask] = useState(''),
    [reviewers, invite] = useState<string[]>([]),
    [lead, select] = useState(people.find((e) => !e.managerId)?.id || ''),
    [project, pick] = useState(o.objectives[0]?.id || ''),
    [steps, prepare] = useState<Step[]>()
  const item = o.objectives.find((g) => g.id === project)
  const eligible = people.filter((e) => e.id !== lead && reviewers.includes(e.id)).map((e) => e.id)
  const ready =
    item &&
    !['Cancelled', 'Paused', 'Complete', 'Blocked'].includes(String(item.data?.status)) &&
    refs(item.data?.requires).every((id) => o.objectives.some((x) => x.id === id && x.data?.status === 'Complete'))
  return (
    <section className="biz-page">
      <header>
        <h2>Advisory board</h2>
        <button className="btn" onClick={() => openBusiness('projects')}>
          View projects
        </button>
      </header>
      <p className="muted">
        Choose a question and 2–6 reviewers. One employee will compare their answers for you.
      </p>
      <div className="biz-columns">
        <div className="stack">
          <label className="field">
            Decision & supporting facts
            <textarea
              rows={6}
              maxLength={12000}
              value={question}
              onChange={(e) => ask(e.target.value)}
              placeholder="Should we change our price? Include relevant numbers, constraints and sources."
            />
          </label>
          <label className="field">
            Project
            <select value={project} onChange={(e) => pick(e.target.value)}>
              {o.objectives.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          {!ready && (
            <p className="muted">Select an open objective with its prerequisites complete in Projects.</p>
          )}
          <label className="field">
            Compare the submissions
            <select value={lead} onChange={(e) => select(e.target.value)}>
              {people.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} · {e.role}
                </option>
              ))}
            </select>
          </label>
          <div>
            <button
              className="primary"
              disabled={!live(o) || o.paused || !ready || !question.trim() || eligible.length < 2 || !lead}
              onClick={() => prepare(advisory(question, eligible, lead))}
            >
              Review assignments
            </button>
          </div>
        </div>
        <aside>
          <h3>Invite 2–6 reviewers</h3>
          {people
            .filter((e) => e.id !== lead)
            .map((e) => (
              <label className="biz-item" key={e.id}>
                <Avatar person={e} size={25} />
                <span>
                  {e.name}
                  <small>{e.role}</small>
                </span>
                <input
                  type="checkbox"
                  disabled={eligible.length >= 6 && !eligible.includes(e.id)}
                  checked={eligible.includes(e.id)}
                  onChange={(event) =>
                    invite(event.target.checked ? [...eligible, e.id] : eligible.filter((x) => x !== e.id))
                  }
                />
              </label>
            ))}
          {people.length < 3 && (
            <button className="btn" onClick={() => open('appoint')}>
              Appoint employee
            </button>
          )}
        </aside>
      </div>
      {steps && item && <Composer item={item} jobs={jobs} initial={steps} dismiss={() => prepare(undefined)} />}
      {jobs.some((j) => j.work?.mode === 'review' && j.title.startsWith('Board recommendation')) && (
        <h3>Recommendations</h3>
      )}
      {jobs
        .filter((j) => j.work?.mode === 'review' && j.title.startsWith('Board recommendation'))
        .map((j) => (
          <button key={j.id} className="biz-item" onClick={() => open('task', j.id)}>
            <GitPullRequest size={15} />
            <span>
              {j.title}
              <small>{j.status}</small>
            </span>
            <ChevronRight size={15} />
          </button>
        ))}
    </section>
  )
}
function Records() {
  const o = useOrg(),
    { rows, index } = graph(o)
  const [query, search] = useState(''),
    [key, select] = useState(''),
    [limit, more] = useState(15)
  const result = matches(rows, query)
  const selected = index.get(key) ?? result[0]
  const events = o.events.filter(
    (e) => e.targetId === selected?.id || (selected?.kind === 'employee' && selected.id === e.employeeId),
  )
  const connections = selected ? [...new Set(selected.links)].flatMap((id) => index.get(id) ?? []) : []
  return (
    <section className="biz-page">
      <header>
        <h2>Company records</h2>
        <button className="btn" onClick={() => go('Activity')}>
          All activity
        </button>
      </header>
      <Ask />
      <h3>Browse records</h3>
      <label className="row">
        <Search size={16} />
        <input
          type="search"
          className="grow"
          aria-label="Find records"
          placeholder="Find a project, person, file, approval or task status"
          value={query}
          onChange={(e) => {
            search(e.target.value)
            select('')
            more(15)
          }}
        />
      </label>
      <p className="muted">
        {result.length} matching records in {o.name}
      </p>
      <div className="biz-columns">
        <div>
          {result.slice(0, limit).map((r) => (
            <button
              className="biz-item"
              key={r.kind + r.id}
              aria-current={selected?.id === r.id ? 'true' : undefined}
              onClick={() => select(r.id)}
            >
              <span>
                {r.title}
                <small>
                  {r.kind} · {r.description.slice(0, 80)}
                </small>
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
          {result.length > limit && (
            <button className="btn" onClick={() => more(limit + 20)}>
              More records
            </button>
          )}
        </div>
        {selected && (
          <aside>
            <h2>{selected.title}</h2>
            <p className="muted">{selected.description}</p>
            <button className="btn" onClick={() => open(selected.kind, selected.id)}>
              Open source
            </button>
            <h3>Connected records</h3>
            {!connections.length && <p className="muted">No linked records.</p>}
            {connections.map((r) => (
              <button className="biz-item" key={r.id} onClick={() => select(r.id)}>
                <span>
                  {r.title}
                  <small>{r.kind}</small>
                </span>
                <ArrowRight size={14} />
              </button>
            ))}
            {!!events.length && (
              <>
                <h3>History</h3>
                {events.slice(0, 24).map((e) => (
                  <div key={e.id} className="biz-item">
                    <span>
                      {displayText(e.title)}
                      <small>{new Date(e.at).toLocaleString()}</small>
                    </span>
                  </div>
                ))}
                <button
                  className="btn"
                  onClick={() =>
                    saveText(
                      'activity.txt',
                      events.map((e) => new Date(e.at).toISOString() + ' ' + displayText(e.title)).join('\n'),
                    )
                  }
                >
                  Export history
                </button>
              </>
            )}
          </aside>
        )}
      </div>
    </section>
  )
}
