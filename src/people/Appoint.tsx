import { useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { motion } from 'motion/react'
import { services } from '../services'
import { close, edit, open, toast, useApp, useOrg } from '../store'
import { Dialog } from '../ui'
import { active, Details, Identity, personName } from './common'
import { newEmployee, saveEmployee, validateEmployee } from './records'
import { Editor, sections } from './Editor'

export function Appoint() {
  const org = useOrg()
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
                    draft.model || String(draft.profile?.provider || org.settings.provider || 'RunOrgs Demo'),
                  ],
                  ['Computer', String(draft.profile?.computer ?? 'Dedicated')],
                  ['Autonomy', draft.autonomy || org.autonomy],
                  ['Schedule', draft.schedule],
                ]}
              />
              <p className="pe-hint">
                This AI employee will join {org.name} in demo mode. A private conversation will be created.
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
  const [selected, select] = useState(id || active(org)[0]?.id || '')
  const [title, set] = useState('')
  const [instructions, describe] = useState('')
  const employee = active(org).find((e) => e.id === selected)
  return (
    <Dialog title={parent ? 'Delegate work' : 'Assign task'}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault()
          if (!employee || !title.trim()) return
          edit((o) => {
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
          <select required value={selected} onChange={(e) => select(e.target.value)}>
            {active(org).map((e) => (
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
        {(employee?.paused || org.paused) && <p className="pe-hint">This task will wait until work resumes.</p>}
        <div className="dialog-actions">
          {employee ? (
            <button disabled={!title.trim()} className="primary" type="submit">
              Assign task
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
