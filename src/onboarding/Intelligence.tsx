import { useEffect, useRef, useState } from 'react'
import { Check, ChevronRight, Clipboard, ExternalLink, KeyRound, LogIn, RefreshCw, Unplug } from 'lucide-react'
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
type Props = { onBusy?: (value: boolean) => void }

/** Device instructions stay local to this mounted view. The service owns
 * provider polling, token exchange and credential storage. */
function DeviceLogin({
  onBusy,
  onReady,
}: {
  onBusy: (value: boolean) => void
  onReady: (ready: boolean) => void
}) {
  const [info, setInfo] = useState<Authorization>()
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
    <div className="stack">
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
              {info.detail && <p className="ob-hint">{info.detail}</p>}
            </div>
          )}
          <div className="row ob-wrap">
            {active || info?.state === 'reauthentication-required' || info?.state === 'rate-limited' ? (
              <button
                type="button"
                className="btn"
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
                <button type="button" className="btn" disabled={requesting} onClick={() => void request('start')}>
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

export function Intelligence({ onBusy }: Props) {
  const remote = useRemoteHost()
  const orgs = useApp((s) => s.ws.orgs)
  const live = orgs.filter((o) => o.settings.execution === 'hermes' && !o.demo)
  const [choice, setChoice] = useState('')
  const [active, setActive] = useState<ActiveConnection>()
  const [busy, setBusy] = useState(false)
  const [authorizing, setAuthorizing] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [model, setModel] = useState('')
  const [endpoint, setEndpoint] = useState('')
  const [error, setError] = useState('')
  const [ack, setAck] = useState(false)
  const [notice, setNotice] = useState('')
  const key = useRef<HTMLInputElement>(null)
  const invalidation = useRef(0)
  const shared = live.reduce((n, o) => n + o.employees.filter((e) => !e.archived).length, 0)
  const local = choice === 'Ollama'
  const custom = choice === 'Custom OpenAI-compatible endpoint'
  const oauth = choice === oauthProvider
  const opening = busy || authorizing

  function working(inProgress: boolean) {
    setBusy(inProgress)
    onBusy?.(inProgress)
  }
  async function refresh() {
    const next = ++invalidation.current
    setError('')
    try {
      const info = await runtimeCall<ActiveConnection>('config', {})
      if (invalidation.current === next) setActive(info)
    } catch (e) {
      if (invalidation.current === next) setError(connectionError(e))
    }
  }
  useEffect(() => {
    void refresh()
    return () => {
      invalidation.current++
    }
  }, [])

  function select(name: string) {
    if (key.current) key.current.value = ''
    setError('')
    setNotice('')
    setAck(false)
    setSignedIn(false)
    setChoice(name)
    const same = active?.provider === name
    setModel(same ? active.model : '')
    setEndpoint(same && active.endpoint ? active.endpoint : name === 'Ollama' ? 'http://127.0.0.1:11434' : '')
  }
  async function configure() {
    if (opening) return
    const value = key.current?.value.trim()
    const address = endpoint.trim()
    const selected = model.trim()
    if (!selected) return setError('Enter the model ID available to your account.')
    if ((local || custom) && !modelServer(address))
      return setError('Use HTTPS or localhost without credentials, query parameters or fragments.')
    if (!oauth && !local && !custom && !value) return setError('Enter an API key.')
    if (value && (selected.includes(value) || address.includes(value)))
      return setError('Enter credentials only in the key field.')
    if (!ack) return setError('Confirm who can use this connection.')
    working(true)
    setError('')
    setNotice('')
    invalidation.current++
    try {
      const connection = await runtimeCall<ActiveConnection>('configure', {
        provider: choice,
        model: selected,
        ...(local || custom ? { endpoint: address } : {}),
        ...(value ? { key: value } : {}),
      })
      if (!connection.ready)
        return setError('The runtime did not verify this model. Check your connection and retry.')
      setActive(connection)
      select('')
      setNotice('Model selected for live employees.')
    } catch (e) {
      setError(connectionError(e, value))
    } finally {
      if (key.current) key.current.value = ''
      working(false)
    }
  }
  async function disconnect() {
    working(true)
    setError('')
    setNotice('')
    try {
      await runtimeCall('disconnect', {})
      select('')
      setActive(undefined)
      await refresh()
      setNotice('Model connection removed.')
    } catch (e) {
      setError(connectionError(e))
    } finally {
      working(false)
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
  return (
    <div className="stack rt-settings">
      <div className="rt-status-line">
        <div className="grow">
          <h3>Shared model</h3>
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
          {active?.ready && (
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
        <button type="button" className="ob-link" disabled={opening} onClick={() => void refresh()}>
          <RefreshCw />
          Check status
        </button>
        {!!active?.provider && (
          <button
            type="button"
            className="ob-link"
            disabled={opening}
            onClick={() =>
              confirmAction(
                'Remove model connection?',
                shared +
                  ' current employees across ' +
                  live.length +
                  ' live organizations use this shared configuration. Future runs will require a new connection.',
                () => void disconnect(),
              )
            }
          >
            Remove
          </button>
        )}
      </div>
      {notice && (
        <p role="status" className="ob-hint">
          {notice}
        </p>
      )}
      <section className="ob-options">
        <h3 className="section-label">Connect OpenAI</h3>
        {remote ? (
          <p className="ob-hint">
            ChatGPT device authorization requires a local service. Provider keys entered here are sent to the
            configured self-hosted server.
          </p>
        ) : (
          option(
            oauthProvider,
            'Sign in with ChatGPT',
            'Use an eligible ChatGPT or Codex subscription through Hermes. Model and usage limits apply.',
            <LogIn />,
          )
        )}
        {option(
          'OpenAI',
          'Use an OpenAI API key',
          'API calls are billed separately from a ChatGPT subscription.',
          <KeyRound />,
        )}
      </section>
      <label className="field">
        Other providers
        <select
          disabled={opening}
          onChange={(e) => select(e.target.value)}
          value={apiOptions.slice(1).includes(choice) ? choice : ''}
        >
          <option value="">Choose a model provider</option>
          {apiOptions.slice(1).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      {choice && (
        <div className="stack rt-controls">
          {oauth && (
            <>
              <p className="ob-hint">
                Hermes manages device authorization in the isolated RunOrgs profile. Personal Hermes credentials
                stay separate.
              </p>
              <DeviceLogin
                onBusy={(pending) => {
                  setAuthorizing(pending)
                  onBusy?.(pending)
                }}
                onReady={(value) => {
                  setSignedIn(value)
                  void refresh()
                }}
              />
            </>
          )}
          {(!oauth || signedIn) && (
            <form
              className="stack"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault()
                void configure()
              }}
            >
              {(custom || local) && (
                <label className="field">
                  Endpoint
                  <input type="url" required value={endpoint} onChange={(e) => setEndpoint(e.target.value)} />
                </label>
              )}
              {!oauth && !local && (
                <>
                  <label className="field">
                    {choice} API key{custom ? ' (optional)' : ''}
                    <input
                      ref={key}
                      type="password"
                      required={!custom}
                      placeholder="Enter key"
                      autoComplete="new-password"
                      maxLength={4096}
                    />
                  </label>
                  <small className="ob-hint">
                    The execution service holds your key in memory. Reconnect when the service restarts.
                  </small>
                </>
              )}
              <label className="field">
                Default model
                <input
                  value={model}
                  required
                  maxLength={240}
                  placeholder="Model ID"
                  onChange={(e) => setModel(e.target.value)}
                />
              </label>
              <label className="row rt-check">
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                <span>
                  Allow all live employees to use this connection{shared ? ' (' + shared + ' currently)' : ''}.
                  This replaces the shared model. Usage may incur charges.
                </span>
              </label>
              {live.length > 0 && (
                <p className="ob-hint">
                  Applies to {live.map((o) => o.name).join(', ')} and future live organizations.
                </p>
              )}
              <div className="row">
                <button className="btn" type="submit" disabled={opening || !ack}>
                  {busy ? 'Verifying…' : 'Verify and use model'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
      {!choice && (
        <p className="ob-hint">
          One model connection is shared across live organizations. Business tools and credentials are separate.
          Nous Portal and other providers require additional support in the Hermes adapter.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
