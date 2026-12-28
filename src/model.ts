export type Options = Record<string, string | number | boolean | string[]>
export type Owner = {
  name: string
  preferred?: string
  email?: string
  photo?: string
  timezone?: string
  language?: string
}
export const levels = ['Advisory', 'Supervised', 'Delegated', 'Autonomous'] as const
export type Level = (typeof levels)[number]
export type Status =
  'Working' | 'Communicating' | 'Waiting for approval' | 'Idle' | 'Paused' | 'Needs attention' | 'Offline'
export type Employee = {
  id: string
  name: string
  role: string
  photo?: string
  department?: string
  managerId?: string
  status: Status
  paused?: boolean
  archived?: boolean
  autonomy?: Level
  model?: string
  schedule?: string
  profile?: Options & {
    desktopMode?: 'automatic' | 'always' | 'none'
    desktopPreset?: 'micro' | 'standard' | 'professional' | 'developer'
  }
  permissions?: Options
  memory?: Item[]
}
export type Message = {
  id: string
  sender: string
  text: string
  at: number
  files?: string[]
  tasks?: string[]
  action?: string
  targetId?: string
  suggestions?: string[]
  replyTo?: string
}
export type Conversation = {
  id: string
  title?: string
  members: string[]
  messages: Message[]
  draft?: string
  attachments?: string[]
  pinned?: boolean
  archived?: boolean
  muted?: boolean
  unread?: boolean
  autonomy?: Level
  sourceId?: string
  relationId?: string
  category?: string
}
export type Task = {
  id: string
  title: string
  employeeId: string
  by?: string
  instructions?: string
  status: 'Working' | 'Paused' | 'Complete' | 'Queued' | 'Blocked' | 'Waiting for approval' | 'Needs review'
  progress?: number
  total?: number
  unit?: string
  parentId?: string
  dependencies?: string[]
  files?: string[]
  conversationId?: string
  at?: number
  data?: Options
}
export type Computer = {
  id: string
  name: string
  employeeId?: string
  status: string
  controlled?: boolean
  activity?: string
  started?: number
  fileId?: string
  config?: Options
  session?: Options
}
export type Item = {
  id: string
  name: string
  type?: string
  data?: Options
  text?: string
  at?: number
  employeeId?: string
  parentId?: string
  pinned?: boolean
  trashed?: boolean
  versions?: { at: number; text: string }[]
}
export type FileItem = Item & {
  sheets?: Record<string, string[][]>
  content?: string
  mime?: string
  shared?: string[]
}
export type Approval = {
  id: string
  title: string
  employeeId: string
  type: string
  status: 'Pending' | 'Approved' | 'Declined' | 'Expired' | 'Changes requested'
  at: number
  expires?: number
  reason?: string
  taskId?: string
  conversationId?: string
  amount?: number
  data?: Options
  drafts?: { to: string; subject: string; body: string }[]
  decision?: string
  selected?: number[]
}
export type EventRecord = {
  id: string
  title: string
  at: number
  type: string
  employeeId?: string
  targetId?: string
  detail?: string
  outcome?: string
  read?: boolean
}
export type Relationship = {
  id: string
  name: string
  targetId: string
  employees: string[]
  expires?: number
  revoked?: boolean
  data?: Options
}
export type Page =
  | 'Chat'
  | 'Overview'
  | 'Inbox'
  | 'Approvals'
  | 'Activity'
  | 'Employees'
  | 'Computers'
  | 'Files'
  | 'Knowledge'
  | 'Intelligence'
  | 'Business'
  | 'Integrations'
  | 'Vault'
  | 'Governance'
  | 'Organization settings'
export type Org = {
  id: string
  name: string
  logo?: string
  industry?: string
  website?: string
  description?: string
  objective?: string
  timezone?: string
  currency?: string
  stage?: string
  paused?: boolean
  demo?: boolean
  autonomy: Level
  settings: Options
  employees: Employee[]
  departments: Item[]
  objectives: Item[]
  apps?: import('./business/apps/schema').AppsState
  founder?: import('./business/founder/schema').FounderState
  finance?: import('./business/finance/schema').FinanceData
  automation?: import('./business/automation/schema').AutomationState
  computers: Computer[]
  conversations: Conversation[]
  tasks: Task[]
  approvals: Approval[]
  events: EventRecord[]
  notifications: EventRecord[]
  files: FileItem[]
  knowledge: Item[]
  integrations: Item[]
  vault: Item[]
  policies: Item[]
  relationships: Relationship[]
  page: Page
  chatId?: string
  panel?: boolean
  computerId?: string
  lastEmployeeId?: string
}
export type Workspace = {
  owner: Owner
  orgs: Org[]
  active: string
  tabs: string[]
  prefs: Options
  providers: Item[]
  environment: Options
  onboarding?: { step: number; draft: Org; data?: Options }
  ready: boolean
}
export type ModalName =
  | 'employee'
  | 'appoint'
  | 'task'
  | 'assign'
  | 'newChat'
  | 'history'
  | 'file'
  | 'knowledge'
  | 'approval'
  | 'settings'
  | 'palette'
  | 'switch'
  | 'help'
  | 'lock'
  | 'create'
  | 'confirm'
  | 'searchChat'
  | 'objective'
  | 'orgEdit'
  | 'privacy'
export type Modal = { name: ModalName; id?: string; tab?: string }
export const uid = () => crypto.randomUUID()
export function newOrg(name = ''): Org {
  return {
    id: uid(),
    name,
    autonomy: 'Supervised',
    settings: {},
    employees: [],
    departments: [],
    objectives: [],
    computers: [],
    conversations: [],
    tasks: [],
    approvals: [],
    events: [],
    notifications: [],
    files: [],
    knowledge: [],
    integrations: [],
    vault: [],
    policies: [],
    relationships: [],
    page: 'Chat',
  }
}
export function log(
  o: Org,
  title: string,
  type = 'System',
  employeeId?: string,
  targetId?: string,
  notify = false,
) {
  const event = { id: uid(), at: Date.now(), title, type, employeeId, targetId }
  o.events.unshift(event)
  if (notify) o.notifications.unshift({ ...event })
}
export function status(o: Org, e: Employee): Status {
  return o.paused || e.paused ? 'Paused' : e.status
}
