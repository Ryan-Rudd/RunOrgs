// Main-process only. The owner chooses one site, company and reader identity at launch.
// The renderer chooses a page or record, never a URL, filter, method or credential.
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const apiCredential = /^[A-Za-z0-9._~-]{8,256}$/
const quoteName = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,139}$/u
const columns = ['name', 'company', 'quotation_to', 'party_name', 'transaction_date', 'valid_till',
  'currency', 'grand_total', 'docstatus', 'modified']
const pageSize = 20
const maxBytes = 1_048_576

function denied() {
  throw Error('This quotation is unavailable for this company. Refresh the list or check ERPNext permissions.')
}
function malformed() {
  throw Error('ERPNext returned incomplete or unsupported quotation data. Check the site and reader permissions.')
}
function isText(value, max) {
  return typeof value === 'string' && value.trim() && value.length <= max &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)
}
function text(value, max = 140) {
  if (!isText(value, max)) malformed()
  return value
}
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) malformed()
  return value
}
function decimal(value) {
  // Preserve upstream precision on this read-only view. Never book local cents from a display value.
  if (!['number','string'].includes(typeof value) || !/^-?\d{1,12}(?:\.\d{1,9})?$/.test(String(value))) malformed()
  return String(value)
}
function exactKeys(payload, allowed) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).some(k => !allowed.includes(k))) throw Error('Choose a supported ERPNext read.')
}

function connection(org, env) {
  if (!org || org.sample || !uuid.test(org.id) || org.id !== env.RUNORGS_FRAPPE_WORKSPACE_ID) return null
  const company = env.RUNORGS_FRAPPE_COMPANY
  const key = env.RUNORGS_FRAPPE_API_KEY
  const secret = env.RUNORGS_FRAPPE_API_SECRET
  const raw = env.RUNORGS_FRAPPE_URL
  let url
  try { url = new URL(raw) } catch { return null }
  if (!isText(company, 140) || !isText(raw, 2048) || !key || !secret ||
      !apiCredential.test(key) || !apiCredential.test(secret) ||
      ![url.origin, url.origin + '/'].includes(raw) ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1','[::1]'].includes(url.hostname)))) return null
  return {company, key, secret, root: url.origin + '/api/resource/Quotation'}
}

async function boundedJson(res) {
  if (!/^application\/json(?:\s*;|$)/i.test(res.headers.get('content-type') || '') || !res.body ||
      Number(res.headers.get('content-length')) > maxBytes) {
    await res.body?.cancel()
    malformed()
  }
  let size = 0
  const chunks = []
  for await (const chunk of res.body) {
    size += chunk.length
    if (size > maxBytes) malformed()
    chunks.push(chunk)
  }
  const body = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks)))
  if (!body?.data || body.exc || body.exc_type) malformed()
  return body.data
}

async function get(config, suffix, signal) {
  let res
  try {
    res = await fetch(config.root + suffix, {
      method:'GET', cache:'no-store', redirect:'error', credentials:'omit', signal,
      headers:{Accept:'application/json', Authorization:'token ' + config.key + ':' + config.secret}
    })
  } catch {
    if (signal.aborted) throw Error('ERPNext took too long to respond. Try again.')
    throw Error('Cannot reach ERPNext. Check the site address, certificate and connection.')
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => {})
    if ([401,403,404].includes(res.status)) denied()
    if (res.status === 429) throw Error('ERPNext is limiting requests. Wait a moment before refreshing.')
    throw Error('ERPNext could not load quotations. Check the site and try again.')
  }
  try {
    return await boundedJson(res)
  } catch {
    if (signal.aborted) throw Error('ERPNext took too long to respond. Try again.')
    malformed()
  }
}

function listPath(company, page, name) {
  const filters = [['company', '=', company]]
  if (name) filters.push(['name', '=', name])
  return '?' + new URLSearchParams({
    fields:JSON.stringify(columns), filters:JSON.stringify(filters), order_by:'modified desc, name asc',
    limit_start:String(page * pageSize), limit_page_length:String(name ? 2 : pageSize + 1)
  })
}

function project(row, company) {
  if (row?.company !== company || typeof row.name !== 'string' || !quoteName.test(row.name)) denied()
  if (![0,1,2].includes(row.docstatus) || typeof row.currency !== 'string' || !/^[A-Z]{3}$/.test(row.currency)) malformed()
  return {
    name:row.name, partyType:text(row.quotation_to), party:text(row.party_name), currency:row.currency,
    total:decimal(row.grand_total), issued:date(row.transaction_date),
    validUntil:row.valid_till ? date(row.valid_till) : null,
    state:['Draft','Submitted','Cancelled'][row.docstatus], version:text(row.modified, 48)
  }
}

export async function frappeCommand(org, command, data = {}, env = process.env) {
  if (!['frappe.status','frappe.list','frappe.detail'].includes(command)) throw Error('ERPNext is read-only.')
  exactKeys(data, command === 'frappe.list' ? ['page'] : command === 'frappe.detail' ? ['name','version'] : [])
  const config = connection(org, env)
  if (command === 'frappe.status') return {configured:Boolean(config)}
  if (!config) throw Error('ERPNext is not configured for this workspace.')
  const {company} = config
  const deadline = AbortSignal.timeout(10_000)
  let result
  if (command === 'frappe.list') {
    const page = data.page ?? 0
    if (!Number.isInteger(page) || page < 0 || page > 4999) throw Error('Choose a valid quotation page.')
    const rows = await get(config, listPath(company, page), deadline)
    if (!Array.isArray(rows) || rows.length > pageSize + 1) malformed()
    const quotes = rows.map(row => project(row, company))
    if (new Set(quotes.map(r => r.name)).size !== rows.length) malformed()
    result = {company, page, hasNext: rows.length > pageSize && page < 4999, rows:quotes.slice(0, pageSize)}
  } else {
    const {name, version} = data
    if (typeof name !== 'string' || !quoteName.test(name) || !isText(version, 48)) denied()
    // Recheck visibility with a company-scoped lookup before a named resource read.
    const rows = await get(config, listPath(company, 0, name), deadline)
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.name !== name) denied()
    const visible = project(rows[0], company)
    const changed = () => { throw Error('The quotation changed. Refresh the list and review the latest version.') }
    if (visible.version !== version) changed()
    const row = await get(config, '/' + encodeURIComponent(name), deadline)
    if (row?.doctype !== 'Quotation' || row.name !== name) denied()
    const projected = project(row, company)
    if (JSON.stringify(visible) !== JSON.stringify(projected)) changed()
    if (!Array.isArray(row.items) || !row.items.length || row.items.length > 500) malformed()
    const items = row.items.map(item => {
      if (!item || (item.parent != null && item.parent !== name) ||
          (item.parenttype != null && item.parenttype !== 'Quotation')) denied()
      return {name:text(item.item_name, 300), unit:text(item.uom), quantity:decimal(item.qty),
        rate:decimal(item.rate), amount:decimal(item.amount)}
    })
    result = {company, ...projected, items}
  }
  // Drop any accidental reflection of authentication material, even inside an allowed field.
  const encoded = JSON.stringify(result)
  if (encoded.includes(config.secret) || encoded.includes(config.key)) malformed()
  return {...result, checkedAt:new Date().toISOString()}
}
