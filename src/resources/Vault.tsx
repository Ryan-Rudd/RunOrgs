import { useEffect, useRef, useState } from 'react'
import {
  Building2,
  Clock3,
  CreditCard,
  Eye,
  History,
  KeyRound,
  LockKeyhole,
  Mail,
  Notebook,
  Pencil,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  Vault as VaultIcon,
  type LucideIcon,
} from 'lucide-react'
import { log, uid, type Item, type Options, type Org } from '../model'
import { edit, open, toast, useApp, useOrg } from '../store'
import { Dialog, IconButton, Menu, PageView } from '../ui'
import { Blank, displayTime, Filter, Picker, Rail } from './common'
import { invalidateRequests, list, requestUse } from './decisions'
import { usesHermes } from '../operations/execution'
import { fields, groups, itemKind, secretLabel, validateMetadata, type Group } from './vaultModel'
import { ComputerAccess } from './ComputerAccess'

const icons: Record<Group, LucideIcon> = {
  Logins: LockKeyhole,
  'Payment methods': CreditCard,
  'Email accounts': Mail,
  'API credentials': KeyRound,
  'Business identities': Building2,
  'Secure notes': Notebook,
}
const all = 'All items'
const shared = 'Shared resources'
const recent = 'Recently used'

function reference(org: Org, id: string) {
  return 'vault:' + org.id + ':' + id
}
function lastUsed(item: Item) {
  return Number(item.data?.lastUsed) || 0
}

function metadataFields(type: Group, live: boolean) {
  return fields[type].filter(
    ([key, , kind]) =>
      !live ||
      (kind !== 'check' &&
        ![
          'daily',
          'capabilities',
          'rotation',
          'restrictions',
          'public',
          'limit',
          'transaction',
          'threshold',
          'merchants',
        ].includes(key)),
  )
}

export function Vault() {
  const org = useOrg()
  const live = usesHermes(org)
  const categories = groups.filter((type) => !live || type !== 'Payment methods')
  const [active, setActive] = useState(all)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<{ id: string; type: Group; creating?: boolean }>()
  const [storage, setStorage] = useState('Browser preview · metadata only')
  useEffect(() => {
    window.desktop
      ?.info()
      .then((info) =>
        setStorage(
          info.secure
            ? 'OS-encrypted secrets'
            : live
              ? 'System encryption unavailable'
              : 'Secrets available for this session only',
        ),
      )
      .catch(() => setStorage('Credential service unavailable'))
  }, [live])
  const entries = org.vault
    .filter((item) => {
      if (
        item.trashed ||
        ![item.name, item.type, item.data?.service].join(' ').toLowerCase().includes(query.toLowerCase())
      )
        return false
      return (
        active === all ||
        active === item.type ||
        (active === shared && list(item.data?.employees).length > 0) ||
        (active === recent && lastUsed(item) > 0)
      )
    })
    .sort((a, b) => (active === recent ? lastUsed(b) - lastUsed(a) : a.name.localeCompare(b.name)))
  const current = org.vault.find((v) => v.id === selected?.id)

  return (
    <PageView
      title="Vault"
      actions={
        <>
          <button className="btn" onClick={() => open('lock')}>
            <LockKeyhole />
            Lock workspace
          </button>
          <Menu
            trigger={
              <button className="primary">
                <Plus />
                New item
              </button>
            }
            items={categories.map((type) => ({
              label: type,
              icon: icons[type],
              onSelect: () => setSelected({ id: uid(), type, creating: true }),
            }))}
          />
        </>
      }
    >
      <div className="res-frame">
        <Rail
          active={active}
          change={(v) => {
            setActive(v)
            setQuery('')
          }}
          options={[
            [all, VaultIcon],
            ...categories.map((g): [string, LucideIcon] => [g, icons[g]]),
            ...(!live
              ? ([
                  [shared, Users],
                  [recent, Clock3],
                ] as [string, LucideIcon][])
              : []),
          ]}
        >
          <hr />
          <button onClick={() => open('settings', undefined, 'Security')}>
            <SlidersHorizontal />
            Security settings
          </button>
        </Rail>
        <section>
          <div className="res-tools">
            <Filter placeholder="Search vault" value={query} onChange={setQuery} />
          </div>
          <div className="row res-heading">
            <span className="grow truncate">
              {org.name} · {active}
            </span>
            <span className="res-date">{live ? 'Last updated' : 'Last used'}</span>
          </div>
          {!entries.length && (
            <Blank icon={VaultIcon} title={query ? 'No matching items.' : 'No items here yet.'}>
              <small>
                {query
                  ? 'Search by service or item name.'
                  : live
                    ? 'Add a login or secure note using New item.'
                    : 'Add a login, managed identity or payment reference using New item.'}
              </small>
            </Blank>
          )}
          {entries.map((item) => {
            const type = itemKind(item)
            const Icon = icons[type]
            const count = live
              ? 0
              : list(item.data?.employees).filter((id) => org.employees.some((e) => e.id === id && !e.archived))
                  .length
            const date = live ? item.at : lastUsed(item)
            return (
              <div key={item.id} className="res-line">
                <button className="res-item" onClick={() => setSelected({ id: item.id, type })}>
                  <span className="res-vault-icon">
                    <Icon size={18} />
                  </span>
                  <span className="grow">
                    <b className="truncate">
                      {item.name}
                      {type === 'Payment methods' && item.data?.last4
                        ? ' · •••• ' + String(item.data.last4).slice(-4)
                        : ''}
                    </b>
                    <small className="truncate">
                      {type} · {org.name} ·{' '}
                      {live && type === 'Logins'
                        ? 'Owner-assisted login'
                        : count
                          ? count + ' authorized ' + (count === 1 ? 'employee' : 'employees')
                          : 'Owner only'}
                    </small>
                  </span>
                  <span className="res-date">{date ? displayTime(date) : 'Never'}</span>
                </button>
              </div>
            )
          })}
          <p className="res-caption row" style={{ marginTop: 20 }}>
            <ShieldCheck />
            {storage} ·{' '}
            {live ? 'Only you can enter saved passwords on employee computers.' : 'Employee access is simulated.'}
          </p>
        </section>
      </div>
      {selected && (selected.creating || current) && (
        <VaultDialog
          key={org.id + ':' + selected.id}
          {...selected}
          org={org}
          item={current}
          dismiss={() => setSelected(undefined)}
          onSave={() => {
            setSelected(undefined)
            setActive(all)
            setQuery('')
          }}
        />
      )}
    </PageView>
  )
}

type DialogProps = { id: string; type: Group; org: Org; item?: Item; dismiss: () => void; onSave: () => void }
function VaultDialog(props: DialogProps) {
  const { org, id, type, item, dismiss, onSave } = props
  const live = usesHermes(org)
  const [mode, setMode] = useState(item ? 'details' : 'edit')
  const [user, setUser] = useState('')
  const [status, setStatus] = useState('')
  const [available, setAvailable] = useState(false)
  const [encrypted, setEncrypted] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const secret = secretLabel(type)
  const ref = reference(org, id)
  useEffect(() => {
    if (!secret) return
    if (!window.desktop) {
      setStatus('Use the desktop app to store credentials. Browser preview saves only descriptive fields.')
      return
    }
    const bridge = window.desktop
    Promise.all([bridge.hasSecret(ref), bridge.info()])
      .then(([exists, info]) => {
        setAvailable(exists)
        setEncrypted(info.secure)
        setStatus(
          (exists ? '•••••••• · ' : '') +
            (info.secure ? 'OS-encrypted' : live ? 'System encryption required' : 'This session only'),
        )
      })
      .catch(() => setStatus('Credential service unavailable.'))
  }, [ref, secret, live])

  async function reveal() {
    if (!window.desktop || busy) return
    setBusy(true)
    try {
      const shown = await window.desktop.reveal(ref)
      if (shown)
        edit((o) => {
          if (o.id === org.id) log(o, 'Protected value viewed by owner', 'Vault', undefined, id)
        })
      else toast('Protected value not shown.')
    } catch {
      toast('Credential unavailable. Check system credential access.')
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    setBusy(true)
    try {
      if (secret) await window.desktop?.secret(ref, null)
      edit((o) => {
        if (o.id !== org.id) return
        invalidateRequests(o, id)
        o.vault = o.vault.filter((v) => v.id !== id)
        if (!usesHermes(o))
          for (const tool of o.integrations) {
            if (tool.data?.ref === id) tool.data = { ...tool.data, ref: '', status: 'Needs configuration' }
          }
        log(o, 'Vault item removed', 'Vault', undefined, id)
      })
      dismiss()
      toast('Vault item removed.')
    } catch {
      setError('Unable to remove the credential. Check the credential service and try again.')
    } finally {
      setBusy(false)
    }
  }
  function revoke() {
    if (live) return
    edit((o) => {
      const entry = o.vault.find((v) => v.id === id)
      if (!entry) return
      invalidateRequests(o, id)
      entry.data = { ...entry.data, employees: [] }
      entry.at = Date.now()
      log(o, 'Employee grants revoked', 'Vault', undefined, id)
    })
    setUser('')
    setMode('details')
    toast('Access revoked.')
  }
  const data = item?.data ?? {}
  const employees = live ? [] : org.employees.filter((e) => !e.archived && list(data.employees).includes(e.id))
  const logs = org.events.filter((e) => e.type === 'Vault' && e.targetId === id)
  const pending = org.approvals.filter((a) => a.data?.vaultId === id && a.status === 'Pending')
  const risks = org.integrations.filter((tool) => tool.data?.ref === id)
  return (
    <Dialog
      title={item?.name ?? type}
      width={566}
      onClose={() => {
        if (!busy) dismiss()
      }}
    >
      {mode === 'edit' ? (
        <VaultForm
          {...props}
          status={status}
          encrypted={encrypted}
          setBusy={setBusy}
          busy={busy}
          back={() => (item ? setMode('details') : dismiss())}
          onSave={onSave}
        />
      ) : mode === 'remove' || mode === 'revoke' ? (
        <div className="stack">
          <h3>{mode === 'remove' ? 'Delete this item?' : 'Revoke employee access?'}</h3>
          <p className="muted">
            {live ? (
              'Deleting this item removes its metadata and any stored secret. This cannot be undone.'
            ) : (
              <>
                This removes {employees.length} employee grants and expires {pending.length} pending requests.
                {mode === 'remove' &&
                  ' Any stored secret will be deleted. ' + risks.length + ' integrations will lose access.'}
              </>
            )}
          </p>
          {error && (
            <p className="res-error" role="alert">
              {error}
            </p>
          )}
          <div className="res-actions">
            <button className="btn" onClick={() => setMode('details')}>
              Cancel
            </button>
            <button className="btn danger" disabled={busy} onClick={mode === 'remove' ? remove : revoke}>
              {mode === 'remove' ? 'Delete item' : 'Revoke grants'}
            </button>
          </div>
        </div>
      ) : (
        <div className="stack">
          <div className="res-caption">
            {type} · {org.name} ·{' '}
            {live ? (type === 'Logins' ? 'Owner-assisted login' : 'Owner only') : 'Demo access'}
          </div>
          <dl className="res-info">
            {metadataFields(type, live)
              .filter(([key]) => data[key] !== undefined && data[key] !== '')
              .map(([key, label, kind]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>
                    {kind === 'check'
                      ? data[key]
                        ? 'Enabled'
                        : 'Disabled'
                      : kind === 'four'
                        ? '•••• ' + String(data[key]).slice(-4)
                        : String(data[key])}
                  </dd>
                </div>
              ))}
            {!live && type === 'Payment methods' && (
              <div>
                <dt>Available allowance</dt>
                <dd>
                  {org.settings.spendingEnabled
                    ? Math.min(Number(data.limit || 0), Number(org.settings.monthlyBudget || 0))
                    : 0}{' '}
                  {org.currency || 'USD'} · simulated
                </dd>
              </div>
            )}
            {!live && type === 'Business identities' && (
              <div>
                <dt>Shareable fields</dt>
                <dd>{list(data.registrationFields).join(', ') || 'None'}</dd>
              </div>
            )}
            {secret && (
              <div>
                <dt>{secret}</dt>
                <dd className="row">
                  {available ? status : 'No saved value · ' + status}
                  {available && (
                    <IconButton label="View protected value" disabled={busy} onClick={reveal}>
                      <Eye />
                    </IconButton>
                  )}
                </dd>
              </div>
            )}
            {live ? (
              <div>
                <dt>Last updated</dt>
                <dd>{displayTime(item?.at)}</dd>
              </div>
            ) : (
              <>
                <div>
                  <dt>Last used</dt>
                  <dd>{item && lastUsed(item) ? displayTime(lastUsed(item)) : 'Never'}</dd>
                </div>
                <div>
                  <dt>Authorized employees</dt>
                  <dd>{employees.map((e) => e.name).join(', ') || 'None'}</dd>
                </div>
              </>
            )}
          </dl>
          {live &&
            type === 'Logins' &&
            (available && encrypted && window.desktop?.computerVault ? (
              <ComputerAccess org={org} itemId={id} />
            ) : (
              <p className="res-caption">
                Save an encrypted password in the desktop app to grant access on employee computers.
              </p>
            ))}
          {employees.length > 0 && (
            <>
              <div className="row">
                <select aria-label="Requesting employee" value={user} onChange={(e) => setUser(e.target.value)}>
                  <option value="">Choose an employee</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
                <button
                  className="btn"
                  disabled={!user || pending.some((a) => a.employeeId === user)}
                  onClick={() => {
                    if (!item) return
                    edit((o) => {
                      requestUse(o, item, user)
                    })
                    toast('Access request sent to Approvals.')
                    dismiss()
                  }}
                >
                  Request demo use
                </button>
              </div>
              <small className="res-caption">Review each use in Approvals. No secret is disclosed.</small>
            </>
          )}
          <details className="res-picker">
            <summary>
              {live && type === 'Logins' ? 'Item history' : 'Access log'}
              <span>
                <History />
              </span>
            </summary>
            {!logs.length ? (
              <p className="res-caption">No recorded access.</p>
            ) : (
              logs.map((event) => (
                <div key={event.id} className="res-line res-item">
                  <span className="grow">
                    {event.title}
                    <small>{org.employees.find((e) => e.id === event.employeeId)?.name || 'Owner'}</small>
                  </span>
                  <small>{displayTime(event.at)}</small>
                </div>
              ))
            )}
          </details>
          <div className="res-actions">
            <IconButton label="Delete item" className="danger" onClick={() => setMode('remove')}>
              <Trash2 />
            </IconButton>
            <span className="grow" />
            {employees.length > 0 && (
              <button className="btn" onClick={() => setMode('revoke')}>
                Revoke grants
              </button>
            )}
            {(!live || type !== 'Payment methods') && (
              <button className="primary" onClick={() => setMode('edit')}>
                <Pencil />
                Edit item
              </button>
            )}
          </div>
        </div>
      )}
    </Dialog>
  )
}

function VaultForm({
  org,
  item,
  type,
  id,
  status,
  encrypted,
  busy,
  setBusy,
  back,
  onSave,
}: DialogProps & {
  status: string
  encrypted: boolean
  busy: boolean
  setBusy: (v: boolean) => void
  back: () => void
}) {
  const live = usesHermes(org)
  const [name, setName] = useState(item?.name ?? '')
  const [data, setData] = useState<Options>({ review: true, ...item?.data })
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const secret = secretLabel(type)
  function update(key: string, value: Options[string]) {
    setData({ ...data, [key]: value })
  }
  async function save() {
    if (busy) return
    const value = input.current?.value ?? ''
    const error = validateMetadata(type, name, data, value)
    if (error) return setError(error)
    setBusy(true)
    try {
      if (value && window.desktop) await window.desktop.secret(reference(org, id), value)
      if (input.current) input.current.value = ''
      if (useApp.getState().ws.active !== org.id) return
      const metadata = live
        ? Object.fromEntries(
            metadataFields(type, true)
              .filter(([key]) => data[key] !== undefined)
              .map(([key]) => [key, data[key]]),
          )
        : data
      const next: Item = { id, name: name.trim(), type, data: metadata, at: Date.now() }
      edit((o) => {
        invalidateRequests(o, id)
        const index = o.vault.findIndex((entry) => entry.id === id)
        if (index === -1) o.vault.unshift(next)
        else o.vault[index] = next
        const rotation = live && type === 'Logins' && item && value
        log(
          o,
          rotation
            ? 'Password replaced and computer grants cleared'
            : item
              ? 'Vault item updated'
              : 'Vault item added',
          'Vault',
          undefined,
          id,
        )
      })
      onSave()
      toast('Vault item saved.')
    } catch {
      setError('Secure storage failed. Verify your system credential settings.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="stack"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <p className="res-caption">
        {live
          ? 'Descriptive fields are included in workspace exports. Enter secrets only in the protected field.'
          : type === 'Payment methods'
            ? 'Demo metadata only. Payment processing requires a tokenized provider. Never enter full card numbers or security codes.'
            : type === 'Email accounts'
              ? 'This saves a sending identity. Provisioning an address requires a connected email provider.'
              : 'Descriptive fields are included in workspace exports. Keep secrets out of these fields.'}
      </p>
      <label className="field">
        {type === 'Payment methods' ? 'Card nickname' : 'Item name'}
        <input required maxLength={120} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="res-split">
        {metadataFields(type, live).map(([key, label, kind = 'text']) =>
          kind === 'check' ? (
            <label className="res-checkbox" key={key}>
              <input type="checkbox" checked={!!data[key]} onChange={(e) => update(key, e.target.checked)} />
              {label}
            </label>
          ) : (
            <label className="field" style={kind === 'long' ? { gridColumn: '1/-1' } : undefined} key={key}>
              {label}
              {kind === 'long' ? (
                <textarea value={String(data[key] ?? '')} onChange={(e) => update(key, e.target.value)} />
              ) : (
                <input
                  type={kind === 'four' ? 'text' : kind}
                  min={kind === 'number' ? 0 : undefined}
                  maxLength={kind === 'four' ? 4 : 256}
                  pattern={kind === 'four' ? '[0-9]{4}' : undefined}
                  inputMode={kind === 'four' ? 'numeric' : undefined}
                  step={kind === 'number' && type === 'Payment methods' ? 0.01 : undefined}
                  required={kind === 'four' || (kind === 'email' && type === 'Email accounts')}
                  value={String(data[key] ?? '')}
                  onChange={(e) =>
                    update(key, kind === 'number' && e.target.value ? Number(e.target.value) : e.target.value)
                  }
                />
              )}
            </label>
          ),
        )}
      </div>
      {secret && (
        <label className="field">
          {secret}
          <input
            type="password"
            ref={input}
            disabled={!window.desktop || (live && !encrypted)}
            autoComplete="new-password"
            maxLength={65536}
            placeholder={item ? 'Leave blank to keep unchanged' : 'Stored separately on desktop'}
          />
          <small className="res-caption">
            {status}
            {live && type === 'Logins' && item
              ? ' · Replacing the saved password clears computer grants. Change it with the service first.'
              : window.desktop
                ? ' · Reveal saved values in the native viewer.'
                : ''}
          </small>
        </label>
      )}
      {!live && type === 'Business identities' && (
        <Picker
          label="Approved registration fields"
          options={metadataFields(type, live)
            .filter(([, , kind]) => kind !== 'check')
            .map(([, label]) => ({ name: label, id: label }))}
          value={list(data.registrationFields)}
          onChange={(v) => update('registrationFields', v)}
        />
      )}
      {!live && (
        <Picker
          label="Authorized employees"
          options={org.employees.filter((e) => !e.archived)}
          value={list(data.employees)}
          onChange={(v) => update('employees', v)}
        />
      )}
      {error && (
        <p className="res-error" role="alert">
          {error}
        </p>
      )}
      <div className="res-actions">
        <button type="button" className="btn" disabled={busy} onClick={back}>
          Cancel
        </button>
        <button className="primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save item'}
        </button>
      </div>
    </form>
  )
}
