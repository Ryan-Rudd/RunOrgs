import type JSZip from 'jszip'
import type { FileItem } from '../model'
import { asDataUrl, dataUrlBytes, downloadBlob, parseCsv, validName } from './documentIO'
import { readWorkbook } from './files'

export const fileLimit = 4 * 1024 ** 2
export const fileName = (path: string) => path.split('/').at(-1) || path
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'File operation failed.')
export const bytes = (size: number) =>
  size < 1024
    ? size + ' B'
    : size < 1024 ** 2
      ? (size / 1024).toFixed(1) + ' KiB'
      : (size / 1024 ** 2).toFixed(1) + ' MiB'

export async function encode(blob: Blob) {
  if (blob.size > fileLimit) throw Error('Choose a file up to 4 MiB.')
  return (await asDataUrl(blob)).split(',')[1]
}
export function checkUpload(name: string) {
  if (!validName(name) || name.startsWith('.') || /[\p{Cc}\p{Cf}]/u.test(name))
    throw Error('Choose a visible file name without slashes or control characters.')
}
export function contentOf(result: { content?: string }) {
  if (typeof result.content !== 'string') throw Error('File contents unavailable. Refresh and try again.')
  return result.content
}
export function downloadOriginal(name: string, content: string) {
  downloadBlob(fileName(name), new Blob([dataUrlBytes(content)], { type: 'application/octet-stream' }))
}

// Only read the office document body. Limit expanded bytes before XML parsing,
// including when a ZIP header understates the size. Ignore scripts and media.
async function officeXml(data: Uint8Array) {
  const { default: Zip } = await import('jszip')
  const zip = await Zip.loadAsync(data)
  const entry = zip.file('content.xml')
  if (!entry) throw Error('Missing document body.')
  const source = await new Promise<string>((resolve, reject) => {
    // JSZip documents internalStream, but its bundled declaration omits it.
    const file = entry as JSZip.JSZipObject & {
      internalStream(type: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array>
    }
    const stream = file.internalStream('uint8array')
    let size = 0
    let result = ''
    const decoder = new TextDecoder()
    stream
      .on('data', (chunk) => {
        size += chunk.byteLength
        if (size > 6 * 1024 ** 2) {
          stream.pause()
          reject(Error('Document is too large for preview.'))
        } else result += decoder.decode(chunk, { stream: true })
      })
      .on('error', reject)
      .on('end', () => resolve(result + decoder.decode()))
      .resume()
  })
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw Error('Unsupported document format.')
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  if (doc.querySelector('parsererror')) throw Error('Invalid document format.')
  return doc
}
const ns = 'urn:oasis:names:tc:opendocument:xmlns:'
const tableNs = ns + 'table:1.0'
const textNs = ns + 'text:1.0'
const officeNs = ns + 'office:1.0'
function officeText(body: Element) {
  return Array.from(body.getElementsByTagNameNS(textNs, '*'))
    .filter((p) => p.localName === 'p' || p.localName === 'h')
    .map((p) => p.textContent || '')
    .join('\n')
}
function officeSheets(body: Element) {
  const sheets: Record<string, string[][]> = Object.create(null)
  let budget = 100000
  for (const table of body.getElementsByTagNameNS(tableNs, 'table')) {
    const name = table.getAttributeNS(tableNs, 'name')
    if (!name || name in sheets || Object.keys(sheets).length >= 64) continue
    const rows: string[][] = []
    for (const row of table.getElementsByTagNameNS(tableNs, 'table-row')) {
      const columns: string[] = []
      for (const cell of row.children) {
        if (cell.namespaceURI !== tableNs || !['table-cell', 'covered-table-cell'].includes(cell.localName))
          continue
        const value = officeText(cell) || cell.getAttributeNS(officeNs, 'value') || ''
        const repeat = Number(cell.getAttributeNS(tableNs, 'number-columns-repeated') || 1)
        if (!Number.isSafeInteger(repeat) || repeat < 1 || columns.length + repeat > 256)
          throw Error('Sheet exceeds preview width.')
        for (let n = 0; n < repeat; n++) columns.push(value)
      }
      const count = Number(row.getAttributeNS(tableNs, 'number-rows-repeated') || 1)
      budget -= Math.max(1, columns.length) * count
      if (!Number.isSafeInteger(count) || count < 1 || rows.length + count > 10000 || budget < 0)
        throw Error('Sheet exceeds preview size.')
      for (let n = 0; n < count; n++) rows.push(columns)
    }
    sheets[name] = rows
  }
  if (!Object.keys(sheets).length) throw Error('No sheets to preview.')
  return sheets
}

export async function previewFile(name: string, content: string): Promise<FileItem> {
  const item: FileItem = { id: name, name }
  const ext = name.split('.').at(-1)?.toLowerCase() || ''
  const data = dataUrlBytes(content)
  if (data.length > fileLimit) throw Error('File too large to preview.')
  if (ext === 'xlsx') item.sheets = await readWorkbook(data.buffer)
  else if (ext === 'ods' || ext === 'odt') {
    const doc = await officeXml(data)
    const body = doc.getElementsByTagNameNS(officeNs, ext === 'ods' ? 'spreadsheet' : 'text')[0]
    if (!body) throw Error('Unsupported document format.')
    if (ext === 'ods') item.sheets = officeSheets(body)
    else item.text = officeText(body)
  } else if (
    [
      'txt',
      'md',
      'markdown',
      'csv',
      'tsv',
      'json',
      'xml',
      'log',
      'html',
      'htm',
      'yaml',
      'yml',
      'py',
      'js',
      'css',
      'ini',
    ].includes(ext)
  ) {
    item.text = new TextDecoder('utf-8', { fatal: true }).decode(data)
    if (ext === 'csv') item.sheets = { Data: parseCsv(item.text) }
  } else if (['png', 'jpeg', 'jpg', 'gif', 'webp'].includes(ext))
    item.content = 'data:image/' + (ext === 'jpg' ? 'jpeg' : ext) + ';base64,' + content
  else if (ext === 'pdf') item.content = 'data:application/pdf;base64,' + content
  return item
}
