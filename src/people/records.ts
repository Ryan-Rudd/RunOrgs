import { log, uid, type Employee, type Org } from '../model'
import { initializeEmployee } from '../simulation/provision'
import { canReportTo } from './hierarchy'

export function validateEmployee(org: Org, draft: Employee) {
  if (!draft.name.trim() || !draft.role.trim()) return 'Enter a name and position.'
  if (!canReportTo(org.employees, draft.id, draft.managerId))
    return 'Choose an active manager outside this reporting branch.'
  const p = draft.profile
  if (
    p?.computer === 'Shared' &&
    !org.computers.some((c) => c.id === p.sharedComputer && c.status !== 'Terminated' && c.employeeId !== draft.id)
  ) {
    return 'Choose an available shared computer.'
  }
  if (
    ['Business hours', 'Custom schedule'].includes(draft.schedule || '') &&
    (p?.start || '09:00') === (p?.end || '17:00')
  )
    return 'Choose different start and end times.'
  return ''
}

export function newEmployee(org: Org, source?: Employee): Employee {
  const defaultManager = org.employees.find((e) => !e.archived && !e.managerId)
  return {
    id: uid(),
    name: source ? source.name + ' copy' : '',
    role: source?.role ?? '',
    status: 'Idle',
    department: source?.department,
    managerId: source?.managerId ?? defaultManager?.id,
    schedule: source?.schedule ?? 'Always available',
    model: source?.model,
    autonomy: source?.autonomy,
    profile: source ? { ...source.profile, email: '', files: [], tools: [] } : { computer: 'Dedicated' },
    permissions: source?.permissions ? { ...source.permissions } : {},
  }
}

export function saveEmployee(o: Org, draft: Employee, appoint = false) {
  const issue = validateEmployee(o, draft)
  if (issue) throw Error(issue)
  const { files, tools, ...profile } = draft.profile ?? {}
  const fields = {
    name: draft.name.trim(),
    role: draft.role.trim(),
    photo: draft.photo,
    department: draft.department?.trim(),
    managerId: draft.managerId,
    schedule: draft.schedule,
    model: draft.model,
    autonomy: draft.autonomy,
    profile,
    permissions: draft.permissions,
  }
  const original = o.employees.find((e) => e.id === draft.id)
  if (!appoint && !original) throw Error('Employee record is no longer available.')
  if (appoint && original) throw Error('This employee is already on the team.')
  // Access is stored at the resource. Only synchronize lists edited in the form.
  if (Array.isArray(files)) {
    for (const f of o.files) {
      if (f.trashed || files.includes(f.id) === !!f.shared?.includes(draft.id)) continue
      f.shared = files.includes(f.id) ? [...(f.shared ?? []), draft.id] : f.shared?.filter((id) => id !== draft.id)
    }
  }
  if (Array.isArray(tools)) {
    for (const tool of o.integrations) {
      if (tool.data?.status === 'Disconnected') continue
      const users = Array.isArray(tool.data?.employees) ? tool.data.employees : []
      if (tools.includes(tool.id) === users.includes(draft.id)) continue
      tool.data = {
        ...tool.data,
        employees: tools.includes(tool.id) ? [...users, draft.id] : users.filter((id) => id !== draft.id),
      }
    }
  }
  if (original) {
    const permissionChange =
      original.autonomy !== draft.autonomy ||
      JSON.stringify(original.permissions) !== JSON.stringify(draft.permissions)
    const oldName = original.name
    if (fields.name !== oldName) {
      for (const f of o.files)
        if (f.employeeId === original.id && f.type === 'folder' && f.name === oldName) f.name = fields.name
      for (const t of o.conversations)
        if (t.members.length === 1 && t.members[0] === original.id && t.title === oldName) t.title = fields.name
    }
    if (['None', 'Shared'].includes(String(fields.profile.computer))) release(o, original.id)
    Object.assign(original, fields)
    // An intentional session termination must survive unrelated profile edits.
    const terminated = o.computers.some((c) => c.employeeId === original.id && c.status === 'Terminated')
    initializeEmployee(o, terminated ? { ...original, profile: { ...profile, computer: 'None' } } : original)
    log(
      o,
      permissionChange ? 'Permissions updated for ' + fields.name : 'Employee updated · ' + fields.name,
      permissionChange ? 'Permissions' : 'Employee',
      draft.id,
    )
  } else {
    const created: Employee = { id: draft.id, status: 'Idle', ...fields }
    o.employees.push(created)
    initializeEmployee(o, created)
    log(o, 'Appointed ' + fields.name + ' · ' + fields.role, 'Employee', draft.id)
  }
}

function release(org: Org, id: string) {
  for (const c of org.computers.filter((c) => c.employeeId === id)) {
    delete c.employeeId
    c.controlled = false
    if (c.status !== 'Terminated') c.status = 'Idle'
    if (org.computerId === c.id) {
      delete org.computerId
      org.panel = false
    }
  }
}

export function retire(org: Org, id: string, remove = false) {
  const employee = org.employees.find((e) => e.id === id)
  if (!employee) return
  const managerId = employee.managerId
  release(org, id)
  for (const e of org.employees) if (e.managerId === id) e.managerId = managerId
  for (const item of [...org.departments, ...org.objectives])
    if (item.employeeId === id) item.employeeId = managerId
  for (const rel of org.relationships) rel.employees = rel.employees.filter((person) => person !== id)
  for (const item of [...org.integrations, ...org.vault, ...org.knowledge, ...org.files]) {
    if (Array.isArray(item.data?.employees))
      item.data.employees = item.data.employees.filter((person) => person !== id)
  }
  for (const f of org.files) if (f.shared) f.shared = f.shared.filter((person) => person !== id)
  for (const t of org.tasks) if (t.employeeId === id && t.status !== 'Complete') t.status = 'Paused'
  for (const c of org.conversations) {
    if (!c.members.includes(id)) continue
    if (c.members.length > 1) c.members = c.members.filter((m) => m !== id)
    else {
      c.archived = true
      if (c.id === org.chatId) {
        delete org.chatId
        org.page = 'Employees'
      }
    }
  }
  if (org.lastEmployeeId === id) delete org.lastEmployeeId
  employee.archived = true
  employee.paused = true
  log(org, (remove ? 'Removed ' : 'Archived ') + employee.name, 'Employee', id)
  if (remove) {
    // Preserve stable references for historical tasks and audit events.
    org.employees[org.employees.indexOf(employee)] = {
      id,
      name: 'Removed employee',
      role: 'Former employee',
      status: 'Offline',
      paused: true,
      archived: true,
      profile: { removed: true },
    }
  }
}
