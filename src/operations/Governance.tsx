import { useState } from 'react'
import {
  BadgeCheck,
  ChevronRight as ChevronRightIcon,
  Banknote,
  CirclePause,
  FileLock2,
  Gauge,
  KeyRound,
  Link2,
  Mail,
  Monitor,
  Shield,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { log, levels, type Org, type Options } from '../model'
import { confirmAction, edit, pauseEmployee, toast, useApp, useOrg } from '../store'
import { PageView } from '../ui'
import { approvalKeys } from '../onboarding/policy'
import { Select, Toggle, unique } from './controls'
import { pauseDepartment, revoke, suspend } from './emergency'
import { requestEmergency } from './live'
import { usesHermes } from './execution'
import { isRestrictedSection, RuntimeControls } from './RuntimeControls'
import { Rules } from './Rules'
import { Relationships } from './Relationships'

const sections = {
  'General policies': Shield,
  Autonomy: Gauge,
  Approvals: BadgeCheck,
  'Financial controls': Banknote,
  Communications: Mail,
  Accounts: KeyRound,
  'Computer access': Monitor,
  'Data access': FileLock2,
  'Employee management': Users,
  'Cross-company access': Link2,
  'Emergency controls': TriangleAlert,
}
const autonomy = [
  'Employees research and propose actions. You authorize execution.',
  'Internal tasks can proceed. External actions and significant changes require owner approval.',
  'Employees may perform approved categories of work within their permissions.',
  'Employees may pursue permitted objectives within policy and resource limits.',
]

export function Governance({ tab }: { tab?: string }) {
  const live = usesHermes(useOrg())
  const [active, set] = useState(
    () =>
      Object.keys(sections).find((name) => name.toLowerCase().startsWith(tab?.toLowerCase() ?? '')) ??
      'General policies',
  )
  return (
    <PageView title="Governance">
      <div className="ops ops-governance">
        <nav aria-label="Governance settings">
          {Object.entries(sections).map(([name, Icon]) => (
            <button key={name} aria-current={active === name ? 'page' : undefined} onClick={() => set(name)}>
              <Icon />
              {name}
            </button>
          ))}
        </nav>
        <section className="ops-content" key={active}>
          {live && isRestrictedSection(active) ? (
            <RuntimeControls section={active} />
          ) : active === 'General policies' ? (
            <Rules />
          ) : active === 'Cross-company access' ? (
            <Relationships />
          ) : active === 'Emergency controls' ? (
            <Emergency />
          ) : (
            <Settings section={active} />
          )}
        </section>
      </div>
    </PageView>
  )
}

function Emergency() {
  const o = useOrg()
  const companies = useApp((s) => s.ws.orgs)
  const [pending, pendingChange] = useState(false)
  const live = usesHermes(o)
  async function emergency(paused: boolean, orgId?: string) {
    pendingChange(true)
    try {
      await requestEmergency(paused, orgId)
    } finally {
      pendingChange(false)
    }
  }
  const everyone = companies.every((org) => org.paused)
  const [who, select] = useState('')
  const [dep, department] = useState('')
  const people = o.employees.filter((e) => !e.archived)
  const employee = people.find((e) => e.id === who) ?? people[0]
  const departments = unique(people.map((e) => e.department))
  const group = departments.includes(dep) ? dep : departments[0]
  const paused = people.filter((e) => e.department === group).every((e) => e.paused)
  function run(fn: (org: Org) => void) {
    edit(fn)
    toast(live ? 'Local restrictions saved. Pending synchronization.' : 'Emergency controls updated.')
  }
  return (
    <>
      <h2>Emergency controls</h2>
      <p className="muted">
        {live
          ? 'A pause blocks new work and requests cancellation. Check Activity for outstanding operations. Employee and department changes take effect after synchronization.'
          : 'Pausing stops local work. Individual holds stay in effect when a company resumes.'}
      </p>
      <div className="ops-limit">
        <span>All companies</span>
        <button
          className={'btn ' + (everyone ? '' : 'danger')}
          disabled={pending}
          onClick={() => void emergency(!everyone)}
        >
          <CirclePause />
          {everyone ? 'Resume all companies' : 'Pause all companies'}
        </button>
      </div>
      <div className="ops-limit">
        <span>{o.name}</span>
        <button
          className="btn"
          disabled={pending}
          onClick={() =>
            live
              ? void emergency(!o.paused, o.id)
              : run((org) => {
                  org.paused = !org.paused
                  log(org, org.paused ? 'Paused organization' : 'Resumed organization', 'Emergency controls')
                })
          }
        >
          {o.paused ? 'Resume' : 'Pause'} organization
        </button>
      </div>
      {employee && (
        <div className="ops-limit">
          <Select
            bare
            label="Employee"
            items={people.map((e) => [e.id, e.name])}
            value={employee.id}
            onChange={select}
          />
          <button className="btn" onClick={() => pauseEmployee(employee.id)}>
            {employee.paused ? 'Resume' : 'Pause'} employee
          </button>
        </div>
      )}
      {group && (
        <div className="ops-limit">
          <Select bare label="Department" items={departments} value={group} onChange={department} />
          <button className="btn" onClick={() => run((org) => pauseDepartment(org, group, !paused))}>
            {paused ? 'Resume' : 'Pause'} department
          </button>
        </div>
      )}
      <Toggle
        label="Suspend external communications"
        checked={!!o.settings.suspendCommunication}
        onChange={(v) => run((org) => suspend(org, 'communications', v))}
      />
      {live ? (
        <p className="muted">
          Purchases and authenticated integrations are already blocked. The communication hold also prevents new
          draft proposals.
        </p>
      ) : (
        <>
          <Toggle
            label="Suspend spending"
            checked={!!o.settings.suspendSpending}
            onChange={(v) => run((org) => suspend(org, 'spending', v))}
          />
          <div className="ops-limit">
            <span>Reset access grants</span>
            <button
              className="btn danger"
              onClick={() =>
                confirmAction(
                  'Revoke connected resources?',
                  'Disconnect all integrations, clear vault and file grants and revoke outbound relationships for ' +
                    o.name +
                    '. Restoring access requires new grants.',
                  () => run(revoke),
                )
              }
            >
              Revoke connected resources
            </button>
          </div>
        </>
      )}
    </>
  )
}

const fields: Record<string, [string, string, ('flag' | 'number' | 'text')?, string?][]> = {
  'Financial controls': [
    ['spendingEnabled', 'Allow simulated spending', 'flag', 'Real transactions are unavailable.'],
    ['monthlyBudget', 'Monthly business spending limit', 'number'],
    ['aiBudget', 'Monthly AI budget', 'number'],
    ['computerBudget', 'Computer infrastructure budget', 'number'],
    ['maxTransaction', 'Maximum individual purchase', 'number'],
    ['approvalThreshold', 'Approval threshold', 'number'],
    ['allowRecurring', 'Allow recurring purchases', 'flag'],
    ['merchants', 'Approved merchants', 'text', 'All merchants'],
    ['restrictedCategories', 'Restricted categories', 'text', 'None'],
  ],
  Communications: [
    ['approveCommunications', 'Require approval for external messages', 'flag'],
    ['approvePublishing', 'Require approval for public content', 'flag'],
    ['allowedDomains', 'Allowed recipient domains', 'text', 'All domains'],
    ['dailyLimit', 'Daily message limit', 'number'],
  ],
  Accounts: [
    ['approveAccounts', 'Require approval for new accounts', 'flag'],
    ['approveAgreements', 'Review agreements', 'flag'],
    ['managedEmail', 'Require company email', 'flag'],
    ['allowedServices', 'Approved services', 'text', 'Any service'],
  ],
  'Computer access': [
    ['computerLimit', 'Maximum concurrent computers', 'number'],
    ['isolated', 'Require isolated sessions', 'flag'],
    ['clipboard', 'Allow clipboard sharing', 'flag'],
    ['transfer', 'Allow file transfer', 'flag'],
    ['approvedSites', 'Approved sites', 'text', 'None'],
  ],
  'Data access': [
    ['approveDeletion', 'Review deletion of important files', 'flag'],
    ['approvePermissions', 'Review permission changes', 'flag'],
    ['approveSharing', 'Review cross-company sharing', 'flag'],
    ['excludePrivate', 'Restrict confidential files to owner', 'flag'],
  ],
  'Employee management': [
    ['maxEmployees', 'Maximum concurrent employees', 'number'],
    ['approveAppointments', 'Review new appointments', 'flag'],
    ['approvePermissions', 'Review permission changes', 'flag'],
  ],
  Approvals: Object.entries(approvalKeys).map(([key, label]) => [key, label, 'flag']),
}
function Settings({ section }: { section: string }) {
  const o = useOrg()
  const live = usesHermes(o)
  const currentFields: (typeof fields)[string] =
    live && section === 'Approvals'
      ? [
          ['approveDelegation', 'Require approval before delegation', 'flag'],
          ['approveFiles', 'Require approval for new text files', 'flag'],
        ]
      : live && section === 'Communications'
        ? [['suspendCommunication', 'Suspend external draft proposals', 'flag']]
        : fields[section]
  const [draft, set] = useState<Options>({})
  const [caps, setCaps] = useState<Record<string, string>>({})
  const [level, select] = useState(o.autonomy)
  const [error, fail] = useState('')
  const settings: Options = {
    maxEmployees: 10,
    monthlyBudget: 0,
    maxTransaction: 0,
    aiBudget: 0,
    ...o.settings,
    ...draft,
  }
  const financial = section === 'Financial controls'
  const spending = Number(settings.monthlyBudget ?? 0)
  const total = Number(settings.maxTransaction ?? 0)
  const permission = section === 'Approvals'
  const restricted = level === 'Advisory' || level === 'Supervised'
  const dirty = !!Object.keys(draft).length || !!Object.keys(caps).length || level !== o.autonomy
  const employees = o.employees.filter((e) => !e.archived)
  const entries = [
    ...employees.map((e) => ({ name: e.name, id: e.id, amount: e.permissions?.spendingLimit })),
    ...o.departments.map((d) => ({ name: d.name + ' department', id: d.id, amount: d.data?.budget })),
  ]
  return (
    <form
      className="ops-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (financial && spending < total) {
          fail('The transaction limit cannot exceed the monthly spending limit.')
          return
        }
        fail('')
        edit((org) => {
          for (const [key, value] of Object.entries(draft)) {
            const type = currentFields?.find(([name]) => name === key)?.[2]
            if (type === 'number' && value === '') delete org.settings[key]
            else
              org.settings[key] =
                type === 'number' ? Number(value) : typeof value === 'string' ? value.trim() : value
          }
          if (section === 'Autonomy') org.autonomy = level
          for (const [id, amount] of Object.entries(caps)) {
            const e = org.employees.find((person) => person.id === id)
            const d = org.departments.find((item) => item.id === id)
            if (e) {
              e.permissions ??= {}
              if (amount === '') delete e.permissions.spendingLimit
              else e.permissions.spendingLimit = Number(amount)
            } else if (d) {
              d.data ??= {}
              if (amount === '') delete d.data.budget
              else d.data.budget = Number(amount)
            }
          }
          log(org, section + ' updated', 'Policy')
        })
        set({})
        setCaps({})
        toast(
          live
            ? 'Settings saved locally. The service applies them on synchronization.'
            : 'Governance settings saved.',
        )
      }}
    >
      <div className="ops-head ops-save">
        <h2>{section}</h2>
        <div className="ops-buttons">
          {dirty && (
            <button
              className="btn"
              type="button"
              onClick={() => {
                set({})
                setCaps({})
                select(o.autonomy)
                fail('')
              }}
            >
              Discard
            </button>
          )}
          <button className="primary" disabled={!dirty}>
            Save changes
          </button>
        </div>
      </div>
      {!!error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
      {financial && (
        <p className="muted">
          Monthly limits in {o.currency ?? 'USD'}. AI usage and computer allocation are separate from business
          spending. Use commas to separate merchants and categories.
        </p>
      )}
      {live && permission && (
        <p className="muted">
          Public research and external drafts always require approval. Draft approval records consent only. More
          restrictive company or employee policies still apply.
        </p>
      )}
      {live && section === 'Communications' && (
        <p className="muted">
          Employees can propose drafts for review. Sending messages and publishing are disabled.
        </p>
      )}
      {!live && permission && (
        <p className="muted">
          Require your approval before these actions.{' '}
          {restricted && level + ' autonomy still requires review even if you turn an option off.'}
        </p>
      )}
      {!live &&
        ['Accounts', 'Computer access', 'Data access', 'Employee management', 'Communications'].includes(
          section,
        ) && (
          <p className="muted">
            Configure restrictions for this company. External accounts, network controls and provider quotas
            require connected infrastructure. Separate list entries with commas.
          </p>
        )}
      {section === 'Autonomy' && (
        <>
          <p className="muted">
            {live
              ? 'Advisory requires review of all supported employee operations. No level grants access to external tools, payments or delivery.'
              : 'Employee and conversation settings cannot exceed this level.'}
          </p>
          <fieldset>
            {levels.map((item, i) => (
              <label className="ops-toggle" key={item}>
                <span>
                  {item}
                  <small>
                    {live && i > 0
                      ? [
                          '',
                          'Review protected operations before execution.',
                          'Delegate within company and employee policies.',
                          'Operate only within the restricted employee toolset.',
                        ][i]
                      : autonomy[i]}
                  </small>
                </span>
                <input type="radio" name="autonomy" checked={level === item} onChange={() => select(item)} />
              </label>
            ))}
          </fieldset>
        </>
      )}
      <div>
        {currentFields?.map(([key, label, type, hint]) => {
          const value = settings[key]
          if (type === 'flag')
            return (
              <Toggle
                key={key}
                label={label}
                checked={
                  value == null
                    ? (!live && key.startsWith('approve')) ||
                      ['isolated', 'managedEmail', 'excludePrivate'].includes(key)
                    : !!value
                }
                onChange={(v) => set({ ...draft, [key]: v })}
                help={hint}
              />
            )
          const required = ['maxEmployees', 'monthlyBudget', 'maxTransaction', 'aiBudget'].includes(key)
          return (
            <label key={key} className="ops-limit">
              {label}
              <input
                aria-label={label}
                type={type}
                required={required}
                placeholder={hint ?? (required ? '0' : 'No limit')}
                min={key === 'maxEmployees' ? 1 : 0}
                step={financial ? 0.01 : 1}
                value={String(value ?? '')}
                onChange={(event) => set({ ...draft, [key]: event.target.value })}
              />
            </label>
          )
        })}
      </div>
      {financial && !!entries.length && (
        <details className="ops-caps">
          <summary>
            Employee and department limits <ChevronRightIcon />
          </summary>
          {entries.map((item) => (
            <label key={item.id} className="ops-limit">
              {item.name}
              <input
                aria-label={item.name + ' spending limit'}
                type="number"
                min={0}
                step={0.01}
                placeholder="Inherit"
                value={caps[item.id] ?? String(item.amount ?? '')}
                onChange={(ev) => setCaps({ ...caps, [item.id]: ev.target.value })}
              />
            </label>
          ))}
        </details>
      )}
    </form>
  )
}
