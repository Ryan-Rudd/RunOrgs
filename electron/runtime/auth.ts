import { responseJson } from '../discovery'
import { modelIdPattern, reasoningEfforts } from './types'
import { lstatSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { hermesPython, isolatedEnv, runRuntime, verifySource } from './discovery'

const provider = 'openai-codex'
const deviceUrl = 'https://auth.openai.com/codex/device'
const codexEndpoint = 'https://chatgpt.com/backend-api/codex'
const deviceLifetime = 15 * 60_000

type State =
  | 'starting'
  | 'waiting'
  | 'connected'
  | 'disconnected'
  | 'reauthentication-required'
  | 'rate-limited'
  | 'cancelled'
  | 'failed'
export type AuthStatus = { state: State; detail: string; url?: string; code?: string; expiresAt?: number }
type Attempt = { controller: AbortController; status: AuthStatus }
type Broker = { queue: Promise<void>; active?: Attempt; result?: AuthStatus }

const brokers = new Map<string, Broker>()
function broker(root: string) {
  const key = resolve(root)
  const state: Broker = brokers.get(key) ?? { queue: Promise.resolve() }
  brokers.set(key, state)
  return state
}

// RunOrgs operates one daemon per data root. Hermes also takes its own
// cross-process auth store lock. Never cache the resolved access token.
function serialize<T>(state: Broker, task: () => Promise<T>) {
  const pending = state.queue.then(task)
  state.queue = pending.then(
    () => {},
    () => {},
  )
  return pending
}

function message(state: State, detail: string): AuthStatus {
  return { state, detail }
}
const cancelled = () => message('cancelled', 'Sign-in cancelled.')
const failed = () =>
  message('failed', 'Unable to check the isolated Hermes connection. Verify the installation and try again.')
const disconnected = () =>
  message('disconnected', 'Connect an eligible account using the OpenAI device sign-in page.')
const renew = () =>
  message('reauthentication-required', 'Disconnect this connection, then sign in again with Hermes.')
const limited = () =>
  message('rate-limited', 'OpenAI has limited this connection. Wait for the provider to reset the limit.')

export const codexHome = (root: string) => join(root, 'codex', '.hermes')
export const codexEnvironment = (root: string) => isolatedEnv(join(root, 'codex'), codexHome(root))

async function context(root: string, checkout: string, signal?: AbortSignal) {
  const env = codexEnvironment(root),
    cwd = env.HOME!
  for (const path of [join(codexHome(root), 'auth.json'), join(codexHome(root), 'auth.lock')]) {
    const file = lstatSync(path, { throwIfNoEntry: false })
    if (file && (!file.isFile() || file.nlink > 1)) throw Error('Unsafe credential storage.')
  }
  for (const path of [join(codexHome(root), '.env'), env.CODEX_HOME!]) {
    if (lstatSync(path, { throwIfNoEntry: false }))
      throw Error('Unexpected external credentials in the isolated authentication directory.')
  }
  await verifySource(checkout, cwd, env, signal)
  return { cwd, env, signal, python: hermesPython(checkout) }
}

type Context = Awaited<ReturnType<typeof context>>

// The pinned Hermes API returns a token even from get_codex_auth_status.
// Filter inside its interpreter before anything crosses the private pipe.
// Only the worker broker's explicit resolve action may emit an access token.
// No direct auth.json parsing, token exchange or account selection in RunOrgs.
const probe = `
import contextlib,sys,json
def check():
    from hermes_cli.auth import get_codex_auth_status, read_credential_pool
    from hermes_cli.runtime_provider import resolve_runtime_provider
    provider = 'openai-codex'
    count = len(read_credential_pool(provider))
    if count > 1:
        return {'state':'multiple'}
    if sys.argv[1] == 'count':
        return {'state':'present' if count else 'disconnected'}
    status = get_codex_auth_status()
    if status.get('rate_limited'):
        return {'state':'rate-limited'}
    if not status.get('logged_in'):
        return {'state':'reauthentication-required' if count else 'disconnected'}
    if sys.argv[1] == 'refresh':
        # Device sign-in via "hermes auth add" uses the credential pool.
        # The singleton resolver's force_refresh skips pool-only accounts.
        if count:
            from agent.credential_pool import load_pool
            pool = load_pool(provider)
            if len(pool.entries()) != 1:
                return {'state':'multiple'}
            if not pool.select() or not pool.try_refresh_current():
                return {'state':'reauthentication-required'}
            auth = resolve_runtime_provider(requested=provider)
        else:
            from hermes_cli.auth import resolve_codex_runtime_credentials, AuthError
            try:
                auth = resolve_codex_runtime_credentials(force_refresh=True)
            except AuthError as exc:
                return {'state':'reauthentication-required' if getattr(exc,'relogin_required',False) else 'failed'}
        if auth.get('provider') != provider:
            return {'state':'failed'}
        return {'state':'connected','apiKey':auth.get('api_key'),'baseUrl':auth.get('base_url')}
    if sys.argv[1] == 'resolve':
        auth = resolve_runtime_provider(requested=provider)
        if auth.get('provider') != provider or auth.get('api_mode') != 'codex_responses':
            return {'state':'failed'}
        return {'state':'connected','apiKey':auth.get('api_key'),'baseUrl':auth.get('base_url')}
    return {'state':'connected'}
with contextlib.redirect_stdout(sys.stderr):
    result = check()
print(json.dumps(result))`

async function query(ctx: Context, action: 'status' | 'resolve' | 'refresh' | 'count') {
  ctx.signal?.throwIfAborted()
  const result = await runRuntime(ctx.python, ['-I', '-B', '-u', '-c', probe, action], { ...ctx, timeout: 45_000 })
  if (!result.ok) return { state: 'failed' }
  try {
    const parsed: unknown = JSON.parse(result.output)
    if (parsed && typeof parsed === 'object' && 'state' in parsed)
      return parsed as { state: string; apiKey?: string; baseUrl?: string }
  } catch {
    /* Never surface raw interpreter output. */
  }
  return { state: 'failed' }
}

function publicStatus(state: string): AuthStatus {
  switch (state) {
    case 'connected':
      return message('connected', 'Hermes reports an active OpenAI Codex connection.')
    case 'disconnected':
      return disconnected()
    case 'reauthentication-required':
      return renew()
    case 'rate-limited':
      return limited()
    case 'multiple':
      return message(
        'failed',
        'Multiple accounts detected. Select one account in the isolated Hermes runtime before continuing.',
      )
    default:
      return failed()
  }
}

export async function codexCredential(
  root: string,
  checkout: string,
  signal: AbortSignal,
  rejectedKey?: string,
): Promise<{ apiKey: string; baseUrl: string }> {
  const state = broker(root)
  if (state.active) throw Error('Finish signing in to OpenAI Codex before starting work.')
  return serialize(state, async () => {
    signal.throwIfAborted()
    const ctx = await context(root, checkout, signal)
    let result = await query(ctx, 'resolve')
    // A concurrent request may already have refreshed this account under the broker lock.
    if (rejectedKey && result.apiKey === rejectedKey && result.state === 'connected')
      result = await query(ctx, 'refresh')
    if (result.state !== 'connected') throw Error(publicStatus(result.state).detail)
    const { apiKey, baseUrl } = result
    if (
      typeof apiKey !== 'string' ||
      !apiKey ||
      /\s/.test(apiKey) ||
      (baseUrl !== codexEndpoint && baseUrl !== codexEndpoint + '/')
    ) {
      throw Error('Hermes could not resolve a valid OpenAI Codex connection.')
    }
    return { apiKey, baseUrl: codexEndpoint }
  })
}

// Match Hermes' Codex catalog request, without adding speculative or cached models.
export async function codexModels(
  root: string,
  checkout: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
  levels = new Map<string, string[]>(),
  imageModels = new Set<string>(),
) {
  const credential = await codexCredential(root, checkout, signal)
  const { baseUrl } = credential
  let { apiKey } = credential
  const load = () =>
    request(baseUrl + '/models?client_version=1.0.0', {
      headers: { Authorization: 'Bearer ' + apiKey, Accept: 'application/json' },
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    }).catch(() => {
      throw Error('Could not reach ChatGPT. Check your connection and refresh models.')
    })
  let response = await load()
  if (response.status === 401) {
    await response.body?.cancel().catch(() => {})
    apiKey = (await codexCredential(root, checkout, signal, apiKey)).apiKey
    response = await load()
  }
  if (response.status === 401) throw Error('ChatGPT sign-in expired. Reconnect ChatGPT under Shared default.')
  if (response.status === 429) throw Error(limited().detail)
  if (response.status === 403) throw Error('Could not load ChatGPT models. Check account permissions.')
  const data = await responseJson(response).catch(() => {
    throw Error('Could not load ChatGPT models. Try refreshing the list.')
  })
  if (!data || typeof data !== 'object' || !('models' in data) || !Array.isArray(data.models))
    throw Error('ChatGPT returned an invalid model list. Try again.')
  const choices = new Map<string, number>()
  imageModels.clear()
  for (const item of data.models) {
    if (typeof item?.slug !== 'string' || /^(hide|hidden)$/i.test(String(item.visibility).trim())) continue
    const id = item.slug.trim()
    if (id.length > 300 || !modelIdPattern.test(id) || id.includes(apiKey)) continue
    const image =
      Array.isArray(item.input_modalities) &&
      item.input_modalities.every((value: unknown) => typeof value === 'string') &&
      item.input_modalities.includes('image')
    if (choices.has(id)) {
      // Conflicting metadata must never upgrade an ambiguous route.
      if (!image) imageModels.delete(id)
      continue
    }
    if (image) imageModels.add(id)
    const supported = Array.isArray(item.supported_reasoning_levels) ? item.supported_reasoning_levels : []
    levels.set(
      id,
      reasoningEfforts.filter((level) =>
        supported.some(
          (entry: unknown) =>
            entry === level ||
            (typeof entry === 'object' && entry !== null && 'effort' in entry && entry.effort === level),
        ),
      ),
    )
    choices.set(id, typeof item.priority === 'number' ? item.priority : 10000)
  }
  return [...choices.keys()].sort((a, b) => choices.get(a)! - choices.get(b)!)
}

export function devicePrompt(output: string, now = Date.now()): AuthStatus | undefined {
  const text = output.replace(/\u001b\[[0-9;]*m/g, '').replaceAll('\r', '')
  const match = text.match(
    /^[ \t]*https:\/\/auth\.openai\.com\/codex\/device[ \t]*\n\s*2\.\s+Enter this code:\s*\n[ \t]*([A-Z0-9]{3,8}-[A-Z0-9]{3,8})[ \t]*\n/m,
  )
  if (!match) return
  return {
    state: 'waiting',
    url: deviceUrl,
    code: match[1],
    expiresAt: now + deviceLifetime,
    detail: 'Enter the one-time code on the OpenAI sign-in page. Return here when you finish.',
  }
}

function loginError(output: string): AuthStatus {
  if (/429|rate.limit/i.test(output)) return limited()
  if (/timed out|expired/i.test(output)) return message('failed', 'The sign-in code expired. Start a new sign-in.')
  if (/denied|forbidden|unauthori[sz]ed|403/i.test(output))
    return message('failed', 'OpenAI refused the request. Check whether your account allows device sign-in.')
  return message(
    'failed',
    'Hermes could not finish device sign-in. Check your connection and account eligibility.',
  )
}

const authArgs = ['-I', '-B', '-u', '-m', 'hermes_cli.main', 'auth']

async function login(root: string, checkout: string, attempt: Attempt) {
  const ctx = await context(root, checkout, attempt.controller.signal)
  const before = publicStatus((await query(ctx, 'status')).state)
  if (before.state !== 'disconnected') return before
  const login = await runRuntime(ctx.python, [...authArgs, 'add', provider, '--label', 'RunOrgs'], {
    ...ctx,
    timeout: deviceLifetime + 240_000,
    onOutput: (text) => {
      if (attempt.status.state === 'starting') {
        const status = devicePrompt(text)
        if (status) attempt.status = status
      }
    },
  })
  if (!login.ok) return loginError(login.output)
  const after = publicStatus((await query(ctx, 'status')).state)
  return after.state === 'disconnected' ? renew() : after
}

async function disconnect(ctx: Context) {
  const before = await query(ctx, 'count')
  if (before.state === 'present') {
    const removed = await runRuntime(ctx.python, [...authArgs, 'remove', provider, '1'], ctx)
    if (!removed.ok) return failed()
  } else if (before.state !== 'disconnected') return publicStatus(before.state)
  const after = await query(ctx, 'status')
  return after.state === 'disconnected'
    ? disconnected()
    : message('failed', 'Hermes still reports a credential. Check the isolated runtime before retrying.')
}

// Shutdown must not open an idle auth store, refresh credentials or initiate
// a provider check. Only an already running device flow needs interruption.
export async function cancelActiveLogin(root: string) {
  const state = brokers.get(resolve(root))
  if (!state?.active) return
  state.active.controller.abort()
  await state.queue
}

export async function oauth(
  root: string,
  checkout: string,
  action: 'start' | 'status' | 'cancel' | 'disconnect',
): Promise<AuthStatus> {
  const state = broker(root)
  if (action === 'cancel' || action === 'disconnect') {
    if (state.active) await cancelActiveLogin(root)
    state.result = undefined
    if (action === 'disconnect') {
      return serialize(state, async () => disconnect(await context(root, checkout))).catch(failed)
    }
    // Completion can race cancellation. Never report a saved connection as cancelled.
    return serialize(state, async () => {
      const status = publicStatus((await query(await context(root, checkout), 'status')).state)
      return status.state === 'disconnected' ? cancelled() : status
    }).catch(failed)
  }
  if (state.active) {
    const current = state.active.status
    if (current.expiresAt && current.expiresAt <= Date.now()) {
      state.active.controller.abort()
      return loginError('expired')
    }
    return { ...current }
  }
  if (action === 'start') {
    const attempt: Attempt = {
      status: message('starting', 'Checking for an existing connection in RunOrgs…'),
      controller: new AbortController(),
    }
    state.active = attempt
    state.result = undefined
    void serialize(state, async () => {
      try {
        state.result = await login(root, checkout, attempt)
      } catch {
        state.result = attempt.controller.signal.aborted ? cancelled() : failed()
      } finally {
        state.active = undefined
      }
    })
    return { ...attempt.status }
  }
  if (state.result) {
    const completed = state.result
    state.result = undefined
    return completed
  }
  return serialize(state, async () =>
    publicStatus((await query(await context(root, checkout), 'status')).state),
  ).catch(failed)
}
