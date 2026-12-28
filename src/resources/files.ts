import type { FileItem } from '../model'
import { uid } from '../model'
import { asDataUrl, dataUrlBytes, downloadBlob, parseCsv, validName } from './documentIO'

const maxBytes = 5 * 1024 ** 2
const xlsxMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// Bound declared expanded size before passing a local workbook to the data-only reader.
function checkWorkbook(raw: ArrayBuffer) {
  const bytes = new DataView(raw)
  const error = new Error('Choose an unencrypted .xlsx file under 20 MB uncompressed.')
  let end = raw.byteLength - 22
  while (end >= 0 && end > raw.byteLength - 65558 && bytes.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0 || end <= raw.byteLength - 65558) throw error
  const count = bytes.getUint16(end + 10, true)
  if (!count || count > 1024) throw error
  let offset = bytes.getUint32(end + 16, true)
  let total = 0
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || bytes.getUint32(offset, true) !== 0x02014b50) throw error
    total += bytes.getUint32(offset + 24, true)
    if (total > 20 * 1024 ** 2 || bytes.getUint16(offset + 8, true) & 1) throw error
    offset +=
      46 +
      bytes.getUint16(offset + 28, true) +
      bytes.getUint16(offset + 30, true) +
      bytes.getUint16(offset + 32, true)
  }
}

export async function readWorkbook(raw: ArrayBuffer) {
  checkWorkbook(raw)
  const { default: Excel } = await import('exceljs')
  const workbook = new Excel.Workbook()
  await workbook.xlsx.load(raw)
  const sheets: Record<string, string[][]> = {}
  let cells = 0
  for (const sheet of workbook.worksheets) {
    if (
      sheet.state !== 'visible' ||
      /^(?:__proto__|prototype|constructor|password|api[_ -]?key|secret|access[_ -]?token|refresh[_ -]?token|card[_ -]?number|cvv|cvc)$/i.test(
        sheet.name,
      )
    )
      continue
    cells += sheet.rowCount * sheet.columnCount
    if (sheet.rowCount > 10000 || sheet.columnCount > 256 || cells > 100000) {
      throw new Error('Choose a smaller workbook with up to 100,000 cells.')
    }
    sheets[sheet.name] = Array.from({ length: sheet.rowCount }, (_, r) =>
      Array.from({ length: sheet.columnCount }, (_, c) => sheet.getCell(r + 1, c + 1).text),
    )
  }
  if (!Object.keys(sheets).length) throw new Error('This workbook has no visible sheets.')
  return sheets
}

export async function readUpload(file: File): Promise<FileItem> {
  if (!validName(file.name)) throw new Error('Choose a file with a shorter name and no slashes.')
  if (file.size > maxBytes) throw new Error('Choose a file up to 5 MB.')
  const item: FileItem = {
    id: uid(),
    name: file.name,
    at: Date.now(),
    mime: file.type,
    data: { bytes: file.size },
  }
  if (/\.xlsx$/i.test(file.name)) {
    item.sheets = await readWorkbook(await file.arrayBuffer())
    item.mime = xlsxMime
  } else if (/\.(txt|md|mdx|csv|json|xml|log|markdown)$/i.test(file.name) || file.type.startsWith('text/')) {
    item.text = await file.text()
    if (/\.csv$/i.test(file.name)) item.sheets = { Data: parseCsv(item.text) }
  } else {
    item.content = await asDataUrl(file)
  }
  return item
}

export async function exportWorkbook(sheets: Record<string, string[][]>) {
  const { default: Excel } = await import('exceljs')
  const workbook = new Excel.Workbook()
  for (const [name, rows] of Object.entries(sheets)) {
    const sheet = workbook.addWorksheet(name)
    for (const row of rows) sheet.addRow(row.map(String))
    sheet.columns.forEach((col) => {
      col.width = 24
    })
    sheet.getRow(1).font = { bold: true }
    sheet.views = [{ state: 'frozen', ySplit: 1 }]
  }
  return workbook.xlsx.writeBuffer()
}

export async function downloadFile(file: FileItem) {
  if (file.sheets && !/\.csv$/i.test(file.name)) {
    const bytes = await exportWorkbook(file.sheets)
    return downloadBlob(file.name.replace(/(?:\.xlsx)?$/i, '.xlsx'), new Blob([bytes], { type: xlsxMime }))
  }
  let data: BlobPart = file.text ?? ''
  if (file.content) data = dataUrlBytes(file.content)
  if (file.sheets) {
    data = Object.values(file.sheets)[0]
      .map((row) =>
        row
          .map((v) => {
            // Keep text as data when the CSV is opened by spreadsheet applications.
            const safe = /^\s*[=+@-]/.test(v) ? "'" + v : v
            return '"' + safe.replaceAll('"', '""') + '"'
          })
          .join(','),
      )
      .join('\r\n')
  }
  return downloadBlob(file.name, new Blob([data], { type: file.mime || 'application/octet-stream' }))
}
