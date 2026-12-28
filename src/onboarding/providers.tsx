import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Check, Eye, EyeOff, KeyRound, Server } from 'lucide-react'
import { siAnthropic, siGooglegemini, siOllama, siOpenrouter } from 'simple-icons'
import { uid, type Item } from '../model'
import { confirmAction, toast, update, useApp } from '../store'
import { Logo } from '../ui'

export const demoProvider = 'RunOrgs Demo'
const providers = [
  { name: demoProvider, description: 'Simulated responses. No account or API key required.' },
  { name: 'OpenAI', description: 'Discover models with an OpenAI project key.' },
  { name: 'Anthropic', description: 'Configure Claude models with an Anthropic API key.', path: siAnthropic.path },
  { name: 'Google Gemini', description: 'Use a Google AI Studio API key.', path: siGooglegemini.path },
  { name: 'OpenRouter', description: 'Choose from multiple providers with one key.', path: siOpenrouter.path },
  { name: 'Ollama', description: 'Find models on your own Ollama server.', path: siOllama.path },
  { name: 'Custom', description: 'Specify the base URL of a compatible model server.' },
]

const connectionSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .refine((value) => {
      if (!value) return true
      try {
        const url = new URL(value)
        return (
          !url.username &&
          !url.password &&
          !url.hash &&
          !url.search &&
          (url.protocol === 'https:' ||
            (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)))
        )
      } catch {
        return false
      }
    }, 'Use HTTPS or a local server with no credentials or query.'),
  model: z.string().trim().max(300),
  fallback: z.string().trim().max(300),
  organization: z.string().trim().max(128),
  project: z.string().trim().max(128),
  budget: z
    .string()
    .refine(
      (value) => !value || (Number.isFinite(Number(value)) && Number(value) >= 0),
      'Enter a positive budget or zero.',
    ),
})
type Connection = z.infer<typeof connectionSchema>
const text = (item: Item | undefined, key: string, fallback = '') => String(item?.data?.[key] ?? fallback)

function ProviderIcon({ name, path }: { name: string; path?: string }) {
  if (name === demoProvider) return <Logo size={21} />
  if (name === 'OpenAI')
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
        {[0, 60, 120, 180, 240, 300].map((angle) => (
          <path
            key={angle}
            transform={'rotate(' + angle + ' 12 12)'}
            d="M8.4 14.1V7.3a5.8 5.8 0 0 1 11-2.5"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        ))}
      </svg>
    )
  return path ? (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" stroke="none">
      <path d={path} />
    </svg>
  ) : (
    <Server size={20} />
  )
}

export function selectDemo() {
  update((w) => {
    w.prefs.provider = demoProvider
  })
}

function Configuration({ name, saved }: { name: string; saved?: Item }) {
  const [show, setShow] = useState(false)
  const [hasKey, setHasKey] = useState(false)
  const [secure, setSecure] = useState<boolean>()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [models, setModels] = useState<string[]>(() => [
    ...new Set([text(saved, 'model'), text(saved, 'fallback')].filter(Boolean)),
  ])
  const [busy, setBusy] = useState(false)
  const key = useRef<HTMLInputElement>(null)
  const endpointRequired = name === 'Custom' || name === 'Ollama'
  const ref = text(saved, 'ref')
  const {
    register,
    watch,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Connection>({
    resolver: zodResolver(connectionSchema),
    defaultValues: {
      model: text(saved, 'model'),
      fallback: text(saved, 'fallback'),
      endpoint: text(saved, 'endpoint', name === 'Ollama' ? 'http://127.0.0.1:11434' : ''),
      project: text(saved, 'project'),
      organization: text(saved, 'organization'),
      budget: text(saved, 'budget'),
    },
  })
  useEffect(() => {
    let active = true
    const desktop = window.desktop
    if (desktop) {
      void desktop
        .info()
        .then((info) => {
          if (active) setSecure(info.secure)
        })
        .catch(() => {
          if (active) setSecure(false)
        })
      if (ref)
        void desktop
          .hasSecret(ref)
          .then((yes) => {
            if (active) setHasKey(yes)
          })
          .catch(() => {
            if (active) setHasKey(false)
          })
    }
    return () => {
      active = false
    }
  }, [ref])

  const run = (action: 'save' | 'test') =>
    handleSubmit(async (data) => {
      const desktop = window.desktop
      if (!desktop || busy) return
      setError('')
      setStatus('')
      if (endpointRequired && !data.endpoint) return setError('Enter a base URL.')
      const secret = key.current?.value.trim()
      if (!secret && !hasKey && !endpointRequired) return setError('Enter an API key.')
      if (hasKey && !secret && endpointRequired && data.endpoint !== text(saved, 'endpoint')) {
        return setError('For a new endpoint, enter a new key or remove the old connection first.')
      }
      if (action === 'save' && !data.model) return setError('Test the connection, then choose a model.')
      if (secret && Object.values(data).some((value) => value.includes(secret)))
        return setError('Keep the key in the API key field only.')
      setBusy(true)
      try {
        if (action === 'test') {
          const options = await desktop.test(
            name,
            data.endpoint,
            secret || undefined,
            hasKey && !secret ? ref : undefined,
            data.organization,
            data.project,
          )
          setModels(options)
          if (!options.includes(data.model)) setValue('model', options[0] || '')
          if (!options.includes(data.fallback)) setValue('fallback', '')
          setStatus(
            options.length
              ? 'Model catalog reached · ' + options.length + ' available'
              : 'Catalog reached. No models returned.',
          )
        } else {
          const id = saved?.id ?? uid()
          const keyRef = 'provider:' + name + ':' + id
          const storage = secret ? await desktop.secret(keyRef, secret) : undefined
          if (key.current) key.current.value = ''
          setShow(false)
          update((w) => {
            w.providers = w.providers.filter((p) => p.name !== name)
            w.providers.push({ id, name, data: { ...data, ref: secret ? keyRef : hasKey ? ref : '' } })
            w.prefs.provider = name
          })
          setStatus(
            storage === 'session'
              ? 'Saved. The key is available for this session only.'
              : 'Configuration saved. Employee execution remains simulated.',
          )
          toast('Provider settings saved.')
        }
      } catch (err) {
        setError(
          action === 'test' && err instanceof Error ? err.message : 'Couldn’t save this configuration. Try again.',
        )
      } finally {
        setBusy(false)
      }
    })

  function remove() {
    confirmAction(
      'Remove ' + name + '?',
      'This removes its model configuration and stored key. Employees continue in demo mode.',
      async () => {
        try {
          if (ref) await window.desktop?.secret(ref, null)
          update((w) => {
            w.providers = w.providers.filter((p) => p.name !== name)
            if (w.prefs.provider === name) w.prefs.provider = demoProvider
            for (const org of w.orgs) if (org.settings.provider === name) org.settings.provider = demoProvider
          })
          toast('Connection removed.')
        } catch {
          toast('Couldn’t remove the key. Try again.')
        }
      },
    )
  }

  return (
    <fieldset
      className="ob-fields ob-configuration"
      disabled={busy}
      onChange={() => {
        setStatus('')
        setError('')
      }}
    >
      <p className="ob-hint">
        {window.desktop
          ? 'Testing reads the real model catalog. Conversations and computer activity are still simulated.'
          : 'Open RunOrgs for desktop to test and save provider credentials. This preview uses local simulation.'}
      </p>
      {endpointRequired && (
        <label className="field">
          Endpoint URL
          <input {...register('endpoint')} placeholder="https://your-server.example/v1" type="url" />
        </label>
      )}
      <label className="field">
        API key{endpointRequired ? ' (optional)' : ''}
        <span className="ob-secret">
          <input
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            spellCheck={false}
            ref={key}
            disabled={!window.desktop}
            placeholder={hasKey ? 'Key saved · enter to replace' : 'Enter key'}
          />
          <button type="button" aria-label={show ? 'Hide API key' : 'Show API key'} onClick={() => setShow(!show)}>
            {show ? <EyeOff /> : <Eye />}
          </button>
        </span>
      </label>
      {window.desktop && (
        <p className="ob-hint row">
          <KeyRound size={14} />
          {secure
            ? 'Encrypted with operating system storage.'
            : secure === false
              ? 'Session only. Keys expire when RunOrgs quits.'
              : 'Checking key storage…'}
        </p>
      )}
      <div className="ob-pair">
        <label className="field">
          Default model
          <select {...register('model')} value={watch('model')}>
            <option value="">Choose a model</option>
            {models.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Fallback model
          <select {...register('fallback')} value={watch('fallback')}>
            <option value="">None</option>
            {models.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        </label>
      </div>
      <details>
        <summary>Optional settings</summary>
        <div className="ob-fields">
          <div className="ob-pair">
            <label className="field">
              Organization ID
              <input {...register('organization')} />
            </label>
            <label className="field">
              Project ID
              <input {...register('project')} />
            </label>
          </div>
          <label className="field">
            Monthly budget (USD)
            <input type="number" {...register('budget')} min="0" step=".01" placeholder="No budget set" />
          </label>
        </div>
      </details>
      {Object.values(errors).map((item, i) => (
        <p role="alert" key={i}>
          {item.message}
        </p>
      ))}
      {error && <p role="alert">{error}</p>}
      {status && (
        <p role="status" className="ob-hint">
          {status}
        </p>
      )}
      <div className="row ob-wrap">
        {saved && (
          <button type="button" className="danger" onClick={remove}>
            Remove connection
          </button>
        )}
        <span className="grow" />
        <button type="button" className="btn" disabled={!window.desktop} onClick={() => void run('test')()}>
          Test connection
        </button>
        <button type="button" className="primary" disabled={!window.desktop} onClick={() => void run('save')()}>
          Save connection
        </button>
      </div>
    </fieldset>
  )
}

export function ProviderFields({ onSelect }: { onSelect?: (name: string) => void }) {
  const active = String(useApp((s) => s.ws.prefs.provider) || demoProvider)
  const saved = useApp((s) => s.ws.providers)
  const [expanded, setExpanded] = useState(active)
  return (
    <div className="ob-options">
      {providers.map((provider) => {
        const isActive = active === provider.name
        const record = saved.find((p) => p.name === provider.name)
        return (
          <div className="ob-option" key={provider.name}>
            <button
              type="button"
              className="ob-choice"
              aria-pressed={isActive}
              aria-expanded={provider.name === demoProvider ? undefined : expanded === provider.name}
              onClick={() => {
                if (provider.name === demoProvider) selectDemo()
                onSelect?.(provider.name)
                setExpanded(provider.name)
              }}
            >
              <span className="ob-provider">
                <ProviderIcon {...provider} />
              </span>
              <span className="grow">
                <strong>{provider.name === 'Custom' ? 'Custom OpenAI-compatible endpoint' : provider.name}</strong>
                <small>{provider.description}</small>
              </span>
              {record && <small>Saved</small>}
              <span className="ob-check">{isActive && <Check size={14} />}</span>
            </button>
            {provider.name !== demoProvider && expanded === provider.name && (
              <Configuration name={provider.name} key={record?.id || provider.name} saved={record} />
            )}
          </div>
        )
      })}
    </div>
  )
}
