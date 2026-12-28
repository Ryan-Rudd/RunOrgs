import { useState } from 'react'
import { ChevronRight, Ellipsis, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { uid, log, type Item, type Options, type Org } from '../model'
import { confirmAction, edit, toast, useOrg } from '../store'
import { Dialog, Menu } from '../ui'
import { Empty, Select, Toggle, unique } from './controls'
import { usesHermes } from './execution'
import { availableAction, capabilities } from './capabilities'
import { actions, effectivePolicy, type Action } from './policy'

function scopeLabel(o: Org, scope: string) {
  if (scope.startsWith('d:')) return scope.slice(2) + ' employees'
  if (scope.startsWith('e:')) return o.employees.find((e) => e.id === scope.slice(2))?.name ?? 'Former employee'
  return 'Any employee'
}
const conditions: Record<string, string> = {
  always: 'Always',
  above: 'Amount exceeds',
  below: 'Amount is at most',
  headcount: 'Employee count reaches',
  exhausted: 'Monthly spending budget exhausted',
}
function summary(o: Org, d: Options) {
  const condition =
    d.condition === 'always'
      ? ''
      : ' · ' + conditions[String(d.condition)] + (d.condition !== 'exhausted' ? ' ' + d.threshold : '')
  const action = usesHermes(o) && availableAction(d.action) ? capabilities[d.action] : actions[d.action as Action]
  return scopeLabel(o, String(d.scope)) + ' · ' + action + condition + ' → ' + d.behavior
}
function editorDefaults(): Item {
  return {
    id: uid(),
    name: '',
    text: '',
    data: {
      scope: 'all',
      action: 'communication',
      condition: 'always',
      threshold: 100,
      behavior: 'Require owner approval',
      priority: 10,
      enabled: true,
    },
  }
}
export function Rules() {
  const o = useOrg()
  const live = usesHermes(o)
  const [draft, select] = useState<Item>()
  const [employee, choose] = useState('')
  const [action, setAction] = useState<Action>('communication')
  const [amount, setAmount] = useState('100')
  const employees = o.employees.filter((e) => !e.archived)
  const e = employees.find((e) => e.id === employee) ?? employees[0]
  const result = e && effectivePolicy(o, e, action, Number(amount))
  const remove = (p: Item) =>
    confirmAction('Remove ' + p.name + '?', 'Any remaining company and employee restrictions still apply.', () => {
      edit((org) => {
        org.policies = org.policies.filter((rule) => rule.id !== p.id)
        log(org, 'Policy removed · ' + p.name, 'Policy', undefined, p.id)
      })
      toast('Policy removed.')
    })
  return (
    <>
      <div className="ops-head">
        <h2>General policies</h2>
        <button className="btn" onClick={() => select(editorDefaults())}>
          <Plus />
          New policy
        </button>
      </div>
      <p className="muted">
        The strictest applicable rule wins. Priority orders rules with the same level of restriction.
      </p>
      {live && (
        <small>
          Company and employee restrictions apply after synchronization. Research and external drafts always
          require review. Message delivery, spending and external tools are disabled.
        </small>
      )}
      {o.policies.length ? (
        <div className="ops-list">
          {o.policies
            .slice()
            .sort((a, b) => Number(b.data?.priority) - Number(a.data?.priority))
            .map((p) => (
              <div className="ops-mail" key={p.id}>
                <button className="ops-entry" onClick={() => select(p)}>
                  <ShieldCheck className={p.data?.enabled === false ? 'subtle' : 'muted'} />
                  <span className="ops-lines grow">
                    <strong>{p.name}</strong>
                    <small>{p.data && summary(o, p.data)}</small>
                  </span>
                  <small>
                    {live &&
                    (!availableAction(p.data?.action) ||
                      p.data?.condition !== 'always' ||
                      p.data?.behavior === 'Allow within company limits')
                      ? 'Unsupported'
                      : p.data?.enabled === false
                        ? 'Off'
                        : 'Enabled'}
                  </small>
                </button>
                <Menu
                  trigger={
                    <button className="ops-more" aria-label="Manage policy">
                      <Ellipsis />
                    </button>
                  }
                  items={[
                    { label: 'Edit policy', icon: Pencil, onSelect: () => select(p) },
                    {
                      label: p.data?.enabled === false ? 'Enable' : 'Disable',
                      icon: ShieldCheck,
                      onSelect: () => {
                        edit((org) => {
                          const rule = org.policies.find((r) => r.id === p.id)
                          if (!rule?.data) return
                          rule.data.enabled = rule.data.enabled === false
                          log(
                            org,
                            (rule.data.enabled ? 'Enabled ' : 'Disabled ') + p.name,
                            'Policy',
                            undefined,
                            p.id,
                          )
                        })
                        toast('Policy updated.')
                      },
                    },
                    { label: 'Remove', icon: Trash2, danger: true, onSelect: () => remove(p) },
                  ]}
                />
              </div>
            ))}
        </div>
      ) : (
        <Empty
          icon={<ShieldCheck />}
          title="No custom policies"
          help="Your autonomy and approval settings still apply."
        />
      )}
      {e && (
        <section className="ops-section">
          <h3>Check effective permissions</h3>
          <div className="ops-columns">
            <Select
              label="Employee"
              value={e.id}
              onChange={choose}
              items={employees.map((person) => [person.id, person.name])}
            />
            <Select
              label="Action"
              value={action}
              onChange={(v) => setAction(v as Action)}
              items={Object.entries(live ? capabilities : actions)}
            />
            {action === 'spending' && (
              <label className="ops-field">
                Amount ({o.currency ?? 'USD'})
                <input type="number" min={0} value={amount} onChange={(event) => setAmount(event.target.value)} />
              </label>
            )}
          </div>
          <div className="ops-policy-result">
            <ShieldCheck />
            <strong>{result.behavior}</strong>
            <ChevronRight />
            {result.reason}
          </div>
          <p className="muted">
            {live
              ? 'Preview based on local settings. The service checks current permissions, scope and task state before execution.'
              : 'This preview covers local company and employee rules. Simulated employees have no access to external services. Individual tasks and resource grants can further restrict access.'}
          </p>
        </section>
      )}
      {draft && <PolicyEditor initial={draft} onClose={() => select(undefined)} />}
    </>
  )
}

function PolicyEditor({ initial, onClose }: { initial: Item; onClose: () => void }) {
  const o = useOrg()
  const live = usesHermes(o)
  const [name, setName] = useState(initial.name)
  const [text, setText] = useState(initial.text ?? '')
  const [data, setData] = useState<Options>({ ...editorDefaults().data, ...initial.data })
  const incompatible =
    live &&
    (!availableAction(data.action) ||
      data.condition !== 'always' ||
      !['Block', 'Require owner approval'].includes(String(data.behavior)))
  const set = (patch: Options) => setData({ ...data, ...patch })
  const scopes: [string, string][] = [
    ['all', 'Any employee'],
    ...unique(o.employees.map((e) => e.department)).map((name): [string, string] => [
      'd:' + name,
      name + ' department',
    ]),
    ...o.employees.filter((e) => !e.archived).map((e): [string, string] => ['e:' + e.id, e.name]),
  ]
  const exists = o.policies.some((p) => p.id === initial.id)
  const policy = { ...initial, name: name.trim(), text: text.trim(), data }
  const preview: Org = { ...o, policies: [...o.policies.filter((p) => p.id !== policy.id), policy] }
  const selected = o.employees.filter(
    (e) =>
      !e.archived && (data.scope === 'all' || data.scope === 'e:' + e.id || data.scope === 'd:' + e.department),
  )
  const matching = selected[0]
  const amount = data.condition === 'above' ? Number(data.threshold) + 1 : Number(data.threshold)
  const effective = matching && effectivePolicy(preview, matching, data.action as Action, amount)
  const allowedConditions = live
    ? [['always', 'Always'] as [string, string]]
    : data.action === 'spending'
      ? Object.entries(conditions)
      : Object.entries(conditions).filter(([key]) => !['above', 'below'].includes(key))
  const numeric = ['above', 'below', 'headcount'].includes(String(data.condition))
  if (incompatible)
    return (
      <Dialog title={initial.name} onClose={onClose}>
        <p>
          This saved rule is outside the restricted employee toolset. To replace it, remove it and create a rule
          for a supported operation.
        </p>
      </Dialog>
    )
  return (
    <Dialog title={exists ? 'Edit policy' : 'New policy'} width={600} onClose={onClose}>
      <form
        className="ops ops-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!policy.name) return
          edit((org) => {
            const idx = org.policies.findIndex((p) => p.id === policy.id)
            policy.at = Date.now()
            if (idx >= 0) org.policies[idx] = policy
            else org.policies.push(policy)
            log(org, (exists ? 'Updated ' : 'Created ') + policy.name, 'Policy', undefined, policy.id)
          })
          onClose()
          toast('Policy saved.')
        }}
      >
        <label className="ops-field">
          Name
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={live ? 'Review new files' : 'Review external purchases'}
          />
        </label>
        <label className="ops-field">
          Description
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What should this policy protect?"
          />
        </label>
        <div className="ops-columns">
          <Select label="When" value={String(data.scope)} onChange={(scope) => set({ scope })} items={scopes} />
          <Select
            label="Attempts to"
            value={String(data.action)}
            onChange={(action) => set({ action, condition: 'always' })}
            items={Object.entries(live ? capabilities : actions)}
          />
          <Select
            label="Where"
            value={String(data.condition)}
            onChange={(condition) => set({ condition })}
            items={allowedConditions}
          />
          {numeric && (
            <label className="ops-field">
              {data.condition === 'headcount' ? 'Employees' : (o.currency ?? 'USD')}
              <input
                required
                type="number"
                min={0}
                step={data.condition === 'headcount' ? 1 : 0.01}
                value={String(data.threshold)}
                onChange={(e) => set({ threshold: e.target.value })}
              />
            </label>
          )}
          <Select
            label="Then"
            value={String(data.behavior)}
            onChange={(behavior) => set({ behavior })}
            items={
              live
                ? ['Require owner approval', 'Block']
                : ['Require owner approval', 'Block', 'Allow within company limits']
            }
          />
          <label className="ops-field">
            Priority
            <input
              required
              min={0}
              max={999}
              type="number"
              value={String(data.priority)}
              onChange={(e) => set({ priority: e.target.value })}
            />
          </label>
          <Toggle label="Enabled" checked={!!data.enabled} onChange={(enabled) => set({ enabled })} />
        </div>
        <div className="ops-letter">
          {summary(o, data)}
          {effective && (
            <p className="muted">
              Example for {matching.name}
              {data.action === 'spending' ? ' at ' + amount + ' ' + (o.currency ?? 'USD') : ''} ·{' '}
              {effective.behavior} ({effective.reason})
            </p>
          )}
        </div>
        <div className="ops-buttons">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={!policy.name}>
            Save policy
          </button>
        </div>
      </form>
    </Dialog>
  )
}
