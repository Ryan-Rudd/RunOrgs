import { Building2, ChevronRight, Cloud, Laptop, Play, Server, Sprout, Users } from 'lucide-react'
import { useState } from 'react'
import { type Org } from '../model'
import { useRemoteHost } from './runtime-types'
import { type Destination } from '../runtime/Setup'

const choices = [
  ['local', 'Run locally', 'Use Hermes and isolated browser sessions on this computer.', Laptop],
  [
    'aws',
    'Connect my AWS account',
    'Review cloud access and available AWS options before creating your team.',
    Cloud,
  ],
  ['server', 'Connect a self-hosted server', 'Check remote execution requirements.', Server],
  [
    'demo',
    'Explore demonstration',
    'Try simulated employees and computers without a provider or external actions.',
    Play,
  ],
] as const

export function Modes({
  choose,
  first,
  start,
  planned,
}: {
  choose: (value: Destination | 'demo') => void
  first: boolean
  start: (existing: boolean) => void
  planned?: boolean
}) {
  const remote = useRemoteHost()
  const [manual, setManual] = useState(false)
  return (
    <section className="ob-options">
      {!planned && !manual && (
        <>
          {(
            [
              ['Start a new business', 'Turn an idea into a plan and an editable team.', Sprout],
              [
                'Connect an existing business',
                'Describe your operations and prepare a team. Connect services later.',
                Building2,
              ],
              ['Build your own organization', 'Choose employees and operating rules manually.', Users],
            ] as const
          ).map(([name, detail, Icon], i) => (
            <div className="ob-option" key={name}>
              <button
                type="button"
                className="ob-choice"
                onClick={() => (i === 2 ? setManual(true) : start(i === 1))}
              >
                <Icon size={20} />
                <span className="grow">
                  <strong>{name}</strong>
                  <small>{detail}</small>
                </span>
                <ChevronRight />
              </button>
            </div>
          ))}
        </>
      )}
      {manual && (
        <button className="ob-link" onClick={() => setManual(false)}>
          Back to business options
        </button>
      )}
      {remote && (
        <p className="ob-hint">
          The desktop is connected to a self-hosted RunOrgs service. Restart without a remote host to run locally.
        </p>
      )}
      {!planned && !manual && <span className="section-label">Quick setup</span>}
      {choices
        .filter(([mode]) => !planned || mode !== 'demo')
        .map(([mode, label, detail, Icon]) => (
          <div key={mode} className="ob-option">
            <button
              type="button"
              className="ob-choice"
              disabled={remote && mode === 'local'}
              onClick={() => choose(mode)}
            >
              <Icon size={20} />
              <span className="grow">
                <strong>{!first && mode === 'demo' ? 'Create a demo organization' : label}</strong>
                <small>{detail}</small>
              </span>
              <ChevronRight />
            </button>
          </div>
        ))}
    </section>
  )
}

const operations = [
  ['delegate', 'Delegate work', 'Request assignments for other employees.'],
  ['browse', 'Use a browser', 'Request access to isolated browsing for research.'],
  [
    'communication',
    'Prepare communications',
    'Draft messages for owner review. No delivery service is connected.',
  ],
] as const

export function Access({ org, onChange }: { org: Org; onChange: (patch: Partial<Org>) => void }) {
  return (
    <div className="stack">
      <label className="row rt-check">
        <input
          type="checkbox"
          checked={org.settings.employeeDesktop === true}
          onChange={(e) => onChange({ settings: { ...org.settings, employeeDesktop: e.target.checked } })}
        />
        <span>
          Allow Hermes desktop actions
          <small className="ob-hint">
            Allow eligible employees to use their own Linux desktop on the execution host for approved tasks.
            Requires a configured desktop provider. Manage access later in Computers.
          </small>
        </span>
      </label>
      <p className="ob-hint">These controls restrict the employees in this team. Company policies still apply.</p>
      {org.employees.length ? (
        operations.map(([id, label, detail]) => {
          const allowed = org.employees.filter((e) => e.permissions?.[id] !== false).length
          return (
            <details className="ob-details" key={id}>
              <summary>
                {label} · {allowed} of {org.employees.length} employees
              </summary>
              <div className="stack">
                <p className="ob-hint">{detail}</p>
                {org.employees.map((e) => (
                  <label key={e.id} className="row">
                    <input
                      type="checkbox"
                      checked={e.permissions?.[id] !== false}
                      onChange={(event) =>
                        onChange({
                          employees: org.employees.map((person) => {
                            if (person.id !== e.id) return person
                            const permissions = { ...person.permissions }
                            if (event.target.checked) delete permissions[id]
                            else permissions[id] = false
                            return { ...person, permissions }
                          }),
                        })
                      }
                    />
                    {e.name}
                  </label>
                ))}
              </div>
            </details>
          )
        })
      ) : (
        <p className="muted">You can grant tool access when you appoint an employee.</p>
      )}
      <p className="ob-hint">
        No third-party business accounts are connected during setup. A model connection does not grant access to
        email, payments or other business services.
      </p>
    </div>
  )
}
