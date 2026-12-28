import { presetAvatar } from '../avatar'
import { uid, type Employee } from '../model'
import { templates as roles } from '../people/roles'
import { parseWorkstation } from '../workstations/planSettings'
import { resourceIssue } from '../workstations/profileTemplates'
import { canReportTo } from '../people/hierarchy'

export const templates = {
  'Founding team': ['An executive, a research analyst and a business development specialist.', 3],
  'Solo executive': ['One CEO, reporting directly to you.', 1],
  Startup: ['An executive team, engineering, sales and research.', 6],
  'Operations team': ['An operations lead and four specialists.', 5],
  Custom: ['Start from scratch or appoint employees later.', 0],
} as const

export type Template = keyof typeof templates

function employee(name: string, role: string, department: string, avatar: number, managerId?: string): Employee {
  return {
    id: uid(),
    name,
    role,
    department,
    managerId,
    status: 'Idle',
    schedule: 'Always available',
    photo: avatar ? presetAvatar(avatar) : undefined,
    profile: { computer: 'Dedicated' },
  }
}

export function newEmployee(team: Employee[]) {
  return employee('', '', '', 0, team.find((e) => !e.managerId)?.id)
}

export function teamFor(name: Template): Employee[] {
  if (name === 'Custom') return []
  if (name === 'Operations team') {
    const head = employee('Marcus Chen', 'Operations Manager', 'Operations', 2)
    return [
      head,
      employee('Noah Ellis', 'Executive Assistant', 'Administration', 12, head.id),
      employee('James Foster', 'Research Analyst', 'Research', 6, head.id),
      employee('Charlotte Kim', 'Customer Support Specialist', 'Customer Success', 11, head.id),
      employee('Lucas Reed', 'Administrative Specialist', 'Administration', 10, head.id),
    ]
  }
  const ceo = employee('Eleanor Hayes', 'Chief Executive Officer', 'Executive', 1)
  if (name === 'Solo executive') return [ceo]
  if (name === 'Founding team')
    return [
      ceo,
      employee('James Foster', 'Research Analyst', 'Research', 6, ceo.id),
      employee('Sofia Bennett', 'Business Development Specialist', 'Sales', 5, ceo.id),
    ]
  const coo = employee('Marcus Chen', 'Chief Operating Officer', 'Operations', 2, ceo.id)
  return [
    ceo,
    coo,
    employee('Natalie Brooks', 'Chief Financial Officer', 'Finance', 3, ceo.id),
    employee('Daniel Park', 'Head of Engineering', 'Engineering', 4, ceo.id),
    employee('Sofia Bennett', 'Business Development', 'Sales', 5, coo.id),
    employee('James Foster', 'Research Analyst', 'Research', 6, coo.id),
  ]
}

export function withoutEmployee(team: Employee[], removed: Employee) {
  return team
    .filter((e) => e.id !== removed.id)
    .map((e) => (e.managerId === removed.id ? { ...e, managerId: removed.managerId } : e))
}

export function teamError(team: Employee[]) {
  if (team.some((e) => !e.name.trim() || !e.role.trim())) return 'Enter a name and role for each employee.'
  for (const e of team) {
    if (e.profile?.workstationProfile && e.profile?.desktopMode !== 'none') {
      const parsed = parseWorkstation(e.profile)
      const issue = parsed.success ? resourceIssue(parsed.data) : 'Check the computer settings.'
      if (issue) return e.name + ' · ' + issue
    }
  }
  if (team.some((e) => !canReportTo(team, e.id, e.managerId))) return 'Choose a valid manager for each employee.'
  if (
    team.some(
      (e) =>
        e.schedule === 'Custom schedule' &&
        (!e.profile?.start || !e.profile?.end || e.profile.start === e.profile.end),
    )
  ) {
    return 'Choose different start and end times for custom schedules.'
  }
  return ''
}

/** Fill editable role guidance when a matching template exists. */
export function prepareTeam(team: Employee[], timezone: string) {
  const related: Record<string, string> = {
    'Head of Engineering': 'CTO',
    'Business Development': 'Sales Representative',
    'Business Development Specialist': 'Sales Representative',
    'Operations Manager': 'COO',
    'Administrative Specialist': 'Executive Assistant',
    'Customer Support Specialist': 'Customer Support Representative',
  }
  for (const employee of team) {
    employee.name = employee.name.trim()
    employee.role = employee.role.trim()
    const role = roles.find(
      ([short, name]) => name === employee.role || short === employee.role || short === related[employee.role],
    )
    employee.profile = {
      ...(role ? { responsibilities: role[3], success: role[4] } : {}),
      timezone,
      ...employee.profile,
    }
    employee.permissions ??= {}
  }
}
