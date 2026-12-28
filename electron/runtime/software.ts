import { createHash } from 'node:crypto'
import {
  grantDays,
  softwareOption,
  type SoftwareOption,
  type SoftwareRequest,
  type SoftwareReview,
} from '../../src/operations/software'
import type { DesktopContext, DesktopOperations, SoftwareRun } from './actions'
import type { Ledger } from './ledger'
import type { LiveJob } from './types'
import { catalog } from '../../src/workstations/catalog'

// Only tools with an implemented, bounded guest operation may be requested.
// A package being listed in the wider catalog never gives an agent access.
const handlers: Record<SoftwareRequest['capability'], { op: SoftwareRequest['work']['op']; ids: string[] }> = {
  'image-edit': { op: 'launch', ids: ['image-tools'] },
  'text-compare': { op: 'launch', ids: ['text-diff'] },
  'text-view': { op: 'launch', ids: ['editor', 'text-diff'] },
  'text-edit': { op: 'launch', ids: ['editor', 'writer'] },
  'csv-transform': { op: 'transformCsv', ids: ['structured-data'] },
  'typescript-build': { op: 'buildTypeScript', ids: ['typescript'] },
}

export function checkSoftware(j: LiveJob, p: SoftwareRequest) {
  if (j.desktop?.stage !== 'assigned' || j.depends || j.revision || j.researchRead || j.work)
    throw Error('Software requests require a fresh computer assignment.')
  const handler = handlers[p.capability]
  if (!handler.ids.includes(p.app) || p.work.op !== handler.op)
    throw Error('The requested tool does not support that operation.')
}

type Hook = Pick<DesktopOperations, 'withSoftware'>
type Guard = () => void
const changed = 'The application or version changed. Review a new request.'
async function inventory(run: SoftwareRun, request: SoftwareRequest, check: Guard) {
  check()
  const { apps } = await run({ op: 'apps' })
  check()
  if (!apps || new Set(apps.map((a) => a.id)).size !== apps.length) throw Error('Software inventory unavailable.')
  const choices: SoftwareOption[] = []
  for (const id of handlers[request.capability].ids) {
    const app = apps.find((a) => a.id === id)
    const approved = catalog.find((item) => item.id === id && item.capabilities.includes(request.capability))
    if (
      !app ||
      !approved ||
      approved.requiresLicense ||
      approved.requiresAuthentication ||
      approved.requiresNetwork
    )
      continue
    if (app.optional && (approved.privileges !== 'Employee' || app.publisher !== 'RunOrgs')) continue
    if (approved.versionConstraint !== 'Image manifest' && approved.versionConstraint !== app.version) continue
    if (approved.dependencies.some((key) => !apps.some((a) => a.id === key && a.ready === true))) continue
    if (request.work.op === 'launch' && app.launchable === false && app.installed !== false) continue
    const install = app.optional === true && app.installed === false
    const repair = app.optional === true && (app.updateAvailable === true || app.ready === false)
    if (!app.optional && (app.ready === false || app.installed === false || app.updateAvailable)) continue
    if (app.optional && typeof app.installed !== 'boolean') continue
    choices.push(
      softwareOption.parse({
        id,
        name: approved.name,
        version: app.version,
        size: app.size,
        change: install ? 'Install' : repair ? 'Repair' : 'Use',
      }),
    )
  }
  if (!choices.length)
    throw Error('No compatible tool on this computer. Review its environment and installed software.')
  // Respect an explicitly named application and show all alternatives, with
  // already installed tools first when the preferred one is unavailable.
  const score = (choice: SoftwareOption) => (choice.id === request.app ? 0 : choice.change === 'Use' ? 1 : 2)
  return choices.sort((a, b) => score(a) - score(b))
}

export async function inspectSoftware(
  adapter: Hook,
  ctx: DesktopContext,
  request: SoftwareRequest,
  check: Guard,
): Promise<SoftwareReview> {
  if (!adapter.withSoftware) throw Error('Employee software is unavailable on this provider.')
  const choices = await adapter.withSoftware(ctx, 'application', (run) => inventory(run, request, check))
  return { request, choices }
}

export type SoftwareSelection = { choice: SoftwareOption; remember: boolean }

function grantKey(j: LiveJob, p: SoftwareRequest, choice: SoftwareOption, policy: string) {
  const binding = [j.orgId, j.employeeId, p.capability, choice.id, choice.version, choice.size, policy]
  return 'software:' + createHash('sha256').update(JSON.stringify(binding)).digest('hex')
}

export function needsSoftwareReview(
  ledger: Ledger,
  j: LiveJob,
  request: SoftwareRequest,
  choice: SoftwareOption,
  policy: string,
) {
  // Standing permission covers installation only. Code, untrusted input
  // and any substitution still require an owner decision.
  if (j.knowledge || j.source !== 'owner' || request.app !== choice.id) return true
  if (request.work.op === 'buildTypeScript') return true
  if (
    request.work.op === 'transformCsv' &&
    (!j.text.includes(request.work.input) || !j.text.includes(request.work.output))
  )
    return true
  if (choice.change === 'Use') return false
  const expiry = ledger.get<number>(grantKey(j, request, choice, policy), 0)
  return !Number.isSafeInteger(expiry) || expiry <= Date.now()
}

export async function performSoftware(
  adapter: Hook,
  ctx: DesktopContext,
  ledger: Ledger,
  j: LiveJob,
  request: SoftwareRequest,
  selection: SoftwareSelection,
  policy: string,
  check: Guard,
) {
  if (!adapter.withSoftware) throw Error('Employee software is unavailable on this provider.')
  const { choice, remember } = selection
  const { work } = request
  const progress = (detail: string) => {
    check()
    j.summary = detail
    ledger.write(j, 'Software', detail)
  }
  const workload = work.op === 'buildTypeScript' ? 'build' : work.op === 'transformCsv' ? 'data' : 'application'
  const result = await adapter.withSoftware(ctx, workload, async (run) => {
    const current = (await inventory(run, request, check)).find((a) => a.id === choice.id)
    if (
      !current ||
      current.version !== choice.version ||
      current.size !== choice.size ||
      (current.change !== 'Use' && current.change !== choice.change)
    )
      throw Error(changed)
    if (current.change !== 'Use') {
      progress((current.change === 'Repair' ? 'Repairing ' : 'Installing ') + choice.name + ' ' + choice.version)
      await run({ op: 'installApp', app: choice.id })
      progress('Verifying ' + choice.name + ' before continuing the task.')
      const after = (await inventory(run, request, check)).find((a) => a.id === choice.id)
      if (!after || after.version !== choice.version || after.change !== 'Use' || after.size !== choice.size)
        throw Error('Application verification failed. The task did not continue.')
    }
    if (work.op === 'launch') {
      progress('Opening ' + choice.name + ' on the employee computer.')
      await run({ op: 'app', app: choice.id })
      return { summary: 'Opened ' + choice.name + ' on the employee computer.' }
    }
    progress(
      work.op === 'buildTypeScript' ? 'Compiling the TypeScript project.' : 'Grouping and totaling the CSV.',
    )
    const reply = await run(work)
    if (work.op === 'transformCsv') {
      if (reply.path !== work.output || !Number.isSafeInteger(reply.count) || Number(reply.count) < 0)
        throw Error('The computer did not confirm the expected CSV output.')
      return { path: reply.path, summary: 'Saved ' + reply.count + ' groups in ' + work.output + '.' }
    }
    if (reply.path !== 'Projects/' + work.project + '/dist/index.html')
      throw Error('The computer did not confirm the compiled project.')
    return {
      path: reply.path,
      summary: 'Built the TypeScript project in Projects/' + work.project + '. No generated code was run.',
    }
  })
  check()
  if (remember) {
    ledger.set(grantKey(j, request, choice, policy), Date.now() + grantDays * 86400000)
    ledger.log(
      j.orgId,
      'Software',
      'Allowed reinstallation of ' +
        choice.name +
        ' ' +
        choice.version +
        ' for this employee and ' +
        request.capability +
        ' for ' +
        grantDays +
        ' days.',
      j,
    )
  }
  j.desktop = { stage: 'application', name: choice.name, id: result.path }
  j.summary = result.summary
  j.status = 'completed'
}
