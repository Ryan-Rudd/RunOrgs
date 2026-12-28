// Opt-in native UI run. Use the development build, an isolated temporary
// workspace, and (optionally) a verified local Ollama model through Hermes.
import { _electron, expect } from '@playwright/test'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { loadCompany, brief } from './challenge-company.mjs'

const endpoint = process.env.RUNORGS_TEST_OLLAMA
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
if (endpoint && (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(endpoint) || !Number(new URL(endpoint).port)))
  throw Error('Use an explicit loopback Ollama origin.')
if (/(?:[-:]cloud\b|@|\/\/)/i.test(model)) throw Error('Choose a local model without a cloud suffix.')
const output = 'docs/media/business'
await mkdir(output, { recursive: true })
const profile = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-intel-')))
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
const { workspace, org } = await loadCompany(profile)
let app
const errors = []
try {
  app = await _electron.launch({ args: ['.'], env, timeout: 45000 })
  const p = await app.firstWindow({ timeout: 45000 })
  p.setDefaultTimeout(15000)
  p.on('pageerror', (error) => errors.push(error.name))
  await p.route(/^https?:\/\//, (route) => {
    errors.push('Unexpected renderer request')
    return route.abort()
  })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const field = (name) => p.getByLabel(name, { exact: true })
  const rpc = (method, payload = {}) =>
    p.evaluate(([m, data]) => window.desktop.runtime(m, data), [method, payload])
  const shot = async (name) => {
    await expect(p.locator('.ro-notice')).toHaveCount(0, { timeout: 8000 })
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: join(output, name + '.png'), animations: 'disabled', scale: 'css' })
  }
  await btn('Get started').waitFor()
  const info = await p.evaluate(() => window.desktop.info())
  expect(info.packaged).toBe(false)
  expect(await realpath(dirname(info.path))).toBe(profile)

  await btn('Get started').click()
  await btn('More options').click()
  await p.getByRole('button', { name: /^Start a new business/ }).click()
  await field('Business idea').fill(brief.idea)
  await btn('Continue').click()
  await expect(field('Target customer')).toHaveValue('independent dental offices')
  await field('Geographic market').fill(brief.market)
  await field('Customer problem').fill(brief.problem)
  await field('Proposed solution').fill(brief.solution)
  await btn('Continue').click()
  await expect(field('Starting capital')).toHaveValue('1000')
  await expect(field('Hours per day')).toHaveValue('1')
  await field('Desired outcome').fill(brief.goal)
  await p.getByRole('combobox', { name: /Risk tolerance/ }).selectOption('Low')
  await shot('interview')
  // Replace only this disposable profile with the reviewed, expanded founder fixture.
  await p.waitForTimeout(450)
  await p.evaluate((w) => window.desktop.save(w), workspace)
  await p.reload()
  await expect.poll(() => rpc('health'), { timeout: 20000 }).toMatchObject({ identities: 4, calls: 0 })
  const tab = (label) =>
    p.getByRole('navigation', { name: 'Business' }).getByRole('button', { name: label, exact: true })
  await tab('Founder').waitFor()
  await shot('founder')
  for (const label of ['Projects', 'Apps', 'Finance', 'Automation', 'Records', 'Today', 'Board']) {
    await tab(label).click()
    await expect(tab(label)).toHaveAttribute('aria-current', 'page')
    await p.waitForTimeout(300)
    const overflow = await p.evaluate(() => {
      const n = document.querySelector('.ro-page')
      return n.scrollWidth - n.clientWidth
    })
    expect(overflow, label).toBeLessThan(3)
    if (['Projects', 'Apps', 'Automation', 'Finance'].includes(label)) await shot(label.toLowerCase())
    if (label === 'Finance') {
      await btn('Explore example').click()
      await shot('diagnosis')
      await btn('Scenarios').click()
      await shot('scenarios')
      await btn('Outcomes').click()
      await expect(p.getByText('Fictional journal')).toHaveCount(0)
    }
    if (label === 'Projects') {
      const view = field('Project view')
      for (const choice of ['Board', 'Calendar', 'Dependencies', 'Deliverables', 'Activity', 'List']) {
        await view.selectOption(choice)
        if (choice === 'Board') {
          await p.locator('.biz-board input').first().check()
          await field('Set priority').selectOption('Normal')
          await expect(p.locator('.biz-board')).toContainText('Normal priority')
        }
        if (choice === 'Calendar') await btn('Next').click()
      }
      await btn('Assign task here').click()
      await expect(p.getByRole('combobox', { name: /Project or objective/ })).toHaveValue(org.objectives[0].id)
      await p.keyboard.press('Escape')
    }
  }
  await field('Decision & supporting facts').fill(
    'Should we test a $199 callback review pilot? We have five public leads, no customer interviews and one owner hour per day. No spending or outreach authorized.',
  )
  await p.locator('.biz-page aside input[type=checkbox]').nth(0).check()
  await p.locator('.biz-page aside input[type=checkbox]').nth(1).check()
  await shot('board')
  await btn('Review assignments').click()
  await btn('Authorize 3 assignments').waitFor()
  if (endpoint) {
    expect((await rpc('discover')).ready).toBe(true)
    expect(await rpc('configure', { provider: 'Ollama', model, endpoint })).toMatchObject({
      ready: true,
      provider: 'Ollama',
      model,
    })
    await btn('Authorize 3 assignments').click()
    await expect
      .poll(
        async () => {
          const s = await rpc('snapshot', { cursor: 0, session: '' })
          return s.jobs.map((j) => j.status).join(',')
        },
        { timeout: 270000, intervals: [1000] },
      )
      .toBe('completed,completed,completed')
    await expect(p.locator('.biz-page').getByText('completed', { exact: true })).toBeVisible()
    await tab('Projects').click()
    await expect(p.locator('.biz-page summary')).toHaveCount(3)
    await shot('reports')
    await btn('Add decision').click()
    await field('Decision rationale').fill(
      'Hold the offer until the practice manager confirms a measurable callback delay.',
    )
    await btn('Record decision').click()
    await expect(p.getByText(/Note · Hold the offer/)).toBeVisible()
    await p.waitForTimeout(450)
    await p.reload()
    await expect(p.getByText(/Note · Hold the offer/)).toBeVisible()
    await tab('Today').click()
    await shot('today')
  } else await btn('Cancel').click()
  await tab('Records').click()
  await field('Company question').fill('Which assumptions remain unverified?')
  await btn('Ask').click()
  await expect(p.locator('.company-ask .biz-item').first()).toBeVisible()
  await shot('ask')
  await p.locator('.company-ask .biz-item').first().click()
  await expect(p.getByRole('dialog')).toBeVisible()
  await p.keyboard.press('Escape')
  await btn('Clear').click()
  await field('Find records').fill('Validate demand')
  await expect(btn('Open source')).toBeVisible()
  await btn('Open source').click()
  await expect(p.getByRole('dialog')).toBeVisible()
  await p.keyboard.press('Escape')
  expect(errors).toEqual([])
  console.log(
    'Native interview, business views, board, records and source navigation passed. Live panel:',
    !!endpoint,
  )
} catch (e) {
  const w = app?.windows()[0]
  if (w) console.log((await w.locator('body').innerText()).slice(-750))
  throw e
} finally {
  await app?.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
}
