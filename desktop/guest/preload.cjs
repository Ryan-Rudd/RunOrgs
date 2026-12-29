const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('desktop',{
  listen:fn=>ipcRenderer.on('desk-state',(_,data)=>fn(data)),
  release:fn=>ipcRenderer.on('desk-release',()=>fn()),
  action:(name,payload)=>ipcRenderer.invoke('desk-action',name,payload)
})
