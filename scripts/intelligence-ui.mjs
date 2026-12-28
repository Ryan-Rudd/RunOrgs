// Opt-in native UI run. Use the development build, an isolated temporary
// workspace, and (optionally) a verified local Ollama model through Hermes.
import { _electron, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { newOrg } from '../src/model.ts'

const website = process.argv.includes('--website')
const revision = process.argv.includes('--revision')
const promptProfile = website ? 'compact' : 'reasoning'
const endpoint = process.env.RUNORGS_TEST_OLLAMA
const model = process.env.RUNORGS_TEST_MODEL || 'qwen3:4b-instruct'
if (endpoint && (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(endpoint) || !Number(new URL(endpoint).port)))
  throw Error('Use an explicit loopback Ollama origin.')
if (/(?:[-:]cloud\b|@|\/\/)/i.test(model)) throw Error('Choose a local model without a cloud suffix.')
const output = revision ? 'docs/media/judgment/native' : 'docs/media/intelligence'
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
const org = newOrg('Fieldwork Studio')
const employee = randomUUID(),
  conversation = randomUUID()
org.demo = false
org.timezone = 'UTC'
org.industry = 'Design services'
org.description = 'A studio for testing how small businesses communicate their first offer.'
org.objective = 'Validate demand for a short, practical positioning workshop.'
org.settings = { execution: 'hermes', spendingEnabled: false, workerLimit: 1 }
org.employees.push({
  id: employee,
  name: 'Casey Hill',
  role: 'Chief Executive Officer',
  status: 'Idle',
  schedule: 'On demand',
  permissions: { delegate: false, browse: false, communication: false, files: website, computer: false },
  profile: { responsibilities: 'Plan small tests and write concise recommendations for the owner.' },
})
org.conversations.push({ id: conversation, members: [employee], messages: [] })
org.chatId = conversation
org.lastEmployeeId = employee
const workspace = {
  ready: true,
  owner: { name: 'Studio Owner', timezone: 'UTC' },
  orgs: [org],
  active: org.id,
  tabs: [org.id],
  prefs: { closeBehavior: 'Quit', background: false, collapsed: false },
  environment: {},
  providers: [],
}

let app
const errors = []
try {
  app = await _electron.launch({ args: ['.'], env, timeout: 45000 })
  const p = await app.firstWindow({ timeout: 45000 })
  p.setDefaultTimeout(revision ? 30000 : 15000)
  p.on('pageerror', (error) => errors.push(error.name))
  await p.route(/^https?:\/\//, (route) => {
    errors.push('Unexpected renderer request')
    return route.abort()
  })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const field = (name) => p.getByLabel(name, { exact: true })
  const rpc = (method, payload = {}) =>
    p.evaluate(([m, data]) => window.desktop.runtime(m, data), [method, payload])
  const intel = (request) => rpc('intelligence', { organizationId: org.id, ...request })
  const shot = async (name) => {
    // Both paths run the same company setup. Keep one copy of those screens.
    if (revision && website && !name.startsWith('website-')) return
    await expect(p.locator('.ro-notice')).toHaveCount(0, { timeout: 8000 })
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: join(output, name + '.png'), animations: 'disabled', scale: 'css' })
  }
  await btn('Get started').waitFor()
  const info = await p.evaluate(() => window.desktop.info())
  expect(info.packaged).toBe(false)
  expect(await realpath(dirname(info.path))).toBe(profile)
  await p.evaluate((w) => window.desktop.save(w), workspace)
  await p.reload()
  await expect(field('Message')).toBeVisible()
  await expect.poll(() => rpc('health'), { timeout: 20000 }).toMatchObject({ identities: 1, calls: 0 })
  await btn('Intelligence').click()
  await btn('Intelligence settings').click()
  const depth = revision ? '3' : '2'
  await field('Execution quality').selectOption(depth)
  await expect(field('Execution quality')).toHaveValue(depth)
  if (revision) {
    for (const name of [
      'Retrieve professional examples',
      'Consider alternative approaches',
      'Check for generic responses',
    ]) {
      const control = p.getByRole('switch', { name, exact: true })
      await expect(control).toBeChecked()
      await control.click()
      await expect(control).not.toBeChecked()
      await control.click()
      await expect(control).toBeChecked()
    }
    await shot('capabilities')
    await expect(field('Prompt profile')).toHaveValue('automatic')
    await field('Prompt profile').selectOption(promptProfile)
    await expect(field('Prompt profile')).toHaveValue(promptProfile)
    await field('Prompt profile').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await shot(website ? 'website-profile' : 'profile')
  }
  if (!revision) await shot('settings')
  await p.getByText('Review criteria and weights', { exact: true }).click()
  await field('Validation and decision').fill('24')
  await field('Validation and decision').blur()
  await expect(btn('Reset all weights')).toBeVisible()
  if (revision) {
    await field('Validation and decision').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await shot('settings')
  }
  await btn('Reset all weights').click()
  await btn('Back').click()
  await btn('Preferences').click()
  await btn('New preference').click()
  const preference = 'Lead workshop recommendations with one measurable decision. Use short plain sentences.'
  await field('Title').fill('Workshop recommendations')
  await field('Statement').fill(preference)
  await btn('Save for review').click()
  await expect(btn('Approve')).toBeVisible()
  await shot('preference-review')
  await btn('Approve').click()
  await expect(p.locator('.intel-status')).toHaveText('Approved')
  await btn('Version history').click()
  await expect(p.getByText(/v1 · Pending/)).toBeVisible()
  await shot('preference-approved')
  await btn('Preferences').click()
  await btn('Experiments').click()
  await btn('New experiment').click()
  await field('Title').fill('A workshop for small business owners')
  await field('Hypothesis').fill('Founders will request a trial workshop after a short interview.')
  await field('Business objective').fill('Validate demand before developing a longer course.')
  await field('Proposed method').fill(
    'Interview ten business owners. Offer a trial only after they describe their current process.',
  )
  await field('Outcome metric').fill('Trial requests from the ten interviews')
  await field('Success threshold').fill('4')
  await field('Failure threshold').fill('1')
  await field('Duration in days').fill('14')
  await btn('Save for review').click()
  await btn('Approve').click()
  await expect(p.locator('.intel-status')).toHaveText('Approved')
  await shot('experiment-plan')
  await btn('Experiments').click()
  await btn('Company').click()
  if (revision) {
    await expect(btn('Add to Positioning')).toBeVisible()
    await expect(btn('Add to Brand preferences')).toBeVisible()
    await expect(p.getByText('A workshop for small business owners', { exact: true })).toBeVisible()
  }
  await shot('company')
  await btn('Library').click()
  await expect(p.locator('.intel-module summary').first()).toBeVisible()
  await p.locator('.intel-module summary').first().click()
  await shot('library')
  const first = p.locator('.intel-module input[type=checkbox]').first()
  await first.uncheck()
  await expect(first).not.toBeChecked()
  await first.check()
  if (revision) {
    await p.getByText('Prompt versions', { exact: true }).click()
    await expect(p.getByText(/No versions yet/)).toBeVisible()
    await expect(btn('Propose version')).toBeDisabled()
    await btn('Refresh versions').click()
    await expect(btn('Refresh versions')).toBeEnabled()
    expect(await intel({ action: 'optimization', operation: 'list' })).toMatchObject({
      versions: [],
      deficiencies: [],
    })
    await p.locator('.ro-page').evaluate((el) => (el.scrollTop = 0))
    await shot('prompt-versions')
    await p.getByText('Prompt versions', { exact: true }).click()
    const modules = await intel({ action: 'library' })
    const counts = {}
    for (const kind of ['case', 'industry', 'example', 'rubric']) {
      const records = modules.filter((item) => item.kind === kind)
      counts[kind] = records.length
      expect(records.length).toBeGreaterThan(0)
      await field('Module type').selectOption(kind)
      await expect(p.locator('.intel-module')).toHaveCount(records.length)
      const item = p.locator('.intel-module').first()
      await expect(item.locator('strong')).toHaveText(records[0].title)
      const enabled = item.getByRole('checkbox')
      if (kind === 'rubric') {
        await expect(enabled).toHaveCount(0)
        await expect(item.getByText('Read only', { exact: true })).toBeVisible()
      } else {
        await enabled.uncheck()
        await expect(enabled).not.toBeChecked()
        await enabled.check()
      }
      await field('Search library').fill(records[0].title)
      await item.locator('summary').click()
      await expect(item.getByText('Checks', { exact: true })).toBeVisible()
      await field('Search library').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await shot('library-' + kind)
      await field('Search library').fill('')
    }
    await field('Module type').selectOption('')
    console.log(
      'Native catalog, read-only rubric, optional module toggles and empty version history passed.',
      JSON.stringify(counts),
    )
  }
  await btn('Casey Hill options').click()
  await p.getByRole('menuitem', { name: 'View profile' }).click()
  await btn('Expertise').click()
  await p.getByText('Knowledge packs and playbooks', { exact: true }).click()
  await expect(p.getByRole('dialog').locator('.intel-module').first()).toBeVisible()
  await shot('employee-expertise')
  if (revision) {
    const dialog = p.getByRole('dialog')
    const filter = dialog.getByLabel('Module type')
    for (const kind of ['case', 'industry', 'example', 'rubric']) {
      await filter.selectOption(kind)
      await expect(dialog.locator('.intel-module').first()).toBeVisible()
      await expect(dialog.locator('.intel-module input[type=checkbox]')).toHaveCount(0)
    }
    await filter.selectOption('pack')
    const choose = dialog.locator('.intel-module input[type=checkbox]').first()
    await choose.check()
    await expect(choose).toBeChecked()
    await choose.uncheck()
  }
  await btn('Close').click()
  await p.reload()
  await btn('Preferences').click()
  await expect(p.locator('.intel-status')).toHaveText('Approved')
  const records = (await intel({ action: 'list' })).records
  expect(records.find((r) => r.kind === 'preference')).toMatchObject({
    status: 'approved',
    scope: 'company',
    text: preference,
  })
  expect(records.find((r) => r.kind === 'experiment')).toMatchObject({
    status: 'approved',
    experimentOutcome: 'planned',
  })
  const settings = (await p.evaluate(() => window.desktop.load())).orgs[0].settings
  expect(settings.intelligenceDepth).toBe(Number(depth))
  if (revision)
    expect(settings).toMatchObject({
      intelligenceProfile: promptProfile,
      intelligenceExamples: true,
      intelligenceSpecificity: true,
      intelligenceAlternatives: true,
      intelligenceDisabledModules: [],
    })
  console.log('Native settings, preference approval, persistence, experiment plan, library and expertise passed.')
  if (endpoint) {
    await p.locator('.ro-person').getByText('Casey Hill', { exact: true }).click()
    const probe = await rpc('discover')
    expect(probe.ready, probe.detail).toBe(true)
    expect(await rpc('configure', { provider: 'Ollama', model, endpoint })).toMatchObject({
      provider: 'Ollama',
      model,
      ready: true,
    })
    const prompt = website
      ? 'Build a professional website for my workshop business. Services: Positioning workshops, Offer reviews. Audience: Small business owners.'
      : 'Give one concise recommendation in this chat to test demand for a workshop for small business owners. Include a measurable threshold. Do not use tools or contact anyone.'
    await field('Message').fill(prompt)
    await btn('Send message').click()
    let job
    await expect
      .poll(
        async () => {
          job = (await rpc('snapshot', { cursor: 0, session: '' })).jobs.find((j) => j.text === prompt)
          if (website && job?.status === 'waiting') {
            const review = (await rpc('snapshot', { cursor: 0, session: '' })).reviews.find(
              (r) => r.taskId === job.id && r.status === 'Pending',
            )
            expect(review.data.kind).toBe('file')
            expect(review.title).toContain('index.html')
            await rpc('decision', {
              action: 'approve',
              orgId: org.id,
              id: review.id,
              version: review.data.version,
            })
            return 'approved'
          }
          if (['failed', 'waiting', 'blocked', 'cancelled'].includes(job?.status))
            throw Error('Local task ended in ' + job.status + ' ' + (job.error || ''))
          return job?.status
        },
        { timeout: revision ? 360000 : 255000, intervals: [200, 500, 1200] },
      )
      .toBe('completed')
    expect(job.orgId).toBe(org.id)
    if (website) expect(job.artifact?.name).toBe('index.html')
    else expect(job.result?.trim()).toBeTruthy()
    const details = await intel({ action: 'inspect', taskId: job.id })
    expect(details?.objective).toBeTruthy()
    expect(details?.prompt).toBeTruthy()
    expect(details?.specification).toBeTruthy()
    if (!website) expect(details.references).toContain(records.find((r) => r.kind === 'preference').id)
    expect(details.reviews?.length).toBeGreaterThan(0)
    if (!(await btn('Task details').isVisible())) await p.locator('.work-foot summary').last().click()
    await btn('Task details').click()
    await p.getByText('Assignment details', { exact: true }).click()
    await expect(p.getByText('View specification', { exact: true })).toBeVisible()
    if (revision) {
      const inspector = p.locator('.intel-assignment')
      const prefix = website ? 'website-' : 'assignment-'
      async function inspect(name, values, file) {
        const header = inspector.getByText(name, { exact: true })
        await header.click()
        const region = header.locator('..')
        for (const value of values) await expect(region).toContainText(value)
        await header.evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await shot(prefix + file)
        await header.click()
      }
      const judgment = [...(details.judgment ?? []), ...(details.alternatives ?? []), ...(details.examples ?? [])]
      console.log(
        'Live projection',
        JSON.stringify({
          profile: details.route?.[0],
          version: details.promptVersion,
          judgment: details.judgment?.length,
          alternatives: details.alternatives?.length,
          examples: details.examples?.length,
          quality: details.quality?.length,
          needsReview: !!job.needsReview,
          reviews: details.reviews.length,
          usage: job.usage,
        }),
      )
      expect(details.route?.[0]).toContain(promptProfile + ' · Owner preference')
      expect(details.promptVersion).toBeTruthy()
      expect(judgment.length).toBeGreaterThan(0)
      expect(details.quality?.length).toBeGreaterThan(0)
      if (website) {
        expect(details.judgment?.length).toBeGreaterThan(0)
        expect(details.alternatives?.length).toBeGreaterThan(0)
        // Positioning workshops are professional services, even with a saved workshop preference.
        expect(details.judgment.join(' ')).not.toMatch(/Workshop manual|identify the repair/i)
        expect(job.artifact.text).not.toContain('Start a work order')
      }
      await inspect('Approach and alternatives', judgment, 'judgment')
      await inspect('Quality review', details.quality, 'quality')
      await inspect('Model and prompt details', [...details.route, details.promptVersion], 'route')
    }
    if (website) {
      const download = btn('Download index.html')
      await expect(download).toBeVisible()
      await expect(p.locator('.intel-proof')).toHaveCount(3)
      await download.evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await shot('website-inspection')
      const path = join(profile, 'index.html')
      await app.evaluate(({ session }, dest) => {
        session.defaultSession.once('will-download', (_event, item) => item.setSavePath(dest))
      }, path)
      await download.click()
      await expect.poll(() => readFile(path, 'utf8').catch(() => ''), { timeout: 10000 }).toBe(job.artifact.text)
      console.log('Exact generated website saved through the native inspector.')
    } else {
      await expect(p.getByText('Workshop recommendations · Preference', { exact: true })).toBeVisible()
      await p.locator('.intel-assignment').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await shot('assignment')
      await p.getByText('View generated prompt', { exact: true }).click()
      await expect(p.locator('.intel-assignment pre').last()).toHaveText(details.prompt)
      await p.getByText('View generated prompt', { exact: true }).click()
      await field('Owner feedback').fill(
        'I prefer to include the decision deadline with workshop recommendations.',
      )
      await btn('Save feedback').click()
      await expect(p.getByText('Saved', { exact: true })).toBeVisible()
      await shot('feedback')
      expect((await intel({ action: 'inspect', taskId: job.id })).feedback?.length).toBeGreaterThan(0)
      expect((await intel({ action: 'list' })).records.find((r) => r.originJobId === job.id)).toMatchObject({
        kind: 'preference',
        scope: 'conversation',
        status: 'pending',
      })
      console.log(
        'Native Hermes assignment and owner feedback passed.',
        JSON.stringify({
          model,
          approvedPreferenceReferenced: true,
          reviews: details.reviews?.length,
          usage: job.usage,
        }),
      )
    }
  } else console.log('No local endpoint configured. Skipped local inference and task inspection.')
  expect(errors).toEqual([])
} finally {
  await app?.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
}
