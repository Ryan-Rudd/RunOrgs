import { useDesktop } from '../computer/desktopSession'
import { useState } from 'react'
import { Copy, MessageSquare, Monitor, Pause, Pencil, Pin, Play, Plus, Trash2 } from 'lucide-react'
import { log, status, uid, type Employee, type Item } from '../model'
import {
  close,
  confirmAction,
  edit,
  message,
  open,
  pauseEmployee,
  showChat,
  toast,
  useOrg,
  viewComputer,
} from '../store'
import { Dialog, IconButton } from '../ui'
import { progressLabel } from '../simulation'
import { live } from '../runtime/client'
import { stateLabel, taskState } from '../chat/liveTasks'
import { active, computer, currentTask, Details, Find, Identity, list, personName, Tabs } from './common'
import { Editor } from './Editor'
import { archiveProblem, retire, saveEmployee, validateEmployee } from './records'
import { RuntimeModel, RuntimeUsage } from './RuntimeModel'
import { Expertise } from '../intelligence/Expertise'

const tabs = [
  'Overview',
  'Responsibilities',
  'Tasks',
  'Computer',
  'Memory',
  'Expertise',
  'Tools',
  'Permissions',
  'Schedule',
  'Usage',
  'Settings',
]
const aliases: Record<string, string> = {
  Edit: 'Settings',
  Archive: 'Settings',
  Manager: 'Settings',
  Intelligence: 'Settings',
}

function Memory({ employee }: { employee: Employee }) {
  const connected = live(useOrg())
  const [search, find] = useState('')
  const [note, change] = useState<Item>()
  const memory = (employee.memory ?? [])
    .filter((m) => [m.name, m.text, m.type].join(' ').toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
  function write(item: Item, remove = false) {
    edit((o) => {
      const e = o.employees.find((p) => p.id === employee.id)
      if (!e) return
      e.memory = (e.memory || []).filter((m) => m.id !== item.id)
      if (!remove)
        e.memory.unshift({
          ...item,
          name: item.name.trim(),
          at: Date.now(),
          data: { ...item.data, source: 'Owner' },
        })
      log(o, remove ? 'Removed memory' : 'Updated memory', 'Employee', e.id)
    })
  }
  if (note)
    return (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (note.name.trim()) {
            write(note)
            change(undefined)
          }
        }}
      >
        <label className="field">
          Fact or summary
          <input required value={note.name} onChange={(e) => change({ ...note, name: e.target.value })} />
        </label>
        <label className="field">
          Details
          <textarea rows={4} value={note.text ?? ''} onChange={(e) => change({ ...note, text: e.target.value })} />
        </label>
        <label className="field">
          Scope
          <select value={note.type} onChange={(e) => change({ ...note, type: e.target.value })}>
            {['Personal employee memory', 'Department memory', 'Company memory', 'Approved shared memory'].map(
              (t) => (
                <option key={t}>{t}</option>
              ),
            )}
          </select>
        </label>
        <p className="pe-hint">
          {connected
            ? 'This label organizes your local notes. Notes are separate from the Hermes conversation history.'
            : 'This label describes the source. No other organization will receive this information.'}
        </p>
        <div className="row">
          <button className="btn" type="button" onClick={() => change(undefined)}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!note.name.trim()}>
            Save memory
          </button>
        </div>
      </form>
    )
  return (
    <div className="stack">
      <div className="row">
        <Find value={search} set={find} placeholder="Search memory" />
        <button className="btn" onClick={() => change({ id: uid(), type: 'Personal employee memory', name: '' })}>
          <Plus />
          Add memory
        </button>
      </div>
      {connected && (
        <p className="pe-hint">
          These local notes stay in this profile. Hermes uses the history of each conversation separately.
        </p>
      )}
      {!memory.length && <p className="muted">{search ? 'No matching facts.' : 'No saved memories yet.'}</p>}
      {memory.map((m) => (
        <div key={m.id} className="row pe-line">
          <button className="pe-copy grow" onClick={() => change(m)}>
            <span>{m.name}</span>
            {m.text && <span className="muted">{m.text}</span>}
            <small>
              {[m.type || 'Personal employee memory', m.data?.source, m.at && new Date(m.at).toLocaleDateString()]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </button>
          <IconButton
            label={m.pinned ? 'Unpin' : 'Pin'}
            aria-pressed={!!m.pinned}
            onClick={() => write({ ...m, pinned: !m.pinned })}
          >
            <Pin fill={m.pinned ? 'currentColor' : 'none'} />
          </IconButton>
          <IconButton
            label="Remove memory"
            onClick={() =>
              confirmAction('Remove memory?', 'The saved fact will be deleted.', () => {
                write(m, true)
              })
            }
          >
            <Trash2 />
          </IconButton>
        </div>
      ))}
    </div>
  )
}

function Tasks({ employee }: { employee: Employee }) {
  const org = useOrg()
  const connected = live(org)
  const states = connected
    ? [
        'All',
        'Running',
        'Queued',
        'Completed',
        'Needs review',
        'Blocked',
        'Failed',
        'Cancelled',
        'Waiting',
        'Delegated',
      ]
    : ['All', 'Working', 'Queued', 'Complete', 'Blocked', 'Paused', 'Waiting for approval', 'Delegated']
  const [filter, set] = useState('All')
  const tasks = org.tasks.filter((t) =>
    filter === 'Delegated'
      ? t.by === employee.id
      : t.employeeId === employee.id &&
        (filter === 'All' || (connected ? stateLabel(taskState(t)) : t.status) === filter),
  )
  return (
    <div className="stack">
      <div className="row">
        <select className="grow" aria-label="Task status" value={filter} onChange={(e) => set(e.target.value)}>
          {states.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className="btn" onClick={() => open('assign', employee.id)}>
          <Plus />
          Assign task
        </button>
      </div>
      {!tasks.length && <p className="muted">No matching tasks.</p>}
      {tasks.map((t) => (
        <button key={t.id} className="pe-line" onClick={() => open('task', t.id)}>
          <span className="grow">{t.title}</span>
          <span className="muted">
            {connected
              ? stateLabel(taskState(t))
              : (employee.paused || org.paused) && t.status === 'Working'
                ? 'Paused'
                : progressLabel(t)}
          </span>
        </button>
      ))}
    </div>
  )
}

function archive(id: string, remove = false) {
  let problem = ''
  edit((o) => {
    problem = archiveProblem(o, id)
    if (problem) return
    retire(o, id, remove)
  })
  if (problem) return toast(problem)
  close()
  toast(remove ? 'Employee removed.' : 'Employee archived.')
}

const archiveDetail =
  'Work will pause, computer assignments will be released and direct reports will move up one level. Direct conversations will be archived. Existing access must be granted again after restoring.'

export function EmployeeProfile({ id, tab = 'Overview' }: { id: string; tab?: string }) {
  const org = useOrg()
  const person = org.employees.find((e) => e.id === id)
  const issue = archiveProblem(org, id)
  if (!person || person.profile?.removed)
    return <Dialog title="Employee unavailable">This profile was removed.</Dialog>
  if (tab === 'Archive')
    return (
      <Dialog title={'Archive ' + person.name + '?'}>
        <p className="muted">
          {live(org)
            ? 'Direct conversations will be archived and reports will move up one level. Task records and Hermes history will be retained.'
            : archiveDetail}
        </p>
        {issue && (
          <p role="alert" className="danger">
            {issue}
          </p>
        )}
        <div className="dialog-actions">
          <button className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn danger" disabled={!!issue} onClick={() => archive(id)}>
            Archive employee
          </button>
        </div>
      </Dialog>
    )
  return <Profile key={id + tab} person={person} tab={tab} />
}

function Profile({ person, tab }: { person: Employee; tab: string }) {
  const org = useOrg()
  const connected = live(org)
  const id = person.id
  const [current, select] = useState(aliases[tab] || (tabs.includes(tab) ? tab : 'Overview'))
  const [settings, preference] = useState(tab === 'Intelligence' ? 'Intelligence' : 'Identity')
  const [changes, change] = useState<Employee>()
  const [error, warn] = useState('')
  const reports = active(org).filter((e) => e.managerId === id)
  const device = computer(org, id)
  const task = currentTask(org, id)
  const profile = person.profile ?? {}
  const objectives = org.objectives.filter((o) => o.employeeId === id || list(profile.objectives).includes(o.id))
  const editor = current === 'Settings' ? settings : current === 'Tools' ? 'Working environment' : current
  const editPage = ['Responsibilities', 'Settings', 'Schedule', 'Permissions', 'Tools'].includes(current)

  function navigate(v: string) {
    if (changes) {
      warn('Save or discard your edits before switching sections.')
      return
    }
    warn('')
    select(v)
  }

  function reset() {
    confirmAction(
      'Reset conversation context?',
      'Your history will remain available. A new direct conversation will open with no previous messages.',
      () => {
        const threadId = uid()
        edit((o) => {
          o.conversations.unshift({ id: threadId, members: [id], messages: [] })
          log(o, 'Reset conversation context', 'Employee', id)
        })
        showChat(threadId)
      },
    )
  }

  return (
    <Dialog title={person.name} width={802}>
      <div className="pe-profile">
        <Tabs
          side
          options={tabs.filter((t) => connected || t !== 'Expertise')}
          current={current}
          choose={navigate}
        />
        <div className="stack grow pe-profile-pane">
          <h3>{current}</h3>
          {current === 'Overview' && (
            <>
              <Identity org={org} person={person} size={50} />
              {connected && <small className="muted">Employee ID · {id}</small>}
              <div className="pe-actions">
                <button className="primary" onClick={() => message(id)}>
                  <MessageSquare />
                  Message
                </button>
                <button className="btn" onClick={() => open('assign', id)}>
                  <Plus />
                  Assign task
                </button>
                <button className="btn" onClick={() => pauseEmployee(id)}>
                  {person.paused ? (
                    <>
                      <Play />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause />
                      Pause
                    </>
                  )}
                </button>
                <IconButton label="View computer" onClick={() => viewComputer(id)}>
                  <Monitor />
                </IconButton>
                <IconButton label="Edit employee" onClick={() => select('Settings')}>
                  <Pencil />
                </IconButton>
              </div>
              <Details
                rows={[
                  ['AI employee', status(org, person)],
                  ['Department', person.department],
                  [
                    'Reports to',
                    person.managerId ? (
                      <button onClick={() => open('employee', person.managerId)}>
                        {personName(org, person.managerId)}
                      </button>
                    ) : (
                      'Owner'
                    ),
                  ],
                  [
                    'Direct reports',
                    reports.length
                      ? reports.map((e) => (
                          <button key={e.id} onClick={() => open('employee', e.id)}>
                            {e.name}
                          </button>
                        ))
                      : 'None',
                  ],
                  [
                    'Current assignment',
                    task ? <button onClick={() => open('task', task.id)}>{task.title}</button> : 'Unassigned',
                  ],
                  ['Primary objective', objectives[0]?.name || String(profile.purpose || org.objective || '')],
                ]}
              />
            </>
          )}
          {current === 'Memory' && <Memory employee={person} />}
          {connected && current === 'Expertise' && <Expertise key={id} employee={person} />}
          {current === 'Tasks' && <Tasks employee={person} />}
          {current === 'Computer' && connected && (
            <button className="btn" onClick={() => navigate('Tools')}>
              Edit computer preferences
            </button>
          )}
          {current === 'Computer' && connected && org.settings.employeeDesktop === true && (
            <DesktopSummary orgId={org.id} employeeId={id} />
          )}
          {current === 'Computer' &&
            !(connected && org.settings.employeeDesktop === true) &&
            (device ? (
              <>
                <Details
                  rows={[
                    ['Computer', device.name],
                    ['Environment', connected ? 'Isolated Chromium' : 'Demo'],
                    ['Activity', device.activity],
                    [
                      'Session',
                      connected
                        ? device.status
                        : device.controlled
                          ? 'Owner controlling'
                          : person.paused || org.paused
                            ? 'Paused'
                            : device.status,
                    ],
                  ]}
                />
                <button className="btn" onClick={() => viewComputer(id)}>
                  <Monitor />
                  View computer
                </button>
              </>
            ) : (
              <>
                <p className="muted">
                  {connected ? 'A browser will be allocated on demand.' : 'No computer assigned.'}
                </p>
                <button className="btn" onClick={() => (connected ? viewComputer(id) : navigate('Tools'))}>
                  {connected ? 'View computer' : 'Assign computer'}
                </button>
              </>
            ))}
          {current === 'Usage' && connected && (
            <>
              <RuntimeModel settings employeeId={id} />
              <RuntimeUsage orgId={org.id} employeeId={id} />
            </>
          )}
          {current === 'Usage' && !connected && (
            <>
              <Details
                rows={[
                  ['Provider', 'RunOrgs Demo'],
                  ['Model preference', person.model || 'Inherit'],
                  [
                    'Tasks completed',
                    org.tasks.filter((t) => t.employeeId === id && t.status === 'Complete').length,
                  ],
                  ['Computer allocation', device?.name || 'None'],
                  ['Session opened', device?.started ? new Date(device.started).toLocaleString() : '—'],
                  [
                    'Monthly compute limit',
                    profile.budget ? String(profile.budget) + ' ' + (org.currency || 'USD') : 'Inherit',
                  ],
                ]}
              />
              <p className="pe-hint">
                Local simulation does not consume provider tokens. External execution time and billing are
                unavailable.
              </p>
            </>
          )}
          {editPage && (
            <form
              className="stack"
              onSubmit={(event) => {
                event.preventDefault()
                if (!changes) return
                const issue = validateEmployee(org, changes)
                if (issue) return warn(issue)
                edit((o) => {
                  saveEmployee(o, changes)
                })
                change(undefined)
                warn('')
                toast(current === 'Permissions' ? 'Permission updated.' : 'Employee updated.')
              }}
            >
              {current === 'Settings' && (
                <Tabs options={['Identity', 'Intelligence']} current={settings} choose={preference} />
              )}
              <Editor section={editor} person={changes ?? person} set={change} />
              {error && (
                <p role="alert" className="danger">
                  {error}
                </p>
              )}
              {(!connected || changes || !['Intelligence', 'Working environment'].includes(editor)) && (
                <div className="row pe-save">
                  {changes && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        change(undefined)
                        warn('')
                      }}
                    >
                      Discard
                    </button>
                  )}
                  <button type="submit" className="primary" disabled={!changes}>
                    Save changes
                  </button>
                </div>
              )}
            </form>
          )}
          {current === 'Settings' && (
            <div className="pe-settings">
              <button className="btn" disabled={!!changes} onClick={() => open('appoint', id)}>
                <Copy /> Duplicate configuration
              </button>
              <button className="btn" disabled={!!changes} onClick={reset}>
                Reset conversation context
              </button>
              <button className="btn danger" onClick={() => open('employee', id, 'Archive')}>
                Archive employee
              </button>
              {!connected && (
                <button
                  className="btn danger"
                  onClick={() =>
                    confirmAction(
                      'Remove employee?',
                      archiveDetail +
                        ' Profile details and memory will be permanently removed. Historical entries will remain.',
                      () => archive(id, true),
                    )
                  }
                >
                  Remove
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  )
}

function DesktopSummary({ orgId, employeeId }: { orgId: string; employeeId: string }) {
  const { area, status, issue } = useDesktop(orgId, employeeId, 'status')
  return (
    <div ref={area} className="stack">
      {status ? (
        <Details
          rows={[
            ['Environment', status.provider],
            ['Session', status.state],
            ['CPU', status.hardware.cpu + ' cores'],
            ['RAM', status.hardware.memory + ' MiB'],
            ['Storage', status.hardware.storage + ' GiB'],
          ]}
        />
      ) : (
        <p className="muted">{issue || 'Checking desktop…'}</p>
      )}
      <button className="btn" onClick={() => viewComputer(employeeId)}>
        <Monitor />
        View computer
      </button>
    </div>
  )
}
