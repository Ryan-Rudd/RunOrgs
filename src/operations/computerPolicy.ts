import { levels, type Employee, type Options, type Org } from '../model'

export type ComputerScope = 'computerPublic' | 'computerScratch'
export type ComputerMode = 'ask' | 'automatic' | 'blocked'
type Decision = { blocked: boolean; review: boolean; reason: string }

const deny = (reason: string): Decision => ({ blocked: true, review: true, reason })
const ask = (reason: string): Decision => ({ blocked: false, review: true, reason })
const permitted = (permission: unknown) => permission === undefined || permission === true
const requiresReview = (flag: unknown) => flag !== undefined && flag !== false

export function isComputerMode(value: unknown): value is ComputerMode {
  return value === 'ask' || value === 'automatic' || value === 'blocked'
}

/** Company imports and employee copies must not transfer automatic grants. */
export function clearComputerGrants(options?: Options) {
  if (!options) return
  if (options.workStyle === 'independent') delete options.workStyle
  if (options.computerPublic === 'automatic') delete options.computerPublic
  if (options.computerScratch === 'automatic') delete options.computerScratch
}

/**
 * Only for operations classified by the runtime. A policy result does not
 * authorize a destination, existing document, application or browser input.
 * The runtime must still check those targets, operation rules and leases.
 */
export function interactivePolicy(
  org: Pick<Org, 'settings' | 'autonomy' | 'paused'>,
  employee: Employee,
  action: string,
): Decision {
  if (org.paused || employee.paused || employee.archived) return deny('Employee or company unavailable')
  if (
    typeof employee.id !== 'string' ||
    !employee.id.trim() ||
    typeof employee.role !== 'string' ||
    !employee.role.trim()
  )
    return deny('Employee identity and role required')
  if (org.settings.employeeDesktop !== true) return deny('Company desktop access is off')
  const mode = employee.profile?.desktopMode
  const rights = employee.permissions
  if (rights !== undefined && (!rights || typeof rights !== 'object' || Array.isArray(rights)))
    return deny('Invalid employee permissions')
  if ((mode !== undefined && mode !== 'automatic' && mode !== 'always') || !permitted(rights?.computer))
    return deny('Employee desktop access is off')
  if (action !== 'read' && action !== 'search' && action !== 'scratch')
    return ask('Outside automatic computer access')

  const scratch = action === 'scratch'
  if (!permitted(rights?.[scratch ? 'files' : 'browse']))
    return deny(scratch ? 'File permission disabled' : 'Browsing permission disabled')
  const key: ComputerScope = scratch ? 'computerScratch' : 'computerPublic'
  const company = org.settings[key]
  const personal = rights?.[key]
  if (company === 'blocked') return deny('Blocked for the whole company')
  if (personal === 'blocked') return deny('Blocked for this employee')
  if ((company !== undefined && !isComputerMode(company)) || (personal !== undefined && !isComputerMode(personal)))
    return deny('Choose a valid computer policy')
  if (org.autonomy === 'Advisory' || employee.autonomy === 'Advisory') return ask('Advisory autonomy')
  if (!levels.includes(org.autonomy) || (employee.autonomy !== undefined && !levels.includes(employee.autonomy)))
    return ask('Choose a valid autonomy level')
  if (requiresReview(rights?.approval)) return ask('All employee proposals require approval')
  if (scratch && requiresReview(org.settings.approveFiles)) return ask('File approvals are required')
  // An unset company default allows individual grants. An explicit approval
  // requirement applies to everyone, even employees with earlier grants.
  if (company === 'ask') return ask('Required for the whole company')
  if (personal === 'ask') return ask('Required for this employee')
  const style = rights?.workStyle ?? org.settings.workStyle
  if (style !== undefined && style !== 'independent') return ask('Supervised work style')
  if (personal === 'automatic') return { blocked: false, review: false, reason: 'Employee setting' }
  if (company === 'automatic') return { blocked: false, review: false, reason: 'Company setting' }
  if (style === 'independent') return { blocked: false, review: false, reason: 'Independent work style' }
  return ask('No automatic access granted')
}
