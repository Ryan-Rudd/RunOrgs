import { createHash } from 'node:crypto'
import { freemem } from 'node:os'
import { z } from 'zod'
import type { Employee } from '../../../src/model'
import type { ExecutionOrg, LiveJob, Connection, RuntimeId } from '../types'
import type { Ledger } from '../ledger'
import { localReady } from './local'

const choice = z.enum(['hermes', 'local', 'auto']).optional()
const pin = z
  .string()
  .min(1)
  .max(300)
  .regex(/^[\w.\-/:@+]+$/)
  .optional()
const company = z.object({ runtimeGlobal: choice, runtime: choice })
const individual = z.object({
  runtimeDepartment: choice,
  runtime: choice,
  runtimeModel: pin,
  runtimeCoding: choice,
  runtimeVision: pin,
  runtimeResearch: pin,
  runtimePrivate: z.boolean().optional(),
  runtimeQuality: z.enum(['fast', 'balanced', 'thorough']).optional(),
  runtimeFallback: z.literal('local').optional(),
})

function settings(o: ExecutionOrg, e: Employee) {
  const c = company.safeParse(o.settings)
  const p = individual.safeParse(e.profile ?? {})
  if (!c.success || !p.success)
    throw Error('Invalid runtime preference. Review the employee and company defaults.')
  return { global: c.data.runtimeGlobal, company: c.data.runtime, ...p.data }
}

export function validateRuntimePreferences(o: ExecutionOrg) {
  for (const e of o.employees) settings(o, e)
}

type Request = { text: string; runtime?: RuntimeId; desktop?: boolean; deadline?: number }
export type RuntimeHistory = { reviewed: number; failed: number }
export function recentLocal(
  ledger: Ledger,
  orgId: string,
  employeeId: string,
  r: Connection,
): RuntimeHistory | undefined {
  if (!localReady(r)) return
  const route = stamp([r.provider, r.model, r.endpoint || ''])
  const rows = ledger.db
    .prepare(
      `
    SELECT state,json_extract(data,'$.needsReview') AS review FROM job
    WHERE org=? AND employee=? AND state IN ('completed','failed')
      AND json_extract(data,'$.runtime')='local'
      AND COALESCE(json_extract(data,'$.localOnly'),0)=0
      AND json_extract(data,'$.route')=?
    ORDER BY created DESC,rowid DESC LIMIT 12
  `,
    )
    .all(orgId, employeeId, route)
  return { reviewed: rows.length, failed: rows.filter((row) => row.review || row.state === 'failed').length }
}
const stamp = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

/** Resolve once on acceptance. Only an explicit choice of Automatic permits
 * resource or outcome signals to choose an engine, always on the approved model. */
export function selectRuntime(
  o: ExecutionOrg,
  e: Employee,
  input: Request,
  r: Connection,
  recent?: RuntimeHistory,
) {
  const p = settings(o, e)
  const coding =
    /\b(typescript|javascript|python|debug|refactor|software|unit test|code|coding|programming)\b/i.test(
      input.text,
    )
  const vision = /\b(screenshot|photo|image|visual)\b/i.test(input.text)
  const research = /\b(research|investigate|sources|citations|competitors|search the web)\b/i.test(input.text)
  const model = (vision && p.runtimeVision) || (research && p.runtimeResearch) || p.runtimeModel
  if (model && model !== r.model)
    throw Error('The employee requires a different model. Review the approved connection.')
  if (vision && p.runtimeVision && !r.vision) throw Error('This assignment requires a verified vision model.')
  const local = localReady(r)
  if (p.runtimePrivate && !local) throw Error('This employee requires a verified local Ollama model.')
  const layers = [
    ['Assignment', input.runtime],
    ['Coding preference', coding && p.runtimeCoding],
    ['Employee', p.runtime],
    ['Department', p.runtimeDepartment],
    ['Company', p.company],
    ['Global', p.global],
    ['Default', 'hermes'],
  ] as const
  const [source, preference] = layers.find(([, value]) => !!value)!
  const runtimeQuality = p.runtimeQuality ?? 'balanced'
  let runtime: RuntimeId = preference === 'local' ? 'local' : 'hermes'
  let reason: string = source
  if (preference === 'auto') {
    const lowMemory = freemem() < 1024 ** 3
    const shortDeadline =
      (input.deadline !== undefined && input.deadline - Date.now() <= 60_000) ||
      /\b(quickly|urgent|right away|immediately|asap)\b/i.test(input.text)
    const compact = runtimeQuality === 'fast' || lowMemory || shortDeadline
    const demanding =
      input.desktop ||
      e.profile?.desktopMode === 'always' ||
      vision ||
      research ||
      coding ||
      runtimeQuality === 'thorough' ||
      input.text.length > (compact ? 1800 : 900) ||
      /\b(counsel|surgeon|physician|auditor|compliance|financial officer)\b/i.test(e.role) ||
      /\b(analysis|legal|medical|financial|strategy|thorough|in.depth|compare|audit|delegate|review)\b/i.test(
        input.text,
      )
    const errors = !!recent && recent.reviewed >= 3 && recent.failed * 3 >= recent.reviewed
    if (local && (p.runtimePrivate || (!demanding && !errors))) {
      runtime = 'local'
      reason += p.runtimePrivate
        ? ' · local privacy restriction'
        : lowMemory
          ? ' · reduce worker overhead'
          : shortDeadline
            ? ' · time-sensitive assignment'
            : ' · short local assignment'
    } else {
      reason += !local ? ' · approved provider' : errors ? ' · recent local failures' : ' · complex assignment'
    }
  }
  if (p.runtimePrivate && runtime !== 'local') throw Error('Select RunOrgs Local for local-only inference.')
  if (runtime === 'local' && !local) throw Error('RunOrgs Local requires a verified loopback Ollama model.')
  const runtimePolicy = stamp([p, input.runtime, r.provider, r.endpoint, r.model, r.localDigest, runtime])
  return {
    runtime,
    runtimeReason: reason,
    runtimePolicy,
    runtimeQuality,
    runtimeOverride: input.runtime,
    runtimeFallback: p.runtimeFallback,
  }
}

export function validateRuntime(o: ExecutionOrg, e: Employee, job: LiveJob, route: Connection) {
  if (!route.ready) throw Error('The approved model connection is offline.')
  const p = selectRuntime(o, e, { text: job.text, runtime: job.runtimeOverride, desktop: !!job.desktop }, route)
  // Older durable jobs have no runtime metadata. Keep them strictly on Hermes.
  if (!job.runtimePolicy && !job.runtime && p.runtime === 'hermes') return
  // Auto can select Hermes because of recent failures. Historic quality must
  // never silently change a worker while a job is queued or under review.
  const signature = stamp([
    settings(o, e),
    job.runtimeOverride,
    route.provider,
    route.endpoint,
    route.model,
    route.localDigest,
    job.runtime,
  ])
  if (job.runtimePolicy !== signature || !job.runtime || job.runtimeQuality !== p.runtimeQuality)
    throw Error('The employee runtime changed. Submit a fresh assignment to approve it.')
}
