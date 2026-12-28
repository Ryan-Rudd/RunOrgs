import { log, uid, type Org } from '../../model'
import { canAttach } from '../../resources/decisions'
import { bodySchema, emptyAutomation, runSchema, skillSchema, type Body, type Run, type Skill } from './schema'
import { canRun, fileStep, newRun, perform, validateBody } from './procedure'

export const studio = (org: Org) => (org.automation ??= emptyAutomation())
export function saveSkill(org: Org, body: Body, old?: Skill) {
  const next = validateBody(body)
  const db = studio(org)
  const previous = old && db.skills.find((s) => s.id === old.id)
  if (old && (!previous || previous.version !== old.version))
    throw Error('This version changed. Reload the procedure.')
  if (previous?.active || previous?.scheduleId) throw Error('Disable this responsibility before changing it.')
  if (!previous && db.skills.length >= 100) throw Error('The library has reached its limit of 100 skills.')
  if (!org.employees.some((e) => !e.archived && e.id === next.employeeId))
    throw Error('Select a current employee.')
  if (next.prerequisites.some((id) => id === previous?.id || !db.skills.some((s) => s.id === id)))
    throw Error('Check your prerequisites.')
  const skill = skillSchema.parse({
    id: previous?.id ?? uid(),
    version: (previous?.version ?? 0) + 1,
    ownerId: 'owner',
    sourceTaskId: previous?.sourceTaskId,
    body: next,
    at: Date.now(),
    status: 'Draft',
    active: false,
    enabledAt: 0,
    revisions: previous
      ? [{ version: previous.version, at: previous.at, body: previous.body }, ...previous.revisions].slice(0, 20)
      : [],
    demonstrations: previous?.demonstrations ?? [],
  })
  if (previous) db.skills[db.skills.indexOf(previous)] = skill
  else db.skills.unshift(skill)
  db.selected = skill.id
  log(org, 'Saved ' + skill.body.name + ' · v' + skill.version, 'Automation', skill.body.employeeId, skill.id)
  return skill
}
export function currentSkill(org: Org, skill: Skill) {
  const saved = org.automation?.skills.find((s) => s.id === skill.id && s.version === skill.version)
  if (!saved) throw Error('This procedure changed. Reopen the latest version.')
  return saved
}
export function record(org: Org, result: Run) {
  const db = studio(org)
  const verified = runSchema.parse(result)
  const skill = db.skills.find(
    (s) =>
      s.id === verified.skillId && s.version === verified.version && s.body.employeeId === verified.employeeId,
  )
  if (!skill) throw Error('This procedure changed. Reopen the latest version.')
  const old = db.runs.find((r) => r.id === verified.id)
  if (old && old.status !== 'Queued') return
  if (old) db.runs[db.runs.indexOf(old)] = verified
  else {
    if (db.runs.length >= 200) {
      const last = db.runs.findLastIndex((r) => r.status !== 'Queued')
      if (last === -1) throw Error('The event queue is full.')
      db.runs.splice(last, 1)
    }
    db.runs.unshift(verified)
  }
  if (verified.kind === 'Test' && skill.status !== 'Approved' && skill.status !== 'Deprecated')
    skill.status = verified.status === 'Passed' ? 'Verified' : 'Draft'
}
export function approve(org: Org, skill: Skill) {
  const s = currentSkill(org, skill)
  canRun(org, s.body, s.id)
  if (
    s.status !== 'Verified' ||
    !org.automation?.runs.some(
      (r) => r.skillId === s.id && r.version === s.version && r.kind === 'Test' && r.status === 'Passed',
    )
  )
    throw Error('Pass a test of the current version before approval.')
  s.status = 'Approved'
  log(org, 'Approved ' + s.body.name + ' · v' + s.version, 'Automation', s.body.employeeId, s.id)
}
export function setActive(org: Org, skill: Skill, enabled: boolean, at = Date.now(), scheduleId?: string) {
  const current = currentSkill(org, skill)
  if (enabled) {
    canRun(org, current.body, current.id)
    if (
      current.active ||
      current.status !== 'Approved' ||
      current.body.mode === 'Observe' ||
      current.body.trigger === 'Manual'
    )
      throw Error('Select a trigger and approve this skill for use.')
    if ((current.body.trigger === 'Recurring') !== !!scheduleId)
      throw Error('A recurring responsibility requires an execution service schedule.')
  }
  current.active = enabled
  current.enabledAt = enabled ? at : 0
  if (enabled && scheduleId) current.scheduleId = scheduleId
  else delete current.scheduleId
  if (!enabled)
    for (const r of studio(org).runs) if (r.skillId === skill.id && r.status === 'Queued') r.status = 'Cancelled'
  log(
    org,
    (enabled ? 'Enabled ' : 'Disabled ') + current.body.name,
    'Automation',
    current.body.employeeId,
    current.id,
  )
}
export function handoff(skill: Skill) {
  const b = skill.body
  return [
    b.name + ' · v' + skill.version,
    b.description,
    'Use approved sources only. If an input or authorization is missing, state the blocker. Never claim a step ran without evidence. Submit a proposal for owner review. Do not send, publish, pay, share or change external records.',
    ...(b.trigger === 'Recurring'
      ? [
          'Verify the result against current evidence. Stop on a change of account or recipient. Report anything you cannot confirm.',
        ]
      : []),
    ...b.procedure.map((s, i) => i + 1 + '. ' + s.kind + (s.value ? ' — ' + s.value : '')),
    ...(b.acceptance ? ['Acceptance check — ' + b.acceptance] : []),
    ...(b.applicability ? ['Applicable contexts — ' + b.applicability] : []),
    ...(b.exclusions ? ['Exclude — ' + b.exclusions] : []),
  ].join('\n')
}
export function scheduleInput(org: Org, skill: Skill, now = Date.now()) {
  const saved = currentSkill(org, skill)
  const b = saved.body
  canRun(org, b, saved.id)
  if (
    saved.active ||
    saved.status !== 'Approved' ||
    b.trigger !== 'Recurring' ||
    !['Supervised', 'Delegated'].includes(b.mode)
  )
    throw Error('Approve a supervised recurring responsibility first.')
  if (b.useDesktop) {
    const employee = canRun(org, b, saved.id)
    if (
      org.settings.employeeDesktop !== true ||
      employee.permissions?.computer === false ||
      employee.profile?.desktopMode === 'none'
    )
      throw Error('Enable desktop access for this employee before scheduling.')
  }
  if (b.procedure.some(fileStep))
    throw Error('Document replay requires live owner control. Schedule a separate review instead.')
  if (b.due <= now || !Number.isFinite(b.due)) throw Error('Choose a start time in the future.')
  if (b.prerequisites.length || b.filter || b.delayMinutes)
    throw Error('Use a separate event workflow for filters, delayed starts or prerequisites.')
  if (handoff(saved).length > 16000) throw Error('Shorten the procedure before scheduling.')
  return {
    orgId: org.id,
    employeeId: b.employeeId,
    due: b.due,
    interval: b.intervalMinutes * 60000,
    missed: b.missed,
    text: handoff(saved),
    routine: {
      skillId: saved.id,
      version: saved.version,
      zone: b.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      maxRuns: b.maxRuns ?? 10,
      minutes: b.runMinutes ?? 15,
      turns: b.runTurns ?? 20,
      desktop: b.useDesktop === true,
    },
  }
}
export function exportBody(s: Skill) {
  // Never carry test or training data, employee identities, permissions or approval across workspaces.
  const {
    employeeId: _employeeId,
    sample: _sample,
    examples: _examples,
    expected: _expected,
    prerequisites: _prerequisites,
    mode: _mode,
    allowDocuments: _allow,
    useDesktop: _desktop,
    ...definition
  } = s.body
  return JSON.stringify({ format: 'runorgs-procedure-1', definition }, null, 2)
}
export function importBody(data: string, employeeId: string) {
  if (data.length > 30000) throw Error('This procedure is too large.')
  const packageData = JSON.parse(data)
  if (packageData?.format !== 'runorgs-procedure-1') throw Error('Choose an exported RunOrgs procedure.')
  return bodySchema.parse({
    ...packageData.definition,
    employeeId,
    mode: 'Shadow',
    useDesktop: false,
    allowDocuments: false,
    prerequisites: [],
    sample: '',
    examples: '',
    expected: '',
  })
}

export function queueEvent(org: Org, skill: Skill, eventId: string, data: string, now = Date.now()) {
  if (!/^[a-zA-Z0-9_.:-]{1,256}$/.test(eventId))
    throw Error('Use a stable event ID with letters, digits or hyphens.')
  const s = currentSkill(org, skill)
  if (
    !s.active ||
    s.status !== 'Approved' ||
    s.body.trigger === 'Manual' ||
    s.body.trigger === 'Recurring' ||
    s.body.mode === 'Observe'
  )
    throw Error('Enable an event trigger first.')
  const db = studio(org)
  const key = s.id + ':' + s.version + ':' + eventId
  if (db.seen.includes(key) || db.runs.some((r) => r.eventId === key)) return false
  if (db.runs.filter((r) => r.kind === 'Event' && r.at > now - 60000).length >= 30)
    throw Error('Event limit reached. Retry after one minute.')
  const r = newRun(s, 'Event', data, now)
  r.eventId = key
  r.due = now + s.body.delayMinutes * 60000
  if (s.body.filter && !r.input.toLowerCase().includes(s.body.filter.toLowerCase())) r.status = 'Filtered'
  record(org, r)
  db.seen.unshift(key)
  db.seen.length = Math.min(1000, db.seen.length)
  return true
}
export function observe(org: Org, now = Date.now()) {
  if (org.paused || !org.automation) return
  for (const s of org.automation.skills) {
    if (!s.active || s.scheduleId) continue
    const type = s.body.trigger
    const deliver = (id: string, at = 0, detail = '') => {
      if (at <= s.enabledAt || at > now) return
      if (!/^[a-zA-Z0-9_.:-]{1,240}$/.test(id)) return
      queueEvent(org, s, id, type + (detail ? ' · ' + detail : ''), now)
    }
    const mapped: Partial<Record<Body['trigger'], string>> = {
      'Database record': '*',
      'New customer': 'customers',
      'CRM record': 'opportunities',
      'Support ticket': 'tickets',
      'New invoice': 'invoices',
      'Calendar event': 'meetings',
      'Inventory change': 'stock',
      'Project milestone': 'milestones',
    }
    const table = mapped[type]
    if (table) {
      for (const app of org.apps?.items ?? []) {
        if (
          app.organizationId !== org.id ||
          app.status !== 'active' ||
          !app.permissions.some((p) => p.employeeId === s.body.employeeId)
        )
          continue
        for (const t of app.tables)
          if (table === '*' || table === t.id)
            for (const row of t.rows.slice(-100))
              deliver(
                [
                  app.id,
                  t.id,
                  row.id,
                  ...(['Calendar event', 'Inventory change', 'Project milestone', 'CRM record'].includes(type)
                    ? [row.updatedAt]
                    : []),
                ].join(':'),
                row.updatedAt,
              )
      }
    } else if (type === 'New document' || type === 'Spreadsheet update') {
      if (!org.employees.some((e) => e.id === s.body.employeeId && !e.archived && e.permissions?.files !== false))
        continue
      for (const f of org.files)
        if (
          (f.employeeId === s.body.employeeId || f.shared?.includes(s.body.employeeId)) &&
          f.type !== 'folder' &&
          canAttach(f, org) &&
          (type === 'New document' || f.sheets)
        )
          deliver(f.id + (type === 'New document' ? '' : ':' + f.at), f.at)
    } else if (type === 'Approval decision') {
      for (const a of org.approvals)
        if (a.employeeId === s.body.employeeId && a.status !== 'Pending')
          deliver(a.id + ':' + a.status.replaceAll(' ', '-'), Number(a.data?.decidedAt || a.at), a.status)
    } else if (type === 'Employee submission') {
      for (const ev of org.events.slice(0, 200)) if (ev.type === 'Completed') deliver(ev.id, ev.at)
    } else if (type === 'Deadline approaching') {
      for (const o of org.objectives) {
        const deadline = Date.parse(String(o.data?.deadline || ''))
        if (o.data?.status !== 'Complete' && deadline > now && deadline - now <= 86400000)
          deliver(o.id + ':' + deadline, now)
      }
    }
  }
}
export async function evaluateEvent(org: Org, run: Run, now = Date.now()) {
  const s = org.automation?.skills.find((s) => s.id === run.skillId)
  if (
    !s ||
    !s.active ||
    s.version !== run.version ||
    s.status !== 'Approved' ||
    s.body.employeeId !== run.employeeId ||
    s.body.trigger === 'Recurring' ||
    s.body.mode === 'Observe'
  )
    return { ...run, status: 'Cancelled' as const }
  let result: Run
  try {
    canRun(org, s.body, s.id)
    result = await perform(s, run, undefined, org)
  } catch {
    result = {
      ...run,
      status: 'Failed',
      error: 'Employee unavailable, prerequisite missing or access denied.',
      attempt: run.attempt + 1,
    }
  }
  if (result.status === 'Failed') {
    result.status = result.attempt <= s.body.retries ? 'Queued' : 'Dead letter'
    result.due = now + 5000 * 2 ** (result.attempt - 1)
  }
  return result
}
export function finishEvent(org: Org, result: Run) {
  const db = org.automation
  const current = db?.runs.find((r) => r.id === result.id)
  if (!current || current.status !== 'Queued' || org.paused) return
  const skill = db?.skills.find((s) => s.id === result.skillId)
  if (!skill || !skill.active || skill.version !== result.version || skill.status !== 'Approved') {
    current.status = 'Cancelled'
    return
  }
  try {
    canRun(org, skill.body, skill.id)
  } catch {
    if (result.status === 'Passed') return
  }
  record(org, result)
  if (
    result.status === 'Dead letter' ||
    (result.status === 'Passed' && skill.body.procedure.some((s) => s.kind === 'Notify owner'))
  )
    log(
      org,
      skill.body.name + (result.status === 'Passed' ? ' · proposal ready for review' : ' · event needs attention'),
      'Automation',
      skill.body.employeeId,
      skill.id,
      true,
    )
}
