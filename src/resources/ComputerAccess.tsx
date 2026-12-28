import { useEffect, useState } from 'react'
import { History } from 'lucide-react'
import type { ComputerVaultRequest, ComputerVaultResult } from '../../electron/runtime/desktopVault'
import type { Org } from '../model'
import { displayTime } from './common'

const durations = [
  [1, '1 hour'],
  [24, '1 day'],
  [168, '7 days'],
  [720, '30 days'],
] as const
const actions = {
  grant: 'Access granted',
  revoke: 'Access revoked',
  authorize: 'Private login approved',
  filled: 'Password entered',
  failed: 'Private input failed',
}

export function ComputerAccess({ org, itemId }: { org: Org; itemId: string }) {
  const [access, setAccess] = useState<ComputerVaultResult>()
  const [error, setError] = useState('')
  const [employee, setEmployee] = useState('')
  const [hours, setHours] = useState<(typeof durations)[number][0]>(24)
  const [busy, setBusy] = useState(false)
  const [automatic, setAutomatic] = useState(false)
  const login = org.vault.find((entry) => entry.id === itemId)
  const canBind = !!login?.data?.username && /^https:\/\//i.test(String(login?.data?.website))
  const [now, setNow] = useState(Date.now)
  const orgId = org.id
  useEffect(() => {
    let cancelled = false
    window.desktop
      ?.computerVault({ action: 'inspect', orgId, itemId })
      .then((value) => {
        if (!cancelled) setAccess(value)
      })
      .catch(() => {
        if (!cancelled) setError('Open this company in the main window with system encryption enabled.')
      })
    return () => {
      cancelled = true
    }
  }, [orgId, itemId])
  useEffect(() => {
    const delay = Math.min(...(access?.grants ?? []).map((g) => g.expiresAt).filter((at) => at > now)) - Date.now()
    if (!Number.isFinite(delay)) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(1, Math.min(delay, 2_000_000_000)))
    return () => window.clearTimeout(timer)
  }, [access, now])

  async function update(data: ComputerVaultRequest) {
    if (!window.desktop || busy) return
    setBusy(true)
    setError('')
    try {
      setAccess(await window.desktop.computerVault(data))
      setNow(Date.now())
      setEmployee('')
      setAutomatic(false)
    } catch {
      setError('Access could not be updated. Reopen this item and check your system credential settings.')
    } finally {
      setBusy(false)
    }
  }

  const people = org.employees.filter(
    (e) =>
      !e.archived &&
      org.settings.employeeDesktop === true &&
      e.profile?.desktopMode !== 'none' &&
      e.permissions?.computer !== false,
  )
  const name = (id: string | null) =>
    id === null ? 'All eligible employees' : (org.employees.find((e) => e.id === id)?.name ?? 'Former employee')
  const grants = access?.grants ?? []
  const all = employee === 'company'
  const selected = people.find((person) => person.id === employee.slice(3))
  const canConnect = selected && !org.paused && !selected.paused && selected.permissions?.browse !== false
  return (
    <section className="vault-access" aria-label="Computer access">
      <div className="row">
        <h3 className="grow">Computer access</h3>
        {grants.length > 1 && (
          <button
            className="btn"
            disabled={busy}
            onClick={() => update({ action: 'revoke', orgId, itemId, employeeId: null })}
          >
            Revoke all
          </button>
        )}
      </div>
      {access && (
        <>
          <p className="res-caption">
            Approve entries individually or allow saved sign-in for one employee on a specific site. Revoking stops
            future entries. Sign out on the computer to end an existing session.
          </p>
          {grants.length > 0 && (
            <div className="res-picker-list">
              {grants.map(({ employeeId, expiresAt, automaticOrigin }) => (
                <div key={employeeId} className="row res-line res-item">
                  <span className="grow truncate">
                    {name(employeeId)}
                    <small>
                      {automaticOrigin ? 'Saved sign-in · ' + automaticOrigin + ' · ' : 'Manual · '}
                      {!people.some((e) => e.id === employeeId)
                        ? 'Inactive'
                        : expiresAt <= now
                          ? 'Expired'
                          : 'Until ' + displayTime(expiresAt)}
                    </small>
                  </span>
                  <button
                    className="btn"
                    disabled={busy}
                    aria-label={'Revoke access for ' + name(employeeId)}
                    onClick={() => update({ action: 'revoke', orgId, itemId, employeeId })}
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
          {people.length ? (
            <div className="vault-grant">
              <select
                aria-label="Employee computer"
                value={employee}
                disabled={busy}
                onChange={(e) => {
                  setEmployee(e.target.value)
                  setAutomatic(false)
                }}
              >
                <option value="">Choose an employee</option>
                <option value="company">All eligible employees</option>
                {people.map((e) => (
                  <option key={e.id} value={'id:' + e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Access duration"
                value={hours}
                disabled={busy}
                onChange={(e) => setHours(durations.find(([value]) => value === Number(e.target.value))![0])}
              >
                {durations.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                className="btn"
                disabled={!employee || busy}
                onClick={() =>
                  update(
                    automatic && !all && canBind && canConnect
                      ? { action: 'autoGrant', orgId, itemId, employeeId: employee.slice(3), hours }
                      : { action: 'grant', orgId, itemId, employeeId: all ? null : employee.slice(3), hours },
                  )
                }
              >
                Grant access
              </button>
            </div>
          ) : (
            <small className="res-caption">
              Enable a Linux desktop for an employee in Computers to grant access.
            </small>
          )}
          {employee &&
            !all &&
            (!canConnect ? (
              <small className="res-caption">Saved sign-in needs an active employee with browsing enabled.</small>
            ) : canBind ? (
              <label className="res-checkbox">
                <input
                  type="checkbox"
                  checked={automatic}
                  disabled={busy}
                  onChange={(e) => setAutomatic(e.target.checked)}
                />
                Submit this login on approved private sign-in tasks. I’ll handle verification and return control.
              </label>
            ) : (
              <small className="res-caption">Add an HTTPS website and username to enable saved sign-in.</small>
            ))}
          {all && (
            <small className="res-caption">
              This replaces existing expiry times for the current team. New hires need a separate grant.
            </small>
          )}
          {access.history.length > 0 && (
            <details className="res-picker">
              <summary>
                Computer access history
                <span>
                  <History />
                </span>
              </summary>
              <div className="res-picker-list">
                {access.history.map((event, index) => (
                  <div className="res-line res-item" key={index}>
                    <span className="grow">
                      {actions[event.action]}
                      <small>
                        {name(event.employeeId)}
                        {event.expiresAt ? ' · Until ' + displayTime(event.expiresAt) : ''}
                      </small>
                    </span>
                    <small>{displayTime(event.at)}</small>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
      {error && (
        <p className="res-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
