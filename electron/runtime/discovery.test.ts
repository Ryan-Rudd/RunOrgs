import { mkdtemp, rm, mkdir, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { discover, hermesPython, install, isolatedEnv, runRuntime } from './discovery'
import { codexCredential, codexEnvironment, oauth } from './auth'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'runorgs-runtime-'))
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

it('isolates HOME, config and temporary files and drops inherited credentials', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'fixture')
  vi.stubEnv('PYTHONPATH', '/personal/plugins')
  vi.stubEnv('HERMES_HOME', '/personal/hermes')
  vi.stubEnv('AWS_PROFILE', 'default')
  const env = isolatedEnv(root, join(root, 'profile'))
  expect(env.HOME).toEqual(root)
  expect(env.USERPROFILE).toEqual(root)
  expect(env.HERMES_HOME).toEqual(join(root, 'profile'))
  expect(env.CODEX_HOME).toEqual(join(root, '.codex'))
  expect(env.TMPDIR).toEqual(join(root, 'tmp'))
  for (const key of ['OPENAI_API_KEY', 'AWS_PROFILE', 'PYTHONPATH']) expect(env[key]).toBeUndefined()
})
it('refuses a project .env before executing code and removes temporary probes', async () => {
  const checkout = join(root, 'existing')
  await mkdir(join(checkout, '.git'), { recursive: true })
  await writeFile(join(checkout, 'uv.lock'), '')
  await writeFile(join(checkout, '.env'), 'unrelated private input')
  const result = await discover(root, checkout)
  expect(result.ready).toBe(false)
  expect(result.detail).toContain('.env')
  expect(JSON.stringify(result)).not.toContain('unrelated private input')
  expect(await readdir(join(root, 'runtimes'))).toEqual([])
})
it('aborts before any managed install and interrupts a running subprocess', async () => {
  const signal = AbortSignal.abort()
  await expect(install(root, signal, vi.fn())).rejects.toThrow()
  expect(await readdir(root)).toEqual([])
  const abort = new AbortController()
  const result = runRuntime(process.execPath, ['-e', 'setInterval(()=>{},1000)'], {
    env: isolatedEnv(root, join(root, 'profile')),
    cwd: root,
    signal: abort.signal,
  })
  abort.abort()
  await expect(result).rejects.toThrow('Cancelled.')
})

const checkout = process.env.RUNORGS_TEST_HERMES
it.skipIf(!checkout)(
  'validates the pinned CLI and resolves and removes a synthetic credential in a private profile',
  async () => {
    const result = await discover(root, checkout)
    expect(result).toMatchObject({
      ready: true,
      version: '0.17.0',
      acp: true,
      device: true,
      browserLogin: false,
      revision: '9259d1e5dacbaae8f6692d9e910c190e64f234a9',
    })
    expect(result.python).toMatch(/^3\.1[123]\./)
    expect((await oauth(root, result.checkout, 'status')).state).toEqual('disconnected')
    // An inert fixture with no refresh token. Never launch a login or submit a prompt.
    const fixture = `
from agent.credential_pool import AUTH_TYPE_OAUTH, SOURCE_MANUAL_DEVICE_CODE, PooledCredential, load_pool
provider = 'openai-codex'
load_pool(provider).add_entry(PooledCredential(
    provider=provider, id='test01', label='test', auth_type=AUTH_TYPE_OAUTH, priority=0,
    source=SOURCE_MANUAL_DEVICE_CODE, access_token='fixture-only'
))
`
    const env = codexEnvironment(root)
    const seeded = await runRuntime(hermesPython(result.checkout), ['-I', '-B', '-c', fixture], {
      cwd: env.HOME!,
      env,
    })
    expect(seeded.ok).toBe(true)
    const status = await oauth(root, result.checkout, 'status')
    expect(status.state).toBe('connected')
    expect(JSON.stringify(status)).not.toContain('fixture-only')
    expect(await codexCredential(root, result.checkout, new AbortController().signal)).toEqual({
      apiKey: 'fixture-only',
      baseUrl: 'https://chatgpt.com/backend-api/codex',
    })
    expect((await oauth(root, result.checkout, 'disconnect')).state).toBe('disconnected')
  },
  60_000,
)
