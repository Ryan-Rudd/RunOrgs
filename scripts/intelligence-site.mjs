// Local acceptance proof. The business, authorized note and copy below are fixtures.
// This exercises the real generator, browser checks and downloads without a model or a web server.
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { chromium } from '@playwright/test'

const temp = await mkdtemp(join(tmpdir(), 'site-proof-'))
const destination = resolve('qa/intelligence-site')
await mkdir(destination, { recursive: true, mode: 0o700 })
const out = (name, content) => writeFile(join(destination, name), content, { mode: 0o600 })
const evidence = async (prefix, artifact) => {
  const { text, screenshots, ...meta } = artifact
  await out(prefix + 'index.html', text)
  await out(prefix + 'verification.json', JSON.stringify(meta, null, 2))
  for (const { name, content } of screenshots) await out(prefix + name, Buffer.from(content, 'base64'))
  console.log(prefix || 'original', meta.status, meta.checks, meta.revisions)
  if (meta.status !== 'verified') console.log(meta.limitations)
}
let browser
try {
  const outfile = join(temp, 'site.cjs')
  await build({
    entryPoints: ['electron/intelligence/site/index.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile,
  })
  const { deriveBrief, createSite, editButton } = createRequire(import.meta.url)(outfile)
  const signal = AbortSignal.timeout(100000)
  const brief = deriveBrief(
    'Build a professional website for my roofing business.',
    'Northline Roofing',
    JSON.stringify([
      {
        reference: 'catalog@1:company',
        excerpt:
          'Services: Roof repair, Roof replacement, Roof inspections\nService area: Lake County\nAudience: Homeowners\nObjective: Help a homeowner prepare a quote request',
      },
    ]),
  )
  assert.deepEqual(brief.services, ['Roof repair', 'Roof replacement', 'Roof inspections'])
  const original = await createSite(
    brief,
    JSON.stringify({
      action: 'site',
      headline: 'What does your roof need?',
      introduction:
        'Tell us where you’ve noticed a leak, a missing shingle or a change in your roofline. Start with what you can see from the ground.',
      questions: [
        'What have you noticed about your roof?',
        'When did you first see the problem?',
        'What kind of roof do you have?',
      ],
    }),
    signal,
  )
  await evidence('', original)
  const changed = await editButton({ ...original, screenshots: undefined }, 'Submit', 'Get a quote', signal)
  await evidence('edit-', changed)
  assert.equal(changed.version, 2)
  assert.equal(changed.previousDigest, original.digest)
  assert.equal(changed.text, original.text.replace('<span>Submit</span>', '<span>Get a quote</span>'))
  const feedback =
    'I hate how generic these websites look. Stop using giant headings, gradients and unnecessary cards.'
  const approvedFeedback = { ...changed.source.brief, preferences: [feedback] }
  const restyled = await createSite(approvedFeedback, JSON.stringify(changed.source.copy), signal)
  await evidence('preference-', restyled)
  assert.equal(restyled.status, 'verified')
  assert.match(restyled.text, /class="architectural compact flat"/)
  assert.match(restyled.text, /<span>Get a quote<\/span>/)
  assert.equal(restyled.source.compact, true)
  const future = await createSite(
    { ...approvedFeedback, button: undefined },
    JSON.stringify(original.source.copy),
    signal,
  )
  await evidence('future-', future)
  assert.match(future.text, /class="architectural compact flat"/)
  assert.equal(future.status, 'verified')
  assert.deepEqual(future.creativeReview.applied, restyled.creativeReview.applied)
  assert.equal(original.source.compact, false)
  const size = (site) => Number(site.creativeReview.observations[0].match(/Heading (\d+)/)[1])
  assert.ok(size(restyled) < size(original) && size(restyled) <= 46)
  assert.match(future.creativeReview.observations.join(' '), /0 gradients, 0 rounded panels/)
  const variants = [
    {
      prefix: 'single-',
      fields: deriveBrief('Build a professional website for my roofing business.', 'Gable & Field', ''),
      headline: 'Trusted roofing service',
      introduction: 'Hi there, I’m a homeowner looking to protect my roof.',
      question: 'What type of roof do you have?',
    },
    {
      prefix: 'editorial-',
      fields: {
        name: 'Elm & Berry',
        services: ['Wedding flowers', 'Seasonal arrangements'],
        preferences: ['Stop using so many cards and gradients. I prefer compact professional websites.'],
      },
      headline: 'What’s in bloom for your gathering?',
      introduction:
        'Choose an arrangement and tell us about the space, the occasion and the colors you have in mind.',
      question: 'Which colors would you like to include?',
    },
    {
      prefix: 'advisory-',
      fields: { name: 'Ellis & Lark', services: ['Tax planning', 'Accounting'], audience: 'Business owners' },
      headline: 'What changed in your business?',
      introduction:
        'Tell us which part of your books or planning you’d like to discuss. Keep financial records and account numbers out of your initial note.',
      question: 'Which business decision are you preparing for?',
    },
    {
      prefix: 'workshop-',
      fields: { name: 'Unit Garage', services: ['Automotive repair', 'Brake service', 'Engine diagnostics'] },
      headline: 'What did you notice on the road?',
      introduction: 'Choose the service that comes closest. Describe what changed and when you first noticed it.',
      question: 'What do you hear or feel when the issue happens?',
    },
    {
      prefix: 'studio-',
      fields: { name: 'Ink River', services: ['Print design', 'Brand identity'] },
      headline: 'Where will your design appear?',
      introduction:
        'Choose a starting point and tell us what the design needs to do, where it will appear and who should notice it.',
      question: 'Which formats do you need?',
    },
    {
      prefix: 'technical-',
      fields: { name: 'Datum', services: ['Software integration', 'Data migration'] },
      headline: 'Which systems need to work together?',
      introduction: 'Tell us what needs to move between systems, who uses it and how often it changes.',
      question: 'What would a successful handoff look like?',
    },
    {
      prefix: 'long-',
      fields: {
        name: 'High Ridge Construction',
        services: ['Building inspections', 'Construction planning'],
        market: 'Northern Foothills and the surrounding river valley communities',
      },
      headline: 'Preparing for construction, renovations or structural improvements to your property?',
      introduction:
        'Tell us what you are planning, from a change to your existing space to an entirely new building. Describe your current property, the improvements you have in mind, how much space you need and the practical constraints you want to consider as part of the design process.',
      question: 'Which constraints matter most?',
    },
  ]
  for (const { prefix, fields, headline, introduction, question } of variants) {
    const result = await createSite(
      fields,
      JSON.stringify({
        action: 'site',
        headline,
        introduction,
        questions:
          prefix === 'single-'
            ? [question, 'What are your main concerns?', 'What have you noticed recently?']
            : [question],
      }),
      signal,
    )
    await evidence(prefix, result)
    assert.equal(result.status, 'verified')
    assert.equal(result.creativeReview.alternatives.length, 2)
    assert.equal(result.creativeReview.observations.length, 4)
    if (['advisory-', 'workshop-', 'studio-'].includes(prefix))
      assert.ok(result.text.includes('class="' + prefix.slice(0, -1) + '"'))
    if (prefix === 'single-') {
      assert.equal(result.source.copy.headline, question)
      assert.doesNotMatch(result.text, /Hi there|Trusted roofing|<select /)
    }
    if (prefix === 'editorial-') assert.match(result.text, /class="editorial compact flat"/)
    if (prefix === 'technical-') assert.match(result.text, /class="technical"/)
    if (prefix === 'long-') assert.ok(result.source.compact && result.revisions.length)
  }
  const failures = []
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
  })
  for (const width of [320, 390, 768, 1280]) {
    const context = await browser.newContext({
      offline: true,
      acceptDownloads: true,
      viewport: { width, height: 850 },
      colorScheme: width === 768 ? 'dark' : 'light',
      reducedMotion: 'reduce',
    })
    const page = await context.newPage()
    page.setDefaultTimeout(3500)
    page.on('pageerror', (e) => failures.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') failures.push(m.text())
    })
    page.on('request', (request) => {
      if (/^https?:/i.test(request.url())) failures.push('Unexpected remote request')
    })
    await page.goto(pathToFileURL(join(destination, 'edit-index.html')).href)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Skip to content')
    if (width < 741) {
      await page.getByRole('button', { name: 'Menu' }).click()
      assert.equal(await page.getByRole('navigation').isVisible(), true)
      await page.keyboard.press('Escape')
      assert.equal(await page.getByRole('navigation').isVisible(), false)
      await page.getByRole('button', { name: 'Menu' }).click()
    }
    await page.getByRole('navigation').getByRole('link', { name: 'Services' }).click()
    await page.getByRole('link', { name: 'Roof replacement' }).click()
    assert.equal(await page.locator('#service').inputValue(), 'Roof replacement')
    const submit = page.getByRole('button', { name: 'Get a quote' })
    await submit.click()
    assert.equal(await page.locator('#summary').isVisible(), false)
    const message = 'Check visible bowing near the <b>porch</b>.'
    await page.getByLabel('Project details').fill(message)
    await submit.click()
    assert.equal(await page.locator('#draft b').count(), 0)
    const pending = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Save request as text' }).click()
    const download = await pending
    assert.equal(download.suggestedFilename(), 'request.txt')
    assert.equal(
      await readFile(await download.path(), 'utf8'),
      ['Northline Roofing', 'Roof replacement', message].join('\n\n'),
    )
    await page.getByLabel('Project details').fill('Revised request')
    assert.equal(await page.locator('#summary').isVisible(), false)
    await page.getByRole('link', { name: 'Back to top' }).click()
    if (width === 768) await page.screenshot({ path: join(destination, 'dark.jpg'), fullPage: true, quality: 80 })
    await context.close()
  }
  assert.deepEqual(failures, [])
  assert.equal(original.status, 'verified')
  assert.equal(original.screenshots.length, 3)
  assert.equal(changed.status, 'verified')
  console.log(
    'Passed local Chrome downloads, keyboard menu, no remote requests, validation and exact button diff.',
    destination,
  )
} finally {
  await browser?.close()
  await rm(temp, { force: true, recursive: true })
}
