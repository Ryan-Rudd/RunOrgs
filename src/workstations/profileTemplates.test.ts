import { describe, expect, it } from 'vitest'
import { newOrg, uid } from '../model'
import { applyWorkstation, readWorkstation } from './planSettings'
import {
  appendTemplate,
  applyTemplate,
  readTemplates,
  replacePreferences,
  resourceIssue,
} from './profileTemplates'

function sample() {
  const org = newOrg('Studio')
  const shared = uid()
  org.files = [{ type: 'folder', name: 'Shared', id: shared }]
  const profile = applyWorkstation(
    {
      desktopMode: 'automatic',
      password: 'synthetic',
      privateKey: 'synthetic',
      files: ['synthetic'],
      tools: ['synthetic'],
      runtimeModel: 'synthetic',
      email: 'synthetic',
      browserCookies: 'synthetic',
    },
    {
      profile: 'custom',
      environment: 'runorgs',
      apps: ['writer'],
      bundles: ['sales'],
      desktop: 'xfce',
      memory: 2048,
      adaptive: true,
      minMemory: 512,
      maxMemory: 4096,
      cpu: 1.5,
      idleMinutes: 12,
      priority: 5,
      network: { mode: 'approved', approved: ['synthetic.org'], blocked: [] },
    },
  )
  return { org, profile, shared }
}
describe('Company workstation snapshots', () => {
  it('keeps explicit setup and lifecycle, without copying employee secrets, permissions or domain exceptions', () => {
    const { org, profile, shared } = sample()
    const t = appendTemplate(org, profile, 'Marketing workstation', [shared])
    expect(JSON.stringify(org.settings.workstationTemplates)).not.toContain('synthetic')
    expect(t.folders).toEqual([shared])
    const next = applyTemplate(org, { email: 'destination', computer: 'None' }, t.id, t.version)
    expect(readWorkstation(next)).toEqual(t.desired)
    expect(next).toMatchObject({
      email: 'destination',
      computer: 'None',
      desktopMode: 'automatic',
      workstationTemplateVersion: 1,
    })
    expect(next.files).toBeUndefined()
    expect(readWorkstation(next).network).toBeUndefined()
    expect(org.files[0].shared).toBeUndefined()
    expect(() => applyTemplate(newOrg('Elsewhere'), {}, t.id, t.version)).toThrow(/available/)
    org.files[0].trashed = true
    expect(() => applyTemplate(org, {}, t.id, t.version)).toThrow(/folder/)
  })
  it('appends immutable versions and guards stale writes, preserving restrictions on explicit updates', () => {
    const { org, profile } = sample()
    const one = appendTemplate(org, profile, 'Sales workstation', [])
    const current = applyTemplate(
      org,
      { workstationNetwork: JSON.stringify({ mode: 'offline', approved: [], blocked: [] }) },
      one.id,
      1,
    )
    const two = appendTemplate(org, { ...profile, workstationCpu: 2 }, '', [], one)
    expect(() => appendTemplate(org, profile, '', [], one)).toThrow(/latest/)
    expect(() => appendTemplate(org, profile, 'sales workstation', [])).toThrow(/different/)
    expect(readTemplates(org)).toEqual([two, one])
    expect(two.id).toBe(one.id)
    expect(readWorkstation(current).cpu).toBe(1.5)
    const updated = applyTemplate(org, current, two.id, two.version)
    expect(readWorkstation(updated)).toMatchObject({ cpu: 2, network: { mode: 'offline' } })
    expect(replacePreferences(updated, { profile: 'fast' }).workstationTemplateId).toBeUndefined()
    const offline = appendTemplate(org, current, 'Offline sales', [])
    expect(readWorkstation(applyTemplate(org, profile, offline.id, 1)).network?.mode).toBe('offline')
  })
  it('rejects malformed snapshots, unsafe folders, invalid resources and unknown software', () => {
    const { org, profile } = sample()
    const privateFolder = uid()
    org.files.push({ id: privateFolder, name: 'Shared', employeeId: uid(), type: 'folder' })
    expect(() => appendTemplate(org, profile, 'Team', [privateFolder])).toThrow(/folders/)
    expect(() => appendTemplate(org, profile, 'sk-test', [])).toThrow(/descriptive/)
    expect(() => appendTemplate(org, { ...profile, workstationApps: ['untrusted'] }, 'Team', [])).toThrow(/apps/)
    expect(() => appendTemplate(org, { ...profile, workstationMemory: 8192 }, 'Team', [])).toThrow(/memory/)
    expect(resourceIssue({ profile: 'custom', adaptive: true, cpu: 2, minCpu: 3 })).toMatch(/CPU/)
    const t = appendTemplate(org, profile, 'Team', [])
    org.settings.workstationTemplates = [
      '[]',
      'oops',
      JSON.stringify({ ...t, password: 'synthetic' }),
      JSON.stringify({ ...t, desired: { ...t.desired, bundles: ['unsupported'] } }),
    ]
    expect(readTemplates(org)).toEqual([])
  })
})
