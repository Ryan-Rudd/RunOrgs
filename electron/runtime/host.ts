import { app, dialog, shell, utilityProcess, type BrowserWindow, type UtilityProcess } from 'electron'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import type { Workspace } from '../../src/model'
import { usesHermes } from '../../src/operations/execution'
import { modelEndpoint } from '../discovery'
import { selectKnowledge } from './knowledge'
import { methods } from './types'
import { checkedSchedule } from './routine'
import { workstationKeys } from '../../src/workstations/plan'
import { runtimeDepartment, runtimeKeys } from './adapters/preferences'
import { call } from './transport'

function project(w: Workspace) {
  return w.orgs
    .filter(usesHermes)
    .map(
      ({
        id,
        name,
        settings,
        departments,
        employees,
        timezone,
        policies,
        autonomy,
        paused,
        objective,
        knowledge,
      }) => ({
        knowledge: selectKnowledge({ id, settings, knowledge }),
        id,
        name,
        timezone,
        policies,
        autonomy,
        paused,
        objective,
        settings: Object.fromEntries(
          Object.entries({ ...settings, runtimeGlobal: w.prefs.runtime }).filter(
            ([k, v]) =>
              v !== undefined &&
              [
                'execution',
                'runtime',
                'runtimeGlobal',
                'intelligenceEnabled',
                'intelligenceLearning',
                'intelligenceDepth',
                'intelligenceReview',
                'intelligenceRevisions',
                'intelligenceBudget',
                'intelligenceResearch',
                'intelligenceModel',
                'intelligenceExpertise',
                'intelligenceExamples',
                'intelligenceAlternatives',
                'intelligenceSpecificity',
                'intelligenceProfile',
                'intelligenceDisabledModules',
                'intelligenceWeights',
                'employeeDesktop',
                'desktopDomains',
                'computerPublic',
                'computerScratch',
                'workStyle',
                'knowledgeLimit',
                'maxChildren',
                'approveDelegation',
                'approveFiles',
                'suspendCommunication',
                'monthlyBudget',
                'workerLimit',
              ].includes(k),
          ),
        ),
        employees: employees.map(
          ({
            id,
            name,
            department,
            role,
            managerId,
            schedule,
            autonomy,
            paused,
            archived,
            permissions,
            profile,
          }) => ({
            id,
            name,
            department,
            role,
            managerId,
            schedule,
            autonomy,
            paused,
            archived,
            permissions,
            status: 'Idle',
            profile: Object.fromEntries(
              Object.entries({
                ...profile,
                runtimeDepartment: runtimeDepartment(departments, { department })?.data?.runtime,
              }).filter(
                ([k, v]) =>
                  v !== undefined &&
                  [
                    ...runtimeKeys,
                    ...workstationKeys,
                    'runtimeDepartment',
                    'purpose',
                    'intelligencePacks',
                    'desktopMode',
                    'desktopPreset',
                    'computer',
                    'responsibilities',
                    'success',
                    'requiredSoftware',
                    'requiredIntegrations',
                    'requiredWebsites',
                    'fileFormats',
                    'workstationSuggestion',
                    'communication',
                    'escalation',
                    'timezone',
                    'days',
                    'start',
                    'end',
                  ].includes(k),
              ),
            ),
          }),
        ),
      }),
    )
}

export class RuntimeHost {
  private readonly root = process.env.RUNORGS_HOME || join(app.getPath('userData'), 'execution')
  private child?: UtilityProcess
  private boot?: Promise<void>
  private closing = false
  private saved = ''
  private retry?: NodeJS.Timeout
  private sending = Promise.resolve()
  private readonly remote = !!process.env.RUNORGS_REMOTE_HOST
  constructor(private readonly read: () => Workspace | undefined | null) {}
  private async start() {
    if (this.closing) throw Error('Application is closing.')
    if (this.remote) return
    if (this.boot) return this.boot
    this.boot = (async () => {
      try {
        await call(this.root, 'health')
        return
      } catch {
        /* Start the managed service only when needed. */
      }
      if (this.closing) throw Error('Application is closing.')
      const env: NodeJS.ProcessEnv = { RUNORGS_HOME: this.root }
      for (const name of [
        'PATH',
        'HOME',
        'USERPROFILE',
        'SYSTEMROOT',
        'APPDATA',
        'LOCALAPPDATA',
        'LANG',
        'TMPDIR',
        'TEMP',
        'TMP',
        'RUNORGS_HERMES_CHECKOUT',
        'RUNORGS_CHROME',
        'RUNORGS_DOCKER_RUNTIME',
      ])
        if (process.env[name]) env[name] = process.env[name]
      const child = utilityProcess.fork(join(__dirname, 'runorgsd.cjs'), [], {
        serviceName: 'runorgsd',
        env,
        stdio: 'inherit',
      })
      this.child = child
      child.once('exit', () => {
        if (this.child === child) {
          this.child = undefined
          this.boot = undefined
          this.saved = ''
        }
      })
      for (let i = 0; i < 70; i++) {
        await sleep(100)
        try {
          await call(this.root, 'health')
          return
        } catch {
          if (this.child !== child) break
        }
      }
      throw Error('Could not start runorgsd. Check the private execution directory and retry.')
    })()
    return this.boot
  }
  private async rpc(method: string, data: unknown) {
    await this.start()
    try {
      return await call(this.root, method, data)
    } catch (error) {
      if (!this.child && !this.remote) this.boot = undefined
      if (method === 'snapshot' || method === 'sync') this.saved = ''
      throw error
    }
  }
  private sync() {
    const send = async () => {
      const w = this.read()
      if (!w || this.closing) return
      const projection = project(w)
      // An empty list is an authoritative revocation too.
      clearTimeout(this.retry)
      const key = JSON.stringify(projection)
      if (key === this.saved) return
      await this.rpc('sync', projection)
      this.saved = key
    }
    const pending = this.sending.then(send)
    this.sending = pending.catch(() => {
      if (!this.closing)
        this.retry = setTimeout(() => {
          void this.sync().catch(() => {})
        }, 5000)
    })
    return pending
  }
  changed() {
    if (this.saved || this.retry || this.read()?.orgs.some(usesHermes)) void this.sync().catch(() => {})
  }
  async privateInput(
    orgId: string,
    employeeId: string,
    password: string,
    lease: string,
    login?: { origin: string; username: string; taskId: string },
    guard?: () => void,
  ) {
    if (this.remote || this.read()?.prefs.locked) throw Error('Unlock a local workspace to enter private values.')
    await this.sync()
    guard?.()
    await this.rpc('privateInput', { orgId, employeeId, password, lease, login })
  }
  async request(win: BrowserWindow, primary: boolean, input: unknown, payload: unknown) {
    const method = z.enum(methods).parse(input)
    if (this.read()?.prefs.locked) throw Error('Unlock the workspace first.')
    if (
      !primary &&
      ![
        'snapshot',
        'enqueue',
        'decision',
        'control',
        'browser',
        'computer',
        'drive',
        'config',
        'adapters',
        'emergency',
        'health',
      ].includes(method)
    )
      throw Error('Use the main RunOrgs window.')
    if (
      !primary &&
      method === 'computer' &&
      !z
        .object({
          op: z.enum([
            'status',
            'frame',
            'take',
            'return',
            'pause',
            'continue',
            'input',
            'heartbeat',
            'private',
            'stop',
            'forceStop',
            'wake',
            'apps',
            'app',
          ]),
        })
        .safeParse(payload).success
    )
      throw Error('Manage computers from the main RunOrgs window.')
    // A stop must remain available even if a workspace revision fails to sync.
    if (
      (method === 'emergency' && z.object({ paused: z.literal(true) }).safeParse(payload).success) ||
      (method === 'control' && z.object({ action: z.literal('stop') }).safeParse(payload).success) ||
      (method === 'computer' &&
        z.object({ op: z.enum(['stop', 'forceStop', 'pause']) }).safeParse(payload).success) ||
      (method === 'browser' &&
        z.object({ action: z.enum(['stop', 'abandon', 'release']) }).safeParse(payload).success)
    )
      return this.rpc(method, payload)
    if (method === 'openDevice') {
      if (this.remote) throw Error('Device authorization requires a local service.')
      return shell.openExternal('https://auth.openai.com/codex/device')
    }
    if (method === 'choose') {
      if (this.remote) throw Error('Installation selection requires a local service.')
      const directory = await dialog.showOpenDialog(win, {
        title: 'Choose a trusted Hermes checkout',
        properties: ['openDirectory'],
      })
      const checkout = directory.filePaths[0]
      if (!checkout) return ''
      const choice = await dialog.showMessageBox(win, {
        type: 'warning',
        message: 'Run the Python environment in this directory?',
        detail: checkout + '\nOnly continue if you trust this installation and its dependencies.',
        buttons: ['Cancel', 'Trust and check'],
        cancelId: 0,
        defaultId: 0,
      })
      if (choice.response !== 1) return ''
      return this.rpc('select', { checkout })
    }
    const providerMethod = [
      'config',
      'adapters',
      'models',
      'workstationHost',
      'configure',
      'inheritProvider',
      'localFallback',
    ].includes(method)
    const orgId = providerMethod
      ? z.object({ orgId: z.string().min(1).optional() }).parse(payload ?? {}).orgId
      : undefined
    const company = orgId && this.read()?.orgs.find((o) => o.id === orgId && usesHermes(o))
    if (orgId && !company) throw Error('Select a live organization first.')
    if (method === 'localFallback') {
      if (this.remote) throw Error('Switching to a local fallback requires the local service.')
      const data = z
        .object({
          company: z.literal(true).optional(),
          model: z
            .string()
            .max(300)
            .regex(/^[\w.\-/:@+]+$/),
          endpoint: z.string().max(2048),
        })
        .parse(payload)
      const endpoint = new URL(modelEndpoint('Ollama', data.endpoint))
      if (!['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname)) throw Error('Invalid fallback server.')
      const choice = await dialog.showMessageBox(win, {
        type: 'question',
        message:
          data.company && company
            ? 'Switch ' + company.name + ' to local Ollama?'
            : 'Switch the shared default to local Ollama?',
        detail:
          endpoint.origin +
          '\nModel ' +
          data.model +
          (data.company
            ? '\nThis replaces this company’s provider.'
            : '\nThis affects only companies using the shared default.') +
          ' Nothing will be submitted or retried.',
        buttons: ['Cancel', 'Switch provider'],
        cancelId: 0,
        defaultId: 0,
      })
      if (choice.response !== 1 || this.read()?.prefs.locked) throw Error('Provider change cancelled.')
    }
    if (method === 'configure' || method === 'models') {
      const data = z
        .object({
          provider: z.string(),
          employeeId: z.string().optional(),
          endpoint: z.string().optional(),
          model: z.string().max(300).optional(),
          reasoningEffort: z.string().max(10).optional(),
        })
        .parse(payload)
      const endpoint =
        data.provider === 'Custom OpenAI-compatible endpoint'
          ? modelEndpoint('Custom', data.endpoint)
          : data.provider === 'Ollama'
            ? modelEndpoint('Ollama', data.endpoint)
            : undefined
      const local =
        data.provider === 'Ollama' &&
        endpoint &&
        ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(endpoint).hostname)
      const employee = company && company.employees.find((e) => e.id === data.employeeId && !e.archived)
      if (data.employeeId && !employee) throw Error('Select a live employee first.')
      const listing = method === 'models'
      if (this.remote || (!local && (!listing || endpoint))) {
        const choice = await dialog.showMessageBox(win, {
          type: 'question',
          message: listing
            ? 'Load models from ' + data.provider + '?'
            : employee
              ? 'Connect ' + employee.name + ' to ' + data.provider + '?'
              : company
                ? 'Connect ' + company.name + ' to ' + data.provider + '?'
                : 'Change the shared default to ' + data.provider + '?',
          detail:
            (this.remote ? 'Remote service at ' + process.env.RUNORGS_REMOTE_HOST + '\n' : '') +
            (endpoint || data.provider) +
            (listing
              ? '\nThe service will request the model catalog using the supplied credentials. This will not change the active model.'
              : '\nModel ' +
                data.model +
                (data.reasoningEffort ? ' · Reasoning effort ' + data.reasoningEffort : '') +
                (employee
                  ? '\nOnly this employee will use the new connection.'
                  : company
                    ? '\nOnly this company will use the new connection.'
                    : '\nApplies to companies using the shared default. Company overrides stay in place.') +
                ' Work may consume provider quota or incur charges.'),
          buttons: ['Cancel', listing ? 'Load models' : 'Connect'],
          defaultId: 0,
          cancelId: 0,
        })
        if (choice.response !== 1 || this.read()?.prefs.locked) throw Error('Connection cancelled.')
      }
    }
    if (
      orgId ||
      [
        'snapshot',
        'intelligence',
        'budget',
        'decision',
        'control',
        'enqueue',
        'browser',
        'computer',
        'drive',
        'schedule',
        'schedules',
        'pauseRoutine',
        'configure',
        'localFallback',
        'emergency',
        'health',
      ].includes(method)
    )
      await this.sync()
    if (method === 'schedule') return this.rpc(method, checkedSchedule(this.read(), payload))
    return this.rpc(method, payload ?? {})
  }
  async close() {
    this.closing = true
    clearTimeout(this.retry)
    const child = this.child
    if (!child) return
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        child.kill()
        resolve()
      }, 6500)
      child.once('exit', () => {
        clearTimeout(timeout)
        resolve()
      })
      child.postMessage('quit')
    })
  }
}
