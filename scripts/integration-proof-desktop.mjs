// Run against a local npm run build. Exercises Electron IPC and runorgsd with a temporary
// workspace. The native dialog responder and GET transport are isolated fixture doubles.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { _electron, expect } from '@playwright/test'
import { newOrg } from '../src/model.ts'

const profile = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-int-')))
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
let app
try {
  app = await _electron.launch({ args: ['.'], env, timeout: 45000 })
  const page = await app.firstWindow({ timeout: 45000 })
  page.setDefaultTimeout(14000)
  const click = async (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).click()
  await page.waitForFunction(() => typeof window.desktop?.readIntegration === 'function')
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(await realpath(dirname(info.path)), profile)
  const org = newOrg('Fixture Company')
  org.page = 'Integrations'
  org.settings = { execution: 'hermes' }
  org.vault.push({ id: 'balance', name: 'Example ledger', type: 'API credentials', data: { service: 'Stripe' } })
  org.employees.push({ id: 'reader', name: 'Fixture analyst', role: 'Analyst', status: 'Idle' })
  const workspace = {
    ready: true,
    owner: { name: 'Fixture owner' },
    orgs: [org],
    active: org.id,
    tabs: [org.id],
    prefs: { background: false, closeBehavior: 'Quit' },
    providers: [],
    environment: {},
  }
  const simulate = async (consent) =>
    app.evaluate(({ dialog }, consent) => {
      dialog.showMessageBox = async (_window, opts) => {
        if (!opts.message.startsWith('Allow one read from ') || opts.cancelId !== 0 || opts.defaultId !== 0)
          throw Error('Unexpected confirmation UI')
        return { response: consent ? 1 : 0, checkboxChecked: false }
      }
      globalThis.fetch = async (url, options) => {
        if (options?.method !== 'GET' || options.redirect !== 'error') throw Error('Unexpected action')
        if (url === 'https://api.stripe.com/v1/balance' && options.headers.Authorization)
          return Response.json({
            object: 'balance',
            livemode: false,
            available: [{ amount: 320, currency: 'usd', ignored: 'private' }],
            pending: [],
          })
        if (url === 'https://api.github.com/repos/owner/repo' && !options.headers.Authorization)
          return Response.json({
            private: false,
            full_name: 'owner/repo',
            archived: false,
            open_issues_count: 3,
            updated_at: '2026-12-20T00:00:00Z',
          })
        throw Error('Fixture rejects other endpoints')
      }
    }, consent)
  await simulate(false)
  await page.evaluate((w) => window.desktop.save(w), workspace)
  await page.reload()
  await click('Owner tools')
  await click(/GitHub/)
  await page.getByLabel('Public owner/repository').fill('owner/repo')
  await click('Review read request')
  await expect(page.getByRole('alert')).toContainText('Read cancelled')
  await simulate(true)
  await click('Review read request')
  await expect(page.getByText(/Open issues and pull requests/)).toBeVisible()
  await click('Save to Company Drive')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const drive = async (request) =>
    page.evaluate(({ orgId, request }) => window.desktop.runtime('drive', { orgId, request }), {
      orgId: org.id,
      request,
    })
  const list = await drive({ action: 'list' })
  assert.equal(list.files.length, 1)
  const file = list.files[0]
  assert.deepEqual(file.grants, [])
  const saved = await drive({ action: 'read', id: file.id })
  assert.match(Buffer.from(saved.content, 'base64').toString(), /owner\/repo/)
  const req = { orgId: org.id, provider: 'Stripe', itemId: 'balance' }
  const read = async (input) => page.evaluate((request) => window.desktop.readIntegration(request), input)
  await assert.rejects(read({ ...req, orgId: 'foreign' }))
  if (info.secure) {
    const fakeKey = 'rk_test_' + randomUUID().replaceAll('-', '')
    const ref = 'vault:' + org.id + ':balance'
    assert.equal(await page.evaluate(([ref, key]) => window.desktop.secret(ref, key), [ref, fakeKey]), 'secure')
    assert.deepEqual(await read(req), {
      provider: 'Stripe',
      available: [{ amount: 320, currency: 'usd' }],
      pending: [],
    })
    assert(!JSON.stringify(await page.evaluate(() => window.desktop.load())).includes(fakeKey))
    await page.evaluate((ref) => window.desktop.secret(ref, null), ref)
    await assert.rejects(read(req))
    console.log('Synthetic OS-encrypted Vault key · scoped read and revocation passed with a simulated response.')
  } else console.log('Vault test skipped because OS encryption was unavailable.')
  console.log(
    'Electron UI · refused then accepted fixture consent, verified scoped IPC and private Drive readback via runorgsd.',
  )
} finally {
  await app?.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
}
