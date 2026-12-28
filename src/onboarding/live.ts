import { initializeHermesEmployee } from '../people/records'
import { log, newOrg, uid, type Org } from '../model'
import { prepareTeam } from './templates'
import { defaultPolicy } from './policy'
import { localZone } from './options'
import { establishPlan } from '../business/founder/plan'

/** Create records for the owner-approved configuration only. The service owns
 * Hermes identity creation, browser allocation, and all employee responses. */
export function createHermesOrganization(draft: Org, ownerZone?: string, at = Date.now()): Org {
  const zone = draft.timezone || ownerZone || localZone
  const org: Org = {
    ...newOrg(draft.name.trim()),
    id: draft.id,
    demo: false,
    industry: draft.industry,
    logo: draft.logo,
    website: draft.website,
    description: draft.description,
    objective: draft.objective,
    autonomy: draft.autonomy,
    timezone: zone,
    currency: draft.currency || 'USD',
    stage: draft.stage || 'Idea',
    settings: { ...defaultPolicy, ...draft.settings, execution: 'hermes', spendingEnabled: false },
    panel: false,
    employees: draft.employees.map(
      ({ id, name, role, department, photo, managerId, autonomy, schedule, profile, permissions }) => ({
        id,
        name,
        role,
        department,
        photo,
        managerId,
        autonomy,
        schedule,
        permissions: { ...permissions },
        profile: { ...profile, computer: 'None' },
        status: 'Idle',
      }),
    ),
  }
  prepareTeam(org.employees, zone)
  delete org.settings.provider
  const departments = uid(),
    employees = uid()
  for (const [id, name] of [
    [departments, 'Departments'],
    [employees, 'Employees'],
    [uid(), 'Shared'],
  ]) {
    org.files.push({ id, name, type: 'folder', at })
  }
  const lead =
    org.employees.find((e) => !e.managerId && /^(Chief Executive Officer|CEO)$/i.test(e.role)) ??
    org.employees.find((e) => !e.managerId) ??
    org.employees[0]
  for (const e of org.employees) {
    const thread = initializeHermesEmployee(org, e, at)
    if (e === lead) org.chatId = thread.id
  }
  org.page = lead ? 'Chat' : 'Overview'
  org.lastEmployeeId = lead?.id
  if (org.objective)
    org.objectives.push({
      id: uid(),
      name: org.objective,
      at,
      employeeId: lead?.id,
      data: { priority: 'High', status: 'Active' },
    })
  if (org.description)
    org.knowledge.push({
      id: uid(),
      name: 'About ' + org.name,
      text: org.description,
      at,
      type: 'Company overview',
      data: { scope: 'Every employee' },
    })
  if (draft.founder) {
    establishPlan(org, { ...draft.founder.brief, idea: org.description?.trim() || draft.founder.brief.idea }, at)
    org.page = 'Business'
    org.settings.businessView = 'founder'
  }
  log(org, 'Organization created', 'Organization')
  return org
}
