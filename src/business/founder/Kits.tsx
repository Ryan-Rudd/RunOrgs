import { useState } from 'react'
import { edit, open, saveText, useOrg } from '../../store'
import { log } from '../../model'
import { catalog } from './catalog'
import { install, readPackage, seal, uninstall, validateInstall } from './packages'
import type { Kit, Manifest } from './schema'

function Contents({ kit }: { kit: Manifest }) {
  const types = [...new Set(kit.components.map((c) => c.type))]
  return (
    <div className="stack">
      <p>{kit.description}</p>
      <p className="muted">
        {kit.id} · v{kit.version} · {kit.author} · {kit.source} · {kit.license} · RunOrgs ≥ {kit.minimumRuntime}
      </p>
      {types.map((type) => (
        <div key={type}>
          <strong>{type.replaceAll('-', ' ')}</strong> ·{' '}
          {kit.components
            .filter((c) => c.type === type)
            .map((c) => c.name)
            .join(' · ')}
        </div>
      ))}
      <p>Requested access · {kit.permissions.join(', ') || 'None'}</p>
      <p>Dependencies · {kit.dependencies.map((d) => d.id + ' ' + d.version).join(', ') || 'None'}</p>
      <p>Checks · {kit.tests.map((t) => t.minimum + ' × ' + t.requires).join(', ')}</p>
      <p className="muted">
        Installation adds a reference to this workspace. No permissions are granted, accounts connected or
        employees hired.
      </p>
    </div>
  )
}
export function Kits() {
  const org = useOrg()
  const [review, show] = useState<{ kit: Kit; rollback: boolean; origin: string }>(),
    [error, fail] = useState(''),
    [active, pick] = useState(catalog[0].id)
  const state = org.founder
  if (!state) return null
  const selected = catalog.find((k) => k.id === active)!.manifest
  const preview = async (task: () => Promise<Kit>, origin: string, rollback = false) => {
    fail('')
    show(undefined)
    try {
      const kit = await task()
      show({ kit, rollback, origin })
    } catch (e) {
      fail((e as Error).message)
    }
  }
  function apply(kit: Kit, remove = false) {
    try {
      edit((o) => {
        if (!o.founder || o.id !== org.id) throw Error('Reopen the company first.')
        if (remove) uninstall(o.founder, kit.id)
        else install(o.founder, kit, review?.rollback)
        log(
          o,
          (remove ? 'Removed ' : review?.rollback ? 'Rolled back ' : 'Installed ') + kit.name + ' v' + kit.version,
          'Business kit',
        )
      })
      show(undefined)
      fail('')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  let issue = ''
  const old = state.kits.find((k) => k.id === review?.kit.id)
  if (review)
    try {
      validateInstall(review.kit, state.kits, review.rollback)
    } catch (e) {
      issue = (e as Error).message
    }
  return (
    <div className="stack">
      <label className="field">
        Built-in catalog
        <select
          value={active}
          onChange={(e) => {
            pick(e.target.value)
            show(undefined)
            fail('')
          }}
        >
          {catalog.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
        </select>
      </label>
      <div className="row">
        <button className="btn" onClick={() => void preview(() => seal(selected), 'Built-in catalog')}>
          Review kit
        </button>
        <button
          className="btn"
          onClick={async () => {
            const kit = await seal(selected)
            saveText(kit.id + '.json', JSON.stringify(kit, null, 2))
          }}
        >
          Export public kit
        </button>
        <label className="btn">
          Import local kit
          <input
            type="file"
            accept=".json"
            aria-label="Import local kit"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f)
                void preview(async () => {
                  if (f.size > 65536) throw Error('Choose a kit smaller than 64 KB.')
                  return readPackage(await f.text())
                }, 'Untrusted local file')
            }}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      {review && (
        <div className="founder-card stack">
          <h3>
            {review.kit.name} · {review.origin}
          </h3>
          <Contents kit={review.kit} />
          <small>Content checksum · {review.kit.integrity}</small>
          <small>A checksum checks for changes. Author and license are self-reported on local imports.</small>
          {old && (
            <details>
              <summary>Compare installed v{old.version}</summary>
              <Contents kit={old} />
            </details>
          )}
          {issue && (
            <p role="alert" className="danger">
              {issue}
            </p>
          )}
          <div className="row">
            <button className="btn" onClick={() => show(undefined)}>
              Cancel
            </button>
            <button className="primary" disabled={!!issue} onClick={() => apply(review.kit)}>
              {review.rollback ? 'Confirm rollback' : old ? 'Install update' : 'Install kit'}
            </button>
          </div>
        </div>
      )}
      {!!state.kits.length && <h3>Installed references</h3>}
      {state.kits.map((kit) => {
        const old = state.previous.find((k) => k.id === kit.id)
        return (
          <details key={kit.id}>
            <summary>
              {kit.name} · {kit.version}
            </summary>
            <Contents kit={kit} />
            <div className="row">
              {kit.components
                .filter((c) => c.type === 'employee')
                .map((c, i) => (
                  <button className="btn" key={i} onClick={() => open('appoint', undefined, 'role:' + c.name)}>
                    Review hire · {c.name}
                  </button>
                ))}
              {old && (
                <button
                  className="btn"
                  onClick={() => void preview(() => readPackage(JSON.stringify(old)), 'Previous version', true)}
                >
                  Roll back to {old.version}
                </button>
              )}
              <button className="btn" onClick={() => saveText(kit.id + '.json', JSON.stringify(kit, null, 2))}>
                Export manifest
              </button>
              <button className="btn" onClick={() => apply(kit, true)}>
                Remove kit
              </button>
            </div>
          </details>
        )
      })}
    </div>
  )
}
