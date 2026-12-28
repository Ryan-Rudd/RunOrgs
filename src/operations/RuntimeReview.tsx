import { z } from 'zod'
import { useRef, useState } from 'react'
import { Check, ChevronRight, MessageCircle, ShieldCheck, X } from 'lucide-react'
import { type Approval, type Org } from '../model'
import { useApp, close, toast, showChat, message, open, edit } from '../store'
import { Avatar, Dialog } from '../ui'
import { longDate } from './controls'
import { liveBlock, operationNames, submitDecision } from './live'
import { sameReview } from './policy'

const notes = {
  draft: 'Approving records consent and saves the draft in Files. Delivery is disabled. No message will be sent.',
  research:
    'Approving allows the background service to read this public URL. The task may still fail if the page is unavailable or restricted.',
  delegate: 'Approving authorizes this assignment. Any later sensitive actions are evaluated separately.',
  file: 'Approving authorizes creation of this text file in the company workspace.',
}

// Preserve the coordinator's immutable review payload. Separate each person's
// instructions so text supplied by an employee cannot impersonate the next step.
const assignments = z
  .array(
    z.strictObject({
      step: z.number(),
      after: z.number().optional(),
      name: z.string(),
      id: z.string(),
      instructions: z.string(),
    }),
  )
  .min(1)
  .max(2)
function AssignmentReview({ body }: { body: string }) {
  try {
    const entries = assignments.parse(JSON.parse(body))
    return (
      <div className="stack">
        {entries.map((item) => (
          <section key={item.step}>
            <strong>
              Step {item.step} · {item.name}
            </strong>
            {item.after && <small>After step {item.after}</small>}
            <div className="ops-letter">{item.instructions}</div>
            <details>
              <summary>Employee ID</summary>
              <code>{item.id}</code>
            </details>
          </section>
        ))}
      </div>
    )
  } catch {
    return <div className="ops-letter">{body}</div>
  }
}

export function RuntimeReview({ org, approval }: { org: Org; approval: Approval }) {
  const [snapshot, review] = useState(approval)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revising, revise] = useState(false)
  const [comment, setComment] = useState('')
  const lock = useRef(false)
  const prefs = useApp((s) => s.ws.prefs)
  const pending = approval.status === 'Pending'
  const changed = pending && !sameReview(snapshot, approval)
  const a = pending ? snapshot : approval
  const employee = org.employees.find((e) => e.id === a.employeeId)
  const task = org.tasks.find((t) => t.id === a.taskId)
  const kind = String(a.data?.kind) as keyof typeof operationNames
  const known = Object.hasOwn(operationNames, kind)
  const block = liveBlock(org, a)
  function discuss() {
    const thread = org.conversations.find(
      (c) =>
        c.id === (a.conversationId ?? task?.conversationId) &&
        !c.archived &&
        !c.sourceId &&
        !c.relationId &&
        c.members.length === 1 &&
        c.members[0] === a.employeeId,
    )
    if (thread) showChat(thread.id)
    else message(a.employeeId)
  }
  async function choose(action: 'approve' | 'decline') {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await submitDecision(org.id, a, action)
      const state = useApp.getState()
      if (
        state.locked ||
        state.ws.active !== org.id ||
        state.modal?.name !== 'approval' ||
        state.modal.id !== a.id
      )
        return
      if (action === 'decline' && revising) {
        discuss()
        edit((o) => {
          const c = o.conversations.find(
            (thread) =>
              thread.id === o.chatId &&
              thread.members.length === 1 &&
              thread.members[0] === a.employeeId &&
              !thread.sourceId &&
              !thread.relationId,
          )
          if (c)
            c.draft = [c.draft, 'Please revise “' + a.title + '”. ' + comment.trim()].filter(Boolean).join('\n\n')
        })
        toast('Declined. Review your revision request in chat before sending.')
      } else {
        close()
        toast(
          action === 'decline'
            ? 'Request declined.'
            : kind === 'draft'
              ? 'Consent recorded. Nothing was sent.'
              : 'Approval recorded. Check the task for its outcome.',
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The service did not confirm this decision.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <Dialog
      title={a.title}
      width={660}
      onClose={() => {
        if (!busy) close()
      }}
    >
      <div className="ops ops-review">
        <div className="row">
          {employee && <Avatar person={employee} size={38} />}
          <div className="grow ops-lines">
            <strong>{employee?.name ?? 'Former employee'}</strong>
            <small>
              {org.name} · {known ? operationNames[kind] : a.type}
            </small>
          </div>
          {employee && !employee.archived && (
            <button className="btn" disabled={busy} onClick={discuss}>
              <MessageCircle />
              Discuss
            </button>
          )}
        </div>
        {a.reason && <p>{a.reason}</p>}
        <dl className="ops-meta">
          <div>
            <dt>Requested</dt>
            <dd>{longDate(a.at, prefs)}</dd>
          </div>
          {a.expires && (
            <div>
              <dt>Expires</dt>
              <dd>{longDate(a.expires, prefs)}</dd>
            </div>
          )}
          {a.data?.recipient && (
            <div>
              <dt>{kind === 'research' ? 'URL' : kind === 'file' ? 'File' : 'Recipient'}</dt>
              <dd>{String(a.data.recipient)}</dd>
            </div>
          )}
          {task && (
            <div>
              <dt>Task</dt>
              <dd>
                <button className="ops-link" disabled={busy} onClick={() => open('task', task.id)}>
                  {task.title}
                  <ChevronRight />
                </button>
              </dd>
            </div>
          )}
          <div>
            <dt>Status</dt>
            <dd>{approval.status}</dd>
          </div>
        </dl>
        {typeof a.data?.body === 'string' &&
          (kind === 'delegate' ? (
            <AssignmentReview body={a.data.body} />
          ) : (
            <div className="ops-letter">{a.data.body}</div>
          ))}
        {known && (
          <small className="ops-notice">
            <ShieldCheck />
            {notes[kind]}
          </small>
        )}
        {approval.decision && <p>{approval.decision}</p>}
        {pending && (
          <div className="ops-review-actions">
            {changed ? (
              <div role="alert" className="ops-head">
                This request changed.
                <button
                  className="btn"
                  onClick={() => {
                    review(approval)
                    setComment('')
                    revise(false)
                    setError('')
                  }}
                >
                  Review updated request
                </button>
              </div>
            ) : (
              <>
                {(error || block) && (
                  <p className="ops-amber" role="alert">
                    {error || block}
                  </p>
                )}
                {revising && (
                  <label className="ops-field">
                    What should change?
                    <textarea
                      rows={3}
                      disabled={busy}
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                    />
                    <small>Declining closes this request. You can review and send your feedback in chat.</small>
                  </label>
                )}
                <div className="ops-buttons">
                  {employee && !employee.archived && (
                    <button className="btn" disabled={busy} onClick={() => revise(!revising)}>
                      {revising ? 'Back' : 'Request changes'}
                    </button>
                  )}
                  <span className="grow" />
                  <button
                    className="btn danger"
                    disabled={busy || (revising && !comment.trim())}
                    onClick={() => void choose('decline')}
                  >
                    <X />
                    {revising ? 'Decline and draft feedback' : 'Decline'}
                  </button>
                  {!revising && (
                    <button className="primary" disabled={busy || !!block} onClick={() => void choose('approve')}>
                      <Check />
                      {busy ? 'Waiting for service…' : 'Approve'}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </Dialog>
  )
}
