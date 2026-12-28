import { useState } from 'react'
import { oauthProvider } from './runtime-types'

type Props = {
  label?: string
  provider: string
  model: string
  disabled: boolean
  loading: boolean
  models?: string[]
  onLoad: () => void
  onChoose: (id: string) => void
}

/** The catalog lists provider IDs, not aliases. Free entry always remains
 * available and a selection still needs verification before use. */
export function ModelCatalog({
  label = 'Default model',
  provider,
  model,
  disabled,
  loading,
  models,
  onLoad,
  onChoose,
}: Props) {
  const [filter, search] = useState('')
  const terms = filter.trim().toLowerCase().split(/\s+/)
  const matches = models?.filter((id) => terms.every((term) => id.toLowerCase().includes(term))) || []
  const example = 'gpt-6.3-astra'
  return (
    <div className="model-catalog">
      <div className="row ob-wrap">
        <label className="field grow">
          {label}
          <input
            value={model}
            required
            maxLength={300}
            placeholder="Exact model ID"
            spellCheck={false}
            autoComplete="off"
            disabled={disabled}
            onChange={(e) => onChoose(e.target.value)}
          />
        </label>
        {provider !== oauthProvider && (
          <button
            className="btn"
            type="button"
            disabled={disabled || loading}
            onClick={() => {
              search('')
              onLoad()
            }}
          >
            {loading ? 'Loading models…' : 'Load models'}
          </button>
        )}
      </div>
      {provider === oauthProvider && (
        <p className="ob-hint">Type the model ID exactly as shown in Codex. ChatGPT can’t list models here.</p>
      )}
      {provider === 'OpenAI' && models === undefined && (
        <p className="ob-hint">
          Example ·{' '}
          <button type="button" className="ob-link" disabled={disabled} onClick={() => onChoose(example)}>
            {example}
          </button>{' '}
          · Verify access with your API key.
        </p>
      )}
      {models !== undefined && (
        <div className="model-list">
          <label className="field">
            Search models
            <input
              type="search"
              placeholder="Filter by model ID"
              autoComplete="off"
              disabled={disabled}
              value={filter}
              maxLength={300}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault()
              }}
            />
          </label>
          <p className="ob-hint" role="status">
            {!models.length
              ? 'The provider returned no models. Enter an exact ID to verify it.'
              : !matches.length
                ? 'No matching models. Change the search or enter an exact ID.'
                : matches.length > 80
                  ? 'Showing 80 of ' + matches.length + ' matches. Refine your search to see more.'
                  : matches.length + ' matching ' + (matches.length === 1 ? 'model' : 'models')}
          </p>
          {!!matches.length && (
            <div className="model-results" role="group" aria-label="Available models">
              {matches.slice(0, 80).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={model === id}
                  disabled={disabled}
                  onClick={() => onChoose(id)}
                >
                  {id}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
