// Opt-in desktop proof for machines with OS keychain encryption. Run npm run
// build first. Uses a disposable profile and never invokes native secret reveal.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readdir, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { _electron } from '@playwright/test'
import { newOrg } from '../src/model.ts'

const profile = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-vault-')))
const env = { RUNORGS_DATA: profile, RUNORGS_HOME: join(profile, 'execution'), VITE_DEV_SERVER_URL: '' }
for (const key of [
  'PATH',
  'HOME',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'SystemRoot',
  'SHELL',
  'LANG',
  'LC_ALL',
  'DISPLAY',
  'WAYLAND_DISPLAY',
  'XDG_RUNTIME_DIR',
  'TMPDIR',
  'TEMP',
  'TMP',
]) {
  if (process.env[key]) env[key] = process.env[key]
}
const org = newOrg('Vault fixture')
org.settings = { execution: 'hermes', employeeDesktop: true }
org.employees.push({
  id: 'research',
  name: 'Mira',
  role: 'Research',
  status: 'Idle',
  profile: { desktopMode: 'automatic' },
})
org.vault.push({ id: 'test', type: 'Logins', name: 'Local fixture' })
org.page = 'Vault'
const password = randomUUID()
const replacement = randomUUID()
const ref = 'vault:' + org.id + ':test'
const item = { orgId: org.id, itemId: 'test' }
const list = { action: 'list', orgId: org.id, employeeId: 'research' }
let app, page

function clean(data) {
  for (const value of [password, replacement])
    assert.ok(!data.includes(value), 'Synthetic password escaped encrypted storage')
}
async function start() {
  app = await _electron.launch({ args: ['.'], env, timeout: 45000 })
  page = await app.firstWindow({ timeout: 45000 })
  page.setDefaultTimeout(12000)
  await page.waitForFunction(() => typeof window.desktop?.computerVault === 'function')
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(await realpath(dirname(info.path)), profile)
  assert.ok(info.secure, 'OS-backed credential encryption is unavailable on this machine.')
}
async function vault(data) {
  const result = await page.evaluate((request) => window.desktop.computerVault(request), data)
  clean(JSON.stringify(result))
  return result
}
async function store(value) {
  const result = await page.evaluate(([key, text]) => window.desktop.secret(key, text), [ref, value])
  assert.equal(result, 'secure')
}

try {
  await start()
  await page.getByRole('button', { name: 'Get started', exact: true }).waitFor()
  await page.evaluate(
    async (org) =>
      window.desktop.save({
        owner: { name: 'Test' },
        orgs: [org],
        active: org.id,
        tabs: [org.id],
        prefs: {},
        providers: [],
        environment: {},
        ready: true,
      }),
    org,
  )
  await store(password)
  await vault({ ...item, action: 'grant', employeeId: 'research', hours: 1 })
  assert.equal((await vault(list)).items.length, 1)
  await app.close()
  await start()
  assert.equal((await vault(list)).items.length, 1)
  await store(replacement)
  assert.equal((await vault(list)).items.length, 0)
  await vault({ ...item, action: 'grant', employeeId: null, hours: 24 })
  assert.equal((await vault(list)).items.length, 1)
  await vault({ ...item, action: 'revoke', employeeId: 'research' })
  assert.equal((await vault(list)).items.length, 0)
  const state = await vault({ ...item, action: 'inspect' })
  assert.deepEqual(
    state.history.map((e) => e.action),
    ['revoke', 'grant', 'grant'],
  )
  clean(JSON.stringify(await page.evaluate(() => window.desktop.load())))
  await app.close()
  app = undefined
  for (const file of await readdir(profile))
    if (file.startsWith('workspace.sqlite')) clean(await readFile(join(profile, file)))
  const files = await readdir(join(profile, 'credentials'))
  assert.ok(files.some((name) => name.endsWith('.enc.access')))
  for (const file of files) clean(await readFile(join(profile, 'credentials', file)))
  console.log(
    'PASS  OS-encrypted login and grant survived Electron restart. Rotation and revocation prevented reuse.',
  )
} finally {
  await app?.close().catch(() => {})
  await rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
