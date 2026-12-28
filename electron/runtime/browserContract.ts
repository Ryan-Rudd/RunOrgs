import { z } from 'zod'
const ref = z
  .string()
  .min(1)
  .max(512)
  .refine((value) => !value.includes('\0'))
const viewer = z.string().uuid()
const identity = { orgId: ref, employeeId: ref, viewer }
const point = { x: z.number().int().min(0).max(1023), y: z.number().int().min(0).max(767) }
const input = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('click'), ...point }),
  z.strictObject({ kind: z.literal('move'), ...point }),
  z.strictObject({ kind: z.literal('scroll'), ...point, delta: z.number().min(-3000).max(3000) }),
  z.strictObject({ kind: z.literal('text'), text: z.string().min(1).max(512) }),
  z.strictObject({
    kind: z.literal('key'),
    key: z.enum([
      'Enter',
      'Tab',
      'Escape',
      'Backspace',
      'Delete',
      'ArrowUp',
      'ArrowDown',
      'ArrowRight',
      'ArrowLeft',
      'Home',
      'End',
      'PageUp',
      'PageDown',
    ]),
    shift: z.boolean().optional(),
  }),
])
export const browserCommand = z.discriminatedUnion('action', [
  z.strictObject({
    ...identity,
    action: z.enum(['status', 'stop', 'pause', 'resume', 'take', 'release', 'abandon']),
  }),
  z.strictObject({ ...identity, action: z.literal('start'), headed: z.boolean().optional() }),
  z.strictObject({
    ...identity,
    action: z.literal('frame'),
    version: z.number().int().nonnegative().optional(),
    thumbnail: z.boolean().optional(),
  }),
  z.strictObject({ ...identity, action: z.literal('navigate'), url: z.string().max(2048) }),
  z.strictObject({ ...identity, action: z.literal('input'), event: input }),
])
export type BrowserCommand = z.infer<typeof browserCommand>
export type ViewerAction = BrowserCommand extends infer Command
  ? Command extends BrowserCommand
    ? Omit<Command, 'orgId' | 'employeeId' | 'viewer'>
    : never
  : never
export type BrowserState = {
  state: 'Offline' | 'Starting' | 'Ready' | 'Reading' | 'Paused' | 'Owner controlling' | 'Disconnected'
  mine: boolean
  headed?: boolean
  notice?: string
  origin?: string
  frame?: string
  version?: number
  started?: number
}
