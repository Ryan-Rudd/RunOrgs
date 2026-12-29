const { contextBridge,ipcRenderer }=require('electron')
function subscribe(channel,fn){
  const listener=(_, ...args)=>fn(...args)
  ipcRenderer.on(channel,listener)
  return ()=>ipcRenderer.off(channel,listener)
}
contextBridge.exposeInMainWorld('runorgs',{
  call:(name,data,orgId)=>ipcRenderer.invoke('runorgs',name,data,orgId),
  onUpdate:fn=>subscribe('updated',fn),
  onNavigate:fn=>subscribe('nav',fn),
  onFind:fn=>subscribe('view:find-command',fn),
  findInView:(action,text)=>ipcRenderer.invoke('view:find',action,text),
  syncSidebar:visible=>ipcRenderer.send('view:sidebar',visible),
  mac:process.platform==='darwin'
})
