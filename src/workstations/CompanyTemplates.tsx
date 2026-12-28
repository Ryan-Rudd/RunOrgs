import { useState } from 'react'
import type { Org } from '../model'
import { edit } from '../store'
import { environments } from './environments'
import { workstationProfiles } from './planSettings'
import {
  appendTemplate,
  applyTemplate,
  approvedFolders,
  desktopModes,
  readTemplates,
  type Profile,
  type Snapshot,
} from './profileTemplates'

const valueOf = (t: Snapshot) => t.id + '-' + t.version
const title = (t: Snapshot) => t.name + ' · v' + t.version

export function CompanyTemplates({
  org,
  profile,
  change,
  invalid,
}: {
  org: Org
  profile: Profile
  change: (profile: Profile) => void
  invalid: boolean
}) {
  const items = readTemplates(org)
  const linked = items.find(
    (t) => t.id === profile.workstationTemplateId && t.version === profile.workstationTemplateVersion,
  )
  const [choice, choose] = useState(linked ? valueOf(linked) : '')
  const [name, setName] = useState('')
  const [error, fail] = useState('')
  const [message, report] = useState('')
  const folders = approvedFolders(org)
  const [selected, setSelected] = useState<string[]>(
    () => linked?.folders.filter((id) => folders.some((f) => f.id === id)) ?? [],
  )
  const item = items.find((t) => valueOf(t) === choice)
  const latest = items.find((t) => t.id === item?.id)
  const hasUpdate = linked && items.some((t) => t.id === linked.id && t.version > linked.version)
  function select(value: string) {
    const next = items.find((t) => valueOf(t) === value)
    choose(value)
    setSelected(next?.folders.filter((id) => folders.some((f) => f.id === id)) ?? [])
    fail('')
    report('')
  }
  function save(previous?: Snapshot) {
    fail('')
    report('')
    try {
      let stored: Snapshot | undefined
      edit((o) => {
        if (o.id !== org.id) throw Error('Reopen this company to save a template.')
        stored = appendTemplate(o, profile, name, selected, previous)
      })
      if (!stored) throw Error('Reopen this company to save a template.')
      choose(valueOf(stored))
      report(title(stored) + ' saved. Current employees keep their settings.')
      setName('')
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not save this template.')
    }
  }
  return (
    <details className="ws-section">
      <summary>
        Company templates{linked ? ' · ' + title(linked) : ''}
        {hasUpdate ? ' · Update available' : ''}
      </summary>
      <div className="ws-items">
        {items.length > 0 && (
          <>
            <label className="field">
              Template version
              <select value={choice} onChange={(e) => select(e.target.value)}>
                <option value="">Select a template</option>
                {items.map((t) => (
                  <option key={valueOf(t)} value={valueOf(t)}>
                    {title(t)}
                  </option>
                ))}
              </select>
            </label>
            {item && (
              <>
                <p>
                  {workstationProfiles.find((p) => p.id === item.desired.profile)?.name} ·{' '}
                  {environments.find((e) => e.id === item.desired.environment)?.name ?? 'Automatic environment'} ·{' '}
                  {desktopModes[item.mode]} ·{' '}
                  {item.network === 'offline' ? 'Offline' : 'Keep network restrictions'}
                </p>
                {item.folders.length > 0 && (
                  <p>
                    Review in Files ·{' '}
                    {item.folders
                      .map((id) => folders.find((f) => f.id === id)?.name ?? 'Unavailable folder')
                      .join(', ')}
                  </p>
                )}
                <button
                  className="btn"
                  type="button"
                  onClick={() => {
                    try {
                      change(applyTemplate(org, profile, item.id, item.version))
                      fail('')
                      report('Copied ' + title(item) + ' to this draft. Review the setup before saving.')
                    } catch (e) {
                      fail(e instanceof Error ? e.message : 'Could not apply this template.')
                    }
                  }}
                >
                  Apply template
                </button>
              </>
            )}
          </>
        )}
        <p>
          Save this setup for reuse in {org.name}. Account details, site exceptions and files stay private. Saving
          a template is separate from saving this employee.
        </p>
        {folders.length > 0 && (
          <details>
            <summary>Shared folders to review</summary>
            <p>References only. Review access individually in Files.</p>
            {folders.map((f) => (
              <label className="row" key={f.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(f.id)}
                  onChange={(e) =>
                    setSelected(e.target.checked ? [...selected, f.id] : selected.filter((id) => id !== f.id))
                  }
                />
                {f.name}
              </label>
            ))}
          </details>
        )}
        {item === latest && item && (
          <button type="button" className="btn" disabled={invalid} onClick={() => save(item)}>
            Save as {item.name} v{item.version + 1}
          </button>
        )}
        <div className="ws-save">
          <label className="field">
            New template name
            <input
              placeholder="Marketing workstation"
              maxLength={52}
              value={name}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault()
              }}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button type="button" className="btn" disabled={!name.trim() || invalid} onClick={() => save()}>
            Save template
          </button>
        </div>
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
        {message && <p role="status">{message}</p>}
      </div>
    </details>
  )
}
