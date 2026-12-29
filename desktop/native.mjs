import {app, BrowserWindow, dialog, Menu, nativeImage, shell, Tray} from 'electron'
import {constants as fs} from 'node:fs'
import {open, unlink, link, lstat, realpath} from 'node:fs/promises'
import {randomUUID, createHash} from 'node:crypto'
import {basename, dirname, extname, isAbsolute, join} from 'node:path'
import {assertExportable, renderProposal} from './service/quote.mjs'
import {leadColumns, leadValue, selectionLimit} from './service/leadViews.mjs'
import {journalRows} from './service/moduleTools.mjs'
import {backupLimit, checkPassphrase, createBackup, exportData, restoreBackup, verifyBackup} from './backup.mjs'

const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const fileTypes = {
  csv:'CSV spreadsheet', pdf:'PDF document', runorgs:'Encrypted RunOrgs backup', json:'JSON data', txt:'Plain text'
}
const fileOptions = (title,ext) => ({title,filters:[{name:fileTypes[ext],extensions:[ext]}]})
const safeName = value => String(value).replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,100).replace(/^[. ]+|[. ]+$/g,'')

// No IPC operation accepts a caller-provided path. The only path reused
// without a picker is a verified local PDF receipt, never an imported one.
function validatePath(file,ext) {
  if (!isAbsolute(file) || extname(file).toLowerCase() !== '.'+ext || /^[\\/]{2}/.test(file)) {
    throw new Error('Choose a local .' + ext + ' file.')
  }
}
async function pick(window,title,ext) {
  const options = Array.isArray(ext) ? {title,filters:[{name:'Text, Markdown or CSV',extensions:ext}]} : fileOptions(title,ext)
  const {canceled,filePaths} = await dialog.showOpenDialog(window,{...options,properties:['openFile','noResolveAliases']})
  if (canceled || !filePaths[0]) return null
  const actual = extname(filePaths[0]).slice(1).toLowerCase()
  if (Array.isArray(ext) && !ext.includes(actual)) throw new Error('Choose a .txt, .md or .csv file.')
  validatePath(filePaths[0],Array.isArray(ext) ? actual : ext)
  return filePaths[0]
}

async function readBounded(file,limit) {
  const original = await lstat(file)
  if (!original.isFile()) throw new Error('Choose a regular file directly, without a link or shortcut.')
  const handle = await open(file,fs.O_RDONLY | (fs.O_NOFOLLOW || 0) | (fs.O_NONBLOCK || 0))
  try {
    const stat = await handle.stat()
    if (!stat.isFile() || stat.ino !== original.ino || stat.dev !== original.dev) throw new Error('The file changed while opening. Choose it again.')
    const cap = limit < 1048576 ? (limit / 1024) + ' KiB' : (limit / 1048576) + ' MiB'
    if (stat.size > limit) throw new Error('Choose a regular file no larger than ' + cap + '.')
    const bytes = Buffer.alloc(stat.size + 1)
    let total = 0
    while (total < bytes.length) {
      const {bytesRead} = await handle.read(bytes,total,bytes.length-total,total)
      if (!bytesRead) break
      total += bytesRead
    }
    if (total !== stat.size) throw new Error('The file changed while opening. Choose it again.')
    return bytes.subarray(0,total)
  } finally { await handle.close() }
}

async function save(window,title,name,ext,make,guard) {
  const {canceled,filePath} = await dialog.showSaveDialog(window,{
    ...fileOptions(title,ext),defaultPath:join(app.getPath('documents'),safeName(name)+'.'+ext)
  })
  if (canceled || !filePath) return null
  const path = extname(filePath) ? filePath : filePath+'.'+ext
  validatePath(path,ext)
  guard()
  const bytes = await make()
  guard()
  // Publish the complete file atomically, never overwrite another document.
  const staged = join(dirname(path),'.runorgs-'+randomUUID()+'.tmp')
  const handle = await open(staged,'wx',0o600)
  try {
    try {
      await handle.writeFile(bytes)
      await handle.sync()
    } finally { await handle.close() }
    guard()
    await link(staged,path)
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('That filename is taken. Save a new copy under a different name.')
    throw error
  } finally { await unlink(staged).catch(() => {}) }
  return {path}
}

// Quote every cell, including multiline data. Prefix text that a spreadsheet
// might read as a formula, even after compatibility or whitespace folding.
function csvCell(value) {
  if (value != null && typeof value !== 'string') throw new Error('Check the selected spreadsheet values.')
  let cell = (value ?? '').replace(/\0/g,'')
  if (/^[\s\p{Cc}\p{Cf}]*[=+@-]/u.test(cell.normalize('NFKC')) || /^[\t\r\n]/.test(cell)) cell = "'" + cell
  return '"' + cell.replace(/"/g,'""') + '"'
}

function csvErrors(rows) {
  if (!Array.isArray(rows) || rows.length > 10000) throw new Error('Check the rejected rows before saving.')
  const lines = rows.map(entry => {
    if (!Number.isSafeInteger(entry?.row) || entry.row < 1 || typeof entry.reason !== 'string') throw new Error('Check the row numbers and errors.')
    const reason = entry.reason.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,1000)
    return entry.row + ',' + csvCell(reason)
  })
  return ['row,reason',...lines,''].join('\r\n')
}

function leadRows(org,{ids,columns,versions}) {
  if (!Array.isArray(columns) || !columns.length || columns.length > Object.keys(leadColumns).length ||
      new Set(columns).size !== columns.length ||
      !columns.every(key=>typeof key === 'string' && Object.hasOwn(leadColumns,key))) {
    throw new Error('Review which lead columns to include.')
  }
  if (!Array.isArray(ids) || !ids.length || ids.length > selectionLimit || ids.length > org.leads.length || new Set(ids).size !== ids.length ||
      !versions || typeof versions !== 'object' || Array.isArray(versions)) {
    throw new Error('Review the selected leads before exporting.')
  }
  const byId = new Map(org.leads.map(row=>[row.id,row]))
  const money = key => key === 'cost' || key === 'price'
  const rows = [columns.map(key=>leadColumns[key]+(money(key)?' (USD)':''))]
  for (const id of ids) {
    const lead = byId.get(id)
    if (typeof id !== 'string' || !lead || lead.archived || !Object.hasOwn(versions,id) ||
        !Number.isSafeInteger(versions[id]) || versions[id] !== lead.version) {
      throw new Error('A selected lead changed. Review the list before exporting.')
    }
    rows.push(columns.map(key=>{
      const value = leadValue(lead,key)
      if (!money(key) || value == null) return value
      if (!Number.isSafeInteger(value) || value < 0 || (lead.currency && lead.currency !== 'USD')) {
        throw new Error('Review the USD amount before exporting.')
      }
      return Math.floor(value/100)+'.'+String(value%100).padStart(2,'0')
    }))
  }
  return rows
}

function csvTable(org,data) {
  // The renderer selects records and columns. It cannot provide file content
  // or arbitrary field paths, even if the UI changes while the picker is open.
  if (!org) throw new Error('Open the company before exporting.')
  let rows
  if (data.kind === 'leads') rows = leadRows(org,data)
  else if (data.kind === 'journal') rows = journalRows(org,data.from,data.through)
  else throw new Error('Choose leads or a local journal to export.')
  return rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'
}

async function pdfFor(html) {
  // An ephemeral, unprivileged document with neither the app preload nor
  // JavaScript. All variable text has already been escaped by renderProposal.
  const preview = new BrowserWindow({
    show:false,skipTaskbar:true,webPreferences:{
      partition:'proposal-'+randomUUID(),sandbox:true,javascript:false,contextIsolation:true,
      nodeIntegration:false,webSecurity:true,backgroundThrottling:false,devTools:false
    }
  })
  try {
    const wc = preview.webContents
    wc.setWindowOpenHandler(() => ({action:'deny'}))
    wc.session.setPermissionRequestHandler((_wc,_permission,respond) => respond(false))
    wc.session.webRequest.onBeforeRequest((request,respond) => respond({cancel:!request.url.startsWith('data:')}))
    await preview.loadURL('data:text/html;charset=utf-8;base64,'+Buffer.from(html).toString('base64'))
    const pdf = await wc.printToPDF({printBackground:true,pageSize:'Letter',generateTaggedPDF:true})
    if (pdf.subarray(0,5).toString() !== '%PDF-') throw new Error('PDF creation failed. Try again.')
    return pdf
  } finally {
    if (!preview.isDestroyed()) preview.destroy()
  }
}

function proposal(org,{id,version}) {
  const q = org?.quotes.find(item => item.id === id)
  if (!q || q.version !== version) throw new Error('Reopen the current proposal before exporting.')
  assertExportable(q,org)
  return q
}

// Closed vocabularies only. Never interpolate a renderer value, an event
// message or user-configured metadata into a diagnostic report.
const knownEvents = new Set([
  'company.created','org.paused','org.edited','model.connected','limits.updated','note.saved',
  'files.add','files.revise','files.grant','files.revoke','files.archive','files.restore',
  'import.completed','import.committed','import.undone','lead.saved','lead.merged','lead.suppressed',
  'team.hire','team.edit','team.manager','team.note','team.availability','team.handoff','team.access',
  'team.routine.paused','team.routine.once','team.routine.active','team.routine.trigger',
  'job.created','job.running','job.completed','job.failed','job.stop','job.stopped','job.interrupted',
  'job.retry','job.archive','paperclip.linked','paperclip.synced','paperclip.pending',
  'decision.snoozed','quote.saved','quote.approved','quote.flagged','quote.refreshed','quote.invalidated',
  'quote.exported','backup.saved','backup.verified','backup.trashed','csv.exported',
  'data.exported','restore.done','diagnostics.saved'
])
const previews = new WeakMap()
const dataPreviews = new WeakMap()
const verifiedCopies = new WeakMap()
const version = text => String(text).match(/^\d+(?:\.\d+){0,3}(?:-(?:alpha|beta|rc)\.\d+)?/i)?.[0] || 'unknown'
function diagnostics(org) {
  const os = {darwin:'macOS',win32:'Windows',linux:'Linux'}[process.platform] || 'Other'
  const latest = org.events[0]?.type
  const category = typeof latest === 'string' ? latest.split('.')[0] : ''
  const last = knownEvents.has(latest) ? latest : !org.events.length ? 'none' :
    ['business','modules','erp','files'].includes(category) ? category : 'other'
  const jobs = status => org.jobs.filter(j => j.status === status).length
  const queued = jobs('queued'), running = jobs('running'), stopping = jobs('stopping')
  const worker = org.sample ? 'offline example' : stopping ? 'stopping' : running ? 'running' :
    org.paused ? 'paused' : queued ? 'queued' : org.settings?.verifiedAt ? 'idle' : 'not configured'
  return [
    'RunOrgs diagnostics',
    'App version     ' + version(app.getVersion()),
    'System          ' + os + ' ' + version(process.getSystemVersion()),
    'Electron        ' + version(process.versions.electron),
    'Worker state    ' + worker,
    'Employees       ' + org.employees.length,
    'Assignments     ' + org.jobs.length,
    'Running         ' + running,
    'Stopping        ' + stopping,
    'Queued          ' + queued,
    'Failed          ' + jobs('failed'),
    'Proposals       ' + org.quotes.length,
    'Latest activity ' + last
  ].join('\n')
}

// A successful verification records file identity and a digest in memory,
// never the passphrase. Verify again after the confirmation sheet in case a
// drive disconnected or the operator replaced either file in the meantime.
async function checkSpare(window,copy,companyId,target) {
  const retry = 'First verify a different backup for this company in this session. Keep that file available.'
  if (!copy || copy !== verifiedCopies.get(window) || copy.id !== companyId ||
      (copy.dev === target.dev && copy.ino === target.ino)) throw new Error(retry)
  try {
    const info = await lstat(copy.path)
    if (!info.isFile() || info.dev !== copy.dev || info.ino !== copy.ino ||
        digest(await readBounded(copy.path,backupLimit)) !== copy.hash) throw new Error()
  } catch {
    verifiedCopies.delete(window)
    throw new Error(retry)
  }
}

async function inspectBackup(window,org,guard,event,passphrase,remove) {
  if (!org || org.sample) throw new Error('Choose a live company first.')
  checkPassphrase(passphrase)
  const path = await pick(window,remove?'Choose a backup to remove':'Choose a backup to verify','runorgs')
  if (!path) return null
  const entered = await lstat(path)
  if (!entered.isFile()) throw new Error('Choose a regular backup file directly, without a link or shortcut.')
  const file = await realpath(path)
  validatePath(file,'runorgs')
  const ensureCurrent = () => {
    if (guard()?.id !== org.id) throw new Error('The active company changed. Reopen the backup settings.')
  }
  ensureCurrent()
  const bytes = await readBounded(file,backupLimit)
  const summary = await verifyBackup(bytes,passphrase,org.id,remove)
  ensureCurrent()
  const name = basename(file)
  if (!remove) {
    verifiedCopies.set(window,{id:org.id,path:file,ino:entered.ino,dev:entered.dev,hash:digest(bytes)})
    event('backup.verified','Backup verified. No records restored.',org.id)
    return {name,...summary}
  }
  // Electron offers a path-based OS trash action. Confirm the actual file and
  // check both identity and contents after the user has finished reviewing it.
  const bin = process.platform === 'win32' ? 'Recycle Bin' : 'Trash'
  const label = file.replace(/[\p{Cc}\p{Cf}]/gu,'�')
  const spare = verifiedCopies.get(window)
  await checkSpare(window,spare,org.id,entered)
  ensureCurrent()
  summary.checkSources(guard())
  const {response,checkboxChecked} = await dialog.showMessageBox(window,{
    type:'warning',title:'Remove backup',message:'Move this backup to the '+bin+'?',
    detail:label+'\n\n'+safeName(summary.company)+' · '+summary.leads+' leads · '+summary.quotes+' proposals'+
      (summary.createdAt?'\nCreated '+summary.createdAt:'')+
      '\n\nVerified copy to keep\n'+spare.path.replace(/[\p{Cc}\p{Cf}]/gu,'�')+
      '\n\nThis removes one file only. Your active company stays unchanged.',
    checkboxLabel:'I checked that no retention requirement or hold applies to the copy being removed.',
    checkboxChecked:false,
    buttons:['Cancel','Move to '+bin],defaultId:0,cancelId:0,noLink:true
  })
  if (response !== 1) return null
  if (!checkboxChecked) throw new Error('The backup was kept. Confirm that no retention requirement or hold applies before removing it.')
  await checkSpare(window,spare,org.id,entered)
  ensureCurrent()
  const current = await lstat(file)
  if (!current.isFile() || current.ino !== entered.ino || current.dev !== entered.dev ||
      current.size !== entered.size || current.mtimeMs !== entered.mtimeMs ||
      !bytes.equals(await readBounded(file,backupLimit))) {
    throw new Error('The selected backup changed. Review the file again.')
  }
  ensureCurrent()
  summary.checkSources(guard())
  try { await shell.trashItem(file) }
  catch { throw new Error('The system could not move that backup to the '+bin+'. No permanent removal was attempted.') }
  ensureCurrent()
  event('backup.trashed','One verified backup moved to the '+bin+'.',org.id)
  return {name}
}

const installLinks = new Map([
  ['ollama','https://ollama.com/download'],
  ['llama','https://ollama.com/library/llama3.2:1b'],
  ['hermes','https://hermesagent.com/docs/getting-started/installation'],
  ['releases','https://github.com/Ryan-Rudd/RunOrgs/releases']
])

// This is an explicit metadata check only. Ignore release attachments, body
// text and links. No downloaded data is executed or handed to shell.openExternal.
async function checkUpdates() {
  const installed = app.getVersion()
  const result = (latest,available) => ({installed,latest,available,checkedAt:new Date().toISOString()})
  let response
  try {
    response = await fetch('https://api.github.com/repos/Ryan-Rudd/RunOrgs/releases/latest',{
      signal:AbortSignal.timeout(8000),credentials:'omit',redirect:'error',
      headers:{Accept:'application/vnd.github+json','User-Agent':'RunOrgs-Desktop-Update'}
    })
  } catch {
    throw new Error('Could not reach GitHub. Check your connection and try again.')
  }
  if (!response.ok) {
    await response.body?.cancel().catch(()=>{})
    if (response.status === 404) return result(null,null)
    if ([403,429].includes(response.status)) throw new Error('GitHub limited this check. Try again later.')
    throw new Error('Release information is unavailable. Try again later.')
  }
  let release
  try {
    const chunks=[]
    let length=0
    for await (const chunk of response.body) {
      length+=chunk.length
      if (length>256*1024) throw new Error()
      chunks.push(chunk)
    }
    release=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new Error('Could not read the release information. Try again later.')
  }
  const latest = typeof release?.tag_name === 'string' ? release.tag_name.replace(/^v/,'') : ''
  const valid = /^\d{1,8}\.\d{1,8}\.\d{1,8}$/
  const current = installed.split('-')[0]
  if (!valid.test(current) || !valid.test(latest) || release.draft !== false || release.prerelease !== false) {
    throw new Error('Could not confirm a stable RunOrgs version. Review releases on GitHub.')
  }
  const prior = current.split('.').map(Number), remote = latest.split('.').map(Number)
  const changed = remote.findIndex((part,i)=>part!==prior[i])
  return result(latest,changed===-1 ? installed.includes('-') : remote[changed]>prior[changed])
}

async function command(name,data,{window,org,check,event,backup,restore,scheduled,inspections}) {
  const guard = () => {
    if (window.isDestroyed()) throw new Error('Reopen the app to continue.')
    return check()
  }
  switch (name) {
    case 'file.appInfo':
    case 'file.revealApp': {
      const current=guard()
      if (!current || current.sample) throw Error('Choose a live company before reviewing this installation.')
      if(name==='file.appInfo')return {platform:process.platform,version:app.getVersion(),packaged:app.isPackaged}
      // Only reveal the running application. In development the executable is
      // Electron, not a removable copy of RunOrgs. No renderer-provided path.
      if(!app.isPackaged || Object.keys(data).length)throw Error('Reveal is available only for the installed app.')
      const executable=app.getPath('exe')
      const expected={darwin:'RunOrgs',linux:'RunOrgs',win32:'RunOrgs.exe'}[process.platform]
      if(!expected || basename(executable)!==expected || !isAbsolute(executable) ||
         await realpath(executable)!==await realpath(process.execPath) ||
         !(await lstat(executable)).isFile())throw Error('Could not confirm this RunOrgs installation.')
      let target=executable
      if(process.platform==='darwin'){
        target=dirname(dirname(dirname(executable)))
        if(basename(dirname(executable))!=='MacOS' || basename(dirname(dirname(executable)))!=='Contents' ||
          !target.endsWith('.app') || !(await lstat(target)).isDirectory())throw Error('Could not confirm this app bundle.')
      }
      guard()
      shell.showItemInFolder(target)
      return {requested:true}
    }
    case 'file.inspect': {
      if (!inspections || !['task','quote','company'].includes(data?.view)) throw Error('Choose a supported review window.')
      await inspections.open({view:data.view,id:data.id},guard().id)
      guard()
      return {opened:true}
    }
    case 'file.installHelp':
    case 'file.checkUpdates': {
      const current = guard()
      if (!current || current.sample) throw new Error('External checks and links require a live company.')
      if (name === 'file.checkUpdates') {
        const result = await checkUpdates()
        guard()
        return result
      }
      const link = installLinks.get(data.tool)
      if (!link) throw new Error('Choose a supported installation guide.')
      try { await shell.openExternal(link) }
      catch { throw new Error('Could not open the system browser. Check your browser settings.') }
      return {opened:true}
    }
    case 'file.backupSchedule': {
      const policy = await scheduled.settings(guard(),data,guard)
      if(data.action==='save')event('backup.schedule',policy.enabled?'Automatic encrypted device backups enabled.':'Automatic backups disabled. Existing copies kept.',org.id)
      return policy
    }
    case 'file.verifyBackup':
      if (data.scheduled!==undefined) {
        const report = await scheduled.open(guard(),data.scheduled)
        guard()
        event('backup.verified','Scheduled backup verified. No records restored.',org.id)
        return report
      }
      return inspectBackup(window,org,guard,event,data.passphrase,false)
    case 'file.removeBackup':
      return inspectBackup(window,org,guard,event,data.passphrase,true)
    case 'file.csvExport': {
      const label = data.kind === 'journal' ? 'Reviewed journal' : 'Leads'
      const csv = csvTable(guard(),data)
      const checkRows = () => {
        const current = guard()
        if (current?.id !== org.id || csvTable(current,data) !== csv) {
          throw new Error('The selected records changed. Review them before exporting.')
        }
      }
      const result = await save(window,'Save '+label+' as CSV',org.name+' '+label,'csv',()=>csv,checkRows)
      if (!result) return {cancelled:true,name:''}
      guard()
      event('csv.exported',label+' exported to a local CSV file.',org.id)
      return {cancelled:false,name:basename(result.path)}
    }
    case 'file.diagnostics': {
      const current = guard()
      if (!current) throw new Error('Open a company to preview diagnostics.')
      if (data.preview === undefined) {
        const preview = diagnostics(current)
        previews.set(window,{orgId:current.id,preview})
        return {preview}
      }
      const report = previews.get(window)
      const verify = () => {
        const latest = guard()
        if (!report || report !== previews.get(window) || report.orgId !== latest?.id ||
            report.preview !== data.preview || report.preview !== diagnostics(latest)) {
          throw new Error('Diagnostics changed. Refresh the preview before saving.')
        }
      }
      verify()
      const result = await save(window,'Save the previewed diagnostics','RunOrgs diagnostics','txt',
        () => Buffer.from(report.preview,'utf8'),verify)
      if (result) {
        previews.delete(window)
        guard()
        event('diagnostics.saved','Redacted diagnostics saved locally.',current.id)
      }
      return result
    }
    case 'file.csv':
    case 'file.pickText': {
      if (!org || org.sample) throw new Error('Open a live company before importing a file.')
      const leads = name === 'file.csv'
      const file = leads ? await pick(window,'Choose a leads file','csv') :
        await pick(window,'Choose a text file',['txt','md','csv'])
      if (!file) return null
      const bytes = await readBounded(file,leads ? 10 * 1048576 : 64 * 1024)
      guard()
      let text
      try { text = new TextDecoder('utf-8',{fatal:true}).decode(bytes) }
      catch { throw new Error(leads ? 'Save the spreadsheet as UTF-8 CSV and try again.' : 'Save the document as UTF-8 text and try again.') }
      if (text.includes('\0')) throw new Error('Choose a UTF-8 file without binary data.')
      return {name:basename(file),text}
    }
    case 'file.template':
      return save(window,'Save a blank leads template','Leads template','csv',() =>
        'company,contact,brief,cost,price,currency,source,due,external_id\r\n',guard)
    case 'file.errors':
      return save(window,'Save the import report','Import errors','csv',() => csvErrors(data.rows),guard)
    case 'file.export': {
      const quote = proposal(org,data)
      const html = renderProposal(quote,org)
      const unchanged = () => {
        const current = guard()
        if (renderProposal(proposal(current,data),current) !== html) throw new Error('The proposal changed. Check it before exporting again.')
      }
      let sha256
      const receipt = await save(window,'Save an approved proposal',quote.company+' '+quote.id+' v'+quote.version,'pdf',async () => {
        const bytes = await pdfFor(html)
        sha256 = digest(bytes)
        return bytes
      },unchanged)
      if (receipt) {
        unchanged()
        event('quote.exported',quote.id+' v'+quote.version+' · PDF saved locally. Nothing sent.',quote.id,
          {...receipt,id:quote.id,version:quote.version,sha256})
      }
      return receipt
    }
    case 'file.reveal': {
      const quote = proposal(org,data)
      const receipt = org.events.filter(e => e.type === 'quote.exported' && e.objectId === quote.id &&
        e.details?.id === quote.id && e.details.version === quote.version)
        .sort((a,b) => b.at.localeCompare(a.at))[0]?.details
      if (!receipt?.path) throw new Error('Save this version as a PDF first.')
      validatePath(receipt.path,'pdf')
      const bytes = await readBounded(receipt.path,backupLimit)
      if (digest(bytes) !== receipt.sha256) throw new Error('The saved PDF changed. Export a new copy.')
      proposal(guard(),data)
      shell.showItemInFolder(receipt.path)
      return {path:receipt.path}
    }
    case 'file.data':
    case 'file.backup': {
      const encrypted = name === 'file.backup'
      if (!org || org.sample) throw new Error('Choose a live company first.')
      if (encrypted) checkPassphrase(data.passphrase)
      if (!encrypted && data.preview === true) {
        const at = new Date().toISOString()
        const preview = exportData(guard(),at).toString('utf8')
        // Retain only a fingerprint, never an extra copy of customer data.
        dataPreviews.set(window,{id:org.id,at,hash:digest(preview)})
        return {preview}
      }
      const reviewed = !encrypted && data.preview !== undefined
      const report = reviewed && dataPreviews.get(window)
      const verify = () => {
        const current = guard()
        if (reviewed && (!report || report !== dataPreviews.get(window) || current?.id !== report.id ||
            typeof data.preview !== 'string' || digest(data.preview) !== report.hash ||
            digest(exportData(current,report.at)) !== report.hash)) {
          throw new Error('The export changed. Refresh your preview before saving.')
        }
      }
      if (reviewed) verify()
      const title = encrypted ? 'Save encrypted backup' : 'Export readable company data · Unencrypted'
      const base = org.name+' '+(encrypted ? 'backup ' : 'data ')+new Date().toISOString().slice(0,10)
      const result = await save(window,title,base,encrypted ? 'runorgs' : 'json',async () => {
        const snapshot = backup ? await backup() : guard()
        if (snapshot?.id !== org.id) throw new Error('Choose the original company and try again.')
        if (reviewed) return Buffer.from(data.preview,'utf8')
        return encrypted ? createBackup(snapshot,data.passphrase) : exportData(snapshot)
      },verify)
      if (result) {
        if (!encrypted) dataPreviews.delete(window)
        guard()
        event(encrypted ? 'backup.saved' : 'data.exported',encrypted ? 'Encrypted company backup saved.' : 'Company data exported to a local JSON file.',org.id)
      }
      return result
    }
    case 'file.restore': {
      let restored
      if (data.scheduled!==undefined) {
        restored = await scheduled.open(guard(),data.scheduled,true)
      } else {
        checkPassphrase(data.passphrase)
        const file = await pick(window,'Restore a company backup','runorgs')
        if (!file) return null
        restored = await restoreBackup(await readBounded(file,backupLimit),data.passphrase)
      }
      guard()
      const {response} = await dialog.showMessageBox(window,{
        type:'question',title:'Restore a separate company',message:'Restore '+restored.name+' as a new company?',
        detail:restored.leads.length+' leads · '+restored.quotes.length+' proposals. Existing companies stay unchanged. Work and employee access stay paused. Review permissions and approve drafts again.',
        buttons:['Cancel','Restore separately'],defaultId:0,cancelId:0,noLink:true
      })
      if (response !== 1) return null
      guard()
      return restore(restored)
    }
    default: throw new Error('This file action is unavailable.')
  }
}

export async function nativeCommand(name,data = {},context) {
  try { return await command(name,data,context) }
  catch (error) {
    if (error.code === 'ENOENT') throw new Error('The file moved or was removed. Choose it again or save a new copy.')
    if (error.code === 'ENOSPC') throw new Error('The disk is full. Free some space and try again.')
    if (error.syscall || error.code === 'EACCES') throw new Error('Cannot use that location. Choose another local file or folder.')
    throw error
  }
}

// Keep find scoped to this window and ephemeral. Queries never enter company
// records, global search, the system find pasteboard or another renderer.
function installFind(window, canFind) {
  const wc = window.webContents
  const url = desktopURL
  let pending
  function finish(value) {
    if (!pending) return
    clearTimeout(pending.timer)
    pending.resolve(value)
    pending = null
  }
  function clear() {
    finish({cancelled:true})
    if (!wc.isDestroyed()) wc.stopFindInPage('clearSelection')
  }
  wc.on('found-in-page', (_,result) => {
    if (!result.finalUpdate || result.requestId !== pending?.id) return
    if (!canFind() || wc.mainFrame.url !== url) return clear()
    finish({matches:result.matches, current:result.activeMatchOrdinal})
  })
  wc.once('destroyed', () => finish({cancelled:true}))
  wc.ipc.handle('view:find', (event,action,text) => {
    if (!trustedFrame(wc,event)) return {error:'Find is unavailable in this window.'}
    if (action === 'clear') {
      clear()
      return {cancelled:true}
    }
    if (!canFind()) {
      clear()
      return {error:'Unlock RunOrgs to find text.'}
    }
    if (!['start','next','previous'].includes(action) || typeof text !== 'string' ||
        !text.trim() || text.length > 240 || /[\u0000-\u001f]/u.test(text)) {
      return {error:'Enter up to 240 characters on one line.'}
    }
    finish({cancelled:true})
    const id = wc.findInPage(text,{forward:action !== 'previous',findNext:action === 'start'})
    // Chromium queues a new one-to-three-character query for 400 ms. In
    // Electron 44, an immediate follow-up flushes that queued request under
    // the original id. Avoid leaving the excluded input unfocusable mid-word.
    if (action === 'start' && text.length < 4) wc.findInPage(text,{findNext:false})
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        if (pending?.id !== id) return
        finish({error:'Find timed out. Try again.'})
        clear()
      },4000)
      pending = {id,timer,resolve}
    })
  })
  return (label,action,accelerator) => ({
    label,accelerator,click:() => {
      if (window.isDestroyed() || !canFind() || wc.mainFrame.url !== url) return
      if (window.isMinimized()) window.restore()
      window.show()
      window.focus()
      wc.send('view:find-command',action)
    }
  })
}

// Sized separately from the large launcher artwork. Draw the same R / play
// mark at small sizes so the template is legible in either menu bar theme.
function trayImage(mac) {
  const size = mac ? 18 : 16
  const image = nativeImage.createEmpty()
  for (const scaleFactor of [1,2]) {
    const width = size*scaleFactor
    const pixels = Buffer.alloc(width*width*4)
    for (let row=0;row<width;row++) for (let col=0;col<width;col++) {
      const offset=(row*width+col)*4
      let mark=0, paper=0
      for (let sy=0;sy<4;sy++) for (let sx=0;sx<4;sx++) {
        const x=(col+(sx+0.5)/4)/scaleFactor-size/2
        const y=(row+(sy+0.5)/4)/scaleFactor-size/2
        const stem=x>=-5 && x<=-2 && Math.abs(y)<=6
        const bowl=(Math.max(x-1,0)**2+(y+2)**2<=16) && x>=-5
        const leg=y>=1 && y<=6 && x>=y-4 && x<=y
        const hole=x>=-2 && x<=2 && Math.abs(y+2)<=(2-x)*0.55
        if ((stem||bowl||leg)&&!hole) mark++
        else if (!mac && Math.hypot(Math.max(0,Math.abs(x)-5),Math.max(0,Math.abs(y)-5))<=3) paper++
      }
      // Native bitmap data on macOS and Windows is premultiplied BGRA.
      if (!mac) {
        pixels[offset]=(mark*19+paper*244)/16
        pixels[offset+1]=(mark*71+paper*247)/16
        pixels[offset+2]=(mark*195+paper*247)/16
      }
      pixels[offset+3]=(mark+paper)*255/16
    }
    image.addRepresentation({scaleFactor,buffer:nativeImage.createFromBitmap(pixels,{width,height:width}).toPNG()})
  }
  if (mac) image.setTemplateImage(true)
  return image
}

export function installTray(window, activate, lock, inspections) {
  const mac = process.platform === 'darwin'
  const tray = new Tray(trayImage(mac))
  tray.setToolTip('RunOrgs')
  if (!mac) tray.on('click',activate)
  let key, menu
  function update({org,locked,lockEnabled}) {
    if (tray.isDestroyed()) return
    // Keep company names, outstanding counts and work details out of OS UI.
    const id = locked ? null : org?.id
    if (!id || verifiedCopies.get(window)?.id !== id) verifiedCopies.delete(window)
    if (!id || dataPreviews.get(window)?.id !== id) dataPreviews.delete(window)
    if (!id || previews.get(window)?.orgId !== id) previews.delete(window)
    const live = id && !org.sample
    const paused = live && org.paused
    const scope = JSON.stringify([id,!!live,!!paused,!!locked,!!lockEnabled])
    if (key === scope) return
    key = scope
    const item = (label,view) => ({label,click:() => {
      // A previously open native menu may still dispatch after a switch.
      if (menu !== next || window.isDestroyed()) return
      if (view === 'inspect') {
        inspections.open({},id).catch(activate)
        return
      }
      if (view === 'lock' && lockEnabled) {
        // Do not bring protected records into view before locking.
        lock(id).catch(() => {
          if (menu === next && !window.isDestroyed()) {
            activate()
            window.webContents.send('nav','lock')
          }
        })
        return
      }
      activate()
      window.webContents.send('nav',view)
    }})
    const next = Menu.buildFromTemplate([
      {label:'Open RunOrgs',click:activate},
      ...(id && inspections ? [item('New window','inspect')] : []),
      ...(live ? [item('Inbox','inbox'),item(paused?'Resume work…':'Pause work…','pause')] : []),
      ...(id ? [item('Lock now','lock')] : []),
      {type:'separator'},
      {label:'Quit RunOrgs',click:() => app.quit()}
    ])
    menu = next
    tray.setContextMenu(menu)
    if (mac && inspections && app.dock) app.dock.setMenu(Menu.buildFromTemplate(id ? [item('New window','inspect')] : []))
  }
  function destroy() {
    menu = null
    if (!tray.isDestroyed()) tray.destroy()
  }
  return {update,destroy}
}

const desktopURL = new URL('./dist/index.html', import.meta.url).href
function trustedFrame(wc,event) {
  return event.sender === wc && event.senderFrame && event.senderFrame === wc.mainFrame &&
    event.senderFrame.url === desktopURL
}

export function installMenu(window, unlocked = () => true, inspections) {
  const mac = process.platform === 'darwin'
  const find = installFind(window,unlocked)
  const sep = {type:'separator'}
  const nav = (label,view,accelerator,id) => ({
    label,accelerator,click:() => {
      if (window.isDestroyed() || !unlocked()) return
      if (window.isMinimized()) window.restore()
      window.show()
      window.focus()
      window.webContents.send('nav',view,id)
    }
  })
  const settings = nav('Settings…','settings','CmdOrCtrl+,')
  const newWindow = {
    label:'New window', accelerator:'CmdOrCtrl+Shift+N',
    click:()=>{
      if (window.isDestroyed()) return
      if (!unlocked()) {window.show();window.focus();return}
      inspections.open().catch(()=>{
        if (!window.isDestroyed() && unlocked()) dialog.showMessageBox(window,{message:'Open a company to review it in another window.'})
      })
    }
  }
  const updates = nav('Check for updates…','settings',undefined,'updates')
  const sidebar = {
    id:'show-sidebar',label:'Show sidebar',type:'checkbox',checked:true,accelerator:'CmdOrCtrl+Shift+B',
    click:item => {
      if (!unlocked()) { item.checked = !item.checked; return }
      nav(item.label,'sidebar',undefined,item.checked).click()
    }
  }
  const maximize = {
    id:'maximize-window',label:'Maximize',
    click:() => {
      if (window.isDestroyed()) return
      if (window.isMaximized()) window.unmaximize()
      else window.maximize()
    }
  }
  const zoom = delta => {
    const levels = [1,1.1,1.25,1.5,1.75,2,2.5,3,4]
    const wc = window.webContents
    if (wc.isDestroyed()) return
    const current = wc.getZoomFactor()
    wc.setZoomFactor(delta === 0 ? 1 : delta > 0 ? levels.find(n => n > current + 0.001) ?? 4 :
      levels.findLast(n => n < current - 0.001) ?? 1)
  }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{label:app.name,submenu:[
      {role:'about'},updates,sep,settings,sep,{role:'services'},sep,{role:'hide'},{role:'hideOthers'},{role:'unhide'},sep,{role:'quit'}
    ]}] : []),
    {label:'File',submenu:[
      nav('New assignment','assign','CmdOrCtrl+N'),nav('New company…','setup'),...(inspections?[newWindow]:[]),nav('Open recent','search',undefined,'recent'),sep,
      nav('Import leads…','import'),nav('Save draft','saveDraft','CmdOrCtrl+S'),nav('Export PDF…','exportPdf'),
      nav('Restore a backup…','restore'),sep,nav('Switch company…','switch','CmdOrCtrl+Shift+K'),
      nav('Lock now','lock','CmdOrCtrl+Shift+L'),nav('Sign out…','settings',undefined,'signout'),
      ...(!mac ? [settings] : []),sep,{role:'close',label:'Close window'},...(!mac ? [{role:'quit',label:'Exit'}] : [])
    ]},
    {label:'Edit',submenu:[
      {role:'undo'},{role:'redo'},sep,{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'},sep,
      find('Find in view…','open','CmdOrCtrl+F'),
      find('Find next','next',mac ? 'Command+G' : 'F3'),
      find('Find previous','previous',mac ? 'Command+Shift+G' : 'Shift+F3'),
      find('Clear find','clear','CmdOrCtrl+Shift+F')
    ]},
    {label:'View',submenu:[
      nav('Back','back',mac ? 'Command+[' : 'Alt+Left'),nav('Forward','forward',mac ? 'Command+]' : 'Alt+Right'),
      nav('Refresh state','refresh','CmdOrCtrl+R'),sep,
      ...['Home','Inbox','Work','Team','Business'].map((label,index) => nav(label,label.toLowerCase(),'CmdOrCtrl+'+(index+1))),
      nav('Search','search','CmdOrCtrl+K'),sep,nav('Pause work…','pause','CmdOrCtrl+Shift+P'),sidebar,sep,
      {label:'Zoom in',accelerator:'CmdOrCtrl+=',click:() => zoom(1)},
      {label:'Zoom out',accelerator:'CmdOrCtrl+-',click:() => zoom(-1)},
      {label:'Actual size',accelerator:'CmdOrCtrl+0',click:() => zoom(0)},
      {role:'togglefullscreen'}
    ]},
    {label:'Window',submenu:[
      {role:'minimize'},mac ? {role:'zoom'} : maximize,sep,
      nav('Next pane','nextPane','F6'),nav('Previous pane','previousPane','Shift+F6'),
      ...(mac ? [sep,{role:'front'}] : []),
      ...(inspections ? [sep,{label:'Main window',click:()=>{
        if (!window.isDestroyed()){if(window.isMinimized())window.restore();window.show();window.focus()}
      }},...['company','task','quote'].map((view,index)=>({
        label:['Company overview','Assignment review','Proposal review'][index],
        id:'inspect-'+view,enabled:false,click:()=>inspections.focus(view)
      }))] : [])
    ]},
    {role:'help',submenu:[
      nav('RunOrgs Help','help','F1'),nav('Keyboard shortcuts','help',undefined,'shortcuts'),
      nav('Check connection','settings',undefined,'host'),nav('Preview diagnostics','settings',undefined,'diagnostics'),
      ...(!mac ? [sep,updates,{role:'about'}] : [])
    ]}
  ]))
  window.webContents.ipc.on('view:sidebar',(event,visible)=>{
    if (typeof visible !== 'boolean' || !unlocked() || !trustedFrame(window.webContents,event)) return
    const item=Menu.getApplicationMenu()?.getMenuItemById('show-sidebar')
    if (item) item.checked=visible
  })
  if (!mac) {
    const item = Menu.getApplicationMenu().getMenuItemById('maximize-window')
    const update = () => { item.label = window.isMaximized() ? 'Restore' : 'Maximize' }
    window.on('maximize',update)
    window.on('unmaximize',update)
    update()
  }
}
