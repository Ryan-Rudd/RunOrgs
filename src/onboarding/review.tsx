import { useEffect, useState } from 'react'
import { runtimeCall } from '../runtime/client'
import { displayProvider, useRemoteHost, type ActiveConnection, type Probe } from './runtime-types'
import { OrgIcon } from '../ui'
import type { Org } from '../model'
import { approvalKeys, defaultPolicy } from './policy'

interface Props {
  org: Org
  provider: string
  edit: (step: number) => void
}

export function Review({ org, provider, edit }: Props) {
  const live = org.settings.execution === 'hermes'
  const remote = useRemoteHost(live)
  const [runtime, setRuntime] = useState('Checking the execution service…')
  const [model, setModel] = useState('Checking the shared model…')
  useEffect(() => {
    if (!live) return
    let mounted = true
    void runtimeCall<Probe>('discover').then(
      (info) => {
        if (mounted) setRuntime(info.ready ? 'Hermes ' + info.version + ' · Ready' : 'Hermes setup required')
      },
      () => {
        if (mounted) setRuntime('Execution service unavailable')
      },
    )
    void runtimeCall<ActiveConnection>('config').then(
      (connection) => {
        if (mounted)
          setModel(
            connection.ready
              ? displayProvider(connection.provider) + ' · ' + connection.model
              : 'Choose a model in each employee’s chat',
          )
      },
      () => {
        if (mounted) setModel('Model status unavailable')
      },
    )
    return () => {
      mounted = false
    }
  }, [live])
  const settings = { ...defaultPolicy, ...org.settings }
  const leads = org.employees.filter((e) => !e.managerId).map((e) => e.name + ' · ' + e.role)
  const computers = org.employees.filter((e) => e.profile?.computer !== 'None').length
  const services = org.integrations.filter((item) => item.data?.status === 'Demo').map((item) => item.name)
  const permissions = live
    ? [
        'Reading public pages',
        'Preparing external drafts',
        ...(org.settings.approveDelegation || org.autonomy === 'Advisory' ? ['Delegating tasks'] : []),
        ...(org.settings.approveFiles || org.autonomy === 'Advisory' ? ['Creating files'] : []),
      ]
    : Object.entries(approvalKeys)
        .filter(([key]) => org.settings[key] !== false)
        .map(([, permission]) => permission)
  const currency = (amount: number) =>
    new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: org.currency || 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount)
  function row(step: number, title: string, content: React.ReactNode) {
    return (
      <section key={step}>
        <div className="grow">
          <h3 className="section-label">{title}</h3>
          {content}
        </div>
        {(step !== 2 || (!live && !window.desktop)) && (
          <button
            type="button"
            className="ob-link"
            aria-label={'Edit ' + title.toLowerCase()}
            onClick={() => edit(step)}
          >
            Edit
          </button>
        )}
      </section>
    )
  }
  return (
    <div className="ob-review">
      {row(
        4,
        'Company',
        <>
          <div className="row">
            <OrgIcon org={org} size={19} />
            <strong>{org.name}</strong>
          </div>
          <p>{org.objective || 'No objective set'}</p>
          {org.founder && (
            <details>
              <summary>Founder brief and proposed work</summary>
              <p>{org.description}</p>
              <p>
                {org.founder.brief.customer || 'Customer unknown'} · {org.founder.brief.market || 'Market open'}
              </p>
              <p>
                Planning capital{' '}
                {org.founder.brief.capital === undefined ? 'unspecified' : currency(org.founder.brief.capital)} ·
                Spending disabled
              </p>
              <ul>
                {org.founder.milestones.map((m) => (
                  <li key={m.id}>
                    {m.phase} · {m.title}
                  </li>
                ))}
              </ul>
              <p>Assignments remain drafts until you review and submit them in Business.</p>
            </details>
          )}
        </>,
      )}
      {row(
        5,
        'Team',
        <>
          <div>{leads.join(', ') || 'No employees yet'}</div>
          <p>
            {org.employees.length} {org.employees.length === 1 ? 'employee' : 'employees'} ·{' '}
            {live
              ? org.settings.employeeDesktop
                ? 'Employee desktops enabled'
                : 'Browsers on demand'
              : computers + ' ' + (computers === 1 ? 'computer' : 'computers')}
          </p>
        </>,
      )}
      {live && row(10, 'Runtime', <div>{runtime}</div>)}
      {live &&
        row(
          3,
          'Execution',
          <div>
            {remote === undefined ? 'Host unverified' : remote ? 'Self-hosted service · Remote' : 'This computer'}
          </div>,
        )}
      {row(
        2,
        'AI provider',
        <>
          <div>{live ? model : provider}</div>
          <p>
            {live
              ? 'This company starts with the shared default. Change it in Organization settings. Requests can consume provider quota.'
              : 'Employee responses and computer sessions are simulated.'}
          </p>
        </>,
      )}
      {row(
        6,
        'Operating rules',
        <>
          <div>
            {org.autonomy}
            {!live && (
              <>
                {' '}
                · {currency(settings.aiBudget)} AI · {currency(settings.monthlyBudget)} business per month
              </>
            )}
          </div>
          <p>
            {live
              ? 'No payment or external delivery service is connected.'
              : 'External spending ' + (settings.spendingEnabled ? 'enabled within limits' : 'disabled')}
          </p>
          <details>
            <summary>{permissions.length} explicit approval requirements</summary>
            <ul>
              {permissions.map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
          </details>
        </>,
      )}
      {row(
        7,
        'Tools',
        <div>
          {live
            ? 'Delegation, browsing and drafting follow employee permissions.'
            : services.length
              ? services.join(', ') + ' · Demo'
              : 'No services connected'}
        </div>,
      )}
    </div>
  )
}
