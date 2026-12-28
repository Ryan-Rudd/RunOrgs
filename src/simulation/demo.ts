import { presetAvatar } from '../avatar'
import { newOrg, type Approval, type Org, type Task, type Workspace } from '../model'
import { draftFor, noteRow, pilot, prospectRow } from './prospects'
import { prepare } from './provision'
import { games, statkin, stride, studio, type Scenario } from './scenarios'

const minute = 60_000
const initial = 18
const leadAvatar: Record<string, number> = { games: 14, statkin: 16, srdreams: 15 }

function seedOrg(s: Scenario, now: number): Org {
  let serial = 0
  const id = () => s.id + '-' + ++serial
  const isPilot = s === stride
  const start = now - 45 * minute
  const o: Org = {
    ...newOrg(s.name),
    id: s.id,
    industry: s.industry,
    description: s.description,
    objective: s.objective,
    demo: true,
    panel: true,
    stage: 'Early-stage',
    timezone: 'America/New_York',
    currency: 'USD',
    settings: {
      execution: 'demo',
      spendingEnabled: false,
      aiBudget: 250,
      maxTransaction: 100,
      monthlyBudget: 1000,
      maxEmployees: 20,
      approveCommunications: true,
      approvePurchases: true,
      approveAccounts: true,
      approvePublishing: true,
      approveDeletion: true,
      approvePermissions: true,
      approveAppointments: true,
      approveSharing: true,
      approveAgreements: true,
    },
  }
  const staffId = (i: number) => s.id + '-' + s.staff[i][0].split(' ')[0].toLowerCase()
  o.employees = s.staff.map(([name, role, department, manager, task], i) => ({
    id: staffId(i),
    name,
    role,
    department,
    managerId: manager == null ? undefined : staffId(manager),
    status: 'Working',
    schedule: 'Always available',
    photo: isPilot || i === 0 ? presetAvatar(isPilot ? i + 1 : leadAvatar[s.id]) : undefined,
    profile: { computer: 'Dedicated', purpose: task, responsibilities: task, timezone: o.timezone! },
    permissions: {},
  }))
  prepare(o, id, start)
  const activity = (title: string, type: string, index: number, targetId: string, at: number, notify = false) => {
    const event = { id: id(), title, type, targetId, at, employeeId: staffId(index) }
    o.events.push(event)
    if (notify) o.notifications.push({ ...event, id: id() })
  }
  const bookId = id()
  const sheetOwner = isPilot ? 5 : 1
  const contacts = pilot.slice(0, initial)
  const drafts = contacts.slice(0, 11).map(draftFor)
  o.files.push({
    id: bookId,
    at: now - minute,
    name: s.fileName,
    employeeId: staffId(sheetOwner),
    sheets: isPilot
      ? {
          Prospects: [['Company', 'Industry', 'Employees', 'Location', 'Fit'], ...contacts.map(prospectRow)],
          'Outreach Drafts': [
            ['Recipient', 'Subject', 'Message'],
            ...drafts.map((d) => [d.to, d.subject, d.body]),
          ],
          Notes: [['Company', 'Decision-maker', 'Wearable initiative'], ...contacts.map(noteRow)],
        }
      : structuredClone(s.sheets),
    shared: o.employees.map((e) => e.id),
  })
  const noteId = id()
  o.files.push({
    id: noteId,
    name: s.name + ' field guide.md',
    at: start,
    employeeId: staffId(0),
    text: '# ' + s.objective + '\n\n' + s.note,
    shared: o.employees.map((e) => e.id),
  })
  activity('Created ' + s.fileName, 'Files', sheetOwner, bookId, start + minute)
  o.knowledge.push({
    id: id(),
    name: s.objective,
    type: 'Operating procedures',
    text: s.note,
    pinned: true,
    data: { scope: 'Every employee' },
    at: start,
  })
  o.integrations.push({
    id: id(),
    name: s.tool,
    at: start,
    data: { status: 'Demo', account: 'team@' + s.id + '.example', employees: [staffId(0), staffId(1)] },
  })
  o.vault.push({
    id: id(),
    name: s.name + ' team inbox',
    type: 'Email accounts',
    at: start,
    data: { service: 'Gmail', email: 'team@' + s.id + '.example', employees: [staffId(0)] },
  })
  o.policies.push({
    id: id(),
    name: 'Review external messages',
    at: start,
    text: 'The owner reviews recipients and final copy before a message can leave the company.',
    data: {
      scope: 'all',
      action: 'communication',
      behavior: 'Require owner approval',
      condition: 'always',
      priority: 10,
      enabled: true,
    },
  })

  const review = (
    index: number,
    request: Pick<Approval, 'type' | 'reason' | 'data' | 'drafts' | 'amount'>,
    task = o.tasks[index],
  ) => {
    const a: Approval = {
      id: id(),
      title: task.title,
      employeeId: staffId(index),
      taskId: task.id,
      status: 'Pending',
      at: now - (2 + o.approvals.length) * minute,
      expires: now + 7 * 86400000,
      conversationId: o.conversations[index].id,
      ...request,
    }
    if (a.drafts)
      a.title = a.drafts.length > 1 ? 'Send ' + a.drafts.length + ' personalized outreach emails' : task.title
    o.approvals.push(a)
    task.status = 'Waiting for approval'
    if (!o.tasks.some((t) => t.employeeId === a.employeeId && t.status === 'Working')) {
      o.employees[index].status = 'Waiting for approval'
      o.computers[index].status = 'Waiting for approval'
    }
    if (a.drafts) o.computers[index].config = { app: 'mail' }
    activity(o.employees[index].name + ' requested approval · ' + a.title, 'Approvals', index, a.id, a.at, true)
  }

  for (const [i, e] of o.employees.entries()) {
    const [, , , , title, owner, response] = s.staff[i]
    const at = start + (i + 1) * minute
    const chat = o.conversations[i]
    const fileId = i === 0 || i === sheetOwner || (isPilot && i === 4) ? bookId : id()
    if (fileId !== bookId) {
      const parent = o.files.find((f) => f.employeeId === e.id && f.type === 'folder')
      o.files.push({
        id: fileId,
        name: title + '.md',
        parentId: parent?.id,
        at,
        employeeId: e.id,
        text:
          '# ' +
          title +
          '\n\n' +
          e.name +
          ' · ' +
          s.name +
          '\n\n## Request\n\n' +
          owner +
          '\n\n## Update\n\n' +
          response,
        shared: [e.id, e.managerId ?? staffId(0)],
      })
    }
    const pc = o.computers[i]
    pc.fileId = fileId
    pc.activity = title + '…'
    const task: Task = {
      id: id(),
      title,
      employeeId: e.id,
      by: e.managerId,
      instructions: owner,
      at,
      conversationId: chat.id,
      progress: (i % 3) + 1,
      total: 6,
      files: [fileId],
      status: 'Working',
      data: { workflow: 'scenario', nextAt: now + ((i + 1) * 30 + 180) * 1000 },
    }
    o.tasks.push(task)
    activity(title, 'Tasks', i, task.id, at)
    chat.title = i === 0 && isPilot ? 'Simon enterprise pilot' : title
    chat.unread = i === 1 || i === 3
    chat.category = i === 0 ? 'Executive reports' : 'Employee messages'
    chat.messages.push(
      { id: id(), sender: 'owner', at, text: owner },
      { id: id(), sender: e.id, at: at + minute, text: i === 1 ? '@Ryan ' + response : response, files: [fileId] },
    )
  }
  o.computerId = o.computers[sheetOwner].id
  o.objectives[0].data = {
    ...o.objectives[0].data,
    tasks: o.tasks.map((t) => t.id),
    files: [bookId, noteId],
  }

  if (isPilot) {
    o.settings.demoDate = 'Today, December 27'
    const [ceo, coo, , , sofia] = o.employees
    const chat = o.conversations[0]
    const first = chat.messages[0]
    const criteria: Task = {
      id: id(),
      employeeId: coo.id,
      title: 'Reviewing criteria',
      at: start + 3 * minute,
      status: 'Complete',
      files: [bookId],
      instructions: first.text,
      by: ceo.id,
      conversationId: chat.id,
    }
    const outreach: Task = {
      id: id(),
      employeeId: sofia.id,
      title: 'Preparing outreach',
      at: start + 8 * minute,
      status: 'Waiting for approval',
      files: [bookId],
      instructions: first.text,
      by: ceo.id,
      unit: 'drafts',
      progress: drafts.length,
      total: drafts.length,
      dependencies: [criteria.id],
      conversationId: chat.id,
      data: { workflow: 'draft' },
    }
    o.tasks.push(outreach, criteria)
    const research = o.tasks[5]
    research.progress = initial
    research.total = pilot.length
    research.by = ceo.id
    research.dependencies = [criteria.id]
    research.instructions = first.text
    research.conversationId = chat.id
    research.data = { workflow: 'pilot', nextAt: now + 2 * minute }
    o.computers[5].activity = 'Reviewing ' + contacts[1][0] + '…'
    for (const i of [9, 11]) {
      o.employees[i].status = 'Idle'
      o.computers[i].status = 'Idle'
      o.tasks[i].status = 'Complete'
      o.tasks[i].progress = o.tasks[i].total
    }
    const high = contacts.filter((p) => p[4] === 'High').length
    const referenceResponse = chat.messages[1]
    delete referenceResponse.files
    referenceResponse.tasks = [research.id, outreach.id, criteria.id]
    chat.messages.push(
      {
        id: id(),
        sender: 'owner',
        at: now - 10 * minute,
        text: 'Check for existing wearable technology initiatives too.',
      },
      { id: id(), sender: ceo.id, at: now - 9 * minute, text: '', action: 'messaged', targetId: sofia.id },
      {
        id: id(),
        sender: ceo.id,
        at: now - minute,
        text: `Of the ${contacts.length} qualified companies, ${high === 6 ? 'six' : high} look especially promising for the pilot. I've flagged them in the spreadsheet.`,
        files: [bookId],
      },
    )
    activity('Reviewed the pilot selection criteria', 'Task completion', 1, criteria.id, start + 7 * minute)
    activity('Prepared ' + drafts.length + ' pilot introductions', 'Tasks', 4, outreach.id, now - 5 * minute)
    activity('Qualified ' + contacts.length + ' South Florida companies', 'Files', 5, bookId, now - minute)
    review(
      4,
      {
        type: 'External communication',
        reason: 'Prepared for the Simon enterprise pilot.',
        drafts,
        data: { sheet: 'Outreach Drafts', fileId: bookId, sender: 'sofia@stride.example', attachments: [] },
      },
      outreach,
    )
    review(2, {
      type: 'Purchase',
      amount: 85,
      reason:
        'Reserve two evaluation kits for the pilot. Spending is disabled until you enable it in Financial controls.',
      data: {
        merchant: 'Palm Bay Device Lab',
        paymentMethod: 'Pilot card · 4242',
        recurring: false,
        category: 'Equipment',
      },
    })
    review(10, {
      type: 'Publishing',
      reason: 'Publish the reviewed schedule and consent requirements before opening the pilot.',
      data: { body: s.note, service: 'StrideACI website', attachments: [noteId] },
    })
    o.vault.push({
      id: id(),
      name: 'Pilot card',
      type: 'Payment methods',
      at: start,
      data: { service: 'Demo', last4: '4242', limit: 100, employees: [staffId(2)] },
    })
    for (const i of [1, 3, 4, 5, 6]) {
      const task = o.tasks[i]
      o.objectives.push({
        id: id(),
        name: task.title,
        employeeId: task.employeeId,
        text: task.instructions,
        at: task.at,
        data: { status: 'Active', priority: 'Normal', tasks: [task.id], files: [bookId] },
      })
    }
    o.relationships.push({
      id: id(),
      name: 'Simon website development',
      targetId: studio.id,
      employees: [ceo.id, staffId(10)],
      data: {
        channels: ['Messages'],
        approval: true,
        files: [],
        financial: false,
        tasks: 'Pilot website design and implementation',
      },
    })
    o.employees[5].memory = [
      {
        id: id(),
        name: 'Prioritize South Florida teams with at least 100 employees. Flag active wearable programs.',
        type: 'Personal employee memory',
        at: start,
      },
    ]
    const yesterday = now - 1440 * minute
    o.conversations.push({
      id: id(),
      title: 'Pilot kit handoff',
      members: [coo.id, staffId(9)],
      archived: true,
      messages: [
        {
          id: id(),
          at: yesterday - 20 * minute,
          sender: coo.id,
          text: 'Please hold two evaluation kits for engineering before we open field bookings.',
        },
        {
          id: id(),
          at: yesterday,
          sender: staffId(9),
          text: 'Both kits are tagged and set aside. The remaining ten are ready for inspection.',
        },
      ],
    })
    activity(
      'Lucas prepared the pilot kit handoff',
      'Employee messages',
      9,
      o.conversations.at(-1)!.id,
      yesterday,
      true,
    )
    o.notifications.at(-1)!.read = true
  } else if (s === games) {
    review(3, {
      type: 'Publishing',
      reason: 'Approve first-look art for the HOA Simulator playtest page.',
      data: { service: 'Steam', body: 'HOA Simulator · The neighborhood is watching. Join the private playtest.' },
    })
    o.relationships.push({
      id: id(),
      name: 'Playtest analysis',
      targetId: statkin.id,
      employees: [staffId(0), staffId(5)],
      data: {
        channels: ['Messages'],
        approval: true,
        files: [],
        financial: false,
        tasks: 'Playtest session analysis',
      },
    })
    const initialReview: Approval = {
      id: id(),
      title: 'Create a dedicated playtest inbox',
      employeeId: staffId(4),
      type: 'Account creation',
      at: now - 4 * 1440 * minute,
      status: 'Declined',
      decision: 'Use our existing studio account for this playtest.',
      reason: 'Keep playtester feedback separate from administrative correspondence.',
      data: {
        service: 'Google Workspace',
        email: 'playtest@games.example',
        requiredData: 'Display name and recovery address',
        permissions: 'Receive playtest responses',
        terms: 'Review mailbox data retention and account ownership',
      },
    }
    o.approvals.push(initialReview)
    activity('Declined · ' + initialReview.title, 'Approvals', 4, initialReview.id, initialReview.at, true)
    o.notifications.at(-1)!.read = true
  } else if (s === statkin) {
    review(4, {
      type: 'External communication',
      reason: 'Understand why planners override the forecast.',
      drafts: [
        {
          to: 'avery@harbor.example',
          subject: 'Your last demand override',
          body: 'Hi Avery, could you walk me through a recent change to your weekly forecast? I’d like to understand which information the model missed.\n\nAva',
        },
      ],
      data: { sender: 'ava@statkin.example' },
    })
  } else {
    review(2, {
      type: 'External communication',
      reason: 'Request a decision on optional photography.',
      drafts: [
        {
          to: 'jen@birchhouse.example',
          subject: 'Birch House website scope',
          body: 'Hi Jen, the proposed schedule is four weeks with your assets or six weeks with our photography package. Which option works better for opening week?\n\nNora',
        },
      ],
      data: { sender: 'nora@srdreams.example' },
    })
  }
  o.events.sort((a, b) => b.at - a.at)
  return o
}

export function demo(now = Date.now()): Workspace {
  const orgs = [stride, games, statkin, studio].map((s) => seedOrg(s, now))
  return {
    ready: true,
    active: orgs[0].id,
    orgs,
    tabs: orgs.map((o) => o.id),
    prefs: {},
    providers: [],
    environment: {},
    owner: {
      name: 'Ryan Rudd',
      preferred: 'Ryan',
      photo: presetAvatar(13),
      timezone: 'America/New_York',
      language: 'English',
    },
  }
}
