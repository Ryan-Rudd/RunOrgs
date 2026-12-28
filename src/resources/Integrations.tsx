import { usesHermes } from '../operations/execution'
import { OwnerTools } from './connectors/OwnerTools'
import { RuntimeConnections } from './RuntimeConnections'
import { services } from '../services'
import { useState } from 'react'
import { Braces, Boxes, Cpu, Hash, Mail, Monitor, Plug, Unplug } from 'lucide-react'
import {
  siGoogle,
  siGmail,
  siGoogledrive,
  siGooglesheets,
  siGithub,
  siNotion,
  siStripe,
  siShopify,
  siHubspot,
  siLinear,
  siDropbox,
  siModelcontextprotocol,
} from 'simple-icons'
import { type Item, type Org, type Options, uid, log } from '../model'
import { edit, open, toast, useOrg } from '../store'
import { Dialog, PageView } from '../ui'
import { Blank, departmentNames, displayTime, Filter, Picker } from './common'
import { list } from './decisions'
import { catalog, isCustom, type Service } from './catalog'

const logos: Record<string, { path: string }> = {
  'Google Workspace': siGoogle,
  Gmail: siGmail,
  'Google Drive': siGoogledrive,
  'Google Sheets': siGooglesheets,
  GitHub: siGithub,
  Notion: siNotion,
  Stripe: siStripe,
  Shopify: siShopify,
  HubSpot: siHubspot,
  Linear: siLinear,
  Dropbox: siDropbox,
  'Custom MCP server': siModelcontextprotocol,
}
const icons: Record<string, typeof Plug> = {
  Outlook: Mail,
  Slack: Hash,
  'Microsoft 365': Boxes,
  'AI providers': Cpu,
  'Computer environments': Monitor,
}

function Brand({ name }: { name: string }) {
  const logo = logos[name]
  const Icon = icons[name] || Braces
  return (
    <span className="res-brand">
      {logo ? (
        <svg viewBox="0 0 24 24" width={20} height={20} fill="currentColor" aria-hidden>
          <path d={logo.path} />
        </svg>
      ) : (
        <Icon size={20} />
      )}
    </span>
  )
}

interface Props {
  org: Org
  value: Item[]
  onChange: (next: Item[]) => void
  full?: boolean
}
type Row = { service: Service; item?: Item }
const connected = (value?: Item) => value?.data?.status === 'Demo' || value?.data?.status === 'Connected'

export function Integrations() {
  const org = useOrg()
  function save(next: Item[]) {
    const changed = next.find((item) => !org.integrations.includes(item))
    edit((o) => {
      o.integrations = next
      if (changed) log(o, changed.name + ' · ' + changed.data?.status, 'Integration', undefined, changed.id)
    })
  }
  return (
    <PageView title="Integrations" actions={usesHermes(org) ? <OwnerTools key={org.id} org={org} /> : undefined}>
      <Connections value={org.integrations} onChange={save} org={org} full />
    </PageView>
  )
}

export function Connections(props: Props) {
  if (usesHermes(props.org)) return <RuntimeConnections org={props.org} full={!!props.full} />
  return <DemoConnections {...props} />
}
function DemoConnections({ org, value, onChange, full = false }: Props) {
  const [tab, setTab] = useState('Available')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Row>()
  const rows: Row[] = []
  for (const service of catalog) {
    const items = value.filter((i) => i.name === service.name || i.type === service.name)
    if (full && ((tab === 'Custom' && !isCustom(service)) || (category && service.category !== category))) continue
    if (!full && ['AI providers', 'Computer environments'].includes(service.name)) continue
    if (!items.length || isCustom(service)) rows.push({ service })
    for (const item of items) rows.push({ service, item })
  }
  const visible = rows.filter(
    ({ service, item }) =>
      (tab !== 'Connected' || connected(item)) &&
      [service.name, service.description, service.category, item?.name]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  return (
    <div className={'res-integrations' + (full ? '' : ' res-compact')}>
      {full && (
        <div className="res-tabs">
          {['Connected', 'Available', 'Custom'].map((t) => (
            <button
              type="button"
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                setTab(t)
                setCategory('')
                setQuery('')
              }}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="res-tools">
        <Filter value={query} onChange={setQuery} placeholder="Search integrations" />
        {full && (
          <select value={category} aria-label="Integration category" onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {[...new Set(catalog.filter((s) => tab !== 'Custom' || isCustom(s)).map((s) => s.category))].map(
              (c) => (
                <option key={c}>{c}</option>
              ),
            )}
          </select>
        )}
      </div>
      <div className="res-services">
        {visible.map(({ service, item }) => {
          const setting = service.name === 'AI providers' || service.name === 'Computer environments'
          return (
            <div key={item?.id || service.name} className="res-service res-line">
              <Brand name={service.name} />
              <div className="grow">
                <div className="row">
                  <b className="truncate">{item?.name || service.name}</b>
                  {item && (
                    <small className="res-badge">{String(item.data?.status || 'Needs configuration')}</small>
                  )}
                </div>
                <p className="res-caption">{service.description}</p>
              </div>
              <button
                type="button"
                className="btn"
                aria-label={(setting || connected(item) ? 'Manage ' : 'Connect ') + (item?.name || service.name)}
                onClick={() =>
                  setting ? open('settings', undefined, service.name) : setSelected({ service, item })
                }
              >
                {setting || connected(item) ? 'Manage' : 'Connect'}
              </button>
            </div>
          )
        })}
        {!visible.length && (
          <Blank title={query || category ? 'No matching integrations.' : 'No connections yet.'} icon={Plug}>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setQuery('')
                setCategory('')
                setTab('Available')
              }}
            >
              Show all tools
            </button>
          </Blank>
        )}
      </div>
      {selected && (
        <Configure
          {...selected}
          org={org}
          dismiss={() => setSelected(undefined)}
          save={(item) => {
            onChange([...value.filter((i) => i.id !== item.id), item])
            setSelected(undefined)
            toast(item.data?.status === 'Disconnected' ? 'Integration disconnected.' : 'Demo configuration saved.')
          }}
        />
      )}
    </div>
  )
}

function Configure({
  org,
  service,
  item,
  dismiss,
  save,
}: Row & { org: Org; dismiss: () => void; save: (item: Item) => void }) {
  const custom = isCustom(service)
  const [name, setName] = useState(item?.name ?? (custom ? '' : service.name))
  const [data, setData] = useState<Options>({
    permissions: service.permissions.slice(0, 1),
    approval: true,
    transport: 'Streamable HTTP',
    ...item?.data,
  })
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  function update(key: string, value: Options[string]) {
    setData({ ...data, [key]: value })
    setResult('')
    setError('')
  }
  function validate() {
    if (!name.trim()) return 'Enter a service name.'
    if (custom && !services.tools.validateEndpoint(String(data.endpoint ?? '')))
      return 'Use a valid HTTPS or localhost URL. Exclude credentials, query parameters and fragments.'
    if (org.integrations.some((i) => i.name === name.trim() && i.id !== item?.id))
      return 'Use a different service name.'
    if (custom && catalog.some((s) => s.name === name.trim()))
      return 'Choose a distinct name for your configuration.'
    return ''
  }
  function persist(disconnect = false) {
    if (!disconnect && validate()) return setError(validate())
    const at = Date.now()
    save({
      id: item?.id ?? uid(),
      name: disconnect ? item!.name : name.trim(),
      type: service.name,
      at,
      data: disconnect
        ? services.tools.disconnect(item!, at).data
        : { ...data, status: 'Demo', lastTest: result ? at : Number(data.lastTest ?? 0) },
    })
  }
  return (
    <Dialog
      title={
        <span className="row">
          <Brand name={service.name} />
          {service.name}
        </span>
      }
      onClose={dismiss}
      width={556}
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          persist()
        }}
      >
        <p className="muted">
          Demo only.{' '}
          {custom
            ? 'Requests and tool calls stay local.'
            : 'Live access requires an OAuth application and service adapter.'}{' '}
          No external account will be linked.
        </p>
        <div className="res-caption">
          {String(item?.data?.status || 'Needs configuration')} · Last live connection{' '}
          {displayTime(Number(data.connectedAt))}
        </div>
        {custom ? (
          <>
            <label className="field">
              Server name
              <input required value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="res-split">
              <label className="field">
                Transport
                <select value={String(data.transport)} onChange={(e) => update('transport', e.target.value)}>
                  <option>Streamable HTTP</option>
                  <option>HTTP + SSE</option>
                  <option>HTTPS</option>
                </select>
              </label>
              <label className="field">
                Authentication reference
                <select value={String(data.ref || '')} onChange={(e) => update('ref', e.target.value)}>
                  <option value="">None</option>
                  {org.vault
                    .filter((v) => v.type === 'API credentials' && !v.trashed)
                    .map((v) => (
                      <option value={v.id} key={v.id}>
                        {v.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <label className="field">
              Endpoint without secrets
              <input
                required
                type="url"
                value={String(data.endpoint || '')}
                placeholder="https://tools.example/mcp"
                onChange={(e) => update('endpoint', e.target.value)}
              />
            </label>
            <label className="field">
              Available tools
              <input
                placeholder="Search, list projects"
                value={String(data.tools || '')}
                onChange={(e) => update('tools', e.target.value)}
              />
            </label>
          </>
        ) : (
          <label className="field">
            Demo account
            <input
              placeholder="Team workspace"
              value={String(data.account || '')}
              onChange={(e) => update('account', e.target.value)}
            />
          </label>
        )}
        <Picker
          label="Requested permissions"
          options={service.permissions.map((name) => ({ name, id: name }))}
          value={list(data.permissions)}
          onChange={(v) => update('permissions', v)}
        />
        <Picker
          label="Authorized employees"
          options={org.employees.filter((e) => !e.archived)}
          value={list(data.employees)}
          onChange={(v) => update('employees', v)}
        />
        <Picker
          label="Authorized departments"
          options={departmentNames(org).map((name) => ({ name, id: name }))}
          value={list(data.departments)}
          onChange={(v) => update('departments', v)}
        />
        <label className="res-checkbox">
          <input
            type="checkbox"
            checked={!!data.approval}
            onChange={(e) => update('approval', e.target.checked)}
          />
          Require owner approval before use
        </label>
        <small className="res-caption">Organization restrictions always apply. Keep secrets in Vault.</small>
        {result && (
          <p role="status" className="muted">
            {result}
          </p>
        )}
        {error && (
          <p role="alert" className="res-error">
            {error}
          </p>
        )}
        <div className="res-actions">
          {connected(item) && (
            <button type="button" className="danger" onClick={() => persist(true)}>
              <Unplug />
              Disconnect
            </button>
          )}
          <span className="grow" />
          <button
            type="button"
            className="btn"
            onClick={() => {
              const error = validate()
              setError(error)
              setResult(
                error ? '' : 'Local configuration is valid. A live connection test requires a service adapter.',
              )
            }}
          >
            Test configuration
          </button>
          <button type="submit" className="primary">
            {connected(item) ? 'Save changes' : 'Connect in demo'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
