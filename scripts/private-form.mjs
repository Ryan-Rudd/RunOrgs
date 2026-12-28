// Local synthetic pages only. Every request is intercepted before network access.
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { privateForm } from '../electron/runtime/privateForm.ts'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const origin = 'https://login.example.invalid'
  const requests = []
  await page.route('**/*', (route) => {
    if (route.request().method() === 'POST') requests.push(route.request().postData())
    return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' })
  })
  await page.goto(origin)
  const form =
    '<form method="POST"><input name="user"><input name="secret" type="password"><button>Sign in</button></form>'
  const submit = () =>
    page.evaluate(
      (script) => new Function(script)('https://login.example.invalid', 'test-user', 'test-password'),
      privateForm,
    )
  for (const html of [
    form + form,
    form + '<input autocomplete="one-time-code">',
    form.replace('POST', 'GET'),
    form.replace('<form', '<form action="https://different.invalid"'),
    form.replace('Sign in', 'Register'),
  ]) {
    await page.setContent(html)
    assert.equal(await submit(), false)
    assert.equal(await page.locator('input').first().inputValue(), '')
  }
  for (const html of [
    form.replace('name="user"', 'name="user" value="different-user"'),
    form.replace('name="user"', `name="user" oninput="this.form.action='https://different.invalid/'"`),
    form.replace('name="user"', `name="user" oninput="this.form.target='_blank'"`),
    form.replace('name="user"', `name="user" oninput="this.form.elements.secret.type='text'"`),
  ]) {
    await page.setContent(html)
    assert.equal(await submit(), false)
    assert.equal(await page.locator('[name=secret]').inputValue(), '')
  }
  await page.goto('https://different.invalid/')
  await page.setContent(form)
  assert.equal(await submit(), false)
  assert.equal(requests.length, 0)
  await page.goto(origin)
  await page.setContent(form)
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST', { timeout: 5000 }), submit()])
  assert.deepEqual(requests, ['user=test-user&secret=test-password'])
  console.log('PASS synthetic form submission, origin binding and verification safeguards')
} finally {
  await browser.close()
}
