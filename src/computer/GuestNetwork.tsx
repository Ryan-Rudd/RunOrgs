import { useState } from 'react'
import type { Employee, Org } from '../model'
import { confirmAction, toast } from '../store'
import { DesktopDomains } from '../operations/DesktopDomains'
import type { Session } from './desktopSession'
import {
  networkHost,
  networkPolicies,
  networkPolicySchema,
  offlineNetwork,
  permittedWebsite,
  type NetworkPolicy,
} from '../workstations/network'

const labels = {
  offline: 'Offline',
  approved: 'Approved websites only',
  standard: 'Standard internet access',
  custom: 'Custom network policy',
}
const guidance = {
  offline: 'Block guest web access. The employee’s files stay on this computer.',
  approved:
    'Only the listed public HTTPS hosts can be reached. Add required subdomains individually or use a wildcard.',
  standard:
    'Allow public HTTPS websites on port 443. Private services, host management and direct connections stay isolated.',
  custom:
    'Allow public HTTPS websites except blocked destinations. Add approved sites to restrict access further.',
}
type Scope = 'employee' | 'company'
const lines = (s: string) =>
  s
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
export function GuestNetwork({ org, person, session }: { org: Org; person: Employee; session: Session }) {
  const [scope, select] = useState<Scope>('employee')
  const [test, setTest] = useState('')
  const network = session.status!.network
  const current = network?.status
  const environment = session.status!.plan?.resolved
  const offlineOnly = !!environment && (environment.desktop !== 'xfce' || environment.environment === 'debian12')
  const company = network?.company ?? offlineNetwork
  const employee = network?.employee
  const policies = networkPolicies(network?.company, employee, person.permissions?.browse !== false)
  return (
    <>
      {network ? (
        <>
          <div className="wf-measures">
            <div>
              <span>Company</span>
              <b>{labels[company.mode]}</b>
            </div>
            <div>
              <span>Employee restriction</span>
              <b>{employee ? labels[employee.mode] : 'Inherit company rule'}</b>
            </div>
          </div>
          {person.permissions?.browse === false && (
            <p className="ro-desk-alert">Browsing is disabled for this employee.</p>
          )}
          {offlineOnly && (
            <p className="muted">
              This environment stays offline. These policies apply on compatible computers. Check the guest
              connection before using a saved rule.
            </p>
          )}
          {current && (
            <div>
              <b>Guest connection · {current.state}</b>
              <p className="muted">{current.detail}</p>
              <p className="muted">
                {current.active} active · {current.allowed} allowed · {current.denied} denied
              </p>
            </div>
          )}
          <label className="field">
            Edit network access for
            <select value={scope} onChange={(e) => select(e.target.value as Scope)} disabled={!!session.busy}>
              <option value="employee">{person.name} only</option>
              <option value="company">All of {org.name}</option>
            </select>
          </label>
          <NetworkEditor
            key={JSON.stringify([scope, network[scope]])}
            session={session}
            scope={scope}
            initial={network[scope]}
            name={scope === 'company' ? org.name : person.name}
          />
          <details>
            <summary>Check a hostname against saved rules</summary>
            <label className="field">
              Website hostname
              <input
                spellCheck={false}
                placeholder="example.org"
                value={test}
                onChange={(e) => setTest(e.target.value)}
                autoCapitalize="none"
              />
            </label>
            {test.trim() && (
              <p role="status">
                {!networkHost(test.trim())
                  ? 'Enter a public hostname without a URL or port.'
                  : permittedWebsite(policies, test.trim())
                    ? 'Allowed by saved policy.'
                    : 'Blocked by saved policy.'}
              </p>
            )}
            <p className="muted">
              This local check does not connect to the site. DNS, redirects and destination checks still apply.
            </p>
          </details>
        </>
      ) : (
        <p className="muted">This host has not reported support for guest network access.</p>
      )}
      <details>
        <summary>Separate desktop research policy</summary>
        <div className="stack">
          <DesktopDomains />
        </div>
      </details>
    </>
  )
}
function NetworkEditor({
  initial,
  scope,
  session,
  name,
}: {
  initial?: NetworkPolicy
  scope: Scope
  session: Session
  name: string
}) {
  const [mode, select] = useState<NetworkPolicy['mode'] | 'inherit'>(
    initial?.mode ?? (scope === 'company' ? 'offline' : 'inherit'),
  )
  const [approved, allow] = useState(initial?.approved.join('\n') || '')
  const [blocked, deny] = useState(initial?.blocked.join('\n') || '')
  const filtered = mode === 'approved' || mode === 'custom'
  const parsed = networkPolicySchema.safeParse({
    mode: mode === 'inherit' ? 'offline' : mode,
    approved: filtered ? lines(approved) : [],
    blocked: mode !== 'offline' ? lines(blocked) : [],
  })
  const apply = () => {
    if (!parsed.success) return
    const policy = mode === 'inherit' ? null : parsed.data
    const message = [
      scope === 'company' ? 'This affects every employee in this company.' : 'Company restrictions still apply.',
      mode === 'inherit' ? 'Remove this employee’s extra restrictions.' : guidance[mode],
      mode === 'custom' && !parsed.data.approved.length
        ? 'The approved list is empty. All public HTTPS hosts except blocked destinations are allowed.'
        : '',
      'Open connections may be interrupted.',
    ].join(' ')
    confirmAction('Change network access for ' + name + '?', message, async () => {
      const reply = await session.submit({ op: 'network', scope, policy })
      if (reply) toast('Network policy saved.')
    })
  }
  return (
    <div className="stack">
      <label className="field">
        Network access
        <select value={mode} onChange={(e) => select(e.target.value as typeof mode)}>
          {scope === 'employee' && <option value="inherit">Inherit company rule</option>}
          {Object.entries(labels).map(([mode, label]) => (
            <option value={mode} key={mode}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p className="muted">
        {mode === 'inherit' ? 'This computer follows the company rule.' : guidance[mode]}{' '}
        {scope === 'employee' && 'An employee rule can only narrow company access.'}
      </p>
      {filtered && (
        <label className="field">
          Approved websites
          <textarea
            rows={3}
            value={approved}
            onChange={(e) => allow(e.target.value)}
            placeholder="example.org"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
      )}
      {mode !== 'inherit' && mode !== 'offline' && (
        <>
          <label className="field">
            Blocked websites
            <textarea
              rows={2}
              value={blocked}
              onChange={(e) => deny(e.target.value)}
              placeholder="blocked.example.org"
              autoCapitalize="none"
              spellCheck={false}
            />
          </label>
          <p className="muted">
            Use one public hostname per line. A block includes all subdomains. A wildcard such as *.example.org
            matches subdomains only. Blocked sites always take precedence.
          </p>
        </>
      )}
      {!parsed.success && (
        <p role="alert" className="ro-desk-alert">
          {parsed.error.issues[0].message}
        </p>
      )}
      <button
        className="btn"
        disabled={!!session.busy || !parsed.success || session.status?.private}
        onClick={apply}
      >
        Save network policy
      </button>
    </div>
  )
}
