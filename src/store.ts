import { create } from 'zustand'
import { enablePatches, produceWithPatches, produce, applyPatches, type Patch } from 'immer'
import { log, uid, newOrg, type Workspace, type Modal, type ModalName, type Page, type Org } from './model'
import { invalidateApprovals } from './operations/policy'
import { clearComputerGrants } from './operations/computerPolicy'
import { repo } from './storage'
import { validate } from '../electron/validate'
import { createThread, selectThread } from './chat/threads'
enablePatches()
const params = new URLSearchParams(location.hash.slice(1))
export const detachedComputer = params.get('computer')
export const secondary = params.has('org')
const uiKeys = ['page', 'panel', 'chatId', 'lastEmployeeId', 'computerId']
function localView(w: Workspace, previous?: Workspace): Workspace {
  if (!secondary) return w
  return produce(w, (next) => {
    next.active = previous?.active ?? params.get('org') ?? ''
    if (previous) {
      next.tabs = previous.tabs.filter((id) => next.orgs.some((o) => o.id === id))
      for (const org of next.orgs) {
        const old = previous.orgs.find((o) => o.id === org.id)
        if (old) Object.assign(org, Object.fromEntries(uiKeys.map((k) => [k, old[k as keyof Org]])))
      }
    }
    if (next.active && !next.tabs.includes(next.active)) next.tabs.push(next.active)
  })
}
export function blank(): Workspace {
  return {
    owner: { name: '' },
    orgs: [],
    tabs: [],
    active: '',
    ready: false,
    prefs: {},
    providers: [],
    environment: {},
    onboarding: { step: 0, draft: newOrg() },
  }
}
type State = {
  ws: Workspace
  loaded: boolean
  detached: boolean
  error?: string
  saveError?: string
  modal?: Modal
  confirm?: { title: string; detail: string; action: () => void }
  notice?: { text: string; undo?: () => void }
  locked: boolean
}
export const useApp = create<State>(() => ({
  ws: blank(),
  loaded: false,
  detached: !!detachedComputer,
  locked: false,
}))
const get = useApp.getState,
  set = useApp.setState
export const current = (w: Workspace) => w.orgs.find((o) => o.id === w.active)
export function useOrg() {
  return useApp((s) => current(s.ws)!)
}
let pendingOrgIds: string[] = []
let timer: number,
  notices: number,
  pending: Patch[] = [],
  chain = Promise.resolve()
const failed: { patches: Patch[]; orgIds: string[]; data: Workspace }[] = []
const describe = (e: unknown) => (e instanceof Error ? e.message : 'Storage unavailable')
export function toast(text: string, undo?: () => void) {
  clearTimeout(notices)
  set({ notice: { text, undo } })
  notices = window.setTimeout(() => set({ notice: undefined }), undo ? 6200 : 3600)
}
export function flush() {
  clearTimeout(timer)
  if (!pending.length && !failed.length) return chain
  const orgIds = pendingOrgIds
  const patches = pending
  pending = []
  const data = get().ws
  chain = chain.then(async () => {
    if (patches.length) failed.push({ patches, orgIds, data })
    try {
      while (failed.length) {
        const batch = failed[0]
        if (repo.patch) await repo.patch(batch.patches, batch.orgIds)
        else await repo.save(batch.data)
        failed.shift()
      }
      set({ saveError: undefined })
    } catch (error) {
      set({ saveError: describe(error) })
    }
  })
  return chain
}
export async function installWorkspace(ws: Workspace) {
  const data = validate(ws)
  await flush()
  await repo.save(data)
  failed.length = 0
  pending = []
  set({ ws: data, modal: undefined, confirm: undefined, loaded: true, error: undefined, saveError: undefined })
}
export async function load() {
  set({ error: undefined })
  try {
    let ws = await Promise.race([
      repo.load(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Storage took too long to open. Please retry.')), 12000),
      ),
    ])
    if (!ws) {
      ws = blank()
      await repo.save(ws)
    }
    if (!secondary && ws.orgs.some((o) => !o.settings.execution)) {
      ws = produce(ws, (d) => {
        for (const o of d.orgs) o.settings.execution ||= 'demo'
      })
      await repo.save(ws)
    }
    if (!secondary && ws.ready && !ws.onboarding && ws.prefs.restore === false) {
      const defaultId = ws.prefs.defaultOrg
      const org = ws.orgs.find((o) => o.id === defaultId) ?? ws.orgs[0]
      if (org) {
        ws = produce(ws, (d) => {
          d.active = org.id
          d.tabs = [org.id]
          d.orgs.find((i) => i.id === org.id)!.page = d.prefs.startup === 'Overview' ? 'Overview' : 'Chat'
        })
        await repo.save(ws)
      }
    }
    set({ ws: localView(ws), loaded: true, locked: !!ws.prefs.locked })
  } catch (error) {
    set({ error: describe(error) })
  }
}
export function listen() {
  return repo.subscribe((ws, patches) => {
    const prev = get().ws
    if (!patches?.length) {
      pending = []
      failed.length = 0
    }
    const incoming =
      patches?.length && prev.orgs.length === ws.orgs.length && prev.orgs.every((o, i) => o.id === ws.orgs[i].id)
        ? applyPatches(prev, patches)
        : ws
    const next = localView(incoming, prev)
    set({
      ws: next,
      locked: !!next.prefs.locked,
      ...(next.active !== prev.active || next.prefs.locked ? { modal: undefined, confirm: undefined } : {}),
    })
  })
}
export function update(fn: (w: Workspace) => void) {
  const previous = get().ws
  const [next, changes] = produceWithPatches(previous, (w) => {
    fn(w)
    for (const org of w.orgs) {
      if (!org.approvals.length) continue
      const old = previous.orgs.find((o) => o.id === org.id)
      if (old) invalidateApprovals(old, org)
    }
  })
  if (!changes.length) return
  set({ ws: next })
  const durable = secondary
    ? changes.filter(
        ({ path: p }) =>
          !['active', 'tabs'].includes(String(p[0])) && !(p[0] === 'orgs' && uiKeys.includes(String(p[2]))),
      )
    : changes
  if (durable.length) {
    if (!pending.length) pendingOrgIds = previous.orgs.map((o) => o.id)
    pending.push(...durable)
    clearTimeout(timer)
    // Keep typing and pane resizing cheap. Start committed changes immediately,
    // before a reload can cancel the pending IndexedDB read/modify/write.
    const transient = durable.every(
      ({ path }) => path.at(-1) === 'draft' || (path[0] === 'prefs' && /width|height/i.test(String(path[1]))),
    )
    if (transient) timer = window.setTimeout(flush, 100)
    else void flush()
  }
}
export function edit(fn: (o: Org) => void) {
  update((w) => {
    const o = current(w)
    if (o) fn(o)
  })
}
export function close() {
  set({ modal: undefined })
}
export function open(name: ModalName, id?: string, tab?: string) {
  if (name === 'create') {
    close()
    update((w) => {
      w.onboarding = { step: w.ready ? 4 : 1, draft: newOrg() }
    })
  } else if (name === 'lock') {
    set({ locked: true, modal: undefined, confirm: undefined })
    update((w) => {
      w.prefs.locked = true
    })
  } else if (name === 'searchChat') window.dispatchEvent(new Event('searchChat'))
  else set({ modal: { name, id, tab } })
}
export function confirmAction(title: string, detail: string, action: () => void) {
  set({ confirm: { title, detail, action } })
}
export function go(page: Page) {
  close()
  edit((o) => {
    o.page = page
  })
}
export function switchOrg(id: string) {
  close()
  update((w) => {
    if (!w.orgs.some((o) => o.id === id)) return
    if (!w.tabs.includes(id)) w.tabs.push(id)
    w.active = id
  })
}
export function closeTab(id: string) {
  close()
  update((w) => {
    const i = w.tabs.indexOf(id)
    if (i < 0) return
    w.tabs.splice(i, 1)
    if (w.active === id) w.active = w.tabs[i] ?? w.tabs.at(-1) ?? ''
  })
}
export function message(id: string) {
  close()
  edit((o) => {
    const c = o.conversations
      .filter((c) => !c.archived && !c.relationId && c.members.length === 1 && c.members[0] === id)
      .sort((a, b) => (b.messages.at(-1)?.at ?? 0) - (a.messages.at(-1)?.at ?? 0))[0]
    if (c) selectThread(o, c)
    else if (o.employees.some((e) => e.id === id && !e.archived)) createThread(o, [id])
  })
}
export function showChat(id: string) {
  close()
  edit((o) => {
    const c = o.conversations.find((c) => c.id === id)
    if (c) selectThread(o, c)
  })
}
export function viewComputer(employeeId: string) {
  const org = current(get().ws)
  const computer = org?.computers.find((c) => c.employeeId === employeeId)
  if (!computer) {
    open('employee', employeeId, 'Computer')
    return
  }
  if (!org?.chatId) message(employeeId)
  close()
  edit((o) => {
    o.page = 'Chat'
    o.computerId = computer.id
    o.panel = true
  })
}
export function pauseEmployee(id: string) {
  edit((o) => {
    const e = o.employees.find((e) => e.id === id)
    if (!e) return
    e.paused = !e.paused
    log(o, e.name + (e.paused ? ' paused' : ' resumed'), 'Employee', e.id)
    toast(e.paused ? 'Employee paused.' : 'Employee resumed.')
  })
}
export async function detach(computerId: string) {
  const org = get().ws.active
  await flush()
  if (window.desktop) window.desktop.detach(org, computerId)
  else
    window.open('#' + new URLSearchParams({ computer: computerId, org }), '_blank', 'popup,width=1080,height=800')
}
export function saveText(filename: string, content: string) {
  const a = document.createElement('a')
  a.download = filename
  a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
export function exportWorkspace() {
  const w = structuredClone(get().ws)
  delete w.prefs.locked
  delete w.prefs.biometric
  w.providers.forEach((p) => {
    if (p.data) delete p.data.ref
  })
  saveText(
    'RunOrgs-' + new Date().toISOString().slice(0, 10) + '.runorgs',
    JSON.stringify({ version: 1, workspace: w }),
  )
}
function clearImportedComputerGrants(o: Org) {
  clearComputerGrants(o.settings)
  for (const e of o.employees) clearComputerGrants(e.permissions)
}
export async function importWorkspace() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,.runorgs'
  input.onchange = async () => {
    try {
      const file = input.files?.[0]
      if (!file) return
      if (file.size > 128 * 1024 * 1024) throw Error('This export exceeds the 128 MB import limit.')
      const raw = JSON.parse(await file.text())
      if (raw.version !== 1) throw Error('Select a RunOrgs version 1 workspace export.')
      const ws = validate(raw.workspace)
      delete ws.prefs.locked
      delete ws.prefs.biometric
      delete ws.prefs.background
      if (ws.prefs.closeBehavior === 'Background') ws.prefs.closeBehavior = 'Quit'
      ws.providers.forEach((p) => {
        if (p.data) delete p.data.ref
      })
      ws.prefs.provider = 'RunOrgs Demo'
      if (ws.onboarding) clearImportedComputerGrants(ws.onboarding.draft)
      for (const o of ws.orgs) {
        clearImportedComputerGrants(o)
        for (const doc of o.knowledge) if (doc.data) delete doc.data.hermesShare
        if (!o.demo && o.settings.execution === 'hermes') {
          o.paused = true
          delete o.settings.provider
        } else o.settings.provider = 'RunOrgs Demo'
        for (const i of o.integrations) if (i.data?.status === 'Connected') i.data.status = 'Needs configuration'
        for (const pc of o.computers) pc.controlled = false
      }
      if (!ws.ready && !ws.onboarding) throw Error('The export is missing setup information.')
      if (
        ws.tabs.some((id) => !ws.orgs.some((o) => o.id === id)) ||
        new Set(ws.tabs).size !== ws.tabs.length ||
        (ws.active && !ws.tabs.includes(ws.active))
      )
        throw Error('The workspace contains an invalid organization tab.')
      if (ws.onboarding && ws.onboarding.step > 10) throw Error('Unknown setup step.')
      const apply = () => {
        void installWorkspace(ws)
          .then(() => toast('Workspace opened.'))
          .catch((e) => toast(describe(e)))
      }
      if (get().ws.ready)
        confirmAction(
          'Replace the current workspace?',
          file.name +
            ' contains ' +
            ws.orgs.length +
            ' organizations. Export your current workspace first to keep a copy. This replaces all local organizations.',
          apply,
        )
      else apply()
    } catch (error) {
      toast(describe(error))
    }
  }
  input.click()
}
export function duplicateOrg(org: Org) {
  const draft = newOrg(org.name + ' copy')
  const ids = new Map(org.employees.map((e) => [e.id, uid()]))
  Object.assign(draft, {
    description: org.description,
    industry: org.industry,
    objective: org.objective,
    timezone: org.timezone,
    currency: org.currency,
    logo: org.logo,
    settings: { ...org.settings, spendingEnabled: false },
    autonomy: org.autonomy,
  })
  draft.employees = org.employees
    .filter((e) => !e.archived)
    .map((e) => ({
      ...e,
      id: ids.get(e.id)!,
      permissions: e.permissions && { ...e.permissions },
      managerId: ids.get(e.managerId || ''),
      memory: [],
      paused: false,
      status: 'Idle',
      profile: { computer: e.profile?.computer ?? 'Dedicated' },
    }))
  clearImportedComputerGrants(draft)
  update((w) => {
    w.onboarding = { step: 4, draft }
  })
}
