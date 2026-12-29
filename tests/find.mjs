// npm run build && node tests/find.mjs
// Real Edit and File menus, isolated desktop profile, no model or network.
import {_electron as electron} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'

const root = await mkdtemp(join(tmpdir(),'runorgs-find-'))
const errors = []
let app
try {
  app = await electron.launch({args:['.'],env:{...process.env,RUNORGS_TEST_DIR:root}})
  const page = await app.firstWindow()
  page.on('pageerror',err=>errors.push(err.message))
  page.setDefaultTimeout(6000)
  const bar = page.getByRole('search',{name:'Find in view'})
  const input = bar.getByRole('textbox')
  const status = bar.getByRole('status')
  const menu = (label,name='Edit') => app.evaluate(({Menu},[name,label])=>{
    const group = Menu.getApplicationMenu().items.find(i=>i.label===name)
    const item = group.submenu.items.find(i=>i.label===label)
    if (!item?.accelerator) throw Error('No shortcut for '+label)
    item.click()
    return item.accelerator
  },[name,label])
  async function expectStatus(value) {
    try {
      await page.waitForFunction(value => document.querySelector('[role=search] [role=status]')?.textContent === value,value)
    } catch {
      throw Error('Expected find status '+value+', saw '+(await status.innerText()))
    }
  }
  await page.getByRole('heading',{name:'Welcome to RunOrgs'}).waitFor()
  const count = ((await page.locator('main').innerText()).match(/an/gi) || []).length
  assert(count >= 2)
  assert.equal(await menu('Find in view…'),'CmdOrCtrl+F')
  await input.waitFor()
  assert(await input.evaluate(el=>el===document.activeElement))
  // Leave a pause longer than the typeahead debounce after each short prefix.
  // Chromium's own short-query delay must not swallow the next keystroke.
  await input.pressSequentially('absent',{delay:160})
  await expectStatus('No matches')
  assert.equal(await input.inputValue(),'absent')
  assert(await input.evaluate(el=>el===document.activeElement))
  await input.fill('an')
  await expectStatus('1 of '+count)
  assert.equal(await menu('Find next'),process.platform==='darwin'?'Command+G':'F3')
  await expectStatus('2 of '+count)
  assert.equal(await menu('Find previous'),process.platform==='darwin'?'Command+Shift+G':'Shift+F3')
  await expectStatus('1 of '+count)
  await input.press('Shift+Enter')
  await expectStatus(count+' of '+count+' · Wrapped')
  await input.press('Enter')
  await expectStatus('1 of '+count+' · Wrapped')
  await input.fill('Workspace')
  await input.fill('Proposal')
  await expectStatus('1 of 1')
  await input.press('Escape')
  await bar.waitFor({state:'hidden'})
  await menu('Find in view…')
  assert.equal(await input.inputValue(),'')
  await menu('Clear find')
  await bar.waitFor({state:'hidden'})
  const malformed = await page.evaluate(()=>window.runorgs.findInView('start','x'.repeat(241)))
  assert.match(malformed.error,/240/)
  await page.getByRole('button',{name:'Try an example'}).click()
  await page.getByRole('button',{name:'Review pricing'}).waitFor()
  await menu('Find in view…')
  await input.fill('Bloom Dental')
  await page.getByRole('button',{name:'Team',exact:true}).click()
  await bar.waitFor({state:'hidden'})
  await menu('Lock now','File')
  await page.getByRole('button',{name:'Set a passphrase'}).click()
  const phrase = randomUUID()
  await page.getByLabel(/New passphrase/).fill(phrase)
  await page.getByLabel('Repeat passphrase').fill(phrase)
  await page.getByRole('button',{name:'Enable app lock'}).click()
  await page.getByRole('button',{name:'Lock now'}).waitFor()
  await menu('Find in view…')
  await input.fill('Lock now')
  await expectStatus('1 of 1')
  await menu('Lock now','File')
  await page.getByRole('heading',{name:'RunOrgs is locked'}).waitFor()
  await bar.waitFor({state:'hidden'})
  await menu('Find in view…')
  assert.match((await page.evaluate(()=>window.runorgs.findInView('start','Lock now'))).error,/Unlock/)
  assert.equal(await input.count(),0)
  await page.getByLabel('App passphrase').fill(phrase)
  await page.getByRole('button',{name:'Unlock'}).click()
  await page.getByRole('button',{name:'Review pricing'}).waitFor()
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(390,780))
  await menu('Find in view…')
  assert.equal(await input.inputValue(),'')
  await input.fill('absent-from-example-123')
  await expectStatus('No matches')
  assert(await bar.evaluate(el=>el.scrollWidth<=el.clientWidth))
  assert.deepEqual(errors,[])
  console.log('PASS find, next/previous, wrap, clear, route change, lock, unlock and narrow layout')
} finally {
  await app?.close()
  await rm(root,{recursive:true,force:true})
}
