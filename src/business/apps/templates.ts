import {
  appSchema,
  formFor,
  relationsFor,
  type AppActor,
  type AppField,
  type AppTable,
  type AppsState,
  type BusinessApplication,
} from './schema'

const field = (id: string, name: string, type: AppField['type'] = 'text', required = false): AppField => ({
  id,
  name,
  type,
  required,
  fixed: true,
})
const status = (...options: string[]): AppField => ({ ...field('status', 'Status', 'status', true), options })
const link = (id: string, name: string, target: string, required = false): AppField => ({
  ...field(id, name, 'relation', required),
  target,
})
const table = (id: string, name: string, ...fields: AppField[]): AppTable => ({ id, name, fields, rows: [] })
const title = (name: string) => field('name', name, 'text', true)
const notes = field('notes', 'Notes', 'rich')
const due = field('due', 'Due date', 'date')
const owner = field('owner', 'Assigned to', 'employee')
const source = field('source', 'Source URL', 'url')
const file = field('file', 'Attachment', 'file')
const product = (id: string, name: string, left: string, right: string): AppField => ({
  ...field(id, name, 'calculated'),
  formula: { left, right, operation: '*' },
})
const customer = link('customer', 'Customer', 'customers', true)
const amount = field('amount', 'Amount', 'currency')
const stages = status('New', 'In progress', 'Blocked', 'Complete')

const profiles = [
  {
    pattern: /\b(construction|contractor|roofing|renovation|building trades|remodel)\b/,
    name: 'Construction',
    customer: field('site', 'Site address'),
    job: field('permit', 'Permit reference'),
  },
  {
    pattern: /\b(cleaning|janitorial|custodial)\b/,
    name: 'Cleaning',
    customer: field('site', 'Facility location'),
    job: field('access', 'Service window'),
  },
  {
    pattern: /\b(marketing|advertising|design agency|creative agency)\b/,
    name: 'Agency',
    customer: field('brand', 'Brand guide', 'file'),
    job: field('channel', 'Channel'),
  },
  {
    pattern: /\b(software|saas|software development)\b/,
    name: 'Software',
    customer: field('plan', 'Subscription plan'),
    job: field('release', 'Release target'),
  },
  {
    pattern: /\b(real estate|property)\b/,
    name: 'Property',
    customer: field('market', 'Target market'),
    job: field('site', 'Property address'),
  },
  {
    pattern: /\b(receptionist|answering service|call center)\b/,
    name: 'Receptionist',
    customer: field('hours', 'Business hours'),
    job: field('routing', 'Transfer rules', 'rich'),
  },
]
function sales(context: string) {
  const profile = profiles.find((p) => p.pattern.test(context))
  const tables = [
    table(
      'customers',
      'Customers',
      title('Customer name'),
      status('Lead', 'Qualified', 'Customer', 'On hold', 'Declined'),
      field('contact', 'Contact'),
      field('email', 'Email', 'email'),
      field('phone', 'Phone'),
      field('website', 'Website', 'url'),
      ...(profile ? [profile.customer] : []),
      field('signal', 'Buying signal', 'rich'),
      field('qualification', 'Qualification', 'rich'),
      source,
      owner,
      notes,
    ),
    table(
      'opportunities',
      'Opportunities',
      title('Opportunity'),
      customer,
      status('Discovery', 'Proposal', 'Negotiation', 'Won', 'Lost'),
      amount,
      field('close', 'Expected close', 'date'),
      owner,
      notes,
    ),
    table(
      'quotes',
      'Quotes',
      title('Quote number'),
      customer,
      status('Draft', 'Sent', 'Accepted', 'Declined', 'Expired'),
      link('opportunity', 'Opportunity', 'opportunities'),
      field('units', 'Quantity', 'number'),
      field('rate', 'Unit price', 'currency'),
      product('total', 'Total', 'units', 'rate'),
      field('expiry', 'Valid until', 'date'),
      file,
      notes,
    ),
    table(
      'jobs',
      'Jobs',
      title('Job'),
      customer,
      stages,
      link('quote', 'Quote', 'quotes'),
      due,
      owner,
      ...(profile ? [profile.job] : []),
      notes,
    ),
    table(
      'invoices',
      'Invoices',
      title('Invoice number'),
      customer,
      status('Draft', 'Issued', 'Paid', 'Overdue', 'Void'),
      link('job', 'Job', 'jobs'),
      amount,
      due,
      file,
      notes,
    ),
    table(
      'followups',
      'Follow-ups',
      title('Next step'),
      customer,
      status('Open', 'Done', 'Cancelled'),
      { ...due, required: true },
      owner,
      link('quote', 'Quote', 'quotes'),
      notes,
    ),
    table(
      'outreach',
      'Outreach',
      field('subject', 'Subject', 'text', true),
      customer,
      status('Draft', 'Changes requested', 'Reviewed', 'Approved'),
      field('body', 'Message', 'rich', true),
      field('review', 'Review note', 'rich'),
      field('reviewer', 'Reviewer', 'employee'),
      field('author', 'Author'),
      field('decision', 'Owner decision', 'rich'),
    ),
    table(
      'meetings',
      'Meetings',
      title('Meeting'),
      customer,
      field('date', 'Meeting date', 'date', true),
      owner,
      notes,
    ),
  ]
  return { name: profile ? profile.name + ' CRM' : 'Customer CRM', tables }
}
const kits = [
  {
    match: /\b(inventory|warehouse|stocks?|supplier[s]?|stock levels)\b/,
    name: 'Inventory',
    make: () => [
      table(
        'suppliers',
        'Suppliers',
        title('Supplier'),
        field('email', 'Email', 'email'),
        field('days', 'Lead time in days', 'number'),
        notes,
      ),
      table(
        'stock',
        'Inventory',
        title('Item'),
        field('sku', 'SKU'),
        link('supplier', 'Supplier', 'suppliers'),
        field('count', 'On hand', 'number'),
        field('cost', 'Unit cost', 'currency'),
        product('value', 'Stock value', 'count', 'cost'),
        field('reorder', 'Reorder point', 'number'),
        file,
      ),
    ],
  },
  {
    match: /\b(projects?|tasks?|sprints?)\b/,
    name: 'Projects',
    make: () => [
      table('projects', 'Projects', title('Project'), stages, owner, due, notes),
      table(
        'tasks',
        'Tasks',
        title('Task'),
        link('project', 'Project', 'projects', true),
        stages,
        due,
        owner,
        file,
        notes,
      ),
    ],
  },
  {
    match: /\b(properties|property research|real estate|acquisitions?)\b/,
    name: 'Property research',
    make: () => [
      table(
        'properties',
        'Properties',
        title('Address'),
        status('Research', 'Tour', 'Offer', 'Closed', 'Passed'),
        field('price', 'Asking price', 'currency'),
        field('market', 'Market'),
        source,
        owner,
        due,
        notes,
      ),
    ],
  },
  {
    match: /\b(government|tenders?|rfps?|procurement|grants?)\b/,
    name: 'Bid tracker',
    make: () => [
      table(
        'bids',
        'Opportunities',
        title('Solicitation'),
        field('agency', 'Agency'),
        status('Assess', 'Bid', 'No bid', 'Submitted', 'Awarded', 'Lost'),
        due,
        source,
        owner,
        file,
        notes,
      ),
    ],
  },
  {
    match: /\b(campaigns?|marketing calendar|content calendar)\b/,
    name: 'Campaigns',
    make: () => [
      table(
        'campaigns',
        'Campaigns',
        title('Campaign'),
        status('Idea', 'Draft', 'Review', 'Scheduled', 'Published'),
        field('channel', 'Channel'),
        field('date', 'Publish date', 'date'),
        field('budget', 'Budget', 'currency'),
        file,
        owner,
        notes,
      ),
    ],
  },
  {
    match: /\b(recruit\w*|applicants?|hiring|candidates?)\b/,
    name: 'Recruitment',
    make: () => [
      table('roles', 'Roles', title('Role'), status('Open', 'Paused', 'Filled'), owner),
      table(
        'candidates',
        'Candidates',
        title('Candidate'),
        link('role', 'Role', 'roles', true),
        status('Applied', 'Interview', 'Offer', 'Hired', 'Declined'),
        due,
        file,
        notes,
      ),
    ],
  },
  {
    match: /\b(support|tickets?|help desk|helpdesk)\b/,
    name: 'Support',
    make: () => [
      table(
        'tickets',
        'Tickets',
        title('Issue'),
        status('Open', 'Waiting', 'Resolved'),
        field('contact', 'Contact'),
        { ...field('priority', 'Priority', 'status'), options: ['Normal', 'Urgent'] },
        owner,
        due,
        notes,
      ),
    ],
  },
  {
    match: /\b(equipment|maintenance|assets?)\b/,
    name: 'Maintenance',
    make: () => [
      table(
        'equipment',
        'Equipment',
        title('Asset'),
        field('serial', 'Serial number'),
        field('location', 'Location'),
        file,
      ),
      table(
        'service',
        'Service log',
        title('Service'),
        link('asset', 'Asset', 'equipment', true),
        stages,
        due,
        owner,
        notes,
      ),
    ],
  },
  {
    match: /\b(catalog\w*|products?)\b/,
    name: 'Product catalog',
    make: () => [
      table(
        'products',
        'Products',
        title('Product'),
        status('Proposed', 'Available', 'Retired'),
        field('sku', 'SKU'),
        field('price', 'Price', 'currency'),
        file,
        notes,
      ),
    ],
  },
  {
    match: /\b(onboarding)\b/,
    name: 'Customer onboarding',
    make: () => [
      table('accounts', 'Customers', title('Customer'), field('email', 'Email', 'email'), owner),
      table(
        'milestones',
        'Milestones',
        title('Milestone'),
        link('account', 'Customer', 'accounts', true),
        stages,
        owner,
        due,
        file,
        notes,
      ),
    ],
  },
]
function plan(prompt: string, context: string) {
  const request = prompt.toLowerCase()
  const kit = kits.find((k) => k.match.test(request))
  if (
    /\b(crm|leads?|prospects?|quotes?|follow[ -]?ups?|invoices?|sales pipeline|outreach|potential customers|customer directory)\b/.test(
      request,
    ) ||
    (!kit && /\b(customers?|clients?|jobs?|sales|opportunities|cleaning)\b/.test(request))
  )
    return sales((prompt + ' ' + context).toLowerCase())
  if (kit) return { name: kit.name, tables: kit.make() }
  const topic = prompt
    .trim()
    .replace(/^.*?\b(?:track|manage|organize)\s+(?:our |my )?/i, '')
    .replace(/[.!?]+$/, '')
    .slice(0, 72)
  return {
    name: topic || 'Tracker',
    tables: [table('records', 'Records', title('Name'), stages, owner, due, notes, file)],
  }
}
export function generateApp(actor: AppActor, prompt: string, context = ''): BusinessApplication {
  if (actor.actorId !== 'owner') throw Error('Application creation requires owner approval.')
  if (!prompt.trim() || prompt.length > 1600) throw Error('Describe the work in 1–1,600 characters.')
  const { name, tables } = plan(prompt, context.slice(0, 4000))
  const crm = tables[0].id === 'customers'
  return appSchema.parse({
    id: crypto.randomUUID(),
    organizationId: actor.organizationId,
    name,
    description: prompt.trim(),
    schemaVersion: 1,
    revision: 1,
    status: 'draft',
    createdBy: 'owner',
    tables,
    forms: tables.map(formFor),
    relations: relationsFor(tables),
    permissions: [],
    history: [{ at: Date.now(), actor: 'owner', detail: 'Created a draft application', revision: 1 }],
    workflows: crm
      ? [
          {
            id: 'lead',
            table: 'customers',
            trigger: 'lead-import',
            action: 'schedule-follow-up',
            days: 3,
            enabled: true,
          },
          {
            id: 'quote',
            table: 'quotes',
            trigger: 'quote-sent',
            action: 'schedule-follow-up',
            days: 7,
            enabled: true,
          },
        ]
      : [],
    views: crm
      ? [
          {
            id: 'open',
            name: 'Open follow-ups',
            table: 'followups',
            layout: 'calendar',
            search: '',
            status: 'Open',
            date: 'due',
            sort: 'due',
            descending: false,
          },
        ]
      : [],
  })
}
export function existingApp(state: AppsState | undefined, actor: AppActor, prompt: string, context = '') {
  const kind = plan(prompt, context).tables[0].id
  return state?.items.find(
    (a) =>
      a.organizationId === actor.organizationId &&
      a.status !== 'archived' &&
      a.tables[0].id === kind &&
      (kind !== 'records' || a.description === prompt),
  )
}
