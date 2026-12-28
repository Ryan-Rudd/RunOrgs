/** Local document helpers. Never evaluate formulae, follow relationships or load external images. */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [],
    cell = '',
    quoted = false
  const commit = () => {
    row.push(cell)
    cell = ''
    if (row.length > 256) throw new Error('A table can have up to 256 columns.')
  }
  const finish = () => {
    commit()
    rows.push(row)
    row = []
    if (rows.length > 10000) throw new Error('A table can have up to 10,000 rows.')
  }
  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (quoted && c === '"' && input[i + 1] === '"') {
      cell += '"'
      i++
    } else if (c === '"' && (quoted || !cell)) quoted = !quoted
    else if (!quoted && c === ',') commit()
    else if (!quoted && (c === '\n' || c === '\r')) {
      if (c === '\r' && input[i + 1] === '\n') i++
      finish()
    } else cell += c
  }
  if (quoted) throw new Error('The CSV contains an unfinished quoted field.')
  if (cell || row.length) finish()
  return rows
}

export const isImage = /^data:image\/(png|jpe?g|gif|webp);base64,/i
export const isAudio = /^data:audio\/(webm|mp4|mpeg|ogg|wav)(;codecs=[\w.,-]+)?;base64,/i

export function dataUrlBytes(data: string) {
  const binary = atob(data.substring(data.indexOf(',') + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function asDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read this file. Check its location and try again.'))
    reader.readAsDataURL(file)
  })
}

export function downloadBlob(name: string, blob: Blob) {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = name.replace(/[\\/:*?"<>|]/g, '_')
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 30000)
}

export function validName(name: string) {
  return !!name.trim() && !/[\\/]/.test(name) && !/^\.{1,2}$/.test(name.trim()) && name.length < 256
}
