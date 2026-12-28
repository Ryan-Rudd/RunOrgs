import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

export async function proof({ Ledger, TeamStore, serve }, assets) {
  const dir = mkdtempSync(join(tmpdir(), 'runorgs-guest-'))
  const file = join(dir, 'control.sqlite')
  const cli = (command, extra = [], input = '') =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          fileURLToPath(new URL('../../scripts/team.mjs', import.meta.url)),
          command,
          '--db',
          file,
          '--org',
          'co',
          '--project',
          'p',
          ...extra,
        ],
        { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] },
      ),
    )
  let db, browser, server
  try {
    db = new Ledger(file)
    db.sync({
      id: 'co',
      name: 'Synthetic',
      timezone: 'UTC',
      policies: [],
      autonomy: 'Delegated',
      settings: { execution: 'hermes' },
      employees: [{ id: 'analyst', name: 'Sam', role: 'Analyst', status: 'Idle' }],
    })
    db.set('enabled', ['co'])
    const write = (id, extra = {}) =>
      db.write(
        {
          id,
          taskId: id,
          orgId: 'co',
          projectId: 'p',
          title: 'Returns pilot results',
          employeeId: 'analyst',
          status: 'completed',
          work: { mode: 'analysis', batch: 'private-context', after: [] },
          conversationId: 'private-chat',
          text: 'private-owner-instructions',
          source: 'owner',
          route: 'private-model',
          priority: 0,
          created: Date.now(),
          due: Date.now(),
          attempt: 1,
          result: 'private-result',
          ...extra,
        },
        'Completed',
        'Synthetic report',
      )
    write('a', {
      result:
        'The trial reduced handling time by two minutes per return. At 40 returns a week, the team would save 80 minutes. Run the trial for one more week to confirm the result.',
    })
    write('unshared')
    write('other', { projectId: 'q' })
    write('draft', { status: 'waiting' })
    write('attachment', { artifact: { name: 'Private.txt', text: 'private' } })
    write('private', { knowledge: 'private' })
    assert.deepEqual(
      cli('reports')
        .map((x) => x.id)
        .sort(),
      ['a', 'unshared'],
    )
    const ref = cli('reports', ['--show']).find((r) => r.id === 'a').shareRef
    const invite = (role) =>
      cli('invite', ['--role', role, '--reports', ref, '--name', role === 'reviewer' ? 'Ada' : 'Cam'])
    const reviewer = invite('reviewer'),
      observer = invite('observer')
    const store = new TeamStore(db)
    server = await serve(store, assets, 0)
    const { origin } = server
    const post = (url, body, headers = {}) =>
      fetch(origin + url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
        body: JSON.stringify(body),
      })
    assert.equal((await post('/join', { code: reviewer.code }, { Origin: 'http://invalid.example' })).status, 403)
    assert.equal(
      (await post('/join', { code: reviewer.code }, { 'X-Forwarded-Host': 'invalid.example' })).status,
      403,
    )
    assert.equal((await post('/read', {})).status, 401)
    assert.equal((await post('/reply', { body: 'a'.repeat(8193) })).status, 413)
    assert.equal((await post('/join', { code: reviewer.code, role: 'owner' })).status, 400)
    assert.equal((await fetch(origin + '/files')).status, 404)
    browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', headless: true })
    async function visit(invite, width) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' })
      await context.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      )
      const page = await context.newPage()
      page.setDefaultTimeout(6000)
      const response = await page.goto(origin)
      assert.equal(response.headers()['cache-control'], 'no-store')
      assert.match(response.headers()['content-security-policy'], /frame-ancestors 'none'/)
      await page.locator('#code').fill(invite.code)
      await page.getByRole('button', { name: 'Open reports' }).click()
      await page.locator('#workspace').waitFor()
      assert.equal(await page.locator('article').count(), 1)
      const text = await page.locator('article').innerText()
      assert.match(text, /two minutes/)
      assert.doesNotMatch(text, /private/i)
      assert.equal(await page.locator('img').count(), 0)
      assert(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= window.innerWidth &&
            !localStorage.length &&
            !sessionStorage.length &&
            !document.cookie,
        ),
      )
      assert.equal(page.url(), origin + '/')
      return page
    }
    const review = await visit(reviewer, 390),
      read = await visit(observer, 1040)
    assert.equal((await post('/join', { code: reviewer.code })).status, 401)
    assert.equal(await read.locator('textarea').count(), 0)
    await review.getByLabel('Review note').fill('Add the sample size before publishing.')
    await review.getByLabel('Review outcome').selectOption('changes')
    await review.getByRole('button', { name: 'Post note' }).click()
    await review.getByText(/Saved\. Refresh/).waitFor()
    assert.equal(cli('history').notes[0].decision, 'changes')
    cli('reply', ['--report', 'a'], 'I will include the sample size.')
    await read.locator('#refresh').click()
    await read.getByText('I will include the sample size.').waitFor()
    await read.getByText('Add the sample size before publishing.').waitFor()
    if (process.env.RUNORGS_TEAM_CAPTURE === '1') {
      await review.locator('#refresh').click()
      await review.getByText('I will include the sample size.').waitFor()
      await review.screenshot({ path: 'qa/team-reviewer.png', fullPage: true })
      await read.screenshot({ path: 'qa/team-observer.png', fullPage: true })
    }
    store.ownerNote({ org: 'co', project: 'p' }, 'a', 'Keep <img src=x> inert.')
    await read.locator('#refresh').click()
    await read.getByText('Keep <img src=x> inert.').waitFor()
    assert.equal(await read.locator('img').count(), 0)
    cli('revoke', ['--member', reviewer.id])
    await review.locator('#refresh').click()
    await review.locator('#welcome').waitFor()
    assert.equal(await review.locator('article').count(), 0)
    write('a', { result: 'Changed report' })
    assert.throws(
      () => invite('observer'),
      (error) => error.stderr.includes('shareRef'),
    )
    await read.locator('#refresh').click()
    await read.getByText('No shared reports are currently available.').waitFor()
    await read.locator('#leave').click()
    await read.locator('#welcome').waitFor()
    await server.close()
    server = undefined
    db.close()
    db = undefined
    const history = cli('history')
    assert.equal(history.notes.length, 3)
    assert(history.audit.some((a) => a.action === 'Owner revoked access'))
    assert(history.audit.some((a) => a.action === 'Signed out'))
    assert(!JSON.stringify(history).includes(observer.code))
    return {
      fixture: 'Temporary synthetic ledger',
      browser: process.env.PW_CHANNEL || 'chrome',
      contexts: 2,
      widths: [390, 1040],
      reportsShared: 1,
      notesAfterRestart: history.notes.length,
      verified: [
        'role restrictions',
        'same-origin only',
        'invitation single use',
        'projection',
        'inert text',
        'owner reply',
        'revocation',
        'version change',
        'logout',
        'audit persistence',
      ],
    }
  } finally {
    await browser?.close()
    await server?.close()
    db?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}
