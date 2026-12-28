import { z } from 'zod'
import { environments } from './environments'
import { catalog } from './catalog'
import { networkPolicySchema, offlineNetwork } from './network'
import { desiredWorkstationSchema, parseWorkstation, workstationProfiles } from './planSettings'
import { extractRequirements, profileSuggestion } from './planRequirements'
import { allocate, preferredProfile } from './planResources'
import { selectImage } from './planSelection'
import type {
  Environment,
  PlanOptions,
  ResolvedProfile,
  ResolvedWorkstation,
  WorkstationAdvisor,
  WorkstationEmployee,
  WorkstationPlan,
} from './planTypes'

export * from './planTypes'
export * from './planSettings'
export { extractRequirements, requirementsSchema } from './planRequirements'

const unique = <T>(items: T[]) => [...new Set(items)]
const normalProfiles = ['fast', 'balanced', 'powerful'] as const
export function workstationImages(): string[] {
  return unique(
    (environments as readonly Environment[]).flatMap((env) => [
      env.image,
      ...Object.values(env.bundleImages ?? {}).filter((image): image is string => !!image),
    ]),
  )
}
export const workstationHintSchema = z
  .strictObject({
    preferredProfile: z.enum(normalProfiles).optional(),
    preferredApps: z
      .array(z.string().regex(/^[a-z][a-z0-9-]{0,63}$/))
      .max(12)
      .optional(),
  })
  .refine((h) => !!h.preferredProfile || !!h.preferredApps?.length)

const nameOf = (id: string) => workstationProfiles.find((p) => p.id === id)?.name ?? id
type Score = { setup: ResolvedWorkstation; score: number; missing: string[]; reason: string }

export function planWorkstation(employee: WorkstationEmployee, o: PlanOptions = {}): WorkstationPlan {
  const registry = o.catalog ?? catalog
  const parsed =
    o.desired !== undefined ? desiredWorkstationSchema.safeParse(o.desired) : parseWorkstation(employee.profile)
  const desired = parsed.data ?? { profile: 'automatic' as const }
  const revision = o.revision ?? 1
  let requirements
  const blocked: string[] = []
  if (!parsed.success) blocked.push('Review the invalid computer preferences before continuing.')
  if (!Number.isSafeInteger(revision) || revision < 1) blocked.push('Invalid configuration revision.')
  try {
    requirements = extractRequirements(employee, desired, registry, o.context)
  } catch {
    requirements = extractRequirements({ name: '', role: '' }, { profile: 'automatic' }, registry)
    blocked.push('Review incomplete or oversized software and resource requirements.')
  }
  const r = requirements
  const limitations: string[] = []
  const plan: WorkstationPlan = {
    version: 1,
    revision,
    desired,
    requirements: r,
    explanation: '',
    confidence: r.confidence,
    limitations,
    alternatives: [],
    rejected: [],
    blocked,
    hints: 'unused',
  }
  const disabled = employee.profile?.desktopMode === 'none'
  if (disabled) blocked.push('This employee’s computer is turned off.')
  if (r.architectures.length > 1) blocked.push('Conflicting CPU architecture requirements.')
  if (r.operatingSystems.length > 1) blocked.push('Conflicting operating system requirements.')
  if (r.requiredCapabilities.includes('desktop') && r.requiredCapabilities.includes('headless'))
    blocked.push('A desktop and headless-only execution cannot be combined.')
  if (
    desired.profile === 'specialized' &&
    !desired.environment &&
    !desired.apps?.length &&
    !desired.bundles?.length &&
    !r.hardware.length &&
    !r.operatingSystems.length &&
    !r.requiredApps.length
  )
    blocked.push('Choose a supported specialized environment or specify the required application.')
  const rawHints = o.hints === undefined ? profileSuggestion(employee) : o.hints
  const h = workstationHintSchema.safeParse(rawHints)
  // Hints score only software that was already selected independently. They
  // never introduce a new dependency, permission, host route or profile.
  const hints =
    h.success &&
    desired.profile === 'automatic' &&
    h.data.preferredApps?.every((id) => r.requiredApps.includes(id) || r.preferredApps.includes(id)) !== false
      ? h.data
      : undefined
  if (rawHints !== undefined) plan.hints = hints ? 'accepted' : 'ignored'
  const target = preferredProfile(r)
  const candidates: Score[] = []
  const profiles: readonly ResolvedProfile[] = desired.profile === 'automatic' ? normalProfiles : [desired.profile]
  const choices = (o.environments ?? environments).filter(
    (env) => !desired.environment || desired.environment === env.id,
  )
  if (!choices.length) blocked.push('The selected environment is not available from this provider.')
  const supplied = o.networkRules ?? [o.network]
  const policies = (supplied.length ? supplied : [undefined]).map(
    (p) => networkPolicySchema.safeParse(p).data ?? offlineNetwork,
  )
  if (desired.network) policies.push(desired.network)
  const mode = employee.profile?.desktopMode === 'always' ? 'always' : 'automatic'
  const weights = { fit: 1, efficiency: 1, startup: 1, compatibility: 1, ...o.weights }
  for (const key of Object.keys(weights) as (keyof typeof weights)[])
    if (!Number.isFinite(weights[key]) || weights[key] < 0 || weights[key] > 10)
      blocked.push('Check the ranking weights.')
  if (!blocked.length)
    for (const env of choices) {
      const image = selectImage(env, registry, desired, r, o)
      for (const profile of profiles) {
        const reject = (reason: string) => plan.rejected.push({ profile, environment: env.id, reason })
        if ('reason' in image) {
          reject(image.reason)
          continue
        }
        const allocation = allocate(profile, desired, r, o, mode)
        if ('reason' in allocation) {
          reject(allocation.reason)
          continue
        }
        const { hardware, resources, estimatedHourlyCost } = allocation
        const networkRules = env.id === 'debian12' || env.desktop === 'none' ? [offlineNetwork] : policies
        const network = networkRules.find((p) => p.mode === 'offline') ?? networkRules[0]
        const setup: ResolvedWorkstation = {
          version: 1,
          revision,
          profile,
          environment: env.id,
          os: env.os,
          osVersion: env.version,
          provider: 'docker',
          arch: o.host?.arch,
          desktop: env.desktop,
          image: image.image,
          digest: image.digest,
          apps: image.apps,
          bundles: image.bundles,
          hardware,
          resources,
          network,
          networkRules,
          browser: env.apps.includes('browser') ? 'persistent' : 'none',
          security: 'unprivileged',
          persistence: 'private-home',
          storage: { gib: hardware.storage, enforcement: 'monitored' },
          lifecycle: { mode, idleMinutes: hardware.idleMinutes },
          estimatedHourlyCost,
        }
        const measured = o.measurements?.[image.image]
        const startup =
          measured && measured.samples > 0 && Number.isFinite(measured.startupMs) && measured.startupMs > 0
            ? measured.startupMs
            : undefined
        const graphical =
          r.browser ||
          r.preferredApps.some((id) => ['calc', 'writer', 'impress', 'image-tools', 'vector'].includes(id))
        const preferHeadless =
          !graphical && (r.preferredApps.includes('structured-data') || r.desktop === 'headless')
        const compatibleDesktop = (env.desktop === 'none') === preferHeadless
        const rank = normalProfiles.findIndex((p) => p === profile)
        const distance = rank === -1 ? 0 : Math.abs(rank - normalProfiles.indexOf(target))
        const score =
          weights.fit * (40 - 16 * distance) +
          weights.compatibility *
            ((compatibleDesktop ? 16 : 0) - image.optionalMissing.length * 12 + (env.id === 'runorgs' ? 1 : 0)) -
          weights.efficiency *
            (hardware.cpu / 8 + hardware.memory / 8192 + Math.min(3, estimatedHourlyCost ?? 0)) +
          weights.startup * (startup ? 2 / (1 + startup / 1000) : 0) +
          (hints?.preferredProfile === profile ? (r.missing.length && profile === 'fast' ? 16 : 0.25) : 0) +
          (hints?.preferredApps?.filter((id) => image.apps.includes(id)).length ?? 0) * 0.1
        const reason = [
          nameOf(profile) + ' on ' + env.name,
          hardware.cpu + ' vCPU',
          hardware.memory + ' MiB',
          ...(startup ? [Math.round(startup) + ' ms measured startup'] : []),
          ...(image.optionalMissing.length
            ? ['optional tools unavailable: ' + image.optionalMissing.join(', ')]
            : []),
        ].join(' · ')
        candidates.push({ setup, score, missing: image.optionalMissing, reason })
      }
    }
  const [best, ...others] = candidates.sort((a, b) => b.score - a.score)
  if (!best) {
    if (!blocked.length) blocked.push(...unique(plan.rejected.map((a) => a.reason)))
    if (!blocked.length) blocked.push('No compatible workstation is available.')
    plan.confidence = 0
    plan.explanation = blocked[0]
    return plan
  }
  const s = best.setup
  plan.resolved = s
  plan.alternatives = others.map((c) => ({
    profile: c.setup.profile,
    environment: c.setup.environment,
    reason: c.reason,
  }))
  if (!o.host || !s.digest)
    limitations.push('Preview only. Confirm host capacity and the local image before startup.')
  if (!o.host?.arch && r.architectures.length)
    limitations.push('Confirm the required CPU architecture on the execution host.')
  if (s.network.mode === 'offline' && r.network.length)
    limitations.push('Network access is off. Approve the required websites separately.')
  if (r.accounts.length || r.integrations.length)
    limitations.push(
      'Connect approved accounts separately: ' + unique([...r.accounts, ...r.integrations]).join(', ') + '.',
    )
  if (best.missing.length) limitations.push('Optional tools unavailable: ' + best.missing.join(', ') + '.')
  if (r.missing.length) limitations.push('Add specific responsibilities to refine this estimate.')
  if (s.profile !== target && desired.profile === 'automatic')
    limitations.push(nameOf(target) + ' did not rank first under the current limits and preferences.')
  if (best.missing.length) plan.confidence = Math.min(0.6, plan.confidence)
  const tasks = unique(
    r.evidence
      .filter(
        (e) =>
          e.source !== 'role' &&
          e.source !== 'skills' &&
          e.source !== 'default' &&
          e.strength === 'preferred' &&
          s.apps.includes(e.key),
      )
      .map((e) =>
        e.reason
          .toLowerCase()
          .replace(/^python /, 'Python ')
          .replace(/^pdf /, 'PDF '),
      ),
  ).slice(0, 2)
  const appNames = s.apps
    .map((id) => registry.find((a) => a.id === id)?.name)
    .filter(Boolean)
    .slice(0, 4)
  const firstName = employee.name.trim().split(/\s+/)[0].slice(0, 60)
  const prefix = nameOf(s.profile)
  const purpose = tasks.length
    ? ' supports ' + (firstName ? firstName + '’s ' : '') + tasks.join(' and ')
    : r.missing.length
      ? ' is a starting point for everyday work'
      : s.desktop === 'none'
        ? ' runs background tasks without a graphical desktop'
        : ' fits the requested software'
  plan.explanation =
    prefix + purpose + '.' + (appNames.length ? ' Suggested tools include ' + appNames.join(', ') + '.' : '')
  return plan
}

// The callback is optional and supplied by a trusted caller. No network access,
// new model dispatch or employee credentials are available to this module.
export async function planWithHints(
  employee: WorkstationEmployee,
  o: PlanOptions = {},
  suggest?: WorkstationAdvisor,
): Promise<WorkstationPlan> {
  const first = planWorkstation(employee, o)
  if (
    !suggest ||
    first.hints !== 'unused' ||
    !first.resolved ||
    first.desired.profile !== 'automatic' ||
    first.confidence >= 0.8
  )
    return first
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const request = {
      capabilities: unique([
        ...first.requirements.requiredCapabilities,
        ...first.requirements.optionalCapabilities,
      ]),
      applications: first.resolved.apps,
      profiles: unique([first.resolved.profile, ...first.alternatives.map((a) => a.profile)]),
      intensity: first.requirements.intensity,
    }
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort()
        reject(Error('Advisor unavailable'))
      }, 1500)
    })
    const hints = await Promise.race([suggest(request, controller.signal), timeout])
    return planWorkstation(employee, { ...o, hints: hints ?? null })
  } catch {
    return { ...first, hints: 'unavailable' }
  } finally {
    clearTimeout(timer)
  }
}
