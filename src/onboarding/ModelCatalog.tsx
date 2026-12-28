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
  return (
    <div className="model-catalog">
      <div className="row ob-wrap">
        <label className="field grow">
          {label}
          <output>{model || 'Choose a model'}</output>
        </label>
        <button
          type="button"
          className="btn"
          disabled={disabled || loading}
          onClick={() => {
            search('')
            onLoad()
          }}
        >
          {loading ? 'Loading…' : provider === oauthProvider ? 'Refresh models' : 'Load models'}
        </button>
      </div>
      {models !== undefined && (
        <div className="model-list">
          <label className="field">
            Search models
            <input
              type="search"
              placeholder="Search available models"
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
              ? 'No models available. Check your account or connection and try again.'
              : !matches.length
                ? 'No matching models. Try a different search.'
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
