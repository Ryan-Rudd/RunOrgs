import { uid, log, type Org, type Owner, type Employee } from '../model'

const dedicated = (e: Employee) => !/^shared$|^none$|^no computer$/i.test(String(e.profile?.computer))

export function initializeEmployee(o: Org, e: Employee, id: () => string = uid, now = Date.now()) {
  if (e.department && !o.departments.some((d) => d.name === e.department)) {
    o.departments.push({ id: id(), name: e.department, employeeId: e.id, at: now })
    const root = o.files.find((f) => f.type === 'folder' && !f.parentId && f.name === 'Departments')
    if (root && !o.files.some((f) => f.parentId === root.id && f.name === e.department)) {
      o.files.push({ id: id(), name: e.department, parentId: root.id, type: 'folder', at: now })
    }
  }
  if (
    !o.conversations.some((c) => !c.archived && !c.relationId && c.members.length === 1 && c.members[0] === e.id)
  ) {
    o.conversations.push({ id: id(), members: [e.id], messages: [] })
  }
  if (dedicated(e) && !o.computers.some((c) => c.employeeId === e.id && c.status !== 'Terminated')) {
    const prefix = (e.department || e.role).replace(/\s+/g, '-')
    let count = 1
    while (o.computers.some((c) => c.name === prefix + '-' + String(count).padStart(2, '0'))) count++
    o.computers.push({
      id: id(),
      name: prefix + '-' + String(count).padStart(2, '0'),
      employeeId: e.id,
      status: e.status,
      started: now,
      config: { access: String(e.profile?.computer ?? 'Dedicated') },
    })
  }
  if (!o.files.some((f) => f.employeeId === e.id && f.type === 'folder')) {
    const parentId = o.files.find((f) => !f.parentId && f.name === 'Employees' && f.type === 'folder')?.id
    if (parentId) o.files.push({ id: id(), parentId, name: e.name, at: now, type: 'folder', employeeId: e.id })
  }
}

export function prepare(o: Org, id: () => string, now: number) {
  for (const name of ['Departments', 'Employees', 'Shared']) {
    if (!o.files.some((f) => f.type === 'folder' && f.name === name && !f.parentId)) {
      o.files.push({ id: id(), name, type: 'folder', at: now })
    }
  }

  for (const e of o.employees) initializeEmployee(o, e, id, now)
  const parentId = o.files.find((f) => f.name === 'Departments' && f.type === 'folder')?.id
  for (const dept of o.departments) {
    if (!o.files.some((f) => f.parentId === parentId && f.name === dept.name)) {
      o.files.push({ id: id(), name: dept.name, type: 'folder', parentId, at: now })
    }
  }

  const lead = o.employees.find((e) => !e.archived && !e.managerId) ?? o.employees.find((e) => !e.archived)
  const thread = lead && o.conversations.find((c) => c.members.length === 1 && c.members[0] === lead.id)
  o.page = lead ? 'Chat' : 'Overview'
  o.lastEmployeeId = lead?.id
  o.chatId = thread?.id
  o.computerId = lead && o.computers.find((c) => c.employeeId === lead.id)?.id
  if (o.objective && !o.objectives.length) {
    o.objectives.push({
      id: id(),
      name: o.objective,
      employeeId: lead?.id,
      at: now,
      data: { status: 'Active', priority: 'High' },
    })
  }
  if (o.description && !o.knowledge.length) {
    o.knowledge.push({
      id: id(),
      name: 'About ' + o.name,
      text: o.description,
      at: now,
      type: 'Company overview',
      data: { scope: 'Every employee' },
    })
  }
  return { lead, thread }
}

export function initialize(o: Org, owner: Owner) {
  const now = Date.now()
  const { lead, thread } = prepare(o, uid, now)
  if (lead && thread && !thread.messages.length) {
    const first = lead.name.split(' ')[0]
    const role = lead.role === 'Chief Executive Officer' ? 'CEO' : lead.role
    const greeting = `Hi ${owner.preferred || owner.name.split(' ')[0]}, I'm ${first}, your ${role} at ${o.name}.`
    const ready = o.objective
      ? `Our first objective is **${o.objective.replace(/[.!]+$/, '')}**.`
      : `I'm ready to help you get started.`
    thread.messages.push({
      id: uid(),
      sender: lead.id,
      at: now,
      text: greeting + '\n\n' + ready + ' What would you like us to accomplish first?',
      suggestions: ['Create a 30-day operating plan', 'Research potential customers', 'Review our team structure'],
    })
  }
  log(o, 'Organization created', 'Organization')
}
