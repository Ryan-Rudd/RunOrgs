// npm run build && node tests/inspection.mjs
import {_electron as electron} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'

const root=await mkdtemp(join(tmpdir(),'runorgs-review-'))
let app
try {
  app=await electron.launch({args:['.'],env:{...process.env,RUNORGS_TEST_DIR:root}})
  const page=await app.firstWindow()
  page.setDefaultTimeout(5000)
  await page.getByRole('heading',{name:'Welcome to RunOrgs'}).waitFor()
  await app.evaluate(({Tray})=>{
    const original=Tray.prototype.setContextMenu
    Tray.prototype.setContextMenu=function(menu){
      globalThis.currentTray=menu
      return original.call(this,menu)
    }
  })
  const call=async (name,data={},expected=true)=>{
    const reply=await page.evaluate(async ([name,data])=>{
      const {state}=await window.runorgs.call('state',{},null)
      return window.runorgs.call(name,data,state.org?.id??null)
    },[name,data])
    assert.equal(!!reply.ok,expected,reply.error)
    return reply.state?.org
  }
  const read=async label=>app.evaluate(async ({BrowserWindow},label)=>{
    const windows=BrowserWindow.getAllWindows().filter(w=>w.webContents.getURL().endsWith('/inspection/index.html'))
    for(const w of windows){
      const result=await w.webContents.executeJavaScript(`({
        text:document.body.innerText,heading:document.querySelector('h1').textContent,
        privileged:!!window.runorgs||!!window.require||!!window.process,
        interactive:document.querySelectorAll('script,a,button,input,iframe,img').length
      })`)
      if(result.heading.includes(label))return result
    }
    return null
  },label)
  const review=async (label,expected)=>{
    for(let n=0;n<60;n++){
      const value=await read(label)
      if(value?.text.includes(expected)){
        assert(!value.privileged && !value.interactive)
        assert.doesNotMatch(value.text,/Secret note|private\.example|recipient@|Don't send|E-22|<img/i)
        return value
      }
      await new Promise(resolve=>setTimeout(resolve,50))
    }
    assert.fail('Missing review '+label+' – '+expected+' / '+JSON.stringify(await read(label)))
  }
  const count=()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length)
  const live=await call('org.create',{name:'Local team'})
  await call('note.create',{text:'Secret note private.example'})
  await app.evaluate(({Menu})=>{
    const file=Menu.getApplicationMenu().items.find(item=>item.label==='File')
    file.submenu.items.find(item=>item.label==='New window').click()
  })
  await review('Company overview','Local team')
  const org=await call('sample.open')
  assert.equal(await count(),1)
  await call('file.inspect',{view:'quote',id:'missing'},false)
  const inspect=page.getByRole('button',{name:'Open in new window',exact:true})
  await page.getByRole('button',{name:/Five proposals/i}).first().click()
  await inspect.click()
  await review('Assignment','Bloom Dental')
  const q=org.quotes.find(q=>q.id==='Q-104')
  await page.getByRole('button',{name:/Bloom Dental/}).first().click()
  await inspect.click()
  await review('Q-104','$1,500.00')
  assert.equal(await count(),3)
  await app.evaluate(({Menu})=>{
    const menu=Menu.getApplicationMenu().getMenuItemById('inspect-task')
    if(!menu.enabled) throw Error('Assignment review is disabled.')
    menu.click()
  })
  await call('quote.save',{id:q.id,version:q.version,price:200000,body:q.body})
  await review('Q-104','Within policy')
  await review('Assignment','$2,000.00')
  await inspect.click()
  assert.equal(await count(),3)
  await call('org.switch',{id:live.id})
  assert.equal(await count(),1)
  assert.equal(await app.evaluate(({Menu})=>Menu.getApplicationMenu().getMenuItemById('inspect-task').enabled),false)
  const passphrase=randomUUID()
  await call('device.enable',{passphrase,confirm:passphrase})
  await app.evaluate(()=>globalThis.currentTray.items.find(item=>item.label==='New window').click())
  await review('Company overview','Local team')
  await call('device.lock')
  assert.equal(await count(),1)
  await call('file.inspect',{view:'company'},false)
  console.log('PASS read-only secondary windows in Electron. File menu, company scoping, task, proposal, price update, missing record denial, lock and renderer isolation.')
} finally {await app?.close();await rm(root,{recursive:true,force:true})}
