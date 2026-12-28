import { runtimeCall } from '../runtime/client'
import { displayText } from '../runtime/presentation'
import { z } from 'zod'
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronRight, MessageCircle, ShieldCheck, X } from 'lucide-react'
import { type Approval, type Org } from '../model'
import { useApp, close, toast, showChat, message, open, edit } from '../store'
import { Avatar, Dialog } from '../ui'
import { longDate } from './controls'
import { computerReview, liveBlock, operationNames, submitDecision } from './live'
import { sameReview } from './policy'
import { grantDays, parseSoftwareReview, type SoftwareDecision, type SoftwareReview } from './software'

const notes = {
  draft: 'Approving records consent and saves the draft in Files. Delivery is disabled. No message will be sent.',
  research:
    'Approving allows the background service to read this public URL. The task may still fail if the page is unavailable or restricted.',
  delegate: 'Approving authorizes this assignment. Any later sensitive actions are evaluated separately.',
  file: 'Approving authorizes creation of this text file in the company workspace.',
  desktopResearch:
    'Allow a public read and display its offline text in Firefox. The model provider receives the text for analysis.',
  spreadsheet:
    'Create this table on the employee computer. Take control to review it, save edits and return control. The model provider will receive the saved rows.',
  shareSpreadsheet:
    'Give the named employee read access through Company Drive. The saved rows and employee note will be sent to their model provider.',
  desktopDocument: 'Save this document in Writer on the employee computer. Nothing is sent externally.',
  desktopApp: 'Review this desktop action for this task.',
  application: 'The service checks the approved version on this employee’s computer before continuing this task.',
}

const purposes = {
  'image-edit': 'Edit images',
  'text-compare': 'Compare text',
  'text-view': 'View text',
  'text-edit': 'Edit text',
  'typescript-build': 'Compile a TypeScript project',
  'csv-transform': 'Group and total CSV data',
}
function SoftwareCard({
  review,
  selection,
  update,
  employee,
  pending,
  disabled,
}: {
  review: SoftwareReview
  selection?: SoftwareDecision
  update: (next: SoftwareDecision) => void
  employee: string
  pending: boolean
  disabled: boolean
}) {
  const { request, choices } = review
  const choice = choices.find((item) => item.id === selection?.app) ?? choices[0]
  const { work } = request
  const size =
    choice.size < 1024
      ? choice.size + ' bytes'
      : choice.size < 1048576
        ? (choice.size / 1024).toFixed(1) + ' KiB'
        : (choice.size / 1048576).toFixed(1) + ' MiB'
  return (
    <section className="stack">
      <strong>{purposes[request.capability]}</strong>
      <div className="ops-letter">{request.reason}</div>
      {pending && choices.length > 1 && (
        <label className="ops-field">
          Choose alternative
          <select
            disabled={disabled}
            value={choice.id}
            onChange={(event) => update({ app: event.target.value, remember: false })}
          >
            {choices.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name} · {candidate.change === 'Use' ? 'Installed' : candidate.change}
              </option>
            ))}
          </select>
        </label>
      )}
      <dl className="ops-meta">
        <div>
          <dt>{pending ? 'Application' : 'Proposed application'}</dt>
          <dd>
            {choice.name} · {choice.version}
          </dd>
        </div>
        <div>
          <dt>Package</dt>
          <dd>
            {choice.change === 'Use' ? 'Installed' : choice.change} · {size} · Free
          </dd>
        </div>
        {work.op === 'transformCsv' && (
          <>
            <div>
              <dt>Read</dt>
              <dd>{work.input}</dd>
            </div>
            <div>
              <dt>Calculation</dt>
              <dd>
                Sum {work.column} by {work.group}
              </dd>
            </div>
            <div>
              <dt>New file</dt>
              <dd>{work.output}</dd>
            </div>
          </>
        )}
        {work.op === 'buildTypeScript' && (
          <div>
            <dt>New project</dt>
            <dd>Projects/{work.project}</dd>
          </div>
        )}
        {work.op === 'launch' && (
          <div>
            <dt>Task</dt>
            <dd>Open the application on {employee}’s computer.</dd>
          </div>
        )}
      </dl>
      {work.op === 'buildTypeScript' && (
        <details>
          <summary>Review project source</summary>
          <div className="ops-letter">{work.source}</div>
          {work.html && <div className="ops-letter">{work.html}</div>}
          <small>Compile only. Inspect generated scripts before running or publishing them.</small>
        </details>
      )}
      {pending && choice.change !== 'Use' && (
        <div>
          <label className="row">
            <input
              type="checkbox"
              checked={!!selection?.remember}
              disabled={disabled}
              onChange={(event) => update({ app: choice.id, remember: event.target.checked })}
            />
            Allow similar requests for {grantDays} days
          </label>
          <small>
            Only {employee} can reinstall {choice.name} {choice.version} for this capability at this company. File
            and task approvals still apply.
          </small>
        </div>
      )}
    </section>
  )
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

const reviewRows = z
  .array(z.array(z.string().max(640)).min(1).max(16))
  .min(1)
  .max(80)
const handoff = z.strictObject({ file: z.string(), employeeNote: z.string(), cells: reviewRows })
function SpreadsheetReview({ body, sharing }: { body: string; sharing: boolean }) {
  try {
    const content = JSON.parse(body)
    const share = sharing ? handoff.parse(content) : undefined
    const cells = share?.cells ?? reviewRows.parse(content)
    const columns = Array.from({ length: Math.max(...cells.map((row) => row.length)) }, (_, index) => index)
    return (
      <section className="stack">
        {share && (
          <>
            <strong>Employee note</strong>
            <div className="ops-letter">{share.employeeNote}</div>
          </>
        )}
        <div className="ops-head">
          <strong>{share?.file || 'Proposed spreadsheet'}</strong>
          <small>
            {cells.length} {cells.length === 1 ? 'row' : 'rows'} · {columns.length}{' '}
            {columns.length === 1 ? 'column' : 'columns'}
          </small>
        </div>
        <div className="res-prose" style={{ minWidth: 0, fontSize: 13 }}>
          <table
            aria-label={share?.file || 'Proposed spreadsheet'}
            tabIndex={0}
            style={{ margin: 0, maxHeight: '30vh', borderCollapse: 'collapse', userSelect: 'text' }}
          >
            <thead style={{ position: 'sticky', top: 0, background: 'var(--input)' }}>
              <tr>
                <th scope="col" aria-label="Row number">
                  #
                </th>
                {columns.map((index) => (
                  <th key={index} scope="col" style={{ minWidth: 94 }}>
                    {String.fromCharCode(65 + index)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cells.map((row, index) => (
                <tr key={index}>
                  <th scope="row" className="muted" style={{ background: 'var(--input)' }}>
                    {index + 1}
                  </th>
                  {columns.map((column) => (
                    <td key={column} style={{ verticalAlign: 'top', minWidth: 94, whiteSpace: 'pre-wrap' }}>
                      {row[column] ?? ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    )
  } catch {
    return <div className="ops-letter">{body}</div>
  }
}

// This is the exact pending capture held by the service, never a fresh frame
// from the desktop stream. Keep the bytes local to this mounted review.
function PendingScreenshot({
  org,
  approval,
  viewed,
}: {
  org: Org
  approval: Approval
  viewed: (a?: Approval) => void
}) {
  const [image, setImage] = useState('')
  const [zoom, setZoom] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => () => viewed(undefined), [viewed])
  const fail = () => {
    viewed(undefined)
    setError(true)
    setImage('')
  }
  async function load() {
    if (loading || !approval.taskId) return
    setLoading(true)
    setError(false)
    try {
      const { ws, locked } = useApp.getState()
      const current = ws.orgs.find((o) => o.id === org.id)
      if (
        locked ||
        !current ||
        ws.active !== org.id ||
        !sameReview(
          current.approvals.find((a) => a.id === approval.id),
          approval,
        ) ||
        liveBlock(current, approval)
      )
        throw Error()
      const { image } = await runtimeCall<{ image: string }>('computer', {
        orgId: org.id,
        employeeId: approval.employeeId,
        op: 'reviewFrame',
        taskId: approval.taskId,
        reviewId: approval.id,
      })
      if (typeof image !== 'string' || image.length > 4_000_000 || !/^\/9j\/[a-zA-Z0-9+/]+=*$/.test(image))
        throw Error()
      setImage('data:image/jpeg;base64,' + image)
    } catch {
      fail()
    } finally {
      setLoading(false)
    }
  }
  return image ? (
    <button
      type="button"
      aria-label={zoom ? 'Fit screenshot' : 'Enlarge screenshot'}
      aria-pressed={zoom}
      onClick={() => setZoom(!zoom)}
      style={{
        cursor: zoom ? 'zoom-out' : 'zoom-in',
        padding: 0,
        display: 'grid',
        placeItems: 'center',
        width: '100%',
        background: 'transparent',
      }}
    >
      <img
        alt="Screenshot proposed for this task"
        draggable={false}
        style={{
          width: zoom ? '100%' : 'auto',
          maxWidth: '100%',
          height: 'auto',
          maxHeight: zoom ? 'none' : 'max(150px, calc(90vh - 345px))',
          objectFit: 'contain',
          borderRadius: 8,
          border: '1px solid var(--border)',
        }}
        src={image}
        onLoad={(event) => {
          if (event.currentTarget.naturalWidth && event.currentTarget.naturalHeight) viewed(approval)
          else fail()
        }}
        onError={fail}
      />
    </button>
  ) : (
    <>
      {error && <p role="alert">The screenshot is unavailable. Try again or continue with text.</p>}
      <button className="btn" disabled={loading} onClick={load}>
        {loading ? 'Loading screenshot…' : 'View screenshot'}
      </button>
    </>
  )
}

export function RuntimeReview({ org, approval }: { org: Org; approval: Approval }) {
  const [snapshot, review] = useState(approval)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revising, revise] = useState(false)
  const [comment, setComment] = useState('')
  const [selection, setSelection] = useState<SoftwareDecision>()
  const [viewedFrame, setViewedFrame] = useState<Approval>()
  const lock = useRef(false)
  const prefs = useApp((s) => s.ws.prefs)
  const pending = approval.status === 'Pending'
  const changed = pending && !sameReview(snapshot, approval)
  const a = pending ? snapshot : approval
  const employee = org.employees.find((e) => e.id === a.employeeId)
  const task = org.tasks.find((t) => t.id === a.taskId)
  const kind = String(a.data?.kind) as keyof typeof operationNames
  const scope = computerReview(a)
  const frame = kind === 'desktopApp' && a.data?.frameReview === true
  const software = kind === 'application' ? parseSoftwareReview(a.data?.body) : undefined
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
      await submitDecision(
        org.id,
        a,
        action,
        action === 'approve' && software
          ? (selection ?? { app: software.choices[0].id, remember: false })
          : undefined,
        undefined,
        viewedFrame,
      )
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
          frame && action === 'decline'
            ? 'Screenshot skipped. The task can continue with text.'
            : action === 'decline'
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
      title={software && pending ? 'Review software request' : displayText(a.title, 'Review request')}
      width={frame ? 850 : 660}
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
              {org.name} · {scope?.title || (known ? operationNames[kind] : a.type)}
            </small>
          </div>
          {employee && !employee.archived && (
            <button className="btn" disabled={busy} onClick={discuss}>
              <MessageCircle />
              Discuss
            </button>
          )}
        </div>
        {a.reason && !frame && <p>{a.reason}</p>}
        {frame && pending ? (
          <small>
            {task?.title}
            {task?.title?.length === 80 ? '…' : ''}
          </small>
        ) : (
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
        )}
        {typeof a.data?.body === 'string' &&
          (software ? (
            <SoftwareCard
              review={software}
              selection={selection}
              update={setSelection}
              pending={pending}
              employee={employee?.name || 'This employee'}
              disabled={busy || changed}
            />
          ) : kind === 'delegate' ? (
            <AssignmentReview body={a.data.body} />
          ) : kind === 'spreadsheet' || kind === 'shareSpreadsheet' ? (
            <SpreadsheetReview body={a.data.body} sharing={kind === 'shareSpreadsheet'} />
          ) : (
            <div dir="ltr" className="ops-letter">
              {scope || kind === 'application'
                ? displayText(a.data.body, 'Request details unavailable.')
                : a.data.body}
            </div>
          ))}
        {!!scope?.hosts.length && !block && <p dir="ltr">Employee navigation · {scope.hosts.join(', ')}</p>}
        {known && (
          <small className="ops-notice">
            <ShieldCheck />
            {scope?.notice || notes[kind]}
          </small>
        )}
        {frame && pending && !changed && !block && (
          <PendingScreenshot org={org} approval={a} viewed={setViewedFrame} />
        )}
        {!scope && a.status === 'Approved' && a.data?.rememberRead === true && (
          <button
            className="btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await runtimeCall('decision', {
                  orgId: org.id,
                  id: a.id,
                  version: a.data?.version,
                  action: 'forget',
                })
                toast('Future requests for this URL will need approval.')
              } catch {
                toast('Could not reset this permission. Check that the employee and connection are active.')
              } finally {
                setBusy(false)
              }
            }}
          >
            Ask every time for this URL
          </button>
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
                    setViewedFrame(undefined)
                    setSelection(undefined)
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
                  {employee && !employee.archived && !frame && (
                    <button className="btn" disabled={busy} onClick={() => revise(!revising)}>
                      {revising ? 'Back' : 'Request changes'}
                    </button>
                  )}
                  <span className="grow" />
                  <button
                    className={frame ? 'btn' : 'btn danger'}
                    disabled={busy || (revising && !comment.trim())}
                    onClick={() => void choose('decline')}
                  >
                    <X />
                    {frame
                      ? 'Continue without screenshot'
                      : revising
                        ? 'Decline and draft feedback'
                        : software
                          ? 'Deny'
                          : 'Decline'}
                  </button>
                  {!revising && (
                    <button
                      className="primary"
                      disabled={busy || !!block || (frame && !sameReview(viewedFrame, a))}
                      onClick={() => void choose('approve')}
                    >
                      <Check />
                      {busy
                        ? 'Waiting for service…'
                        : frame
                          ? 'Share this screenshot'
                          : software && selection?.remember
                            ? 'Approve and allow similar requests'
                            : 'Approve'}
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
