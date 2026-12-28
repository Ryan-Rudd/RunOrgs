// Public evidence reviewed manually. No network access, patient data or contact details here.
import { build } from 'esbuild'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'

export const brief = {
  name: 'Cove Desk',
  idea: 'I want to create an AI receptionist business for independent dental offices. I have $1,000 and one hour a day available.',
  market: 'South Florida',
  risk: 'Low',
  monthlyBudget: 0,
  goal: 'Validate demand and earn the first five paying customers',
  problem: 'Test whether routine overflow calls create avoidable callback delays.',
  solution: 'A human-reviewed callback queue for routine requests. No clinical intake.',
}
export const observations = [
  'Weave advertises 24-hour call handling, booking and a shared inbox. https://www.getweave.com/ai-receptionist/',
  'Arini lists new patient and hygiene appointments and online scheduling. https://www.arini.ai/',
  'ADA advises considering how office hours fit patient availability. https://www.ada.org/resources/practice/practice-management/office-hours',
  'MD Dental in Fort Lauderdale lists Saturday hours and says the team confirms online appointment requests. https://md.dental/contact/',
  'No practice has agreed to an interview or purchase. No missed-call logs or cancellation rates are available.',
]
const leads = [
  [
    'MD Dental',
    'https://md.dental/contact/',
    'Your Fort Lauderdale page describes team confirmation of appointment requests',
    'How do you track requests that arrive just after Saturday closing?',
  ],
  [
    'Tavory Family Dentistry',
    'https://www.tavorydentistry.com/',
    'Your Boca Raton site has an appointment request option',
    'Who checks whether a request also came in by phone?',
  ],
  [
    'Sunshine Smiles Dental Clinic',
    'https://www.sunshinesmilesmiami.com/',
    'Your Miami team offers several kinds of care under one roof',
    'How does your front desk separate routine callback requests from ones that need a person right away?',
  ],
  [
    'iSmile Boca',
    'https://www.ismileboca.com/book-an-appointment/',
    'Your Boca Raton site has a dedicated booking page',
    'What is the next step for a caller who cannot find a suitable time online?',
  ],
  [
    'Cielo Family Dentistry',
    'https://cielofamilydental.com/contact/',
    'Your practice has a South Miami contact page',
    'When someone contacts the practice after hours, how is responsibility for a reply assigned?',
  ],
].map(([name, source, signal, question]) => ({
  name,
  source,
  signal,
  qualification:
    'Public appointment or contact surface. Verify ownership, decision-maker, call volume and unmet need before qualification.',
  draft:
    'Hello ' +
    name +
    ' team,\n\n' +
    signal +
    '. ' +
    question +
    ' I am researching callback processes for Cove Desk. Would your practice manager be open to a ten-minute interview? Please do not share any patient details.\n\nCove Desk',
}))

export async function loadCompany(root, runtime = false) {
  const outfile = join(root, 'company.mjs')
  await build({
    stdin: {
      contents: [
        "export * from './src/business/apps/domain'",
        "export * from './src/business/founder/domain'",
        "export { validate } from './electron/validate'",
        ...(runtime
          ? ['coordinator', 'drive', 'computers', 'discovery', 'hermes', 'identity', 'adapters'].map(
              (x) => "export * from './electron/runtime/" + x + "'",
            )
          : []),
      ].join('\n'),
      loader: 'ts',
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
  })
  const api = await import(pathToFileURL(outfile))
  const org = api.createFoundedOrganization(brief)
  assert.equal(org.founder.brief.capital, 1000)
  assert.equal(org.founder.brief.hoursPerDay, 1)
  assert.equal(org.founder.assignments.length, 3)
  const [ceo, research, writer] = org.employees
  const reviewer = {
    id: randomUUID(),
    name: 'Kai Morgan',
    role: 'Review manager',
    managerId: ceo.id,
    status: 'Idle',
    profile: { responsibilities: 'Check every business claim against the supplied source and direct research.' },
  }
  org.employees.push(reviewer)
  research.managerId = writer.managerId = reviewer.id
  for (const e of org.employees) {
    e.schedule = 'On demand'
    e.permissions = {
      ...e.permissions,
      files: true,
      browse: false,
      communication: false,
      delegate: e === ceo || e === reviewer,
      approval: true,
    }
    e.profile = { ...e.profile, desktopPreset: 'micro', desktopMode: 'automatic' }
  }
  org.settings = { ...org.settings, approveDelegation: true, employeeDesktop: true }
  const owner = { organizationId: org.id, actorId: 'owner', employeeIds: org.employees.map((e) => e.id) }
  const prompt = 'Create a system to track our customers, quotes, jobs, invoices and follow-ups.'
  let app = api.activateApp(api.generateApp(owner, prompt, org.objective), owner)
  app = api.grantAccess(app, owner, research.id, 'write')
  const stage = api.stageLeads(app, owner, leads)
  assert.equal(stage.accepted.length, leads.length)
  app = api.commitLeads(app, owner, stage, { offer: 'Callback review', sender: org.name })
  for (const id of ['customers', 'outreach', 'followups']) assert.equal(api.queryRows(app, owner, id).length, 5)
  assert.equal(api.stageLeads(app, owner, leads).duplicates.length, 5)
  org.apps = { version: 1, items: [app] }
  const workspace = {
    ready: true,
    owner: { name: 'Cove Owner', timezone: 'UTC' },
    orgs: [org],
    active: org.id,
    tabs: [org.id],
    prefs: { closeBehavior: 'Quit', background: false, collapsed: false },
    environment: {},
    providers: [],
  }
  api.validate(workspace)
  return { api, workspace, org, owner, ceo, research, reviewer, writer }
}
