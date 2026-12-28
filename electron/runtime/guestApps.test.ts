import { randomUUID } from 'node:crypto'
import { describe, it, expect } from 'vitest'
import { guestApp, guestAppAction, type GuestAppAction } from './guestApps'
import { DockerComputer } from './dockerComputer'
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
    await guest.provision()
    try {
      await guest.start(2, 2048)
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
      expect(writer.frame?.startsWith('/9j/')).toBe(true)
      expect((await step({ app: 'writer', op: 'select', line: 9 })).position).toBe(9)
      expect((await step({ app: 'writer', op: 'scroll', direction: 'down' })).position).toBe(29)
      expect((await step({ app: 'writer', op: 'verify' })).frame).toBeUndefined()
      const calc = await step(
        {
          app: 'calc',
          op: 'write',
          rows: [
            ['Name', 'Amount'],
            ['literal', '=1+1'],
            ...Array.from({ length: 60 }, (_, i) => ['item', String(i)]),
          ],
        },
        true,
      )
      expect(calc.path).toMatch(/^Documents\/Task-.*\.ods$/)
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
    } finally {
      await guest.stop(true)
      await guest.remove([])
    }
  },
  360000,
)
