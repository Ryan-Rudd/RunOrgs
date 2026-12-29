import {itemize, proposalTotals} from './service/quote.mjs'
// Portable, encrypted snapshots. The fixed v1 header avoids accepting arbitrary
// work factors from a file. Authentication covers header and entire payload.
import {createCipheriv, createDecipheriv, createHash, randomBytes, scrypt} from 'node:crypto'
import {promisify} from 'node:util'

const derive = promisify(scrypt)
const magic = Buffer.from('RunOrgs\x00\x01')
const saltSize = 16, ivSize = 12, tagSize = 16
const prefixSize = magic.length + saltSize + ivSize
export const backupLimit = 64 * 1024 * 1024
const invalid = 'This backup is incomplete or incompatible. Choose a different RunOrgs backup.'
const plain = value => value && typeof value === 'object' && !Array.isArray(value)
const text = value => typeof value === 'string'
const idOK = key => text(key) && /^[\w:-]{1,160}$/.test(key) && !['__proto__','constructor','prototype'].includes(key)
function expect(value) { if (!value) throw new Error(invalid) }
export function checkPassphrase(passphrase) {
  if (!text(passphrase) || passphrase.trim().length < 12 || passphrase.length > 256) {
    throw new Error('Use a backup passphrase of 12 to 256 characters.')
  }
}

function inspect(value, depth = 0) {
  expect(depth <= 32)
  if (Array.isArray(value)) {
    for (const item of value) inspect(item, depth + 1)
  } else if (plain(value)) {
    for (const key of Object.keys(value)) {
      expect(key !== '__proto__' && key !== 'constructor' && key !== 'prototype')
      inspect(value[key], depth + 1)
    }
  } else expect(value === null || text(value) || typeof value === 'boolean' || Number.isFinite(value))
}

// A valid encryption tag authenticates the file with the supplied passphrase.
// Its contents are still external input and never confer local authority.
function validate(org) {
  inspect(org)
  expect(plain(org) && idOK(org.id) && text(org.name) && org.name.trim() && org.name.length <= 200 && org.sample === false)
  const indexes = {}
  for (const field of ['leads','employees','jobs','quotes','events','records']) {
    expect(Array.isArray(org[field]))
    const index = indexes[field] = new Map()
    for (const row of org[field]) {
      expect(plain(row) && idOK(row.id) && !index.has(row.id))
      index.set(row.id, row)
    }
  }
  const money = n => Number.isSafeInteger(n) && n >= 0
  const version = row => Number.isSafeInteger(row.version) && row.version > 0
  for (const l of org.leads) {
    expect(text(l.company) && version(l) && (l.cost == null || money(l.cost)) && (l.price == null || money(l.price)))
  }
  const checked = new Set()
  for (const e of org.employees) {
    expect(text(e.name) && text(e.role) && text(e.instructions) && version(e) && Array.isArray(e.memory))
    expect(e.memory.every(m => plain(m) && idOK(m.id) && text(m.text)))
    expect(plain(e.access) && typeof e.access.draft === 'boolean' && Number.isInteger(e.access.maxLeads) &&
      e.access.maxLeads >= 0 && e.access.maxLeads <= 25)
    expect(e.access.leadIds === null || (Array.isArray(e.access.leadIds) && e.access.leadIds.every(idOK)))
    expect(Array.isArray(e.history) && e.history.every(entry => plain(entry) && version(entry) &&
      text(entry.role) && text(entry.instructions) && text(entry.until) && Number.isFinite(Date.parse(entry.until))))
    const path = new Set()
    let cur = e
    while (cur && !checked.has(cur.id)) {
      expect(!path.has(cur.id))
      path.add(cur.id)
      if (!cur.managerId) break
      cur = indexes.employees.get(cur.managerId)
      expect(cur)
    }
    for (const id of path) checked.add(id)
  }
  expect(Array.isArray(org.files ?? []))
  const fileIds = new Set()
  for(const file of org.files ?? []){
    expect(plain(file) && idOK(file.id) && !fileIds.has(file.id) && version(file) && text(file.name) && text(file.text) && Array.isArray(file.grants))
    expect(Array.isArray(file.history) && file.history.every(r=>plain(r) && version(r) && text(r.name) && text(r.text)))
    fileIds.add(file.id)
  }
  for (const j of org.jobs) {
    if(j.documents)expect(Array.isArray(j.documents) && j.documents.every(d=>plain(d)&&version(d)&&fileIds.has(d.id)))
    expect(indexes.employees.has(j.employeeId) && text(j.title) && text(j.instruction))
    expect(['queued','running','stopping','stopped','failed','completed','partial'].includes(j.status))
    expect(Array.isArray(j.leadIds) && j.leadIds.every(id => indexes.leads.has(id)))
    if (j.artifacts != null) {
      expect(Array.isArray(j.artifacts) && j.artifacts.every(f => plain(f) && text(f.name) && text(f.content) &&
        f.digest === createHash('sha256').update(JSON.stringify(f.content)).digest('hex')))
    }
    expect(Array.isArray(j.quoteIds) && j.quoteIds.every(id => indexes.quotes.get(id)?.jobId === j.id))
  }
  for (const q of org.quotes) {
    expect(text(q.company) && text(q.body) && version(q) && (q.price == null || money(q.price)) && (q.cost == null || money(q.cost)))
    expect(indexes.leads.has(q.leadId) && (!q.jobId || indexes.jobs.has(q.jobId)))
    expect(Array.isArray(q.history) && q.history.every(plain))
    for (const revision of [q,...q.history]) {
      itemize(revision.lines,proposalTotals(revision).subtotal)
    }
  }
  for (const r of org.routines ?? []) {
    expect(indexes.employees.has(r.employeeId) && idOK(r.id) && version(r) && text(r.title) &&
      text(r.instruction) && Array.isArray(r.dates) && r.dates.every(date => Number.isFinite(Date.parse(date))))
  }
  for (const r of org.records) {
    expect(text(r.title) && text(r.kind) && version(r) && Array.isArray(r.history))
  }
  if(org.drafts?.recipient!=null)expect(indexes.employees.has(org.drafts.recipient))
  expect(plain(org.drafts ?? {}) && Array.isArray(org.notes ?? []))
  expect((org.notes ?? []).every(note => plain(note) && idOK(note.id) && text(note.text)))
  for (const key of ['assign','home']) if (key in (org.drafts ?? {})) expect(text(org.drafts[key]))
  expect(Number.isSafeInteger(org.nextQuote ?? 101) && (org.nextQuote ?? 101) > 0 && (org.nextQuote ?? 101) < 10 ** 12)
  for (const e of org.events) expect(text(e.type) && text(e.at) && text(e.message))
  return org
}

// Keep local settings, credential handles, provider sessions and absolute
// export paths off disk. Portable history includes the action and its subject.
const excluded = /^(?:api[_-]?key|pass(?:word|phrase)|(?:access|refresh)?[_-]?token|secret|credential[s]?|session(?:Id)?|authorization|cookie[s]?|path|filePath|paperclip|endpoint|modelConfig)$/i
function limits(settings = {}) {
  expect(plain(settings))
  const {concurrency=3, daily=100} = settings
  expect(Number.isInteger(concurrency) && concurrency>=1 && concurrency<=3)
  expect(Number.isInteger(daily) && daily>=1 && daily<=1000)
  return {concurrency,daily}
}
// Team drafts contain owner input, never a claim, an execution lease, model
// approval or file grant. Project the known fields on both write and read.
function teamDrafts(org) {
  const employees = new Map(org.employees.map(e=>[e.id,e]))
  const unique = new Set()
  const id = value => {
    expect(idOK(value) && !unique.has(value))
    unique.add(value)
    return value
  }
  const body = (value,n) => {
    expect(text(value) && value.trim() && value.length<=n && !/[\u0000\u202a-\u202e\u2066-\u2069]/u.test(value))
    return value
  }
  const date = at => {
    expect(text(at) && Number.isFinite(Date.parse(at)))
    return at
  }
  const {waitingWork=[],questionDrafts={},referenceDrafts=[]}=org
  expect(Array.isArray(waitingWork) && Array.isArray(referenceDrafts) && plain(questionDrafts))
  return {
    waitingWork:waitingWork.map(d=>{
      expect(plain(d))
      return {id:id(d.id),title:body(d.title,90),instruction:body(d.instruction,4000),
        department:d.department===''?'':body(d.department,60),createdAt:date(d.createdAt)}
    }),
    questionDrafts:Object.fromEntries(Object.entries(questionDrafts).map(([person,value])=>{
      expect(employees.has(person))
      return [person,body(value,4000)]
    })),
    referenceDrafts:referenceDrafts.map(d=>{
      expect(plain(d))
      const {employeeId,noteId,sourceVersion}=d
      const note=employees.get(employeeId)?.memory?.find(n=>n.id===noteId)
      expect(note && !note.source?.jobId && Number.isSafeInteger(sourceVersion) && sourceVersion>0 && note.version===sourceVersion)
      return {id:id(d.id),employeeId,noteId,sourceVersion,text:body(d.text,800),at:date(d.at)}
    })
  }
}
function portable(org, encrypted=true) {
  if (!org || org.sample) throw new Error('Open a live company before exporting or backing up data.')
  const {id,name,description,leads,employees,jobs,quotes,events,records} = org
  const content = {
    id,name,description,files:org.files??[],sample:false,leads,employees,jobs,quotes,records:records ?? [],
    drafts:{home:org.drafts?.home,assign:org.drafts?.assign,recipient:org.drafts?.recipient}, notes:org.notes ?? [], routines:org.routines ?? [],
    createdAt:org.createdAt, nextQuote:org.nextQuote ?? 101, settings:limits(org.settings),
    // The scratchpad, its private snapshot, reader sessions and page history
    // are not company documents. Preserve the event type without raw text.
    events: events.map(({id,type,actor,message,objectId,at}) => ({
      id,type,actor,message:type.startsWith('computer.')?'Computer activity.':message,objectId,at
    })),
    ...(encrypted?teamDrafts(org):{}),
  }
  return validate(JSON.parse(JSON.stringify(content,(k,v) => excluded.test(k) ? undefined : v)))
}

export function exportData(org, exportedAt = new Date().toISOString()) {
  const company = portable(org,false)
  delete company.settings
  delete company.drafts
  for(const employee of company.employees) delete employee.memory
  // File-backed requests can quote private passages in the title, result,
  // activity or an earlier attempt. Omit the entire linked request, not just
  // its attachment. A follow-up never inherits the parent’s references.
  const hidden = new Set(company.files.map(file=>file.id))
  delete company.files
  company.jobs = company.jobs.filter(job => {
    if (!job.documents?.length) return true
    hidden.add(job.id)
    return false
  })
  for (const job of company.jobs) if (hidden.has(job.parentId)) job.parentId = null
  company.events = company.events.filter(e=>!e.type.startsWith('files.') && !hidden.has(e.objectId))
  return Buffer.from(JSON.stringify({
    format:'RunOrgs company data', version:1, exportedAt, company
  },null,2) + '\n')
}

async function keyFor(passphrase, salt) {
  return derive(passphrase, salt, 32, {N:131072, r:8, p:1, maxmem:192 * 1024 * 1024})
}

export async function createBackup(org, passphrase) {
  checkPassphrase(passphrase)
  const clear = Buffer.from(JSON.stringify({...portable(org),backupAt:new Date().toISOString()}))
  if (clear.length + prefixSize + tagSize > backupLimit) throw new Error('This company exceeds the 64 MiB backup limit. Export the company data separately.')
  const salt = randomBytes(saltSize)
  const iv = randomBytes(ivSize)
  const header = Buffer.concat([magic,salt,iv])
  const key = await keyFor(passphrase,salt)
  try {
    const cipher = createCipheriv('aes-256-gcm',key,iv)
    cipher.setAAD(header)
    return Buffer.concat([header,cipher.update(clear),cipher.final(),cipher.getAuthTag()])
  } finally {
    clear.fill(0)
    key.fill(0)
  }
}

async function readBackup(file, passphrase) {
  checkPassphrase(passphrase)
  expect(Buffer.isBuffer(file) && file.length > prefixSize + tagSize && file.length <= backupLimit)
  expect(file.subarray(0,magic.length).equals(magic))
  const header = file.subarray(0,prefixSize)
  const key = await keyFor(passphrase,header.subarray(magic.length,magic.length+saltSize))
  let clear
  try {
    const cipher = createDecipheriv('aes-256-gcm',key,header.subarray(-ivSize))
    cipher.setAAD(header)
    cipher.setAuthTag(file.subarray(-tagSize))
    clear = cipher.update(file.subarray(prefixSize,-tagSize))
    cipher.final()
  } catch {
    clear?.fill(0)
    throw new Error('Cannot unlock this backup. Check the passphrase or try another copy.')
  } finally { key.fill(0) }
  try {
    const contents = validate(JSON.parse(clear.toString('utf8')))
    const createdAt = contents.backupAt ?? null
    // Version 1 snapshots created before this field remain readable. Never
    // substitute the date the company was created or the local file's mtime.
    expect(createdAt === null || (text(createdAt) && new Date(createdAt).toISOString() === createdAt))
    return {org:portable(contents),createdAt}
  } catch { throw new Error(invalid) }
  finally { clear.fill(0) }
}

function checkFileHold(file) {
  for (const version of [file,...file.history]) {
    if (version.hold || version.retentionHold || version.legalHold ||
        (version.retainUntil && !(Date.parse(version.retainUntil)<=Date.now()))) {
      throw Error('A file in this copy has a retention requirement or hold. Keep this backup.')
    }
  }
}

export async function verifyBackup(file, passphrase, companyId, forRemoval=false) {
  const {org,createdAt} = await readBackup(file,passphrase)
  if (org.id !== companyId) throw new Error('This backup belongs to a different company. Switch companies and try again.')
  const report = {company:org.name,leads:org.leads.length,quotes:org.quotes.length,createdAt}
  if (forRemoval) {
    // Recheck the corresponding live sources after confirmation. Keep the
    // short-lived ID set in the trusted process.
    org.files.forEach(checkFileHold)
    const ids=new Set(org.files.map(f=>f.id))
    report.checkSources=current=>{
      for(const source of current.files || []) if(ids.has(source.id)) checkFileHold(source)
    }
  }
  return report
}

export async function restoreBackup(file, passphrase) {
  const {org} = await readBackup(file,passphrase)
  // The caller supplies a fresh organization ID and persists this as a new
  // company. Never replay old runs or import a usable approval or file handle.
  org.paused = true
  org.settings = {model:'',theme:'system',...limits(org.settings)}
  org.decisions = {}
  org.imports = []
  for (const file of org.files) {
    file.grants=[]
    delete file.roleReaders
  }
  for (const j of org.jobs) if(j.documents?.length) j.fileAccessRevoked=true
  for (const rule of org.routines) {
    rule.paused = true
    rule.receipt = 'Restored and paused. Check access and dates before resuming.'
  }
  for (const employee of org.employees) {
    delete employee.localModel; delete employee.localVerifiedAt
    employee.paused = true
    employee.access = {draft:false,leadIds:[],maxLeads:1}
    employee.memory.forEach(note => { note.active = false })
  }
  for (const job of org.jobs) {
    delete job.journal
    job.progress = ''
    if (['running','queued','stopping'].includes(job.status)) {
      job.status = 'stopped'
      job.error = 'Restored from backup. Check saved results before starting more work.'
    }
  }
  for (const q of org.quotes) {
    q.approved = false
    delete q.approval
    q.approvedAt = null
    q.approvedVersion = null
  }
  return org
}
