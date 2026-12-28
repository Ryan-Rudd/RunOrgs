import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  Check,
  ChevronRight,
  CircleAlert,
  Cloud,
  Download,
  FolderOpen,
  Globe,
  HardDrive,
  Laptop,
  RefreshCw,
  Server,
  Terminal,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Aws } from './Aws'
import { live, runtimeCall } from './client'
import { Intelligence } from '../onboarding/Intelligence'
import { connectionError, useRemoteHost, type Probe } from '../onboarding/runtime-types'
import { confirmAction, update, useApp } from '../store'
import './settings.css'

const placement = [
  ['local', 'This computer', 'Run your team through the local RunOrgs service.', Laptop],
  ['aws', 'My AWS account', 'Review AWS credentials and infrastructure options.', Cloud],
  ['server', 'Self-hosted server', 'Check requirements for an independently hosted service.', Server],
  ['hybrid', 'Hybrid', 'Plan cloud resources alongside your execution service.', HardDrive],
] as const
export type Destination = (typeof placement)[number][0]

export function Background() {
  const background = useApp((s) => !!s.ws.prefs.background)
  return (
    <label className="row rt-check">
      <input
        type="checkbox"
        checked={background}
        onChange={(e) => {
          const value = e.currentTarget.checked
          update((w) => {
            w.prefs.background = value
          })
        }}
      />
      <span>
        Keep the RunOrgs service running after the window closes
        <small className="ob-hint">
          Work can continue to use this computer and your provider quota while it is awake.
        </small>
      </span>
    </label>
  )
}

export function ExecutionEnvironment({
  selected,
  onSelect,
}: {
  selected: Destination
  onSelect: (next: Destination) => void
}) {
  const remote = useRemoteHost()
  const destination = remote && selected === 'local' ? 'server' : selected
  return (
    <div className="stack rt-settings">
      {remote && (
        <p className="ob-hint">
          A self-hosted service is connected. This desktop sends employee work to the configured remote server.
        </p>
      )}
      <section className="ob-options">
        {placement.map(([value, label, description, Icon]) => (
          <div key={value} className="ob-option">
            <button
              className="ob-choice"
              type="button"
              disabled={remote && value === 'local'}
              aria-pressed={destination === value}
              onClick={() => onSelect(value)}
            >
              <Icon size={19} />
              <span className="grow">
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
              <span className="ob-check">{destination === value && <Check />}</span>
            </button>
          </div>
        ))}
      </section>
      {destination === 'server' && (
        <p className="ob-hint">
          Remote execution requires client and server certificates, a private token file and a trusted server.
          Configure the host before launching RunOrgs using docs/self-hosting.md. Changing this selection here does
          not switch servers.
        </p>
      )}
      {(selected === 'aws' || selected === 'hybrid') && (
        <>
          <p className="ob-hint">
            Cloud setup is optional. Connecting an account does not move your employees, model credentials or data.
            Execution stays on the configured host.
          </p>
          {remote ? <p className="ob-hint">AWS profile checks require a local service.</p> : <Aws />}
        </>
      )}
      {remote ? null : selected === 'local' ? (
        <Background />
      ) : (
        <button type="button" className="btn" onClick={() => onSelect('local')}>
          Use this computer
        </button>
      )}
    </div>
  )
}

function Measurement({
  label,
  value,
  Icon,
  ready,
}: {
  label: string
  value: string
  Icon: LucideIcon
  ready?: boolean
}) {
  return (
    <div className="rt-measure">
      <Icon />
      <span className="grow">{label}</span>
      <span data-ready={ready}>
        {ready === true ? <Check /> : ready === false ? <CircleAlert /> : null}
        {value}
      </span>
    </div>
  )
}
const gib = (bytes: number) => (bytes / 1024 ** 3).toFixed(1) + ' GB'

function SystemDetails({ probe }: { probe: Probe }) {
  const { diagnostics: d } = probe
  const stats = [
    ['Checkout', probe.checkout || 'None'],
    ['Revision', probe.revision || 'Unverified'],
    ['Git', probe.git || 'Not detected'],
    ['uv', probe.uv || 'Not detected'],
    ['Agent Client Protocol', probe.acp === undefined ? '' : probe.acp ? 'Ready' : 'Unverified'],
    ['Device authorization', probe.device === undefined ? '' : probe.device ? 'Supported' : 'Unverified'],
    ...(d
      ? [
          ['Operating system', d.platform + ' · ' + d.arch],
          ['Available disk space', gib(d.freeBytes)],
          ['Memory', gib(d.freeMemoryBytes) + ' available of ' + gib(d.memoryBytes)],
          ['Browser', d.chromium || 'Not detected'],
          ['Docker CLI', d.docker || 'Not detected'],
          ['Virtualization', d.virtualization],
          ['Network', d.network],
        ]
      : []),
  ]
  return (
    <details>
      <summary>Diagnostics</summary>
      <dl className="rt-diagnostics">
        {stats
          .filter(([, v]) => !!v)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
    </details>
  )
}

export function HermesSetup({
  onDemo,
  onRemote,
  onInstalling,
}: {
  onDemo?: () => void
  onRemote?: () => void
  onInstalling?: (active: boolean) => void
}) {
  const hosted = useRemoteHost()
  const [probe, setProbe] = useState<Probe>()
  const [checking, setChecking] = useState(true)
  const [action, setAction] = useState('')
  const [error, setError] = useState('')
  const [generation, recheck] = useState(0)
  const [remote, setRemote] = useState(false)
  const callback = useRef(onInstalling)
  callback.current = onInstalling
  const installing = !!probe?.installing
  const busy = checking || !!action
  useEffect(() => {
    let mounted = true
    let timer: number | undefined
    async function scan() {
      try {
        const result = await runtimeCall<Probe>('discover', {})
        if (!mounted) return
        setProbe(result)
        setError('')
        callback.current?.(!!result.installing)
        if (result.installing) timer = window.setTimeout(scan, 1800)
      } catch (e) {
        if (mounted) {
          setError(connectionError(e))
          setProbe(undefined)
          callback.current?.(false)
        }
      } finally {
        if (mounted) setChecking(false)
      }
    }
    setChecking(true)
    void scan()
    return () => {
      mounted = false
      clearTimeout(timer)
    }
  }, [generation])
  function refresh() {
    recheck((n) => n + 1)
  }
  async function run(command: 'choose' | 'start' | 'cancel') {
    if (action) return
    setAction(command)
    setError('')
    try {
      if (command === 'choose') {
        const path = await runtimeCall<string>('choose', {})
        if (!path) return
      } else {
        await runtimeCall('install', { action: command })
        callback.current?.(command === 'start')
      }
      refresh()
    } catch (e) {
      setError(connectionError(e))
    } finally {
      setAction('')
    }
  }
  const ready = probe?.ready
  const absent = checking ? 'Checking…' : 'Unavailable'
  const browserReady = probe ? !!probe.browser && !/not|missing|unavailable/i.test(probe.browser) : undefined
  const unsupported = !probe
    ? absent
    : !probe.checkout
      ? 'Not installed'
      : /incompatible|unsupported/i.test(probe.detail)
        ? 'Incompatible'
        : 'Needs configuration'
  return (
    <div className="stack rt-settings">
      <div>
        <Measurement
          Icon={Terminal}
          label="Hermes Agent"
          ready={ready}
          value={ready ? 'Ready · ' + probe.version : unsupported}
        />
        <Measurement
          Icon={HardDrive}
          label="Python runtime"
          ready={probe ? !!probe.python : undefined}
          value={probe?.python ? 'Ready · ' + probe.python : probe ? 'Needs configuration' : absent}
        />
        <Measurement
          Icon={Globe}
          label="Browser environment"
          ready={browserReady}
          value={browserReady ? 'Ready · ' + probe?.browser : probe?.browser || absent}
        />
        <Measurement
          Icon={Activity}
          label={hosted ? 'Self-hosted service' : 'Background service'}
          ready={probe ? true : undefined}
          value={probe ? 'Ready' : absent}
        />
      </div>
      {probe && (
        <div className="stack">
          <p role="status" className="ob-hint">
            {installing ? probe.progress || 'Starting the managed installation…' : probe.detail}
          </p>
          {!installing && probe.progress && probe.progress !== probe.detail && (
            <p className="ob-hint">{probe.progress}</p>
          )}
          <SystemDetails probe={probe} />
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {installing ? (
        <div className="row">
          <button type="button" className="btn" disabled={!!action} onClick={() => void run('cancel')}>
            <X />
            Cancel installation
          </button>
        </div>
      ) : (
        <>
          {hosted ? (
            <p className="ob-hint">
              Manage the installation directly on your self-hosted server. Local device sign-in and AWS discovery
              are unavailable on remote connections.
            </p>
          ) : (
            <div className="row ob-wrap">
              <button type="button" className="btn" disabled={busy} onClick={() => void run('choose')}>
                <FolderOpen />
                {probe?.checkout ? 'Choose installation directory' : 'Use existing installation'}
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy || !probe}
                onClick={() =>
                  confirmAction(
                    'Install managed Hermes runtime?',
                    'RunOrgs will use Git and uv to download the tested Hermes revision and install its locked dependencies in a private local directory. Personal Hermes profiles stay separate.',
                    () => void run('start'),
                  )
                }
              >
                <Download />
                {ready ? 'Install managed copy' : 'Install managed Hermes runtime'}
              </button>
            </div>
          )}
          <div className="row ob-wrap">
            <button type="button" className="ob-link" disabled={busy} onClick={refresh}>
              <RefreshCw />
              {checking ? 'Checking…' : 'Check again'}
            </button>
            <button type="button" className="ob-link" onClick={() => (onRemote ? onRemote() : setRemote(!remote))}>
              Connect remote runtime
              <ChevronRight />
            </button>
          </div>
          {remote && (
            <p className="ob-hint">
              Set up mutual TLS and a service token before starting RunOrgs. See docs/self-hosting.md for the
              desktop environment variables.
            </p>
          )}
          {onDemo && (
            <button className="ob-link" type="button" onClick={onDemo}>
              Continue in demonstration mode
            </button>
          )}
        </>
      )}
    </div>
  )
}

export function ProviderSettings({ onBusy }: { onBusy?: (busy: boolean) => void }) {
  const active = useApp((s) => s.ws.orgs.find((o) => o.id === s.ws.active))
  const company = active && live(active) ? active : undefined
  const [shared, setShared] = useState(false)
  const [busy, setBusy] = useState(false)
  const current = shared ? undefined : company
  return (
    <div className="rt-settings stack">
      {company && (
        <div className="rt-tabs provider-scope" role="group" aria-label="Apply model settings to">
          <button type="button" disabled={busy} aria-pressed={!shared} onClick={() => setShared(false)}>
            {company.name}
          </button>
          <button type="button" disabled={busy} aria-pressed={shared} onClick={() => setShared(true)}>
            Shared default
          </button>
        </div>
      )}
      {current?.settings.intelligenceModel && (
        <p className="ob-hint">
          Intelligence locks this company to {current.settings.intelligenceModel}. A different model will block
          assignments until you unlock it under Intelligence.
        </p>
      )}
      <Intelligence
        orgId={current?.id}
        onBusy={(value) => {
          setBusy(value)
          onBusy?.(value)
        }}
      />
    </div>
  )
}

const tabs = {
  runtime: 'Hermes runtime',
  provider: 'AI providers',
  execution: 'Execution providers',
  aws: 'AWS connections',
} as const
export function RuntimeSetup({ initial = 'runtime' }: { initial?: keyof typeof tabs }) {
  const [section, select] = useState(initial)
  const remote = useRemoteHost(section === 'aws')
  const [busy, setBusy] = useState(false)
  const [destination, setDestination] = useState<Destination>('local')
  if (!window.desktop)
    return (
      <p className="muted">
        Open RunOrgs Desktop to discover Hermes, connect a provider and manage execution. Browser preview uses
        demonstration workspaces.
      </p>
    )
  return (
    <div className="rt-settings stack">
      <div className="rt-tabs">
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map((tab) => (
          <button
            type="button"
            aria-pressed={section === tab}
            disabled={busy}
            key={tab}
            onClick={() => select(tab)}
          >
            {tabs[tab]}
          </button>
        ))}
      </div>
      {section === 'runtime' && (
        <HermesSetup
          onRemote={() => {
            setDestination('server')
            select('execution')
          }}
        />
      )}
      {section === 'provider' && <ProviderSettings onBusy={setBusy} />}
      {section === 'execution' && (
        <>
          <ExecutionEnvironment selected={destination} onSelect={setDestination} />
          <details>
            <summary>Browser environments and virtual desktops</summary>
            <p className="ob-hint">
              Browser availability is checked under Hermes runtime. Allocate browser sessions from Computers. Linux
              desktops require a configured container provider on the execution host.
            </p>
          </details>
        </>
      )}
      {section === 'aws' &&
        (remote ? <p className="ob-hint">AWS profile checks require a local service.</p> : <Aws />)}
    </div>
  )
}
