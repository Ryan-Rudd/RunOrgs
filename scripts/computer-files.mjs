// Real Files acceptance using one disposable micro Linux computer. The test
// owner creates local LibreOffice fixtures. No model, provider or web calls.
import { _electron, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { acceptanceCompany } from './computer-acceptance-company.mjs'
import { identifyDesktop } from './computer-acceptance-observe.mjs'

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', timeout: 20_000 }).trim()
if (!docker('context', 'inspect', '--format', '{{.Endpoints.docker.Host}}').startsWith('unix://'))
  throw Error('Use the local Docker engine for this test.')
const capture = process.argv.includes('--screenshots')
const data = await realpath(await mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'ro-files-')))
const env = { RUNORGS_DATA: data, RUNORGS_HOME: join(data, 'execution') }
for (const key of [
  'HOME',
  'PATH',
  'USERPROFILE',
  'SYSTEMROOT',
  'APPDATA',
  'LOCALAPPDATA',
  'TMPDIR',
  'TEMP',
  'TMP',
  'LANG',
  'DISPLAY',
  'WAYLAND_DISPLAY',
  'XDG_RUNTIME_DIR',
]) {
  if (process.env[key]) env[key] = process.env[key]
}

const workspace = acceptanceCompany()
const org = workspace.orgs[0]
const james = org.employees.find((e) => e.id === 'james')
james.profile.desktopPreset = 'micro'
const errors = []
let app, page, container
const button = (name) => page.getByRole('button', { name, exact: true })
const runtime = (method, payload) =>
  page.evaluate(([method, input]) => window.desktop.runtime(method, input), [method, payload])
const computer = (op, options = {}) => runtime('computer', { orgId: org.id, employeeId: james.id, op, ...options })
const drive = (request, actor) => runtime('drive', { orgId: org.id, request, actor })
const files = () => page.locator('main input[type=file]')
async function evidence(name) {
  if (!capture) return
  await mkdir('qa', { recursive: true, mode: 0o700 })
  await page.mouse.move(1, 1)
  await page.locator('.ro-notice').waitFor({ state: 'hidden' })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'qa/computer-files-' + name + '.png', animations: 'disabled', scale: 'css' })
}
async function action(name, label) {
  await button('Actions for ' + name).click()
  await page.getByRole('menuitem', { name: label, exact: true }).click()
}
async function chooseJames() {
  await button('My Computer').click()
  await page.getByRole('combobox', { name: 'Employee', exact: true }).selectOption(james.id)
}
const workbook = 'Publication schedule.ods'
const letter = 'Editorial brief.odt'
const note = 'Style guide.md'
const content = Buffer.from('# Style guide\n\nWrite in plain English.\n')
function prepareDocuments(id) {
  const requests = [
    {
      op: 'spreadsheet',
      name: 'Documents/' + workbook,
      rows: [
        ['Publication', 'Editor', 'Department', 'Due', 'Status'],
        ['Field notes', 'James Foster', 'Research', 'Mar 4', 'In review'],
        ['Launch briefing', 'Sofia Bennett', 'Business Development', 'Mar 6', 'Drafting'],
        ['Quarterly letter', 'Eleanor Reed', 'Leadership', 'Mar 9', 'Scheduled'],
        ['Interview series', 'James Foster', 'Research', 'Mar 12', 'Confirmed'],
        ['Market update', 'Sofia Bennett', 'Business Development', 'Mar 15', 'Drafting'],
        ['Editors’ picks', 'Eleanor Reed', 'Leadership', 'Mar 18', 'Planned'],
      ],
    },
    {
      op: 'document',
      name: 'Documents/' + letter,
      text: 'Editorial brief\nConfirm each publication date with its editor before release.',
    },
  ]
  const result = execFileSync('docker', ['exec', '-i', id, 'python3', '/opt/runorgs/command.py'], {
    encoding: 'utf8',
    input: requests.map((q) => JSON.stringify(q) + '\n').join(''),
    timeout: 75_000,
  })
    .trim()
    .split('\n')
  expect(result).toHaveLength(2)
  for (const line of result) expect(JSON.parse(line).error).toBeUndefined()
}
try {
  app = await _electron.launch({ args: ['.'], env, timeout: 45_000 })
  page = await app.firstWindow()
  page.setDefaultTimeout(30_000)
  page.on('pageerror', (e) => errors.push(e.name))
  await page.route(/^https?:\/\//, (route) => {
    errors.push('Unexpected renderer network access')
    return route.abort()
  })
  await button('Get started').waitFor()
  const info = await page.evaluate(() => window.desktop.info())
  expect(info.packaged).toBe(false)
  expect(await realpath(dirname(info.path))).toBe(data)
  await page.evaluate((w) => window.desktop.save(w), workspace)
  await page.reload()
  await button('Files').click()
  await expect(button('Company Drive')).toBeVisible()
  const initial = (await computer('status')).status
  expect(initial.state).toBe('Unprovisioned')
  expect(initial.container).toMatch(/^runorgs-[a-f0-9]{32}$/)
  expect(docker('volume', 'ls', '-q', '--filter', 'name=' + initial.container)).toBe('')
  expect(docker('ps', '-aq', '--filter', 'name=^/' + initial.container + '$')).toBe('')
  container = initial.container
  await chooseJames()
  await button('Wake computer').click()
  await expect
    .poll(
      async () => {
        const { status } = await computer('status')
        if (status.error) throw Error(status.error)
        return status.running
      },
      { timeout: 60000 },
    )
    .toBe(true)
  const desktop = await identifyDesktop(container)
  console.log('Verified isolated Linux desktop.')
  expect(desktop).toMatchObject({ volume: container, memoryMiB: 1024, vCPU: 1, network: 'none' })
  prepareDocuments(desktop.id)
  await page.getByRole('button', { name: /^Documents/ }).click()
  await files().setInputFiles({ name: note, mimeType: 'text/markdown', buffer: content })
  await expect(button('Actions for ' + note)).toBeVisible()
  expect((await computer('read', { path: 'Documents/' + note })).content).toBe(content.toString('base64'))
  await evidence('documents')
  await page.getByRole('button', { name: /^Editorial brief/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Confirm each publication date')
  await evidence('writer')
  await button('Done').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: /^Publication schedule/ }).click()
  await expect(page.getByRole('gridcell', { name: 'A2 Field notes' })).toBeVisible()
  await evidence('calc')
  await button('Done').click()
  console.log('Verified both LibreOffice previews.')
  const original = (await computer('read', { path: 'Documents/' + workbook })).content
  await action(workbook, 'Copy to Company Drive')
  await expect.poll(async () => (await drive({ action: 'list' })).files.length).toBe(1)
  const [file] = (await drive({ action: 'list' })).files
  expect(file).toMatchObject({ name: workbook, grants: [] })
  expect((await drive({ action: 'read', id: file.id })).content).toBe(original)
  await button('Company Drive').click()
  await action(workbook, 'Share')
  await page.getByRole('dialog').getByRole('combobox', { name: 'Employee', exact: true }).selectOption('sofia')
  await button('Save access').click()
  await expect(button('Revoke access for Sofia Bennett')).toBeVisible()
  await evidence('sharing')
  await button('Done').click()
  console.log('Saved a private copy and granted read access.')
  expect((await drive({ action: 'read', id: file.id }, 'sofia')).content).toBe(original)
  expect((await drive({ action: 'list' }, james.id)).files).toEqual([])
  await button('Shared with Me').click()
  await page.getByRole('combobox', { name: 'Employee', exact: true }).selectOption('sofia')
  await button(workbook).click()
  await expect(page.getByRole('gridcell', { name: 'A2 Field notes' })).toBeVisible()
  const destination = join(data, 'download.ods')
  await app.evaluate(({ session }, path) => {
    session.defaultSession.once('will-download', (_e, item) => item.setSavePath(path))
  }, destination)
  await button('Download').click()
  await expect
    .poll(async () => (await readFile(destination, 'base64').catch(() => '')) === original, { timeout: 10000 })
    .toBe(true)
  await button('Done').click()
  await button('Company Drive').click()
  const filename = 'Handbook.txt'
  await files().setInputFiles({ name: filename, mimeType: 'text/plain', buffer: content })
  await action(filename, 'Copy to computer')
  await page.getByRole('combobox', { name: 'Employee computer', exact: true }).selectOption(james.id)
  await button('Copy to Documents').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const copy = () => computer('read', { path: 'Documents/' + filename })
  expect((await copy()).content).toBe(content.toString('base64'))
  await computer('stop')
  await chooseJames()
  await button('Wake computer').click()
  await expect.poll(async () => (await computer('status')).status.running, { timeout: 60000 }).toBe(true)
  expect((await copy()).content).toBe(content.toString('base64'))
  expect((await computer('read', { path: 'Documents/' + workbook })).content).toBe(original)
  expect(errors).toEqual([])
  console.log(
    'PASS  Electron Files, real Linux folders, Calc and Writer previews, original download, two-way transfer, employee access and cold restart.',
  )
} catch (error) {
  console.error(errors)
  if (capture && container && page && !page.isClosed()) {
    await page.screenshot({ path: 'qa/computer-files-error.png', scale: 'css' }).catch(() => {})
  }
  throw error
} finally {
  try {
    if (container) {
      await computer('forceStop')
      await computer('terminate', { confirm: james.name })
      expect(docker('volume', 'ls', '-q', '--filter', 'name=' + container)).toBe('')
    }
  } finally {
    await app?.close()
    await rm(data, { recursive: true, force: true, maxRetries: 4 })
  }
}
