import { describe, expect, it } from 'vitest'
import { cellLabel, parseAddress, patchCells } from './cells'
import { address, initialBrowser, navigate, parseInput, resolveAddress, sites } from './history'
import { browserFor, demoProvider, modifySession } from './provider'
import { demo } from '../simulation/demo'
import { tick } from '../simulation/scheduler'

describe('virtual computer', () => {
  it('requires control for direct changes and suspends simulated input until released', () => {
    const now = Date.now()
    const workspace = demo(now)
    const org = workspace.orgs[0]
    const pc = org.computers.find((c) => c.id === org.computerId)!
    const book = org.files.find((f) => f.id === pc.fileId)!
    const rows = book.sheets!.Prospects
    const before = rows[2][0]
    const change = () =>
      modifySession(org, pc.id, () => {
        rows[2][0] = 'Changed by owner'
      })
    change()
    expect(rows[2][0]).toBe(before)
    demoProvider.setControl(org, pc, true)
    change()
    expect(rows[2][0]).toBe('Changed by owner')
    expect(demoProvider.status(org, pc)).toBe('Owner controlling')
    tick(workspace, now + 200_000)
    expect(rows).toHaveLength(19)
    demoProvider.setControl(org, pc, false)
    tick(workspace, now + 201_000)
    expect(book.sheets!.Prospects).toHaveLength(20)
    expect(book.sheets!.Prospects[2][0]).toBe('Changed by owner')
  })
  it('respects paused employees, terminated machines and malformed local history', () => {
    const org = demo().orgs[0]
    const pc = org.computers.find((c) => c.id === org.computerId)!
    const employee = org.employees.find((e) => e.id === pc.employeeId)!
    employee.paused = true
    expect(demoProvider.status(org, pc)).toBe('Paused')
    pc.session = { browser: '{invalid' }
    expect(browserFor(org, pc)).toEqual(initialBrowser('sheet'))
    demoProvider.terminate(org, pc)
    demoProvider.setControl(org, pc, true)
    expect(pc.controlled).toBe(false)
    expect(demoProvider.status(org, pc)).toBe('Terminated')
  })
  it('uses bounded independent tab histories and routes external sites to the offline page', () => {
    const start = initialBrowser('sheet')
    const research = navigate(start, { kind: 'select', index: 1 })
    const detail = navigate(research, { kind: 'open', entry: address('research', 'Banyan Logistics') })
    expect(detail.tabs[0]).toEqual(start.tabs[0])
    const back = navigate(detail, { kind: 'back' })
    expect(back.tabs[1].index).toBe(0)
    expect(navigate(back, { kind: 'forward' })).toEqual(detail)
    const replaced = navigate(back, { kind: 'open', entry: sites.notes })
    expect(replaced.tabs[1].entries).toEqual([sites.research, sites.notes])
    expect(navigate(replaced, { kind: 'close', index: 0 }).active).toBe(0)
    expect(resolveAddress(parseInput('https://outside.example/')).app).toBe('offline')
    expect(resolveAddress(parseInput('Banyan Logistics'))).toEqual({ app: 'research', query: 'Banyan Logistics' })
  })
  it('updates a rectangular selection without mutating the undo snapshot', () => {
    const initial = [
      ['A', 'B'],
      ['1', '2'],
    ]
    const next = patchCells(initial, { row: 1, column: 1 }, [
      ['3', '4'],
      ['5', '6'],
    ])
    expect(next).toEqual([
      ['A', 'B'],
      ['1', '3', '4'],
      ['', '5', '6'],
    ])
    expect(initial).toEqual([
      ['A', 'B'],
      ['1', '2'],
    ])
    expect(cellLabel({ row: 20, column: 27 })).toBe('AB21')
    expect(parseAddress('ab21')).toEqual({ row: 20, column: 27 })
    expect(parseAddress('A0')).toBeUndefined()
  })
})
