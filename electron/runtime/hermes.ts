import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { modelEndpoint } from '../discovery'
import { promptAcp, validateDesktopFrame, type ModelRoute } from './acpClient'
import { isolatedEnv, verifySource } from './discovery'
import { hermesIdentity } from './identity'
import { reasoningEfforts, type ReasoningEffort } from './types'

/** Cache reads are already included in the prompt input. */
export type HermesBreakdown = { input: number; output: number; cacheRead?: number }

export type HermesResult = {
  text: string
  sessionId: string
  usage?: number
  breakdown?: HermesBreakdown
}

export type HermesInput = {
  root: string
  checkout: string
  orgId: string
  employeeId: string
  conversationId: string
  sessionId?: string
  instructions: string
  prompt: string
  provider: string
  model: string
  /** Attested by the selected connection, never inferred from a model name. */
  vision?: boolean
  /** Approved JPEG, one isolated turn. Never include this in prompt or history. */
  desktopFrame?: string
  disposableObservation?: boolean
  reasoningEffort?: ReasoningEffort
  endpoint?: string
  apiKey?: string
  signal: AbortSignal
  onText: (delta: string) => void
  onEvent?: (type: string, detail: string) => void
}

async function configure(input: HermesInput): Promise<ModelRoute> {
  const { root, checkout, signal, apiKey, endpoint } = input
  const selected = input.provider.trim().toLowerCase()
  if (selected === 'openai-codex') {
    const { codexCredential } = await import('./auth')
    const token = await codexCredential(root, checkout, signal)
    if (!token.apiKey || token.baseUrl.replace(/\/+$/, '') !== 'https://chatgpt.com/backend-api/codex') {
      throw new Error('Codex returned an invalid credential or endpoint. Reconnect the account.')
    }
    return { provider: 'openai-codex', apiMode: 'codex_responses', endpoint: token.baseUrl, apiKey: token.apiKey }
  }
  const apiMode = 'chat_completions'
  if (['ollama', 'custom', 'custom openai-compatible endpoint'].includes(selected)) {
    const base =
      selected === 'ollama'
        ? modelEndpoint('Ollama', endpoint).replace(/(\/v1)?\/api\/tags$/, '/v1')
        : modelEndpoint('Custom', endpoint).replace(/\/models$/, '')
    return { provider: 'custom', apiMode, endpoint: base, apiKey: apiKey || 'no-key-required' }
  }
  if (!apiKey?.trim()) throw new Error('Connect a model provider before starting a Hermes turn.')
  switch (selected) {
    case 'openai':
      return { provider: 'openai', apiMode: 'codex_responses', endpoint: 'https://api.openai.com/v1', apiKey }
    case 'anthropic':
      return {
        provider: 'anthropic',
        apiMode: 'anthropic_messages',
        endpoint: 'https://api.anthropic.com',
        apiKey,
      }
    case 'google gemini':
      return {
        provider: 'custom',
        apiMode,
        endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai',
        apiKey,
      }
    case 'openrouter':
      return { provider: 'openrouter', apiMode, endpoint: 'https://openrouter.ai/api/v1', apiKey }
    default:
      throw new Error('Unsupported Hermes provider. Choose a configured provider.')
  }
}

export async function runHermes(input: HermesInput): Promise<HermesResult> {
  const { root, checkout, signal, orgId, employeeId, conversationId, sessionId } = input
  signal.throwIfAborted()
  validateDesktopFrame(input)
  if (!input.model.trim() || !input.prompt.trim() || !input.instructions.trim())
    throw new Error('Missing Hermes model, message or employee instructions')
  if (
    input.reasoningEffort !== undefined &&
    ((input.provider !== 'openai-codex' &&
      (input.provider.trim().toLowerCase() !== 'openai' || input.model !== 'gpt-6.3-astra')) ||
      !reasoningEfforts.includes(input.reasoningEffort))
  )
    throw new Error('Choose a supported reasoning effort for this model.')
  const identity = hermesIdentity(root, orgId, employeeId, conversationId)
  const { home, hermesHome, workspace } = identity
  const env = isolatedEnv(home, hermesHome)
  await verifySource(checkout, workspace, env, signal)
  if (['.env', 'auth.json', 'config.yaml', 'plugins'].some((name) => existsSync(join(hermesHome, name)))) {
    throw new Error(
      'Unexpected worker-local Hermes credentials, configuration or plugins. Check the employee profile.',
    )
  }
  const model = await configure(input)
  const route = JSON.stringify([input.provider, model.endpoint, input.model])
  const isolated = input.desktopFrame !== undefined || input.disposableObservation === true
  const resume = isolated ? undefined : identity.resume(sessionId, route)
  if (!isolated && sessionId && !resume)
    input.onEvent?.('changed', 'Model route changed. Opening a new private session.')
  const response = await promptAcp(input, env, workspace, model, resume)
  signal.throwIfAborted()
  if (!isolated) identity.save(response.sessionId, route)
  return response
}
