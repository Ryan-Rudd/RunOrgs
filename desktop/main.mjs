import {Inspections} from './inspection.mjs'
import {shell} from 'electron'
import { Computers } from './computers.mjs'
import { shouldNotify } from './service/preferences.mjs'
import { app, BrowserWindow, dialog, ipcMain, safeStorage, session, Notification, powerMonitor } from 'electron'
import { existsSync,readFileSync,writeFileSync,mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { dirname,join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Service } from './service/service.mjs'
import { nativeCommand, installMenu, installTray } from './native.mjs'

const directory=dirname(fileURLToPath(import.meta.url))
const url=pathToFileURL(join(directory,'dist','index.html')).href
const testMode=!app.isPackaged&&process.env.RUNORGS_TEST_DIR
const root=testMode||join(app.getPath('appData'),'RunOrgs Workspace')
app.setName('RunOrgs')
mkdirSync(root,{recursive:true,mode:0o700})
app.setPath('userData',root)
let window,service,inspections,tray,quitting=false
function removeTray(){
  tray?.destroy()
  tray=undefined
}
function syncTray(state){
  try{tray?.update(state)}
  catch{
    removeTray()
    console.warn('System tray unavailable. Use the RunOrgs window menu.')
  }
}
function key(){
  const keyPath=join(root,'device.key')
  // Test instances have their own private temp profile. They never touch the owner's keychain.
  if(testMode){
    if(!existsSync(keyPath))writeFileSync(keyPath,randomBytes(32),{mode:0o600,flag:'wx'})
    return readFileSync(keyPath)
  }
  if(!safeStorage.isEncryptionAvailable()||(process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text'))throw Error('Unlock the operating system key store before launching RunOrgs.')
  if(!existsSync(keyPath)){
    if(existsSync(join(root,'workspaces.sqlite')))throw Error('The workspace key is missing. Recover the original key before proceeding.')
    writeFileSync(keyPath,safeStorage.encryptString(randomBytes(32).toString('base64')),{mode:0o600,flag:'wx'})
  }
  return Buffer.from(safeStorage.decryptString(readFileSync(keyPath)),'base64')
}
function activate(){
  if(!window || window.isDestroyed())return
  if(window.isMinimized())window.restore()
  window.show()
  window.focus()
}
let lastEvent
function changed(){
  if(!window || window.isDestroyed()||!service)return
  const state=service.snapshot()
  syncTray(state)
  inspections?.update(state)
  service.computers?.update(state)
  window.webContents.send('updated',state)
  const event=state.org?.events[0]
  if(event&&event.id!==lastEvent&&!state.org.sample&&shouldNotify(state.org,event)&&!window.isFocused()&&Notification.isSupported()){
    const company=state.org.id
    const n=new Notification({title:'RunOrgs',body:'An assignment has an update.',
      ...(process.platform==='darwin'?{actions:[{type:'button',text:'Snooze 1 hour'}]}:{})})
    n.on('click',()=>{
      activate()
      if(!service.session.locked&&service.store.current===company)window.webContents.send('nav','task',event.objectId)
    })
    n.on('action',(_,index)=>{
      if(index===0&&!quitting&&service&&!service.session.locked&&service.store.current===company)
        service.call('settings.snooze',{},company).catch(()=>{})
    })
    n.show()
  }
  lastEvent=event?.id
}
async function start(){
  mkdirSync(root,{recursive:true,mode:0o700})
  session.defaultSession.setPermissionRequestHandler((wc,perm,cb)=>cb(false))
  session.defaultSession.setPermissionCheckHandler(()=>false)
  window=new BrowserWindow({width:1400,height:920,minWidth:360,minHeight:530,show:false,title:'RunOrgs',
    backgroundColor:'#F7F7F4',webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,webviewTag:false,
      preload:join(directory,'preload.cjs')}})
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  window.webContents.on('will-navigate',e=>e.preventDefault())
  window.webContents.on('will-attach-webview',e=>e.preventDefault())
  const computers=new Computers(window,{
    testSite:!!testMode&&process.env.RUNORGS_LINUX_FIXTURE==='1',
    install:()=>shell.openExternal('https://www.docker.com/products/docker-desktop/')
  })
  service=new Service({root,key:key(),changed,computers,native:(name,data,callbacks)=>nativeCommand(name,data,{...callbacks,window,inspections})})
  inspections=new Inspections(window,()=>service.snapshot())
  powerMonitor.on('suspend',()=>{inspections?.close();service?.computers?.lock()})
  powerMonitor.on('lock-screen',()=>{
    inspections?.close()
    service?.computers?.lock()
    if(service?.session.enabled){service.session.lock();changed()}
  })
  ipcMain.handle('runorgs',async(event,name,data,id)=>{
    if(event.sender!==window.webContents||event.senderFrame!==window.webContents.mainFrame||event.senderFrame.url!==url||typeof name!=='string')return {error:'Unauthorized window.'}
    try{
      const epoch=service.session.epoch
      const value=await service.call(name,data,id??null)
      if(epoch!==service.session.epoch&&!['device.lock','settings.signOut'].includes(name))return {error:'The session changed. Try again.'}
      if(['computer.frame','computer.status','linux.frame','linux.status','linux.input','linux.selection'].includes(name))return {ok:true,value}
      return {ok:true,value,state:service.snapshot()}
    }catch(error){
      return {error:error.message?.slice(0,500)||'Unable to complete this request.'}
    }
  })
  if(process.platform==='darwin')window.on('close',e=>{if(!quitting){e.preventDefault();window.hide()}})
  window.on('hide',()=>service?.computers?.hide())
  window.on('closed',()=>{service?.computers?.lock();if(process.platform!=='darwin')app.quit()})
  installMenu(window, () => !service.session.locked,inspections)
  window.once('closed',removeTray)
  window.once('ready-to-show',activate)
  await window.loadURL(url)
  if (quitting || window.isDestroyed()) return
  try{
    tray=installTray(window,activate,id=>service.call('device.lock',{},id),inspections)
  }catch{
    console.warn('System tray unavailable. Use the RunOrgs window menu.')
  }
  syncTray(service.snapshot())
}
if(!app.requestSingleInstanceLock()){app.quit()}else{
  app.on('activate',activate)
  app.on('second-instance',activate)
  app.on('before-quit',event=>{
    const linux=service?.computers?.linux
    if(!quitting&&(linux?.sessions.size||linux?.readers.size)){
      // Give Firefox time to flush the owner profile. A hung engine cannot
      // force the app to stay open. The guest watchdog also runs on crashes.
      event.preventDefault()
      quitting=true
      const timeout=new Promise(resolve=>setTimeout(resolve,24000).unref())
      Promise.race([linux.lock(),timeout]).finally(()=>app.quit())
    }
    quitting=true
    inspections?.close()
    removeTray()
  })
  app.on('window-all-closed',()=>app.quit())
  app.on('will-quit',()=>service?.close())
  app.whenReady().then(start).catch(e=>{console.error(e);dialog.showErrorBox('RunOrgs could not start',e.message);app.quit()})
}
