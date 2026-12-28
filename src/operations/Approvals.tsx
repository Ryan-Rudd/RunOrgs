import { useState } from 'react'
import {
  Check,
  ChevronRight,
  CircleCheck,
  Clock,
  CreditCard,
  Mail,
  MessageCircle,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { Approval, Org } from '../model'
import { useApp, useOrg, switchOrg, open, close, update, toast, showChat, message, go } from '../store'
import { Avatar, Dialog, PageView } from '../ui'
import {
  DateField,
  Empty,
  FilterButton,
  SearchBox,
  Select,
  Tabs,
  contains,
  dayKey,
  shortDate,
  longDate,
  unique,
} from './controls'
import { belongsToMode, usesHermes } from './execution'
import { RuntimeReview } from './RuntimeReview'
import { decide, blockReason, type Decision } from './decision'
import { approvalAction, effectivePolicy, monthSpend } from './policy'

function money(o: Org, amount: number) {
  return (
    (o.currency ?? 'USD') +
    ' ' +
    amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  )
}
const emptyFilters = { company: '', employee: '', department: '', type: '', amount: '', date: '' }

export function Approvals() {
  const active = useOrg()
  const orgs = useApp((s) => s.ws.orgs).filter((org) => usesHermes(org) === usesHermes(active))
  const prefs = useApp((s) => s.ws.prefs)
  const [tab, setTab] = useState('Pending')
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(emptyFilters)
  const [expand, setExpand] = useState(false)
  const org = orgs.find((o) => o.id === filters.company) ?? active
  const people = org.employees
  const approvals = org.approvals.filter((a) => belongsToMode(org, a))
  const filtered = approvals
    .map((a) => ({ a, e: people.find((e) => e.id === a.employeeId) }))
    .filter(
      ({ a, e }) =>
        (tab === 'All' || tab === a.status) &&
        contains(
          search,
          a.title,
          a.reason,
          a.type,
          e?.name,
          String(a.data?.recipient ?? ''),
          a.drafts?.map((d) => d.to).join(' '),
        ) &&
        (!filters.employee || a.employeeId === filters.employee) &&
        (!filters.department || e?.department === filters.department) &&
        (!filters.type || a.type === filters.type) &&
        (!filters.amount || (a.amount ?? 0) >= Number(filters.amount)) &&
        (!filters.date || dayKey(a.at) === filters.date),
    )
    .sort((x, y) => y.a.at - x.a.at)
  const count = Object.values(filters).filter(Boolean).length
  const clear = () => {
    setFilters(emptyFilters)
    setSearch('')
  }
  return (
    <PageView
      title="Approvals"
      actions={
        usesHermes(org) && (
          <button
            className="btn"
            onClick={() => {
              if (org.id !== active.id) switchOrg(org.id)
              go('Intelligence')
            }}
          >
            Review learning proposals
          </button>
        )
      }
    >
      <div className="ops">
        <Tabs
          current={tab}
          options={
            usesHermes(org)
              ? ['Pending', 'Approved', 'Declined', 'Expired', 'All']
              : ['Pending', 'Approved', 'Declined', 'Changes requested', 'Expired', 'All']
          }
          onChange={setTab}
        />
        <div className="ops-toolbar">
          <SearchBox label="Search approvals" query={search} onChange={setSearch} />
          <FilterButton open={expand} onChange={setExpand} count={count} />
        </div>
        {expand && (
          <div className="ops-filters">
            <Select
              label="Company"
              value={org.id}
              items={orgs.map((o) => [o.id, o.name])}
              onChange={(company) => setFilters({ ...emptyFilters, company })}
            />
            <Select
              label="Employee"
              value={filters.employee}
              items={[['', 'All employees'], ...people.map((e): [string, string] => [e.id, e.name])]}
              onChange={(employee) => setFilters({ ...filters, employee })}
            />
            <Select
              label="Department"
              value={filters.department}
              items={[['', 'All departments'], ...unique(people.map((e) => e.department))]}
              onChange={(department) => setFilters({ ...filters, department })}
            />
            <Select
              label="Request type"
              value={filters.type}
              items={[['', 'All types'], ...unique(approvals.map((a) => a.type))]}
              onChange={(type) => setFilters({ ...filters, type })}
            />
            {!usesHermes(org) && (
              <label className="ops-field">
                Minimum amount
                <input
                  type="number"
                  min={0}
                  value={filters.amount}
                  placeholder="Any amount"
                  onChange={(e) => setFilters({ ...filters, amount: e.target.value })}
                />
              </label>
            )}
            <DateField
              label="Requested on"
              value={filters.date}
              onChange={(date) => setFilters({ ...filters, date })}
            />
            <button className="ops-link" onClick={clear}>
              Clear filters
            </button>
          </div>
        )}
        {!!filtered.length && (
          <div className="ops-list">
            {filtered.map(({ a, e }) => (
              <button
                className="ops-entry"
                key={a.id}
                onClick={() => {
                  if (org.id !== active.id) switchOrg(org.id)
                  open('approval', a.id)
                }}
              >
                {e ? <Avatar person={e} size={36} /> : <ShieldCheck />}
                <span className="grow ops-lines">
                  <small className="truncate">
                    {e?.name ?? 'Former employee'} · {a.type}
                    {org.id !== active.id && ' · ' + org.name}
                  </small>
                  <strong>{a.title}</strong>
                  {a.reason && <small className="truncate">{a.reason}</small>}
                </span>
                <span className="ops-lines ops-end">
                  <small>{shortDate(a.at, prefs)}</small>
                  {!!a.amount ? (
                    <span className="row ops-amber">
                      <CreditCard />
                      {money(org, a.amount)}
                    </span>
                  ) : (
                    !!a.drafts?.length && (
                      <span className="row">
                        <Mail />
                        {a.drafts.length} {a.drafts.length === 1 ? 'draft' : 'drafts'}
                      </span>
                    )
                  )}
                  {tab === 'All' && <small>{a.status}</small>}
                </span>
                <ChevronRight className="subtle" />
              </button>
            ))}
          </div>
        )}
        {!filtered.length &&
          (search || count ? (
            <Empty icon={<Search />} title="No matching requests">
              <button className="btn" onClick={clear}>
                Clear filters
              </button>
            </Empty>
          ) : tab === 'Pending' ? (
            <Empty
              icon={<CircleCheck />}
              title={usesHermes(org) ? 'No pending requests.' : "You're all caught up."}
              help={
                usesHermes(org)
                  ? 'This list reflects the last synchronization with the background service.'
                  : 'There are no decisions waiting for your review.'
              }
            />
          ) : (
            <Empty
              icon={<Clock />}
              title="No requests in this view"
              help="Decisions are recorded here as you review requests."
            />
          ))}
      </div>
    </PageView>
  )
}

export function ApprovalDetail({ id }: { id: string }) {
  const o = useOrg()
  const a = o.approvals.find((item) => item.id === id)
  if (!a || !belongsToMode(o, a))
    return (
      <Dialog title="Request unavailable">
        <p className="muted">This request no longer exists in this company.</p>
      </Dialog>
    )
  if (usesHermes(o)) return <RuntimeReview key={o.id + id} org={o} approval={a} />
  return <Review key={id} org={o} approval={a} />
}

function Review({ org: o, approval: a }: { org: Org; approval: Approval }) {
  const prefs = useApp((s) => s.ws.prefs)
  const employee = o.employees.find((e) => e.id === a.employeeId)
  const [selected, setSelected] = useState(a.selected ?? a.drafts?.map((_, i) => i) ?? [])
  const [comment, setComment] = useState('')
  const [mode, setMode] = useState<Decision>('Approved')
  const [error, setError] = useState('')
  const pending = a.status === 'Pending'
  const reason = blockReason(o, a, selected)
  const action = approvalAction(a)
  const policy = employee && action && effectivePolicy(o, employee, action, a.amount)
  const task = o.tasks.find((t) => t.id === a.taskId)
  const d = a.data ?? {}
  const allow = (decision: Decision) => {
    let failure: string | undefined
    update((w) => {
      failure = decide(w, o.id, a, decision, selected, comment)
    })
    if (failure) {
      setError(failure)
      return
    }
    close()
    toast(decision === 'Changes requested' ? 'Changes requested.' : 'Request ' + decision.toLowerCase() + '.')
  }
  function discuss() {
    close()
    if (a.conversationId && o.conversations.some((c) => c.id === a.conversationId)) showChat(a.conversationId)
    else message(a.employeeId)
  }
  const reviewed = d.currencyAtReview ? { ...o, currency: String(d.currencyAtReview) } : o
  const cost = a.amount ? money(reviewed, a.amount) : 'No additional cost'
  const format = (value: unknown) =>
    Array.isArray(value) ? value.join(', ') || 'None' : String(value ?? 'Unspecified')
  const details: [string, unknown][] = [
    [
      'Policy',
      String(d.policyAtDecision ?? policy?.reason ?? 'Owner approval required').replace(/^Policy · /, ''),
    ],
    ['Requested', longDate(a.at, prefs)],
    ['Expires', a.expires ? longDate(a.expires, prefs) : 'No expiration'],
    ['Cost', cost],
  ]
  if (typeof d.decidedAt === 'number') details.push(['Decided', longDate(d.decidedAt, prefs)])
  if (action === 'spending')
    details.push(
      ['Merchant', d.merchant],
      ['Payment method', d.paymentMethod],
      [
        pending ? 'Budget remaining' : 'Budget at review',
        money(
          reviewed,
          Number(d.budgetAtReview ?? Math.max(0, Number(o.settings.monthlyBudget ?? 0) - monthSpend(o))),
        ),
      ],
      ['Recurring', d.recurring ? 'Yes · ' + format(d.renewal) : 'No'],
    )
  if (action === 'publishing') details.push(['Channel', d.service])
  if (action === 'delegate') details.push(['Assigned to', o.employees.find((e) => e.id === d.delegateId)?.name])
  if (action === 'accounts')
    details.push(
      ['Service', d.service],
      ['Email', d.email],
      ['Required data', d.requiredData],
      ['Permissions', d.permissions],
      ['Terms', d.terms],
    )
  if (a.drafts) details.push(['Sending as', d.sender ?? employee?.name])
  if (a.drafts || d.attachments)
    details.push([
      'Attachments',
      Array.isArray(d.attachments)
        ? d.attachments.map((id) => o.files.find((f) => f.id === id)?.name ?? id)
        : 'None',
    ])
  if (task?.dependencies?.length)
    details.push([
      'Depends on',
      task.dependencies.map((id) => o.tasks.find((t) => t.id === id)?.title ?? 'Unavailable'),
    ])
  const count = a.drafts?.length ?? 0
  return (
    <Dialog title={a.title} width={660}>
      <div className="ops ops-review">
        <div className="row">
          {employee && <Avatar person={employee} size={38} />}
          <div className="grow ops-lines">
            <strong>{employee?.name ?? 'Former employee'}</strong>
            <small>
              {a.type} · {o.name}
            </small>
          </div>
          {employee && (
            <button className="btn" onClick={discuss}>
              <MessageCircle /> Discuss
            </button>
          )}
        </div>
        {a.reason && <p>{a.reason}</p>}
        <dl className="ops-meta">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{format(value)}</dd>
            </div>
          ))}
          {task && (
            <div>
              <dt>Task</dt>
              <dd>
                <button className="ops-link" onClick={() => open('task', task.id)}>
                  {task.title} <ChevronRight />
                </button>
              </dd>
            </div>
          )}
        </dl>
        {!!(d.proposedText || d.body) && <div className="ops-letter">{format(d.proposedText ?? d.body)}</div>}
        {!!a.drafts?.length && (
          <section>
            <header className="ops-head">
              <strong>
                {selected.length} of {count} drafts{' '}
                {pending ? 'selected' : a.status === 'Approved' ? 'approved' : 'in request'}
              </strong>
              {pending && (
                <button
                  className="ops-link"
                  onClick={() => setSelected(selected.length === count ? [] : a.drafts!.map((_, i) => i))}
                >
                  {selected.length === count ? 'Deselect all' : 'Select all'}
                </button>
              )}
            </header>
            <div className="ops-drafts">
              {a.drafts.map((draft, i) => (
                <div key={i}>
                  {pending ? (
                    <input
                      type="checkbox"
                      aria-label={'Select ' + draft.to}
                      checked={selected.includes(i)}
                      onChange={(e) =>
                        setSelected(e.target.checked ? [...selected, i] : selected.filter((index) => index !== i))
                      }
                    />
                  ) : (
                    selected.includes(i) && a.status === 'Approved' && <Check className="ops-green" />
                  )}
                  <details className="grow">
                    <summary>
                      <span className="grow ops-lines">
                        <strong>{draft.to}</strong>
                        <small className="truncate">{draft.subject}</small>
                      </span>
                      <ChevronRight />
                    </summary>
                    <div className="ops-letter">
                      <strong>{draft.subject}</strong>
                      <p>{draft.body}</p>
                    </div>
                  </details>
                </div>
              ))}
            </div>
          </section>
        )}
        <small className="ops-notice">
          <ShieldCheck />
          Simulation only. No external messages, purchases or account registrations.
        </small>
        {!pending && <div className="ops-letter">{a.decision || a.status}</div>}
        {(error || (pending && reason)) && (
          <p role="alert" className="ops-amber">
            {error || 'Approval blocked · ' + reason}
          </p>
        )}
        {pending && (
          <div className="ops-review-actions">
            {mode !== 'Approved' && (
              <label className="ops-field">
                {mode === 'Declined' ? 'Reason for declining (optional)' : 'What should change?'}
                <textarea autoFocus rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
              </label>
            )}
            {mode === 'Approved' ? (
              <div className="ops-buttons">
                <button className="btn" onClick={() => setMode('Changes requested')}>
                  Request changes
                </button>
                <span className="grow" />
                <button className="btn danger" onClick={() => setMode('Declined')}>
                  <X />
                  Decline
                </button>
                <button
                  className="primary"
                  disabled={!!reason || (!!count && !selected.length)}
                  onClick={() => allow('Approved')}
                >
                  <Check />
                  Approve{count && selected.length < count ? ' ' + selected.length : ''}
                </button>
              </div>
            ) : (
              <div className="ops-buttons">
                <button
                  className="btn"
                  onClick={() => {
                    setComment('')
                    setMode('Approved')
                  }}
                >
                  Back
                </button>
                <button
                  className="primary"
                  disabled={mode === 'Changes requested' && !comment.trim()}
                  onClick={() => allow(mode)}
                >
                  {mode === 'Declined' ? 'Confirm decline' : 'Request changes'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Dialog>
  )
}
