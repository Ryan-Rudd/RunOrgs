import { useMemo, useState } from 'react'
import { ChevronRight, ArrowUpRight } from 'lucide-react'
import type { Org } from '../model'
import { open, showChat, useApp, useOrg } from '../store'
import { Dialog } from '../ui'
import { openBusiness } from './navigate'
import { askCompany } from './ask/answer'
import type { Citation } from './ask/evidence'
import './ask/ask.css'

const names = {
  task: 'Task',
  objective: 'Objective',
  approval: 'Decision',
  file: 'Document',
  conversation: 'Conversation',
  finance: 'Finance',
  founder: 'Founder',
  apps: 'Apps',
}
const key = (c: Citation) => c.kind + '/' + c.id
export function Ask() {
  const org = useOrg()
  const locked = useApp((s) => s.locked || s.ws.prefs.locked)
  return locked || !org ? null : <LocalAsk key={org.id} org={org} />
}
function LocalAsk({ org }: { org: Org }) {
  const [draft, type] = useState(''),
    [question, set] = useState(''),
    [limit, more] = useState(5),
    [source, pick] = useState('')
  const answer = useMemo(() => (question ? askCompany(org, question) : null), [org, question])
  const current = answer?.citations.find((c) => key(c) === source)
  const area =
    current && (current.kind === 'finance' || current.kind === 'apps' || current.kind === 'founder')
      ? current.kind
      : null
  const ask = (q: string) => {
    type(q)
    set(q.trim())
    more(5)
    pick('')
  }
  function inspect(c: Citation) {
    if (c.kind === 'conversation') showChat(c.id)
    else if (c.kind === 'finance' || c.kind === 'apps' || c.kind === 'founder') pick(key(c))
    else open(c.kind, c.id)
  }
  return (
    <section aria-label="Ask the company" className="company-ask">
      <h3>
        Ask the company <small>Local records only · No AI</small>
      </h3>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          ask(draft)
        }}
      >
        <input
          type="search"
          className="grow"
          maxLength={240}
          aria-label="Company question"
          placeholder="Ask about decisions, work or spending"
          autoComplete="off"
          value={draft}
          onChange={(e) => {
            type(e.target.value)
            set('')
          }}
        />
        <button className="btn primary" disabled={!draft.trim()}>
          Ask
        </button>
      </form>
      {!answer ? (
        <div className="row company-ask-examples">
          {[
            'Which departments are blocked?',
            'Which quotes lack a follow-up?',
            'What changed operating expenses?',
          ].map((q) => (
            <button key={q} onClick={() => ask(q)}>
              {q}
            </button>
          ))}
        </div>
      ) : (
        <div>
          <div role="status">
            <p>{answer.summary}</p>
            <small>{answer.caveat}</small>
          </div>
          {answer.citations.length > 0 && (
            <>
              <h3>Sources · {answer.citations.length}</h3>
              {answer.citations.slice(0, limit).map((c) => (
                <button key={key(c)} className="biz-item" onClick={() => inspect(c)}>
                  <span>
                    {c.title}
                    <small>
                      {names[c.kind]} · {c.detail}
                    </small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </>
          )}
          <div className="row company-ask-actions">
            {answer.citations.length > limit && (
              <button className="btn" onClick={() => more(limit + 15)}>
                Show more sources
              </button>
            )}
            <button className="btn" onClick={() => ask('')}>
              Clear
            </button>
          </div>
          {current && area && (
            <Dialog title={current.title} description={names[area] + ' · ' + org.name} onClose={() => pick('')}>
              <div className="stack">
                <p className="biz-text">{current.detail}</p>
                <button className="btn row" onClick={() => openBusiness(area)}>
                  Open {names[area]} <ArrowUpRight size={15} />
                </button>
              </div>
            </Dialog>
          )}
        </div>
      )}
    </section>
  )
}
