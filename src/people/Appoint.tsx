import { deadline, refs } from '../business/project'
import { DesktopFields } from './DesktopFields'
import { useRef, useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { motion } from 'motion/react'
import { assignLive, live } from '../runtime/client'
import { AssignmentRuntime } from './RuntimeModel'
import type { RuntimeId } from '../../electron/runtime/types'
import { ModelLock } from '../intelligence/Settings'
import { services } from '../services'
import { close, edit, open, toast, useApp, useOrg } from '../store'
import { Dialog } from '../ui'
import { active, Details, Identity, personName } from './common'
import { newEmployee, saveEmployee, validateEmployee } from './records'
import { Editor, sections } from './Editor'
import { suggestEmployee } from '../business/founder/roles'

export function Appoint() {
  const org = useOrg()
  const connected = live(org)
  const source = useApp((s) => s.modal?.id)
  const initial = useApp((s) => s.modal?.tab)
  const [outcome, describeRole] = useState(initial?.startsWith('role:') ? initial.slice(5) : '')
  const [draft, setDraft] = useState(() =>
    newEmployee(
      org,
      org.employees.find((e) => e.id === source),
    ),
  )
  const [step, change] = useState(0)
  const [error, setError] = useState('')
  const review = step === sections.length
  const generated = connected && draft.profile?.initialAssignment !== undefined
  const next = (index: number) => {
    change(index)
    setError('')
  }
  return (
    <Dialog title="Appoint employee" width={566}>
      <form
        className="pe-form"
        onSubmit={(event) => {
          event.preventDefault()
          const issue = validateEmployee(org, draft)
          if (issue) return setError(issue)
          if (!review) return next(step + 1)
          edit((o) => {
            saveEmployee(o, draft, true)
            if (connected && draft.profile?.initialAssignment) {
              const chat = o.conversations.find(
                (c) => c.members.length === 1 && c.members[0] === draft.id && !c.archived,
              )
              if (chat && !chat.draft) chat.draft = String(draft.profile.initialAssignment)
            }
          })
          close()
          toast('Employee appointed.')
        }}
      >
        <div className="pe-track" aria-hidden>
          {[...sections, 'Review'].map((v, i) => (
            <span key={v} data-on={i <= step} />
          ))}
        </div>
        <motion.div
          className="stack"
          key={step}
          initial={{ opacity: 0, x: 6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.16 }}
        >
          <div className="row">
            <h3 className="grow">{sections[step] || 'Review'}</h3>
            <span className="muted">
              {step + 1} of {sections.length + 1}
            </span>
          </div>
          {connected && step === 0 && !source && (
            <details className="ob-details" open={!generated}>
              <summary>Describe the outcome</summary>
              <div className="stack">
                <label className="field">
                  What should this employee accomplish?
                  <textarea
                    rows={3}
                    maxLength={1600}
                    value={outcome}
                    onChange={(e) => describeRole(e.target.value)}
                    placeholder="Find qualified buyers, check their current systems and prepare outreach drafts."
                  />
                </label>
                <p className="pe-hint">
                  Prepare a role locally, or enter the details manually below. Check qualifications and current
                  industry rules with a human reviewer.
                </p>
                <button
                  className="btn"
                  type="button"
                  disabled={!outcome.trim()}
                  onClick={() => {
                    const person = suggestEmployee(
                      outcome,
                      org.employees,
                      draft.managerId,
                      undefined,
                      org.founder?.brief.kitId,
                    )
                    setDraft({ ...person, id: draft.id })
                    next(sections.length)
                  }}
                >
                  Prepare role
                </button>
              </div>
            </details>
          )}
          {review ? (
            <>
              {generated ? (
                <Editor section="Identity" person={draft} set={setDraft} />
              ) : (
                <Identity org={org} person={draft} size={42} />
              )}
              {connected && (
                <DesktopFields org={org} person={draft} change={(profile) => setDraft({ ...draft, profile })} />
              )}
              <details className={connected ? 'pe-role-review' : 'ob-details'} open={!connected}>
                <summary>Role and schedule</summary>
                <Details
                  rows={[
                    ['Department', draft.department],
                    ['Reports to', personName(org, draft.managerId)],
                    ['Purpose', String(draft.profile?.purpose || draft.profile?.responsibilities || '')],
                    [
                      'Model',
                      connected
                        ? 'Company provider connection'
                        : draft.model ||
                          String(draft.profile?.provider || org.settings.provider || 'RunOrgs Demo'),
                    ],
                    ...(!connected
                      ? [['Computer', String(draft.profile?.computer ?? 'Dedicated')] as [string, string]]
                      : []),
                    ['Autonomy', draft.autonomy || org.autonomy],
                    ['Schedule', draft.schedule],
                  ]}
                />
              </details>
              {generated && (
                <>
                  <details className="pe-role-review">
                    <summary>Role guidance and first assignment</summary>
                    <div className="stack">
                      {Object.entries({
                        responsibilities: 'Responsibilities',
                        success: 'Performance indicators',
                        routine: 'Recurring duties',
                        expertise: 'Expertise and skills',
                        knowledge: 'Required knowledge',
                        applications: 'Suggested tools and applications',
                        credentials: 'Access requirements',
                        escalation: 'Human oversight',
                        standards: 'Quality standards',
                        initialAssignment: 'First assignment draft',
                      }).map(([key, name]) => (
                        <label key={key} className="field">
                          {name}
                          <textarea
                            rows={key === 'initialAssignment' || key === 'responsibilities' ? 4 : 2}
                            maxLength={4000}
                            value={String(draft.profile?.[key] || '')}
                            onChange={(e) =>
                              setDraft({ ...draft, profile: { ...draft.profile, [key]: e.target.value } })
                            }
                          />
                        </label>
                      ))}
                      <p className="pe-hint">
                        No credentials or spending authority are assigned by this suggestion. Tools need separate
                        setup. The assignment is saved as an unsent chat draft.
                      </p>
                    </div>
                  </details>
                  <button type="button" className="btn" onClick={() => next(0)}>
                    Edit full employee profile
                  </button>
                </>
              )}
              <p className="pe-hint">
                {connected ? (
                  <>
                    {generated
                      ? 'Your first assignment stays in drafts until you send it.'
                      : 'This creates a private conversation in ' +
                        org.name +
                        '. Work starts when you submit a task or message.'}
                  </>
                ) : (
                  <>This AI employee will join {org.name} in demo mode. A private conversation will be created.</>
                )}
              </p>
            </>
          ) : (
            <Editor section={sections[step]} person={draft} set={setDraft} />
          )}
        </motion.div>
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          {step > 0 && (
            <button type="button" className="btn" onClick={() => next(step - 1)}>
              <ArrowLeft /> Back
            </button>
          )}
          <button className="primary" type="submit">
            {review ? (
              <>
                <Check /> Appoint employee
              </>
            ) : (
              'Continue'
            )}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function AssignTask({ id }: { id: string }) {
  const org = useOrg()
  const parentId = useApp((s) => s.modal?.tab)
  const parent = org.tasks.find((t) => t.id === parentId)
  const connected = live(org)
  const candidates =
    connected && parent ? active(org).filter((e) => e.managerId === parent.employeeId) : active(org)
  const [selected, select] = useState(candidates.find((e) => e.id === id)?.id || candidates[0]?.id || '')
  const [pending, setPending] = useState(false)
  const [error, fail] = useState('')
  const request = useRef(false)
  const popup = useApp((s) => s.modal)
  const proposed =
    connected && !parent
      ? org.founder?.assignments.find((a) => 'founder:' + a.id === parentId && a.employeeId === id)
      : undefined
  const [projectId, link] = useState(
    proposed?.objectiveId || (parentId?.startsWith('project:') ? parentId.slice(8) : ''),
  )
  const project = org.objectives.find((x) => x.id === projectId)
  const [title, set] = useState(proposed?.title || '')
  const [instructions, describe] = useState(proposed?.instructions || '')
  const employee = candidates.find((e) => e.id === selected)
  const [desktopChoice, chooseDesktop] = useState<boolean>()
  const [model, setModel] = useState('')
  const [runtime, setRuntime] = useState<RuntimeId>()
  const canUseDesktop =
    connected &&
    org.settings.employeeDesktop === true &&
    !!employee &&
    employee.permissions?.computer !== false &&
    employee.profile?.desktopMode !== 'none'
  const desktop = canUseDesktop && (!!desktopChoice || employee.profile?.desktopMode === 'always')
  return (
    <Dialog title={parent ? 'Delegate work' : 'Assign task'}>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault()
          if (!employee || !title.trim() || request.current) return
          if (connected) {
            if (org.paused || employee.paused) return
            request.current = true
            setPending(true)
            fail('')
            try {
              if (
                project &&
                (['Complete', 'Cancelled', 'Blocked', 'Paused'].includes(String(project.data?.status)) ||
                  refs(project.data?.requires).some(
                    (key) => !org.objectives.some((g) => g.id === key && g.data?.status === 'Complete'),
                  ))
              )
                throw Error('Open this project and complete its prerequisites first.')
              const current =
                org.page === 'Chat' && !parent
                  ? org.conversations.find(
                      (c) =>
                        c.id === org.chatId &&
                        c.members.length === 1 &&
                        c.members[0] === employee.id &&
                        !c.archived &&
                        !c.sourceId &&
                        !c.relationId,
                    )
                  : undefined
              await assignLive(
                org.id,
                employee.id,
                title.trim(),
                instructions.trim(),
                current?.id,
                parent?.id,
                desktop,
                model,
                runtime,
                project ? { projectId: project.id, deadline: deadline(project) } : undefined,
              )
              if (useApp.getState().modal === popup) close()
              toast('Task submitted for ' + employee.name + '.')
            } catch (error) {
              fail(error instanceof Error ? error.message : 'Unable to reach the execution service.')
            } finally {
              setPending(false)
              request.current = false
            }
            return
          }
          edit((o) => {
            if (live(o)) return
            const task = services.work.assign(
              o,
              employee.id,
              title.trim(),
              [title.trim(), instructions.trim()].filter(Boolean).join('\n'),
              undefined,
              parent?.employeeId,
            )
            if (parent) {
              task.parentId = parent.id
            }
          })
          close()
          toast('Task assigned to ' + employee.name + '.')
        }}
      >
        {parent && <p className="muted">Part of {parent.title}</p>}
        <label className="field">
          Employee
          <select
            required
            value={selected}
            onChange={(e) => {
              select(e.target.value)
              chooseDesktop(undefined)
              setRuntime(undefined)
            }}
          >
            {candidates.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} · {e.role}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Task
          <input
            required
            maxLength={connected ? 320 : undefined}
            value={title}
            placeholder="What needs to be done?"
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label className="field">
          Instructions
          <textarea
            rows={4}
            value={instructions}
            placeholder="Context, requirements, expected outcome"
            onChange={(e) => describe(e.target.value)}
          />
        </label>
        {connected && !parent && org.objectives.length > 0 && (
          <label className="field">
            Project or objective
            <select value={projectId} onChange={(e) => link(e.target.value)}>
              <option value="">No project</option>
              {org.objectives.map((g) => (
                <option value={g.id} key={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {connected && (
          <p className="pe-hint">
            {parent && !candidates.length
              ? 'The assigning employee has no direct reports. Set a manager before delegating.'
              : 'This task will use the approved model connection and employee permissions.'}
          </p>
        )}
        {connected && employee && (
          <AssignmentRuntime key={employee.id} person={employee} value={runtime} set={setRuntime} />
        )}
        {connected && !org.settings.intelligenceModel && <ModelLock value={model} onChange={setModel} />}
        {canUseDesktop && (
          <label className="row">
            <input
              type="checkbox"
              checked={desktop}
              disabled={employee.profile?.desktopMode === 'always'}
              onChange={(e) => chooseDesktop(e.target.checked)}
            />
            Use employee desktop
          </label>
        )}
        {(employee?.paused || org.paused) && (
          <p className="pe-hint">
            {connected ? 'Resume work to submit a task.' : 'This task will wait until work resumes.'}
          </p>
        )}
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          {employee ? (
            <button
              disabled={pending || !title.trim() || (connected && (org.paused || employee.paused))}
              className="primary"
              type="submit"
            >
              {pending ? 'Submitting…' : 'Assign task'}
            </button>
          ) : (
            <button type="button" className="primary" onClick={() => open('appoint')}>
              Appoint employee
            </button>
          )}
        </div>
      </form>
    </Dialog>
  )
}
