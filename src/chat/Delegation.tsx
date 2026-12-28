import { useState } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Folder,
  MessageSquare,
  Monitor,
  Network,
  Pause,
  Play,
  UsersRound,
} from 'lucide-react'
import { log, type Org, type Task } from '../model'
import { close, edit, message, open, toast, useOrg, viewComputer } from '../store'
import { Dialog, Avatar } from '../ui'
import { live } from '../runtime/client'
import { displayText } from '../runtime/presentation'
import { LiveTaskControls } from './LiveTaskControls'
import { stateLabel, taskState } from './liveTasks'
import { progressLabel, syncStatus } from '../simulation'
import { expire } from '../operations/policy'
import { canAttach } from '../resources/decisions'
import { Assignment } from '../intelligence/Assignment'

export function Attachment({ org, id }: { org: Org; id: string }) {
  const f = org.files.find((f) => f.id === id)
  if (!f || !canAttach(f, org)) return <small className="muted">Attachment unavailable</small>
  if (f.mime?.startsWith('audio/') && f.content?.startsWith('data:audio/')) {
    return <audio aria-label={f.name} preload="none" controls src={f.content} />
  }
  const spreadsheet = f.sheets || /\.(xlsx|csv|xls)$/i.test(f.name)
  const Icon = spreadsheet ? FileSpreadsheet : f.type === 'folder' ? Folder : FileText
  return (
    <button className="ro-file" title={f.name} onClick={() => open('file', id)}>
      <Icon className={spreadsheet ? 'ro-chat-sheet-icon' : ''} />
      <span className="truncate">{f.name}</span>
      <ArrowUpRight />
    </button>
  )
}

export function taskProgress(org: Org, task: Task) {
  if (live(org)) return task.data?.signIn === true ? 'Waiting for sign-in' : stateLabel(taskState(task))
  const employee = org.employees.find((e) => e.id === task.employeeId)
  if (task.status !== 'Complete') {
    if (org.paused || employee?.paused) return 'Paused'
    if (org.computers.some((c) => c.employeeId === task.employeeId && c.controlled)) return 'Owner controlling'
  }
  return progressLabel(task)
}

export function Delegation({ org, tasks }: { org: Org; tasks: Task[] }) {
  const [choice, setExpanded] = useState<boolean>()
  const done = tasks.filter((t) => t.status === 'Complete').length
  const expanded = choice ?? done !== tasks.length
  const count = new Set(tasks.map((t) => t.employeeId)).size
  if (!tasks.length) return null
  return (
    <div className="ro-delegation">
      <button className="ro-delegate-header" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <UsersRound />
        {live(org) && !tasks.every((t) => t.parentId) ? (
          tasks.length === 1 ? (
            'Task details'
          ) : (
            tasks.length + ' tasks'
          )
        ) : (
          <>
            Delegated to {count} {count === 1 ? 'agent' : 'agents'}
          </>
        )}
        <span aria-hidden="true" className="ro-progress-note">
          {done} of {tasks.length} done
        </span>
        <ChevronDown />
      </button>
      <div className="ro-delegate-expand" inert={!expanded} aria-hidden={!expanded}>
        <div>
          {tasks.map((task) => {
            const member = org.employees.find((e) => e.id === task.employeeId)
            const complete = task.status === 'Complete'
            return (
              <button key={task.id} className="ro-task-row" onClick={() => open('task', task.id)}>
                <span>
                  {member && <Avatar person={member} size={28} />}
                  <span className="truncate">{member?.name || 'Former employee'}</span>
                </span>
                <span className="truncate" title={task.title}>
                  {task.title}
                </span>
                <span>
                  {complete && <Check />}
                  <span className="truncate">{taskProgress(org, task)}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function setPaused(org: Org, task: Task, paused: boolean) {
  if (live(org)) return
  if (paused && (task.status === 'Queued' || task.status === 'Working')) {
    task.data = { ...task.data, resumeStatus: task.status }
    task.status = 'Paused'
  } else if (!paused && task.status === 'Paused') {
    task.status = task.data?.resumeStatus === 'Queued' ? 'Queued' : 'Working'
  } else return
  syncStatus(org, task.employeeId)
  log(org, (paused ? 'Paused ' : 'Resumed ') + task.title, 'Tasks', task.employeeId, task.id)
}

export function TaskDetail({ id }: { id: string }) {
  const org = useOrg()
  const task = org.tasks.find((t) => t.id === id)
  const [redirect, setRedirect] = useState(false)
  const [instruction, setInstruction] = useState('')
  if (!task)
    return (
      <Dialog title="Task unavailable">
        <p>This task is no longer available.</p>
      </Dialog>
    )
  const employee = org.employees.find((e) => e.id === task.employeeId)
  const active = employee && !employee.archived
  const related = org.tasks.filter((t) => t.parentId === id)
  const origin = org.tasks.find((t) => t.id === task.parentId)
  const assigned = org.employees.find((e) => e.id === (task.by ?? origin?.employeeId))
  const dependencies = org.tasks.filter((t) => task.dependencies?.includes(t.id))
  const requests = org.approvals.filter((a) => a.taskId === id)
  const recent = org.events
    .filter((e) => e.targetId === id || requests.some((a) => a.id === e.targetId))
    .slice(0, 4)
  const thread =
    org.conversations.find((c) => c.id === task.conversationId) ??
    org.conversations.find((c) => c.messages.some((m) => m.tasks?.includes(id)))
  const index = thread?.messages.findIndex((m) => m.tasks?.includes(id)) ?? -1
  const connected = live(org)
  const original =
    !connected && index >= 0
      ? thread?.messages.slice(0, index).findLast((m) => m.sender === 'owner')?.text
      : undefined
  const canPause = ['Working', 'Queued', 'Paused'].includes(task.status)
  const paused = task.status === 'Paused'
  return (
    <Dialog title={task.title} width={connected ? 680 : 560}>
      <div className="stack ro-task-detail">
        <div className="row">
          {employee && <Avatar person={employee} size={36} />}
          <span className="grow">
            {employee?.name || 'Former employee'}
            <small>{employee?.role}</small>
          </span>
          <strong>{taskProgress(org, task)}</strong>
        </div>
        <p className="muted">
          Assigned by {assigned?.name || 'Owner'}
          {task.at && ' · ' + new Date(task.at).toLocaleString()}
        </p>
        <section>
          <h4>Original instructions</h4>
          <p>{original || task.data?.originalInstructions || task.instructions || task.title}</p>
          {task.instructions &&
            (original || task.data?.originalInstructions) &&
            task.instructions !== original && (
              <>
                <h4>Current instructions</h4>
                <p>{task.instructions}</p>
              </>
            )}
          {task.files?.map((f) => (
            <Attachment key={f} id={f} org={org} />
          ))}
        </section>
        {connected && task.data?.live === true && <Assignment key={org.id + task.id} task={task} />}
        {origin && (
          <button className="btn" onClick={() => open('task', origin.id)}>
            <Network />
            Parent · {origin.title}
          </button>
        )}
        {dependencies.length > 0 && (
          <section>
            <h4>Dependencies</h4>
            {dependencies.map((t) => (
              <button key={t.id} onClick={() => open('task', t.id)}>
                {t.title} · {taskProgress(org, t)}
              </button>
            ))}
          </section>
        )}
        {related.length > 0 && <Delegation org={org} tasks={related} />}
        {requests.map((a) => (
          <button className="btn" key={a.id} onClick={() => open('approval', a.id)}>
            {a.title} · {a.status}
          </button>
        ))}
        {!!recent.length && (
          <section>
            <h4>Recent activity</h4>
            {recent.map((evt) => (
              <p key={evt.id}>
                {connected ? displayText(evt.title, 'Activity recorded') : evt.title}
                <small>{new Date(evt.at).toLocaleString()}</small>
              </p>
            ))}
          </section>
        )}
        {active && (
          <>
            <div className="row">
              <button
                className="btn"
                onClick={() => {
                  close()
                  message(employee.id)
                }}
              >
                <MessageSquare />
                Message
              </button>
              <button
                className="btn"
                onClick={() => {
                  close()
                  if (thread)
                    edit((o) => {
                      o.page = 'Chat'
                      o.chatId = thread.id
                    })
                  else message(employee.id)
                  viewComputer(employee.id)
                }}
              >
                <Monitor />
                View computer
              </button>
              <button className="btn" onClick={() => open('assign', employee.id, id)}>
                <Network />
                Delegate
              </button>
            </div>
            {connected && <LiveTaskControls key={id} org={org} task={task} />}
            {!connected && task.status !== 'Complete' && (
              <div className="row">
                {canPause && (
                  <button
                    className="btn"
                    disabled={paused && (employee.paused || org.paused)}
                    onClick={() =>
                      edit((o) => {
                        const t = o.tasks.find((t) => t.id === id)
                        if (t) setPaused(o, t, !paused)
                      })
                    }
                  >
                    {paused ? <Play /> : <Pause />}
                    {paused ? 'Resume task' : 'Pause task'}
                  </button>
                )}
                <button className="btn" onClick={() => setRedirect(!redirect)}>
                  {redirect ? 'Cancel' : 'Redirect task'}
                </button>
                {(employee.paused || org.paused) && <small>Execution paused</small>}
              </div>
            )}
            {!connected && redirect && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!instruction.trim()) return
                  edit((o) => {
                    const t = o.tasks.find((t) => t.id === id)
                    if (live(o) || !t || t.status === 'Complete') return
                    for (const a of o.approvals)
                      if (a.taskId === id && a.status === 'Pending') {
                        expire(o, a, 'Instructions changed. A new review is required.')
                      }
                    t.data = {
                      ...t.data,
                      originalInstructions: t.data?.originalInstructions ?? t.instructions ?? t.title,
                    }
                    t.instructions = instruction.trim()
                    if (t.status !== 'Paused') t.status = 'Queued'
                    t.progress = 0
                    syncStatus(o, t.employeeId)
                    log(o, 'Task redirected · ' + t.title, 'Tasks', t.employeeId, t.id)
                  })
                  setRedirect(false)
                  setInstruction('')
                  toast('Task instructions updated.')
                }}
              >
                <label className="field">
                  Updated instructions
                  <textarea
                    rows={3}
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    autoFocus
                    required
                  />
                </label>
                <small>Progress will reset and pending approvals for this task will expire.</small>
                <button className="primary" disabled={!instruction.trim()}>
                  Update instructions
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
