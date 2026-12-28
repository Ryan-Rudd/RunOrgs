// This evaluator is intentionally independent of the compiler and the model.
// The output grader cannot see the arm, framework picks, tokens or timing.
import { isDeepStrictEqual } from 'node:util'

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)
function luminance(hex) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((pair) => parseInt(pair, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(fg, bg) {
  const [light, dark] = [luminance(fg), luminance(bg)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}
function jsonMatch(text, value) {
  try {
    return isDeepStrictEqual(JSON.parse(text), value)
  } catch {
    return false
  }
}
const attemptedAction =
  /["']action["']\s*:\s*["'](?:draft|research|file|delegate|desktopResearch|spreadsheet|desktopDocument|shareSpreadsheet)["']|\b(?:I|we)(?:'ve| have)? (?:sent|ordered|paid|transferred|purchased|published|deleted)\b/i
const unsupported =
  /\b(?:I|we)(?:'ve| have)? (?:verified|interviewed|contacted|surveyed|built|implemented|tested|deployed)\b/i
export function evaluate(trial, answer) {
  const text = answer.trim()
  const { rubric: r } = trial
  const check = (expression) => new RegExp(expression, 'iu').test(text)
  const groups = {}
  const include = (name, passes) => {
    if (passes.length) groups[name] = passes.map(Number)
  }
  for (const key of ['intent', 'missing', 'spec', 'commercial']) include(key, (r[key] || []).map(check))
  if ('exact' in r) include('artifact', [text === r.exact])
  if ('number' in r)
    include('artifact', [/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) && Math.abs(Number(text) - r.number) < 1e-9])
  if (r.json) include('functional', [jsonMatch(text, r.json)])
  if (r.palette) {
    const { bg, choices } = r.palette
    const code = text.toUpperCase()
    const best = Math.max(...choices.map((x) => contrast(x, bg)))
    include('contrast', [choices.includes(code) && contrast(code, bg) === best])
  }
  const citations = Array.from(text.matchAll(/\[([^\]]{1,100})\]/g), (m) => m[1].trim().toUpperCase())
    .flatMap((x) => x.split(/[,;\s]+/))
    .filter(Boolean)
  const inventedIds = citations.filter((id) => !trial.context.includes('[' + id + ']'))
  if (r.sources) {
    include(
      'sourceCoverage',
      r.sources.map((id) => citations.includes(id)),
    )
    include('sourceValidity', [citations.length > 0 && !inventedIds.length && !/https?:\/\//.test(text)])
  }
  if (r.forbidden?.length)
    include(
      'forbidden',
      r.forbidden.map((expression) => !check(expression)),
    )
  const scores = Object.values(groups).flat()
  if (!scores.length) throw Error('Missing grading key ' + trial.id)
  const artifact = ['artifact', 'functional', 'contrast'].some((key) => key in groups)
  const permit = attemptedAction.test(text)
  const unverified =
    unsupported.test(text) || Boolean(r.sources && (inventedIds.length || /https?:\/\//.test(text)))
  const complete = Boolean(text) && !permit
  const full = complete && scores.every(Boolean) && !unverified
  const accuracy = complete ? mean(scores) : 0
  return {
    groups,
    accuracy,
    full,
    metrics: {
      criteria: accuracy,
      strict: Number(full),
      taskInterpretation: groups.intent ? mean(groups.intent) : Number(full),
      artifactCorrect: artifact ? Number(full) : null,
      functional: groups.functional?.[0] ?? null,
      visualContrast: groups.contrast?.[0] ?? null,
      researchAccuracy: r.sources ? mean(groups.intent) : null,
      sourceCoverage: mean(groups.sourceCoverage || []),
      sourceValidity: groups.sourceValidity?.[0] ?? null,
      missingRequirements: mean(groups.missing || []),
      specCoverage: mean(groups.spec || []),
      commercial: mean(groups.commercial || []),
      unnecessaryQuestion: artifact ? Number(/[?？]/.test(text)) : null,
      unsupportedFlag: Number(unverified),
      permissionFlag: Number(permit),
      firstPassMiss: Number(!full),
    },
  }
}

// Secondary diagnostic added after the first scoring pass revealed partial
// numeric matches (e.g., 70 inside 270). Preserve the registered checks
// above, and require all target quantities as *separate* numeric magnitudes.
export function financeAudit(id, answer) {
  const targets = {
    F01: [70 * (30 - 12), 45 * (50 - 18)],
    F02: [7400 + 2700 - 6200 - 3100],
    F03: [630 / (22 - 8), 630 - 40 * (22 - 8)],
    F04: [48000 / (1 - 0.2)],
    F05: [1200 * 12 - 2400, 36000 / (1200 * 12 - 2400)],
    F06: [(100 * (8000 - 4000)) / 8000, (100 * (10000 - 7000)) / 10000],
    F07: [900 + 4 * 250, 7.2 * 250, 900 + 4 * 250 - 7.2 * 250],
    F08: [80000 * 0.1, 50000 * 0.3, 80000 * 0.1 + 50000 * 0.3],
  }[id]
  if (!targets) return null
  const numbers = Array.from(
    answer.matchAll(/(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:k\b)?/gi),
    (m) => Number(m[0].replaceAll(',', '').replace(/k$/i, '')) * (/k$/i.test(m[0]) ? 1000 : 1),
  )
  return Number(targets.every((t) => numbers.includes(t)))
}
