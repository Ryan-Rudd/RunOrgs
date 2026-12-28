import { useState, useRef } from 'react'
import { ArrowLeft, ArrowRight, Plus, RefreshCw, SlidersHorizontal, Upload } from 'lucide-react'
import type { MemoryCategory, MemoryKind, MemoryRecord } from '../intelligence-types'
import { go, open, toast, useOrg } from '../store'
import { IconButton, PageView } from '../ui'
import { usesHermes } from '../operations/execution'
import { Find } from '../people/common'
import { label, useRecords } from './data'
import { Editor, type Draft } from './Editor'
import { RecordDetail, RecordRow } from './Record'
import { Library } from './Library'
import { PromptVersions } from './PromptVersions'
import { loadProcedure } from './form'
import './intelligence.css'

const tabs = ['Company', 'Evidence', 'Experiments', 'Preferences', 'Library', 'Review', 'All records'] as const
type Tab = (typeof tabs)[number]
const guidance: Record<Exclude<Tab, 'Company'>, string> = {
  Evidence:
    'Trace the source, confidence and impact of each claim. Mark assumptions explicitly until evidence supports them.',
  Experiments:
    'Define a measurable test before recording results. Link a decision to an approved experiment to keep its rationale.',
  Preferences: 'Review feedback and set standards for a company, department, employee or conversation.',
  Library:
    'Employees select relevant methods automatically. Turn off an optional module to exclude it from future selection.',
  Review: 'Check the source, scope and wording of each proposal before employees can use it.',
  'All records': 'Find a statement, review changes or restore a previous version.',
}
function matches(tab: Tab, r: MemoryRecord) {
  switch (tab) {
    case 'Review':
      return r.status === 'pending'
    case 'Evidence':
      return ['fact', 'observation', 'hypothesis', 'assumption', 'estimate', 'result', 'decision'].includes(r.kind)
    case 'Experiments':
      return r.kind === 'experiment'
    case 'Preferences':
      return ['preference', 'standard', 'correction'].includes(r.kind)
    case 'Library':
      return ['skill', 'example'].includes(r.kind)
    default:
      return true
  }
}

export function Intelligence() {
  const org = useOrg()
  if (!usesHermes(org))
    return (
      <PageView title="Intelligence">
        <p>Open a live organization to manage Intelligence.</p>
      </PageView>
    )
  return <Workspace key={org.id} />
}

function Workspace() {
  const org = useOrg(),
    query = useRecords(),
    records = query.data?.records || []
  const [tab, setTab] = useState<Tab>('Company'),
    [search, find] = useState(''),
    [status, filter] = useState('')
  const [draft, setDraft] = useState<Draft>(),
    [selected, setSelected] = useState<string>()
  const root = useRef<HTMLDivElement>(null)
  const item = records.find((r) => r.id === selected)
  function top() {
    const page = root.current?.closest('.ro-page')
    if (page) page.scrollTop = 0
  }
  function select(id?: string) {
    setSelected(id)
    setDraft(undefined)
    top()
  }
  function edit(value: Draft) {
    setDraft(value)
    top()
  }
  function navigate(t: Tab) {
    setTab(t)
    find('')
    filter('')
    select()
  }
  const pending = records.filter((r) => r.status === 'pending').length
  const visible = records.filter(
    (r) =>
      matches(tab, r) &&
      (!status || r.status === status) &&
      [
        r.kind,
        r.title,
        r.text,
        r.category,
        r.source,
        r.skill?.competency,
        r.evidence?.summary,
        ...(r.skill?.procedure || []),
        ...(r.skill?.verification || []),
        ...(r.skill?.examples || []),
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  const kind: MemoryKind =
    tab === 'Experiments'
      ? 'experiment'
      : tab === 'Preferences'
        ? 'preference'
        : tab === 'Library'
          ? 'skill'
          : 'assumption'
  return (
    <PageView
      title="Intelligence"
      actions={
        !draft &&
        !selected && (
          <>
            <IconButton label="Refresh records" onClick={() => void query.refetch()}>
              <RefreshCw />
            </IconButton>
            <IconButton label="Intelligence settings" onClick={() => open('settings', undefined, 'Intelligence')}>
              <SlidersHorizontal />
            </IconButton>
            <button
              className="primary"
              onClick={() => edit({ seed: { kind, category: kind === 'preference' ? 'preferences' : undefined } })}
            >
              <Plus />
              New {kind === 'assumption' ? 'record' : kind}
            </button>
          </>
        )
      }
    >
      <div className="intel stack" ref={root}>
        {query.error && (
          <div className="row">
            <p role="alert" className="danger grow">
              {query.error.message}
            </p>
            <button className="btn" onClick={() => void query.refetch()}>
              Retry
            </button>
          </div>
        )}
        {draft ? (
          <Editor draft={draft} done={(r) => select(r?.id)} cancel={() => select(selected)} />
        ) : selected ? (
          <>
            <div>
              <button className="intel-link" onClick={() => select()}>
                <ArrowLeft />
                {tab}
              </button>
            </div>
            {item ? (
              <RecordDetail key={item.id} record={item} records={records} select={select} edit={edit} />
            ) : (
              <p className="muted">This record is unavailable.</p>
            )}
          </>
        ) : (
          <>
            <nav className="intel-tabs" aria-label="Intelligence sections">
              {tabs.map((t) => (
                <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => navigate(t)}>
                  {t}
                  {t === 'Review' && pending > 0 && <span>{pending}</span>}
                </button>
              ))}
            </nav>
            {org.settings.intelligenceEnabled === false && (
              <p className="intel-warning">
                Intelligence is off for future assignments. Change this in Intelligence settings.
              </p>
            )}
            {query.isPending && <p role="status">Loading records…</p>}
            {tab === 'Company' ? (
              <>
                {pending > 0 && (
                  <button className="intel-review" onClick={() => navigate('Review')}>
                    {pending} {pending === 1 ? 'record needs' : 'records need'} your review
                    <ArrowRight />
                  </button>
                )}
                <Company records={records} select={select} edit={edit} />
              </>
            ) : (
              <>
                <p className="muted">{guidance[tab]}</p>
                {tab === 'Library' && <PromptVersions />}
                {tab === 'Library' && (
                  <div className="row intel-wrap">
                    <h3 className="grow">Custom methodologies</h3>
                    <ImportProcedure edit={edit} />
                  </div>
                )}
                {(tab !== 'Library' || records.some((r) => matches(tab, r))) && (
                  <div className="row intel-tools">
                    <Find
                      value={search}
                      set={find}
                      placeholder={tab === 'Library' ? 'Search skills' : 'Search records'}
                    />
                    {tab !== 'Review' && (
                      <select aria-label="Record status" value={status} onChange={(e) => filter(e.target.value)}>
                        <option value="">Any status</option>
                        {['pending', 'approved', 'revoked', 'expired'].map((k) => (
                          <option key={k} value={k}>
                            {label(k)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
                {query.data && (
                  <div>
                    {!visible.length && (
                      <p className="intel-empty">
                        {search || status
                          ? 'No matching records.'
                          : tab === 'Review'
                            ? 'All caught up.'
                            : tab === 'Library'
                              ? 'Create a skill or import an authorized procedure.'
                              : 'No records yet. Add one with the button above.'}
                      </p>
                    )}
                    {visible.map((r) => (
                      <RecordRow key={r.id} record={r} select={select} />
                    ))}
                  </div>
                )}
                {tab === 'Library' && (
                  <>
                    <h3>Knowledge library</h3>
                    <Library />
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </PageView>
  )
}

function ImportProcedure({ edit }: { edit: (value: Draft) => void }) {
  const input = useRef<HTMLInputElement>(null),
    org = useOrg()
  async function load(file: File) {
    try {
      if (file.size > 20_000) throw Error()
      const seed = loadProcedure(await file.text())
      edit({ seed })
    } catch {
      toast('Choose an authorized RunOrgs procedure JSON file under 20 KB.')
    }
  }
  return (
    <>
      <input
        ref={input}
        hidden
        type="file"
        accept=".json"
        aria-label={'Import procedure to ' + org.name}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void load(file)
          e.target.value = ''
        }}
      />
      <button className="btn" onClick={() => input.current?.click()}>
        <Upload />
        Import procedure
      </button>
    </>
  )
}

const topics: [string, MemoryCategory, MemoryKind][] = [
  ['Business model', 'identity', 'assumption'],
  ['Target customers', 'customers', 'hypothesis'],
  ['Competitors', 'industry', 'observation'],
  ['Positioning', 'brand', 'hypothesis'],
  ['Brand guidelines', 'brand', 'standard'],
  ['Brand preferences', 'brand', 'preference'],
  ['Financial assumptions', 'economics', 'estimate'],
  ['Objectives', 'strategy', 'standard'],
  ['Risks', 'strategy', 'assumption'],
  ['Strategic decisions', 'strategy', 'decision'],
  ['Business experiments', 'strategy', 'experiment'],
  ['Operating procedures', 'operations', 'skill'],
  ['Lessons learned', 'operations', 'failure'],
  ['Unresolved assumptions', 'strategy', 'hypothesis'],
]
function Company({
  records,
  select,
  edit,
}: {
  records: MemoryRecord[]
  select: (id?: string) => void
  edit: (d: Draft) => void
}) {
  const org = useOrg()
  function group(r: MemoryRecord) {
    if (r.kind === 'experiment') return 'Business experiments'
    if (r.kind === 'decision') return 'Strategic decisions'
    if (r.kind === 'failure' || r.kind === 'correction') return 'Lessons learned'
    if (r.category === 'brand')
      return r.kind === 'preference'
        ? 'Brand preferences'
        : r.kind === 'standard'
          ? 'Brand guidelines'
          : 'Positioning'
    if (r.category === 'strategy' && r.kind === 'assumption') return 'Risks'
    if (r.category === 'strategy' && r.kind === 'hypothesis') return 'Unresolved assumptions'
    return (
      topics.find(([, c]) => r.category === c)?.[0] ||
      (r.kind === 'skill'
        ? 'Operating procedures'
        : r.kind === 'assumption' || r.kind === 'hypothesis'
          ? 'Unresolved assumptions'
          : undefined)
    )
  }
  return (
    <>
      <div className="row intel-wrap">
        <h2 className="grow">{org.name}</h2>
        <button className="btn" onClick={() => open('orgEdit', org.id)}>
          Edit overview
        </button>
      </div>
      <div className="stack">
        {(org.industry || org.stage || org.website) && (
          <small className="muted">{[org.industry, org.stage, org.website].filter(Boolean).join(' · ')}</small>
        )}
        <p className="intel-body">{org.description || 'Describe your business in the overview.'}</p>
        {org.objective && (
          <div>
            <h4>Primary objective</h4>
            <p>{org.objective}</p>
          </div>
        )}
      </div>
      <div className="row intel-wrap">
        <h3 className="grow">Company knowledge</h3>
        <button className="intel-link" onClick={() => go('Knowledge')}>
          Source documents
          <ArrowRight />
        </button>
      </div>
      <small className="muted">
        Approved company records by topic. Use All records for employee, department and conversation scopes.
      </small>
      <div>
        {topics.map(([title, category, kind]) => {
          const rows = records.filter(
            (r) => r.scope === 'company' && r.status === 'approved' && group(r) === title,
          )
          const goals = title === 'Objectives' ? org.objectives.filter((g) => !g.trashed) : []
          const count = rows.length + goals.length
          return (
            <div className="intel-topic" key={title}>
              <div className="row">
                <h4 className="grow">
                  {title}
                  {count > 0 && <span className="muted"> · {count}</span>}
                </h4>
                <button
                  aria-label={'Add to ' + title}
                  className="intel-add"
                  onClick={() => edit({ seed: { category, kind } })}
                >
                  <Plus />
                  Add
                </button>
              </div>
              {goals.map((g) => (
                <p key={g.id}>{g.name}</p>
              ))}
              {rows.map((r) => (
                <RecordRow key={r.id} record={r} select={select} />
              ))}
            </div>
          )
        })}
      </div>
    </>
  )
}
