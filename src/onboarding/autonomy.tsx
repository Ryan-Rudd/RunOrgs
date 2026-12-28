import { Check } from 'lucide-react'
import { levels, type Org } from '../model'
import { approvalKeys, defaultPolicy } from './policy'

const descriptions = {
  Advisory: 'Employees research and propose actions. You authorize execution.',
  Supervised: 'Allow internal work. Review communications, purchases and major changes.',
  Delegated: 'Employees can execute approved categories of work within their permissions.',
  Autonomous: 'Employees pursue objectives within company policies and resource limits.',
}
const limits = [
  ['aiBudget', 'Monthly AI budget'],
  ['monthlyBudget', 'Monthly business spending'],
  ['maxTransaction', 'Per transaction'],
  ['maxEmployees', 'Concurrent employees'],
]

export function Autonomy({ org, onChange }: { org: Org; onChange: (patch: Partial<Org>) => void }) {
  const live = org.settings.execution === 'hermes'
  const settings = { ...defaultPolicy, ...org.settings }
  function change(key: string, value: number | boolean | string) {
    onChange({ settings: { ...org.settings, [key]: value } })
  }

  return (
    <div className="ob-fields">
      <div className="ob-options">
        {levels.map((level) => (
          <div className="ob-option" key={level}>
            <button
              type="button"
              className="ob-choice"
              aria-pressed={org.autonomy === level}
              onClick={() => onChange({ autonomy: level })}
            >
              <span className="grow">
                <strong>{level}</strong>
                <small>{descriptions[level]}</small>
              </span>
              <span className="ob-check">{org.autonomy === level && <Check />}</span>
            </button>
          </div>
        ))}
      </div>
      {live ? (
        <div className="stack ob-details">
          <p className="ob-hint">
            Opening public pages and preparing external drafts always require owner review. Payments and message
            delivery are unavailable.
          </p>
          {Object.entries({
            approveDelegation: 'Review delegated tasks',
            approveFiles: 'Review new file proposals',
          }).map(([key, label]) => (
            <label key={key} className="row">
              <input
                type="checkbox"
                checked={org.autonomy === 'Advisory' || org.settings[key] === true}
                disabled={org.autonomy === 'Advisory'}
                onChange={(e) => change(key, e.target.checked)}
              />
              {label}
            </label>
          ))}
          <p className="ob-hint">
            These settings apply to Hermes proposals. Provider charges follow your account terms. Set billing
            limits with your provider.
          </p>
        </div>
      ) : (
        <>
          <details className="ob-details">
            <summary>
              Require approval before ·{' '}
              {Object.keys(approvalKeys).filter((key) => org.settings[key] !== false).length} actions
            </summary>
            <div className="ob-fields">
              <p className="ob-hint">
                Autonomy and company policies can impose additional restrictions. Advisory and Supervised always
                require review for these actions.
              </p>
              {Object.entries(approvalKeys).map(([key, label]) => (
                <label key={key} className="row">
                  <input
                    type="checkbox"
                    checked={org.settings[key] !== false}
                    onChange={(event) => change(key, event.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </div>
          </details>
          <div className="ob-pair">
            {limits.map(([key, label]) => (
              <label className="field" key={key}>
                {label}
                {key !== 'maxEmployees' ? ' (' + (org.currency || 'USD') + ')' : ''}
                <input
                  type="number"
                  min={key === 'maxEmployees' ? 1 : 0}
                  step={key === 'maxEmployees' ? 1 : 0.01}
                  value={String(settings[key as keyof typeof settings])}
                  onChange={(e) => change(key, e.target.value === '' ? '' : Number(e.target.value))}
                />
              </label>
            ))}
          </div>
          <label className="row">
            <input
              type="checkbox"
              checked={!!settings.spendingEnabled}
              onChange={(e) => change('spendingEnabled', e.target.checked)}
            />
            Allow business spending within limits
          </label>
          <p className="ob-hint">
            AI and business budgets are separate. Zero blocks spending. Demo activity is free.
          </p>
        </>
      )}
    </div>
  )
}
