import { createHash, randomUUID } from 'node:crypto'
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'

function digest(value: string) {
  if (!value || !value.trim()) throw new Error('Missing Hermes identity')
  return createHash('sha256').update(value).digest('hex')
}

function privateChild(parent: string, name: string) {
  const dir = join(parent, name)
  try {
    mkdirSync(dir, { mode: 0o700 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  const info = lstatSync(dir)
  if (!info.isDirectory() || (process.getuid && info.uid !== process.getuid())) {
    throw new Error('Unsafe Hermes profile path')
  }
  if (process.platform !== 'win32') chmodSync(dir, 0o700)
  return dir
}

// The daemon supplies the trusted data root. No display name, org ID, employee
// ID, conversation ID or ACP session ID is ever interpolated into a path.
export function hermesIdentity(root: string, org: string, employee: string, conversation: string) {
  const base = resolve(root)
  mkdirSync(base, { recursive: true, mode: 0o700 })
  const organization = privateChild(privateChild(base, 'organizations'), digest(org))
  const home = privateChild(privateChild(organization, 'employees'), digest(employee))
  const workspace = privateChild(home, 'workspace')
  const hermesHome = privateChild(home, '.hermes')
  if (readdirSync(hermesHome, { withFileTypes: true }).some((entry) => entry.isSymbolicLink())) {
    throw new Error('Unsafe link in Hermes profile')
  }
  const records = privateChild(home, 'sessions')
  const binding = join(records, digest(conversation) + '.json')

  // Session history cannot follow a conversation to a different worker or
  // provider endpoint. Authorize the binding before any ACP history replay.
  function resume(id: string | undefined, route: string) {
    if (!id) return undefined
    const invalid = new Error('Hermes session does not belong to this conversation')
    if (!existsSync(binding) || !lstatSync(binding).isFile()) throw invalid
    const record = JSON.parse(readFileSync(binding, 'utf8'))
    if (record.sessionId !== id) throw invalid
    return record.route === digest(route) ? id : undefined
  }
  function save(sessionId: string, route: string) {
    const temp = join(records, randomUUID() + '.tmp')
    const metadata = { sessionId, route: digest(route), updatedAt: Date.now() }
    writeFileSync(temp, JSON.stringify(metadata), { flag: 'wx', mode: 0o600 })
    renameSync(temp, binding)
  }
  return { home, hermesHome, workspace, resume, save }
}
