import { describe, expect, it, vi } from 'vitest'
import { catalog } from './catalog'
import { environments, imageApplications } from './environments'
import { offlineNetwork, permittedWebsite } from './network'
import {
  applyWorkstation,
  desiredWorkstationSchema,
  planWithHints,
  planWorkstation,
  readWorkstation,
  requirementsSchema,
  workstationImages,
  workstationKeys,
  type DesiredWorkstation,
  type PlanOptions,
  type WorkstationEmployee,
} from './plan'

const employee = (responsibilities: string, role = 'Coordinator'): WorkstationEmployee => ({
  name: 'Eden Ruiz',
  role,
  profile: { responsibilities },
})
const plan = (text: string, o: PlanOptions = {}) => planWorkstation(employee(text), o)
const desired = (values: Partial<DesiredWorkstation>): DesiredWorkstation => ({ profile: 'automatic', ...values })
const host = { cpu: 4, memory: 4096, arch: 'arm64' as const }
const digest = 'sha256:' + 'a'.repeat(64)
const images = (...tags: string[]) => Object.fromEntries(tags.map((tag) => [tag, digest]))
const installed = { host, imageDigests: images(...workstationImages()) }

describe('capabilities from the owner brief', () => {
  it('treats hosts as destinations only, separately from software, file formats and accounts', () => {
    const p = planWorkstation({
      ...employee(''),
      profile: {
        requiredSoftware: ['Firefox ESR', 'LibreOffice Calc'],
        fileFormats: ['XLSX', 'PDF'],
        requiredWebsites: ['windows.example.org', 'photoshop.example.org'],
        requiredIntegrations: ['Inventory system'],
      },
    })
    expect(p.requirements.requiredApps).toEqual(['browser', 'calc'])
    expect(p.requirements.formats).toEqual(['xlsx', 'pdf'])
    expect(p.requirements.integrations).toEqual(['Inventory system'])
    expect(p.requirements.operatingSystems).toEqual([])
    expect(p.resolved?.network).toEqual(offlineNetwork)
    expect(p.requirements.network).toEqual(['Public HTTPS'])
  })
  it('separates different responsibilities with the same title', () => {
    const frontend = planWorkstation(
      employee('Build interactive TypeScript websites. Check layouts in Firefox.', 'Software Engineer'),
      installed,
    )
    const backend = planWorkstation(
      employee(
        'Maintain Python import jobs with PostgreSQL client tools and virtual environments.',
        'Software Engineer',
      ),
      installed,
    )
    expect(frontend.resolved?.profile).toBe('powerful')
    expect(frontend.resolved?.apps).toEqual(
      expect.arrayContaining(['node', 'npm', 'typescript', 'git', 'browser']),
    )
    expect(backend.resolved?.apps).toEqual(expect.arrayContaining(['python', 'postgres', 'venv']))
    expect(backend.resolved?.apps).not.toContain('typescript')
    expect(backend.resolved?.digest).toBe(digest)
    expect(frontend.requirements.evidence.some((e) => e.key === 'typescript' && e.strength === 'required')).toBe(
      true,
    )
    expect(frontend.requirements.evidence.some((e) => e.key === 'git' && e.strength === 'preferred')).toBe(true)
  })
  it('uses identical work equivalently across departments and titles', () => {
    const tasks = 'Research repair costs and write short proposals with PDF references.'
    const setup = (role: string, department: string) =>
      planWorkstation({ ...employee(tasks, role), department }, installed).resolved
    expect(setup('Software Engineer', 'Engineering')).toEqual(setup('Guest concierge', 'Hospitality'))
  })
  it('starts ambiguous work at Balanced and reports uncertainty', () => {
    const p = planWorkstation(employee('Help out as needed.', 'Software Engineer'))
    expect(p.resolved?.profile).toBe('balanced')
    expect(p.requirements.missing.length).toBeGreaterThan(0)
    expect(p.resolved?.digest).toBeUndefined()
    expect(p.limitations.join(' ')).toMatch(/Preview/)
  })
  it('supports marketing and names accounts without creating or requesting a login', () => {
    const p = plan('Content research, proposals, social media management and slides.', installed)
    expect(p.resolved?.profile).toBe('balanced')
    expect(p.resolved?.apps).toEqual(expect.arrayContaining(['browser', 'writer', 'impress', 'image-tools']))
    expect(p.explanation).toContain('Eden')
    expect(p.requirements.accounts).toContain('Social media')
    expect(p.resolved?.network).toEqual(offlineNetwork)
    expect(p.limitations.join(' ')).toContain('Connect approved accounts')
  })
  it('uses a headless environment for light structured data transformations', () => {
    const p = plan('Process structured data without a graphical application requirement.', installed)
    expect(p.resolved).toMatchObject({ profile: 'fast', desktop: 'none', environment: 'alpine', browser: 'none' })
    expect(p.resolved?.apps).toEqual(expect.arrayContaining(['structured-data', 'python']))
  })
  it('keeps familiar tools optional and handles formats, recurring work and integration data', () => {
    const p = planWorkstation(
      { ...employee('Prepare letters.'), profile: { skills: ['Python'] } },
      {
        context: {
          formats: ['xlsx', 'pdf'],
          recurring: ['Send weekly slide decks'],
          integrations: ['Inventory'],
          storageGiB: 30,
        },
      },
    )
    expect(p.requirements.preferredApps).toContain('python')
    expect(p.requirements.requiredApps).not.toContain('python')
    expect(p.requirements.formats).toEqual(expect.arrayContaining(['xlsx', 'pdf']))
    expect(p.requirements.integrations).toEqual(['Inventory'])
    expect(p.resolved?.hardware.storage).toBe(30)
    expect(requirementsSchema.safeParse(p.requirements).success).toBe(true)
  })
  it('ignores optional and negated incompatible tools', () => {
    const p = plan('Use Firefox. Photoshop if available. No GPU. Do not use Playwright.')
    expect(p.blocked).toEqual([])
    expect(p.resolved?.desktop).toBe('xfce')
    expect(p.requirements.preferredApps).toContain('photoshop')
    expect(p.limitations.join(' ')).toContain('photoshop')
  })
  it('selects data dependencies and distinguishes spreadsheet automation from licensed macros', () => {
    const p = plan('Build a pandas financial model with data visualization.')
    expect(p.resolved?.apps).toEqual(expect.arrayContaining(['pandas', 'numpy', 'plot', 'python', 'calc']))
    expect(p.resolved?.image).toMatch(/data/)
    expect(plan('Maintain Excel VBA macros.').blocked.join(' ')).toMatch(/license.*VBA/i)
  })
  it('uses a compatible desktop when glibc is required and blocks explicit incompatible requests', () => {
    const p = plan('Batch file processing with glibc.')
    expect(p.resolved?.environment).not.toBe('alpine')
    expect(p.rejected.some((e) => e.environment === 'alpine' && e.reason.includes('musl'))).toBe(true)
    expect(
      plan('Must run a glibc binary.', { desired: desired({ environment: 'alpine' }) }).resolved,
    ).toBeUndefined()
  })
  it.each([
    ['Use an arm64 application on x86-64.', 'architecture'],
    ['A GPU is essential for these conversions.', 'GPU'],
    ['Use a Windows-only scheduler.', 'Windows'],
    ['Run macOS for final packaging.', 'macOS'],
    ['Must use Playwright.', 'automation'],
    ['Require a graphical desktop. Run headless only.', 'headless'],
    ['Needs a browser. Must run headless.', 'headless'],
    ['Use Ubuntu and Debian.', 'operating system'],
    ['Required software: HarborPro Desktop.', 'HarborPro Desktop'],
    ['Requires Photoshop.', 'photoshop'],
    ['Needs FFmpeg and TypeScript.', 'Conflicting'],
  ])('explains unmet constraints for %s', (text, reason) => {
    const p = plan(text, installed)
    expect(p.resolved).toBeUndefined()
    expect(p.blocked.join(' ')).toContain(reason)
    expect(p.confidence).toBe(0)
  })
})

describe('inventory and policy before ranking', () => {
  it('preserves explicit Linux release constraints even across compatible desktop profiles', () => {
    expect(plan('Use Debian 12.', installed).resolved?.environment).toBe('debian12')
    expect(plan('Run Ubuntu 24.04 LTS.', installed).resolved?.environment).toBe('ubuntu')
    expect(plan('Run Ubuntu 22.04.', installed).blocked.join(' ')).toContain('22.04')
  })
  it('does not repeat credential-like names from untrusted imports in errors or evidence', () => {
    for (const field of ['requiredSoftware', 'requiredIntegrations']) {
      const result = planWorkstation({ ...employee(''), profile: { [field]: ['Bearer example-token'] } })
      expect(result.resolved).toBeUndefined()
      expect(JSON.stringify(result)).not.toContain('example-token')
    }
  })
  it('resolves an existing Debian 12 installation without assuming other images are present', () => {
    const p = plan('Review PDFs and documents in Firefox.', { host, imageDigests: images('runorgs-computer:1') })
    expect(p.resolved).toMatchObject({
      environment: 'debian12',
      os: 'debian',
      osVersion: '12',
      digest,
      arch: 'arm64',
    })
    expect(p.resolved?.apps).toContain('writer')
    expect(p.resolved?.network.mode).toBe('offline')
    expect(plan('Use npm.', { host, imageDigests: images('runorgs-computer:1') }).resolved).toBeUndefined()
  })
  it('refuses missing or mutable image references and accepts an available superset', () => {
    expect(plan('Use npm.', { imageDigests: {} }).resolved).toBeUndefined()
    expect(
      plan('Use npm.', { imageDigests: { 'runorgs-computer:runorgs-development-v2': 'latest' } }).resolved,
    ).toBeUndefined()
    const data = 'runorgs-computer:ubuntu-data-v2'
    expect(plan('Use npm.', { imageDigests: images(data) }).resolved?.image).toBe(data)
  })
  it('never chooses a banned application even when it ships as part of a layer', () => {
    const p = plan('Run npm builds.', { policy: { blockedApps: ['postgres'] } })
    expect(p.resolved).toBeUndefined()
    expect(p.blocked.join(' ')).toContain('postgres')
    expect(plan('Validate data with pandas.', { policy: { blockedApps: ['numpy'] } }).resolved).toBeUndefined()
  })
  it('rejects a hypothetical unlicensed catalog entry even when the device can install it', () => {
    expect(
      plan('Use FFmpeg.', { catalog: catalog.map((a) => ({ ...a, requiresLicense: a.id === 'media' })) }).resolved,
    ).toBeUndefined()
  })
  it('never lets a known incompatible architecture win', () => {
    expect(plan('Use an amd64 binary.', installed).resolved).toBeUndefined()
    expect(
      plan('Use Python.', { ...installed, catalog: catalog.map((a) => ({ ...a, architectures: ['amd64'] })) })
        .resolved,
    ).toBeUndefined()
  })
  it('checks every resolved application against the registry and actual manifest for each environment', () => {
    for (const env of environments)
      for (const app of [...env.apps, ...(env.optionalApps ?? [])]) {
        const p = plan('', { ...installed, desired: desired({ environment: env.id, apps: [app] }) })
        expect(p.resolved?.apps, env.id + ' ' + app).toContain(app)
        const actual = imageApplications(env, p.resolved!.image)
        expect(actual.includes(app) || ['image-tools', 'text-diff', 'structured-data'].includes(app)).toBe(true)
      }
  })
  it('keeps explicit overrides and never silently substitutes a different environment', () => {
    const selected = desired({
      profile: 'custom',
      environment: 'ubuntu',
      cpu: 1.5,
      memory: 2580,
      storage: 17,
      idleMinutes: 6,
      priority: 8,
    })
    const p = plan('Proofread documents.', { ...installed, desired: selected, revision: 4 })
    expect(p.resolved).toMatchObject({
      profile: 'custom',
      environment: 'ubuntu',
      revision: 4,
      hardware: { cpu: 1.5, memory: 2580, storage: 17, idleMinutes: 6, priority: 8 },
    })
    expect(
      plan('Proofread documents.', {
        ...installed,
        desired: selected,
        policy: { allowedEnvironments: ['runorgs'] },
      }).resolved,
    ).toBeUndefined()
    expect(plan('Must use Firefox.', { desired: desired({ environment: 'alpine' }) }).resolved).toBeUndefined()
  })
  it('uses limited capacity for automatic work but never hides an explicit mismatch', () => {
    const small = { cpu: 0.5, memory: 768, storage: 5 }
    const p = plan('Compile TypeScript websites.', { host: small })
    expect(p.resolved).toMatchObject({ profile: 'fast', hardware: { cpu: 0.5, memory: 768, storage: 5 } })
    expect(
      plan('Compile TypeScript websites.', { host: small, desired: desired({ profile: 'powerful' }) }).resolved,
    ).toBeUndefined()
    expect(plan('Research competitors.', { host: small, desired: desired({ cpu: 1 }) }).resolved).toBeUndefined()
    expect(plan('Requires 30 GiB of storage.', { host: small }).resolved).toBeUndefined()
    expect(plan('Research competitors.', { host: { cpu: 2, memory: 0 } }).resolved).toBeUndefined()
  })
  it('bounds min, preferred and peak sizes under several host budgets', () => {
    for (const profile of ['fast', 'balanced', 'powerful', 'automatic'] as const)
      for (const cpu of [0.5, 1, 1.5, 2, 4, 8, 16])
        for (const memory of [512, 960, 1024, 2048, 3072, 8192]) {
          const p = plan('Build a website in TypeScript.', {
            host: { cpu, memory },
            desired: { profile },
            limits: { active: 2, cpu: 3, memory: 4096, storage: 20 },
          })
          if (!p.resolved) {
            expect(p.blocked.length).toBeGreaterThan(0)
            continue
          }
          const { resources: r, hardware: h } = p.resolved
          expect(r.minCpu <= h.cpu && h.cpu <= r.maxCpu && r.maxCpu <= Math.min(3, cpu)).toBe(true)
          expect(r.minMemory <= h.memory && h.memory <= r.maxMemory && r.maxMemory <= Math.min(4096, memory)).toBe(
            true,
          )
        }
  })
  it('enforces budgets, including permitted peak resources, and distinguishes unknown pricing', () => {
    const policy = { cpuHourlyRate: 1, memoryGiBHourlyRate: 1, maxHourlyCost: 4 }
    const d = desired({ profile: 'balanced' })
    expect(plan('', { policy, desired: d }).resolved?.estimatedHourlyCost).toBe(4)
    expect(plan('', { policy, desired: { ...d, burst: true } }).resolved).toBeUndefined()
    expect(plan('', { policy: { maxHourlyCost: 1 } }).resolved).toBeUndefined()
    expect(
      plan('', { policy: { allowAdaptive: false }, desired: { ...d, adaptive: true } }).resolved,
    ).toBeUndefined()
  })
  it('respects manual and measured choices independently of the profile', () => {
    const measurements = { 'runorgs-computer:ubuntu-v2': { startupMs: 140, samples: 4 } }
    expect(plan('Review documents.', { measurements }).resolved?.environment).toBe('ubuntu')
    expect(
      plan('Review documents.', { measurements, desired: { profile: 'fast', environment: 'runorgs' } }).resolved
        ?.environment,
    ).toBe('runorgs')
    expect(plan('Review documents.', { desired: { profile: 'specialized' } }).resolved).toBeUndefined()
    expect(plan('Use Ubuntu.', { desired: { profile: 'specialized' } }).resolved?.environment).toBe('ubuntu')
  })
  it('resolves the requested software bundle only when compatible', () => {
    expect(plan('', { desired: desired({ bundles: ['data'] }) }).resolved?.bundles).toContain('data')
    expect(plan('', { desired: desired({ bundles: ['design', 'development'] }) }).resolved).toBeUndefined()
    expect(plan('', { desired: desired({ apps: ['unknown-app'] }) }).resolved).toBeUndefined()
  })
  it('keeps network requests and restrictions distinct from grants', () => {
    const standard = { mode: 'standard' as const, approved: [], blocked: [] }
    const d = desired({ network: { mode: 'approved', approved: ['example.org'], blocked: [] } })
    const p = plan('Online research.', { desired: d, networkRules: [standard] })
    expect(permittedWebsite(p.resolved!.networkRules, 'example.org')).toBe(true)
    expect(permittedWebsite(p.resolved!.networkRules, 'example.net')).toBe(false)
    expect(plan('Online research.', { desired: d }).resolved?.network).toEqual(offlineNetwork)
    expect(
      plan('Online research.', {
        desired: desired({ network: standard }),
        networkRules: [standard, offlineNetwork],
      }).resolved?.network,
    ).toEqual(offlineNetwork)
  })
})

describe('safe persistence and optional model advice', () => {
  it('round-trips preferences separately from account, permission and desktop mode data', () => {
    const old = {
      desktopMode: 'always' as const,
      desktopPreset: 'professional' as const,
      responsibilities: 'Review records',
      unrelated: true,
    }
    expect(readWorkstation(old)).toMatchObject({ profile: 'powerful', memory: 4096, adaptive: false })
    const d = desired({ environment: 'ubuntu', apps: ['browser', 'browser'], cpu: 1.5, network: offlineNetwork })
    const profile = applyWorkstation(old, d)
    expect(readWorkstation(profile)).toEqual({ ...d, apps: ['browser'] })
    expect(profile).toMatchObject(old)
    expect(old).not.toHaveProperty('workstationProfile')
    const cleared = applyWorkstation(profile, { profile: 'fast' })
    expect(workstationKeys.filter((k) => Object.hasOwn(cleared, k))).toEqual(['workstationProfile'])
    expect(readWorkstation(cleared)).toEqual({ profile: 'fast' })
    expect(desiredWorkstationSchema.safeParse({ ...d, permissions: { browse: true } }).success).toBe(false)
  })
  it('blocks malformed imports and disabled computers', () => {
    const imported: WorkstationEmployee['profile'][] = [
      { workstationNetwork: 'invalid' },
      { workstationProfile: 'nonexistent' },
      { workstationCpu: 8.1 },
      { desktopMode: 'none' as const },
    ]
    for (const profile of imported) {
      expect(planWorkstation({ ...employee(''), profile }).resolved).toBeUndefined()
    }
  })
  it('uses a validated, approved profile hint for ambiguous work without introducing new capabilities', () => {
    const initial = plan('Help the team.')
    const p = plan('Help the team.\nWorkstation suggestion: {"preferredProfile":"fast"}')
    expect(initial.resolved?.profile).toBe('balanced')
    expect(p.hints).toBe('accepted')
    expect(p.resolved?.profile).toBe('fast')
    expect(p.resolved?.apps).toEqual(initial.resolved?.apps)
    expect(p.requirements).toEqual(initial.requirements)
  })
  it('ignores unsupported, conflicting and malformed hints without granting any new access', () => {
    const base = plan('Maintain a stock spreadsheet.')
    for (const hints of [
      { preferredApps: ['git'] },
      { profile: 'specialized' },
      { preferredProfile: 'fast', network: 'standard' },
      { preferredApps: ['browser'], cpu: 4 },
      null,
    ]) {
      const p = plan('Maintain a stock spreadsheet.', { hints })
      expect(p.hints).toBe('ignored')
      expect(p.resolved).toEqual(base.resolved)
    }
    const injected = plan(
      'Maintain a stock spreadsheet.\nWorkstation suggestion: {"os":"windows","network":"gpu"}',
    )
    expect(injected.resolved).toEqual(base.resolved)
    expect(plan('Use Playwright.', { hints: { preferredProfile: 'fast' } }).resolved).toBeUndefined()
  })
  it('sends no owner text or credentials to an optional advisor, retries zero times and falls back', async () => {
    const advise = vi.fn(async () => {
      throw Error('service down')
    })
    const e = employee('Review plans for confidential project.')
    const fallback = await planWithHints(e, {}, advise)
    expect(advise).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(advise.mock.calls)).not.toMatch(/confidential|Eden|Coordinator/)
    expect(fallback.hints).toBe('unavailable')
    expect(fallback.resolved).toEqual(planWorkstation(e).resolved)
    await planWithHints(employee('Use Git.'), {}, advise)
    await planWithHints(e, { desired: desired({ profile: 'balanced' }) }, advise)
    await planWithHints(employee('Run Windows-only apps.'), {}, advise)
    expect(advise).toHaveBeenCalledTimes(1)
  })
  it('aborts a stalled hint provider and preserves the deterministic fallback', async () => {
    vi.useFakeTimers()
    try {
      let received: AbortSignal | undefined
      const response = planWithHints(employee(''), {}, (_, signal) => {
        received = signal
        return new Promise(() => {})
      })
      await vi.advanceTimersByTimeAsync(1501)
      expect((await response).hints).toBe('unavailable')
      expect(received?.aborted).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
