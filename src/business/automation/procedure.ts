import { uid, type Org } from '../../model'
import { ruleApplies } from '../../operations/policy'
import { bodySchema, safeText, stepSchema, type Body, type Run, type Skill, type Step, type Trace } from './schema'

export const samplePrices = 'BOX-14,10,12\nBAG-8,20,21'
export const secondPrices = 'PART-7,40,46\nKIT-3,50,51'
export const step = (kind: Step['kind'], value = ''): Step => ({ kind, value })
export const fileStep = (s: Step) => ['Save document', 'Open document', 'Verify document'].includes(s.kind)
export const defaults: Partial<Record<Step['kind'], string>> = {
  'Compare prices': '10',
  'Require text': 'Request',
  'Only if': 'Quote',
  'Format each row': '• {row}',
  Branch: 'Account:|Existing account · {result}|New customer draft · {result}',
  Draft: 'For review\n{result}',
  'Check output': 'review',
}
export const guidance: Record<Step['kind'], string> = {
  'Require input': 'Stop if no input was supplied.',
  'Require text': 'Required phrase in the input',
  'Only if': 'Continue only when the input contains this phrase.',
  'Check CRM':
    'Look up the Customer line in assigned, active customer applications. Only match status is returned.',
  Branch: 'Phrase | Matching response | Otherwise. Insert {result} to preserve the text.',
  'Clean lines': 'Remove blank and duplicate rows and trim whitespace.',
  'Sort lines': 'Sort the current rows alphabetically.',
  'Format each row': 'Use {row} for each of at most 50 lines.',
  'Compare prices': 'Absolute change threshold in %. Each row needs item, previous, current.',
  Draft: 'Use {input} for the original and {result} for the latest result.',
  'Check output': 'Phrase that must appear in the current result.',
  'Save document': 'Create a new text file in Documents. Existing files cannot be overwritten.',
  'Open document': 'Open only the file created in this run in Mousepad.',
  'Verify document': 'Compare the saved file byte for byte with this run’s output.',
  'Owner review': 'Keep the proposed result in the review queue.',
  'Notify owner': 'Add a workspace notification after successful execution.',
}
export function workflow(description: string, employeeId: string, now = Date.now()): Body {
  const quote = /quote|quotation|estimate request/i.test(description)
  const price = /price|catalog|supplier/i.test(description)
  const time = description.match(/\bevery (\d+) (minute|hour|day|week)s?\b/i)
  const recurring = !!time || /\b(?:daily|weekly|hourly|every (?:day|week|hour|monday))\b/i.test(description)
  const minutes = time
    ? Number(time[1]) * ({ minute: 1, hour: 60, day: 1440, week: 10080 }[time[2].toLowerCase()] || 1)
    : /weekly|week|monday/i.test(description)
      ? 10080
      : /hour/i.test(description)
        ? 60
        : 1440
  const clock = new Date(now + 3600000)
  clock.setSeconds(0, 0)
  const at = description.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i)
  if (at && Number(at[1]) < 24 && Number(at[2] ?? 0) < 60) {
    const hr = Number(at[1])
    clock.setHours(at[3] ? (hr % 12) + (/pm/i.test(at[3]) ? 12 : 0) : hr, Number(at[2] ?? 0))
  }
  if (clock.getTime() <= now) clock.setDate(clock.getDate() + 1)
  if (/monday/i.test(description)) clock.setDate(clock.getDate() + ((8 - clock.getDay()) % 7))
  const trigger: Body['trigger'] = recurring
    ? 'Recurring'
    : quote
      ? 'Quote requested'
      : /spreadsheet/i.test(description)
        ? 'Spreadsheet update'
        : /invoice/i.test(description)
          ? 'New invoice'
          : /form submission/i.test(description)
            ? 'Form submission'
            : /new (file|document)/i.test(description)
              ? 'New document'
              : /approval decision/i.test(description)
                ? 'Approval decision'
                : /employee (finishes|submission|completes)/i.test(description)
                  ? 'Employee submission'
                  : /email/i.test(description)
                    ? 'Incoming email'
                    : /whenever|when /i.test(description)
                      ? 'Custom event'
                      : 'Manual'
  const core = quote
    ? [
        step('Require text', 'Customer:'),
        step('Require text', 'Request:'),
        step('Check CRM'),
        step(
          'Branch',
          'Match found|Existing account · {input}|{result} · Check before creating a draft · {input}',
        ),
        step(
          'Draft',
          '{result}\nReview customer evidence and confirm CRM status before quoting.\nDraft response: Thank you for your request. We will confirm availability and pricing.',
        ),
      ]
    : price
      ? [step('Compare prices', '10')]
      : [step('Clean lines'), step('Draft', 'For review\n{result}')]
  return {
    name: price
      ? 'Supplier price changes'
      : quote
        ? 'Quote requests'
        : description.split(/[.!?\n]/)[0].slice(0, 80) || 'New procedure',
    description: description.trim(),
    employeeId,
    mode: 'Shadow',
    category: 'Organization',
    trigger,
    filter: '',
    delayMinutes: 0,
    due: clock.getTime(),
    missed: 'skip',
    intervalMinutes: Math.max(1, Math.min(minutes, 525600)),
    procedure: [step('Require input'), ...core, step('Owner review')],
    sample: price
      ? samplePrices
      : quote
        ? 'Customer: Sample workshop\nRequest: Six crates'
        : 'Supply check\nFresh packaging\nSupply check',
    expected: price ? 'BOX-14' : quote ? 'Draft response' : 'For review',
    acceptance: '',
    applicability: '',
    exclusions: '',
    prerequisites: [],
    examples: '',
    retries: 1,
    allowDocuments: false,
  }
}
export function validateBody(candidate: Body) {
  const parsed = bodySchema.safeParse(candidate)
  if (!parsed.success) throw Error('Check the required fields, limits and non-sensitive data rules.')
  const body = parsed.data
  if (!body.name.trim()) throw Error('Give the procedure a name.')
  let saved = false,
    verified = false,
    review = false
  for (const s of body.procedure) {
    if (defaults[s.kind] && !s.value.trim()) throw Error('Enter a value for ' + s.kind + '.')
    if (s.kind === 'Branch' && (s.value.split('|').length !== 3 || s.value.split('|').some((v) => !v.trim())))
      throw Error('Provide a phrase and both branch outcomes.')
    if (s.kind === 'Compare prices' && !/^(?:[1-9]\d?|100)$/.test(s.value))
      throw Error('Choose a change threshold from 1 to 100%.')
    if (s.kind === 'Format each row' && !s.value.includes('{row}')) throw Error('Include {row} in the format.')
    if (review && s.kind !== 'Notify owner') throw Error('Only notification can follow owner review.')
    if (s.kind === 'Owner review') review = true
    if (fileStep(s) && !body.allowDocuments)
      throw Error('Enable the new-document permission or remove the document steps.')
    if (saved && !['Open document', 'Verify document', 'Owner review', 'Notify owner'].includes(s.kind))
      throw Error('Build the complete result before saving one document.')
    if (s.kind === 'Save document') saved = true
    if (s.kind === 'Verify document') verified = true
    if ((s.kind === 'Open document' || s.kind === 'Verify document') && !saved)
      throw Error('Add Save document first.')
  }
  if (saved && !verified) throw Error('Add Verify document after saving.')
  if (saved && body.procedure.some((s) => s.kind === 'Check CRM'))
    throw Error('Separate CRM lookup from computer replay.')
  return body
}
function lines(value: string) {
  const rows = value
    .trim()
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean)
  if (rows.length > 50) throw Error('Split this input into batches of at most 50 rows.')
  return rows
}
export function comparePrices(text: string, threshold: number) {
  const seen = new Set<string>()
  const results: string[] = []
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100)
    throw Error('Set a threshold of 1–100 percent.')
  for (const [i, line] of lines(text).entries()) {
    const parts = line.split(',').map((s) => s.trim())
    if (
      parts.length !== 3 ||
      !/^[A-Za-z0-9_-]{1,18}$/.test(parts[0]) ||
      !parts.slice(1).every((v) => /^\d{1,7}(\.\d{1,2})?$/.test(v))
    )
      throw Error('Row ' + (i + 1) + ' needs item, previous price, current price.')
    const [sku, previous, current] = parts
    if (seen.has(sku)) throw Error('Duplicate item at row ' + (i + 1) + '.')
    seen.add(sku)
    const from = Math.round(Number(previous) * 100),
      to = Math.round(Number(current) * 100)
    if (!from) throw Error('Previous price must be positive at row ' + (i + 1) + '.')
    if (Math.abs(to - from) * 100 >= threshold * from)
      results.push(
        sku +
          ' · ' +
          (from / 100).toFixed(2) +
          ' → ' +
          (to / 100).toFixed(2) +
          ' (' +
          (to > from ? '+' : '') +
          (((to - from) * 100) / from).toFixed(1) +
          '%)',
      )
  }
  if (!seen.size) throw Error('Supply at least one price row.')
  return results.join('\n') || 'No changes at or above ' + threshold + '%.'
}
export function canRun(org: Org, body: Body, skillId?: string) {
  const employee = org.employees.find((e) => e.id === body.employeeId)
  if (org.paused || employee?.paused || employee?.archived || !employee)
    throw Error('Select an active employee in a running organization.')
  if (body.procedure.some(fileStep)) {
    if (
      employee.permissions?.files === false ||
      employee.permissions?.computer === false ||
      employee.profile?.desktopMode === 'none'
    )
      throw Error('The employee needs file and computer access.')
    if (org.policies.some((p) => p.data?.behavior === 'Block' && ruleApplies(p, org, employee, 'files', 0)))
      throw Error('A company rule blocks document operations.')
  }
  for (const id of body.prerequisites) {
    if (
      id === skillId ||
      !org.automation?.skills.some(
        (s) => s.id === id && s.status === 'Approved' && s.body.employeeId === employee.id,
      )
    )
      throw Error('Approve all prerequisites for this employee first.')
  }
  return employee
}
export function safeInput(input: string) {
  if (input.length > 2000 || !safeText(input))
    throw Error(
      'Use up to 2,000 characters of non-sensitive input. No contact details, credentials or private data.',
    )
  return input.trim()
}
export type Cursor = { text: string; file?: string; verified?: boolean; filtered?: boolean; trace: Trace[] }
export type DesktopCommand = { op: 'write'; path: string; content: string } | { op: 'read' | 'open'; path: string }
export type DesktopAccess = (command: DesktopCommand) => Promise<{ content?: string }>
const encode = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)))
const has = (text: string, phrase: string) => text.toLowerCase().includes(phrase.trim().toLowerCase())
export async function executeStep(
  cursor: Cursor,
  definition: Step,
  input: string,
  desktop?: DesktopAccess,
  lookup?: () => string,
): Promise<Cursor> {
  const s = stepSchema.parse(definition)
  const before = cursor.text
  let text = before,
    file = cursor.file,
    verified = cursor.verified,
    detail = '',
    filtered = false
  const expand = (template: string, row = '') =>
    template.replace(/\{(input|result|row)\}/g, (_, key) =>
      key === 'input' ? input : key === 'result' ? before : row,
    )
  switch (s.kind) {
    case 'Require input':
      if (!input.trim()) throw Error('Provide the required input.')
      break
    case 'Require text':
      if (!has(input, s.value)) throw Error('Input is missing “' + s.value.slice(0, 100) + '”.')
      break
    case 'Only if':
      filtered = !has(input, s.value)
      detail = filtered ? 'Condition did not match.' : 'Matched.'
      break
    case 'Check CRM':
      text = lookup?.() ?? 'CRM unavailable'
      break
    case 'Branch': {
      const [term, yes, no] = s.value.split('|')
      const match = has(before, term)
      text = expand(match ? yes : no)
      detail = match ? 'Matched branch' : 'Alternative branch'
      break
    }
    case 'Clean lines':
      text = [...new Set(lines(before))].join('\n')
      break
    case 'Sort lines':
      text = lines(before).sort().join('\n')
      break
    case 'Format each row':
      text = lines(before)
        .map((row) => expand(s.value, row))
        .join('\n')
      break
    case 'Compare prices':
      text = comparePrices(before, Number(s.value))
      break
    case 'Draft':
      text = expand(s.value)
      break
    case 'Check output':
      if (!has(before, s.value)) throw Error('Missing expected output “' + s.value.slice(0, 100) + '”.')
      break
    case 'Save document': {
      if (!before.trim() || file) throw Error('Prepare a non-empty document before saving once.')
      file = 'Documents/Teaching-' + uid() + '.txt'
      if (desktop) await desktop({ op: 'write', path: file, content: encode(before) })
      detail = desktop ? 'Created a new teaching document' : 'In-memory copy only'
      break
    }
    case 'Open document':
    case 'Verify document': {
      if (!file || !/^Documents\/Teaching-[a-f0-9-]{36}\.txt$/.test(file))
        throw Error('Save a new document first.')
      if (s.kind === 'Open document') {
        if (desktop) await desktop({ op: 'open', path: file })
        detail = desktop ? 'Opened in Mousepad' : 'Would open in Mousepad'
      } else {
        if (desktop && (await desktop({ op: 'read', path: file })).content !== encode(before))
          throw Error('The saved document differs from the approved output. Check the file before retrying.')
        verified = !!desktop
        detail = desktop ? 'Saved bytes match' : 'Preview only · disk check requires replay'
      }
      break
    }
    case 'Owner review':
      detail = 'Result reserved for owner review'
      break
    case 'Notify owner':
      detail = 'Notify on a published event'
      break
  }
  if (text.length > 4000 || !safeText(text))
    throw Error('Output exceeds the non-sensitive preview limit. Narrow the input.')
  return {
    text,
    file,
    verified,
    filtered,
    trace: [...cursor.trace, { kind: s.kind, before: before.slice(0, 250), after: text.slice(0, 250), detail }],
  }
}
export function newRun(skill: Skill, kind: Run['kind'], input: string, at = Date.now()): Run {
  return {
    id: uid(),
    skillId: skill.id,
    version: skill.version,
    at,
    employeeId: skill.body.employeeId,
    kind,
    status: 'Queued',
    input: safeInput(input),
    expected: kind === 'Test' ? skill.body.expected : '',
    output: '',
    error: '',
    trace: [],
    attempt: 0,
    durationMs: 0,
    due: at,
  }
}
function crm(org: Org | undefined, employeeId: string, input: string) {
  const customer = input
    .match(/^Customer:[ \t]*(.+)$/im)?.[1]
    .trim()
    .toLowerCase()
  if (!customer) throw Error('Include a customer name on the Customer line.')
  const tables = org?.apps?.items
    .filter(
      (a) =>
        a.organizationId === org.id &&
        a.status === 'active' &&
        a.permissions.some((p) => p.employeeId === employeeId),
    )
    .flatMap((a) => a.tables.filter((t) => t.id === 'customers'))
  if (!tables?.length) return 'CRM unavailable'
  return tables.some((t) => t.rows.some((r) => r.values.name?.toLowerCase().trim() === customer))
    ? 'Match found'
    : 'No exact customer match'
}
export async function perform(skill: Skill, request: Run, desktop?: DesktopAccess, org?: Org): Promise<Run> {
  const started = performance.now()
  const input = safeInput(request.input)
  let cursor: Cursor = { text: input, trace: [] }
  let error = ''
  try {
    if (
      skill.id !== request.skillId ||
      skill.version !== request.version ||
      skill.body.employeeId !== request.employeeId
    )
      throw Error('This version changed. Start a new run.')
    const body = validateBody(skill.body)
    if (!!desktop !== (request.kind === 'Replay')) throw Error('Only supervised computer replay can access files.')
    if (
      request.kind === 'Replay' &&
      (skill.status !== 'Approved' || !['Assisted', 'Supervised', 'Delegated'].includes(body.mode))
    )
      throw Error('Approve this skill for assisted or higher access before replay.')
    if (request.kind === 'Test' && !request.expected.trim())
      throw Error('Define the expected result before testing.')
    if (body.applicability && !body.applicability.split(',').some((v) => v.trim() && has(input, v)))
      throw Error('Input does not match the applicable contexts.')
    if (body.exclusions.split(',').some((v) => v.trim() && has(input, v)))
      throw Error('Input matches an excluded context.')
    for (const s of body.procedure) {
      cursor = await executeStep(cursor, s, input, desktop, () => crm(org, request.employeeId, input))
      if (cursor.filtered) break
    }
    if (!cursor.filtered && !cursor.text.trim()) throw Error('Procedure produced no result.')
    if (!cursor.filtered && request.expected.trim() && !has(cursor.text, request.expected))
      throw Error('The expected result was absent. Check the template or revise the test.')
    if (!cursor.filtered && body.acceptance && !has(cursor.text, body.acceptance))
      throw Error('The result missed the acceptance phrase.')
  } catch (e) {
    error =
      e instanceof Error && safeText(e.message) && e.message.length <= 400
        ? e.message
        : 'The step could not finish. Review access and try again.'
  }
  return {
    ...request,
    output: cursor.text,
    trace: cursor.trace,
    attempt: request.attempt + 1,
    durationMs: Math.round(performance.now() - started),
    status: error ? 'Failed' : cursor.filtered ? 'Filtered' : 'Passed',
    error,
    ...(desktop && cursor.file ? { file: cursor.file } : {}),
  }
}
