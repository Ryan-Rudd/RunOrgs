import { z } from 'zod'
import { checkUpload, fileLimit, previewFile } from '../DriveContent'
import { exportWorkbook } from '../files'
import { parseCsv } from '../documentIO'
import type { IntegrationResponse } from '../../../electron/runtime/integration'

export type StagedFile = { name: string; content: string; preview: string; detail: string }
export type Selection = { stem: string; sheets?: Record<string, string[][]>; text?: string }
const encoder = new TextEncoder()
function bytes64(data: Uint8Array) {
  if (data.length > fileLimit) throw Error('Choose a smaller file. Company Drive supports up to 4 MiB.')
  let binary = ''
  for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(binary)
}
function asText(name: string, text: string, detail: string, preview = text): StagedFile {
  screen(name)
  screen(text)
  return { name, content: bytes64(encoder.encode(text)), preview: preview.slice(0, 2400), detail }
}

// Reject likely secrets instead of silently redacting operational data. Owner
// review is still required. No pattern can reliably identify every secret.
function screen(value: string) {
  if (
    value.includes('\x00') ||
    /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_|github_pat_|vcp_|[rs]k_(?:test|live)_|xox[bpa]-|sk-)[\w-]{8,}|\b(?:api[ _-]?key|password|access[ _-]?token|refresh[ _-]?token|client[ _-]?secret|authorization|card[ _-]?number|cvv)\s*(?:["']?\s*[:,=]|$)|\bBearer\s+[\w.-]{8,}/im.test(
      value,
    )
  )
    throw Error('Remove credentials, sensitive account fields and binary data before importing.')
}
export async function inspectSelection(name: string, raw: Uint8Array): Promise<Selection> {
  checkUpload(name)
  screen(name)
  if (!raw.length || raw.length > fileLimit || !/\.(csv|xlsx|ods|txt|md|markdown|odt)$/i.test(name))
    throw Error('Select a CSV, XLSX, ODS, TXT, Markdown or ODT file up to 4 MiB.')
  const stem = name.replace(/\.[^.]+$/, '').slice(0, 115)
  const result = await previewFile(name, bytes64(raw))
  if (result.sheets) {
    const names = Object.keys(result.sheets)
    if (!names.length) throw Error('This file has no readable tables.')
    for (const [name, rows] of Object.entries(result.sheets)) {
      screen(name)
      for (const row of rows) for (const cell of row) screen(cell)
    }
    return { stem, sheets: result.sheets }
  }
  if (!result.text?.trim()) throw Error('No document text found.')
  screen(result.text)
  return { stem, text: result.text }
}

// Transport cell strings only. Rebuild the selected sheet so hidden content,
// macros, links, formulas and other workbook parts are never copied to Drive.
export async function extract(selection: Selection, sheet: string, format: 'csv' | 'xlsx'): Promise<StagedFile> {
  const { stem, sheets, text } = selection
  if (!sheets && text)
    return asText(stem + '.txt', text, 'Plain text · ' + text.length.toLocaleString() + ' characters')
  if (!sheets || !Object.hasOwn(sheets, sheet)) throw Error('Select a table.')
  const rows = sheets[sheet]
  if (!rows.length || !rows.some((row) => row.some((cell) => cell.trim())))
    throw Error('The selected table is empty.')
  const width = Math.max(...rows.map((row) => row.length))
  if (rows.length * width > 100000) throw Error('Choose a smaller table with up to 100,000 cells.')
  let guarded = 0
  const clean = rows.map((row) =>
    row.map((value) => {
      screen(value)
      if (format === 'csv' && /^\s*[=+@-]/.test(value.normalize('NFKC')) && !/^[+-]?\d+(?:\.\d+)?$/.test(value)) {
        guarded++
        return "'" + value
      }
      return value
    }),
  )
  const prefix = stem + (Object.keys(sheets).length > 1 ? ' - ' + sheet : '')
  const preview = clean
    .slice(0, 6)
    .map((row) =>
      row
        .slice(0, 8)
        .map((c) => c.slice(0, 100))
        .join('  ·  '),
    )
    .join('\n')
    .slice(0, 2400)
  const detail =
    rows.length.toLocaleString() +
    ' rows × ' +
    width +
    ' columns · Data only' +
    (guarded ? ' · ' + guarded + ' potential formulas escaped' : '')
  if (format === 'xlsx') {
    const bytes = new Uint8Array(await exportWorkbook({ Data: clean }))
    return { name: prefix + '.xlsx', content: bytes64(bytes), preview, detail }
  }
  const csv = clean.map((row) => row.map((c) => '"' + c.replaceAll('"', '""') + '"').join(',')).join('\r\n')
  if (parseCsv(csv).length !== rows.length) throw Error('Could not verify the table.')
  return asText(prefix + '.csv', csv, detail, preview)
}

const chunks = (value: string, max: number) => {
  const parts: string[] = []
  let line = '',
    used = 0
  for (const c of value) {
    const n = encoder.encode(c).length
    if (used + n > max) {
      parts.push(line)
      line = ''
      used = 0
    }
    line += c
    used += n
  }
  parts.push(line)
  return parts
}
export type Mail = { from: string; to: string; subject: string; body: string }
export function mailDraft(input: Mail, id: string, now: Date): StagedFile {
  const { from, to, subject, body } = input
  if (![from, to].every((s) => s.length <= 254 && z.email().safeParse(s).success && !/[\p{Cc}\p{Cf}]/u.test(s)))
    throw Error('Enter one plain sender address and one recipient address.')
  if (
    !subject.trim() ||
    subject.length > 240 ||
    /[\p{Cc}\p{Cf}]/u.test(subject) ||
    !body.trim() ||
    body.length > 50000
  )
    throw Error('Enter a single-line subject and plain message.')
  for (const value of [from, to, subject, body]) screen(value)
  const words = chunks(subject, 42)
    .map((s) => '=?UTF-8?B?' + bytes64(encoder.encode(s)) + '?=')
    .join('\r\n ')
  const content = bytes64(encoder.encode(body.replace(/\r\n?|\n/g, '\r\n')))
    .match(/.{1,76}/g)!
    .join('\r\n')
  const mime = [
    'X-Unsent: 1',
    'Date: ' + now.toUTCString().replace(/GMT$/, '+0000'),
    'Message-ID: <' + id + '@runorgs.invalid>',
    'From: ' + from,
    'To: ' + to,
    'Subject: ' + words,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    content,
    '',
  ].join('\r\n')
  return asText(
    'Message draft ' + id.slice(0, 8) + '.eml',
    mime,
    'Unsent email · No mailbox access',
    from + ' → ' + to + '\n' + subject + '\n\n' + body,
  )
}
export type Visit = { title: string; start: string; end: string; location: string; notes: string }
const stamp = (date: Date) =>
  date
    .toISOString()
    .replace(/[:-]/g, '')
    .replace(/\.\d+Z$/, 'Z')
const escapeIcs = (value: string) =>
  value
    .replaceAll('\\', '\\\\')
    .replace(/\r\n?|\n/g, '\\n')
    .replace(/[,;]/g, '\\$&')
function local(value: string) {
  const d = new Date(value)
  if (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) ||
    !Number.isFinite(+d) ||
    new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) !== value
  )
    throw Error('Choose a valid local date and time.')
  return d
}
export function calendarFile(input: Visit, id: string, now: Date): StagedFile {
  const { title, location, notes } = input
  if (!title.trim() || title.length > 240 || location.length > 300 || notes.length > 4000)
    throw Error('Enter a short event title, location and notes.')
  const start = local(input.start),
    end = local(input.end)
  if (+end <= +start) throw Error('End must be after start.')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RunOrgs//Calendar//EN',
    'BEGIN:VEVENT',
    'UID:' + id + '@runorgs.invalid',
    'DTSTAMP:' + stamp(now),
    'DTSTART:' + stamp(start),
    'DTEND:' + stamp(end),
    'SUMMARY:' + escapeIcs(title),
    'LOCATION:' + escapeIcs(location),
    'DESCRIPTION:' + escapeIcs(notes),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
  const ics = lines.map((line) => chunks(line, 74).join('\r\n ')).join('\r\n')
  const preview = [
    title,
    start.toLocaleString() + ' – ' + end.toLocaleString(),
    start.toISOString() + ' – ' + end.toISOString(),
    location,
    notes,
  ].join('\n')
  return asText('Calendar event ' + id.slice(0, 8) + '.ics', ics, 'Single event · UTC · No invitations', preview)
}
export function snapshot(result: IntegrationResponse, now: Date) {
  const detail = 'Read ' + now.toISOString() + ' · Snapshot only'
  if (result.provider === 'GitHub')
    return asText(
      'Repository ' + result.repository.replace('/', '-') + '.txt',
      [
        result.repository,
        'Open issues and pull requests · ' + result.openItems,
        'Archived · ' + (result.archived ? 'yes' : 'no'),
        'Updated · ' + result.updatedAt,
      ].join('\n'),
      detail,
    )
  if (result.provider === 'Vercel')
    return asText(
      'Vercel projects ' + now.getTime() + '.txt',
      [
        'Vercel · Up to 10 project names',
        now.toISOString(),
        ...result.projects,
        result.projects.length ? '' : 'No projects in this response.',
      ].join('\n'),
      detail,
    )
  const items = (list: typeof result.available) =>
    list.map((i) => i.amount + ' ' + i.currency.toUpperCase()).join(', ') || 'None returned'
  return asText(
    'Stripe test balance ' + now.getTime() + '.txt',
    [
      'Stripe · Test mode only · Amounts in currency minor units',
      now.toISOString(),
      'Available · ' + items(result.available),
      'Pending · ' + items(result.pending),
    ].join('\n'),
    detail,
  )
}
