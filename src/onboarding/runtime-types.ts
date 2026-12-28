import { useState, useEffect } from 'react'
import { runtimeCall } from '../runtime/client'
export type Probe = {
  checkout: string
  ready: boolean
  version: string
  python: string
  browser: string
  detail: string
  revision: string
  installing?: boolean
  progress?: string
  git?: string
  uv?: string
  acp?: boolean
  device?: boolean
  diagnostics?: {
    platform: string
    arch: string
    freeBytes: number
    memoryBytes: number
    freeMemoryBytes: number
    docker: string
    chromium: string
    virtualization: string
    network: string
  }
}
export type ActiveConnection = {
  reasoningEffort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  overridden?: boolean
  overriddenOrgIds?: string[]
  hasKey?: boolean
  vision?: boolean
  verifiedAt?: number
  provider: string
  model: string
  endpoint?: string
  ready: boolean
}
export type Authorization = {
  state:
    | 'disconnected'
    | 'starting'
    | 'waiting'
    | 'connected'
    | 'reauthentication-required'
    | 'rate-limited'
    | 'cancelled'
    | 'failed'
  url?: string
  code?: string
  detail: string
  expiresAt?: number
}
export const authorizationStates = {
  disconnected: 'Disconnected',
  starting: 'Starting sign-in',
  waiting: 'Waiting for approval',
  connected: 'Connected',
  'reauthentication-required': 'Reauthentication required',
  'rate-limited': 'Usage limit reached',
  cancelled: 'Sign-in cancelled',
  failed: 'Sign-in failed',
}
export const oauthProvider = 'openai-codex'
export function displayProvider(provider: string) {
  return provider === oauthProvider ? 'OpenAI Codex' : provider
}

export function connectionError(error: unknown, secret?: string) {
  const text =
    error instanceof Error ? error.message : 'The execution service did not respond. Retry from Infrastructure.'
  return secret && text.includes(secret)
    ? 'The provider rejected this configuration. Verify the key and model.'
    : text
}

export function modelServer(value: string) {
  try {
    const url = new URL(value)
    return Boolean(
      url.hostname &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))),
    )
  } catch {
    return false
  }
}

// Host selection is fixed at desktop startup. Never infer local execution from a failed check.
export function useRemoteHost(enabled = true) {
  const [remote, setRemote] = useState<boolean>()
  useEffect(() => {
    if (!enabled || !window.desktop) return
    let mounted = true
    void runtimeCall<{ remote: boolean }>('health').then(
      (result) => {
        if (mounted) setRemote(result.remote)
      },
      () => {
        if (mounted) setRemote(undefined)
      },
    )
    return () => {
      mounted = false
    }
  }, [enabled])
  return remote
}
