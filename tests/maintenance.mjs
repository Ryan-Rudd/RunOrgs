// Synthetic profile. The final checks replace the IPC handler in this
// disposable process to control response order. No model or update traffic.
import {_electron as electron} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const root=await mkdtemp(join(tmpdir(),'runorgs-maintenance-'))
let app,page
try {
  app=await electron.launch({args:['.'],env:{...process.env,RUNORGS_TEST_DIR:root}})
  page=await app.firstWindow()
  page.setDefaultTimeout(3800)
  const nav=(view,id)=>app.evaluate(({BrowserWindow},[view,id])=>BrowserWindow.getAllWindows()[0].webContents.send('nav',view,id),[view,id])
  const button=name=>page.getByRole('button',{name,exact:true})
  const click=name=>button(name).click()
  const call=(name,data={})=>page.evaluate(async ([name,data])=>{
    const {state}=await window.runorgs.call('state',{},null)
    return window.runorgs.call(name,data,state.org?.id??null)
  },[name,data])
  await page.getByRole('heading',{name:'Welcome to RunOrgs'}).waitFor()
  assert((await call('org.create',{name:'Maintenance test'})).ok)
  await call('preferences.save',{theme:'dark',comfortable:true,notifications:true})
  await nav('settings','updates')
  await click('Repair…')
  await page.getByText(/Development build/).waitFor()
  await click('Restore defaults…')
  await click('Cancel')
  assert.equal((await call('state')).state.org.settings.theme,'dark')
  await click('Restore defaults…')
  await click('Apply defaults')
  await page.getByText(/Display and alert defaults restored/).waitFor()
  const {state}=await call('state')
  assert.equal(state.org.settings.theme,'system')
  assert.equal(state.org.settings.notifications,false)
  await click('Preview diagnostics')
  await page.getByLabel('Diagnostics preview').waitFor()
  await nav('settings','updates')
  await click('Remove app…')
  await page.getByText(/runs from source/).waitFor()
  assert.equal(await button('Reveal app…').count(),0)
  assert.match((await call('file.revealApp',{path:'/not/an/app'})).error,/installed app/)
  assert.match((await call('file.revealApp')).error,/installed app/)
  await click('Back to install and updates')
  await button('Repair…').waitFor()
  await app.evaluate(({ipcMain},state)=>{
    const counts={}
    ipcMain.removeHandler('runorgs')
    ipcMain.handle('runorgs',async (_evt,cmd)=>{
      const n=counts[cmd]=(counts[cmd]||0)+1
      if(n===1)await new Promise(resolve=>{globalThis.finish=resolve})
      const values={
        'model.discover':{models:['model-'+n],hermes:true,ollama:true},
        'settings.checkHost':{platform:'darwin',arch:'host-'+n,checkedAt:new Date().toISOString(),diskAvailable:1024,companyBytes:24,memoryTotal:1000,memoryAvailable:20},
        'file.diagnostics':{preview:'Report '+n}
      }
      return {ok:true,value:values[cmd],state}
    })
  },state)
  for(const [view,id,label,expected] of [['connect',undefined,'model-1','model-2'],['settings','host','host-1','host-2'],['settings','diagnostics','Report 1','Report 2']]){
    await nav(view,id)
    await click('Stop waiting')
    await click('Reconnect')
    await page.getByText(expected,{exact:false}).last().waitFor({state:'attached'})
    await app.evaluate(()=>globalThis.finish())
    await page.waitForTimeout(120)
    const body=await page.locator('main').textContent()
    assert(body.includes(expected)&&!body.includes(label))
  }
  console.log('PASS maintenance, settings reset or cancel, diagnostics, development uninstall guard, late model/host/report results ignored after reconnect.')
} catch(error) {
  console.log(await page?.locator('body').innerText())
  throw error
} finally {
  await app?.close()
  await rm(root,{recursive:true,force:true})
}
