import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { catalog, generic, selectKit } from './catalog'
import { interpret } from './plan'
import { briefSchema, type Brief } from './schema'

type Props = {
  initial: Brief
  onComplete: (brief: Brief) => void
  onExit: () => void
  onChange?: (brief: Brief) => void
  existingTeam?: boolean
}
export function Interview({ initial, onComplete, onExit, onChange, existingTeam }: Props) {
  const [draft, set] = useState(initial),
    [step, go] = useState(0),
    [error, fail] = useState('')
  const patch = (value: Partial<Brief>) => {
    const changed = { ...draft, ...value }
    set(changed)
    onChange?.(changed)
    fail('')
  }
  const kit = selectKit(draft.idea, draft.kitId)
  const field = (key: keyof Brief, label: string, placeholder = '', memo = false) => {
    const props = {
      value: String(draft[key] ?? ''),
      placeholder,
      maxLength: key === 'name' ? 140 : 4000,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => patch({ [key]: e.target.value }),
    }
    return (
      <label className="field">
        {label}
        {memo ? <textarea rows={4} {...props} /> : <input {...props} />}
      </label>
    )
  }
  const number = (key: 'capital' | 'hoursPerDay' | 'monthlyBudget', label: string) => (
    <label className="field">
      {label}
      <input
        type="number"
        min={0}
        max={key === 'hoursPerDay' ? 24 : 1e12}
        step={0.01}
        placeholder="Unknown"
        value={draft[key] ?? ''}
        onChange={(e) => patch({ [key]: e.target.value === '' ? undefined : Number(e.target.value) })}
      />
    </label>
  )
  const advance = () => {
    const valid = briefSchema.safeParse(draft)
    if (!valid.success)
      return fail(
        step === 0 ? 'Describe the business in your own words.' : 'Check the planning amounts and daily hours.',
      )
    if (step === 0) patch(interpret(valid.data))
    if (step === 3) {
      onComplete(valid.data)
      return
    }
    go(step + 1)
  }
  return (
    <div className="stack">
      {step === 0 && (
        <>
          {field(
            'idea',
            draft.existing ? 'What does this business do?' : 'Business idea',
            'Describe the offer, who it helps and any constraints you already know.',
            true,
          )}
          <p className="muted">
            Leave out credentials and customer details. Your brief stays in the workspace until you share it with a
            model or teammate.
          </p>
        </>
      )}
      {step === 1 && (
        <>
          <h3>Who needs it?</h3>
          {field('customer', 'Target customer', 'Who experiences the problem?')}
          {field('market', 'Geographic market', 'Where can you reach buyers?')}
          {field('problem', 'Customer problem', 'What costs them time or money?')}
          {field('solution', 'Proposed solution', 'What would you offer first?')}
          <details className="ob-details">
            <summary>Assets and experience</summary>
            <div className="stack">
              {field('resources', 'Available resources')}
              {field('expertise', 'Founder expertise')}
              {field('assets', 'Existing assets')}
              {field('customers', 'Existing customers', 'Describe segments only')}
              {field('technical', 'Technical requirements')}
            </div>
          </details>
        </>
      )}
      {step === 2 && (
        <>
          <h3>What are your limits?</h3>
          {field('goal', 'Desired outcome', 'Which decision or result matters first?')}
          <div className="ob-pair">
            {number('capital', 'Starting capital')}
            {number('monthlyBudget', 'Monthly operating budget')}
            {number('hoursPerDay', 'Hours per day')}
            <label className="field">
              Risk tolerance
              <select
                value={draft.risk ?? ''}
                onChange={(e) => patch({ risk: (e.target.value || undefined) as Brief['risk'] })}
              >
                <option value="">Undecided</option>
                <option>Low</option>
                <option>Moderate</option>
                <option>High</option>
              </select>
            </label>
          </div>
          <p className="muted">
            Amounts are planning constraints in the company currency. Spending stays disabled. Estimates never
            authorize a purchase.
          </p>
        </>
      )}
      {step === 3 && (
        <>
          <h3>Review the proposed starting point</h3>
          {!existingTeam && field('name', 'Company name', 'You can name it later')}
          <label className="field">
            Business kit
            <select value={kit.id} onChange={(e) => patch({ kitId: e.target.value })}>
              {[generic, ...catalog].map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
          <p>{kit.safeguard}</p>
          <details open className="ob-details">
            <summary>Initial plan</summary>
            <ol>
              {kit.workflow.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ol>
          </details>
          {!existingTeam && (
            <p>
              <strong>Suggested team</strong> · {kit.roles.slice(0, 3).join(', ')}
            </p>
          )}
          <p className="muted">
            These are hypotheses. Verify customer demand and alternatives before investing. You can review and
            change assignments before anyone starts.
          </p>
        </>
      )}
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button
          className="btn"
          onClick={() => {
            fail('')
            if (step) go(step - 1)
            else onExit()
          }}
        >
          Back
        </button>
        <span className="grow" />
        {(step === 1 || step === 2) && (
          <button className="btn" onClick={advance}>
            Use your judgment
          </button>
        )}
        <button className="primary" onClick={advance}>
          {step === 3 ? (existingTeam ? 'Save founder brief' : 'Use this plan') : 'Continue'}
          <ChevronRight />
        </button>
      </div>
    </div>
  )
}
