import { uid, log, type Approval, type Employee, type FileItem, type Org, type Task } from '../model'
import { noteRow, pilot, prospectRow } from './prospects'
import { teamSummary } from './tasks'

const roots = [
  'Summit',
  'Cedar',
  'Valley',
  'Rosewood',
  'Summerville',
  'Brook',
  'Bright',
  'Maple',
  'Shore',
  'Redwood',
]
const industries = [
  'Textiles',
  'Supply',
  'Design',
  'Partners',
  'Manufacturing',
  'Systems',
  'Energy',
  'Services',
  'Logistics',
  'Labs',
]
const positions = [
  'Director of Operations',
  'Head of Product',
  'Chief Technology Officer',
  'Business Development Lead',
]

function syntheticRow(i: number) {
  return [
    roots[i % 10] + ' ' + industries[Math.floor(i / 10) % 10],
    positions[i % positions.length],
    String(110 + ((i * 347) % 1900)),
    i % 3 === 0 ? 'High' : 'Medium',
    'Verify fit with sponsor',
  ]
}

export function createFile(o: Org, t: Task, at: number, suffix: string, content: Partial<FileItem>) {
  const stem =
    t.title
      .replace(/[/\\:*?"<>|]/g, '')
      .slice(0, 88)
      .trim() || 'Task'
  let name = stem + suffix
  for (let n = 2; o.files.some((f) => !f.trashed && f.name === name); n++) name = stem + ' (' + n + ')' + suffix
  const file: FileItem = { id: uid(), name, employeeId: t.employeeId, at, ...content }
  o.files.push(file)
  t.files = [file.id]
  log(o, 'Created ' + file.name, 'Files', t.employeeId, file.id)
  return file
}

function document(o: Org, t: Task, actor: Employee) {
  const topic = o.objective || o.description || o.name
  const goal = '## Objective\n\n' + topic + '\n\n'
  const team = o.employees.filter((e) => !e.archived)
  const staff = (i: number) => team[i]?.name || actor.name
  const approvals = o.approvals.filter((a) => a.status === 'Pending')
  const outstanding = approvals.map((a) => '- ' + a.title).join('\n') || 'No decisions pending.'
  switch (t.data?.workflow) {
    case 'criteria':
      return (
        goal +
        '## Qualification checklist\n\n' +
        '- Validate headcount and match the owner’s target segment.\n' +
        '- Identify the person responsible for purchasing and the person using the product.\n' +
        '- Prioritize teams with a testable workflow and confirm consent before outreach.\n\n' +
        'These prospects are fictional. Review the target criteria with a sponsor before using them in a real campaign.'
      )
    case 'report':
    case 'briefing':
      return goal + '## Team update\n\n' + teamSummary(o) + '\n\n## Decisions\n\n' + outstanding
    case 'expenses': {
      const approved = o.approvals.filter((a) => a.status === 'Approved' && a.amount)
      const total = approved.reduce((sum, a) => sum + (a.amount || 0), 0)
      const pending = approvals
        .filter((a) => a.amount)
        .map((a) => '- ' + a.title + ' · ' + a.amount)
        .join('\n')
      return (
        '## Simulated approvals (' +
        (o.currency || 'USD') +
        ')\n\n' +
        'Approved across review history: ' +
        total.toFixed(2) +
        '\n\nMonthly limit: ' +
        (o.settings.monthlyBudget ?? 'Unset') +
        '\n\n## Awaiting review\n\n' +
        (pending || 'No purchases pending.') +
        '\n\nCheck recurring commitments and receipts before authorizing spending. No transactions or bank records have been imported.'
      )
    }
    case 'plan':
      return (
        goal +
        '## 30-day schedule\n\n' +
        '| Days | Lead | Deliverable |\n| --- | --- | --- |\n' +
        '| 1–5 | ' +
        staff(0) +
        ' | Confirm success criteria and baseline |\n' +
        '| 6–12 | ' +
        staff(1) +
        ' | Identify dependencies and interview three stakeholders |\n' +
        '| 13–23 | ' +
        staff(2) +
        ' | Run one small test and record outcomes |\n' +
        '| 24–30 | ' +
        staff(0) +
        ' | Review results with the owner and decide whether to expand |\n\n' +
        '## Decisions before kickoff\n\n' +
        outstanding
      )
    default:
      return (
        goal +
        '## Request\n\n' +
        (t.instructions || t.title) +
        '\n\n## Proposed next steps\n\n' +
        '1. Confirm the deliverable and timeline with ' +
        actor.name +
        '.\n2. Collect the relevant internal files and flag missing inputs.\n3. Review the first draft with the owner before sharing.'
      )
  }
}

export function output(o: Org, t: Task, actor: Employee, now: number): FileItem {
  if (t.data?.workflow === 'spreadsheet') {
    return createFile(o, t, now, '.xlsx', {
      sheets: {
        Tasks: [
          ['Assignment', 'Employee', 'Status'],
          ...o.tasks
            .filter((task) => task.id !== t.id)
            .map((task) => [
              task.title,
              o.employees.find((e) => e.id === task.employeeId)?.name || 'Unassigned',
              task.status,
            ]),
        ],
        Objectives: [
          ['Objective', 'Status'],
          ...o.objectives.map((obj) => [obj.name, String(obj.data?.status || 'Active')]),
        ],
      },
    })
  }
  const text = '# ' + t.title + '\n\n' + actor.name + ' · ' + o.name + ' · Simulation\n\n' + document(o, t, actor)
  return createFile(o, t, now, '.md', { text })
}

export function requestEmail(o: Org, t: Task, e: Employee, now: number) {
  const topic = t.instructions?.match(/\b(?:about|regarding)\s+([^\n]{1,120})/i)?.[1]?.replace(/[.!]+$/, '')
  const subject = topic ? topic + ' · ' + o.name : 'A conversation with ' + o.name
  const target = topic || o.objective || o.description || 'how we might work together'
  const body =
    'Hello,\n\nI’m ' +
    e.name +
    ' from ' +
    o.name +
    '. I’m reaching out about ' +
    target.replace(/[.!]+$/, '') +
    '. Could we schedule a 15-minute conversation next week to compare priorities?\n\nBest,\n' +
    e.name
  const to = t.instructions?.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/)?.[0] || 'contact@prospect.example'
  const file = createFile(o, t, now, '.xlsx', {
    sheets: {
      'Outreach Drafts': [
        ['Recipient', 'Subject', 'Message'],
        [to, subject, body],
      ],
    },
  })
  submitDrafts(o, t, e, now, [{ to, subject, body }], file.id)
  return file
}

function submitDrafts(
  o: Org,
  t: Task,
  e: Employee,
  now: number,
  drafts: NonNullable<Approval['drafts']>,
  fileId: string,
) {
  const request: Approval = {
    id: uid(),
    title:
      drafts.length === 1 ? 'Review email to ' + drafts[0].to : 'Review ' + drafts.length + ' outreach drafts',
    type: 'External communication',
    employeeId: e.id,
    at: now,
    status: 'Pending',
    drafts,
    taskId: t.id,
    reason: 'Review the recipients and copy. This is a local simulation.',
    conversationId: t.conversationId,
    data: { sender: String(e.profile?.email || 'team@company.example'), fileId, sheet: 'Outreach Drafts' },
  }
  o.approvals.unshift(request)
  t.status = 'Waiting for approval'
  t.unit = 'drafts'
  t.progress = drafts.length
  t.total = drafts.length
  log(o, e.name + ' requested approval · ' + request.title, 'Approvals', e.id, request.id, true)
}

export function advanceCampaign(o: Org, t: Task, e: Employee, file: FileItem, now: number) {
  const rows = file.sheets?.Prospects
  if (!rows || !file.sheets || rows.length < 2) return false
  const count = Math.min(t.total ?? 1, rows.length - 1, 100)
  const start = t.progress ?? 0
  const end = Math.min(start + Math.ceil(count / 3), count)
  const output = (file.sheets['Outreach Drafts'] ??= [['Recipient', 'Subject', 'Message']])
  // Do not overwrite manually inserted or removed rows.
  if (output.length !== start + 1) return false
  for (let i = start; i < end; i++) {
    const [company, position] = rows[i + 1]
    if (!company || !position) return false
    output.push([
      'sponsor' + (i + 1) + '@prospect.example',
      o.name + ' and ' + company,
      'Hello,\n\nI’m ' +
        e.name +
        ' with ' +
        o.name +
        '. We’re looking to speak with the ' +
        position +
        ' at ' +
        company +
        ' about your team’s priorities. Would you have 15 minutes next week to compare notes?\n\nBest,\n' +
        e.name,
    ])
  }
  t.files = [file.id]
  t.progress = end
  t.data = { ...t.data, activity: 'Preparing outreach · ' + end + ' of ' + count }
  file.at = now
  if (end === count) {
    const drafts = output.slice(1).map(([to, subject, body]) => ({ to, subject, body }))
    if (drafts.some((d) => !d.to || !d.subject || !d.body)) return false
    submitDrafts(o, t, e, now, drafts, file.id)
  }
  return true
}

// Append only. Changes made by a human in existing rows must survive resumption.
export function advanceSheet(o: Org, t: Task, step: number, at: number): FileItem | undefined {
  const exact = t.data?.workflow === 'pilot'
  if (exact && (!o.demo || o.id !== 'stride')) return
  const fileId = t.files?.[0]
  const file = fileId
    ? o.files.find((f) => f.id === fileId && !f.trashed)
    : createFile(o, t, at, '.xlsx', {
        sheets: { Prospects: [['Company', 'Decision-maker', 'Employees', 'Fit', 'Next step']] },
      })
  const rows = file?.sheets?.Prospects
  if (!file || !rows || (exact && !file.sheets?.Notes)) return
  if (file.sheets && Array.isArray(t.data?.criteria) && t.data.criteria.length) {
    const notes = (file.sheets.Criteria ??= [['Source', 'Instruction']])
    notes.push(...t.data.criteria.map((text) => ['Owner', text]))
    delete t.data.criteria
  }
  const previous = t.progress ?? 0
  const latest = Math.min(previous + step, t.total ?? 0, 100)
  for (let i = previous; i < latest; i++) {
    if (exact) {
      if (!pilot[i]) return
      rows.push(prospectRow(pilot[i]))
      file.sheets!.Notes.push(noteRow(pilot[i]))
    } else rows.push(syntheticRow(i))
  }
  file.at = at
  t.progress = latest
  t.data = { ...t.data, activity: 'Reviewing ' + rows.at(-1)?.[0] + '…' }
  return file
}
