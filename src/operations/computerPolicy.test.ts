import { beforeEach, expect, it } from 'vitest'
import { policy } from '../../electron/runtime/actions'
import { newOrg, type Org, type Employee } from '../model'
import { clearComputerGrants, interactivePolicy } from './computerPolicy'

let org: Org
let employee: Employee
beforeEach(() => {
  org = newOrg('Studio')
  org.settings.employeeDesktop = true
  employee = { id: 'writer', role: 'Writer', name: 'Lee', status: 'Idle' }
  org.employees.push(employee)
})
const decide = (action: string) => {
  const result = interactivePolicy(org, employee, action)
  expect(result.reason).toBeTruthy()
  if (result.blocked) expect(result.review).toBe(true)
  return result.blocked ? 'blocked' : result.review ? 'ask' : 'automatic'
}

it.each(['read', 'search', 'scratch'])('resolves the complete employee and company matrix for %s', (action) => {
  const key = action === 'scratch' ? 'computerScratch' : 'computerPublic'
  const modes = [undefined, 'ask', 'automatic', 'blocked'] as const
  const expected = [
    ['ask', 'ask', 'automatic', 'blocked'],
    ['ask', 'ask', 'ask', 'blocked'],
    ['automatic', 'ask', 'automatic', 'blocked'],
    ['blocked', 'blocked', 'blocked', 'blocked'],
  ]
  modes.forEach((company, i) => {
    if (company) org.settings[key] = company
    modes.forEach((person, j) => {
      employee.permissions = person ? { [key]: person } : {}
      expect(decide(action)).toBe(expected[i][j])
    })
  })
})

it('keeps employee grants separate from each other and from the company', () => {
  employee.permissions = { computerPublic: 'automatic' }
  const second = { ...employee, id: 'second', permissions: {} }
  expect(decide('search')).toBe('automatic')
  expect(decide('scratch')).toBe('ask')
  expect(interactivePolicy(org, second, 'search').review).toBe(true)
  expect(interactivePolicy(newOrg(), employee, 'read').blocked).toBe(true)
  expect(org.settings.computerPublic).toBeUndefined()
})

it('does not treat reading as creating a file or local drafting as browsing', () => {
  org.settings.computerPublic = org.settings.computerScratch = 'automatic'
  org.settings.approveFiles = true
  expect(decide('scratch')).toBe('ask')
  employee.permissions = { files: false }
  expect(decide('read')).toBe('automatic')
  expect(decide('search')).toBe('automatic')
  expect(decide('scratch')).toBe('blocked')
  employee.permissions = { browse: false }
  org.settings.approveFiles = false
  expect(decide('read')).toBe('blocked')
  expect(decide('search')).toBe('blocked')
  expect(decide('scratch')).toBe('automatic')
})

it('does not promote sensitive, unknown or malformed operation names', () => {
  org.settings.computerPublic = org.settings.computerScratch = 'automatic'
  for (const action of [
    'signIn',
    'private',
    'financial',
    'send',
    'delete',
    'install',
    'publish',
    'edit',
    'open',
    'readPrivate',
    'search ',
    'READ',
    '__proto__',
    '',
  ]) {
    expect(interactivePolicy(org, employee, action).review).toBe(true)
  }
})

it.each(['search', 'scratch'])('applies advisory and owner approval restrictions to %s', (action) => {
  org.settings.computerPublic = org.settings.computerScratch = 'automatic'
  org.autonomy = 'Advisory'
  employee.autonomy = 'Autonomous'
  expect(decide(action)).toBe('ask')
  org.autonomy = 'Delegated'
  employee.autonomy = 'Advisory'
  expect(decide(action)).toBe('ask')
  employee.autonomy = 'Supervised'
  employee.permissions = { approval: true }
  expect(decide(action)).toBe('ask')
  employee.permissions = { approval: 'false' }
  expect(decide(action)).toBe('ask')
  employee.permissions = { approval: false }
  expect(decide(action)).toBe('automatic')
})

it.each(['read', 'scratch'])('blocks %s when the company or employee is unavailable', (action) => {
  org.settings.computerPublic = org.settings.computerScratch = 'automatic'
  for (const restricted of [
    { paused: true },
    { archived: true },
    { permissions: { computer: false } },
    { permissions: { computer: 'true' } },
    { role: ' ' },
    { id: '' },
    { profile: { desktopMode: 'none' as const } },
  ]) {
    const result = interactivePolicy(org, { ...employee, ...restricted }, action)
    expect(result.blocked).toBe(true)
    expect(result.review).toBe(true)
  }
  org.paused = true
  expect(decide(action)).toBe('blocked')
  org.paused = false
  org.settings.employeeDesktop = false
  expect(decide(action)).toBe('blocked')
})

it('fails closed on invalid permission, mode and capability values', () => {
  org.settings.computerPublic = 'automatic'
  for (const value of ['auto', '', true, 0, ['automatic']]) {
    employee.permissions = { computerPublic: value }
    expect(decide('search')).toBe('blocked')
    employee.permissions = { browse: value === true ? 'true' : value }
    expect(decide('search')).toBe('blocked')
  }
  org.settings.computerPublic = 'auto'
  employee.permissions = { computerPublic: 'automatic' }
  expect(decide('read')).toBe('blocked')
})

it('strips grants on transfer without clearing hard restrictions', () => {
  const options = { computerPublic: 'automatic', computerScratch: 'blocked', approval: true }
  clearComputerGrants(options)
  expect(options).toEqual({ computerScratch: 'blocked', approval: true })
  const rights = { computerPublic: 'ask', computerScratch: 'automatic', browse: false }
  clearComputerGrants(rights)
  expect(rights).toEqual({ computerPublic: 'ask', browse: false })
})

const browse = { action: 'desktopResearch', url: 'https://example.org/', interactive: true } as const
const draft = { action: 'desktopApp', work: { app: 'writer', op: 'write', text: 'Notes' } } as const

it('keeps sign-in, private resume, offline reads and sensitive frame capture outside runtime grants', () => {
  expect(policy(org, employee, browse).review).toBe(true)
  expect(policy(org, employee, draft).review).toBe(true)
  org.settings.computerPublic = org.settings.computerScratch = 'automatic'
  expect(policy(org, employee, browse).review).toBe(false)
  expect(policy(org, employee, draft).review).toBe(false)
  expect(policy(org, employee, { ...browse, signIn: true }).review).toBe(true)
  expect(policy(org, employee, { ...browse, resumeBrowser: true }).review).toBe(true)
  expect(policy(org, employee, { action: 'desktopResearch', url: browse.url }).review).toBe(true)
  expect(policy(org, employee, { ...draft, frameReview: true }).review).toBe(true)
})

it('rechecks company domains and scoped operating rules on automatic browsing', () => {
  employee.permissions = { computerPublic: 'automatic', files: false }
  org.settings.approveFiles = true
  expect(policy(org, employee, browse).review).toBe(false)
  org.settings.desktopDomains = ['example.net']
  expect(() => policy(org, employee, browse)).toThrow()
  org.settings.desktopDomains = ['example.org']
  org.policies.push({
    id: 'review',
    name: 'Review pages',
    data: { action: 'browse', scope: 'e:writer', behavior: 'Require owner approval' },
  })
  expect(policy(org, employee, browse).review).toBe(true)
  org.policies[0].data!.behavior = 'Block'
  expect(() => policy(org, employee, browse)).toThrow()
})

it('changes the runtime approval stamp on every grant and revocation', () => {
  const initial = policy(org, employee, draft)
  employee.permissions = { computerScratch: 'automatic' }
  const granted = policy(org, employee, draft)
  expect(granted.stamp).not.toBe(initial.stamp)
  expect(granted.review).toBe(false)
  org.settings.computerScratch = 'ask'
  const revoked = policy(org, employee, draft)
  expect(revoked.stamp).not.toBe(granted.stamp)
  expect(revoked.review).toBe(true)
  org.settings.computerScratch = 'blocked'
  expect(() => policy(org, employee, draft)).toThrow()
})

it('lets an employee inherit or override work style without bypassing explicit restrictions', () => {
  org.settings.workStyle = 'independent'
  expect(decide('search')).toBe('automatic')
  expect(decide('scratch')).toBe('automatic')
  employee.permissions = { workStyle: 'supervised' }
  expect(decide('scratch')).toBe('ask')
  org.settings.workStyle = 'supervised'
  employee.permissions.workStyle = 'independent'
  expect(decide('search')).toBe('automatic')
  org.settings.computerPublic = 'ask'
  expect(decide('search')).toBe('ask')
  employee.permissions.computerScratch = 'blocked'
  expect(decide('scratch')).toBe('blocked')
  clearComputerGrants(employee.permissions)
  expect(employee.permissions.workStyle).toBeUndefined()
  expect(employee.permissions.computerScratch).toBe('blocked')
})
