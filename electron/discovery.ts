/**
 * Main-process read-only model discovery. No chat, inference, or workspace data
 * leaves the device. Host overrides are intentionally not supported for hosted
 * presets; consent for a custom server happens in a native, per-request prompt.
 */
const hosted = {
  OpenAI: 'https://api.openai.com/v1/models',
  Anthropic: 'https://api.anthropic.com/v1/models',
  'Google Gemini': 'https://generativelanguage.googleapis.com/v1beta/models',
  OpenRouter: 'https://openrouter.ai/api/v1/models/user',
}
export type ProviderName = keyof typeof hosted | 'Custom' | 'Ollama'

export interface DiscoveryRequest {
  name: ProviderName
  endpoint?: string
  key?: string
  organization?: string
  project?: string
}

export function modelEndpoint(name: ProviderName, endpoint = '') {
  if (name !== 'Custom' && name !== 'Ollama') return hosted[name]
  const local = name === 'Ollama'
  let url: URL
  try {
    url = new URL(endpoint || (local ? 'http://127.0.0.1:11434' : ''))
  } catch {
    throw new Error('Enter a valid provider base URL.')
  }
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) {
    throw new Error('Use HTTPS or a local server on this computer.')
  }
  if (url.search || url.username || url.password || url.hash)
    throw new Error('Remove credentials, queries and fragments from your base URL.')
  const base = url.pathname.replace(/\/+$/, '')
  url.pathname = local
    ? base.replace(/\/api(\/tags)?$/, '') + '/api/tags'
    : (base || '/v1').replace(/\/models$/, '') + '/models'
  return url.href
}

export async function responseJson(response: Response): Promise<unknown> {
  if (!response.ok) {
    const message =
      response.status === 401 || response.status === 403
        ? 'Check your key and permissions.'
        : 'Check your provider and endpoint.'
    throw new Error(`Model catalog returned HTTP ${response.status}. ${message}`)
  }
  const reader = response.body?.getReader()
  if (!reader) throw new Error('The provider returned an empty response.')
  const decoder = new TextDecoder()
  let text = '',
    size = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 8_000_000) throw new Error()
      text += decoder.decode(value, { stream: true })
    }
    return JSON.parse(text + decoder.decode())
  } catch {
    await reader.cancel().catch(() => {})
    throw new Error('The provider returned an invalid or oversized catalog.')
  }
}

export async function discoverModels(
  { name, endpoint, key, organization, project }: DiscoveryRequest,
  confirmCustom: (url: string) => Promise<boolean>,
  request: typeof fetch = fetch,
): Promise<string[]> {
  const url = modelEndpoint(name, endpoint)
  if (name === 'Custom' || name === 'Ollama') {
    if (!(await confirmCustom(url))) throw new Error('Connection test cancelled.')
  } else if (!key) throw new Error('Enter an API key to test this provider.')
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (key) {
    if (name === 'Anthropic') {
      headers['x-api-key'] = key
      headers['anthropic-version'] = '2023-06-01'
    } else if (name === 'Google Gemini') {
      headers['x-goog-api-key'] = key
    } else headers.Authorization = 'Bearer ' + key
  }
  if (name === 'OpenAI') {
    if (organization) headers['OpenAI-Organization'] = organization
    if (project) headers['OpenAI-Project'] = project
  }
  let response: Response
  try {
    response = await request(url, {
      signal: AbortSignal.timeout(12_000),
      headers,
      redirect: 'error',
      credentials: 'omit',
    })
  } catch {
    // Do not relay URL, request headers, server error bodies or network traces.
    throw new Error('Could not reach the provider. Check the server address and network, then retry.')
  }
  const result = await responseJson(response)
  if (result && typeof result === 'object') {
    const entries = 'data' in result ? result.data : 'models' in result ? result.models : undefined
    if (Array.isArray(entries)) {
      const choices = new Set<string>()
      for (const model of entries) {
        const id = model?.id ?? model?.name ?? model?.model
        if (typeof id !== 'string' || id.length > 300 || !id.trim() || (key && id.includes(key))) continue
        choices.add(id.replace(/^models\//, ''))
        if (choices.size >= 10000) break
      }
      if (entries.length === 0 || choices.size) return [...choices].sort()
    }
  }
  throw new Error('This endpoint did not return a model catalog.')
}

// Ask only the verified Ollama server about the selected model. Do not infer
// vision support from a name, send test images, or retain model templates.
export async function ollamaVision(
  model: string,
  endpoint?: string,
  request: typeof fetch = fetch,
): Promise<boolean | undefined> {
  try {
    const url = modelEndpoint('Ollama', endpoint).replace(/\/api\/tags$/, '/api/show')
    const details = await responseJson(
      await request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model }),
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(3000),
      }),
    )
    if (
      !details ||
      typeof details !== 'object' ||
      !('capabilities' in details) ||
      !Array.isArray(details.capabilities) ||
      !details.capabilities.length ||
      !details.capabilities.every((c) => typeof c === 'string')
    )
      return
    return details.capabilities.includes('vision')
  } catch {
    return undefined
  }
}
