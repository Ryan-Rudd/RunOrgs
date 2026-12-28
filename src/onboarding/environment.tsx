import { Check, Cloud, Monitor, Server } from 'lucide-react'
import { useState } from 'react'
import { useApp, update, toast } from '../store'

const environments = [
  { name: 'Demo', icon: Monitor, summary: 'Explore a simulated computer on this device.', details: '' },
  {
    name: 'Local',
    icon: Server,
    summary: 'Requires compatible isolated infrastructure.',
    details:
      'A local sandbox adapter is required. Nothing will be installed, and employees have no access to your desktop.',
  },
  {
    name: 'Remote',
    icon: Cloud,
    summary: 'Requires a supported remote server or cloud provider.',
    details:
      'Remote streaming requires a server adapter. Saving a destination does not connect to a host or provision resources.',
  },
]
const toggles = [
  ['clipboard', 'Clipboard sharing'],
  ['fileTransfer', 'File transfer'],
  ['persistent', 'Persistent sessions'],
]

export const defaultEnvironment = {
  provider: 'Demo',
  resolution: '1440 × 900',
  isolation: 'Per employee',
  timeout: 30,
  storage: 8,
  network: 'Disabled',
  clipboard: false,
  fileTransfer: false,
  persistent: true,
  concurrent: 6,
}

function set(key: string, value: string | boolean | number) {
  update((w) => {
    w.environment[key] = value
  })
}

function Destination({ remote }: { remote: boolean }) {
  const field = remote ? 'remoteHost' : 'localHost'
  const saved = useApp((s) => s.ws.environment[field])
  const [url, setUrl] = useState(String(saved || ''))
  const [error, setError] = useState(false)
  function apply() {
    if (url.trim()) {
      try {
        const parsed = new URL(url.trim())
        const local = ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)
        if (
          parsed.username ||
          parsed.password ||
          parsed.search ||
          parsed.hash ||
          parsed.pathname !== '/' ||
          !(parsed.protocol === 'https:' || (!remote && local && parsed.protocol === 'http:'))
        )
          throw Error()
        set(field, parsed.origin)
        setUrl(parsed.origin)
      } catch {
        setError(true)
        return
      }
    } else set(field, '')
    setError(false)
    toast('Environment preference saved. Demo remains active.')
  }
  return (
    <>
      <div className="row">
        <input
          type="url"
          value={url}
          aria-label="Server address"
          onChange={(e) => setUrl(e.target.value)}
          placeholder={remote ? 'https://sandbox.example.com' : 'http://localhost:8080'}
        />
        <button type="button" className="btn" onClick={apply}>
          Save address
        </button>
      </div>
      {error && (
        <p role="alert">Enter an HTTPS origin{remote ? '' : ' or localhost URL'} without credentials or a path.</p>
      )}
    </>
  )
}

export function EnvironmentFields() {
  const [selected, setSelected] = useState('Demo')
  const settings = { ...defaultEnvironment, ...useApp((s) => s.ws.environment) }
  return (
    <div className="ob-fields">
      <div className="ob-options">
        {environments.map(({ name, icon: Icon, summary, details }) => (
          <div className="ob-option" key={name}>
            <button
              type="button"
              className="ob-choice"
              aria-expanded={selected === name}
              onClick={() => setSelected(name)}
            >
              <Icon size={20} />
              <span className="grow">
                <strong>{name} environment</strong>
                <small>{summary}</small>
              </span>
              {name === 'Demo' ? (
                <span className="row">
                  <Check /> Active
                </span>
              ) : (
                <small>Unavailable</small>
              )}
            </button>
            {details && selected === name && (
              <div className="ob-fields ob-configuration">
                <p className="ob-hint">{details} The demo environment stays active.</p>
                <Destination remote={name === 'Remote'} />
              </div>
            )}
          </div>
        ))}
      </div>
      <details className="ob-details">
        <summary>Advanced environment settings</summary>
        <div className="ob-fields">
          <p className="ob-hint">
            Defaults for future sessions. Demo computers run locally without external network or clipboard access.
          </p>
          <div className="ob-pair">
            <label className="field">
              Screen resolution
              <select value={settings.resolution} onChange={(e) => set('resolution', e.target.value)}>
                {['1280 × 800', '1440 × 900', '1920 × 1080', '2560 × 1600'].map((res) => (
                  <option key={res}>{res}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Session isolation
              <select value={settings.isolation} onChange={(e) => set('isolation', e.target.value)}>
                <option>Per employee</option>
                <option>Per task</option>
              </select>
            </label>
            <label className="field">
              Idle timeout (minutes)
              <input
                type="number"
                min="1"
                max="1440"
                value={settings.timeout}
                onChange={(e) => set('timeout', Math.min(1440, Math.max(1, Math.round(+e.target.value))))}
              />
            </label>
            <label className="field">
              Storage allocation (GB)
              <input
                type="number"
                min="1"
                max="1024"
                value={settings.storage}
                onChange={(e) => set('storage', Math.min(1024, Math.max(1, Math.round(+e.target.value))))}
              />
            </label>
            <label className="field">
              Network access
              <select value={settings.network} onChange={(e) => set('network', e.target.value)}>
                <option>Disabled</option>
                <option>Approved sites only</option>
                <option>Public web</option>
              </select>
            </label>
            <label className="field">
              Concurrent computers
              <input
                type="number"
                min="1"
                max="100"
                value={settings.concurrent}
                onChange={(e) => set('concurrent', Math.min(100, Math.max(1, Math.round(+e.target.value))))}
              />
            </label>
          </div>
          {toggles.map(([key, label]) => (
            <label className="row" key={key}>
              <input
                type="checkbox"
                checked={!!settings[key as keyof typeof settings]}
                onChange={(e) => set(key, e.target.checked)}
              />
              {label}
            </label>
          ))}
        </div>
      </details>
    </div>
  )
}
