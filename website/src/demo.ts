// One local, fictional workspace. The scroll controller only changes the selected
// scene and clock. All decisions below survive navigation until an explicit reset.
type Employee = {
  name: string
  role: string
  department: string
  manager: number
  tasks: string[]
  permissions: string[]
  messages: string[]
}
type Deal = {
  name: string
  contact: string
  observation: string
  opportunity: string
  evidence: string
  solution: string
  scope: string
  price: number
  original: number
  hours: number
  extras: number
  stage: string
  decision: string
  approved: boolean
  invoiceApproved: boolean
  notes: string[]
  progress: number
}
type Entry = { time: string; who: number; text: string; view: string; id: number; result: string }
type EventName = 'hire' | 'revision' | 'won' | 'approve' | 'decline' | 'policy' | 'computer'

function employee(
  name: string,
  role: string,
  department: string,
  manager: number,
  tasks: string[],
  permissions: string[],
): Employee {
  return { name, role, department, manager, tasks, permissions, messages: [] }
}
function deal(
  name: string,
  contact: string,
  observation: string,
  opportunity: string,
  evidence: string,
  solution: string,
  price: number,
  hours: number,
  extras: number,
): Deal {
  return {
    name,
    contact,
    observation,
    opportunity,
    evidence,
    solution,
    scope: 'Discovery, design, implementation and testing.',
    price,
    original: price,
    hours,
    extras,
    stage: 'Proposal',
    decision: '',
    approved: false,
    invoiceApproved: false,
    notes: [],
    progress: 0,
  }
}

const defaultObjective =
  'Find five local businesses that need a better website. Research each business, create personalized proposals and bring them back for my approval.'
const roles = ['Executive', 'Sales', 'Marketing', 'Finance', 'Operations', 'Support', 'Projects', 'Research']
const homeViews = ['objectives', 'crm', 'marketing', 'finance', 'inventory', 'support', 'projects', 'research']
const nightTasks = [
  'Prepare the morning briefing',
  'Review prospect notes',
  'Check campaign drafts',
  'Reconcile the invoice ledger',
  'Update the delivery schedule',
  'Triage open tickets',
  'Check dependencies',
  'Verify prospect evidence',
]
const preferences = [
  ['Company preference', 'All client proposals require founder approval.'],
  ['Pricing policy', 'Minimum project value of $1,500. Target a gross margin of at least 40%.'],
  ['Communication', 'Use concise, professional language. Never send a draft without permission.'],
]
const rules = [
  ['Suggest', 'Recommend next steps. The founder prepares and approves the work.'],
  ['Prepare', 'Draft the work, then wait for the founder to review it.'],
  ['Execute', 'Complete authorized routine tasks. Hold exceptions for review.'],
  ['Manage', 'Plan and coordinate authorized work across teams within policy.'],
]
function initialState() {
  const employees = [
    employee(
      'Olivia Bennett',
      'Chief of Staff',
      roles[0],
      -1,
      ['Coordinate departments', 'Plan company objectives', 'Review employee work', 'Prepare executive reports'],
      ['Browser', 'Company knowledge', 'Projects', 'Activity'],
    ),
    employee(
      'James Foster',
      'Sales Manager',
      roles[1],
      0,
      ['Qualify potential customers', 'Review website evidence', 'Maintain opportunity records'],
      ['Browser', 'CRM', 'Company knowledge'],
    ),
    employee(
      'Mia Chen',
      'Marketing Manager',
      roles[2],
      0,
      ['Draft campaign material', 'Write client proposals', 'Prepare publication requests'],
      ['CRM', 'Marketing', 'Company knowledge'],
    ),
    employee(
      'Daniel Brooks',
      'Financial Analyst',
      roles[3],
      0,
      ['Review project margins', 'Prepare estimates', 'Reconcile invoice records'],
      ['Finance', 'Proposal drafts', 'Company knowledge'],
    ),
    employee(
      'Sophia Torres',
      'Operations Manager',
      roles[4],
      0,
      ['Coordinate fulfillment', 'Review stock levels', 'Plan supplier orders'],
      ['Inventory', 'Projects', 'Company knowledge'],
    ),
    employee(
      'Alex Morgan',
      'Customer Support',
      roles[5],
      0,
      ['Respond to customer questions', 'Triage new requests', 'Escalate billing issues'],
      ['Support', 'CRM', 'Company knowledge'],
    ),
    employee(
      'Emma Wilson',
      'Project Manager',
      roles[6],
      0,
      ['Onboard new customers', 'Schedule milestones', 'Check overdue deliverables'],
      ['Projects', 'CRM', 'Company knowledge'],
    ),
    employee(
      'Noah Reed',
      'Research Analyst',
      roles[7],
      1,
      ['Verify customer research', 'Compare potential leads', 'Collect source material'],
      ['Browser', 'CRM', 'Company knowledge'],
    ),
  ]
  const opportunities = [
    deal(
      'Northline Roofing',
      'Sam Patel',
      'Outdated mobile layout',
      'Website redesign',
      'At a viewport of 390 pixels the quotation form renders at 960 pixels. The submit button falls outside the visible area.',
      'Rebuild the estimate form and navigation for mobile screens. Include responsive templates and a device test report.',
      2400,
      24,
      120,
    ),
    deal(
      'Bloom Dental',
      'Lena Ortiz',
      'Missing appointment workflow',
      'Booking integration',
      'The appointment link opens a general contact page with a phone number. There is no date or time selector.',
      'Add a calendar, appointment preferences and a booking confirmation screen. Include a handover guide for reception.',
      3000,
      32,
      150,
    ),
    deal(
      'Harbor Landscape',
      'Theo Miller',
      'Slow project gallery',
      'Performance improvements',
      'The first portfolio page transfers 18 original photos totaling 27 MB before the visitor selects a gallery.',
      'Generate responsive thumbnails and defer full-size images. Deliver a gallery template and a performance comparison.',
      2100,
      20,
      90,
    ),
    deal(
      'Oakwood Interiors',
      'Nina Wu',
      'Incomplete service information',
      'Content restructuring',
      'The services page lists three packages. None links to scope details, a sample timeline or a consultation request.',
      'Write package descriptions and create a service comparison with a consultation request. Supply editable page layouts.',
      2750,
      28,
      140,
    ),
    deal(
      'Coastline Electric',
      'Cara Davis',
      'Missing inquiry form',
      'Lead generation',
      'The emergency service page lists service areas and a telephone number. It has no way to request a written estimate.',
      'Create an accessible estimate request with address validation, a service selector and confirmation. Include lead routing tests.',
      1500,
      24,
      120,
    ),
  ]
  const activity: Entry[] = [
    {
      time: '14:17',
      who: 3,
      text: 'Flagged a pricing discrepancy',
      view: 'review',
      id: 4,
      result: 'Coastline Electric has a 20% gross margin against a 40% target.',
    },
    {
      time: '14:15',
      who: 2,
      text: 'Prepared five proposals',
      view: 'proposal',
      id: 0,
      result: 'Five drafts saved for review. No external messages sent.',
    },
    {
      time: '14:12',
      who: 1,
      text: 'Created five opportunities',
      view: 'crm',
      id: 0,
      result: 'Reviewed 32 fictional businesses and selected five with documented opportunities.',
    },
    {
      time: '09:14',
      who: 0,
      text: 'Created three assignments',
      view: 'objectives',
      id: 0,
      result: 'Sales qualified the list, Marketing wrote the proposals and Finance checked the price.',
    },
  ]
  return {
    company: 'Forma Studio',
    scenario: 0,
    objective: defaultObjective,
    hour: 14,
    autonomy: 'Prepare',
    employees,
    opportunities,
    activity,
    campaignRequest: 500,
    threshold: 250,
    budget: 3000,
    allocation: 1000,
    campaign: 'Pending',
    draft: 'Draft',
    draftCopy:
      'See how a faster, simpler website helps local businesses win their next customer. Book a design consultation this week.',
    support: 'Open',
    reorder: [false, false, false],
    ownersPlan: false,
    nextEvent: 0,
  }
}
export const state = initialState()
export function resetDemo() {
  Object.assign(state, initialState())
}

function emit(action: EventName, id?: number) {
  document.dispatchEvent(new CustomEvent('demoaction', { detail: { action, id } }))
}
function log(who: number, text: string, view: string, id: number, result: string) {
  const minutes = 14 * 60 + 18 + state.nextEvent++
  const time = String(Math.floor(minutes / 60) % 24).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
  state.activity.unshift({ text, view, id, who, result, time })
}
const escapeText = (s: string | number) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const money = (amount: number) => usd.format(amount)
const cost = (d: Deal) => d.hours * 45 + d.extras
const margin = (d: Deal) => Math.round((1 - cost(d) / d.price) * 100)
const stageNames = ['Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']
const padded = (n: number) => String(n).padStart(2, '0')
const owner = (id: number) => (id < 0 ? 'You' : state.employees[id].name)
const task = (id: number) =>
  state.hour >= 18 ? (nightTasks[id] ?? state.employees[id].tasks[0]) : state.employees[id].tasks[0]
const pendingCampaign = () => state.campaign === 'Pending'
const underReview = (d: Deal) => margin(d) < 40 && !d.decision
const companyURL = (d: Deal) => d.name.toLowerCase().replace(/ /g, '') + '.example'

// Native RunOrgs employee marks. Geometry and colors follow src/Bot.tsx presets.
const shapes = [
  ['Orbit', 'M9 2h2v3h4v2h2v2h1v4h-2v2h-3v2h-2v-2H9v2H7v-2H4v-2H2V9h1V7h2V5h4Z'],
  ['Kit', 'M3 4h2v1h2v1h6V5h2V4h2v10h-2v2H5v-2H3Z'],
  ['Bloom', 'M6 2h3v1h2V2h3v2h-3v2h4v1h2v7h-2v1h-2v2h-2v-2H9v2H7v-2H5v-1H3V7h2V6h4V4H6Z'],
  ['Nova', 'M8 2h4v2h2v2h2v2h2v4h-2v2h-2v2h-2v2H8v-2H6v-2H4v-2H2V8h2V6h2V4h2Z'],
  ['Echo', 'M6 4h8v2h2v2h2v5h-2v3H4v-3H2V8h2V6h2Z'],
  ['Wisp', 'M7 3h6v1h2v2h1v2h1v8h-3v-2h-2v2H8v-2H6v2H3V8h1V6h1V4h2Z'],
]
const faces = [
  ['Bright', 'M6 8h2v4H6zM12 8h2v4h-2z'],
  ['Happy', 'M5 10h1V8h3v2h1v1H8v-1H7v1H5zM11 10h1V8h3v2h1v1h-2v-1h-1v1h-2z'],
  ['Visor', 'M5 8h10v3h-1v1h-3v-2H9v2H6v-1H5z'],
  ['Wink', 'M6 8h2v4H6zM11 10h4v2h-4z'],
  ['Calm', 'M5 9h4v2H5zM11 9h4v2h-4z'],
]
const colors = [
  ['Lime', '#cbf371', '#303c21'],
  ['Sky', '#84caff', '#203750'],
  ['Rose', '#ff9fb9', '#482637'],
  ['Apricot', '#ffac71', '#492e24'],
  ['Lilac', '#c2a6ff', '#362b51'],
  ['Mint', '#71e1c5', '#193e39'],
  ['Honey', '#ffda68', '#473820'],
  ['Pearl', '#e3e6ed', '#343942'],
]

export function avatar(id: number) {
  if (id < 0) return '<span class="rd-owner">Y</span>'
  const [, fill, base] = colors[id % colors.length]
  return `<svg class="rd-bot" aria-hidden="true" viewBox="0 0 20 20"><circle cx="10" cy="10" r="10" fill="${base}"/><path d="${shapes[id % 6][1]}" fill="${fill}"/><path d="${faces[(id * 3 + Math.floor(id / 6)) % 5][1]}" fill="#14151a"/></svg>`
}
const navGroups = [
  ['Workspace', 'overview', 'people', 'objectives', 'approvals', 'activity'],
  ['Business', 'crm', 'finance', 'projects', 'marketing', 'inventory', 'support', 'knowledge', 'intelligence'],
  ['System', 'infrastructure'],
]
const names: Record<string, string> = {
  overview: 'Overview',
  people: 'Employees',
  objectives: 'Objectives',
  approvals: 'Approvals',
  activity: 'Activity',
  crm: 'CRM & sales',
  finance: 'Finance',
  projects: 'Projects',
  marketing: 'Marketing',
  inventory: 'Inventory',
  support: 'Support',
  knowledge: 'Knowledge',
  intelligence: 'Intelligence',
  infrastructure: 'Infrastructure',
  hire: 'Hire employee',
  profile: 'Profile',
  permissions: 'Permissions',
  computer: 'Computer',
  memory: 'Memory',
  conversation: 'Team conversation',
  proposal: 'Proposal',
  pricing: 'Pricing',
  review: 'Review',
  research: 'Research',
  message: 'Message',
  invoice: 'Invoice',
  contact: 'Contact',
  record: 'Activity detail',
  project: 'Project',
  budget: 'Approval rules',
  payroll: 'Payroll',
  report: 'Morning briefing',
}
const groups: Record<string, string> = {
  profile: 'people',
  permissions: 'people',
  hire: 'people',
  computer: 'people',
  memory: 'people',
  message: 'people',
  conversation: 'objectives',
  research: 'crm',
  proposal: 'crm',
  pricing: 'finance',
  review: 'approvals',
  invoice: 'finance',
  record: 'activity',
  contact: 'crm',
  project: 'projects',
  budget: 'approvals',
  payroll: 'people',
  report: 'overview',
}
const icons: Record<string, string> = {
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  people:
    'M16 21v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M16 3q6 4 0 7M18 14q4 1 3 7',
  objectives: 'M20 10a8 8 0 1 1-6-6M16 12a4 4 0 1 1-4-4M12 12l9-9M17 3v4h4',
  approvals: 'M21 11v8q0 2-2 2H5q-2 0-2-2V5q0-2 2-2h10M8 11l4 4 9-11',
  activity: 'M3 12h4l3-9 4 18 3-9h4',
  crm: 'M3 6h18v15H3zM8 6V3h8v3M3 12h18M10 12v2h4v-2',
  finance: 'M3 10h18M4 7l8-4 8 4M6 13v5M12 13v5M18 13v5M3 21h18',
  projects: 'M3 5h7l2 3h9v12H3zM3 10h18',
  marketing: 'M3 10h6l11-6v16L9 14H3zM6 14l2 6h3l-2-6V10',
  inventory: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7 5l9 5',
  support: 'M3 5h18v13H9l-6 4zM8 10h8M8 14h4',
  knowledge: 'M5 4h14v16H5q-2-2 0-4h14M4 5v13M9 4v12',
  intelligence: 'M3 20h18M6 16v-4M12 16V8M18 16V4',
  infrastructure: 'M3 3h18v14H3zM12 17v4M8 21h8',
}
function icon(id: string) {
  return `<svg class="rd-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[id]}"/></svg>`
}

type View = { key: string; id: number; tab: number; note: string }
export function showDemo(root: HTMLElement, view: string, id?: number): void {
  const history: View[] = []
  let page: View = { key: view, id: id ?? (view === 'review' ? 4 : 0), tab: 0, note: '' }
  let query = ''
  let handlers: Array<() => void> = []
  let submit: ((data: FormData) => void) | null = null
  const actions = (...buttons: string[]) => '<div class="rd-actions">' + buttons.join('') + '</div>'
  const button = (label: string, onPress: () => void, style = 'plain', attrs = '') => {
    const n = handlers.push(onPress) - 1
    return `<button type="button" data-command="${n}" class="rd-${style}" ${attrs}>${label}</button>`
  }
  function go(key: string, idx = 0, tab = 0) {
    history.push(page)
    page = { key, id: idx, tab, note: '' }
    render()
  }
  function refresh(note = '', resetScroll = false) {
    page.note = note
    render(!resetScroll)
  }
  function link(label: string, key: string, idx = 0, style = 'plain') {
    return button(
      label,
      () => {
        go(key, idx)
        if (key === 'computer') emit('computer', idx)
      },
      style,
    )
  }
  const person = (idx: number) => link(avatar(idx) + owner(idx), 'profile', idx, 'person')
  const line = (label: string, value: string) =>
    `<div class="rd-line"><span>${label}</span><strong>${value}</strong></div>`
  const eyebrow = (label: string) => `<div class="rd-eyebrow">${label}</div>`
  const heading = (title: string, label = '', extra = '') =>
    `<div class="rd-heading"><div>${label ? eyebrow(label) : ''}<h2>${title}</h2></div>${extra}</div>`
  const row = (title: string, sub: string, end: string, fn: () => void, mark = '') =>
    button(
      `${mark}<span class="rd-grow"><strong>${title}</strong><small>${sub}</small></span><span class="rd-meta">${end}</span><span aria-hidden="true">→</span>`,
      fn,
      'row',
    )
  const tabs = (list: string[]) =>
    `<div class="rd-tabs">${list
      .map((label, index) =>
        button(
          label,
          () => {
            page.tab = index
            refresh('', true)
          },
          'tab',
          `aria-pressed="${page.tab === index}"`,
        ),
      )
      .join('')}</div>`
  const section = (title: string, body: string) => `<section class="rd-section"><h3>${title}</h3>${body}</section>`
  const note = (body: string) => `<div class="rd-note">${body}</div>`
  const stats = (entries: [string, string | number][]) =>
    `<dl class="rd-stats">${entries.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`
  const form = (body: string, label: string, fn: (data: FormData) => void) => {
    submit = fn
    return `<form class="rd-form">${body}<button class="rd-primary" type="submit">${label}</button></form>`
  }
  const amount = (label: string, key: string, value: number) =>
    `<label>${label} (USD)<input name="${key}" value="${value}" type="number" min="0" max="10000000" required></label>`
  const field = (label: string, key: string, value: string, placeholder = '') =>
    `<label>${label}<textarea name="${key}" maxlength="600" placeholder="${placeholder}" required>${escapeText(value)}</textarea></label>`
  const { opportunities: deals, employees } = state
  const total = (items: Deal[]) => items.reduce((sum, item) => sum + item.price, 0)
  const won = () => deals.filter((d) => d.stage === 'Won')
  const pending = () => deals.filter((d) => !d.approved)
  const forecast = () => total(deals.filter((d) => d.stage !== 'Lost' && d.stage !== 'Won'))
  const approvalCount = () => pending().length + Number(pendingCampaign()) + Number(state.draft === 'In review')
  const company = () => escapeText(state.company || 'Forma Studio')
  const hour = () => Math.floor(state.hour) % 24
  const timeLabel = () => padded(hour()) + ':' + padded(Math.floor((state.hour % 1) * 60))
  const rowEmployee = (e: Employee, i: number) =>
    row(
      e.name,
      escapeText(e.role),
      e.manager === -1 ? 'Reports to you' : owner(e.manager),
      () => go('profile', i),
      avatar(i),
    )
  const reports = (i: number) =>
    employees.map((e, index) => (e.manager === i ? rowEmployee(e, index) : '')).join('')
  const stageSummary = () =>
    stats([
      ['Active leads', deals.filter((d) => !['Lost', 'Won'].includes(d.stage)).length],
      ['Open pipeline', money(forecast())],
      ['Won', money(total(won()))],
    ])
  function activityRows(who = -1, limit = 100, prospect = -1) {
    const list = state.activity
      .map((entry, i) => ({ entry, i }))
      .filter(
        ({ entry: e }) =>
          (who < 0 || e.who === who) &&
          (prospect < 0 ||
            (['review', 'proposal', 'pricing', 'contact', 'invoice', 'crm'].includes(e.view) &&
              e.id === prospect)),
      )
    return (
      list
        .slice(0, limit)
        .map(({ entry: e, i }) =>
          row(escapeText(e.text), owner(e.who), e.time, () => go('record', i), avatar(e.who)),
        )
        .join('') || '<p>No new decisions recorded.</p>'
    )
  }
  function overview() {
    const late = state.hour >= 18
    return (
      heading(
        company(),
        timeLabel() + ' / Owner workspace',
        link('Assign objective', 'objectives', 0, 'primary'),
      ) +
      stats([
        ['AI employees', employees.length],
        ['Awaiting review', approvalCount()],
        ['Open pipeline', money(forecast())],
      ]) +
      section(
        late ? 'After hours' : 'Today',
        row(
          late ? 'Tomorrow’s briefing' : 'Review proposals',
          late ? task(0) : 'Five local prospects',
          late ? 'Olivia' : pending().length + ' pending',
          () => go(late ? 'report' : 'review', late ? 0 : 4),
          avatar(0),
        ) +
          row(
            'Employee workspaces',
            'See what each person is working on',
            employees.length + ' desks',
            () => go('people'),
            icon('people'),
          ) +
          row(
            'Business applications',
            'Inspect sales and customer records',
            won().length + ' won',
            () => go('crm'),
            icon('crm'),
          ),
      ) +
      section('Recent activity', activityRows(-1, 3))
    )
  }
  function people() {
    return (
      heading('Employees', 'Organization', link('Hire employee', 'hire', 0, 'primary')) +
      tabs(['Directory', 'Reporting lines', 'Payroll']) +
      (page.tab === 0
        ? employees.map(rowEmployee).join('')
        : page.tab === 1
          ? employees
              .map((e, i) =>
                employees.some((m) => m.manager === i)
                  ? section(e.name + ' / ' + escapeText(e.role), reports(i))
                  : '',
              )
              .join('')
          : section(
              'Human payroll',
              line('Human employees on payroll', '0') +
                line('Scheduled payments', '$0') +
                '<p>No payroll is run in this simulation.</p>',
            ) +
            section(
              'AI operating costs',
              line('Model usage', '$180') +
                line('Workspace hosting', '$60') +
                line('Total this month', '$240') +
                '<p>These sample infrastructure expenses are separate from wages.</p>' +
                link('View finance', 'finance'),
            ))
    )
  }
  function profile(i: number) {
    const e = employees[i]
    if (!e) return people()
    const links = reports(i)
    return (
      heading(
        e.name,
        escapeText(e.department) + (i === 0 ? ' Office' : '') + ' / ' + escapeText(e.role),
        avatar(i),
      ) +
      actions(
        link('Message', 'message', i),
        link('View computer', 'computer', i, 'primary'),
        link('Inspect activity', 'activity', i),
      ) +
      section('Responsibilities', e.tasks.map((t, j) => line(padded(j + 1), escapeText(t))).join('')) +
      section(
        'Workspace',
        line('Computer', link(e.name.split(' ')[0] + '’s workspace', 'computer', i, 'text')) +
          line('Memory', link('Persistent ↗', 'memory', i, 'text')) +
          line('Reports to', e.manager < 0 ? 'You' : person(e.manager)) +
          line('Access', e.permissions.map(escapeText).join(' · ') || 'No access') +
          link('Edit permissions', 'permissions', i),
      ) +
      (links ? section('Direct reports', links) : '')
    )
  }
  function permissions(i: number) {
    const e = employees[i]
    const tools = [
      'Browser',
      'CRM',
      'Company knowledge',
      'Projects',
      'Activity',
      'Finance',
      'Marketing',
      'Support',
      'Inventory',
      'Proposal drafts',
    ]
    return (
      heading('Permissions', e.name, avatar(i)) +
      note('Choose what this employee can open. The owner still reviews external actions.') +
      form(
        '<fieldset><legend>Workspace access</legend>' +
          tools
            .map(
              (tool) =>
                `<label><input type="checkbox" name="permission" value="${tool}" ${e.permissions.includes(tool) ? 'checked' : ''}>${tool}</label>`,
            )
            .join('') +
          '</fieldset>',
        'Save permissions',
        (data) => {
          e.permissions = data
            .getAll('permission')
            .map(String)
            .filter((tool) => tools.includes(tool))
          log(
            -1,
            'Updated ' + e.name + '’s access',
            'profile',
            i,
            e.permissions.join(', ') || 'All tool access removed.',
          )
          go('profile', i)
          emit('policy', i)
        },
      )
    )
  }
  function hire() {
    if (employees.length >= 9)
      return (
        heading('Your new hire', 'Organization') +
        rowEmployee(employees[8], 8) +
        note('The sample office has room for one additional employee.')
      )
    return (
      heading('Who would you like to hire?', 'Organization / New employee') +
      form(
        `<div class="rd-pair"><label>Role<input name="role" value="Research Analyst" maxlength="60" required></label><label>Reports to<select name="manager">${employees.map((e, i) => `<option value="${i}" ${i === 1 ? 'selected' : ''}>${escapeText(e.role)} · ${e.name.split(' ')[0]}</option>`).join('')}</select></label></div>` +
          field('Objective', 'objective', 'Identify qualified potential customers.') +
          '<fieldset><legend>Access</legend>' +
          ['Browser', 'CRM', 'Company knowledge']
            .map(
              (access) =>
                `<label><input type="checkbox" name="permission" value="${access}" checked>${access}</label>`,
            )
            .join('') +
          '</fieldset>',
        'Hire employee',
        (data) => {
          const role = String(data.get('role')).trim(),
            objective = String(data.get('objective')).trim(),
            manager = Number(data.get('manager'))
          if (!role || !objective) {
            refresh('Enter a role and objective.')
            return
          }
          if (employees.length >= 9) return
          const i =
            employees.push(
              employee(
                'Taylor Kim',
                role,
                employees[manager].department,
                manager,
                [objective],
                data.getAll('permission').map(String),
              ),
            ) - 1
          log(-1, 'Hired Taylor Kim', 'profile', i, role + ' reports to ' + owner(manager) + '.')
          go('profile', i)
          emit('hire', i)
        },
      )
    )
  }
  function memory(i: number) {
    const e = employees[i]
    return (
      heading(e.name.split(' ')[0] + '’s memory', 'Persistent context', person(i)) +
      preferences.map(([title, body]) => section(title, '<p>' + body + '</p>')).join('') +
      section('Current responsibility', '<p>' + escapeText(e.tasks[0]) + '</p>') +
      section('Recent decisions', activityRows(-1, 3))
    )
  }
  function message(i: number) {
    const e = employees[i]
    return (
      heading('Conversation', 'Private simulation', person(i)) +
      note('No live model is connected. Leave a note in this employee’s local activity history.') +
      e.messages.map((text) => section('You', '<p>' + escapeText(text) + '</p>')).join('') +
      form(field('Message', 'text', '', 'Write to ' + e.name.split(' ')[0] + '…'), 'Save message', (form) => {
        const text = String(form.get('text')).trim()
        if (!text) return
        e.messages.push(text)
        log(i, 'Received a note from you', 'message', i, text)
        refresh('Saved to this demonstration.')
      })
    )
  }
  function objective() {
    return (
      heading('Objectives', 'Led by Olivia Bennett', link('Team conversation', 'conversation')) +
      form(
        field('What should your company do next?', 'objective', state.objective || defaultObjective),
        'Assign objective',
        (data) => {
          const text = String(data.get('objective')).trim()
          if (!text) return
          state.objective = text
          log(0, 'Accepted a new objective', 'objectives', 0, text)
          refresh('Objective saved. This preview follows the sample website project.', true)
        },
      ) +
      section(
        'Three assignments',
        row('Qualify local prospects', 'James Foster', '5 selected', () => go('research'), avatar(1)) +
          row('Prepare proposals', 'Mia Chen', '5 written', () => go('proposal'), avatar(2)) +
          row(
            'Check project margins',
            'Daniel Brooks',
            deals.some(underReview) ? '1 exception' : 'Reviewed',
            () => go('review', 4),
            avatar(3),
          ),
      ) +
      actions(link('Review results', 'review', 4, 'primary'))
    )
  }
  function conversation() {
    return (
      heading('Team conversation', 'Project room / Website outreach') +
      [
        [
          0,
          'James, please qualify five prospects. Mia can use your notes to draft a proposal for each one. Daniel, check our margins before founder review.',
        ],
        [1, 'I checked 32 businesses. Five show a specific issue we can address. I saved the findings in CRM.'],
        [
          2,
          'I drafted a separate scope and timeline for each lead. All five are waiting in the review workspace.',
        ],
        [3, 'The original Coastline price left only a 20% gross margin. At $2,000 we reach 40%.'],
      ]
        .map(([id, text]) => `<div class="rd-chat">${person(Number(id))}<p>${text}</p></div>`)
        .join('') +
      actions(link('View evidence', 'research'), link('Review results', 'review', 4, 'primary'))
    )
  }
  function report() {
    return (
      heading('Tomorrow’s briefing', 'Executive Office / ' + timeLabel(), person(0)) +
      section(
        'Morning priorities',
        line('Pending requests', link(String(approvalCount()) + ' to review', 'approvals', 0, 'text')) +
          line('Outstanding invoices', money(1800 + total(won().filter((d) => d.invoiceApproved)))) +
          line('Overdue invoices', link('1 · $1,800', 'invoice', 5, 'text')) +
          line(
            'Customer onboarding',
            link(won().filter((d) => d.progress === 0).length + ' open', 'projects', 0, 'text'),
          ),
      ) +
      section('Completed assignments', activityRows(-1, 5))
    )
  }
  function browser(i: number) {
    const d = deals[i]
    return (
      `<div class="rd-browser"><div class="rd-address">${companyURL(d)} / Sample page</div><div class="rd-website"><b>${d.name}</b><p>${['Request a roofing estimate', 'Make an appointment', 'Our project gallery', 'Browse our services', 'Emergency electrical service'][i]}</p><span>${['Estimate form · 960 px fixed width', 'Call our front desk · Weekdays 9–5', '18 original images · 27 MB', 'Residential · Trade · Styling', 'Residential repairs · Call for pricing'][i]}</span></div></div>` +
      section('Inspection notes', '<p>' + d.evidence + '</p>')
    )
  }
  function computer(i: number) {
    const e = employees[i]
    const restricted = (name: string) =>
      note(name + ' is disabled for this employee. ' + link('Edit permissions', 'permissions', i, 'text'))
    return (
      heading(e.name.split(' ')[0] + '’s workspace', 'Computer / Simulated desktop', person(i)) +
      '<div class="rd-window">' +
      tabs(['Browser', 'Knowledge', 'Organization', 'Tasks', 'Company plan']) +
      [
        e.permissions.includes('Browser')
          ? browser(0) + link('Inspect all five sources', 'research')
          : restricted('Browser'),
        e.permissions.includes('Company knowledge')
          ? preferences.map(([title, text]) => section(title, '<p>' + text + '</p>')).join('') +
            link('Open memory', 'memory', i)
          : restricted('Company knowledge'),
        line('Founder', 'You') + employees.map(rowEmployee).join(''),
        section(
          'Current task · ' + timeLabel(),
          row(escapeText(task(i)), e.name, 'Working', () => go(homeViews[i] ?? 'objectives'), avatar(i)),
        ) +
          section('Queue', e.tasks.map((t, j) => line(padded(j + 1), escapeText(t))).join('')) +
          link('Activity', 'activity', i),
        section(
          'Company plan',
          line('01 · Organize the team', 'Complete') +
            line('02 · Assign responsibilities', state.ownersPlan ? 'Complete' : 'In progress') +
            line('03 · Review proposals', pending().length + ' pending'),
        ) +
          (state.ownersPlan
            ? employees.map((e, j) => line(owner(j), escapeText(e.tasks[0]))).join('')
            : button(
                'Prepare responsibilities',
                () => {
                  state.ownersPlan = true
                  log(
                    i,
                    'Prepared the team plan',
                    'people',
                    0,
                    'Responsibilities assigned across the sample team.',
                  )
                  refresh('Responsibilities prepared.')
                },
                'primary',
              )),
      ][page.tab] +
      '</div>' +
      actions(
        link('View computer owner', 'profile', i),
        link('Open ' + names[homeViews[i] ?? 'objectives'], homeViews[i] ?? 'objectives'),
      )
    )
  }
  function selectDeal(i: number) {
    return `<label class="rd-select"><span>Prospect</span><select data-prospect>${deals.map((d, j) => `<option value="${j}" ${j === i ? 'selected' : ''}>${d.name}</option>`).join('')}</select></label>`
  }
  function dealMenu(i: number) {
    return actions(
      ...['research', 'proposal', 'pricing', 'review']
        .filter((key) => key !== page.key)
        .map((key) => link(names[key], key, i)),
    )
  }
  function research(i: number) {
    return (
      heading('Research', 'Sample evidence / James Foster', selectDeal(i)) +
      browser(i) +
      line('Observation', deals[i].observation) +
      line('Opportunity', deals[i].opportunity) +
      dealMenu(i)
    )
  }
  function proposal(i: number) {
    const d = deals[i]
    if (page.tab === 1 && !d.approved) {
      return (
        heading('Edit proposal', d.name + ' / Mia Chen') +
        form(field('Proposed scope of work', 'scope', d.scope), 'Save draft', (data) => {
          const next = String(data.get('scope')).trim()
          if (!next) return
          d.scope = next
          page.tab = 0
          log(-1, 'Edited proposal for ' + d.name, 'proposal', i, next)
          refresh('Scope saved in the draft.', true)
        }) +
        button('Cancel', () => {
          page.tab = 0
          refresh('', true)
        })
      )
    }
    return (
      heading('Proposal', 'Document ' + padded(i + 1) + ' / Mia Chen', selectDeal(i)) +
      `<article class="rd-document">${eyebrow(company() + ' / ' + (d.approved ? 'Approved' : 'Draft'))}<h3>${d.name}</h3><p>${d.opportunity}</p>` +
      section('Current website observations', '<p>' + d.evidence + '</p>') +
      section('Recommended improvements', '<p>' + d.solution.split('. ')[0] + '.</p>') +
      section(
        'Proposed scope of work',
        '<p>' +
          escapeText(d.scope) +
          ' Allow ' +
          d.hours +
          ' hours across ' +
          Math.ceil(d.hours / 10) +
          ' weeks.</p>',
      ) +
      section(
        'Timeline & deliverables',
        '<p>First week for discovery and design. Final week for testing and handover. ' +
          d.solution.split('. ')[1] +
          '</p>',
      ) +
      line('Proposed price', money(d.price)) +
      '</article>' +
      (d.approved
        ? ''
        : button('Edit scope', () => {
            page.tab = 1
            refresh('', true)
          })) +
      dealMenu(i)
    )
  }
  function pricing(i: number) {
    const d = deals[i]
    return (
      heading('Pricing', 'Estimate / Daniel Brooks', selectDeal(i)) +
      stats([
        ['Total estimated cost', money(cost(d))],
        ['Proposed price', money(d.price)],
        ['Gross margin', margin(d) + '%'],
      ]) +
      section(
        'Cost estimate',
        line('Estimated labor', d.hours + ' hours') +
          line('Internal hourly cost', '$45') +
          line('Labor subtotal', money(d.hours * 45)) +
          line('Additional costs', money(d.extras)) +
          line('Estimated gross profit', money(d.price - cost(d))),
      ) +
      (underReview(d) ? note('This proposal falls below your 40% minimum margin.') : '') +
      dealMenu(i)
    )
  }
  function review(i: number) {
    const d = deals[i]
    function decide(choice: string) {
      d.decision = choice
      if (choice !== 'Kept original') d.price = 2000
      log(
        choice === 'Revised' ? 3 : -1,
        choice + ' · ' + d.name,
        'review',
        i,
        money(d.price) + ' against ' + money(cost(d)) + ' cost. Gross margin ' + margin(d) + '%.',
      )
      refresh(choice === 'Revised' ? 'Daniel returned a revised estimate.' : choice + ' · ' + money(d.price), true)
      if (choice === 'Revised') emit('revision', i)
    }
    const next = deals.findIndex((item, j) => !item.approved && j !== i)
    const decision = underReview(d)
      ? note(
          '<b>Below your minimum margin of 40%.</b><p>Daniel recommends increasing the price to $2,000. The scope and cost stay the same.</p>' +
            actions(
              button('Use recommended price', () => decide('Accepted recommendation'), 'primary'),
              button('Request a revision', () => decide('Revised')),
              button('Keep current price', () => decide('Kept original')),
            ),
        )
      : (d.decision
          ? note(
              '<b>' +
                d.decision +
                '</b><p>Original price $1,500 · 20% margin. ' +
                (d.price === d.original
                  ? 'The founder allowed a one-time exception.'
                  : 'At $2,000 the $800 gross profit meets the 40% minimum.') +
                '</p>',
            )
          : '') +
        (d.approved
          ? note(
              'Approved and filed. No message was sent.' +
                (next >= 0 ? ' ' + link('Review next →', 'review', next, 'text') : ''),
            )
          : button(
              'Approve proposal',
              () => {
                d.approved = true
                log(
                  -1,
                  'Approved ' + d.name,
                  'proposal',
                  i,
                  'Filed locally at ' + money(d.price) + '. No message was sent.',
                )
                if (!pending().length)
                  log(0, 'Completed the objective', 'objectives', 0, 'Five approved proposals filed.')
                refresh('Approved and filed.', true)
                emit('approve', i)
              },
              'primary',
            ))
    return (
      heading(
        'Your team finished the assignment.',
        'Sample results / ' + pending().length + ' pending',
        selectDeal(i),
      ) +
      '<p>32 businesses reviewed · 5 opportunities · 5 CRM records · 5 proposals · 0 messages sent</p>' +
      section(
        d.name,
        stats([
          ['Estimated cost', money(cost(d))],
          ['Quoted price', money(d.price)],
          ['Gross margin', margin(d) + '%'],
        ]) + decision,
      ) +
      dealMenu(i) +
      section(
        'Proposal history',
        activityRows(-1, 4, i) + line('Prepared by', person(2)) + line('Pricing review', person(3)),
      )
    )
  }
  function changeStage(i: number, value: string) {
    const d = deals[i]
    if (!stageNames.includes(value) || d.stage === value || d.stage === 'Won') return
    d.stage = value
    const message =
      value === 'Won'
        ? 'Customer created. Emma owns onboarding, the project is open and Daniel prepared a draft invoice.'
        : 'Pipeline updated.'
    log(1, d.name + ' · ' + value, 'contact', i, message)
    refresh(message)
    if (value === 'Won') emit('won', i)
  }
  function crm() {
    return (
      heading('CRM & sales', 'Pipeline / James Foster', link('Research', 'research')) +
      stageSummary() +
      tabs(['Opportunities', 'Customers']) +
      (page.tab === 1 && !won().length
        ? note('Move a deal to Won to create a customer, project and draft invoice.')
        : deals
            .map((d, i) =>
              page.tab === 1 && d.stage !== 'Won'
                ? ''
                : row(d.name, d.contact + ' · ' + d.opportunity, d.stage + ' · ' + money(d.price), () =>
                    go('contact', i),
                  ),
            )
            .join(''))
    )
  }
  function contact(i: number) {
    const d = deals[i]
    return (
      heading(d.name, d.stage === 'Won' ? 'Customer / CRM' : 'Opportunity / CRM', selectDeal(i)) +
      line('Estimated value', money(d.price)) +
      line('Owner', person(1)) +
      line('Contact', d.contact + ' · hello@' + companyURL(d)) +
      line('Email history', 'No outreach sent') +
      line(
        'Next action',
        d.stage === 'Won'
          ? 'Onboard client'
          : d.stage === 'Lost'
            ? 'Archived'
            : d.approved
              ? 'Review follow-up'
              : 'Approve the scope',
      ) +
      (d.stage === 'Won'
        ? section(
            'Customer records',
            actions(
              link('Open project', 'project', i, 'primary'),
              link('View invoice', 'invoice', i),
              button('Customers', () => go('crm', 0, 1)),
            ),
          )
        : section(
            'Opportunity stage',
            actions(
              ...stageNames.map((stage) =>
                button(
                  stage,
                  () => changeStage(i, stage),
                  d.stage === stage ? 'primary' : 'plain',
                  `aria-pressed="${d.stage === stage}"`,
                ),
              ),
            ),
          )) +
      dealMenu(i) +
      section(
        'Notes',
        '<p>' +
          d.evidence +
          '</p>' +
          d.notes.map((n) => '<p>' + escapeText(n) + '</p>').join('') +
          form(field('New note', 'note', '', 'Add context for James…'), 'Save note', (data) => {
            const text = String(data.get('note')).trim()
            if (!text) return
            d.notes.push(text)
            log(-1, 'Added a customer note', 'contact', i, text)
            refresh('Note saved.')
          }),
      )
    )
  }
  const receivables = () => 1800 + total(won().filter((d) => d.invoiceApproved))
  const expenses = () => 240 + (state.campaign === 'Approved' ? state.campaignRequest : 0)
  function invoiceRows() {
    return (
      deals
        .map((d, i) =>
          d.stage === 'Won'
            ? row(
                d.name,
                'Invoice 10' + (i + 1) + ' · ' + (d.invoiceApproved ? 'Outstanding' : 'Draft'),
                money(d.price),
                () => go('invoice', i),
              )
            : '',
        )
        .join('') + row('Walnut Studio', 'Invoice 100 · Overdue', '$1,800', () => go('invoice', 5))
    )
  }
  function finance() {
    return (
      heading('Finance', 'Current month / Daniel Brooks', link('Pricing', 'pricing')) +
      stats([
        ['Revenue', '$6,400'],
        ['Expenses', money(expenses())],
        ['Cash flow', money(6400 - expenses())],
      ]) +
      section(
        'Invoices',
        line('Outstanding', money(receivables())) +
          line('Expected within 30 days', money(receivables() - 1800)) +
          invoiceRows(),
      ) +
      section(
        'Transactions',
        line('01 · Cedar House / Project paid', '+$6,400') +
          line('02 · Workspace hosting', '−$60') +
          line('03 · Model usage', '−$180') +
          (state.campaign === 'Approved'
            ? line('04 · Advertising campaign', '−' + money(state.campaignRequest))
            : ''),
      )
    )
  }
  function invoice(i: number) {
    const d = deals[i]?.stage === 'Won' ? deals[i] : undefined
    const name = d?.name ?? 'Walnut Studio'
    const price = d?.price ?? 1800
    return (
      heading(
        'Invoice ' + (d ? '10' + (i + 1) : '100'),
        name + ' / ' + (d ? (d.invoiceApproved ? 'Outstanding' : 'Draft') : 'Overdue'),
      ) +
      '<article class="rd-document">' +
      eyebrow(company()) +
      section(
        'Line items',
        line('Discovery and design', money(price * 0.4)) +
          line(d?.opportunity ?? 'Website implementation', money(price * 0.6)) +
          line('Amount due', money(price)),
      ) +
      line('Terms', d ? '30 days' : '14 days past due') +
      line('Payment status', 'Unpaid') +
      '</article>' +
      (d && underReview(d)
        ? note('Resolve the pricing discrepancy before approval. ' + link('Review price', 'review', i, 'text'))
        : d && !d.invoiceApproved
          ? button(
              'Approve invoice',
              () => {
                d.invoiceApproved = true
                log(
                  -1,
                  'Approved invoice for ' + d.name,
                  'invoice',
                  i,
                  'Receivables updated by ' + money(d.price) + '. No invoice was sent.',
                )
                refresh('Approved. Receivables updated. No invoice was sent.')
              },
              'primary',
            )
          : '') +
      actions(link('All invoices', 'finance'))
    )
  }
  function projects() {
    return (
      heading('Projects', 'Delivery / Emma Wilson', link('Open CRM', 'crm')) +
      section(
        'Active',
        deals
          .map((d, i) =>
            d.stage === 'Won' ? row(d.name, d.opportunity, d.progress + '/3', () => go('project', i)) : '',
          )
          .join('') + row('Walnut Studio', 'Website implementation', '2/3', () => go('project', 5)),
      )
    )
  }
  function project(i: number) {
    const d = deals[i]?.stage === 'Won' ? deals[i] : undefined
    const progress = d?.progress ?? 2
    return (
      heading(
        d?.name ?? 'Walnut Studio',
        'Project / ' + (progress === 3 ? 'Complete' : 'In progress'),
        person(6),
      ) +
      section(
        'Milestones',
        ['Customer onboarding', 'Prepare deliverables', 'Final handover']
          .map((task, j) =>
            line(
              task + ' · Day ' + [1, 7, 14][j],
              j < progress
                ? 'Complete'
                : j === progress && d
                  ? button('Mark complete', () => {
                      d.progress++
                      log(6, d.name + ' · ' + task, 'project', i, 'Milestone completed.')
                      refresh('Milestone completed.')
                    })
                  : j > progress
                    ? 'Waiting for step ' + j
                    : 'Awaiting payment',
            ),
          )
          .join(''),
      ) +
      section(
        'Deliverables',
        '<p>' + (d?.solution ?? 'Deliver the reviewed website and owner guide after final payment.') + '</p>',
      ) +
      actions(link('View invoice', 'invoice', d ? i : 5), link('All projects', 'projects'))
    )
  }
  function marketing() {
    return (
      heading('Marketing', 'Campaign calendar / Mia Chen', person(2)) +
      section(
        'This week',
        line('Mon · Content draft', state.draft) +
          line('Wed · Ad launch', state.campaign + ' · ' + money(state.campaignRequest)) +
          line('Fri · Scheduled post', state.draft === 'Approved' ? 'Prepared' : 'Awaiting review'),
      ) +
      (state.draft === 'Draft'
        ? form(field('Campaign draft', 'copy', state.draftCopy), 'Send for approval', (data) => {
            const copy = String(data.get('copy')).trim()
            if (!copy) return
            state.draftCopy = copy
            state.draft = 'In review'
            log(2, 'Submitted campaign copy', 'approvals', 0, copy)
            go('approvals')
          })
        : '<p>' + escapeText(state.draftCopy) + '</p>' + link('View approvals', 'approvals')) +
      section(
        'Previous campaign',
        stats([
          ['Views', '1,200'],
          ['Site visits', '96'],
          ['Click rate', '8%'],
        ]),
      )
    )
  }
  function inventory() {
    const items =
      [
        [
          ['Design seats', 'Studio Tools', '4', '6'],
          ['Stock image credits', 'Archive Co', '28', '10'],
          ['Domain credits', 'Domain Desk', '3', '2'],
        ],
        [
          ['Oak side table', 'Nord Mill', '7', '12'],
          ['Linen chair', 'Cove Textiles', '15', '10'],
          ['Desk lamp', 'Arc Lighting', '4', '5'],
        ],
        [
          ['Gloves / boxes', 'North Supplies', '3', '10'],
          ['Microfiber packs', 'Spire Cleaning', '12', '8'],
          ['Floor cleaner / liters', 'North Supplies', '15', '20'],
        ],
      ][state.scenario] ?? []
    return (
      heading('Inventory', 'Operations / ' + company(), person(4)) +
      items
        .map(([item, supplier, current, min], i) =>
          section(
            item,
            line('Supplier', supplier) +
              line('Available / minimum', current + ' / ' + min) +
              (Number(current) >= Number(min)
                ? '<p>Stock meets the minimum.</p>'
                : state.reorder[i]
                  ? note('Purchase draft saved. No order placed.')
                  : button('Draft reorder · ' + (Number(min) - Number(current)) + ' units', () => {
                      state.reorder[i] = true
                      log(4, 'Drafted reorder for ' + item, 'inventory', i, 'No order placed.')
                      refresh()
                    })),
          ),
        )
        .join('')
    )
  }
  function support() {
    return (
      heading('Customer support', 'Ticket 013 / ' + state.support, person(5)) +
      section('Walnut Studio', '<p>Could you resend the invoice for our website? I can’t find the original.</p>') +
      line('09:18', 'Request received') +
      line('09:26', 'Alex prepared a response') +
      section(
        'Proposed reply',
        '<p>Hi Jo, I can help with that. Would you confirm the billing contact so we can share invoice 100 securely?</p>',
      ) +
      actions(
        link('Inspect invoice', 'invoice', 5),
        state.support === 'Open'
          ? button('Escalate to Finance', () => {
              state.support = 'Escalated'
              log(5, 'Escalated ticket 013', 'support', 0, 'Daniel will check the billing contact.')
              refresh('Daniel will review the billing contact.')
            })
          : person(3),
      )
    )
  }
  function knowledge() {
    const library = [
      ...preferences,
      ['Client onboarding', 'Emma confirms the scope, assigns deliverables and requests a billing contact.'],
      ['Founder objective', state.objective],
      ['Company plan', employees.map((e) => e.name + ' — ' + e.tasks[0] + '.').join(' ')],
    ]
    return (
      heading('Knowledge', 'Shared documents / ' + company()) +
      '<label class="rd-search">Search documents<input type="search" placeholder="Search policies and procedures" value="' +
      escapeText(query) +
      '"></label>' +
      library
        .map(
          ([title, body]) =>
            '<details data-doc><summary>' + title + '</summary><p>' + escapeText(body) + '</p></details>',
        )
        .join('') +
      '<p data-empty hidden>No matching documents.</p>'
    )
  }
  function intelligence() {
    return (
      heading('Intelligence', 'Performance / ' + company()) +
      stats([
        ['Conversion', Math.round((won().length / deals.length) * 100) + '%'],
        ['Booked value', money(total(won()))],
        ['Expected receipts', money(receivables())],
      ]) +
      section(
        'Forecast',
        line('Open opportunities', money(forecast())) +
          line('New business won', money(total(won()))) +
          line('Projected gross profit on wins', money(won().reduce((sum, d) => sum + d.price - cost(d), 0))) +
          '<p>Projected profit excludes operating expenses. Unpaid invoices stay out of cash flow.</p>',
      ) +
      section(
        'Underlying records',
        deals.map((d, i) => row(d.name, d.stage, money(d.price), () => go('contact', i))).join('') + invoiceRows(),
      )
    )
  }
  function budgetHint(amount: number, threshold: number, monthly: number, allocation: number) {
    if (amount > Math.min(monthly, allocation))
      return 'Above the available allocation. Lower the request or raise the budget first.'
    return amount > threshold
      ? 'Above the per-action limit. A one-time owner decision is required.'
      : 'Within the spending limit. Advertising still requires founder approval.'
  }
  function policyControls() {
    return (
      section(
        'Autonomy',
        actions(
          ...rules.map(([name]) =>
            button(
              name,
              () => {
                if (state.autonomy === name) return
                state.autonomy = name
                log(-1, 'Set autonomy to ' + name, 'budget', 0, 'Restricted actions still require approval.')
                refresh()
                emit('policy')
              },
              state.autonomy === name ? 'primary' : 'plain',
              `aria-pressed="${state.autonomy === name}"`,
            ),
          ),
        ) +
          '<p>' +
          (rules.find(([key]) => key === state.autonomy)?.[1] ?? '') +
          '</p>',
      ) +
      section(
        'Spending limits',
        form(
          '<div class="rd-pair">' +
            amount('Monthly budget', 'monthly', state.budget) +
            amount('Per action', 'limit', state.threshold) +
            amount('Marketing allocation', 'allocation', state.allocation) +
            '</div>' +
            '<p data-preview>' +
            budgetHint(state.campaignRequest, state.threshold, state.budget, state.allocation) +
            '</p>',
          'Save limits',
          (data) => {
            const monthly = Number(data.get('monthly')),
              threshold = Number(data.get('limit')),
              allocation = Number(data.get('allocation'))
            if (allocation > monthly || threshold > monthly) {
              refresh('The allocation and limit cannot exceed the monthly budget.')
              return
            }
            if (state.campaign === 'Approved' && allocation < state.campaignRequest) {
              refresh('The allocation must cover the approved request.')
              return
            }
            Object.assign(state, { budget: monthly, threshold, allocation })
            log(
              -1,
              'Updated spending policy',
              'budget',
              0,
              'Monthly ' +
                money(monthly) +
                ' · Action limit ' +
                money(threshold) +
                ' · Marketing ' +
                money(allocation),
            )
            refresh('Spending limits saved.')
            emit('policy')
          },
        ),
      )
    )
  }
  function approvals() {
    const decide = (approved: boolean) => {
      state.campaign = approved ? 'Approved' : 'Declined'
      const result = approved
        ? 'Simulation only. The campaign can proceed. No money was spent.'
        : 'Returned to Mia with a request for a lower budget.'
      log(-1, state.campaign + ' the campaign', 'marketing', 0, result)
      refresh(result, true)
      emit(approved ? 'approve' : 'decline', 2)
    }
    const amountAllowed = state.campaignRequest <= Math.min(state.budget, state.allocation)
    return (
      heading('Approvals', approvalCount() + ' pending / Owner review', link('Approval rules', 'budget')) +
      section(
        'Launch advertising campaign',
        line('Requested by', person(2)) +
          line('Requested budget', money(state.campaignRequest)) +
          line('Authorized limit', money(state.threshold)) +
          (pendingCampaign()
            ? note(budgetHint(state.campaignRequest, state.threshold, state.budget, state.allocation)) +
              (page.tab === 1
                ? form(amount('New budget', 'amount', state.campaignRequest), 'Update budget', (form) => {
                    const value = Number(form.get('amount'))
                    if (value <= 0) {
                      refresh('Enter a budget above zero.')
                      return
                    }
                    state.campaignRequest = value
                    page.tab = 0
                    log(-1, 'Changed campaign budget', 'approvals', 0, 'Requested amount ' + money(value))
                    refresh('Budget updated. Review before approving.')
                  })
                : actions(
                    button('Approve', () => decide(true), 'primary', amountAllowed ? '' : 'disabled'),
                    button('Decline', () => decide(false)),
                    button('Change budget', () => {
                      page.tab = 1
                      refresh()
                    }),
                  ))
            : note(
                state.campaign === 'Approved'
                  ? 'Approved in the simulation. No money was spent.'
                  : 'Declined. Mia received your request to revise the budget.',
              )),
      ) +
      (state.draft === 'In review'
        ? section(
            'Campaign copy',
            '<p>' +
              escapeText(state.draftCopy) +
              '</p>' +
              actions(
                ...['Approve copy', 'Return draft'].map((label, i) =>
                  button(label, () => {
                    state.draft = i ? 'Draft' : 'Approved'
                    log(-1, label, 'marketing', 0, 'Draft updated. No publication occurred.')
                    refresh('Copy reviewed.')
                  }),
                ),
              ),
          )
        : '') +
      section(
        'Proposals',
        deals
          .map((d, i) =>
            row(
              d.name,
              underReview(d) ? 'Below margin' : d.approved ? 'Approved' : 'Awaiting review',
              money(d.price),
              () => go('review', i),
            ),
          )
          .join(''),
      )
    )
  }
  function activity() {
    const all = page.id < 0 || !employees[page.id]
    return (
      heading('Activity', all ? 'Organization' : owner(page.id), all ? '' : link('All activity', 'activity', -1)) +
      section(
        'Scheduled work · ' + timeLabel(),
        employees
          .map((e, i) => {
            if (!all && i !== page.id) return ''
            const night = state.hour >= 18
            const finished = night && state.hour > 19 + i * 0.55 && i !== 0
            const label = finished ? 'Complete' : night && state.hour < 18 + i * 0.3 ? 'Queued' : 'Working'
            return row(
              escapeText(task(i)),
              e.name,
              label,
              () => go(night && i === 0 ? 'report' : (homeViews[i] ?? 'objectives')),
              avatar(i),
            )
          })
          .join(''),
      ) +
      section('Session history', activityRows(all ? -1 : page.id))
    )
  }
  function record() {
    const e = state.activity[page.id]
    if (!e) return overview()
    return (
      heading(escapeText(e.text), e.time + ' / Activity') +
      line('Recorded by', e.who === -1 ? 'You' : person(e.who)) +
      line('Source', 'Sample workspace') +
      section('Result', '<p>' + escapeText(e.result) + '</p>') +
      actions(link('Open ' + names[e.view], e.view, e.id, 'primary'), link('Back to activity', 'activity', -1))
    )
  }
  function infrastructure() {
    const layers = [
      ['Your organization', 'You direct ' + company() + '. Olivia coordinates its employees.', 'people'],
      ['AI employees', employees.length + ' identities with roles and permissions.', 'profile'],
      ['Business applications', 'The demo shares customer, invoice and project records.', 'crm'],
      [
        'Virtual computers',
        'Inspect a simulated employee desktop. Actual Linux workspaces require Docker.',
        'computer',
      ],
      [
        'Models and infrastructure',
        'The desktop supports local model connections. No model is running in this preview.',
        'intelligence',
      ],
      ['Your data', 'This preview keeps changes in the current tab.', 'knowledge'],
    ]
    return (
      heading('Infrastructure', 'Workspace / Self-hosted') +
      layers.map(([name, info, key], i) => row(name, info, padded(i + 1), () => go(key))).join('') +
      section(
        'Connections & usage',
        line('Providers connected', '0') + line('Model calls', '0') + line('External actions', '0'),
      )
    )
  }
  function render(preserve = false) {
    const previous = root.querySelector('.rd-body')
    const scroll = preserve ? (previous?.scrollTop ?? 0) : 0
    const navScroll = root.querySelector('.rd-nav')?.scrollTop ?? 0
    const active = document.activeElement
    const command =
      preserve && active instanceof HTMLElement && root.contains(active) ? active.dataset.command : null
    handlers = []
    submit = null
    const group = groups[page.key] ?? page.key
    const nav = navGroups
      .map(
        ([label, ...list]) =>
          eyebrow(label) +
          list
            .map((key) =>
              button(
                icon(key) + names[key] + (key === 'approvals' ? `<span>${approvalCount()}</span>` : ''),
                () => go(key, key === 'activity' ? -1 : 0),
                'navitem',
                group === key ? 'aria-current="page"' : '',
              ),
            )
            .join(''),
      )
      .join('')
    const routes: Record<string, (index: number) => string> = {
      overview,
      people,
      objectives: objective,
      approvals,
      activity,
      crm,
      finance,
      projects,
      marketing,
      inventory,
      support,
      knowledge,
      intelligence,
      infrastructure,
      hire,
      profile,
      permissions,
      computer,
      memory,
      conversation,
      proposal,
      pricing,
      review,
      research,
      message,
      invoice,
      contact,
      record,
      project,
      report,
      budget: () => heading('Approval rules', 'Owner controls', link('Approvals', 'approvals')) + policyControls(),
      payroll: () => {
        page.tab = 2
        return people()
      },
      sales: crm,
    }
    const before = history.length
      ? button(
          '←',
          () => {
            page = history.pop()!
            render()
          },
          'previous',
          'aria-label="Previous view"',
        )
      : ''
    if (['memory', 'computer', 'message', 'profile', 'permissions'].includes(page.key) && !employees[page.id])
      page.id = 0
    if (['research', 'contact', 'pricing', 'proposal', 'review'].includes(page.key) && !deals[page.id])
      page.id = page.key === 'review' ? 4 : 0
    const current = Object.hasOwn(routes, page.key) ? routes[page.key] : overview
    const html = current(page.id)
    root.innerHTML = `<div class="ro-demo">
      <div class="rd-bar">
        <div class="rd-brand"><img src="/icon.svg" width="18" height="18" alt="">RunOrgs</div>
        <span class="rd-company">${company()}</span>
        <span class="rd-simulation">Simulation · Fictional data</span>
      </div>
      <nav aria-label="Preview applications" class="rd-nav">${nav}</nav>
      <div class="rd-content">
        <div class="rd-path">${before}<span>${names[group] ?? 'Workspace'}${group !== page.key ? ' / ' + names[page.key] : ''}</span>
          <select aria-label="Preview applications" data-nav>${page.key !== group ? `<option disabled selected>${names[page.key]}</option>` : ''}${navGroups.map(([label, ...list]) => `<optgroup label="${label}">${list.map((key) => `<option value="${key}" ${key === page.key ? 'selected' : ''}>${names[key]}</option>`).join('')}</optgroup>`).join('')}</select>
          <span class="rd-clock">${timeLabel()}</span>
        </div>
        <div class="rd-body" tabindex="-1">${page.note ? `<div class="rd-feedback" role="status">${escapeText(page.note)}</div>` : ''}${html}</div>
      </div></div>`
    const navEl = root.querySelector('.rd-nav')!
    navEl.scrollTop = navScroll
    const body = root.querySelector<HTMLElement>('.rd-body')!
    body.scrollTop = scroll
    root.querySelectorAll<HTMLElement>('[data-command]').forEach((el) => {
      el.onclick = () => handlers[Number(el.dataset.command)]?.()
    })
    root.querySelectorAll<HTMLFormElement>('form').forEach((el) => {
      el.onsubmit = (event) => {
        event.preventDefault()
        submit?.(new FormData(el))
      }
    })
    const navSelect = root.querySelector<HTMLSelectElement>('[data-nav]')!
    navSelect.onchange = () => go(navSelect.value, navSelect.value === 'activity' ? -1 : 0)
    const picker = root.querySelector<HTMLSelectElement>('[data-prospect]')
    if (picker)
      picker.onchange = () => {
        page.id = Number(picker.value)
        refresh('', true)
        root.querySelector<HTMLSelectElement>('[data-prospect]')?.focus()
      }
    const search = root.querySelector<HTMLInputElement>('.rd-search input')
    if (search) {
      const filter = () => {
        query = search.value
        let any = false
        root.querySelectorAll<HTMLElement>('[data-doc]').forEach((el) => {
          el.hidden = !(el.textContent || '').toLowerCase().includes(query.toLowerCase().trim())
          any ||= !el.hidden
        })
        root.querySelector<HTMLElement>('[data-empty]')!.hidden = any
      }
      filter()
      search.oninput = filter
    }
    const hint = root.querySelector<HTMLElement>('[data-preview]')
    if (hint) {
      const edit = root.querySelector('form')!
      edit.oninput = () => {
        const data = new FormData(edit)
        hint.textContent = budgetHint(
          state.campaignRequest,
          Number(data.get('limit')),
          Number(data.get('monthly')),
          Number(data.get('allocation')),
        )
      }
    }
    if (previous) {
      const target = command ? root.querySelector<HTMLElement>(`[data-command="${command}"]`) : null
      ;(target ?? body).focus({ preventScroll: true })
    }
  }
  if (view === 'activity' && id === undefined) page.id = -1
  render()
}
