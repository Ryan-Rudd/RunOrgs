import { OrgIcon } from '../ui'
import type { Org } from '../model'
import { approvalKeys, defaultPolicy } from './policy'

interface Props {
  org: Org
  provider: string
  edit: (step: number) => void
}

export function Review({ org, provider, edit }: Props) {
  const settings = { ...defaultPolicy, ...org.settings }
  const leads = org.employees.filter((e) => !e.managerId).map((e) => e.name + ' · ' + e.role)
  const computers = org.employees.filter((e) => e.profile?.computer !== 'None').length
  const services = org.integrations.filter((item) => item.data?.status === 'Demo').map((item) => item.name)
  const permissions = Object.entries(approvalKeys)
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
        <button
          type="button"
          className="ob-link"
          aria-label={'Edit ' + title.toLowerCase()}
          onClick={() => edit(step)}
        >
          Edit
        </button>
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
        </>,
      )}
      {row(
        5,
        'Team',
        <>
          <div>{leads.join(', ') || 'No employees yet'}</div>
          <p>
            {org.employees.length} {org.employees.length === 1 ? 'employee' : 'employees'} · {computers}{' '}
            {computers === 1 ? 'computer' : 'computers'}
          </p>
        </>,
      )}
      {row(
        2,
        'AI provider',
        <>
          <div>{provider}</div>
          <p>Employee responses and computer sessions are simulated.</p>
        </>,
      )}
      {row(
        6,
        'Operating rules',
        <>
          <div>
            {org.autonomy} · {currency(settings.aiBudget)} AI · {currency(settings.monthlyBudget)} business per
            month
          </div>
          <p>External spending {settings.spendingEnabled ? 'enabled within limits' : 'disabled'}</p>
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
      {row(7, 'Tools', <div>{services.length ? services.join(', ') + ' · Demo' : 'No services connected'}</div>)}
    </div>
  )
}
