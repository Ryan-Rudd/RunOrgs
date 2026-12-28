import { randomUUID } from 'node:crypto'
import { describe, it, expect } from 'vitest'
import { checkNamedArtifact, guestApp, guestAppAction, type GuestAppAction } from './guestApps'
import { DockerComputer, docker, localEngine } from './dockerComputer'
const name = () => 'runorgs-' + randomUUID().replaceAll('-', '')

describe('Scoped application controls', () => {
  it('rejects path overrides, arbitrary input, controls, oversized data, malformed rows and unsafe numbers', () => {
    const bad = [
      { app: 'writer', op: 'write', text: 'hello', name: 'Documents/owner.odt' },
      { app: 'calc', op: 'write', rows: [['A'], ['B', 'C']] },
      { app: 'calc', op: 'write', rows: [['x'.repeat(257)]] },
      { app: 'writer', op: 'write', text: '\u202e login' },
      { app: 'writer', op: 'write', text: '\x1b' },
      { app: 'writer', op: 'write', text: 'x'.repeat(24001) },
      { app: 'writer', op: 'select', line: 0 },
      { app: 'calc', op: 'scroll', direction: 'ctrl+s' },
      { app: 'calculator', op: 'calculate', left: 1, operator: '/', right: 0 },
      { app: 'calculator', op: 'calculate', left: 1, operator: '+', right: '4' },
      { app: 'calculator', op: 'key', key: 'Ctrl+C' },
      { app: 'terminal', op: 'write', text: 'testing' },
    ]
    for (const step of bad) expect(guestAppAction.safeParse(step).success).toBe(false)
  })
  it('bounds spreadsheet totals to rows present in the saved range', () => {
    const work = { app: 'calc', op: 'write', rows: [['Price'], ['0.1'], ['0.2'], ['0.30']] }
    const checkTotal = { column: 1, firstRow: 2, lastRow: 3, totalRow: 4 }
    expect(guestAppAction.safeParse({ ...work, checkTotal }).success).toBe(true)
    for (const invalid of [{ column: 2 }, { firstRow: 0 }, { lastRow: 1 }, { totalRow: 5 }, { totalRow: 2 }])
      expect(guestAppAction.safeParse({ ...work, checkTotal: { ...checkTotal, ...invalid } }).success).toBe(false)
  })
  it('requires a verified local session, a task and owner authorization', async () => {
    const valid = { app: 'writer', op: 'write', text: 'A literal scratch file' } as const
    const allow = () => {}
    await expect(guestApp('docker', 'http://remote', name(), 't1', valid, allow)).rejects.toThrow(/session/)
    await expect(guestApp('docker', 'unix:///test', 'wrong', 't1', valid, allow)).rejects.toThrow(/session/)
    await expect(
      guestApp('docker', 'unix:///test', name(), 't1', valid, () => {
        throw Error('suspended')
      }),
    ).rejects.toThrow(/suspended/)
    await expect(
      guestApp('docker', 'unix:///test', name(), 't1', { app: 'calc', op: 'verify' }, allow),
    ).rejects.toThrow(/first/)
  })
})
it.skipIf(!process.env.RUNORGS_TEST_GUEST_APPS)(
  'controls visible task-owned Writer, Calc and Calculator without targeting an existing window',
  async () => {
    const guest = new DockerComputer(name(), {
      image:
        process.env.RUNORGS_TEST_GUEST_APPS === 'legacy' ? 'runorgs-computer:1' : 'runorgs-computer:runorgs-v2',
    })
    const task = randomUUID()
    const step = (action: GuestAppAction, capture = false) => guest.appStep(task, action, () => {}, capture)
    const soak = process.env.RUNORGS_TEST_GUEST_APPS === 'soak'
    await guest.provision()
    try {
      // A 2 GiB guest hit the cgroup OOM killer at batch 19 when
      // keeping all 40 files plus the initial scratch windows open.
      await guest.start(2, soak ? 2560 : 2048)
      const calculator = await step(
        { app: 'calculator', op: 'calculate', left: 18, operator: '+', right: 24 },
        true,
      )
      expect(calculator.result).toBe('42')
      expect(calculator.frame?.startsWith('/9j/')).toBe(true)
      // Use the extended run separately on hosts with limited shared capacity.
      if (process.env.RUNORGS_TEST_GUEST_APPS === 'arithmetic') {
        for (const [left, operator, right, result] of [
          [11, '-', 18, '-7'],
          [33, '*', 7, '231'],
          [11, '/', 4, '2.75'],
          [0, '+', 0, '0'],
        ] as const) {
          const c = await step({ app: 'calculator', op: 'calculate', left, operator, right })
          expect(c.result).toBe(result)
          expect(c.frame).toBeUndefined()
        }
        return
      }
      const writer = await step(
        {
          app: 'writer',
          op: 'write',
          text: Array.from({ length: 60 }, (_, i) => 'Paragraph ' + (i + 1)).join('\n'),
        },
        true,
      )
      expect(writer.path).toMatch(/^Documents\/Task-.*\.odt$/)
      expect(
        (
          await step({
            app: 'writer',
            op: 'write',
            text: Array.from({ length: 60 }, (_, i) => 'Paragraph ' + (i + 1)).join('\n'),
          })
        ).path,
      ).toBe(writer.path)
      expect(writer.summary).toContain('reopened and verified 60 lines')
      expect(writer.frame?.startsWith('/9j/')).toBe(true)
      expect((await step({ app: 'writer', op: 'select', line: 9 })).position).toBe(9)
      expect((await step({ app: 'writer', op: 'scroll', direction: 'down' })).position).toBe(29)
      expect((await step({ app: 'writer', op: 'verify' })).frame).toBeUndefined()
      await expect(
        step({
          app: 'calc',
          op: 'write',
          rows: [['Price'], ['0.10'], ['0.20'], ['0.31']],
          checkTotal: { column: 1, firstRow: 2, lastRow: 3, totalRow: 4 },
        }),
      ).rejects.toThrow(/verified/)
      const calc = await step(
        {
          app: 'calc',
          op: 'write',
          rows: [
            ['Name', 'Amount'],
            ['literal', '=1+1'],
            ...Array.from({ length: 60 }, (_, i) => ['item', String(i)]),
            ['Total', '1770.00'],
          ],
          checkTotal: { column: 2, firstRow: 3, lastRow: 62, totalRow: 63 },
        },
        true,
      )
      expect(calc.path).toMatch(/^Documents\/Task-.*\.ods$/)
      expect(calc.summary).toContain('reopened and verified 63 rows. Total checked.')
      expect(calc.frame?.startsWith('/9j/')).toBe(true)
      expect((await step({ app: 'calc', op: 'select', row: 2, column: 2 })).position).toBe(2)
      expect((await step({ app: 'calc', op: 'scroll', direction: 'down' })).position).toBe(17)
      await expect(step({ app: 'calc', op: 'select', row: 90, column: 2 })).rejects.toThrow(/position/)
      await expect(guest.appStep(randomUUID(), { app: 'calc', op: 'verify' }, () => {}, true)).rejects.toThrow(
        /first/,
      )
      await expect(step({ app: 'writer', op: 'verify' }, true)).rejects.toThrow(/verified/)
      await guest.drainSteps()
      await expect(step({ app: 'calc', op: 'verify' }, true)).rejects.toThrow(/first/)
      await guest.request({
        op: 'spreadsheet',
        name: 'Documents/Named.ods',
        rows: [
          ['Item', 'Price'],
          ['Apples', '3.14'],
        ],
      })
      await guest.request({ op: 'document', name: 'Documents/Named.odt', text: 'Items\nApples' })
      const host = await localEngine()
      await expect(
        checkNamedArtifact(
          docker,
          host,
          guest.name,
          { op: 'document', name: 'Documents/Named.odt', text: 'wrong' },
          () => {},
        ),
      ).rejects.toThrow(/could not be verified/)
      const { rows } = await guest.request({ op: 'readSheet', name: 'Documents/Named.ods' })
      expect(rows).toEqual([
        ['Item', 'Price'],
        ['Apples', '3.14'],
      ])
      if (soak || process.env.RUNORGS_TEST_GUEST_APPS === 'repeated') {
        for (let i = 1; i <= 20; i++) {
          // The repeated test includes four cold boots. The soak test
          // deliberately keeps all 40 files open in a single guest.
          if (!soak && (i - 1) % 5 === 0) {
            await guest.stop()
            await guest.start(2, 2048)
          }
          const sheetName = 'Documents/Batch-' + i + '.ods'
          const batch = [
            ['Order', 'Item', 'Price'],
            [String(i), 'Lime', '0.10'],
            [String(i + 20), 'Apple', '0.20'],
            ['', 'Total', '0.30'],
          ]
          await guest.request({ op: 'spreadsheet', name: sheetName, rows: batch })
          const saved = await guest.request({ op: 'readSheet', name: sheetName })
          expect(saved.rows).toEqual(batch)
          await guest.request({
            op: 'document',
            name: 'Documents/Batch-' + i + '.odt',
            text: 'Orders ' + i + ' and ' + (i + 20) + '\nTotal 0.30',
          })
          if ((i - 1) % 5 === 0) {
            await checkNamedArtifact(
              docker,
              host,
              guest.name,
              { op: 'document', name: 'Documents/Named.odt', text: 'Items\nApples' },
              () => {},
            )
          }
        }
        expect((await guest.inspect()).oom).toBe(0)
      }
    } finally {
      await guest.stop(true)
      await guest.remove([])
    }
  },
  360000,
)
