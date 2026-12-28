type Member = { id: string; managerId?: string; archived?: boolean }

/** Walk up the proposed manager's chain, rejecting missing managers and existing loops too. */
export function canReportTo(people: readonly Member[], id: string, managerId?: string) {
  if (!managerId) return true
  const byId = new Map(people.filter((p) => !p.archived).map((p) => [p.id, p]))
  const seen = new Set([id])
  let current: string | undefined = managerId
  while (current) {
    const manager = byId.get(current)
    if (!manager || seen.has(current)) return false
    seen.add(current)
    current = manager.managerId
  }
  return true
}

export function reportingTree<T extends Member>(people: readonly T[]) {
  const branches = new Map<string, T[]>()
  for (const person of people) {
    if (person.archived) continue
    // An imported broken branch stays visible at the root and can be repaired.
    const parent = canReportTo(people, person.id, person.managerId) ? person.managerId || '' : ''
    const branch = branches.get(parent) ?? []
    branch.push(person)
    branches.set(parent, branch)
  }
  return branches
}
