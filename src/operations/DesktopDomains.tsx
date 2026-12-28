import { useState } from 'react'
import { log } from '../model'
import { edit, toast, useApp, useOrg } from '../store'
import { validDesktopDomains } from './domains'

export function DesktopDomains() {
  const org = useOrg()
  const detached = useApp((s) => s.detached)
  const domains = org.settings.desktopDomains ?? []
  const valid = validDesktopDomains(domains)
  if (detached) return <p>Manage company research domains in the main window.</p>
  return (
    <DomainEditor
      key={JSON.stringify([org.id, domains])}
      initial={valid ? domains.join('\n') : ''}
      invalid={!valid}
    />
  )
}

function DomainEditor({ initial, invalid }: { initial: string; invalid: boolean }) {
  const [value, setValue] = useState(initial)
  const domains = [
    ...new Set(
      value
        .split('\n')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ),
  ]
  const valid = validDesktopDomains(domains)
  const save = () => {
    if (!valid) return
    edit((org) => {
      org.settings.desktopDomains = domains
      log(org, 'Updated company desktop research domains · ' + (domains.length || 'All public hosts'), 'Policy')
    })
    toast('Research domains saved. Changes take effect when the execution host syncs.')
  }
  return (
    <>
      <label className="field">
        Approved research domains
        <textarea
          rows={3}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="example.org"
          autoCapitalize="none"
          spellCheck={false}
        />
      </label>
      <p className="muted">
        Enter one exact hostname per line. List each subdomain separately. Leave blank to allow any public HTTPS
        host, subject to the network policy.
      </p>
      <p className="muted">
        This company rule applies to desktop research, including interactive Firefox visits. Text-only reads
        require approval. Public visits and searches follow Computer approvals. Listing a host here does not
        grant guest network access.
      </p>
      {!valid ? (
        <p role="alert">Use public hostnames only, without URLs, ports, wildcards or IP addresses.</p>
      ) : invalid ? (
        <p role="alert">The saved list is invalid. Research is blocked until you replace or clear the list.</p>
      ) : null}
      <button type="button" className="btn" disabled={!valid || (!invalid && value === initial)} onClick={save}>
        Save domains
      </button>
    </>
  )
}
