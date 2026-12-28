import { spawn } from 'node:child_process'
import { acpLauncher } from './acpLauncher'
import { hermesPython } from './discovery'
import type { HermesInput, HermesResult } from './hermes'

export type ModelRoute = { endpoint: string; apiKey: string; provider: string; apiMode: string }

export function validateDesktopFrame(input: Pick<HermesInput, 'provider' | 'vision' | 'desktopFrame'>) {
  const frame = input.desktopFrame
  if (frame === undefined) return
  if (input.vision !== true || !['Ollama', 'openai-codex'].includes(input.provider))
    throw Error('Employee app images require a verified vision model on Ollama or ChatGPT.')
  const invalid = () => Error('The approved employee app screenshot is not a valid JPEG.')
  if (typeof frame !== 'string' || frame.length > 4_000_000 || !frame.startsWith('/9j/')) throw invalid()
  const data = Buffer.from(frame, 'base64')
  if (data.toString('base64') !== frame || data.length < 32 || data.readUInt16BE(data.length - 2) !== 0xffd9)
    throw invalid()
  // Accept the broker's bounded 8-bit sequential/progressive JPEG frames.
  // Do not invoke a native decoder on model input.
  let sized = false
  for (let at = 2; at + 4 < data.length && data[at] === 0xff;) {
    const marker = data[at + 1]
    const size = data.readUInt16BE(at + 2)
    if (size < 2 || at + size + 2 >= data.length - 2) throw invalid()
    if (marker === 0xc0 || marker === 0xc2) {
      if (sized || size < 11 || data[at + 4] !== 8) throw invalid()
      const height = data.readUInt16BE(at + 5)
      const width = data.readUInt16BE(at + 7)
      if (!width || !height || width > 1280 || height > 800) throw invalid()
      sized = true
    }
    if (marker === 0xda && sized && size >= 8) return
    at += size + 2
  }
  throw invalid()
}

export function workerConfiguration(
  input: Pick<
    HermesInput,
    'model' | 'instructions' | 'reasoningEffort' | 'desktopFrame' | 'disposableObservation'
  >,
  route: ModelRoute,
) {
  return JSON.stringify({
    ...route,
    model: input.model,
    instructions: input.instructions,
    reasoningEffort: input.reasoningEffort,
    desktopFrame: input.desktopFrame,
    disposableObservation: input.disposableObservation,
  })
}

type Response = {
  protocolVersion?: number
  agentInfo?: { name: string; version: string }
  agentCapabilities?: { loadSession?: boolean }
  sessionId?: string
  stopReason?: string
  usage?: { totalTokens?: number; inputTokens?: number; outputTokens?: number; cachedReadTokens?: number }
}

const tokenCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

// In this release ACP reports the new agent's aggregate since startup. The
// process is scoped to one prompt, even when session/load restores history.
// Missing provider telemetry can appear as zero, including cache reads.
export function reportedUsage(value: Response['usage']): Pick<HermesResult, 'usage' | 'breakdown'> {
  const { totalTokens: usage, inputTokens: input, outputTokens: output, cachedReadTokens: cacheRead } = value ?? {}
  if (!tokenCount(usage) || usage === 0) return {}
  if (!tokenCount(input) || !tokenCount(output) || input + output !== usage) return { usage }
  const cached = tokenCount(cacheRead) && cacheRead > 0 && cacheRead <= input
  return { usage, breakdown: { input, output, ...(cached && { cacheRead }) } }
}

type Frame = {
  jsonrpc: string
  method?: string
  id?: number
  error?: { data?: { details?: string; reason?: string } }
  result?: Response
  params?: {
    sessionId?: string
    update?: { sessionUpdate?: string; content?: { type?: string; text?: string } }
  }
}

// Hold back only a possible prefix of the provider key across deltas.
export function redactStream(secret: string, emit: (chunk: string) => void) {
  let pending = ''
  return (delta: string, final = false) => {
    pending += delta
    if (secret) pending = pending.replaceAll(secret, '[redacted]')
    let suffix = final ? 0 : Math.min(pending.length, secret.length - 1)
    while (suffix > 0 && !pending.endsWith(secret.slice(0, suffix))) suffix--
    const end = pending.length - Math.max(suffix, 0)
    if (end > 0) emit(pending.slice(0, end))
    pending = pending.slice(end)
  }
}

const maxLine = 4 * 1024 * 1024
const maxReply = 2 * 1024 * 1024

const reasons = new Map([
  ['credentials', 'The model provider rejected authorization. Reconnect the provider and try again.'],
  ['quota', 'The model provider has reached a usage limit. Check your quota before retrying.'],
  ['context', 'The conversation exceeds this model’s context. Start a shorter thread or choose a larger model.'],
  ['model', 'The provider could not find the selected model or endpoint. Check the model ID and server URL.'],
  ['connectivity', 'The provider connection failed. Check the model server and network before retrying.'],
  ['provider', 'Hermes could not complete the provider request. Check credentials, model, endpoint and quota.'],
])

// One child and one in-flight JSON-RPC request per turn. ACP notifications
// interleave with responses. No filesystem, shell or permission RPCs available.
export function promptAcp(
  input: HermesInput,
  env: NodeJS.ProcessEnv,
  cwd: string,
  model: ModelRoute,
  resume?: string,
) {
  const { signal, onEvent, checkout } = input
  signal.throwIfAborted()
  validateDesktopFrame(input)
  const isolated = input.desktopFrame !== undefined || input.disposableObservation === true
  if (isolated && resume) throw Error('An employee app observation requires a fresh private worker.')
  const child = spawn(hermesPython(checkout), ['-I', '-B', '-u', '-c', acpLauncher, checkout], {
    shell: false,
    cwd,
    env,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  return new Promise<HermesResult>((resolve, reject) => {
    let stage: 'ready' | 'initialize' | 'session/new' | 'session/load' | 'session/prompt' = 'ready'
    let id = 0
    let text = ''
    let sessionId = resume ?? ''
    let stdout = ''
    let ended = false
    let done: (() => void) | undefined
    let killTimer: NodeJS.Timeout | undefined
    const timeout = setTimeout(
      () => finish(new Error('Hermes timed out. Check the selected model connection.')),
      180_000,
    )

    function notify(method: string, params: object, requestId?: number) {
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params, id: requestId }) + '\n')
    }
    function request(method: Exclude<typeof stage, 'ready'>, params: object) {
      stage = method
      notify(method, params, ++id)
    }
    function finish(error?: Error, usage?: Response['usage']) {
      if (ended) return
      ended = true
      clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      done = () =>
        error ? reject(error) : resolve({ text, sessionId: isolated ? '' : sessionId, ...reportedUsage(usage) })
      if (error && stage === 'session/prompt' && child.stdin.writable) {
        notify('session/cancel', { sessionId })
      }
      child.stdin.end()
      // Hermes may be waiting in a provider SDK call. Bound teardown even when
      // the provider ignores cancellation, and settle only after process close.
      killTimer = setTimeout(() => child.kill('SIGKILL'), error ? 450 : 900)
    }
    function cancel() {
      finish(new DOMException('Hermes turn cancelled', 'AbortError'))
    }
    const redact = redactStream(model.apiKey, (delta) => {
      if (text.length + delta.length > maxReply) throw new Error('Hermes response exceeded the turn limit')
      text += delta
      // A provider may echo pieces of the request across multiple deltas.
      if (!isolated) input.onText(delta)
    })
    function handle(line: string) {
      if (stage === 'ready') {
        if (line !== 'runorgs-acp-ready') throw new Error('Unexpected output from Hermes before ACP readiness')
        request('initialize', {
          protocolVersion: 1,
          clientCapabilities: {},
          clientInfo: { name: 'runorgs', version: '0.1.0' },
        })
        return
      }
      const frame: Frame = JSON.parse(line)
      if (frame.jsonrpc !== '2.0') throw new Error('Malformed Hermes frame')
      if (frame.method) {
        if (frame.id !== undefined) throw new Error('Hermes requested an unavailable client capability')
        if (
          stage !== 'session/prompt' ||
          frame.method !== 'session/update' ||
          frame.params?.sessionId !== sessionId
        )
          return
        const update = frame.params.update
        if (update?.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text') {
          const delta = update.content.text
          if (typeof delta !== 'string') throw new Error('Invalid message chunk')
          redact(delta)
        }
        if (update?.sessionUpdate === 'tool_call' || update?.sessionUpdate === 'tool_call_update') {
          throw new Error('Hermes requested a disabled native tool')
        }
        // Never surface reasoning updates, old session/load messages, titles,
        // estimated context size, or arbitrary control data to the renderer.
        return
      }
      const result = frame.result
      if (frame.id !== id || frame.error || !result) {
        const message = reasons.get(frame.error?.data?.reason ?? '')
        if (message) throw new Error(message)
        const details = frame.error?.data?.details
        if (typeof details === 'string' && details.includes('below the minimum 64,000 required by Hermes')) {
          throw new Error(
            'Hermes requires a model with at least 64,000 tokens of context. Choose a larger-context model.',
          )
        }
        throw new Error(`Hermes ACP ${stage} failed. Verify the runtime, model and session.`)
      }
      if (stage === 'initialize') {
        if (
          result.protocolVersion !== 1 ||
          result.agentInfo?.name !== 'hermes-agent' ||
          result.agentInfo.version !== '0.17.0' ||
          !result.agentCapabilities?.loadSession
        ) {
          throw new Error('Incompatible Hermes ACP capabilities. Use the tested runtime.')
        }
        onEvent?.('initialized', 'Hermes 0.17.0 · ACP 1 · native tools disabled')
        request(resume ? 'session/load' : 'session/new', { cwd, mcpServers: [], sessionId: resume })
      } else if (stage === 'session/new' || stage === 'session/load') {
        if (stage === 'session/new') sessionId = result.sessionId ?? ''
        if (!/^[a-f0-9-]{36}$/.test(sessionId)) throw new Error('Invalid Hermes session ID')
        onEvent?.(
          resume ? 'resumed' : 'created',
          resume ? 'Loaded private Hermes session' : 'Opened private Hermes session',
        )
        // A slash-prefixed prompt is an ACP command in this release.
        request('session/prompt', {
          sessionId,
          prompt: [{ type: 'text', text: 'RunOrgs message:\n' + input.prompt }],
        })
      } else {
        if (result.stopReason !== 'end_turn') throw new Error('Hermes stopped before completing the turn')
        redact('', true)
        if (!text.trim()) throw new Error('Hermes returned an empty response')
        if (isolated) {
          const compact = text.replace(/\s/g, '')
          if (
            /data:image\//i.test(compact) ||
            (input.desktopFrame && compact.includes(input.desktopFrame.slice(0, 48))) ||
            /[A-Za-z0-9+/]{256}/.test(text)
          )
            throw Error('Hermes returned image data instead of an observation.')
          input.onText(text)
        }
        finish(undefined, result.usage)
      }
    }
    child.on('error', () => finish(new Error('Failed to launch the pinned Hermes Python runtime')))
    child.stdin.on('error', () => finish(new Error('Hermes closed its ACP input unexpectedly')))
    child.stdout.on('error', () => finish(new Error('Hermes closed its ACP output unexpectedly')))
    child.on('close', () => {
      if (!ended) finish(new Error(`Hermes exited during ${stage}. Check installation and model connectivity.`))
      clearTimeout(killTimer)
      done?.()
    })
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      if (ended) return
      stdout += chunk
      try {
        let end: number
        while (!ended && (end = stdout.indexOf('\n')) !== -1) {
          if (end > maxLine) throw new Error('Hermes ACP message too large')
          const line = stdout.slice(0, end).trim()
          stdout = stdout.slice(end + 1)
          if (line) handle(line)
        }
        if (stdout.length > maxLine) throw new Error('Hermes ACP message too large')
      } catch (e) {
        // JSON.parse errors may contain arbitrary snippets of untrusted output.
        finish(e instanceof Error && !(e instanceof SyntaxError) ? e : new Error('Invalid Hermes ACP event'))
      }
    })
    signal.addEventListener('abort', cancel, { once: true })
    if (signal.aborted) return cancel()
    // Private configuration uses the pipe, never argv, env, logs or a file.
    child.stdin.write(workerConfiguration(input, model) + '\n')
  })
}
