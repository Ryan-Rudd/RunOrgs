const {ipcRenderer}=require('electron')
// One-way status updates in the isolated preload. No renderer APIs exposed.
ipcRenderer.on('inspection:sheet',(_event,data)=>{
  document.documentElement.dataset.theme=data.theme
  document.querySelector('#company').textContent=data.company
  document.querySelector('#mode').textContent=data.sample?'Offline example · Read only':'Read only'
  document.querySelector('h1').textContent=data.heading
  document.querySelector('dl').replaceChildren(...data.rows.map(([label,value])=>{
    const row=document.createElement('div')
    const key=document.createElement('dt')
    const detail=document.createElement('dd')
    key.textContent=label
    detail.textContent=value
    row.append(key,detail)
    return row
  }))
  document.querySelector('[role=status]').textContent='Updated '+new Date().toLocaleTimeString()
})
