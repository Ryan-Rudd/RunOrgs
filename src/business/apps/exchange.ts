import { authorize, change, checkFields, findTable, identityKeys, managed, rowLabel, writeRow } from './engine'
import {
  calculated,
  limits,
  type AppActor,
  type AppTable,
  type BusinessApplication as App,
  type Values,
} from './schema'

const quote = (value: string) =>
  '"' +
  (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) && !/^-[0-9]+(?:\.[0-9]+)?$/.test(value) ? "'" : '') +
  value.replaceAll('"', '""') +
  '"'
export function exportCsv(app: App, actor: AppActor, tableId: string) {
  authorize(app, actor, 'owner')
  const t = findTable(app, tableId)
  return [t.fields.map((f) => f.name), ...t.rows.map((r) => t.fields.map((f) => calculated(f, r.values)))]
    .map((row) => row.map(quote).join(','))
    .join('\r\n')
}
// Quoted cells can contain commas, escaped quotes and CR/LF. Reject ambiguous input.
function parseCsv(raw: string) {
  if (raw.length > 1024 * 1024) throw Error('Limit CSV input to 1 MiB.')
  const text = raw.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = [],
    value = '',
    quoted = false,
    closed = false
  for (let i = 0; i <= text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === undefined) throw Error('A quoted cell was never closed.')
      if (c === '"') {
        if (text[i + 1] === '"') {
          value += '"'
          i++
        } else {
          quoted = false
          closed = true
        }
      } else value += c
    } else if (c === ',' || c === '\n' || c === '\r' || c === undefined) {
      if (row.length >= limits.columns) throw Error('CSV has too many columns.')
      row.push(value.trim())
      value = ''
      closed = false
      if (c !== ',') {
        if (c === '\r' && text[i + 1] === '\n') i++
        if (row.some(Boolean)) rows.push(row)
        if (rows.length > limits.imports + 1) throw Error('Limit CSV imports to 500 records.')
        row = []
      }
    } else if (closed) throw Error('Unexpected text after a quoted value.')
    else if (c === '"') {
      if (value) throw Error('Unexpected quote inside an unquoted field.')
      quoted = true
    } else value += c
    if (value.length > 6000) throw Error('Limit each CSV cell to 6,000 characters.')
  }
  if (rows.length < 2) throw Error('Include column names and at least one row.')
  return rows
}
const column = (label: string) =>
  label
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_')
const aliases: Record<string, string> = {
  company: 'name',
  business: 'name',
  company_name: 'name',
  customer_name: 'name',
  source_url: 'source',
  buying_signal: 'signal',
  message: 'draft',
}
export function csvValues(raw: string, table?: AppTable): Values[] {
  const [header, ...rows] = parseCsv(raw)
  const keys = header.map((label) => {
    const normalized = column(label)
    if (!table) return Object.hasOwn(aliases, normalized) ? aliases[normalized] : normalized
    const matches = table.fields.filter((f) => f.id === normalized || column(f.name) === normalized)
    if (!matches.length && table.id === 'customers' && Object.hasOwn(aliases, normalized))
      return aliases[normalized]
    if (matches.length !== 1)
      throw Error('Unknown or ambiguous column “' + label.slice(0, 60) + '”. Use field names from this table.')
    return matches[0].id
  })
  if (
    new Set(keys).size !== keys.length ||
    keys.some((k) => !k || ['constructor', 'prototype', '__proto__'].includes(k))
  )
    throw Error('Use unique, non-empty column names.')
  return rows.map((row, i) => {
    if (row.length !== keys.length) throw Error('Row ' + (i + 2) + ' has a different number of columns.')
    return Object.fromEntries(keys.map((k, j) => [k, row[j]]))
  })
}
type CsvStage = { id: string; revision: number; table: string; accepted: Values[]; skipped: string[] }
export function stageCsv(app: App, actor: AppActor, tableId: string, raw: string): CsvStage {
  authorize(app, actor, 'write')
  const t = findTable(app, tableId)
  const seen = new Set(
    t.rows.flatMap((r) =>
      tableId === 'customers' ? identityKeys(r.values) : [r.values[t.fields[0].id]?.toLowerCase()],
    ),
  )
  const stage: CsvStage = { id: app.id, revision: app.revision, table: tableId, accepted: [], skipped: [] }
  for (const [i, values] of csvValues(raw, t).entries()) {
    try {
      for (const f of t.fields) {
        const s = values[f.id]
        if (f.formula || (t.id === 'outreach' && managed.includes(f.id))) {
          delete values[f.id]
          continue
        }
        if (!s && f.id === 'status' && f.options) values.status = f.options[0]
        if (s && f.target) {
          const target = findTable(app, f.target)
          const candidates = target.rows.filter((r) => r.id === s || rowLabel(target, r) === s)
          if (candidates.length !== 1) throw Error('Specify one existing ' + f.name.toLowerCase() + '.')
          values[f.id] = candidates[0].id
        }
      }
      checkFields(t, actor, values)
      const keys = t.id === 'customers' ? identityKeys(values) : [values[t.fields[0].id]?.toLowerCase()]
      if (keys.some((k) => seen.has(k))) throw Error('Possible duplicate.')
      keys.forEach((k) => seen.add(k))
      stage.accepted.push(values)
    } catch (err) {
      stage.skipped.push('Row ' + (i + 2) + ' · ' + (err instanceof Error ? err.message : 'Invalid value.'))
    }
  }
  return stage
}
export function commitCsv(app: App, actor: AppActor, stage: CsvStage) {
  if (
    !stage.accepted.length ||
    stage.accepted.length > limits.imports ||
    app.id !== stage.id ||
    app.revision !== stage.revision
  )
    throw Error('Review an up-to-date CSV import first.')
  return change(
    app,
    actor,
    'write',
    'Imported ' + stage.accepted.length + ' records into ' + stage.table,
    (a) => {
      for (const values of stage.accepted) writeRow(a, actor, stage.table, values)
    },
    true,
  )
}
