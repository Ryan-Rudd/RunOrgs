import { useEffect, useState } from 'react'
import { ArrowRight, Download, LoaderCircle } from 'lucide-react'
import { runtimeCall } from '../runtime/client'
import { useRemoteHost, type Probe } from './runtime-types'
import type { Org } from '../model'

type Props = {
  draft: Org
  change: (patch: Partial<Org>) => void
  create: () => void
  more: () => void
  back: () => void
  onBusy: (busy: boolean) => void
  error: string
}

export function QuickSetup({ draft, change, create, more, back, onBusy, error }: Props) {
  const remote = useRemoteHost()
  const [probe, setProbe] = useState<Probe>()
  const [failure, setFailure] = useState(false)
  const [attempt, refresh] = useState(0)
  const [working, setWorking] = useState(false)
  const [checking, setChecking] = useState(true)
  useEffect(() => {
    let current = true
    let timer: number | undefined
    async function check() {
      try {
        const result = await runtimeCall<Probe>('discover')
        if (!current) return
        setProbe(result)
        setFailure(false)
        onBusy(!!result.installing)
        if (result.installing) timer = window.setTimeout(check, 1600)
      } catch {
        if (current) {
          setFailure(true)
          setProbe(undefined)
          onBusy(false)
        }
      } finally {
        if (current) setChecking(false)
      }
    }
    void check()
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [attempt, onBusy])
  function retry() {
    setChecking(true)
    refresh((n) => n + 1)
  }
  async function install(action: 'start' | 'cancel') {
    setWorking(true)
    onBusy(true)
    try {
      await runtimeCall('install', { action })
      retry()
    } catch {
      setFailure(true)
      setProbe(undefined)
      onBusy(false)
    } finally {
      setWorking(false)
    }
  }
  const busy = working || !!probe?.installing
  const valid = !!draft.name.trim() && !!draft.description?.trim()
  const missing = !!probe && !probe.ready && !probe.installing
  const failedInstall = probe?.progress && !/cancelled|verified/i.test(probe.progress)
  const gitMissing = probe?.git === ''
  const needsAppleTools = gitMissing && window.desktop?.platform === 'darwin'
  const canInstall = remote === false && (!gitMissing || needsAppleTools)
  return (
    <main className="ob-body">
      <form
        className="ob-step ob-quick"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid && !busy && !checking) create()
        }}
      >
        <h1>Set up your business</h1>
        <p className="ob-subtitle">Tell us what you do. We’ll put together a team and a starting plan.</p>
        <div className="ob-fields">
          <label className="field">
            Business name
            <input
              autoFocus
              required
              maxLength={140}
              placeholder="Your company or a working name"
              value={draft.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          </label>
          <label className="field">
            What do you want to do?
            <textarea
              required
              rows={4}
              maxLength={4000}
              placeholder="I want to start a mobile detailing business in Boca Raton and find my first five customers."
              value={draft.description || ''}
              onChange={(e) => change({ description: e.target.value })}
            />
          </label>
          <p className="ob-hint">
            {remote ? 'Your team will use your connected server. ' : ''}You decide when work starts. Spending is
            off.
          </p>
          {busy ? (
            <section className="quick-check">
              <span role="status">
                <LoaderCircle size={16} />{' '}
                {probe?.progress === 'Waiting for Apple developer tools'
                  ? 'Waiting for macOS to install Git…'
                  : 'Setting up Hermes…'}
              </span>
              <button type="button" className="ob-link" disabled={working} onClick={() => void install('cancel')}>
                Cancel installation
              </button>
            </section>
          ) : (
            !checking &&
            (missing || failure) && (
              <section className="quick-check">
                <strong>
                  {failure
                    ? 'Couldn’t check your setup'
                    : remote
                      ? 'Hermes isn’t ready on your server'
                      : gitMissing
                        ? 'Git is needed to set up Hermes'
                        : failedInstall
                          ? 'Hermes setup didn’t finish'
                          : probe?.checkout
                            ? 'Hermes isn’t ready on this computer'
                            : 'Hermes isn’t installed'}
                </strong>
                <p>
                  {failure
                    ? 'Try again or set up your team now and connect later.'
                    : remote
                      ? 'Ask your server administrator to finish setup.'
                      : needsAppleTools
                        ? 'Accept the macOS prompt to install Apple’s tools. We’ll finish setup for you.'
                        : gitMissing
                          ? 'Install Git on this computer, then check again.'
                          : failedInstall
                            ? 'Check your internet connection and free disk space, then try again.'
                            : 'RunOrgs can download Hermes and its required tools for you. This may take a few minutes.'}
                </p>
                {canInstall && !failure && (
                  <button type="button" className="primary" onClick={() => void install('start')}>
                    <Download size={16} />
                    {failedInstall ? 'Retry installation' : 'Download and install'}
                  </button>
                )}
                <button type="button" className="ob-link" onClick={retry}>
                  Check again
                </button>
              </section>
            )
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="row ob-actions">
          <button type="button" className="ob-link" disabled={busy} onClick={back}>
            Back
          </button>
          <button type="button" className="ob-link" disabled={busy} onClick={more}>
            More options
          </button>
          <span className="grow" />
          <button
            type="submit"
            className={missing || failure ? 'ob-link' : 'primary'}
            disabled={!valid || busy || checking}
          >
            {busy
              ? 'Installing…'
              : checking
                ? 'Checking…'
                : missing || failure
                  ? 'Create and connect later'
                  : 'Create business'}
            {!busy && !checking && <ArrowRight size={16} />}
          </button>
        </div>
      </form>
    </main>
  )
}
