import { describe, expect, it } from 'vitest'
import { newOrg } from '../../model'
import { selectKnowledge } from '../../../electron/runtime/knowledge'
import { appsSchema, appSchema, calculated } from './schema'
import {
  activateApp,
  archiveApp,
  backupApp,
  commitCsv,
  commitLeads,
  csvValues,
  deleteRecord,
  existingApp,
  exportCsv,
  findTable,
  generateApp,
  grantAccess,
  previewField,
  queryRows,
  restoreApp,
  reviewDraft,
  saveRecord,
  saveView,
  setWorkflow,
  stageCsv,
  stageLeads,
  testApp,
} from './domain'
import { prepareShare, recordReview, revokeStale } from './sharing'
const owner = { organizationId: 'org', actorId: 'owner', employeeIds: ['rep', 'manager'], fileIds: ['doc'] }
const rep = { ...owner, actorId: 'rep' },
  manager = { ...owner, actorId: 'manager' }
const prompt = 'Create a system to track our customers, quotes, jobs, invoices and follow-ups.'
const make = () => activateApp(generateApp(owner, prompt, 'construction'), owner)
const lead = {
  name: 'South Venue',
  signal: 'Your site lists a ballroom.',
  source: 'https://example.org/venue',
  email: 'events@example.org',
}
const opts = { offer: 'Evening cleaning', sender: 'Test team', followUp: '2030-01-01' }
describe('Local business apps', () => {
  it('rounds at the end of a calculation and refuses unsafe amounts and invalid divisors', () => {
    const field = findTable(make(), 'quotes').fields.find((f) => f.id === 'total')!
    expect(calculated(field, { units: '1.005', rate: '1' })).toBe('1.01')
    expect(calculated(field, { units: '-1.005', rate: '1' })).toBe('-1.01')
    expect(calculated(field, { units: '1.005' })).toBe('')
    expect(() => calculated(field, { units: '10000000000', rate: '10000000000' })).toThrow()
    expect(() =>
      calculated(
        { ...field, formula: { left: 'units', operation: '/', right: 'rate' } },
        { units: '2', rate: '0' },
      ),
    ).toThrow()
  })
  it('rejects changing a linked quote to a different customer and keeps both records intact', () => {
    let app = saveRecord(make(), owner, 'customers', { name: 'Juniper' })
    app = saveRecord(app, owner, 'customers', { name: 'Lime' })
    const [customer, other] = queryRows(app, owner, 'customers').map((r) => r.id)
    app = saveRecord(app, owner, 'quotes', { name: 'Q-001', customer })
    const quote = queryRows(app, owner, 'quotes')[0].id
    app = saveRecord(app, owner, 'jobs', { name: 'Remodel', customer, quote })
    expect(() => saveRecord(app, owner, 'quotes', { customer: other }, quote)).toThrow()
    expect(queryRows(app, owner, 'quotes')[0].values.customer).toEqual(customer)
    expect(queryRows(app, owner, 'jobs')[0].values.customer).toEqual(customer)
  })
  it.each([
    'inventory',
    'project tracker',
    'property research',
    'government opportunities',
    'customer onboarding',
    'product catalog',
    'campaign calendar',
    'recruitment',
    'support tickets',
    'equipment maintenance',
    'operations tracker',
    prompt,
  ])('validates sample records without retaining data for %s', (text) => {
    const app = generateApp(owner, text)
    expect(testApp(app, owner)).toBe(app.tables.length)
    expect(activateApp(app, owner).tables.every((t) => !t.rows.length)).toBe(true)
  })
  it('finds an active sales app and adapts built-in fields to the context', () => {
    const app = make()
    expect(existingApp({ version: 1, items: [app] }, owner, 'CRM')).toEqual(app)
    expect(findTable(app, 'jobs').fields.some((f) => f.id === 'permit')).toBe(true)
    expect(
      findTable(generateApp(owner, prompt, 'marketing agency'), 'jobs').fields.some((f) => f.id === 'channel'),
    ).toBe(true)
    expect(existingApp({ version: 1, items: [app] }, { ...owner, organizationId: 'other' }, 'CRM')).toBeUndefined()
    expect(() => generateApp(rep, prompt)).toThrow()
  })
  it('closes a quote loop once, supports linked search and protects referential integrity', () => {
    let app = saveRecord(make(), owner, 'customers', { name: 'Carpentry', owner: 'rep' })
    const customer = queryRows(app, owner, 'customers')[0].id
    app = saveRecord(app, owner, 'quotes', { customer, name: 'Q-1', units: '3', rate: '12.50', file: 'doc' })
    const quote = findTable(app, 'quotes')
    expect(
      calculated(
        quote.fields.find((f) => f.id === 'total')!,
        quote.rows[0].values,
      ),
    ).toBe('37.50')
    const id = quote.rows[0].id
    for (const status of ['Sent', 'Sent', 'Draft', 'Sent']) app = saveRecord(app, owner, 'quotes', { status }, id)
    expect(queryRows(app, owner, 'followups', { search: 'carpentry', status: 'Open' })).toHaveLength(1)
    expect(() => deleteRecord(app, owner, 'customers', customer)).toThrow(/linked/)
    expect(() => deleteRecord(app, owner, 'quotes', id)).toThrow(/linked/)
    expect(() => saveRecord(app, owner, 'jobs', { customer, name: 'Work', due: '2029-02-29' })).toThrow(/date/i)
    expect(() => saveRecord(app, owner, 'jobs', { customer: 'missing', name: 'Work' })).toThrow()
    expect(() => saveRecord(app, owner, 'customers', { name: 'Other', owner: 'former' })).toThrow()
    expect(() => saveRecord(app, owner, 'quotes', { customer, name: 'Q-2', file: 'unavailable' })).toThrow()
    expect(() => saveRecord(app, owner, 'quotes', { total: '2' }, id)).toThrow()
    app = setWorkflow(app, owner, 'quote', false, 5)
    app = saveRecord(app, owner, 'quotes', { customer, name: 'Q-2', status: 'Sent' })
    expect(findTable(app, 'followups').rows).toHaveLength(1)
    app = saveView(app, owner, { ...app.views[0], id: 'second', name: 'Search', search: 'Carpentry' })
    expect(appSchema.parse(JSON.parse(JSON.stringify(app))).views).toHaveLength(2)
  })
  it('denies off-company, inactive and revoked actors and protects owner-only actions', () => {
    let app = make()
    expect(() => queryRows(app, rep, 'customers')).toThrow()
    app = grantAccess(app, owner, 'rep', 'read')
    expect(queryRows(app, rep, 'customers')).toEqual([])
    expect(() => saveRecord(app, rep, 'customers', { name: 'A' })).toThrow()
    expect(() => queryRows(app, { ...rep, employeeIds: [] }, 'customers')).toThrow()
    expect(() => queryRows(app, { ...owner, organizationId: 'wrong' }, 'customers')).toThrow()
    expect(() => grantAccess(app, rep, 'manager', 'review')).toThrow()
    expect(() => backupApp(app, rep)).toThrow()
    expect(() => exportCsv(app, rep, 'customers')).toThrow()
    expect(() => queryRows(archiveApp(app, owner), rep, 'customers')).toThrow()
    app = grantAccess(app, owner, 'rep', 'none')
    expect(() => queryRows(app, rep, 'customers')).toThrow()
  })
  it('stages evidence, blocks duplicates and stale commits, separates review and approval, invalidates after edits', () => {
    let app = grantAccess(grantAccess(make(), owner, 'rep', 'write'), owner, 'manager', 'review')
    const stage = stageLeads(app, rep, [
      lead,
      { ...lead, name: 'Other' },
      { ...lead, email: '', name: 'South-venue' },
      { ...lead, source: 'file:///tmp' },
      { ...lead, signal: '' },
    ])
    expect(stage.accepted).toHaveLength(1)
    expect(stage.invalid).toHaveLength(2)
    expect(stage.duplicates).toHaveLength(2)
    expect(() => commitLeads(app, rep, stage, { ...opts, followUp: '2027-02-30' })).toThrow()
    expect(findTable(app, 'customers').rows).toHaveLength(0)
    app = commitLeads(app, rep, stage, opts)
    expect(() => commitLeads(app, rep, stage, opts)).toThrow(/changed/)
    expect(stageLeads(app, rep, [lead]).duplicates).toHaveLength(1)
    const row = findTable(app, 'outreach').rows[0]
    expect(row.values.body).toContain(lead.signal)
    expect(() => saveRecord(app, rep, 'outreach', { status: 'Approved' }, row.id)).toThrow()
    expect(() => reviewDraft(app, owner, row.id, 'Approved', 'guess')).toThrow()
    expect(() => reviewDraft(grantAccess(app, owner, 'rep', 'review'), rep, row.id, 'Reviewed', 'self')).toThrow()
    app = reviewDraft(app, manager, row.id, 'Reviewed', 'Wording checked')
    expect(() => reviewDraft(app, manager, row.id, 'Approved', 'yes')).toThrow()
    app = reviewDraft(app, owner, row.id, 'Approved', 'Wording only')
    expect(findTable(app, 'outreach').rows[0].values.status).toBe('Approved')
    app = saveRecord(app, rep, 'customers', { name: 'New Name' }, row.values.customer)
    expect(findTable(app, 'outreach').rows[0].values.status).toBe('Draft')
  })
  it('handles quoted and multiline CSV, ignores duplicate identities and escapes spreadsheet commands', () => {
    const app = make()
    const csv = 'Customer name,Notes\r\n"Venue, LLC","a ""quote""\nline"\nVenue LLC,dup\n=2+3,formula'
    const stage = stageCsv(app, owner, 'customers', csv)
    expect(stage.accepted[0]).toMatchObject({ name: 'Venue, LLC', notes: 'a "quote"\nline' })
    expect(stage.skipped).toHaveLength(1)
    const imported = commitCsv(app, owner, stage)
    expect(exportCsv(imported, owner, 'customers')).toContain("'=2+3")
    expect(() => commitCsv(imported, owner, stage)).toThrow()
    for (const bad of ['name,name\na,b', 'name\n"bad', '__proto__\na', 'name\na,b'])
      expect(() => csvValues(bad)).toThrow()
  })
  it('previews migration without mutating, protects formula inputs and rejects unsafe schema or foreign restores', () => {
    let app = make()
    expect(() => previewField(app, owner, 'customers', { action: 'remove', id: 'name' })).toThrow()
    expect(() =>
      previewField(app, owner, 'customers', {
        action: 'upsert',
        field: {
          id: 'calc',
          name: 'Bad',
          type: 'calculated',
          formula: { left: 'name', right: 'foo', operation: '*' },
        },
      }),
    ).toThrow()
    const result = previewField(app, owner, 'customers', {
      action: 'upsert',
      field: { id: 'sitecode', name: 'Site code', type: 'text' },
    })
    expect(app.schemaVersion).toBe(1)
    app = saveRecord(result.next, owner, 'customers', { name: 'A', sitecode: 'F3' })
    const backup = backupApp(app, owner)
    const remove = previewField(app, owner, 'customers', { action: 'remove', id: 'sitecode' })
    expect(remove.filled).toBe(1)
    expect(queryRows(restoreApp(remove.next, owner), owner, 'customers')[0].values.sitecode).toBe('F3')
    expect(restoreApp(grantAccess(remove.next, owner, 'rep', 'read'), owner, backup).permissions).toEqual([])
    expect(() => restoreApp(make(), owner, backup)).toThrow()
    expect(() => restoreApp(app, owner, backup.replace('"snapshot":{', '"snapshot":{"script":true,'))).toThrow()
    expect(appsSchema.safeParse({ version: 1, items: [app, app] }).success).toBe(false)
  })
  it('requires explicit disclosure and binds a reviewed snapshot to one active employee and version', async () => {
    const org = newOrg('QA')
    org.id = owner.organizationId
    org.settings.execution = 'hermes'
    org.employees = [{ id: 'manager', name: 'QA', role: 'Reviewer', status: 'Idle' }]
    const app = grantAccess(
      saveRecord(make(), owner, 'customers', { name: 'Public', email: 'hidden@example.org', notes: 'private' }),
      owner,
      'manager',
      'read',
    )
    org.apps = { version: 1, items: [app] }
    const selection = {
      rowId: findTable(app, 'customers').rows[0].id,
      tableId: 'customers',
      employeeId: 'manager',
      fields: ['name', 'email'],
    }
    await expect(prepareShare(org, app, selection, false)).rejects.toThrow()
    const publish = await prepareShare(org, app, selection, true)
    publish(org)
    expect(selectKnowledge(org)[0].text).toEqual('Customer name · Public')
    expect(selectKnowledge(org)[0].data?.hermesAudience).toEqual(['manager'])
    expect(() => publish(org)).toThrow()
    revokeStale(org, grantAccess(app, owner, 'manager', 'none'))
    expect(selectKnowledge(org)).toHaveLength(0)
    const modified = saveRecord(app, owner, 'customers', { name: 'Changed' }, selection.rowId)
    org.apps.items = [modified]
    expect(() => publish(org)).toThrow(/changed/)
  })
  it('records manager feedback from an existing chat only with owner confirmation', () => {
    const org = newOrg('QA')
    org.id = 'org'
    org.employees = [{ id: 'manager', name: 'QA', role: 'Manager', status: 'Idle' }]
    const base = make()
    const app = grantAccess(
      commitLeads(base, owner, stageLeads(base, owner, [lead]), opts),
      owner,
      'manager',
      'review',
    )
    const row = findTable(app, 'outreach').rows[0]
    org.conversations = [
      {
        id: 'chat',
        members: ['manager'],
        messages: [{ id: 'msg', text: 'Checked the draft', sender: 'manager', at: row.updatedAt + 1 }],
      },
    ]
    expect(() => recordReview(org, app, owner, row.id, 'msg', false)).toThrow()
    const reviewed = recordReview(org, app, owner, row.id, 'msg', true)
    expect(findTable(reviewed, 'outreach').rows[0].values.status).toBe('Reviewed')
    expect(reviewed.history[0].actor).toBe('owner')
  })
})
