import { desktopModes } from './DesktopFields'
import { useRef, useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { motion } from 'motion/react'
import { assignLive, live } from '../runtime/client'
import { ModelLock } from '../intelligence/Settings'
import { services } from '../services'
import { close, edit, open, toast, useApp, useOrg } from '../store'
import { Dialog } from '../ui'
import { active, Details, Identity, personName } from './common'
import { newEmployee, saveEmployee, validateEmployee } from './records'
import { Editor, sections } from './Editor'

export function Appoint() {
  const org = useOrg()
  const connected = live(org)
  const source = useApp((s) => s.modal?.id)
  const [draft, setDraft] = useState(() =>
    newEmployee(
      org,
      org.employees.find((e) => e.id === source),
    ),
  )
  const [step, change] = useState(0)
  const [error, setError] = useState('')
  const review = step === sections.length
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
          {review ? (
            <>
              <Identity org={org} person={draft} size={42} />
              <Details
                rows={[
                  ['Department', draft.department],
                  ['Reports to', personName(org, draft.managerId)],
                  ['Purpose', String(draft.profile?.purpose || draft.profile?.responsibilities || '')],
                  [
                    'Model',
                    connected
                      ? 'Shared Hermes configuration'
                      : draft.model || String(draft.profile?.provider || org.settings.provider || 'RunOrgs Demo'),
                  ],
                  [
                    'Computer',
                    connected
                      ? desktopModes[draft.profile?.desktopMode || 'automatic']
                      : String(draft.profile?.computer ?? 'Dedicated'),
                  ],
                  ['Autonomy', draft.autonomy || org.autonomy],
                  ['Schedule', draft.schedule],
                ]}
              />
              <p className="pe-hint">
                {connected ? (
                  <>
                    This creates a private conversation in {org.name}. Hermes will start work when a task or
                    message is submitted.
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
  const [title, set] = useState('')
  const [instructions, describe] = useState('')
  const employee = candidates.find((e) => e.id === selected)
  const [desktopChoice, chooseDesktop] = useState<boolean>()
  const [model, setModel] = useState('')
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
        {connected && (
          <p className="pe-hint">
            {parent && !candidates.length
              ? 'The assigning employee has no direct reports. Set a manager before delegating.'
              : 'This will submit a task to Hermes using the shared model connection.'}
          </p>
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
