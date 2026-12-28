import { DriveViewer } from '../resources/DrivePreview'
import { useState } from 'react'
import {
  Check,
  ChevronRight,
  Clock3,
  Globe,
  Mail,
  Monitor,
  FileText,
  ArrowUpRight,
  ShieldCheck,
  LockKeyhole,
  MousePointer2,
} from 'lucide-react'
import type { Approval, Org, Task, EventRecord } from '../model'
import { Avatar } from '../ui'
import { open, viewComputer } from '../store'
import { sameReview } from '../operations/policy'
import { computerReview, liveBlock, submitDecision } from '../operations/live'
import { privateWait, visitComputer } from '../runtime/client'
import { displayText } from '../runtime/presentation'
import { busy, canRetry, stateLabel, taskState } from './liveTasks'
import { TurnAction } from './LiveActivity'
import { SaveRoutine } from '../business/automation/SaveRoutine'
import './work.css'

function Request({ org, approval: a }: { org: Org; approval: Approval }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const person = org.employees.find((e) => e.id === a.employeeId)
  const kind = a.data?.kind
  const scope = computerReview(a)
  const frame = kind === 'desktopApp' && a.data?.frameReview === true
  const read = kind === 'research' || kind === 'desktopResearch'
  const [remember, setRemember] = useState<'' | 'session' | 'always'>('')
  const draft = kind === 'draft'
  const body = String(a.data?.body || '')
  const allow =
    read &&
    !/[\s\u202a-\u202e\u2066-\u2069]/u.test(body) &&
    /^https:\/\//.test(body) &&
    displayText(body, '') === body
  const [snapshot] = useState(a)
  const changed = !sameReview(snapshot, a)
  const block = changed ? 'The request changed. Open it to review the latest version.' : liveBlock(org, a)
  async function decide(action: 'approve' | 'decline') {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await submitDecision(org.id, snapshot, action, undefined, (action === 'approve' && remember) || undefined)
    } catch (e) {
      setError(displayText(e instanceof Error ? e.message : 'Reopen the request to try again.'))
    } finally {
      setPending(false)
    }
  }
  const Icon = a.data?.signIn || a.data?.resumeBrowser ? LockKeyhole : read ? Globe : draft ? Mail : ShieldCheck
  const quick = allow || (kind === 'desktopApp' && !frame)
  return (
    <section className="work-review">
      <div className="work-line">
        <Icon size={17} />
        <strong>
          {person?.name} ·{' '}
          {scope?.title ||
            (read
              ? displayText(a.title, 'Review URL')
              : draft
                ? 'prepared an email draft'
                : 'needs your approval')}
        </strong>
      </div>
      {allow ? (
        <p className="work-url" dir="ltr">
          {body}
        </p>
      ) : kind === 'desktopApp' ? (
        <p className="work-url">{displayText(body, 'Request details unavailable.')}</p>
      ) : draft ? (
        <>
          <p className="muted">To {displayText(String(a.data?.recipient || ''))} · Unsent</p>
          <p className="work-preview">{displayText(body, 'Open the draft to inspect the full contents.')}</p>
        </>
      ) : (
        <p>{displayText(a.title)}</p>
      )}
      {!!scope?.hosts.length && !block && <small dir="ltr">Employee navigation · {scope.hosts.join(', ')}</small>}
      {scope && <small>{scope.notice}</small>}
      {block && <small>{block}</small>}
      {error && <small role="alert">{error}</small>}
      {allow && !scope && a.data?.rememberRead === true && (
        <select
          aria-label="Permission for this exact URL and employee"
          value={remember}
          disabled={pending}
          onChange={(ev) => setRemember(ev.target.value as typeof remember)}
        >
          <option value="">Ask every time</option>
          <option value="session">Allow this URL for this session</option>
          <option value="always">Always allow this URL for this employee</option>
        </select>
      )}
      <div className="work-actions">
        <button onClick={() => open('approval', a.id)} className={quick ? 'work-subtle' : 'btn'}>
          {frame ? 'Review screenshot' : draft ? 'Review draft' : 'Review request'}
          <ChevronRight size={14} />
        </button>
        {frame && (
          <button className="btn" disabled={pending || changed} onClick={() => decide('decline')}>
            Continue without screenshot
          </button>
        )}
        {quick && (
          <>
            <button className="btn" disabled={pending || changed} onClick={() => decide('decline')}>
              Deny
            </button>
            <button className="primary" disabled={pending || !!block} onClick={() => decide('approve')}>
              {remember
                ? 'Allow'
                : a.data?.returnedPage
                  ? 'Allow page text'
                  : a.data?.resumeBrowser
                    ? 'Allow signed-in text'
                    : 'Allow once'}
            </button>
          </>
        )}
      </div>
    </section>
  )
}

function prerequisite(org: Org, t: Task) {
  return org.tasks.find((d) => t.dependencies?.includes(d.id) && d.status !== 'Complete')
}

function label(org: Org, t: Task) {
  const state = taskState(t)
  if (state === 'blocked' || state === 'queued') {
    const reason = String(t.data?.queueReason || '')
    if (
      state === 'blocked' &&
      (!reason || reason === 'Waiting for a prerequisite' || reason === 'Waiting for a required report')
    ) {
      const dependency = prerequisite(org, t)
      const prior = org.employees.find((e) => e.id === dependency?.employeeId)
      if (prior) return 'Waiting for ' + prior.name
    }
    return reason || (state === 'blocked' ? 'Checking prerequisites' : 'Starting')
  }
  if (state === 'waiting') return t.data?.signIn ? 'Waiting for sign-in' : 'Needs your approval'
  if (state === 'running')
    return org.approvals.some((a) => a.taskId === t.id && a.status === 'Approved' && a.data?.kind === 'research')
      ? 'Reading the approved page'
      : 'Working'
  return stateLabel(state)
}

function eventLabel(event: EventRecord, root: Task, team: number) {
  switch (event.type) {
    case 'Running':
      return 'Started work'
    case 'Queued':
      return 'Queued'
    case 'Approval':
      return 'Requested approval · ' + displayText(event.title)
    case 'Completed':
      if (event.targetId === root.id && taskState(root) === 'needs_review') return 'Response needs review'
      if (event.targetId === root.id && team)
        return 'Assigned work to ' + team + (team === 1 ? ' employee' : ' employees')
      return event.title.startsWith('Completed ·') ? 'Finished work' : displayText(event.title)
    default:
      return displayText(event.title, event.type)
  }
}

export function Work({ org, root }: { org: Org; root: Task }) {
  const [expanded, setExpanded] = useState<{ finished: boolean; value: boolean }>()
  // Nested assignments can finish after their parent has handed off the work.
  const byParent = new Map<string, Task[]>()
  for (const t of org.tasks) {
    if (!t.parentId) continue
    const siblings = byParent.get(t.parentId) || []
    siblings.push(t)
    byParent.set(t.parentId, siblings)
  }
  const tasks = [root]
  const ids = new Set([root.id])
  for (const task of tasks) {
    for (const t of byParent.get(task.id) || []) {
      if (ids.has(t.id)) continue
      ids.add(t.id)
      tasks.push(t)
    }
  }
  const children = tasks.slice(1)
  const reviews = org.approvals.filter((a) => a.taskId && ids.has(a.taskId) && a.data?.live === true)
  const events = org.events
    .filter((e) => e.targetId && ids.has(e.targetId) && !['Hermes', 'Waiting', 'Computer'].includes(e.type))
    .reverse()
  const complete = (t: Task) => t.status === 'Complete' && taskState(t) !== 'needs_review'
  const finished = tasks.every(complete)
  const interrupted = children.some((t) => canRetry(taskState(t)) || taskState(t) === 'needs_review')
  const visible = expanded?.finished === finished ? expanded.value : !finished
  const lead = org.employees.find((e) => e.id === root.employeeId)
  const team = new Set(children.map((t) => t.employeeId)).size
  const done = children.filter(complete).length
  const results = finished
    ? children.flatMap((t) => {
        // Only display numeric results from the trusted guest verifier. Never mirror
        // a private employee conversation into a manager thread.
        const event = org.events.find(
          (e) =>
            e.type === 'Computer' &&
            e.employeeId === t.employeeId &&
            e.targetId === t.id &&
            /^Calculator verified [0-9]+ [*+/-] [0-9]+ = -?[0-9.]+$/.test(e.title),
        )
        const person = org.employees.find((e) => e.id === t.employeeId && !e.archived)
        return event && person ? [person.name + ' · ' + event.title.slice('Calculator verified '.length)] : []
      })
    : []
  const elapsed = Math.round((Math.max(...tasks.map((t) => Number(t.data?.updated) || 0)) - (root.at || 0)) / 1000)
  const state = taskState(root)
  const sources = reviews.filter(
    (a) =>
      a.data?.kind === 'research' &&
      a.status === 'Approved' &&
      tasks.some((t) => t.id === a.taskId && t.files?.length),
  ).length
  return (
    <div className="work">
      {!finished &&
        !children.length &&
        busy(state) &&
        !root.data?.computerStage &&
        (state === 'queued' || !reviews.some((a) => a.status === 'Approved')) && (
          <div className="work-line work-now" role="status">
            {lead && <Avatar person={lead} size={30} />}
            <strong>{lead?.name}</strong>
            <span>{state === 'running' && !reviews.length ? 'Thinking' : label(org, root)}</span>
            {!root.data?.queueReason && <i />}
          </div>
        )}
      {team > 0 && (
        <section className="work-team">
          <button
            className="work-head"
            aria-label={'Delegated to ' + team + (team === 1 ? ' agent' : ' agents')}
            aria-expanded={visible}
            onClick={() => setExpanded({ finished, value: !visible })}
          >
            <ChevronRight size={16} />
            <strong>
              {finished ? 'Completed by' : interrupted ? 'Assigned to' : 'Working with'} {team}{' '}
              {team === 1 ? 'employee' : 'employees'}
            </strong>
            <span>
              {done} of {children.length} done
            </span>
          </button>
          {results.map((result, index) => (
            <div className="work-line" key={index}>
              {result}
            </div>
          ))}
          {visible &&
            children.map((t) => {
              const person = org.employees.find((e) => e.id === t.employeeId)
              const review = reviews.find((a) => a.taskId === t.id)
              const instructions = displayText(t.instructions || t.title, 'View assignment')
              const title =
                review?.data?.kind === 'research'
                  ? 'Check ' + displayText(String(review.data.body))
                  : review?.data?.kind === 'draft'
                    ? 'Draft an email'
                    : instructions.split(/[.!?]\s|\n/)[0].replace(/\b[\w.+-]+@[\w.-]+/g, 'the recipient')
              return (
                <div className="work-member" key={t.id}>
                  <button title="View assignment" className="work-row" onClick={() => open('task', t.id)}>
                    {person && <Avatar person={person} size={30} />}
                    <span>
                      <strong>{person?.name}</strong>
                      <small data-stage={taskState(t)}>
                        {complete(t) && <Check size={13} />} {label(org, t)}
                      </small>
                    </span>
                    <span className="work-title">{title}</span>
                  </button>
                  {org.computers.some((c) => c.employeeId === t.employeeId) && (
                    <button
                      className="ro-icon"
                      title="View computer"
                      aria-label={'View ' + person?.name + '’s computer'}
                      onClick={() => viewComputer(t.employeeId)}
                    >
                      <Monitor size={16} />
                    </button>
                  )}
                </div>
              )
            })}
        </section>
      )}
      {tasks.map((t) => (
        <TaskOutcome key={t.id} org={org} task={t} child={t !== root} expanded={!finished || visible} />
      ))}
      {reviews
        .filter((a) => a.status === 'Pending')
        .map((a) => (
          <Request key={a.id} org={org} approval={a} />
        ))}
      <div className="work-foot">
        {finished && <SaveRoutine org={org} task={root} />}
        {sources > 0 && (
          <span className="work-subtle">
            {sources} {sources === 1 ? 'source' : 'sources'}
          </span>
        )}
        {events.length > 0 && (
          <details>
            <summary>
              <Clock3 size={13} /> {finished ? 'Completed' : 'Activity'}
              {finished && elapsed > 0 && root.at ? ' in ' + elapsed + 's' : ''} · {events.length}{' '}
              {events.length === 1 ? 'event' : 'events'} <ChevronRight size={13} />
            </summary>
            <ol>
              {events.map((e) => (
                <li key={e.id}>
                  <button onClick={() => open('task', e.targetId)}>
                    <time>{new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                    <span>
                      {org.employees.find((p) => p.id === e.employeeId)?.name} · {eventLabel(e, root, team)}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <button className="work-subtle" onClick={() => open('task', root.id)}>
              Task details <ChevronRight size={13} />
            </button>
          </details>
        )}
        {!events.length && (
          <button className="work-subtle" onClick={() => open('task', root.id)}>
            Task details <ChevronRight size={13} />
          </button>
        )}
      </div>
    </div>
  )
}

export function ComputerProgress({
  org,
  task,
  delegated = false,
  details = true,
}: {
  org: Org
  task: Task
  delegated?: boolean
  details?: boolean
}) {
  const [preview, setPreview] = useState('')
  const output = String(task.data?.computerFile || '')
  const sheet = String(task.data?.computerSheet || '')
  const stage = task.data?.computerStage
  const phase = taskState(task)
  const signIn = task.data?.signIn === true && phase === 'waiting'
  const actions = org.events
    .filter((e) => e.type === 'Computer' && e.targetId === task.id && e.employeeId === task.employeeId)
    .reverse()
  const active = !!stage && (busy(phase) || phase === 'waiting')
  if (!active && (!actions.length || !details) && !signIn && !output) return null
  const person = org.employees.find((e) => e.id === task.employeeId && !e.archived)
  const steps = Number(task.data?.computerSteps)
  const canWatch =
    person &&
    person.permissions?.computer !== false &&
    org.settings.employeeDesktop === true &&
    org.computers.some((c) => c.employeeId === person.id)
  const actionText = displayText(String(task.data?.computerProgress || ''), '')
  const held = phase === 'queued' && privateWait(task.data?.queueReason)
  const progress = held
    ? 'Waiting for you to return control'
    : signIn
      ? 'Waiting for your sign-in'
      : phase === 'queued'
        ? label(org, task)
        : phase === 'waiting'
          ? stage === 'review'
            ? 'Ready for you to check the spreadsheet'
            : 'Waiting for approval'
          : actionText || (stage === 'assigned' ? 'Thinking' : 'Working on the computer')
  return (
    <section className="work-computer" aria-label={'Computer activity for ' + (person?.name || 'former employee')}>
      {(active || signIn) && (
        <div className="work-line work-now" role="status">
          {person && <Avatar person={person} size={30} />}
          <div className="work-current">
            <strong>{person?.name || 'Former employee'}</strong>
            {steps > 0 && (
              <small>
                {' '}
                · {steps} {steps === 1 ? 'step' : 'steps'}
              </small>
            )}
            <div>
              {busy(phase) && !task.data?.queueReason && <i />}
              {progress}
            </div>
          </div>
          {canWatch && (
            <button
              className={signIn || held ? 'primary' : 'btn'}
              disabled={signIn && (org.paused || person.paused)}
              onClick={() => visitComputer(org.id, task, signIn)}
            >
              {signIn ? <LockKeyhole size={15} /> : <Monitor size={15} />}
              {held
                ? 'Review private session'
                : signIn
                  ? 'Take control privately'
                  : phase === 'queued' && task.data?.queueReason
                    ? 'Open computer'
                    : 'Watch computer'}
            </button>
          )}
        </div>
      )}
      {held && (
        <small>
          Take control if needed, close sensitive screens, then close the computer panel. Your task will resume
          automatically.
        </small>
      )}
      {signIn && (
        <small>
          Sign in on the employee desktop, then return control to continue. Keep passwords and codes out of chat.
        </small>
      )}
      {output && canWatch && person.permissions?.files !== false && (
        <div className="work-actions">
          {[sheet, output].filter(Boolean).map((path) => (
            <button key={path} type="button" className="btn" onClick={() => setPreview(path)}>
              <FileText size={16} /> {path.endsWith('.ods') ? 'Open spreadsheet' : 'Open document'}
            </button>
          ))}
          {preview && (preview === output || preview === sheet) && (
            <DriveViewer orgId={org.id} employeeId={person.id} path={preview} onClose={() => setPreview('')} />
          )}
        </div>
      )}
      {details && actions.length > 0 && (
        <details>
          <summary>
            <MousePointer2 size={14} /> {delegated && person && person.name + ' · '}
            {actions.length} computer {actions.length === 1 ? 'action' : 'actions'} <ChevronRight size={13} />
          </summary>
          <small>
            First action in {Math.max(0, Math.round((actions[0].at - (task.at ?? actions[0].at)) / 1000))}s ·{' '}
            {org.approvals.filter((a) => a.taskId === task.id).length} review requests
          </small>
          <ol>
            {actions.map((e) => (
              <li key={e.id}>
                <time>
                  {new Date(e.at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </time>
                <span>{displayText(e.title, 'Computer activity')}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  )
}

function TaskOutcome({ org, task, child, expanded }: { org: Org; task: Task; child: boolean; expanded: boolean }) {
  const name = org.employees.find((e) => e.id === task.employeeId)?.name
  const phase = taskState(task)
  const issue = String(task.data?.error || '')
  return (
    <>
      <ComputerProgress org={org} task={task} delegated={child} details={!child || expanded} />
      {child &&
        task.files?.map((id) => {
          const f = org.files.find((f) => f.id === id)
          if (!f) return null
          const draft = f.name.startsWith('Draft-')
          const Icon = draft ? Mail : FileText
          return (
            <button className="work-file" key={id} onClick={() => open('file', id)}>
              <Icon size={19} />
              <span>
                <strong>
                  {draft ? 'Saved email draft' : f.name.startsWith('Research-') ? 'Research source' : f.name}
                </strong>
                <small>
                  {name} · {draft ? 'Unsent' : 'Saved in Files'}
                </small>
              </span>
              Preview <ArrowUpRight size={15} />
            </button>
          )
        })}
      {phase === 'needs_review' && (
        <div className="work-line">
          <button className="btn" onClick={() => open('task', task.id)}>
            {child && name + ' · '}Needs review <ChevronRight size={14} />
          </button>
        </div>
      )}
      {(canRetry(phase) || (phase === 'blocked' && !child)) && (
        <div className="work-line">
          <span>
            {child && name + ' · '}
            {issue ? displayText(issue, 'Open task details to inspect the error.') : label(org, task)}
          </span>
          {task.employeeId &&
            /Sign-in or verification required|computer network settings|network-enabled desktop/i.test(issue) && (
              <button className="btn" onClick={() => viewComputer(task.employeeId!)}>
                Open computer
              </button>
            )}
          <TurnAction org={org} taskId={task.id} state={phase} />
          {phase === 'blocked' && prerequisite(org, task) && (
            <button className="btn" onClick={() => open('task', prerequisite(org, task)?.id)}>
              View prerequisite
            </button>
          )}
        </div>
      )}
    </>
  )
}
