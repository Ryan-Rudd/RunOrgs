import { assessUsefulness } from './index'
import { comparisons } from './pairs'

// Keep the comparison separate from production scoring. The alternatives
// are graded independently and a shorter list of flags never wins by itself.
export function runComparison(pairs: typeof comparisons = comparisons) {
  const rows = pairs.map(({ id, brief, useful, weak, rationale }) => {
    const grade = (output: string) =>
      assessUsefulness({ domain: 'business', business: true, depth: 3, sources: [], ...brief, output })
        .checks.filter((c) => c.status === 'flag')
        .map((c) => c.name)
    const usefulFlags = grade(useful),
      weakFlags = grade(weak)
    return { id, usefulFlags, weakFlags, rationale }
  })
  return {
    pairs: rows.length,
    distinguished: rows.filter((row) => !row.usefulFlags.length && row.weakFlags.length).length,
    falseAlarms: rows.filter((row) => row.usefulFlags.length).map((row) => row.id),
    missed: rows.filter((row) => !row.weakFlags.length).map((row) => row.id),
    rows,
  }
}
