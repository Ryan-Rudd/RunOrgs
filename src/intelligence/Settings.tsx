import { useState } from 'react'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { Switch } from 'radix-ui'
import { useQuery } from '@tanstack/react-query'
import { intelligence, label, stringList } from './data'
import { runtimeCall } from '../runtime/client'
import { edit, go, useOrg } from '../store'
import { log } from '../model'
import './intelligence.css'

export function ModelLock({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  const orgId = useOrg().id
  const [busy, setBusy] = useState(false),
    [error, fail] = useState('')
  async function toggle() {
    if (value) return onChange('')
    setBusy(true)
    fail('')
    try {
      const config = await runtimeCall<{ model?: string; ready: boolean }>('config', { orgId })
      if (!config.ready || !config.model) throw Error('Connect a provider in AI providers first.')
      onChange(config.model)
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not check the current model.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <div className="row">
        <div className="grow">
          Model{value ? ' · ' + value : ' · Company connection'}
          <div className="muted">
            <small>
              {value ? 'A model change will block execution.' : 'Lock to require the currently configured model.'}
            </small>
          </div>
        </div>
        <button type="button" className="btn" onClick={() => void toggle()} disabled={busy}>
          <LockKeyhole />
          {value ? 'Unlock model' : 'Lock model'}
        </button>
      </div>
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
    </div>
  )
}

const options = [
  ['intelligenceExpertise', 'Apply relevant expertise', 'Select principles and playbooks for each assignment.'],
  ['intelligenceExamples', 'Retrieve professional examples', 'Use relevant examples to guide the work.'],
  [
    'intelligenceAlternatives',
    'Consider alternative approaches',
    'Compare options and surface trade-offs for consequential decisions.',
  ],
  [
    'intelligenceResearch',
    'Research missing information',
    'Allow research proposals. Existing approval and access rules apply.',
  ],
  ['intelligenceLearning', 'Learn from corrections', 'Suggest records for your review before future use.'],
  [
    'intelligenceSpecificity',
    'Check for generic responses',
    'Flag work that lacks specific details or actionable recommendations.',
  ],
  [
    'intelligenceReview',
    'Review completed work',
    'Allow additional model calls to revise work when checks find issues. Provider charges may apply.',
  ],
] as const

export function IntelligenceSettings() {
  const org = useOrg(),
    settings = org.settings,
    enabled = settings.intelligenceEnabled !== false
  function change(key: string, value: string | boolean | number | string[]) {
    edit((o) => {
      if (o.id !== org.id) return
      o.settings[key] = value
      log(o, 'Updated Intelligence settings', 'Settings')
    })
  }
  function toggle(key: string, title: string, note: string) {
    const checked = typeof settings[key] === 'boolean' ? settings[key] : key !== 'intelligenceReview'
    return (
      <div key={key} className="ro-pref row">
        <div className="grow">
          {title}
          <div className="muted">{note}</div>
        </div>
        <Switch.Root
          aria-label={title}
          className="ro-switch"
          checked={checked}
          onCheckedChange={(v) => change(key, v)}
        >
          <Switch.Thumb />
        </Switch.Root>
      </div>
    )
  }
  return (
    <>
      {toggle(
        'intelligenceEnabled',
        'RunOrgs Intelligence · ' + org.name,
        'Use business objectives, build assignments and check deliverables for this company.',
      )}
      {enabled && (
        <>
          <div className="ro-pref row">
            <div className="grow">
              Execution quality
              <div className="muted">Automatic adapts to the task. Deeper work may use more tokens and time.</div>
            </div>
            <select
              aria-label="Execution quality"
              value={Number(settings.intelligenceDepth ?? 0)}
              onChange={(e) => change('intelligenceDepth', Number(e.target.value))}
            >
              {['Automatic', 'Fast', 'Balanced', 'Thorough', 'Maximum quality'].map((q, i) => (
                <option key={q} value={i}>
                  {q}
                </option>
              ))}
            </select>
          </div>
          {options.map(([key, title, note]) => toggle(key, title, note))}
          {settings.intelligenceReview === true && (
            <label className="ro-pref row">
              <span className="grow">Maximum revisions</span>
              <select
                value={Number(settings.intelligenceRevisions ?? 1)}
                onChange={(e) => change('intelligenceRevisions', Number(e.target.value))}
              >
                {[1, 2, 3].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          )}
          <label className="ro-pref row">
            <span className="grow">
              Context budget
              <span className="muted intel-note">
                Estimated tokens per task for Intelligence context. Overall provider costs depend on the task.
              </span>
            </span>
            <input
              className="intel-budget"
              type="number"
              min={128}
              max={2000}
              aria-label="Context budget"
              defaultValue={Number(settings.intelligenceBudget ?? 1000)}
              onBlur={(e) => {
                const n = e.target.valueAsNumber
                if (Number.isInteger(n) && n >= 128 && n <= 2000) change('intelligenceBudget', n)
                else e.target.value = String(settings.intelligenceBudget ?? 1000)
              }}
            />
          </label>
          <Weights
            values={stringList(settings.intelligenceWeights)}
            change={(entries) => change('intelligenceWeights', entries)}
          />
          <div className="ro-pref row">
            <div className="grow">
              Prompt profile
              <div className="muted">
                Adapt instructions to the model or task. This keeps the company’s provider and model.
              </div>
            </div>
            <select
              aria-label="Prompt profile"
              value={String(settings.intelligenceProfile || 'automatic')}
              onChange={(e) => change('intelligenceProfile', e.target.value)}
            >
              {['automatic', 'compact', 'reasoning', 'coding', 'research'].map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
      <ModelLock
        value={String(settings.intelligenceModel || '')}
        onChange={(value) => change('intelligenceModel', value)}
      />
      <button className="btn" onClick={() => go('Intelligence')}>
        Open company intelligence
        <ArrowRight />
      </button>
      <small className="muted">
        Changes apply to future requests. Company permissions and execution limits remain in force.
      </small>
    </>
  )
}

function Weights({ values, change }: { values: string[]; change: (v: string[]) => void }) {
  const org = useOrg()
  const [expanded, setExpanded] = useState(false),
    [category, setCategory] = useState('')
  const rubrics = useQuery({
    queryKey: ['intelligence-rubrics', org.id],
    queryFn: () => intelligence<Record<string, string[]>>(org.id, { action: 'rubrics' }),
    enabled: expanded,
    retry: false,
    gcTime: 0,
  })
  const keys = Object.keys(rubrics.data || {})
  const current = category || keys[0]
  return (
    <details className="intel-disclosure" onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>Review criteria and weights</summary>
      <div className="stack">
        <small className="muted">
          Weights adjust how much each criterion counts toward coverage across all applicable reviews. Use 0–100 or
          leave blank for the default.
        </small>
        {rubrics.error && (
          <p role="alert" className="danger">
            {rubrics.error.message}
          </p>
        )}
        {rubrics.data && (
          <>
            <label className="field">
              Review type
              <select value={current} onChange={(e) => setCategory(e.target.value)}>
                {keys.map((k) => (
                  <option value={k} key={k}>
                    {label(k)}
                  </option>
                ))}
              </select>
            </label>
            <div className="intel-grid">
              {rubrics.data[current]?.map((dimension) => {
                const setting = values.find((v) => v.startsWith(dimension + '='))
                return (
                  <label className="field" key={dimension + setting}>
                    {dimension}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={setting?.split('=')[1] || ''}
                      placeholder="Default"
                      onBlur={(e) => {
                        const value = e.target.value
                        if (!e.target.validity.valid) {
                          e.target.value = setting?.split('=')[1] || ''
                          return
                        }
                        if (value === (setting?.split('=')[1] || '')) return
                        const other = values.filter((v) => !v.startsWith(dimension + '='))
                        change(value ? [...other, dimension + '=' + value] : other)
                      }}
                    />
                  </label>
                )
              })}
            </div>
            {values.length > 0 && (
              <button className="btn" onClick={() => change([])}>
                Reset all weights
              </button>
            )}
          </>
        )}
      </div>
    </details>
  )
}
