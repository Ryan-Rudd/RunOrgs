import { kitSchema, manifestSchema, type Kit, type Manifest, type FounderState } from './schema'

function compare(a: string, b: string) {
  const lhs = a.split('.').map(Number),
    rhs = b.split('.').map(Number)
  return lhs[0] - rhs[0] || lhs[1] - rhs[1] || lhs[2] - rhs[2]
}
export async function seal(publicContent: Manifest): Promise<Kit> {
  const clean = manifestSchema.parse(publicContent)
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(clean)))
  const integrity = 'sha256:' + Array.from(new Uint8Array(buffer), (v) => v.toString(16).padStart(2, '0')).join('')
  return { ...clean, integrity }
}

export async function readPackage(text: string): Promise<Kit> {
  if (text.length > 65536) throw Error('Choose a kit smaller than 64 KB.')
  let data
  try {
    data = kitSchema.safeParse(JSON.parse(text))
  } catch {
    throw Error('Choose a JSON business kit.')
  }
  if (!data.success) throw Error('Unsupported manifest. Check the version, fields and public text.')
  const { integrity, ...content } = data.data
  const kit = await seal(content)
  if (kit.integrity !== integrity) throw Error('Content checksum differs. Request a fresh copy from the author.')
  return kit
}

export function validateInstall(kit: Kit, installed: Kit[], rollback = false) {
  const old = installed.find((k) => k.id === kit.id)
  if (!old && installed.length >= 40) throw Error('Remove an unused kit to make room.')
  if (rollback && !old) throw Error('The active version is no longer installed.')
  if (old && !rollback && compare(kit.version, old.version) <= 0)
    throw Error('An equal or newer version is installed.')
  if (old && (old.author !== kit.author || old.source !== kit.source || old.type !== kit.type))
    throw Error('Package source, author or type differs. Review the original first.')
  if (compare(kit.minimumRuntime, '0.1.0') > 0)
    throw Error('Requires RunOrgs ' + kit.minimumRuntime + ' or later.')
  if (!kit.components.some((c) => c.type === kit.type) && kit.type !== 'organization')
    throw Error('Missing the declared component type.')
  for (const test of kit.tests) {
    if (kit.components.filter((c) => c.type === test.requires).length < test.minimum)
      throw Error('Failed component check for ' + test.requires + '.')
  }
  const next = [...installed.filter((i) => i.id !== kit.id), kit]
  const walk = (p: Kit, trail: Set<string>) => {
    if (trail.has(p.id)) throw Error('Circular dependency involving ' + p.name + '.')
    if (done.has(p.id)) return
    const chain = new Set([...trail, p.id])
    for (const requirement of p.dependencies) {
      const match = next.find((i) => i.id === requirement.id && i.version === requirement.version)
      if (!match) throw Error(p.name + ' requires ' + requirement.id + ' ' + requirement.version + '.')
      walk(match, chain)
    }
    done.add(p.id)
  }
  const done = new Set<string>()
  for (const k of next) walk(k, new Set())
}
export function install(state: FounderState, kit: Kit, rollback = false) {
  validateInstall(kit, state.kits, rollback)
  const old = state.kits.find((k) => k.id === kit.id)
  if (rollback && !state.previous.some((k) => k.id === kit.id && k.integrity === kit.integrity))
    throw Error('The previous version has changed.')
  state.previous = state.previous.filter((k) => k.id !== kit.id)
  if (old) state.previous.push(old)
  state.kits = state.kits.filter((k) => k.id !== kit.id)
  state.kits.push(kit)
}
export function uninstall(state: FounderState, id: string) {
  const dependent = state.kits.find((k) => k.dependencies.some((d) => d.id === id))
  if (dependent) throw Error('Remove ' + dependent.name + ' first.')
  state.kits = state.kits.filter((k) => k.id !== id)
  state.previous = state.previous.filter((k) => k.id !== id)
}
