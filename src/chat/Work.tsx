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
import { visitComputer } from '../runtime/client'
import { displayText } from '../runtime/presentation'
import { busy, canRetry, stateLabel, taskState } from './liveTasks'
import { TurnAction } from './LiveActivity'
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

function label(org: Org, t: Task) {
  const state = taskState(t)
  const dependency = org.tasks.find((d) => t.dependencies?.includes(d.id))
  const prior = org.employees.find((e) => e.id === dependency?.employeeId)
  if (state === 'blocked' && dependency?.status === 'Complete') return 'Ready to start'
  if (state === 'blocked' && prior) return 'Waiting for ' + prior.name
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
  const children = org.tasks.filter((t) => t.parentId === root.id)
  const tasks = [root, ...children]
  const ids = new Set(tasks.map((t) => t.id))
  const reviews = org.approvals.filter((a) => a.taskId && ids.has(a.taskId) && a.data?.live === true)
  const events = org.events
    .filter((e) => e.targetId && ids.has(e.targetId) && !['Hermes', 'Waiting', 'Computer'].includes(e.type))
    .reverse()
  const finished = tasks.every((t) => t.status === 'Complete')
  const interrupted = children.some((t) => canRetry(taskState(t)))
  const visible = expanded?.finished === finished ? expanded.value : !finished
  const lead = org.employees.find((e) => e.id === root.employeeId)
  const team = new Set(children.map((t) => t.employeeId)).size
  const done = children.filter((t) => t.status === 'Complete').length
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
        !reviews.some((a) => a.status === 'Approved') && (
          <div className="work-line work-now" role="status">
            {lead && <Avatar person={lead} size={30} />}
            <strong>{lead?.name}</strong>
            <span>{state === 'running' && !reviews.length ? 'Thinking' : label(org, root)}</span>
            <i />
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
                        {t.status === 'Complete' && <Check size={13} />} {label(org, t)}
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
        <TaskOutcome key={t.id} org={org} task={t} child={t !== root} />
      ))}
      {reviews
        .filter((a) => a.status === 'Pending')
        .map((a) => (
          <Request key={a.id} org={org} approval={a} />
        ))}
      <div className="work-foot">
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

export function ComputerProgress({ org, task }: { org: Org; task: Task }) {
  const stage = task.data?.computerStage
  const phase = taskState(task)
  const signIn = task.data?.signIn === true && phase === 'waiting'
  const actions = org.events
    .filter((e) => e.type === 'Computer' && e.targetId === task.id && e.employeeId === task.employeeId)
    .reverse()
  const active = !!stage && (busy(phase) || phase === 'waiting')
  if (!active && !actions.length && !signIn) return null
  const person = org.employees.find((e) => e.id === task.employeeId && !e.archived)
  const steps = Number(task.data?.computerSteps)
  const canWatch =
    person &&
    person.permissions?.computer !== false &&
    org.settings.employeeDesktop === true &&
    org.computers.some((c) => c.employeeId === person.id)
  const actionText = displayText(String(task.data?.computerProgress || ''), '')
  const progress = signIn
    ? 'Waiting for your sign-in'
    : phase === 'queued' && !actionText
      ? 'Queued'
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
              {busy(phase) && <i />}
              {progress}
            </div>
          </div>
          {canWatch && (
            <button
              className={signIn ? 'primary' : 'btn'}
              disabled={signIn && (org.paused || person.paused)}
              onClick={() => visitComputer(org.id, task, signIn)}
            >
              {signIn ? <LockKeyhole size={15} /> : <Monitor size={15} />}
              {signIn ? 'Take control privately' : 'Watch computer'}
            </button>
          )}
        </div>
      )}
      {signIn && (
        <small>
          Sign in on the employee desktop, then return control to continue. Keep passwords and codes out of chat.
        </small>
      )}
      {actions.length > 0 && (
        <details>
          <summary>
            <MousePointer2 size={14} /> {actions.length} computer {actions.length === 1 ? 'action' : 'actions'}{' '}
            <ChevronRight size={13} />
          </summary>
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

function TaskOutcome({ org, task, child }: { org: Org; task: Task; child: boolean }) {
  const name = org.employees.find((e) => e.id === task.employeeId)?.name
  const phase = taskState(task)
  const issue = String(task.data?.error || '')
  return (
    <>
      <ComputerProgress org={org} task={task} />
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
            {issue ? displayText(issue, 'Open task details to inspect the error.') : stateLabel(phase)}
          </span>
          {task.employeeId &&
            /Sign-in or verification required|computer network settings|network-enabled desktop/i.test(issue) && (
              <button className="btn" onClick={() => viewComputer(task.employeeId!)}>
                Open computer
              </button>
            )}
          <TurnAction org={org} taskId={task.id} state={phase} />
          {phase === 'blocked' && task.dependencies?.[0] && (
            <button className="btn" onClick={() => open('task', task.dependencies?.[0])}>
              View prerequisite
            </button>
          )}
        </div>
      )}
    </>
  )
}
