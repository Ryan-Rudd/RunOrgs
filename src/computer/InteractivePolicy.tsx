import { WorkStyle } from './WorkStyle'
import { useId, useState } from 'react'
import { log, type Org, type Employee, type Options } from '../model'
import { edit, toast } from '../store'
import { ruleApplies } from '../operations/policy'
import {
  interactivePolicy,
  isComputerMode,
  type ComputerMode,
  type ComputerScope,
} from '../operations/computerPolicy'
import './interactivePolicy.css'

const scopes = [
  {
    key: 'computerPublic',
    action: 'search',
    capability: 'browse',
    label: 'Public browsing and search',
    hint: 'Search terms go to the site. Desktop apps share public HTTPS during browsing. Domain restrictions apply.',
  },
  {
    key: 'computerScratch',
    action: 'scratch',
    capability: 'files',
    label: 'New office drafts',
    hint: 'Start a fresh document in an office app. Existing files are outside this permission.',
  },
] as const
const options = { ask: 'Always ask', automatic: 'Automatic', blocked: 'Blocked' } as const
const valueFor = (options: Options | undefined, key: ComputerScope) => {
  const value = options?.[key]
  return value === undefined ? '' : isComputerMode(value) ? value : 'invalid'
}

type Scope = (typeof scopes)[number]
type Choice = ComputerMode | ''

function previewComputerPolicy(org: Org, employee: Employee, scope: Scope) {
  const current = interactivePolicy(org, employee, scope.action)
  if (current.blocked) return current.reason.startsWith('Blocked') ? current.reason : 'Blocked · ' + current.reason
  const rules = org.policies.filter((r) => ruleApplies(r, org, employee, scope.capability, 0))
  const block = rules.find((r) => r.data?.behavior === 'Block')
  if (block) return 'Blocked by rule · ' + block.name
  const approval = rules.find((r) => r.data?.behavior === 'Require owner approval')
  if (approval) return 'Approval required by rule · ' + approval.name
  return (current.review ? 'Approval required · ' : 'Automatic · ') + current.reason
}

function PolicyFields({
  org,
  employee,
  values,
  change,
}: {
  org: Org
  employee?: Employee
  values?: Options
  change: (key: ComputerScope, value: Choice) => void
}) {
  const id = useId()
  return (
    <>
      {scopes.map((scope) => {
        const { key, label, hint } = scope
        const value = valueFor(values, key)
        const company = valueFor(org.settings, key)
        const locked = company === 'ask' || company === 'blocked' || company === 'invalid'
        const grants = employee
          ? 0
          : org.employees.filter((e) => !e.archived && e.permissions?.[key] === 'automatic').length
        const help = id + key
        return (
          <label key={key} className="ro-interactive-row">
            <span>
              {label}
              <small id={help}>{hint}</small>
              {employee && (
                <small id={help + '-result'} aria-live="polite">
                  {previewComputerPolicy(org, employee, scope)}
                </small>
              )}
              {grants > 0 && (
                <small>
                  {grants === 1 ? 'One employee has' : grants + ' employees have'} an individual Automatic setting.
                </small>
              )}
            </span>
            <select
              aria-label={label}
              aria-describedby={employee ? help + ' ' + help + '-result' : help}
              value={value}
              onChange={(e) => {
                const selected = e.target.value
                if (selected === '' || isComputerMode(selected)) change(key, selected)
              }}
            >
              {value === 'invalid' && (
                <option value="invalid" disabled>
                  Invalid · blocked
                </option>
              )}
              <option value="">{employee ? 'Inherit company' : 'Use work style'}</option>
              <option value="ask">{options.ask}</option>
              <option value="automatic" disabled={org.settings.employeeDesktop !== true || (!!employee && locked)}>
                {options.automatic}
              </option>
              <option value="blocked">{options.blocked}</option>
            </select>
          </label>
        )
      })}
      <p>
        Automatic access never covers sign-in, private pages, payments, sending, publishing, deletion or
        installation.
      </p>
    </>
  )
}

export function EmployeeComputerPolicy({
  org,
  person,
  set,
}: {
  org: Org
  person: Employee
  set: (employee: Employee) => void
}) {
  return (
    <section className="ro-interactive" aria-label="Employee computer approvals">
      <h4>Interactive computer approvals</h4>
      <p>These choices apply to desktop assignments. Company rules and tool permissions still apply.</p>
      <PolicyFields
        org={org}
        employee={person}
        values={person.permissions}
        change={(key, value) => {
          const permissions = { ...person.permissions }
          if (value) permissions[key] = value
          else delete permissions[key]
          set({ ...person, permissions })
        }}
      />
    </section>
  )
}

export function ComputerPolicySummary({ org, person }: { org: Org; person: Employee }) {
  return (
    <div className="ro-interactive">
      {scopes.map((scope) => (
        <p key={scope.key}>
          {scope.label} · {previewComputerPolicy(org, person, scope)}
        </p>
      ))}
    </div>
  )
}

function CompanyFields({ org }: { org: Org }) {
  const [pending, setPending] = useState<Partial<Record<ComputerScope, Choice>>>({})
  const values = { ...org.settings }
  const changes = scopes.filter(
    ({ key }) => pending[key] !== undefined && pending[key] !== valueFor(org.settings, key),
  )
  for (const { key } of changes) {
    const next = pending[key]
    if (next) values[key] = next
    else delete values[key]
  }
  function save() {
    let saved = false
    edit((o) => {
      if (o.id !== org.id || o.settings.employeeDesktop !== org.settings.employeeDesktop || !changes.length) return
      if (changes.some(({ key }) => valueFor(o.settings, key) !== valueFor(org.settings, key))) return
      for (const { key } of changes) {
        const value = pending[key]
        if (value) o.settings[key] = value
        else delete o.settings[key]
      }
      log(
        o,
        'Computer approvals updated · ' +
          changes
            .map(({ label, key }) => {
              const value = pending[key]
              return label + ' · ' + (value ? options[value] : 'Use work style')
            })
            .join(' / '),
        'Computer',
      )
      saved = true
    })
    if (saved) setPending({})
    toast(
      saved
        ? 'Computer approvals saved. Changes take effect when the execution host syncs.'
        : 'Settings changed. Check the current company and try again.',
    )
  }
  return (
    <div className="ro-interactive-editor">
      <WorkStyle org={org} />
      {org.settings.employeeDesktop !== true && (
        <p>Desktop actions are off. You can review and revoke saved access here before enabling them.</p>
      )}
      <p>
        Work style applies where no explicit permission is set. Always ask and Blocked apply to everyone. Automatic
        skips review for eligible employees, including future hires.
      </p>
      <PolicyFields org={org} values={values} change={(key, value) => setPending({ ...pending, [key]: value })} />
      <div className="row">
        <button className="primary" type="button" onClick={save} disabled={!changes.length}>
          Save computer approvals
        </button>
        {!!changes.length && (
          <button className="btn" type="button" onClick={() => setPending({})}>
            Discard
          </button>
        )}
      </div>
    </div>
  )
}

export function CompanyComputerPolicy({ org }: { org: Org }) {
  const summary = scopes.map(({ key }) => {
    const value = valueFor(org.settings, key)
    return value === 'invalid' ? 'Invalid · blocked' : value ? options[value] : 'Use work style'
  })
  return (
    <details className="ro-interactive">
      <summary>
        Computer approvals{' '}
        <span>
          Web · {summary[0]} &nbsp; / &nbsp; Drafts · {summary[1]}
        </span>
      </summary>
      <CompanyFields key={JSON.stringify([org.id, org.settings.employeeDesktop, ...summary])} org={org} />
    </details>
  )
}
