import { DesktopFields } from './DesktopFields'
import { useId } from 'react'
import { ShieldCheck } from 'lucide-react'
import { levels, type Employee, type Options } from '../model'
import { live } from '../runtime/client'
import { RuntimeModel } from './RuntimeModel'
import { useApp, useOrg } from '../store'
import { BotPicker } from '../Bot'
import { effectivePolicy } from '../operations/policy'
import { availableAction, capabilities } from '../operations/capabilities'
import { canReportTo } from './hierarchy'
import { active, Choices, departments, list, unique } from './common'
import { days, schedules, templates, timeZones } from './roles'

export const sections = [
  'Identity',
  'Responsibilities',
  'Intelligence',
  'Working environment',
  'Permissions',
  'Schedule',
]
const actions = [
  ['delegate', 'Delegate work'],
  ['browse', 'Browse websites'],
  ['appoint', 'Appoint employees'],
  ['spending', 'Make purchases'],
  ['communication', 'Communicate externally'],
  ['accounts', 'Create accounts'],
  ['publishing', 'Publish content'],
  ['files', 'Manage files'],
  ['sharing', 'Share across companies'],
] as const

export function Editor({
  section,
  person,
  set,
}: {
  section: string
  person: Employee
  set: (p: Employee) => void
}) {
  const org = useOrg()
  const connected = live(org)
  const appointing = useApp((s) => s.modal?.name === 'appoint')
  const providers = useApp((s) => s.ws.providers)
  const id = useId()
  const profile = person.profile ?? {}
  const perms = person.permissions ?? {}
  const patch = (key: string, value: Options[string]) => set({ ...person, profile: { ...profile, [key]: value } })
  const field = (key: string, label: string, placeholder = '', multiline = false) => (
    <label key={key} className="field">
      {label}
      {multiline ? (
        <textarea
          rows={3}
          value={String(profile[key] ?? '')}
          placeholder={placeholder}
          onChange={(e) => patch(key, e.target.value)}
        />
      ) : (
        <input
          value={String(profile[key] ?? '')}
          placeholder={placeholder}
          onChange={(e) => patch(key, e.target.value)}
        />
      )}
    </label>
  )
  const numeric = (key: string, label: string, min = 0, step = 1) => (
    <label className="field">
      {label}
      <input
        type="number"
        min={min}
        step={step}
        max={1e9}
        value={String(profile[key] ?? '')}
        placeholder="Inherit"
        onChange={(e) => patch(key, e.target.value === '' ? '' : Number(e.target.value))}
      />
    </label>
  )

  if (section === 'Identity') {
    const selected = templates.find((t) => t[1] === person.role)
    return (
      <div className="stack">
        <div className="pe-name row">
          <BotPicker value={person.photo} seed={person.id} onChange={(photo) => set({ ...person, photo })} />
          <label className="field grow">
            Name
            <input
              required
              pattern=".*\S.*"
              value={person.name}
              placeholder="Full name"
              onChange={(e) => set({ ...person, name: e.target.value })}
            />
          </label>
        </div>
        {!connected && (
          <label className="field">
            Role template
            <select
              value={selected?.[0] ?? ''}
              onChange={(e) => {
                const template = templates.find((t) => t[0] === e.target.value)
                if (!template)
                  return set({ ...person, role: '', profile: { ...profile, responsibilities: '', success: '' } })
                const [, role, department, responsibilities, success] = template
                set({ ...person, role, department, profile: { ...profile, responsibilities, success } })
              }}
            >
              <option value="">Custom role</option>
              {templates.map(([name, role]) => (
                <option key={name} value={name}>
                  {name === role ? name : name + ' · ' + role}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          Position
          <input
            required
            pattern=".*\S.*"
            placeholder="Job title"
            value={person.role}
            onChange={(e) => set({ ...person, role: e.target.value })}
          />
        </label>
        <div className="pe-pair">
          <label className="field">
            Department
            <input
              list={id}
              value={person.department ?? ''}
              placeholder="Choose or type"
              onChange={(e) => set({ ...person, department: e.target.value })}
            />
            <datalist id={id}>
              {unique([...departments(org), ...(connected ? [] : templates.map((t) => t[2]))]).map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </label>
          <label className="field">
            Reports to
            <select value={person.managerId || ''} onChange={(e) => set({ ...person, managerId: e.target.value })}>
              <option value="">Owner</option>
              {active(org)
                .filter((e) => canReportTo(org.employees, person.id, e.id))
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
      </div>
    )
  }
  if (section === 'Responsibilities')
    return (
      <div className="stack">
        {field('purpose', 'Primary purpose', 'What outcome should this role own?')}
        {field('responsibilities', 'Role instructions', 'Describe decisions and company responsibilities', true)}
        {field('success', 'Success criteria', 'How will you measure progress?')}
        {!connected && field('routine', 'Recurring responsibilities', 'Weekly operations review')}
        {connected && (
          <p className="pe-hint">
            Role instructions may be sent to the configured model. Keep passwords, credentials and private account
            details out of this profile.
          </p>
        )}
        <Choices
          label="Company objectives"
          items={org.objectives}
          value={profile.objectives}
          set={(v) => patch('objectives', v)}
        />
        <div className="pe-pair">
          {field('communication', 'Communication expectations', 'When and how to report')}
          {field('escalation', 'Escalate when', 'Decisions needing review')}
        </div>
      </div>
    )
  if (section === 'Intelligence') {
    if (connected) return <RuntimeModel settings={!appointing} person={person} set={set} />
    const providerName = profile.provider || org.settings.provider
    const provider = providers.find((p) => p.name === providerName)
    return (
      <div className="stack">
        <label className="field">
          AI provider
          <select value={String(profile.provider ?? '')} onChange={(e) => patch('provider', e.target.value)}>
            <option value="">Inherit · {org.settings.provider || 'RunOrgs Demo'}</option>
            <option>RunOrgs Demo</option>
            {providers
              .filter((p) => p.name !== 'RunOrgs Demo')
              .map((p) => (
                <option key={p.id}>{p.name}</option>
              ))}
          </select>
        </label>
        <div className="pe-pair">
          <label className="field">
            Primary model
            <input
              value={person.model ?? ''}
              placeholder={String(provider?.data?.model || 'Inherit')}
              onChange={(e) => set({ ...person, model: e.target.value })}
            />
          </label>
          {field('fallback', 'Fallback model', String(provider?.data?.fallback || 'Inherit'))}
          {numeric('context', 'Context limit in tokens', 1)}
          {numeric('budget', 'Monthly compute budget (' + (org.currency || 'USD') + ')', 0, 0.01)}
        </div>
        <label className="field">
          Memory permissions
          <select
            value={String(profile.memory ?? 'Personal only')}
            onChange={(e) => patch('memory', e.target.value)}
          >
            {['Disabled', 'Personal only', 'Department', 'Approved shared memory'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <p className="pe-hint">
          Provider choices are saved for connected execution. Local tasks use the demo engine and incur no model
          charges.
        </p>
      </div>
    )
  }
  if (section === 'Working environment') {
    if (connected)
      return (
        <div className="stack">
          <DesktopFields person={person} change={(profile) => set({ ...person, profile })} />
          <p className="pe-hint">
            {org.settings.employeeDesktop === true
              ? 'Review website access under Permissions.'
              : 'Enable Hermes desktop actions in Computers to allow desktop assignments.'}{' '}
            The separately managed Chromium profile stays available under its own permissions.
          </p>
        </div>
      )
    const available = org.computers.filter((c) => c.status !== 'Terminated' && c.employeeId !== person.id)
    return (
      <div className="stack">
        <label className="field">
          Computer
          <select
            value={String(profile.computer || 'Dedicated')}
            onChange={(e) => patch('computer', e.target.value)}
          >
            <option value="Dedicated">Dedicated computer</option>
            <option value="Shared" disabled={!available.length}>
              Shared approved computer
            </option>
            <option value="None">No computer</option>
          </select>
        </label>
        {profile.computer === 'Shared' && (
          <>
            <label className="field">
              Approved computer
              <select
                required
                value={String(profile.sharedComputer || '')}
                onChange={(e) => patch('sharedComputer', e.target.value)}
              >
                <option value="">Choose computer</option>
                {available.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <p className="pe-hint">
              This grants eligibility. Transfer the assignment in Computers to start a session. Only one employee
              may control a computer at a time.
            </p>
          </>
        )}
        <label className="field">
          Email identity
          <input
            type="email"
            placeholder="Optional business address"
            value={String(profile.email ?? '')}
            onChange={(e) => patch('email', e.target.value)}
          />
        </label>
        {field('applications', 'Accessible applications', 'Browser, spreadsheets')}
        {field('workspaces', 'Approved workspaces', org.name)}
        <Choices
          label="Authorized files"
          items={org.files.filter((f) => !f.trashed)}
          value={profile.files ?? org.files.filter((f) => f.shared?.includes(person.id)).map((f) => f.id)}
          set={(v) => patch('files', v)}
        />
        <Choices
          label="Connected tools"
          items={org.integrations.filter((t) => t.data?.status !== 'Disconnected')}
          value={
            profile.tools ??
            org.integrations.filter((t) => list(t.data?.employees).includes(person.id)).map((t) => t.id)
          }
          set={(v) => patch('tools', v)}
        />
        <p className="pe-hint">
          Direct access will be updated when you save. Company restrictions still apply. No external account will
          be created.
        </p>
      </div>
    )
  }
  if (section === 'Permissions')
    return (
      <div className="stack">
        <label className="field">
          Autonomy
          <select
            value={person.autonomy ?? ''}
            onChange={(e) => set({ ...person, autonomy: (e.target.value || undefined) as Employee['autonomy'] })}
          >
            <option value="">Inherit · {org.autonomy}</option>
            {levels.map((l, i) => (
              <option disabled={i > levels.indexOf(org.autonomy)} key={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <p className="pe-hint">
          <ShieldCheck /> Organization rules take precedence. The effective policy is shown below each permission.
        </p>
        <div>
          {connected && (
            <label className="pe-policy">
              <span className="grow">
                Use Linux desktop
                <small>
                  Requires company access. Revoking access stops the employee’s running desktop when saved.
                </small>
              </span>
              <input
                type="checkbox"
                checked={perms.computer !== false}
                onChange={(event) => set({ ...person, permissions: { ...perms, computer: event.target.checked } })}
              />
            </label>
          )}
          {actions
            .filter(([key]) => (connected ? availableAction(key) : key !== 'browse'))
            .map(([key, name]) => {
              const policy = effectivePolicy(org, person, key)
              const label = connected && availableAction(key) ? capabilities[key] : name
              return (
                <label key={key} className="pe-policy">
                  <span className="grow">
                    {label}
                    <small>
                      {policy.behavior} · {policy.reason}
                    </small>
                  </span>
                  <select
                    aria-label={label}
                    value={String(perms[key] ?? '')}
                    onChange={(e) => {
                      const next = { ...perms }
                      if (e.target.value === '') delete next[key]
                      else next[key] = e.target.value === 'true'
                      set({ ...person, permissions: next })
                    }}
                  >
                    <option value="">Inherit</option>
                    <option value="true">Allow</option>
                    <option value="false">Block</option>
                  </select>
                </label>
              )
            })}
        </div>
        {connected ? (
          <p className="pe-hint">
            These rules restrict available tools. Enabling an action does not grant access to a provider, send
            messages or enable purchases.
          </p>
        ) : (
          <>
            <label className="field">
              Spending limit ({org.currency || 'USD'})
              <input
                type="number"
                step=".01"
                min="0"
                max={1e9}
                placeholder="Inherit"
                value={String(perms.spendingLimit ?? '')}
                onChange={(e) => {
                  const next = { ...perms }
                  if (!e.target.value) delete next.spendingLimit
                  else next.spendingLimit = Number(e.target.value)
                  set({ ...person, permissions: next })
                }}
              />
            </label>
          </>
        )}
        <label className="pe-check">
          <input
            type="checkbox"
            checked={!!perms.approval}
            onChange={(e) => set({ ...person, permissions: { ...perms, approval: e.target.checked } })}
          />
          {connected ? 'Require owner approval for all tool proposals' : 'Require owner approval for all actions'}
        </label>
      </div>
    )

  const workingDays = profile.days ? list(profile.days) : days.slice(0, 5)
  const timezone = String(profile.timezone || org.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone)
  return (
    <div className="stack">
      <label className="field">
        Working schedule
        <select
          value={person.schedule ?? schedules[0]}
          onChange={(e) => set({ ...person, schedule: e.target.value })}
        >
          {unique([...schedules, person.schedule]).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="field">
        Time zone
        <select value={timezone} onChange={(e) => patch('timezone', e.target.value)}>
          {unique(['UTC', timezone, ...timeZones]).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {['Business hours', 'Custom schedule'].includes(person.schedule || '') && (
        <>
          <div className="field">
            Working days
            <div className="pe-days">
              {days.map((day) => (
                <button
                  type="button"
                  key={day}
                  aria-pressed={workingDays.includes(day)}
                  disabled={workingDays.length === 1 && workingDays.includes(day)}
                  onClick={() =>
                    patch(
                      'days',
                      workingDays.includes(day) ? workingDays.filter((d) => d !== day) : [...workingDays, day],
                    )
                  }
                >
                  {day}
                </button>
              ))}
            </div>
          </div>
          <div className="pe-pair">
            <label className="field">
              From
              <input
                type="time"
                required
                value={String(profile.start ?? '09:00')}
                onChange={(e) => patch('start', e.target.value)}
              />
            </label>
            <label className="field">
              Until
              <input
                type="time"
                required
                value={String(profile.end ?? '17:00')}
                onChange={(e) => patch('end', e.target.value)}
              />
            </label>
          </div>
        </>
      )}
      {connected ? (
        <p className="pe-hint">
          Working hours determine when queued tasks are eligible to start. Configure recurring work in Execution
          settings.
        </p>
      ) : (
        <>
          {field('reporting', 'Scheduled reporting', 'Monday mornings')}
          {field('recurring', 'Recurring tasks', 'Weekly performance summary')}
          {numeric('concurrency', 'Maximum concurrent tasks', 1)}
          <p className="pe-hint">
            Demo work advances during scheduled hours while RunOrgs is open. Reporting and recurring task
            descriptions are instructions only.
          </p>
        </>
      )}
    </div>
  )
}
