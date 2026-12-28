import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { Check, ChevronDown, FileSpreadsheet, MousePointer2, Plus, Redo2, Undo2 } from 'lucide-react'
import type { FileItem } from '../model'
import { cellLabel, columnLabel, initialWidths, parseAddress, patchCells, sameCell, type Cell } from './cells'
import './sheet.css'

type Sheets = Record<string, string[][]>
type SheetProps = {
  file: FileItem
  onChange?: (sheets: Sheets) => void
  cursor?: number
  cursorName?: string
  activeTab?: string
  onTab?: (name: string) => void
}

const emptyRows: string[][] = []

export function Sheet({ file, onChange, cursor, cursorName, activeTab, onTab }: SheetProps) {
  const [local, select] = useState('')
  const sheets = file.sheets ?? {}
  const tabs = Object.keys(sheets)
  const current = activeTab ?? local
  const tab = tabs.includes(current) ? current : (tabs[0] ?? 'Sheet 1')
  const setTab = onTab ?? select
  function addSheet() {
    let i = tabs.length + 1
    while (tabs.includes('Sheet ' + i)) i++
    const name = 'Sheet ' + i
    onChange?.({ ...sheets, [name]: [[]] })
    setTab(name)
  }
  return (
    <div className="ro-sheet">
      <SheetGrid
        key={file.id + '/' + tab + '/' + Boolean(onChange)}
        title={file.name.replace(/\.(xlsx?|csv)$/i, '')}
        rows={sheets[tab] ?? emptyRows}
        change={onChange && ((rows) => onChange({ ...sheets, [tab]: rows }))}
        cursor={tab === tabs[0] ? cursor : undefined}
        cursorName={cursorName}
      />
      <div className="ro-sheet-tabs">
        {onChange && (
          <button type="button" title="Add worksheet" aria-label="Add worksheet" onClick={addSheet}>
            <Plus size={14} />
          </button>
        )}
        {tabs.map((name) => (
          <button key={name} type="button" aria-pressed={name === tab} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

type GridProps = {
  rows: string[][]
  title: string
  change?: (next: string[][]) => void
  cursor?: number
  cursorName?: string
}

const viewport = (width: number, height: number, offset: number, zoom: number) => {
  const font = Math.min(14, Math.max(10, width * 0.0198)) * zoom
  const rowHeight = Math.max(20, Math.min(36, Math.max(font * 2.1, (height - 21) / 20)))
  return { width, height, offset, font, rowHeight }
}

function SheetGrid({ rows, title, change, cursor, cursorName }: GridProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLInputElement>(null)
  const [focus, setFocus] = useState<Cell>({ row: 0, column: 0 })
  const [editing, setEditing] = useState<string | null>(null)
  const [formula, setFormula] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [widths, setWidths] = useState<Record<number, number>>({})
  const [name, setName] = useState<string | null>(null)
  const [size, setSize] = useState(() => viewport(500, 440, 0, 1))
  const expected = useRef(rows)
  const [past, setPast] = useState<string[][][]>([])
  const [future, setFuture] = useState<string[][][]>([])
  const count = useMemo(
    () => rows.reduce((n, r) => Math.max(n, r.length), rows.length <= 1 && !rows[0]?.length ? 5 : 1),
    [rows],
  )
  const defaults = useMemo(() => initialWidths(rows, count), [rows, count])
  const { rowHeight, font, width, height, offset } = size
  const columns = defaults.map(
    (w, i) => widths[i] ?? Math.max(50 * zoom, (Math.max(420 * zoom, width - 31, count * 72 * zoom) * w) / 100),
  )
  const start = Math.max(0, Math.floor(offset / rowHeight) - 4)
  const total = Math.max(100, rows.length + 20, focus.row + 1)
  const end = Math.min(total, start + Math.ceil(height / rowHeight) + 9)
  const value = rows[focus.row]?.[focus.column] ?? ''
  const editingCell = editing !== null

  useLayoutEffect(() => {
    const el = scroller.current!
    const resize = () => setSize(viewport(el.clientWidth, el.clientHeight, el.scrollTop, zoom))
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()
    return () => observer.disconnect()
  }, [zoom])

  useEffect(() => {
    // Workbooks may change in Files, another viewer or the task simulator.
    // Do not overwrite those changes with an undo snapshot from this viewer.
    if (expected.current !== rows) {
      expected.current = rows
      setPast([])
      setFuture([])
      setEditing(null)
      setFormula(null)
    }
  }, [rows])

  useEffect(() => {
    if (editingCell) editor.current?.focus()
  }, [editingCell])

  function move(cell: Cell) {
    const next = {
      row: Math.min(Math.max(0, cell.row), 9999),
      column: Math.min(Math.max(0, cell.column), count - 1),
    }
    setFocus(next)
    const el = scroller.current!
    // A virtualized row may not yet exist in the DOM.
    const x = columns.slice(0, next.column).reduce((sum, w) => sum + w, 0)
    const y = next.row * rowHeight
    el.scrollLeft = Math.min(x, Math.max(el.scrollLeft, x + columns[next.column] - width + 31))
    el.scrollTop = Math.min(y, Math.max(el.scrollTop, y + rowHeight - height + 21))
    el.focus({ preventScroll: true })
  }

  function commit(values: string[][]) {
    if (!change || (values.length === 1 && values[0].length === 1 && value === values[0][0])) return
    setPast([...past.slice(-24), rows])
    setFuture([])
    const next = patchCells(
      rows,
      focus,
      values.slice(0, 10000 - focus.row).map((r) => r.slice(0, 256 - focus.column)),
    )
    expected.current = next
    change(next)
  }

  function undo(redo: boolean) {
    const stack = redo ? future : past
    if (!change || !stack.length) return
    const old = stack[stack.length - 1]
    if (redo) {
      setPast([...past, rows])
      setFuture(future.slice(0, -1))
    } else {
      setPast(past.slice(0, -1))
      setFuture([...future, rows])
    }
    expected.current = old
    change(old)
  }

  function key(e: KeyboardEvent<HTMLDivElement>) {
    const { row, column } = focus
    const cmd = e.ctrlKey || e.metaKey
    if (cmd && e.key.toLowerCase() === 'c') {
      void navigator.clipboard.writeText(value)
    } else if (cmd && e.key.toLowerCase() === 'z') {
      undo(e.shiftKey)
    } else if (cmd || e.altKey) return
    else if (e.key === 'ArrowLeft') move({ row, column: column - 1 })
    else if (e.key === 'ArrowRight') move({ row, column: column + 1 })
    else if (e.key === 'ArrowUp') move({ row: row - 1, column })
    else if (e.key === 'ArrowDown') move({ row: row + 1, column })
    else if (change && (e.key === 'Enter' || e.key === 'F2')) setEditing(value)
    else if (change && (e.key === 'Delete' || e.key === 'Backspace')) commit([['']])
    else if (change && e.key.length === 1) setEditing(e.key)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  function resizeColumn(e: PointerEvent<HTMLSpanElement>, index: number) {
    const start = e.clientX
    const initial = columns[index]
    const handle = e.currentTarget
    handle.setPointerCapture(e.pointerId)
    handle.onpointermove = (event) =>
      setWidths((prev) => ({ ...prev, [index]: Math.max(42, initial + event.clientX - start) }))
    handle.onlostpointercapture = () => {
      handle.onpointermove = null
    }
  }

  const mouse =
    cursor === undefined
      ? undefined
      : {
          row: rows.length <= 1 ? 1 : 1 + ((cursor + 1) % Math.min(14, rows.length - 1)),
          column: Math.floor(cursor / 2) % Math.min(count, 4),
        }

  return (
    <>
      <div className="ro-sheet-title">
        <FileSpreadsheet size={20} className="ro-sheet-icon" />
        <strong title={title}>{title}</strong>
        <span title="Saved locally">
          <Check size={13} />
        </span>
        {change && (
          <>
            <button
              type="button"
              aria-label="Undo"
              title="Undo"
              onClick={() => undo(false)}
              disabled={!past.length}
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              aria-label="Redo"
              title="Redo"
              onClick={() => undo(true)}
              disabled={!future.length}
            >
              <Redo2 size={14} />
            </button>
          </>
        )}
        <label>
          <select aria-label="Zoom worksheet" value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
            {[0.8, 0.9, 1, 1.1, 1.25, 1.5, 2].map((v) => (
              <option value={v} key={v}>
                {Math.round(v * 100)}%
              </option>
            ))}
          </select>
          <ChevronDown size={11} />
        </label>
      </div>
      <div className="ro-formula">
        <input
          aria-label="Cell address"
          value={name ?? cellLabel(focus)}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') move(parseAddress(e.currentTarget.value) ?? focus)
            if (e.key === 'Escape') setName(null)
          }}
          onBlur={() => setName(null)}
        />
        <i aria-hidden>ƒx</i>
        <input
          aria-label="Cell value"
          readOnly={!change}
          value={formula ?? value}
          onChange={(e) => setFormula(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.stopPropagation()
              setFormula(null)
            }
          }}
          onBlur={() => {
            if (formula !== null) commit([[formula]])
            setFormula(null)
          }}
        />
      </div>
      <div
        className="ro-cells"
        role="grid"
        aria-label={title}
        aria-readonly={!change}
        aria-colcount={count}
        aria-rowcount={total}
        style={
          {
            '--sheet-row': rowHeight + 'px',
            fontSize: font,
            '--sheet-columns': '30px ' + columns.map((w) => w + 'px').join(' '),
          } as CSSProperties
        }
        ref={scroller}
        tabIndex={0}
        onKeyDown={key}
        onPaste={(e) => {
          if (editingCell || !change) return
          e.preventDefault()
          commit(
            e.clipboardData
              .getData('text/plain')
              .replace(/\r/g, '')
              .replace(/\n$/, '')
              .split('\n')
              .map((line) => line.split('\t')),
          )
        }}
        onScroll={(e) => {
          const next = e.currentTarget.scrollTop
          if (Math.abs(next - offset) > rowHeight) setSize({ ...size, offset: next })
        }}
      >
        <div className="ro-sheet-row ro-sheet-letters" role="row">
          <span role="presentation" />
          {columns.map((_, column) => (
            <div role="columnheader" key={column} data-selected={focus.column === column}>
              {columnLabel(column)}
              <span
                className="ro-sheet-handle"
                title="Drag to resize column"
                onPointerDown={(e) => resizeColumn(e, column)}
              />
            </div>
          ))}
        </div>
        <div className="ro-sheet-canvas" style={{ height: total * rowHeight }}>
          {Array.from({ length: Math.max(0, end - start) }, (_, i) => {
            const row = i + start
            return (
              <div
                role="row"
                key={row}
                aria-rowindex={row + 1}
                className="ro-sheet-row"
                data-heading={row === 0}
                style={{ position: 'absolute', top: row * rowHeight }}
              >
                <span role="rowheader" data-selected={focus.row === row}>
                  {row + 1}
                </span>
                {columns.map((_, column) => {
                  const cell = { column, row }
                  const text = rows[row]?.[column] ?? ''
                  const fit = rows[0]?.[column] === 'Fit' && ['High', 'Medium', 'Low'].includes(text)
                  const selected = sameCell(cell, focus)
                  return (
                    <div
                      role="gridcell"
                      aria-label={cellLabel(cell) + ' ' + text}
                      aria-selected={selected}
                      key={column}
                      title={text}
                      onClick={() => {
                        if (!selected || !editingCell) move(cell)
                      }}
                      onDoubleClick={() => {
                        if (change) setEditing(text)
                      }}
                    >
                      {selected && editingCell ? (
                        <input
                          ref={editor}
                          aria-label={'Edit ' + cellLabel(focus)}
                          value={editing}
                          onChange={(e) => setEditing(e.target.value)}
                          onBlur={() => {
                            commit([[editing]])
                            setEditing(null)
                          }}
                          onKeyDown={(e) => {
                            e.stopPropagation()
                            if (e.key === 'Escape') {
                              e.preventDefault()
                              setEditing(null)
                            }
                            if (e.key === 'Enter' || e.key === 'Tab') {
                              e.preventDefault()
                              move({
                                row: row + (e.key === 'Enter' ? 1 : 0),
                                column: column + (e.key === 'Tab' ? 1 : 0),
                              })
                            }
                          }}
                        />
                      ) : (
                        <span data-fit={fit ? text : undefined}>{text}</span>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
          {mouse && (
            <div
              className="ro-agent-cursor"
              aria-hidden
              style={{
                top: (mouse.row + 0.55) * rowHeight,
                left:
                  30 + columns.slice(0, mouse.column).reduce((n, w) => n + w, 0) + columns[mouse.column] * 0.67,
              }}
            >
              <MousePointer2 size={19} fill="currentColor" />
              <span>{cursorName}</span>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
