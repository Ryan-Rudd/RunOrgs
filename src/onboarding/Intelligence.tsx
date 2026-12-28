import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  RotateCcw,
  Zap,
  Check,
  ChevronRight,
  Clipboard,
  ExternalLink,
  KeyRound,
  LogIn,
  RefreshCw,
  Unplug,
} from 'lucide-react'
import { modelIdPattern, reasoningEfforts } from '../../electron/runtime/types'
import { ModelCatalog } from './ModelCatalog'
import './intelligence-form.css'
import { runtimeCall } from '../runtime/client'
import { confirmAction, toast, useApp } from '../store'
import {
  authorizationStates,
  useRemoteHost,
  connectionError,
  displayProvider,
  modelServer,
  oauthProvider,
  type ActiveConnection,
  type Authorization,
} from './runtime-types'

const apiOptions = [
  'OpenAI',
  'Anthropic',
  'Google Gemini',
  'OpenRouter',
  'Ollama',
  'Custom OpenAI-compatible endpoint',
]
const effortNames = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max' }
type Props = {
  employeeId?: string
  onSaved?: (result: ActiveConnection) => void
  orgId?: string
  onBusy?: (value: boolean) => void
}

/** Device instructions stay local to this mounted view. The service owns
 * provider polling, token exchange and credential storage. */
function DeviceLogin({
  connected,
  onBusy,
  onReady,
}: {
  connected: boolean
  onBusy: (value: boolean) => void
  onReady: (ready: boolean) => void
}) {
  const [info, setInfo] = useState<Authorization | undefined>(
    connected ? { state: 'connected', detail: 'ChatGPT is connected through Hermes.' } : undefined,
  )
  const [error, setError] = useState('')
  const [requesting, setRequesting] = useState(false)
  const [now, setNow] = useState(Date.now())
  const token = useRef(0)
  const owns = useRef(false)
  const mounted = useRef(true)
  const pending = info?.state === 'starting' || info?.state === 'waiting'
  const remaining = info?.expiresAt ? Math.max(0, Math.ceil((info.expiresAt - now) / 1000)) : undefined
  const active = info?.state === 'connected'

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      token.current++
      if (owns.current) void runtimeCall('oauth', { action: 'cancel' }).catch(() => {})
      owns.current = false
    }
  }, [])
  useEffect(() => {
    if (!pending || !info?.expiresAt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [pending, info?.expiresAt])

  async function request(action: 'start' | 'status' | 'cancel' | 'disconnect', expired = false) {
    const operation = ++token.current
    if (action === 'start') owns.current = true
    if (action === 'cancel') setInfo(undefined)
    if (action !== 'status' || !pending) setRequesting(true)
    onBusy(true)
    setError('')
    try {
      const result = await runtimeCall<Authorization>('oauth', { action })
      if (!mounted.current || token.current !== operation) return
      const waiting = result.state === 'starting' || result.state === 'waiting'
      if (!owns.current && waiting) {
        setError('Another sign-in is active. Finish it in the window where you started it.')
        onBusy(false)
        return
      }
      setNow(Date.now())
      setInfo(waiting ? result : { state: result.state, detail: result.detail })
      if (expired && (result.state === 'cancelled' || result.state === 'disconnected'))
        setError('The device code expired. Start sign-in again.')
      if (!waiting) onReady(result.state === 'connected')
      owns.current = waiting
      onBusy(waiting)
    } catch (e) {
      if (!mounted.current || token.current !== operation) return
      if (owns.current && action === 'status') void runtimeCall('oauth', { action: 'cancel' }).catch(() => {})
      owns.current = false
      setInfo(undefined)
      setError(connectionError(e))
      onReady(false)
      onBusy(false)
    } finally {
      if (mounted.current && token.current === operation) setRequesting(false)
    }
  }
  useEffect(() => {
    if (!pending || requesting) return
    const delay = info.expiresAt ? Math.max(0, Math.min(1800, info.expiresAt - Date.now())) : 1800
    const timer = setTimeout(() => {
      if (info.expiresAt && Date.now() >= info.expiresAt) {
        void request('cancel', true)
      } else void request('status')
    }, delay)
    return () => clearTimeout(timer)
  }, [info, pending, requesting])

  function openPage() {
    void runtimeCall('openDevice', {}).catch((e) => setError(connectionError(e)))
  }

  return (
    <div className={active ? 'account-connected' : 'stack'}>
      {pending ? (
        <div className="stack rt-signin">
          <h3>Complete your OpenAI sign-in.</h3>
          <p className="muted">
            Open the verification page in your browser, enter the code, then return to RunOrgs.
          </p>
          {info.code ? (
            <div className="row">
              <code>{info.code}</code>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void navigator.clipboard.writeText(info.code!).then(
                    () => toast('Code copied.'),
                    () => setError('Select and copy the code manually.'),
                  )
                }
              >
                <Clipboard />
                Copy code
              </button>
              {remaining !== undefined && (
                <small>
                  Expires in {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
                </small>
              )}
            </div>
          ) : (
            <p className="muted" role="status">
              Waiting for Hermes to issue a device code…
            </p>
          )}
          {info.code && <p className="ob-hint">https://auth.openai.com/codex/device</p>}
          <div className="row">
            {info.code && (
              <button type="button" className="btn" onClick={openPage}>
                <ExternalLink />
                Open verification page
              </button>
            )}
            <button type="button" className="ob-link" onClick={() => void request('cancel')}>
              Cancel sign-in
            </button>
          </div>
        </div>
      ) : (
        <>
          {info && (
            <div className="stack" role="status">
              <div className="row">
                {active && <Check />}
                {authorizationStates[info.state]}
              </div>
              {info.detail &&
                (active ? (
                  <details className="account-info">
                    <summary>Account details</summary>
                    <p>{info.detail}</p>
                    <p>
                      All companies using this ChatGPT account share one Hermes sign-in. Disconnecting affects them
                      all.
                    </p>
                  </details>
                ) : (
                  <p className="ob-hint">{info.detail}</p>
                ))}
            </div>
          )}
          <div className="row ob-wrap">
            {active || info?.state === 'reauthentication-required' || info?.state === 'rate-limited' ? (
              <button
                type="button"
                className="ob-link"
                disabled={requesting}
                onClick={() =>
                  confirmAction(
                    'Disconnect ChatGPT?',
                    'All live employees using this RunOrgs Codex connection will need to reconnect. Personal Hermes profiles are unchanged.',
                    () => void request('disconnect'),
                  )
                }
              >
                <Unplug />
                Disconnect ChatGPT
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="primary"
                  disabled={requesting}
                  onClick={() => void request('start')}
                >
                  <LogIn />
                  {requesting ? 'Checking Hermes…' : 'Start device sign-in'}
                </button>
                <button
                  type="button"
                  className="ob-link"
                  disabled={requesting}
                  onClick={() => void request('status')}
                >
                  Use existing Hermes connection
                </button>
              </>
            )}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function Intelligence(props: Props) {
  const org = useApp((s) => s.ws.orgs.find((o) => o.id === props.orgId))
  if (props.orgId !== undefined && (!org || org.demo || org.settings.execution !== 'hermes')) {
    return <p className="ob-hint">Open a live company to select its provider and model.</p>
  }
  // Remount on scope changes. Never share a password field, pending catalog or
  // acknowledgment between organizations, even when providers happen to match.
  return (
    <Connection
      key={props.orgId === undefined ? 'shared' : 'org:' + props.orgId + ':' + props.employeeId}
      {...props}
      company={props.employeeId ? org?.employees.find((e) => e.id === props.employeeId)?.name : org?.name}
    />
  )
}

function Connection({ orgId, employeeId, onSaved, company, onBusy }: Props & { company?: string }) {
  const remote = useRemoteHost()
  const scoped = orgId !== undefined
  const scope = employeeId ? { orgId, employeeId } : scoped ? { orgId } : {}
  const orgs = useApp((s) => s.ws.orgs)
  const [choice, setChoice] = useState('')
  const [active, setActive] = useState<ActiveConnection>()
  const [busy, setBusy] = useState(false)
  const [authorizing, setAuthorizing] = useState(false)
  const [view, setView] = useState<'models' | 'providers' | 'setup'>('models')
  const [filter, setFilter] = useState('')
  const [signedIn, setSignedIn] = useState<boolean>()
  // Account authorization survives independently of any saved model or override.
  useEffect(() => {
    if (remote !== false) return
    let current = true
    let timer: ReturnType<typeof setTimeout>
    async function checkAccount() {
      try {
        const { state } = await runtimeCall<Authorization>('oauth', { action: 'status' })
        if (!current) return
        if (state === 'starting' || state === 'waiting') {
          timer = setTimeout(checkAccount, 1800)
          return
        }
        setSignedIn(state === 'connected')
      } catch {
        if (current) setSignedIn(false)
      }
    }
    void checkAccount()
    return () => {
      clearTimeout(timer)
      current = false
    }
  }, [remote])
  const [model, setModel] = useState('')
  const [effort, setEffort] = useState<ActiveConnection['reasoningEffort']>()
  const [endpoint, setEndpoint] = useState('')
  const [error, setError] = useState('')
  const [ack, setAck] = useState(false)
  const [notice, setNotice] = useState('')
  const [reuse, setReuse] = useState(false)
  const [loading, setLoading] = useState(false)
  const [models, setModels] = useState<string[]>()
  const key = useRef<HTMLInputElement>(null)
  const bindKey = useCallback((field: HTMLInputElement | null) => {
    if (key.current) key.current.value = ''
    key.current = field
  }, [])
  const invalidation = useRef(0)
  const listing = useRef(0)
  const mounted = useRef(true)
  const changing = useRef(false)
  const locked = useRef(false)
  function setScopeBusy(value: boolean) {
    locked.current = value
    onBusy?.(value)
  }
  const inheriting = orgs.filter(
    (o) => o.settings.execution === 'hermes' && !o.demo && !active?.overriddenOrgIds?.includes(o.id),
  )
  const shared = inheriting.reduce((n, o) => n + o.employees.filter((e) => !e.archived).length, 0)
  const local = choice === 'Ollama'
  const custom = choice === 'Custom OpenAI-compatible endpoint'
  const oauth = choice === oauthProvider
  const [expanded, setExpanded] = useState<boolean>()
  const [codex, setCodex] = useState<{ ids: string[]; levels: Record<string, string[]> }>()
  const [catalogError, setCatalogError] = useState('')
  const [retry, setRetry] = useState(0)
  const levels = reasoningEfforts.filter((level) =>
    oauth
      ? Array.isArray(codex?.levels[model]) && codex?.levels[model].includes(level)
      : choice === 'OpenAI' && model.trim() === 'gpt-6.3-astra',
  )
  const hasEffort = levels.length > 1
  const opening = busy || authorizing
  const mayReuse =
    active?.hasKey === true &&
    choice === active.provider &&
    (custom ? endpoint.trim() : undefined) === active.endpoint
  const reuseKey = mayReuse && reuse

  function resetCatalog() {
    listing.current++
    setLoading(false)
    setModels(undefined)
    setAck(false)
    setNotice('')
    setError('')
  }
  function select(name: string, current = active) {
    if (key.current) key.current.value = ''
    resetCatalog()
    setChoice(name)
    const same = !!current && current.provider === name
    setModel(same ? current.model : '')
    setEffort(same ? current.reasoningEffort : undefined)
    setEndpoint(same && current.endpoint ? current.endpoint : name === 'Ollama' ? 'http://127.0.0.1:11434' : '')
    setReuse(same && current.hasKey === true)
  }
  async function refresh() {
    const next = ++invalidation.current
    if (scoped) setActive(undefined)
    setError('')
    try {
      const info = await runtimeCall<ActiveConnection>('config', scope)
      if (!mounted.current || next !== invalidation.current) return
      setActive(info)
      if (scoped) select(info.provider, info)
    } catch (e) {
      if (mounted.current && next === invalidation.current) setError(connectionError(e))
    }
  }
  useEffect(() => {
    mounted.current = true
    void refresh()
    return () => {
      mounted.current = false
      invalidation.current++
      listing.current++
      if (locked.current) setScopeBusy(false)
    }
  }, [])

  const quick = employeeId && active && (active.ready || signedIn) && view === 'models'
  useEffect(() => {
    if (!quick || !signedIn || remote !== false) return
    let stale = false
    setCatalogError('')
    setCodex(undefined)
    runtimeCall<{ ids: string[]; levels: Record<string, string[]> }>('models', {
      ...scope,
      provider: oauthProvider,
      includeLevels: true,
    })
      .then((result) => {
        if (stale) return
        const ids = result.ids.filter(
          (id) => typeof id === 'string' && id.length <= 300 && modelIdPattern.test(id),
        )
        if (!ids.length) throw Error('No ChatGPT models available.')
        setCodex({ ids, levels: result.levels })
        if (!active.ready || (active.provider === oauthProvider && !ids.includes(active.model))) {
          setChoice(oauthProvider)
          setModel(active.provider === oauthProvider && ids.includes(active.model) ? active.model : ids[0])
          setEffort(undefined)
        }
      })
      .catch((e) => {
        if (!stale) setCatalogError(connectionError(e))
      })
    return () => {
      stale = true
    }
  }, [quick, signedIn, remote, retry])
  const autoList =
    remote === false &&
    (oauth ? !quick && signedIn && !authorizing && view !== 'providers' : quick && !custom && (local || reuseKey))
  useEffect(() => {
    if (autoList && !models && !loading) void listModels()
  }, [autoList, view, choice])

  function requestDetails():
    { provider: string; orgId?: string; endpoint?: string; key?: string; reuseKey?: true } | undefined {
    const value = key.current?.value.trim()
    const address = endpoint.trim()
    if (!choice) return
    if (oauth && !signedIn) {
      setError('Check the shared ChatGPT sign-in first.')
      return
    }
    if ((local || custom) && !modelServer(address)) {
      setError('Use HTTPS or localhost without credentials, query parameters or fragments.')
      return
    }
    if (!oauth && !local && !custom && !value && !reuseKey) {
      setError('Enter an API key.')
      return
    }
    if (value && (model.includes(value) || address.includes(value))) {
      setError('Enter credentials only in the key field.')
      return
    }
    return {
      ...scope,
      provider: choice,
      ...(local || custom ? { endpoint: address } : {}),
      ...(reuseKey ? { reuseKey: true } : value ? { key: value } : {}),
    }
  }
  async function listModels() {
    if (opening || loading) return
    const params = requestDetails()
    if (!params) return
    const token = ++listing.current
    setLoading(true)
    setModels(undefined)
    setError('')
    setNotice('')
    try {
      const ids = await runtimeCall<string[]>('models', params)
      if (!mounted.current || token !== listing.current) return
      // A catalog response is provider-controlled. Render literal IDs only.
      const safe = ids.filter(
        (id) =>
          typeof id === 'string' &&
          id.length > 0 &&
          id.length <= 300 &&
          id === id.trim() &&
          !/[\p{Cc}\p{Cf}]/u.test(id) &&
          (!params.key || !id.includes(params.key)),
      )
      setModels(Array.from(new Set(safe)))
    } catch (e) {
      if (!mounted.current || token !== listing.current) return
      if (key.current) key.current.value = ''
      setError(connectionError(e, params.key))
    } finally {
      if (mounted.current && token === listing.current) setLoading(false)
    }
  }
  async function change(action: 'configure' | 'inheritProvider' | 'disconnect') {
    if (
      !mounted.current ||
      changing.current ||
      opening ||
      (action === 'disconnect' && scoped) ||
      (action === 'inheritProvider' && !scoped)
    )
      return
    const selected = model.trim()
    const params = action === 'configure' ? requestDetails() : undefined
    if (action === 'configure') {
      if (!params) return
      if (
        !modelIdPattern.test(selected) ||
        !(
          (quick && oauth ? codex?.ids.includes(selected) : models?.includes(selected)) ||
          (active?.ready && active.provider === choice && active.model === selected && !models)
        )
      )
        return setError('Choose an available model from the list.')
      if (!ack && !employeeId) return setError('Confirm who can use this connection.')
    }
    changing.current = true
    const token = ++invalidation.current
    listing.current++
    setLoading(false)
    setBusy(true)
    setScopeBusy(true)
    setError('')
    setNotice('')
    try {
      let result: ActiveConnection
      if (action === 'disconnect') {
        await runtimeCall('disconnect', {})
        if (!mounted.current) return
        result = await runtimeCall<ActiveConnection>('config', {})
      } else {
        result = await runtimeCall<ActiveConnection>(
          action,
          params
            ? { ...params, model: selected, ...(hasEffort && effort ? { reasoningEffort: effort } : {}) }
            : scope,
        )
      }
      if (!mounted.current || token !== invalidation.current) return
      if (
        action === 'configure' &&
        (!result.ready ||
          result.model !== selected ||
          result.provider !== choice ||
          result.reasoningEffort !== (hasEffort ? effort : undefined) ||
          (scoped && !result.overridden))
      ) {
        setError('The runtime did not verify this exact model. Check your connection and retry.')
        return
      }
      setActive(result)
      onSaved?.(result)
      select(scoped ? result.provider : '', result)
      setNotice(
        action === 'inheritProvider'
          ? 'This company now uses the shared default.'
          : action === 'disconnect'
            ? 'Shared connection removed.'
            : scoped
              ? 'Model selected for ' + company + ' only.'
              : 'Shared default updated.',
      )
    } catch (e) {
      if (mounted.current && token === invalidation.current) setError(connectionError(e, params?.key))
    } finally {
      changing.current = false
      if (mounted.current) {
        if (key.current) key.current.value = ''
        if (params?.key) setModels(undefined)
        setBusy(false)
        setScopeBusy(false)
      }
    }
  }

  function option(id: string, title: string, detail: string, icon: React.ReactNode) {
    return (
      <div className="ob-option" key={id}>
        <button
          type="button"
          className="ob-choice"
          disabled={opening}
          aria-expanded={choice === id}
          onClick={() => select(id === choice ? '' : id)}
        >
          {icon}
          <span className="grow">
            <strong>{title}</strong>
            <small>{detail}</small>
          </span>
          <ChevronRight />
        </button>
      </div>
    )
  }
  const serviceNotice = remote ? (
    <p className="ob-hint">
      ChatGPT device authorization requires a local service. Provider keys entered here are sent to the configured
      self-hosted server.
    </p>
  ) : null
  const providers = employeeId && (view === 'providers' || (!active?.ready && !signedIn && view === 'models'))
  function goTo(next: typeof view, provider = active?.provider || '') {
    select(provider)
    setExpanded(undefined)
    setFilter('')
    setView(next)
  }
  const defaultRow = active?.overridden && (
    <button type="button" disabled={opening} className="mp-item" onClick={() => void change('inheritProvider')}>
      Use company default
    </button>
  )
  const effortSlider = hasEffort && (
    <div className="mp-effort">
      <div className="row">
        <Zap size={15} />
        <strong>{effort ? effortNames[effort] : 'Provider default'}</strong>
        <button
          type="button"
          title="Reset effort"
          aria-label="Reset effort"
          disabled={opening}
          onClick={() => setEffort(undefined)}
        >
          <RotateCcw size={15} />
        </button>
      </div>
      {quick && (
        <button type="button" className="mp-model-link" disabled={opening} onClick={() => setExpanded(true)}>
          {model}
          <ChevronRight size={14} />
        </button>
      )}
      <input
        aria-label="Reasoning effort"
        type="range"
        min={0}
        max={levels.length - 1}
        style={{ backgroundSize: `calc((100% - 24px) / ${levels.length - 1}) 100%, auto` }}
        step={1}
        disabled={opening}
        aria-valuetext={effort ? effortNames[effort] : 'Provider default'}
        value={effort ? Math.max(0, levels.indexOf(effort)) : Math.floor(levels.length / 2)}
        onClick={(e) => {
          if (!effort) setEffort(levels[Number(e.currentTarget.value)])
        }}
        onChange={(e) => setEffort(levels[Number(e.target.value)])}
      />
    </div>
  )
  if (employeeId && !active)
    return (
      <div className="mp-caption">
        {error || 'Checking connection…'}
        {error && (
          <button className="mp-item" onClick={() => void refresh()}>
            Retry
          </button>
        )}
      </div>
    )
  if (employeeId && !active?.ready && view === 'models' && remote !== true && signedIn === undefined)
    return <div className="mp-caption">Checking connections…</div>
  if (providers)
    return (
      <>
        <div className="mp-caption">Connect an account</div>
        {serviceNotice}
        {defaultRow}
        {[...(remote === false ? [oauthProvider] : []), ...apiOptions].map((id) => (
          <button type="button" className="mp-item" key={id} disabled={opening} onClick={() => goTo('setup', id)}>
            <span>
              {id === oauthProvider
                ? signedIn
                  ? 'ChatGPT · Connected'
                  : 'ChatGPT'
                : id === 'OpenAI'
                  ? 'OpenAI API'
                  : id}
            </span>
            {id === active?.provider && active.ready ? <Check size={15} /> : <ChevronRight size={15} />}
          </button>
        ))}
        {(active?.ready || signedIn) && (
          <button className="mp-item mp-footer" onClick={() => goTo('models')}>
            Back to models
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </>
    )
  if (quick) {
    const primary = active.ready && active.provider !== oauthProvider
    const groups = [
      ...(primary ? [{ provider: active.provider, ids: models ?? [active.model] }] : []),
      ...(codex ? [{ provider: oauthProvider, ids: codex.ids }] : []),
    ]
    const compact = hasEffort && !(expanded ?? (primary && signedIn))
    const changed =
      !!model &&
      (choice !== active.provider || model !== active.model || effort !== active.reasoningEffort || !active.ready)
    const options = groups.flatMap((group) => group.ids.map((id) => ({ provider: group.provider, id })))
    const matches = options.filter(({ id, provider }) =>
      (id + ' ' + (provider === oauthProvider ? 'ChatGPT' : provider))
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    )
    const checking = signedIn && !codex && !catalogError
    return (
      <>
        {compact ? (
          effortSlider
        ) : (
          <>
            <div className="mp-caption">Select model</div>
            {defaultRow}
            {options.length > 7 && (
              <input
                type="search"
                aria-label="Search models"
                placeholder="Search models"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            )}
            <div className="mp-list">
              {!loading && !checking && !matches.length && !catalogError && (
                <div className="mp-caption">No matching models</div>
              )}
              {groups.map(({ provider }) => {
                const rows = matches.filter((row) => row.provider === provider)
                if (!rows.length) return null
                return (
                  <div key={provider}>
                    <div className="mp-caption">
                      {provider === oauthProvider ? 'ChatGPT' : displayProvider(provider)}
                    </div>
                    {rows.map(({ id }) => (
                      <button
                        type="button"
                        className="mp-item"
                        key={id}
                        disabled={opening}
                        aria-pressed={choice === provider && model === id}
                        onClick={() => {
                          if (choice !== provider || model !== id)
                            setEffort(
                              provider === active.provider && id === active.model
                                ? active.reasoningEffort
                                : undefined,
                            )
                          setChoice(provider)
                          setModel(id)
                          setError('')
                          setFilter('')
                          setExpanded(false)
                        }}
                      >
                        <span>{id}</span>
                        {choice === provider && model === id && <Check size={16} />}
                      </button>
                    ))}
                  </div>
                )
              })}
            </div>
            {(loading || checking) && <div className="mp-caption">Loading models…</div>}
            {primary && !oauth && !loading && !models?.length && (
              <button className="mp-item" disabled={opening} onClick={() => void listModels()}>
                Load models
              </button>
            )}
            {catalogError && (
              <>
                <p role="alert">{catalogError}</p>
                <button className="mp-item" onClick={() => setRetry((n) => n + 1)}>
                  Refresh models
                </button>
              </>
            )}
            {active.provider === oauthProvider && signedIn === false && (
              <button className="mp-item" onClick={() => goTo('setup', oauthProvider)}>
                Reconnect ChatGPT
              </button>
            )}
          </>
        )}
        {changed && (
          <>
            <div className="mp-caption">
              {company} only · Usage may incur charges.
              {reuseKey && !active.overridden ? ' Saves a separate session key.' : ''}
            </div>
            <button className="primary" disabled={opening || loading} onClick={() => void change('configure')}>
              {busy ? 'Verifying…' : 'Use model'}
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {!compact && (
          <>
            {active.provider && (
              <button
                className="mp-item mp-footer"
                disabled={opening}
                onClick={() => goTo('setup', active.provider)}
              >
                Connection settings <ChevronRight size={14} />
              </button>
            )}
            <button className="mp-item" disabled={opening} onClick={() => goTo('providers')}>
              Add connection <ChevronRight size={14} />
            </button>
          </>
        )}
      </>
    )
  }
  return (
    <div className="stack rt-settings model-connection">
      {employeeId && (
        <button type="button" className="mp-item" disabled={opening} onClick={() => goTo('providers')}>
          <ArrowLeft size={14} />
          <span>{displayProvider(choice)}</span>
        </button>
      )}
      {!employeeId && (scoped || active?.provider || (!choice && !active)) && (
        <div className="rt-status-line">
          <div className="grow">
            <h3>{employeeId ? 'Current model' : scoped ? 'Company model' : 'Shared model'}</h3>
            <p className="ob-hint">
              {active?.provider
                ? displayProvider(active.provider) +
                  ' · ' +
                  active.model +
                  (active.ready ? ' · Ready' : ' · Needs configuration')
                : active
                  ? 'No active model selected'
                  : error
                    ? 'Service unavailable'
                    : 'Checking provider…'}
            </p>
            {scoped && active && (
              <span className="model-origin">
                {employeeId
                  ? active.overridden
                    ? 'Employee override'
                    : 'Company default'
                  : active.overridden
                    ? 'Company override'
                    : 'Shared default'}
              </span>
            )}
            {active?.reasoningEffort && (
              <small className="model-origin">Reasoning effort · {effortNames[active.reasoningEffort]}</small>
            )}
            {!scoped && active?.ready && (
              <p className="ob-hint">
                {active.vision === true
                  ? 'Model reports image support. '
                  : active.vision === false
                    ? 'Model reports no image support. '
                    : 'Image support unverified. '}
                Employee desktops share approved text and cells. Only the owner sees the screen.
              </p>
            )}
            {active?.verifiedAt && (
              <small className="ob-hint">Last verified {new Date(active.verifiedAt).toLocaleString()}</small>
            )}
          </div>
          <button
            type="button"
            className="ob-link"
            disabled={opening}
            onClick={() => {
              select('')
              void refresh()
            }}
          >
            <RefreshCw />
            Check status
          </button>
          {scoped
            ? active?.overridden && (
                <button
                  type="button"
                  className="ob-link"
                  disabled={opening}
                  onClick={() =>
                    confirmAction(
                      employeeId ? 'Use the company default?' : 'Use the shared default?',
                      employeeId
                        ? 'Remove the personal model and session key for ' +
                            company +
                            '. Future tasks will use the company default.'
                        : 'Remove the provider, model and session key override for ' +
                            company +
                            ' only. Future tasks will use the shared connection. If there is no shared connection, those tasks will need setup.',
                      () => void change('inheritProvider'),
                    )
                  }
                >
                  {employeeId ? 'Use company default' : 'Use shared default'}
                </button>
              )
            : !!active?.provider && (
                <button
                  type="button"
                  className="ob-link"
                  disabled={opening}
                  onClick={() =>
                    confirmAction(
                      'Remove model connection?',
                      shared +
                        ' employees across ' +
                        inheriting.length +
                        ' live organizations currently inherit this default. Future runs that depend on it will require a new connection. Company overrides stay in place.',
                      () => void change('disconnect'),
                    )
                  }
                >
                  Remove
                </button>
              )}
        </div>
      )}
      {notice && (
        <p role="status" className="ob-hint">
          {notice}
        </p>
      )}
      {!scoped && !choice && (
        <section className="ob-options">
          <h3 className="section-label">
            {signedIn && !active?.ready
              ? 'Choose a provider'
              : active?.ready
                ? 'Switch provider'
                : 'Connect an account'}
          </h3>
          {serviceNotice ||
            option(
              oauthProvider,
              signedIn === undefined
                ? 'Checking ChatGPT…'
                : signedIn
                  ? 'ChatGPT connected'
                  : 'Sign in with ChatGPT',
              signedIn
                ? 'Choose a model or manage your account.'
                : 'Use an eligible ChatGPT or Codex plan. Usage limits apply.',
              signedIn ? <Check /> : <LogIn />,
            )}
          {option('OpenAI', 'Use an OpenAI API key', 'Pay for API usage separately from ChatGPT.', <KeyRound />)}
        </section>
      )}
      {(scoped || !!choice) && serviceNotice}
      {!employeeId && (scoped || !choice) && (
        <label className="field">
          {scoped ? 'Provider' : 'Other providers'}
          <select
            disabled={opening || (scoped && !active)}
            onChange={(e) => select(e.target.value)}
            value={scoped || apiOptions.slice(1).includes(choice) ? choice : ''}
          >
            <option value="">Choose a model provider</option>
            {scoped && !remote && (
              <option value={oauthProvider}>OpenAI Codex{signedIn ? ' · Connected' : ''}</option>
            )}
            {apiOptions.slice(scoped ? 0 : 1).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      )}
      {choice && (
        <div className={scoped ? 'stack rt-controls' : 'stack connection-editor'}>
          {!scoped && (
            <div className="row ob-wrap">
              <h3 className="grow">{oauth ? 'ChatGPT' : choice === 'OpenAI' ? 'OpenAI API key' : choice}</h3>
              <button type="button" className="ob-link" disabled={opening} onClick={() => select('')}>
                Change provider
              </button>
            </div>
          )}
          {oauth && signedIn === undefined && !remote && <p role="status">Checking ChatGPT…</p>}
          {oauth &&
            signedIn !== undefined &&
            (scoped && !employeeId ? (
              <div className="stack">
                <p className="ob-hint">
                  ChatGPT uses one sign-in for the execution service. Manage the account in shared AI provider
                  settings.
                </p>
                {!signedIn && !remote && (
                  <button
                    type="button"
                    className="btn"
                    disabled={authorizing}
                    onClick={async () => {
                      setAuthorizing(true)
                      setError('')
                      const token = ++invalidation.current
                      try {
                        const status = await runtimeCall<Authorization>('oauth', { action: 'status' })
                        if (mounted.current && token === invalidation.current) {
                          setSignedIn(status.state === 'connected')
                          if (status.state !== 'connected')
                            setError('Connect ChatGPT in shared AI provider settings first.')
                        }
                      } catch (e) {
                        if (mounted.current && token === invalidation.current) setError(connectionError(e))
                      } finally {
                        if (mounted.current) setAuthorizing(false)
                      }
                    }}
                  >
                    Check ChatGPT connection
                  </button>
                )}
              </div>
            ) : (
              <>
                {!signedIn && (
                  <p className="ob-hint">Sign in once through Hermes for all companies using this account.</p>
                )}
                {(!employeeId || !signedIn) && (
                  <DeviceLogin
                    connected={!!signedIn}
                    onBusy={(pending) => {
                      setAuthorizing(pending)
                      setScopeBusy(pending)
                    }}
                    onReady={(value) => {
                      setSignedIn(value)
                      if (employeeId && value) goTo('models')
                      if (!employeeId) void refresh()
                    }}
                  />
                )}
              </>
            ))}
          {(!oauth || signedIn) && (
            <form
              className="stack"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault()
                void change('configure')
              }}
            >
              {(custom || local) && (
                <label className="field">
                  Endpoint
                  <input
                    type="url"
                    required
                    value={endpoint}
                    disabled={opening}
                    onChange={(e) => {
                      if (key.current) key.current.value = ''
                      resetCatalog()
                      setReuse(false)
                      setEndpoint(e.target.value)
                    }}
                  />
                </label>
              )}
              {!oauth && !local && (
                <>
                  {mayReuse && (
                    <label className="row rt-check">
                      <input
                        type="checkbox"
                        disabled={opening}
                        checked={reuse}
                        onChange={(e) => {
                          if (key.current) key.current.value = ''
                          resetCatalog()
                          setReuse(e.target.checked)
                        }}
                      />
                      <span>
                        Reuse current session key
                        {scoped && !active?.overridden && reuse && (
                          <small>
                            Saving creates a separate in-memory copy of the {employeeId ? 'inherited' : 'shared'}{' '}
                            key for {company}. Later changes to the {employeeId ? 'inherited' : 'shared'} key won’t
                            update this copy.
                          </small>
                        )}
                      </span>
                    </label>
                  )}
                  {!reuseKey && (
                    <label className="field">
                      {choice} API key{custom ? ' (optional)' : ''}
                      <input
                        ref={bindKey}
                        type="password"
                        disabled={opening}
                        required={!custom}
                        placeholder="Enter key"
                        autoComplete="new-password"
                        maxLength={4096}
                        onChange={resetCatalog}
                      />
                    </label>
                  )}
                  <small className="ob-hint">
                    The execution service holds your key in memory. Reconnect when the service restarts.
                  </small>
                </>
              )}
              <ModelCatalog
                key={choice}
                label={employeeId ? 'Employee model' : undefined}
                provider={choice}
                model={model}
                disabled={opening}
                loading={loading}
                models={models}
                onLoad={() => void listModels()}
                onChoose={(value) => {
                  if (value.trim() !== model.trim()) setEffort(undefined)
                  setModel(value)
                  setAck(false)
                  setNotice('')
                  setError('')
                }}
              />
              {employeeId
                ? effortSlider
                : hasEffort && (
                    <>
                      <label className="field">
                        Reasoning effort
                        <select
                          disabled={opening}
                          value={effort || ''}
                          onChange={(e) => {
                            setEffort((e.target.value || undefined) as ActiveConnection['reasoningEffort'])
                            setAck(false)
                            setNotice('')
                          }}
                        >
                          <option value="">Provider default</option>
                          {Object.entries(effortNames).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <small className="ob-hint">
                        Max is the highest fixed setting. Higher effort may increase usage and response time.
                      </small>
                    </>
                  )}
              {employeeId ? (
                <small className="ob-hint">{company} only · Usage may incur charges.</small>
              ) : (
                <label className="row rt-check">
                  <input
                    type="checkbox"
                    checked={ack}
                    disabled={opening}
                    onChange={(e) => setAck(e.target.checked)}
                  />
                  <span>
                    {employeeId
                      ? 'Use this model for ' + company + ' only.'
                      : scoped
                        ? 'Use this connection for ' +
                          company +
                          ' only. Other companies keep their current settings.'
                        : 'Allow all live employees using the shared default to use this model' +
                          (shared ? ' (' + shared + ' currently)' : '') +
                          '. Company overrides stay in place.'}{' '}
                    Usage may incur charges.
                  </span>
                </label>
              )}
              {!scoped && inheriting.length > 0 && (
                <p className="ob-hint">
                  Applies to {inheriting.map((o) => o.name).join(', ')} and future organizations using the shared
                  default.
                </p>
              )}
              <div className="row">
                <button
                  className="primary"
                  type="submit"
                  disabled={
                    opening ||
                    loading ||
                    (!employeeId && !ack) ||
                    !model.trim() ||
                    (!!models && !models.includes(model))
                  }
                >
                  {busy ? 'Verifying…' : 'Verify and use model'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
      {!choice && scoped && (
        <p className="ob-hint">
          {employeeId
            ? 'Choose how this employee will access AI.'
            : 'Select a provider to set a model for this company only.'}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
