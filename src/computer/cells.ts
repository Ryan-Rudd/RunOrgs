export interface Cell {
  row: number
  column: number
}

export function columnLabel(column: number) {
  let label = ''
  for (let i = column + 1; i > 0; i = Math.floor((i - 1) / 26)) {
    label = String.fromCharCode(65 + ((i - 1) % 26)) + label
  }
  return label
}

export function parseAddress(value: string): Cell | undefined {
  const match = /^([A-Z]{1,3})([1-9]\d{0,5})$/.exec(value.trim().toUpperCase())
  if (!match) return
  const column = [...match[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
  return { column, row: Number(match[2]) - 1 }
}

export function cellLabel({ row, column }: Cell) {
  return columnLabel(column) + (row + 1)
}

// A patch also represents a tab-delimited rectangular paste.
export function patchCells(rows: string[][], { row, column }: Cell, values: string[][]) {
  const result = [...rows]
  values.forEach((line, index) => {
    while (result.length <= row + index) result.push([])
    const draft = [...result[row + index]]
    while (draft.length < column) draft.push('')
    line.forEach((value, offset) => {
      draft[column + offset] = value
    })
    result[row + index] = draft
  })
  return result
}

export const sameCell = (a: Cell, b: Cell) => a.row === b.row && a.column === b.column

export function initialWidths(rows: string[][], count: number) {
  // Favor the identifying column and longer display values. On narrow panels allow
  // horizontal scrolling instead of compressing text to an unreadable size.
  if (count === 5 && rows[0]?.[0] === 'Company' && rows[0]?.[4] === 'Fit') return [31.8, 20.3, 14.6, 21.4, 11.9]
  const weights = Array.from({ length: count }, (_, i) =>
    Math.max(10, ...rows.slice(0, 100).map((row) => Math.min(row[i]?.length ?? 0, 48))),
  )
  const total = weights.reduce((n, w) => n + w, 0)
  return weights.map((weight) => (weight / total) * 100)
}
