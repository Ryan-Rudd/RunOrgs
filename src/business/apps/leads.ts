import { z } from 'zod'
import { authorize, change, checkFields, daysFromNow, findTable, identityKeys, writeRow } from './engine'
import { limits, type AppActor, type BusinessApplication as App, type Values } from './schema'

const optional = z.string().trim().max(500).optional()
const long = z.string().trim().max(3000).optional()
const leadSchema = z.strictObject({
  name: z.string().trim().min(1).max(300),
  source: z.string().trim().min(1).max(2048),
  signal: z.string().trim().min(1).max(1200),
  contact: optional,
  email: optional,
  phone: optional,
  website: z.string().trim().max(2048).optional(),
  notes: long,
  qualification: long,
  draft: z.string().trim().min(1).max(6000).optional(),
})
export type Lead = z.infer<typeof leadSchema>
export type DraftOptions = { offer: string; sender: string; followUp?: string }
type Issue = { line: number; name: string; reason: string }
export type LeadStage = {
  id: string
  organizationId: string
  revision: number
  accepted: Lead[]
  duplicates: Issue[]
  invalid: Issue[]
}
const valuesFor = (lead: Lead): Values =>
  Object.fromEntries(Object.entries(lead).filter(([k, v]) => k !== 'draft' && !!v))
export function stageLeads(app: App, actor: AppActor, leads: readonly unknown[]): LeadStage {
  authorize(app, actor, 'write')
  if (!Array.isArray(leads) || !leads.length || leads.length > limits.imports)
    throw Error('Use 1–500 prospects at a time.')
  const table = findTable(app, 'customers')
  const seen = new Set(table.rows.flatMap((r) => identityKeys(r.values)))
  const stage: LeadStage = {
    id: app.id,
    organizationId: app.organizationId,
    revision: app.revision,
    accepted: [],
    duplicates: [],
    invalid: [],
  }
  leads.forEach((input, i) => {
    const line = i + 1
    const parsed = leadSchema.safeParse(input)
    if (!parsed.success) {
      const field = parsed.error.issues[0].path[0]
      stage.invalid.push({
        line,
        name: '',
        reason: field ? 'Check ' + String(field) + '.' : 'Use the supported lead columns.',
      })
      return
    }
    const lead = parsed.data,
      name = lead.name
    const values = { ...valuesFor(lead), status: 'Lead' }
    try {
      checkFields(table, actor, values)
      const keys = identityKeys(values),
        match = keys.find((k) => seen.has(k))
      if (match) {
        stage.duplicates.push({
          line,
          name,
          reason: 'Same ' + match.split(':')[0] + ' as a customer or earlier row.',
        })
        return
      }
      if (!keys.length) throw Error('No usable business identity.')
      keys.forEach((k) => seen.add(k))
      stage.accepted.push(lead)
    } catch (err) {
      stage.invalid.push({ line, name, reason: err instanceof Error ? err.message : 'Check this record.' })
    }
  })
  return stage
}

export function draftFor(lead: Lead, options: DraftOptions) {
  const offer = options.offer.trim(),
    sender = options.sender.trim()
  if (!offer || !sender || offer.length > 180 || sender.length > 120 || /[\r\n]/.test(offer + sender))
    throw Error('Enter a short service and sender name.')
  const greeting = lead.contact?.trim() || lead.name + ' team'
  const signal = lead.signal.trim().replace(/[.!?]+$/, '')
  return {
    subject: (offer + ' for ' + lead.name).replace(/[\r\n]+/g, ' '),
    body:
      lead.draft?.trim() ||
      [
        'Hi ' + greeting + ',',
        signal + '. Would it help if we put together a short ' + offer + ' proposal for ' + lead.name + '?',
        'If someone else handles this, could you point me to the right person?',
        sender,
      ].join('\n\n'),
  }
}
export function commitLeads(app: App, actor: AppActor, stage: LeadStage, options: DraftOptions) {
  authorize(app, actor, 'write')
  if (stage.id !== app.id || stage.organizationId !== app.organizationId || stage.revision !== app.revision)
    throw Error('This app changed. Review the import again.')
  const checked = stageLeads(app, actor, stage.accepted)
  if (checked.invalid.length || checked.duplicates.length)
    throw Error('The proposed prospects changed. Review the import again.')
  return change(
    app,
    actor,
    'write',
    'Imported ' + checked.accepted.length + ' prospects with unsent drafts',
    (a) => {
      const workflow = a.workflows.find((w) => w.trigger === 'lead-import' && w.enabled)
      const due = workflow && (options.followUp ?? daysFromNow(workflow.days))
      for (const lead of checked.accepted) {
        const customer = writeRow(a, actor, 'customers', { ...valuesFor(lead), status: 'Lead' }).id
        writeRow(a, actor, 'outreach', { ...draftFor(lead, options), customer })
        if (workflow)
          writeRow(a, actor, 'followups', {
            customer,
            name: 'Review outreach for ' + lead.name,
            due: due!,
            notes: 'Check the buying signal and draft before any contact.',
          })
      }
    },
    true,
  )
}
