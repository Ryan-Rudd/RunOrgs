import { useState } from 'react'
import { Download } from 'lucide-react'
import type { Task } from '../model'
import { edit, go, open, saveText, showChat, useOrg } from '../store'
import { useAssignment, useRecords, label } from './data'
import './intelligence.css'

export function Assignment({ task }: { task: Task }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <details className="intel-assignment" onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>Assignment details</summary>
      {expanded && <Inspection task={task} />}
    </details>
  )
}

function Inspection({ task }: { task: Task }) {
  const org = useOrg(),
    [comment, write] = useState(''),
    [reply, answer] = useState('')
  const { data: query, feedback } = useAssignment(task.id, Number(task.data?.updated || 0))
  const details = query.data
  if (query.isPending) return <p role="status">Opening assignment…</p>
  if (!details)
    return (
      <div className="row">
        <p className="muted grow">
          {query.error?.message || 'No assignment specification is available for this task.'}
        </p>
        <button className="btn" onClick={() => void query.refetch()}>
          Refresh
        </button>
      </div>
    )
  const thread = org.conversations.find(
    (c) =>
      c.id === task.conversationId &&
      c.members.length === 1 &&
      c.members[0] === task.employeeId &&
      !c.archived &&
      !c.sourceId &&
      !c.relationId,
  )
  const questions = details.questions || []
  function draft(text: string) {
    if (!thread) return
    edit((o) => {
      const c = o.conversations.find((c) => c.id === thread.id)
      if (c)
        c.draft = [c.draft, 'Regarding ' + task.title, questions.join('\n'), text].filter(Boolean).join('\n\n')
    })
    showChat(thread.id)
  }
  return (
    <div className="stack">
      <div>
        <h4>Objective{details.depth && <span className="muted"> · {details.depth}</span>}</h4>
        <p>{details.objective}</p>
      </div>
      {details.approach && (
        <div>
          <h4>Approach</h4>
          <p>{details.approach}</p>
        </div>
      )}
      {questions.length > 0 && (
        <div className="stack">
          <Lines title="Questions for you" items={questions} />
          {thread && (
            <>
              <textarea
                rows={2}
                aria-label="Answer questions"
                placeholder="Add your answers for the employee"
                value={reply}
                onChange={(e) => answer(e.target.value)}
              />
              <div className="row">
                <button className="btn" onClick={() => draft(reply.trim())} disabled={!reply.trim()}>
                  Draft reply in chat
                </button>
                <button className="btn" onClick={() => draft('Use your judgment within existing permissions.')}>
                  Use your judgment
                </button>
              </div>
              <small>Both options prepare a draft. You can edit it before sending.</small>
            </>
          )}
        </div>
      )}
      <Lines title="Applied expertise" items={details.expertise} />
      {!!(details.judgment?.length || details.alternatives?.length || details.examples?.length) && (
        <details>
          <summary>Approach and alternatives</summary>
          <div className="stack">
            <Lines title="Assessment and recommendation" items={details.judgment} />
            <Lines title="Alternatives" items={details.alternatives} />
            <Lines title="Professional examples" items={details.examples} />
          </div>
        </details>
      )}
      <Lines title="Deliverables" items={details.deliverables} />
      <Lines title="Verification" items={details.verification} />
      {!!details.quality?.length && (
        <details>
          <summary>Quality review</summary>
          <Lines items={details.quality} />
        </details>
      )}
      {!!details.references?.length && <References ids={details.references} />}
      {details.artifacts?.map((item, index) => (
        <div key={index}>
          <h4>{item.name}</h4>
          {item.at && <small>{new Date(item.at).toLocaleString()}</small>}
          {item.fileId && org.files.some((f) => !f.trashed && f.id === item.fileId) && (
            <button className="btn" onClick={() => open('file', item.fileId)}>
              Open in Files
            </button>
          )}
          {item.text && item.mime === 'image/jpeg' && /^[A-Za-z0-9+/]+=*$/u.test(item.text) && (
            <img className="intel-proof" alt={item.name} src={'data:image/jpeg;base64,' + item.text} />
          )}
          {item.text && item.mime === 'text/html' && (
            <button className="btn" onClick={() => saveText('index.html', item.text!)}>
              <Download /> Download index.html
            </button>
          )}
          {item.text && item.mime !== 'image/jpeg' && (
            <details>
              <summary>View source</summary>
              <pre>{item.text}</pre>
              {item.mime !== 'text/html' && (
                <button
                  className="btn"
                  onClick={() => saveText(item.name.replace(/[^\w.-]/g, '_') + '.txt', item.text!)}
                >
                  <Download /> Download source as text
                </button>
              )}
            </details>
          )}
        </div>
      ))}
      {details.reviews?.map((review, index) => (
        <div key={index}>
          <h4>
            {review.title} · {review.status}
          </h4>
          {review.at && <small>{new Date(review.at).toLocaleString()}</small>}
          <p>{review.summary}</p>
          <Lines items={review.checks} />
        </div>
      ))}
      {details.specification && (
        <details>
          <summary>View specification</summary>
          <pre>{details.specification}</pre>
        </details>
      )}
      {(details.promptVersion || !!details.route?.length) && (
        <details>
          <summary>Model and prompt details</summary>
          {details.promptVersion && <p>Prompt version · {details.promptVersion}</p>}
          <Lines title="Routing" items={details.route} />
        </details>
      )}
      {details.prompt && (
        <details>
          <summary>View generated prompt</summary>
          <pre>{details.prompt}</pre>
        </details>
      )}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (comment.trim() && !feedback.isPending)
            feedback.mutate(comment.trim(), { onSuccess: () => write('') })
        }}
      >
        {details.feedback?.map((item, index) => (
          <div key={index}>
            <small>Owner · {new Date(item.at).toLocaleString()}</small>
            <p>{item.text}</p>
          </div>
        ))}
        <label className="field">
          Owner feedback
          <textarea
            placeholder="Describe a correction or preference"
            value={comment}
            onChange={(e) => write(e.target.value)}
            maxLength={1000}
            rows={2}
            disabled={feedback.isPending}
          />
        </label>
        <small>
          Feedback stays with this assignment. Review proposed changes in Intelligence before employees use them.
        </small>
        {feedback.error && (
          <p className="danger" role="alert">
            {feedback.error.message}
          </p>
        )}
        <div className="row">
          <button className="btn" disabled={!comment.trim() || feedback.isPending}>
            {feedback.isPending ? 'Saving…' : 'Save feedback'}
          </button>
          {feedback.isSuccess && (
            <span role="status" className="muted">
              Saved
            </span>
          )}
          <button type="button" className="btn" onClick={() => go('Intelligence')}>
            Company intelligence
          </button>
        </div>
      </form>
    </div>
  )
}

function References({ ids }: { ids: string[] }) {
  const org = useOrg(),
    query = useRecords()
  return (
    <div>
      <h4>Knowledge references</h4>
      {ids.map((id) => {
        const record = query.data?.records.find((r) => r.id === id)
        const doc = org.knowledge.find((d) => !d.trashed && id.startsWith(d.id + '@'))
        if (record)
          return (
            <details key={id}>
              <summary>
                {record.title} · {label(record.kind)}
              </summary>
              <small>
                Current version {record.version} · {label(record.status)}
              </small>
              <p>{record.text}</p>
            </details>
          )
        if (doc)
          return (
            <button key={id} className="btn" onClick={() => open('knowledge', doc.id)}>
              {doc.name}
            </button>
          )
        return <small key={id}>{query.isPending ? 'Loading reference…' : 'Original reference unavailable'}</small>
      })}
    </div>
  )
}

export function Lines({ title, items }: { title?: string; items?: string[] }) {
  if (!items?.length) return null
  return (
    <div>
      {title && <h4>{title}</h4>}
      <ul className="intel-lines">
        {items.map((value, i) => (
          <li key={i}>{value}</li>
        ))}
      </ul>
    </div>
  )
}
