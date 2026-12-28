// Run after npm run desktop. This isolated shell fixture exercises the actual
// native preload, IPC, protocol, SQLite and multi-window events without touching
// a developer's own workspace or invoking the OS keychain.
import { _electron } from '@playwright/test'
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'
import { build } from 'esbuild'

const dir = mkdtempSync(join(tmpdir(), 'runorgs-shell-'))
const target = (...parts) => join(dir, ...parts)
const profile = target('data')
const launch = () =>
  _electron.launch({
    args: [dir],
    env: { ...process.env, VITE_DEV_SERVER_URL: '', RUNORGS_DATA: profile },
    timeout: 15000,
  })
let app
try {
  cpSync('dist-electron', target('dist-electron'), { recursive: true })
  mkdirSync(target('dist'))
  mkdirSync(target('build'))
  cpSync('build/icon.png', target('build', 'icon.png'))
  writeFileSync(
    target('package.json'),
    JSON.stringify({ name: 'runorgs-check', version: '0.1.0', main: 'dist-electron/main.cjs' }),
  )
  writeFileSync(
    target('dist', 'index.html'),
    '<title>RunOrgs IPC test</title><body><script type="module" src="./check.js"></script></body>',
  )
  writeFileSync(target('dist', 'check.js'), 'document.body.textContent=window.desktop?.platform||"No bridge"')
  await build({
    entryPoints: ['src/simulation/demo.ts'],
    outfile: target('demo.mjs'),
    bundle: true,
    format: 'esm',
  })
  const { demo } = await import(pathToFileURL(target('demo.mjs')).href)
  app = await launch()
  const page = await app.firstWindow()
  await page.waitForLoadState('load')
  assert.equal(await page.locator('body').innerText(), process.platform)
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
  assert.equal(await page.evaluate(() => window.desktop.load()), null)
  const w = demo()
  await page.evaluate((data) => window.desktop.save(data), w)
  await page.evaluate(() =>
    window.desktop.subscribe((state) => {
      window.received = state
    }),
  )
  const next = app.waitForEvent('window', { timeout: 10000 })
  await page.evaluate(([org, id]) => window.desktop.detach(org, id), [w.orgs[0].id, w.orgs[0].computerId])
  const other = await next
  await other.waitForLoadState('load')
  assert.equal(await other.evaluate(async () => (await window.desktop.load()).orgs[0].name), w.orgs[0].name)
  await other.evaluate(() => window.desktop.patch([{ op: 'add', path: ['prefs', 'theme'], value: 'Light' }]))
  await page.waitForFunction(() => window.received?.prefs.theme === 'Light', null, { timeout: 5000 })
  const closed = other.waitForEvent('close', { timeout: 5000 })
  const removed = w.orgs.shift()
  w.prefs.theme = 'Light'
  w.tabs.shift()
  w.active = w.tabs[0]
  await page.evaluate((data) => window.desktop.save(data), w)
  await closed
  assert.ok(!(await page.evaluate(() => window.desktop.load())).orgs.some((o) => o.id === removed.id))
  await app.close()
  app = await launch()
  const reopened = await app.firstWindow()
  await reopened.waitForLoadState('load')
  const result = await reopened.evaluate(() => window.desktop.load())
  assert.equal(result.prefs.theme, 'Light')
  assert.deepEqual(
    result.orgs.map((o) => o.id),
    w.orgs.map((o) => o.id),
  )
  console.info('Electron IPC shell fixture passed. The production UI is exercised separately.')
} finally {
  await app?.close()
  rmSync(dir, { recursive: true, force: true })
}
