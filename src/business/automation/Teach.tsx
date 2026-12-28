import { useRef, useState } from 'react'
import { GraduationCap } from 'lucide-react'
import { IconButton } from '../../ui'
import { current, edit, useApp } from '../../store'
import type { Session } from '../../computer/desktopSession'
import type { Org, Employee } from '../../model'
import { canRun, fileStep, newRun, perform, secondPrices, step, type DesktopAccess } from './procedure'
import { record } from './registry'
import {
  demonstrate,
  saveTeaching,
  startTeaching,
  supervisedDesktop,
  teachingBody,
  teachingSteps,
  trainingInputs,
  type Lesson,
} from './teaching'
import './teach.css'

export function Teach({ org, person, session }: { org: Org; person: Employee; session: Session }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [lesson, setLesson] = useState<Lesson>()
  const [sample, setSample] = useState(0)
  const [percent, setPercent] = useState('10')
  const [target, setTarget] = useState('')
  const [input, setInput] = useState(secondPrices)
  const [saved, setSaved] = useState(false)
  const access = useRef<DesktopAccess | undefined>(undefined)
  const skills =
    org.automation?.skills.filter(
      (s) => s.body.employeeId === person.id && !s.active && s.body.procedure.some(fileStep),
    ) ?? []
  const selected = skills.find((s) => s.id === target)
  const replay =
    selected?.status === 'Approved' && ['Assisted', 'Supervised', 'Delegated'].includes(selected.body.mode)
  const latest = () => {
    const state = useApp.getState()
    return state.locked ? undefined : current(state.ws)
  }
  const bridge = (play = false) =>
    supervisedDesktop(
      latest,
      org.id,
      play && selected ? selected.body : teachingBody(person.id),
      session.lease,
      session.submit,
      play ? selected : undefined,
    )
  const guard = async (action: () => Promise<void> | void) => {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      await action()
    } catch (error) {
      setMessage(
        error instanceof Error && error.message.length < 200
          ? error.message
          : 'Check access and use non-sensitive sample data.',
      )
    } finally {
      setBusy(false)
    }
  }
  const toggle = () => {
    setOpen(!open)
    setLesson(undefined)
    setMessage('')
    setSaved(false)
    access.current = undefined
  }
  if (!session.lease || session.status?.private) return null
  return (
    <div className="ro-teach">
      <IconButton label="Teach employee" aria-pressed={open} onClick={toggle} disabled={busy}>
        <GraduationCap />
      </IconButton>
      {open && (
        <section className="ro-teach-sheet" aria-label="Teach employee">
          <div className="row">
            <strong>Teach {person.name.split(' ')[0]}</strong>
            <div className="grow" />
            <button onClick={toggle} disabled={busy}>
              Close
            </button>
          </div>
          <p>
            Only the actions below enter this procedure. Typing, screenshots and existing files stay out. Each save
            creates a new text document on this computer.
          </p>
          <fieldset disabled={busy}>
            {!lesson && !saved && (
              <>
                {skills.length > 0 && (
                  <label>
                    Procedure
                    <select value={target} onChange={(e) => setTarget(e.target.value)}>
                      <option value="">New skill</option>
                      {skills.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.body.name} · v{s.version}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Approved sample
                  <select value={sample} onChange={(e) => setSample(Number(e.target.value))}>
                    <option value="0">Packaging prices</option>
                    <option value="1">Parts catalog</option>
                    <option value="2">Packing list</option>
                  </select>
                </label>
                <pre>{trainingInputs[sample]}</pre>
                <button
                  className="btn primary"
                  onClick={() =>
                    void guard(() => {
                      canRun(org, teachingBody(person.id))
                      access.current = bridge()
                      setLesson(startTeaching(sample))
                    })
                  }
                >
                  {selected ? 'Record new version' : 'Start demonstration'}
                </button>
                {replay && (
                  <>
                    <label>
                      New authorized input
                      <textarea maxLength={2000} value={input} onChange={(e) => setInput(e.target.value)} />
                    </label>
                    <p>{selected.body.procedure.map((s) => s.kind).join(' → ')}</p>
                    <button
                      className="btn primary"
                      onClick={() =>
                        void guard(async () => {
                          const r = newRun(selected, 'Replay', input)
                          const check = await perform(selected, { ...r, kind: 'Shadow' })
                          if (check.status !== 'Passed') {
                            edit((o) => {
                              if (o.id === org.id) record(o, { ...check, kind: 'Replay' })
                            })
                            setMessage(check.error || 'No matching input.')
                            return
                          }
                          const result = await perform(selected, r, bridge(true))
                          edit((o) => {
                            if (o.id === org.id) record(o, result)
                          })
                          setMessage(
                            result.status === 'Passed'
                              ? 'Verified ' + result.file + ' · ' + result.output.slice(0, 120)
                              : result.error,
                          )
                        })
                      }
                    >
                      Approve replay on this computer
                    </button>
                  </>
                )}
                {selected && !replay && <p>Test and approve this skill in Business → Automation before replay.</p>}
              </>
            )}
            {lesson && !saved && (
              <>
                <pre>{lesson.cursor.text}</pre>
                <p>{lesson.actions.map((s) => s.kind).join(' → ') || 'Choose the next action.'}</p>
                {!lesson.cursor.file && sample !== 2 && (
                  <label>
                    Price change threshold (%)
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={percent}
                      onChange={(e) => setPercent(e.target.value)}
                    />
                  </label>
                )}
                <div className="row">
                  {teachingSteps
                    .filter((kind) =>
                      kind === 'Compare prices'
                        ? sample !== 2 && !lesson.cursor.file
                        : kind === 'Open document'
                          ? !!lesson.cursor.file && !lesson.actions.some((a) => a.kind === kind)
                          : kind === 'Verify document'
                            ? lesson.actions.some((a) => a.kind === 'Open document') && !lesson.cursor.verified
                            : !lesson.cursor.file,
                    )
                    .map((kind) => (
                      <button
                        key={kind}
                        className="btn"
                        onClick={() =>
                          void guard(async () =>
                            setLesson(await demonstrate(lesson, step(kind, percent), access.current!)),
                          )
                        }
                      >
                        {kind}
                      </button>
                    ))}
                </div>
                {lesson.cursor.verified && (
                  <>
                    <p>Verified against the saved bytes in Mousepad. Future runs use a new input and filename.</p>
                    <button
                      className="btn primary"
                      onClick={() =>
                        void guard(() => {
                          edit((o) => {
                            if (o.id !== org.id) throw Error('Organization changed.')
                            saveTeaching(o, person.id, lesson, selected)
                          })
                          setSaved(true)
                        })
                      }
                    >
                      Save editable skill
                    </button>
                  </>
                )}
              </>
            )}
            {saved && (
              <p role="status">
                Draft saved. Return control, then open Business → Automation to review, test and approve it.
              </p>
            )}
            {message && <p role="status">{message}</p>}
          </fieldset>
        </section>
      )}
    </div>
  )
}
