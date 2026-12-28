// Run against a current development build. The installed Hermes checkout, Electron,
// IPC, service and storage are real. A loopback fixture provides only model metadata.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { _electron, expect } from '@playwright/test'
import { newOrg } from '../src/model.ts'

const requested = process.env.RUNORGS_HERMES_CHECKOUT
if (!requested) throw Error('Set RUNORGS_HERMES_CHECKOUT to the verified local Hermes checkout.')
const checkout = await realpath(requested)
const shared = 'demo-default:1b'
const alternate = 'demo-internal:3b'
const compatible = 'local-assistant-mini'
const missing = 'unlisted-model:7b'
const custom = 'Custom OpenAI-compatible endpoint'
const errors = []
const requests = []
const catalog = createServer(async (request, response) => {
  const reply = (body, status = 200) => {
    response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    response.end(JSON.stringify(body))
  }
  try {
    assert.equal(request.socket.remoteAddress, '127.0.0.1')
    for (const header of ['authorization', 'cookie', 'x-api-key', 'x-goog-api-key'])
      assert(!request.headers[header])
    const route = request.method + ' ' + request.url
    requests.push(route)
    let body = ''
    for await (const chunk of request) {
      body += chunk
      assert(body.length < 1024)
    }
    if (route === 'POST /api/show') {
      const data = JSON.parse(body)
      assert.deepEqual(Object.keys(data), ['model'])
      assert([shared, alternate].includes(data.model))
      return reply({ capabilities: ['completion'] })
    }
    assert.equal(body, '')
    if (route === 'GET /api/tags') {
      return reply({
        models: [shared, alternate].map((name, i) => ({
          name,
          model: name,
          size: 1024,
          digest: String(i + 1).repeat(64),
          details: { format: 'gguf', family: 'test' },
        })),
      })
    }
    if (route === 'GET /v1/models')
      return reply({ object: 'list', data: [{ id: compatible }, { id: 'other-local-model' }] })
    throw Error('Unexpected route')
  } catch {
    errors.push('The catalog received an unexpected request, credential or payload.')
    reply({ error: 'Only public fixture metadata is available.' }, 400)
  }
})
const profile = await realpath(
  await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-models-')),
)
const env = {
  RUNORGS_DATA: profile,
  RUNORGS_HOME: join(profile, 'execution'),
  RUNORGS_HERMES_CHECKOUT: checkout,
  VITE_DEV_SERVER_URL: '',
}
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
function company(name) {
  const org = newOrg(name)
  org.settings = { execution: 'hermes' }
  org.page = 'Organization settings'
  org.employees = [{ id: 'lead', name: 'Fixture Lead', role: 'Manager', status: 'Idle' }]
  return org
}
const north = company('Copper Studio'),
  south = company('River Works')
const workspace = {
  ready: true,
  owner: { name: 'Fixture Owner' },
  orgs: [north, south],
  active: north.id,
  tabs: [north.id, south.id],
  prefs: { background: false, closeBehavior: 'Quit' },
  providers: [],
  environment: {},
}
let app, page, origin
const button = (name) => page.getByRole('button', { name, exact: true })
const form = () => page.locator('.ro-settings main .model-connection')
const press = (name) => form().getByRole('button', { name, exact: true }).click()
const field = (name) =>
  name === 'Provider' || name === 'Reasoning effort'
    ? form().getByRole('combobox', { name, exact: true })
    : form().getByLabel(name, { exact: true }).filter({ visible: true })
const rpc = (method, payload = {}) =>
  page.evaluate(([m, args]) => window.desktop.runtime(m, args), [method, payload])
const config = (org) => rpc('config', org ? { orgId: org.id } : {})
async function launch() {
  app = await _electron.launch({ args: ['.'], env, timeout: 45000 })
  page = await app.firstWindow({ timeout: 45000 })
  page.setDefaultTimeout(16000)
  page.on('pageerror', (e) => errors.push(e.name + ': ' + e.message))
  await page.route(/^https?:\/\//, (route) => {
    errors.push('Unexpected renderer network request.')
    return route.abort()
  })
  await page.waitForFunction(() => typeof window.desktop?.runtime === 'function')
  const info = await page.evaluate(() => window.desktop.info())
  assert.equal(info.packaged, false)
  assert.equal(await realpath(dirname(info.path)), profile)
  // The native responder is scoped to this exact ephemeral catalog. Reject all
  // other prompts, including remote hosts or messages without a safe default.
  await app.evaluate(({ dialog }, endpoint) => {
    dialog.showMessageBox = async (_win, options) => {
      const prompt = options?.message + '\n' + options?.detail
      const urls = prompt.match(/https?:\/\/[^\s]+/g) ?? []
      if (
        options?.cancelId !== 0 ||
        options.defaultId !== 0 ||
        options.buttons?.length !== 2 ||
        !urls.length ||
        !urls.every((url) =>
          [endpoint, endpoint + '/v1', endpoint + '/v1/models', endpoint + '/api/tags'].includes(url),
        ) ||
        !/connect|provider|catalog|models/i.test(prompt)
      )
        throw Error('Unexpected connection confirmation.')
      return { response: 1, checkboxChecked: false }
    }
  }, origin)
}
async function expectRoutes(provider, model, overridden) {
  await expect.poll(() => rpc('health'), { timeout: 30000 }).toMatchObject({ identities: 2, calls: 0 })
  const inherited = { ready: true, model: shared, provider: 'Ollama' }
  await expect
    .poll(() => config(north), { timeout: 30000 })
    .toMatchObject({ ready: true, provider, model, overridden })
  await expect.poll(() => config(south), { timeout: 30000 }).toMatchObject({ ...inherited, overridden: false })
  expect(await config()).toMatchObject(inherited)
}
async function openForm(org, activeModel) {
  await page.getByRole('tab', { name: org.name, exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Organization settings', exact: true })).toBeVisible()
  await page
    .locator('.ro-pref')
    .filter({ hasText: 'Provider and model' })
    .getByRole('button', { name: 'Change', exact: true })
    .click()
  await expect(form().getByRole('heading', { name: 'Company model', exact: true })).toBeVisible()
  await expect(form().locator('output')).toHaveText(activeModel, { timeout: 20000 })
  await expectStatus(activeModel)
}
async function expectStatus(model) {
  const status = form().locator('.rt-status-line')
  await expect(status).toContainText(model + ' · Ready')
  await expect(status).toContainText(model === shared ? 'Shared default' : 'Company override')
}
async function pick(provider, endpoint, model) {
  await field('Provider').selectOption(provider)
  await field('Endpoint').fill(endpoint)
  const before = requests.length
  await press('Load models')
  await field('Search models').fill(model)
  await press(model)
  await expect(form().locator('output')).toHaveText(model)
  expect(requests.slice(before)).toContain(provider === custom ? 'GET /v1/models' : 'GET /api/tags')
}
async function submit() {
  await expect(form().getByRole('button', { name: 'Verify and use model' })).toBeDisabled()
  await form()
    .getByRole('checkbox', { name: /Use this connection for Copper Studio only/i })
    .check()
  await press('Verify and use model')
}
async function back() {
  await button('Back').click()
  await expect(form()).toHaveCount(0)
}
try {
  catalog.listen(0, '127.0.0.1')
  await once(catalog, 'listening')
  origin = 'http://127.0.0.1:' + catalog.address().port
  await launch()
  await button('Get started').waitFor()
  await page.evaluate((w) => window.desktop.save(w), workspace)
  await app.close()
  await launch()
  await expect.poll(() => rpc('health'), { timeout: 30000 }).toMatchObject({ identities: 2, calls: 0 })
  const discovered = await rpc('discover')
  assert(discovered.ready, discovered.detail)
  assert.equal(await realpath(discovered.checkout), checkout)
  await rpc('configure', { provider: 'Ollama', model: shared, endpoint: origin })
  await expectRoutes('Ollama', shared, false)
  await openForm(north, shared)
  // Inspect the OpenAI route without entering a key or initiating any call.
  await field('Provider').selectOption('OpenAI')
  await expect(form().getByRole('button', { name: 'gpt-6.3-astra' })).toHaveCount(0)
  await expectRoutes('Ollama', shared, false)
  await pick('Ollama', origin, alternate)
  if (process.env.RUNORGS_MODEL_SCREENSHOT) await page.screenshot({ path: process.env.RUNORGS_MODEL_SCREENSHOT })
  await submit()
  await expectRoutes('Ollama', alternate, true)
  await expectStatus(alternate)
  await back()
  await openForm(south, shared)
  await expect(field('Provider')).toHaveValue('Ollama')
  await back()
  // Reopen the app before the provider switch to prove the override persisted.
  await app.close()
  await launch()
  await expectRoutes('Ollama', alternate, true)
  await openForm(north, alternate)
  await press('Load models')
  await field('Search models').fill(missing)
  await expect(form().getByText(/No matching models/)).toBeVisible()
  await expect(form().getByRole('button', { name: missing })).toHaveCount(0)
  await expectRoutes('Ollama', alternate, true)
  await expectStatus(alternate)
  await pick(custom, origin + '/v1', compatible)
  await submit()
  await expectRoutes(custom, compatible, true)
  await expectStatus(compatible)
  await back()
  await openForm(south, shared)
  await expect(field('Provider')).toHaveValue('Ollama')
  await back()
  await openForm(north, compatible)
  await expect(field('Provider')).toHaveValue(custom)
  const confirm = page.getByRole('dialog', { name: 'Use the shared default?' })
  await press('Use shared default')
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expectRoutes(custom, compatible, true)
  await press('Use shared default')
  await confirm.getByRole('button', { name: 'Confirm' }).click()
  await expectRoutes('Ollama', shared, false)
  await expect(form().locator('output')).toHaveText(shared)
  await expectStatus(shared)
  await back()
  await app.close()
  await launch()
  await expectRoutes('Ollama', shared, false)
  expect(await rpc('health')).toMatchObject({ identities: 2, calls: 0 })
  expect(errors).toEqual([])
  console.log(
    'PASS · Two live companies, shared default, company-only Ollama switch, cold restart, rejected missing model, custom loopback provider, cancelled and confirmed revert, restart and no inference calls.',
  )
} finally {
  try {
    await app?.close()
  } finally {
    catalog.closeAllConnections()
    if (catalog.listening) await new Promise((resolve) => catalog.close(resolve))
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
  }
}
