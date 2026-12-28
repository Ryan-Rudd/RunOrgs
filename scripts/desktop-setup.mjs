// Opt-in desktop wizard smoke test. Supply a verified Hermes checkout and loopback
// Ollama endpoint. Catalog checks only, no generated messages or external logins.
import { _electron, expect } from '@playwright/test'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const endpoint = process.env.RUNORGS_TEST_OLLAMA
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
if (!endpoint || !/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(endpoint) || !Number(new URL(endpoint).port))
  throw Error('Set RUNORGS_TEST_OLLAMA to an explicit loopback Ollama origin.')
if (/(?:[-:]cloud\b|@|\/\/)/i.test(model)) throw Error('Choose a local model without a cloud suffix.')
const profile = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-setup-')))
const env = { RUNORGS_DATA: profile, RUNORGS_HOME: join(profile, 'execution'), VITE_DEV_SERVER_URL: '' }
if (process.env.RUNORGS_TEST_HERMES) env.RUNORGS_HERMES_CHECKOUT = process.env.RUNORGS_TEST_HERMES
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
const errors = []
try {
  app = await _electron.launch({ args: ['.'], env, timeout: 45_000 })
  const p = await app.firstWindow({ timeout: 45_000 })
  p.setDefaultTimeout(15000)
  p.on('pageerror', (error) => errors.push(error.name))
  await p.route(/^https?:\/\//, (route) => {
    errors.push('Unexpected renderer request')
    return route.abort()
  })
  await p.waitForFunction(() => typeof window.desktop?.runtime === 'function')
  const info = await p.evaluate(() => window.desktop.info())
  expect(info.packaged).toBe(false)
  expect(await realpath(dirname(info.path))).toBe(profile)

  const button = (name) => p.getByRole('button', { name, exact: true })
  const next = () => button('Continue').click()
  const input = (name) => p.getByLabel(name, { exact: true })
  const rpc = (method) => p.evaluate((name) => window.desktop.runtime(name, {}), method)
  await button('Get started').click()
  await button('More options').click()
  await p.getByRole('button', { name: /^Run locally/ }).click()
  await expect(p.getByText('Set up Hermes Agent', { exact: true })).toBeVisible()
  await expect(
    p
      .getByText(
        /Hermes CLI, ACP and provider authentication checks passed|No local Hermes checkout|Incompatible|imports failed|managed runtime and retry/i,
      )
      .first(),
  ).toBeVisible({ timeout: 65000 })
  await expect(button('Install managed copy')).toBeVisible()
  await next()
  await expect(p.getByRole('button', { name: /^This computer/ })).toHaveAttribute('aria-pressed', 'true')
  await next()
  await input('Full name').fill('Setup Owner')
  await next()
  await input('Company name').fill('Local Setup Lab')
  await input('Primary objective').fill('Evaluate the initial team structure.')
  await next()
  await expect(p.getByRole('button', { name: /^Founding team/ })).toBeVisible()
  await next()
  await next()
  await next()
  await button('Create organization').click()
  await expect(p.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible({ timeout: 30000 })
  const workspace = await p.evaluate(() => window.desktop.load())
  expect(workspace.orgs).toHaveLength(1)
  const org = workspace.orgs[0]
  expect(org).toMatchObject({ demo: false, settings: { execution: 'hermes' }, name: 'Local Setup Lab' })
  expect(org.employees.map((e) => e.role)).toEqual([
    'Chief Executive Officer',
    'Research Analyst',
    'Business Development Specialist',
  ])
  expect(org.employees.slice(1).every((e) => e.managerId === org.employees[0].id)).toBe(true)
  expect(org.conversations.find((c) => c.id === org.chatId)?.members).toEqual([org.employees[0].id])
  expect(org.conversations.flatMap((c) => c.messages)).toEqual([])
  expect(org.tasks).toEqual([])
  await expect
    .poll(() => rpc('health'), { timeout: 15000 })
    .toMatchObject({ identities: 3, workers: 0, queued: 0, calls: 0 })
  console.log('Fresh company, three live identities and empty CEO conversation passed.')
  await p.getByRole('button', { name: /model · Choose model/ }).click()
  await p.getByRole('combobox', { name: 'Provider' }).selectOption('Ollama')
  await input('Endpoint').fill(endpoint)
  await input('Employee model').fill(model)
  await p.getByRole('checkbox', { name: /Use this model for/ }).check()
  await button('Verify and use model').click()
  await expect(p.getByRole('button', { name: org.employees[0].name + ' model · ' + model })).toBeVisible({
    timeout: 60000,
  })
  expect(
    await p.evaluate(({ orgId, employeeId }) => window.desktop.runtime('config', { orgId, employeeId }), {
      orgId: org.id,
      employeeId: org.employees[0].id,
    }),
  ).toMatchObject({ provider: 'Ollama', model, ready: true })
  console.log('Employee Ollama catalog verification passed.')
  await button('Settings').click()
  await button('Infrastructure').click()
  await expect(p.getByText('Local service connected')).toBeVisible()
  await button('Limits and schedules').click()
  await input('Concurrent workers').fill('1')
  await input('Daily attempts').fill('25')
  await button('Save limits').click()
  await expect.poll(() => rpc('health')).toMatchObject({ maxWorkers: 1, dailyLimit: 25, calls: 0 })
  expect(errors).toEqual([])
  console.log('Infrastructure health and limits passed. No model requests issued.')
} finally {
  await app?.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
}
