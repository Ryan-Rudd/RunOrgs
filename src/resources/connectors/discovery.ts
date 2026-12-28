// Counts and column names support discovery. Never infer revenue, customer
// identity or permission from an arbitrary column's contents.
const clues = [
  {
    fields: /\b(invoice|invoice number|amount due|paid date|payment status)\b/i,
    area: 'Billing',
    check: 'Match invoices to payments before drafting a reminder.',
    role: 'Accounts assistant',
  },
  {
    fields: /\b(lead|pipeline|company|account|prospect|deal|stage)\b/i,
    area: 'Sales',
    check: 'Confirm which leads need a next step and whether contact is authorized.',
    role: 'Sales assistant',
  },
  {
    fields: /\b(ticket|issue|inquiry|support|response time)\b/i,
    area: 'Customer support',
    check: 'Group repeat questions and draft responses for human review.',
    role: 'Support assistant',
  },
  {
    fields: /\b(product|item|sku|stock|quantity|order)\b/i,
    area: 'Orders',
    check: 'Match each order to stock before flagging shortages.',
    role: 'Operations assistant',
  },
  {
    fields: /\b(appointment|booking|meeting|calendar|visit|shift|scheduled)\b/i,
    area: 'Scheduling',
    check: 'Check for overlapping bookings or shifts before changing any calendar.',
    role: 'Scheduling assistant',
  },
  {
    fields: /\b(email|customer|client|contact|phone)\b/i,
    area: 'Contacts',
    check: 'Review duplicate records and confirm consent before any outreach.',
    role: 'Records assistant',
  },
]
export function discover(rows: string[][]) {
  const headers = (rows[0] ?? []).map((s) => s.replaceAll('_', ' ').trim())
  const count = rows.slice(1).filter((row) => row.some((s) => s.trim())).length
  const signals = clues.flatMap((c) => {
    const i = headers.findIndex((field) => c.fields.test(field))
    return i === -1 ? [] : [{ ...c, column: i + 1 }]
  })
  const text = [
    'Proposed business profile',
    'Products and services — confirm the offer',
    'Customers and business model — confirm who pays and how',
    'Existing applications and departments — confirm the source and owner',
    'Recurring activities and constraints — confirm frequency and exceptions',
    '',
    'Potential responsibilities for owner review',
    ...signals.map((c) => c.area + ' (column ' + c.column + ') · ' + c.role + ' — ' + c.check),
    ...(signals.length
      ? []
      : ['No recognizable workflow fields. Identify a repeatable task before assigning it.']),
  ].join('\n')
  return { count, signals, text }
}
export function estimate(count: number, minutes: string) {
  if (!minutes) return ''
  const value = Number(minutes)
  if (!/^\d{1,4}(?:\.\d{1,2})?$/.test(minutes) || value > 1440)
    throw Error('Enter assumed minutes between 0 and 1,440.')
  const hours = Number(((count * value) / 60).toFixed(2))
  return (
    'Assuming one eligible task per row and ' +
    value +
    ' net minutes saved per task, ' +
    count +
    (count === 1 ? ' row' : ' rows') +
    ' could save ' +
    hours +
    (hours === 1 ? ' hour' : ' hours') +
    ' for this batch. Eligibility and time saved have not been measured.'
  )
}
