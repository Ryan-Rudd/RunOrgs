// Capture the native setup flow with disposable local data and no inference.
import { _electron, expect } from '@playwright/test'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'

const output = 'docs/media/setup'
await mkdir(output, { recursive: true })
for (const missing of [true, false]) {
  const profile = await realpath(
    await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-media-')),
  )
  const env = { RUNORGS_DATA: profile, RUNORGS_HOME: join(profile, 'execution'), VITE_DEV_SERVER_URL: '' }
  for (const key of [
    'PATH',
    'HOME',
    'USERPROFILE',
    'APPDATA',
    'LOCALAPPDATA',
    'SystemRoot',
    'LANG',
    'TMPDIR',
    'TMP',
    'TEMP',
    'DISPLAY',
    'WAYLAND_DISPLAY',
    'XDG_RUNTIME_DIR',
  ])
    if (process.env[key]) env[key] = process.env[key]
  if (missing) env.RUNORGS_HERMES_CHECKOUT = join(profile, 'missing')
  else if (process.env.RUNORGS_TEST_HERMES) env.RUNORGS_HERMES_CHECKOUT = process.env.RUNORGS_TEST_HERMES
  let app
  try {
    app = await _electron.launch({ args: ['.'], env })
    const p = await app.firstWindow()
    p.setDefaultTimeout(15000)
    await p.getByText('Get started', { exact: true }).waitFor()
    const info = await p.evaluate(() => window.desktop.info())
    expect(info.packaged).toBe(false)
    expect(await realpath(dirname(info.path))).toBe(profile)
    const button = (name) => p.getByRole('button', { name, exact: true })
    const size = async (w, h) =>
      app.evaluate(
        ({ BrowserWindow }, [width, height]) => BrowserWindow.getAllWindows()[0].setContentSize(width, height),
        [w, h],
      )
    const shot = async (name) => {
      await p.mouse.move(5, 60)
      await p.waitForTimeout(480)
      await p.screenshot({ path: join(output, name + '.png'), scale: 'css', animations: 'disabled' })
      console.log(name)
    }
    await size(1024, 780)
    await button('Get started').click()
    await p.getByLabel('Business name').fill('Boca Detail')
    await p
      .getByLabel('What do you want to do?')
      .fill(
        'I want to start a mobile detailing business for busy families in Boca Raton. I have a truck, $3,000 and weekends free. How do I get my first five customers?',
      )
    await p.getByRole('heading').first().click()
    if (missing) {
      await button('Download and install').waitFor()
      await shot('install')
      continue
    }
    await button('Create business').waitFor({ timeout: 65000 })
    await shot('business')
    await button('More options').click()
    await button('Back to quick setup').waitFor()
    await shot('options')
    await button('Back to quick setup').click()
    await size(1360, 900)
    await button('Create business').click()
    await p.getByText('Boca Detail', { exact: true }).first().waitFor()
    await p.getByText('Organization created.', { exact: true }).waitFor({ state: 'hidden' })
    await shot('plan')
    const ws = await p.evaluate(() => window.desktop.load())
    const lead = ws.orgs[0].employees[0]
    await p.getByText(lead.name, { exact: true }).first().click()
    await p.waitForTimeout(500)
    await button(lead.name + ' model · Choose model').click()
    await button('Ollama').click()
    await p.getByLabel('Endpoint', { exact: true }).fill('http://127.0.0.1:18756')
    await button('Load models').click()
    await button('qwen3:4b-instruct').click()
    await button('Verify and use model').click()
    await button(lead.name + ' model · qwen3:4b-instruct').waitFor()
    await p
      .getByRole('textbox', { name: 'Message', exact: true })
      .fill('Compare three local detailers and suggest a price for my first weekend package.')
    await shot('chat')
    await button(lead.name + ' model · qwen3:4b-instruct').click()
    await button('qwen2.5:1.5b').waitFor()
    await shot('model')
    await button('qwen2.5:1.5b').click()
    await button('Use model').click()
    await button(lead.name + ' model · qwen2.5:1.5b').waitFor()
    await expect(p.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue(/Compare three/)
    await button(lead.name + ' model · qwen2.5:1.5b').click()
    await button('Change provider').waitFor()
    await p.keyboard.press('Escape')
    await expect(button('Change provider')).toHaveCount(0)
  } finally {
    await app?.close()
    await rm(profile, { recursive: true, force: true, maxRetries: 4 })
  }
}
