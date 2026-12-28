import { useId, useState } from 'react'
import { networkHost } from './network'
import type { Profile } from './profileTemplates'

const requirements = [
  ['requiredSoftware', 'Required software', 'Firefox ESR, LibreOffice Calc'],
  ['fileFormats', 'File formats', 'XLSX, CSV, PDF'],
  ['requiredWebsites', 'Required websites', 'example.org, docs.example.org'],
  ['requiredIntegrations', 'Required integrations', 'CRM, Email'],
] as const

// Keep unfinished values in the field, separate from the employee and host
// projection. In particular, never persist credentials, query strings or URLs.
function Requirement({
  label,
  name,
  placeholder,
  profile,
  change,
}: {
  label: string
  name: string
  placeholder: string
  profile: Profile
  change: (profile: Profile) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<string>()
  const [error, warn] = useState('')
  const value = profile[name]
  const stored = Array.isArray(value) ? value.join(', ') : String(value ?? '')
  return (
    <label className="field">
      {label}
      <input
        type="text"
        autoComplete="off"
        maxLength={640}
        aria-label={label}
        aria-invalid={!!error}
        aria-describedby={error ? id : undefined}
        value={draft ?? stored}
        placeholder={placeholder}
        onBlur={() => {
          if (!error) setDraft(undefined)
        }}
        onChange={(event) => {
          const raw = event.target.value
          setDraft(raw)
          const parts = raw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
          const domains = name === 'requiredWebsites'
          const invalid = domains
            ? parts.some((s) => !networkHost(s))
            : parts.some(
                (s) =>
                  !/^[\p{L}\p{N}. +()#_-]{1,64}$/u.test(s) ||
                  /(?:password|secret|api key|bearer |sk-|[a-z0-9]{32})/i.test(s),
              )
          const issue =
            parts.length > 24
              ? 'List up to 24 items.'
              : invalid
                ? domains
                  ? 'Enter public hostnames only. Leave out links, paths and account details.'
                  : 'Use short names only. Leave out links and credentials.'
                : ''
          warn(issue)
          event.target.setCustomValidity(issue)
          if (issue) return
          const next = { ...profile }
          if (parts.length) next[name] = [...new Set(domains ? parts.map((s) => networkHost(s)!) : parts)]
          else delete next[name]
          change(next)
        }}
      />
      {error && (
        <small id={id} className="danger" role="alert">
          {error}
        </small>
      )}
    </label>
  )
}

export function SoftwareNeeds({ profile, change }: { profile: Profile; change: (profile: Profile) => void }) {
  return (
    <details className="ws-section">
      <summary>Software and access requirements</summary>
      <div className="ws-items">
        <p className="pe-hint">
          Separate names with commas. List only software this role must use. The computer checks compatibility.
          Accounts, integrations and website access need separate approval.
        </p>
        <div className="ws-grid">
          {requirements.map(([name, label, placeholder]) => (
            <Requirement
              key={name}
              name={name}
              label={label}
              placeholder={placeholder}
              profile={profile}
              change={change}
            />
          ))}
        </div>
      </div>
    </details>
  )
}
