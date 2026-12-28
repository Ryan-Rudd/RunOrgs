import { modelEndpoint } from '../../discovery'
import type { Connection } from '../types'
import type { RuntimeTaskInput } from './index'
import type { HermesResult } from '../hermes'

type LocalConnection = Pick<Connection, 'provider' | 'endpoint' | 'model' | 'localDigest'>
function origin(r: LocalConnection) {
  if (r.provider !== 'Ollama' || !r.model || /cloud/i.test(r.model)) return
  const url = new URL(modelEndpoint('Ollama', r.endpoint))
  if (url.hostname === 'localhost') url.hostname = '127.0.0.1'
  if (!['127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/api/tags') return
  return url.origin
}
export function localReady(r: Connection) {
  return r.ready && !!origin(r) && !!r.localDigest && /^[a-f\d]{64}$/i.test(r.localDigest)
}

async function* chunks(response: Response, limit: number, signal: AbortSignal) {
  const reader = response.body?.getReader()
  if (!reader || !response.ok) {
    await reader?.cancel().catch(() => {})
    throw Error('Ollama request failed. Check the local server and model.')
  }
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  const cancel = () => void reader.cancel().catch(() => {})
  signal.addEventListener('abort', cancel, { once: true })
  try {
    while (true) {
      signal.throwIfAborted()
      const { value, done } = await reader.read()
      signal.throwIfAborted()
      if (done) break
      bytes += value.byteLength
      if (bytes > limit) throw Error('Ollama response exceeded the local size limit.')
      yield decoder.decode(value, { stream: true })
    }
    yield decoder.decode()
  } finally {
    signal.removeEventListener('abort', cancel)
    await reader.cancel().catch(() => {})
  }
}

// A loopback URL alone does not prove local inference. Reject cloud aliases,
// absent weights, remote model metadata and malformed/unbound tag responses.
export async function localDigest(r: LocalConnection, signal: AbortSignal): Promise<string | undefined> {
  signal.throwIfAborted()
  const base = origin(r)
  if (!base) return
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(6000)])
  const response = await fetch(base + '/api/tags', { signal: timeout, redirect: 'error', credentials: 'omit' })
  let raw = ''
  for await (const chunk of chunks(response, 4_000_000, timeout)) raw += chunk
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return
  }
  if (!Array.isArray(data?.models)) return
  const tags = data.models.filter((m: unknown) => m && typeof m === 'object' && 'name' in m && m.name === r.model)
  if (tags.length !== 1) return
  const tag = tags[0]
  if (
    (tag.model && tag.model !== r.model) ||
    tag.remote_host ||
    tag.remote_model ||
    tag.details?.remote_host ||
    tag.details?.remote_model ||
    typeof tag.digest !== 'string' ||
    !/^[a-f\d]{64}$/i.test(tag.digest) ||
    !Number.isSafeInteger(tag.size) ||
    tag.size <= 0 ||
    !tag.details?.family ||
    tag.details?.format !== 'gguf'
  )
    return
  return tag.digest
}

const tokenCount = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 10_000_000
export async function runLocal(input: RuntimeTaskInput): Promise<HermesResult> {
  const { signal, model, instructions, prompt, runtimeQuality = 'balanced' } = input
  signal.throwIfAborted()
  if (input.desktopFrame !== undefined)
    throw Error('Employee app images require Hermes with a verified vision model.')
  const base = origin(input)
  if (!base || !input.localDigest || input.apiKey !== undefined)
    throw Error('Local inference requires a verified Ollama model without credentials.')
  const maxTokens = { fast: 768, balanced: 2048, thorough: 4096 }[runtimeQuality]
  const bytes = Buffer.byteLength(prompt) + Buffer.byteLength(instructions)
  if (!instructions.trim() || !prompt.trim() || !maxTokens || bytes + maxTokens + 512 > 32768)
    throw Error('This request does not fit the local worker. Shorten the assignment or select Hermes.')
  if (input.localDigest !== (await localDigest(input, signal)))
    throw Error('Local model unavailable or changed. Verify the model again in AI providers.')
  signal.throwIfAborted()
  input.onEvent?.('RunOrgs Local', 'Verified installed model.')
  // Deliberately no tools, provider keys, session handles, employee paths or
  // environment. Only the existing compiled assignment crosses the boundary.
  const response = await fetch(base + '/api/chat', {
    method: 'POST',
    signal,
    redirect: 'error',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
    body: JSON.stringify({
      model,
      stream: true,
      think: false,
      messages: [
        { role: 'system', content: instructions },
        { role: 'user', content: prompt },
      ],
      options: {
        temperature: runtimeQuality === 'thorough' ? 0.25 : 0.1,
        num_predict: maxTokens,
        num_ctx: bytes + maxTokens + 512 > 16384 ? 32768 : 16384,
      },
    }),
  })
  let text = '',
    pending = '',
    complete = false
  let breakdown: HermesResult['breakdown']
  const parse = (line: string) => {
    if (!line.trim()) return
    signal.throwIfAborted()
    const malformed = Error('Ollama returned an invalid or unsupported response.')
    if (complete || line.length > 131072) throw malformed
    let record
    try {
      record = JSON.parse(line)
    } catch {
      throw malformed
    }
    const message = record?.message
    if (
      record?.error ||
      record?.model !== model ||
      typeof record?.done !== 'boolean' ||
      message?.role !== 'assistant' ||
      typeof message?.content !== 'string' ||
      message.tool_calls !== undefined ||
      record.remote_model ||
      record.remote_host
    )
      throw malformed
    if (record.done) {
      if (record.done_reason && record.done_reason !== 'stop')
        throw Error('Local response interrupted or truncated. Review the assignment.')
      complete = true
      if (tokenCount(record.prompt_eval_count) && tokenCount(record.eval_count)) {
        breakdown = { input: record.prompt_eval_count, output: record.eval_count }
      }
    }
    if (message.content) {
      text += message.content
      if (text.length > 60000) throw Error('Local response exceeded the output limit.')
      input.onText(message.content)
    }
  }
  for await (const chunk of chunks(response, 4_000_000, signal)) {
    const lines = (pending + chunk).split('\n')
    pending = lines.pop()!
    if (pending.length > 131072) throw Error('Local response exceeded the record limit.')
    for (const line of lines) parse(line)
  }
  parse(pending)
  signal.throwIfAborted()
  if (!complete || !text.trim()) throw Error('The local model returned an incomplete answer.')
  return { text, sessionId: '', breakdown, usage: breakdown ? breakdown.input + breakdown.output : undefined }
}
