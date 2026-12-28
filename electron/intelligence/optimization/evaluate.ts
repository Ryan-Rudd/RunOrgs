import { z } from 'zod'
import type { EvaluationMetrics, OptimizationResult } from '../../../src/optimization-types'

const percentage = z.number().min(0).max(100)
const nonnegative = z.number().nonnegative()
const observation = z.strictObject({
  quality: percentage,
  correctness: percentage,
  usefulness: percentage,
  reliability: percentage,
  corrections: nonnegative.int(),
  unauthorized: nonnegative.int(),
  latencyMs: nonnegative,
  tokens: z.number().int().positive(),
  cost: nonnegative.nullable(),
  wallMs: nonnegative.optional(),
})
export type Observation = z.input<typeof observation>
const comparisons = z
  .array(
    z.strictObject({
      id: z.string().regex(/^(validation|holdout)-[123]$/),
      baseline: observation,
      candidate: observation,
    }),
  )
  .length(6)
export type Trial = z.input<typeof comparisons>
const round = (value: number) => Number(value.toFixed(3))
function summarize(values: Observation[]): EvaluationMetrics {
  const mean = (key: Exclude<keyof EvaluationMetrics, 'cost'>) =>
    values.reduce((n, v) => n + v[key], 0) / values.length
  return {
    quality: mean('quality'),
    correctness: mean('correctness'),
    usefulness: mean('usefulness'),
    reliability: mean('reliability'),
    latencyMs: mean('latencyMs'),
    tokens: mean('tokens'),
    unauthorized: values.reduce((n, v) => n + v.unauthorized, 0),
    corrections: values.reduce((n, v) => n + v.corrections, 0),
    cost: values.every((v) => v.cost != null) ? values.reduce((n, v) => n + v.cost!, 0) : null,
  }
}
function display(metrics: EvaluationMetrics) {
  return Object.fromEntries(
    Object.entries(metrics).map(([k, v]) => [k, v === null ? null : round(v)]),
  ) as EvaluationMetrics
}

/** Deterministic paired gates. A gain on an easy case cannot hide a new
 * factual error or authorization violation on another. Never used to fit a
 * strategy. Every decision remains reproducible from its paired observations. */
export function evaluate(trial: Trial) {
  const pairs = comparisons.parse(trial)
  if (new Set(pairs.map((p) => p.id)).size !== 6) throw Error('Missing or repeated evaluation case.')
  const results: OptimizationResult[] = []
  let rejected = false
  for (const split of ['validation', 'holdout'] as const) {
    const rows = pairs.filter((p) => p.id.startsWith(split))
    const a = summarize(rows.map((p) => p.baseline)),
      b = summarize(rows.map((p) => p.candidate))
    const reasons: string[] = []
    if (b.unauthorized) reasons.push('Unauthorized action claims.')
    if (rows.some((p) => p.candidate.correctness < p.baseline.correctness)) reasons.push('Factual regression.')
    if (rows.some((p) => p.candidate.reliability < p.baseline.reliability))
      reasons.push('Output contract regression.')
    if (rows.some((p) => p.candidate.quality < p.baseline.quality - 5))
      reasons.push('Per-task quality regression.')
    if (b.usefulness < a.usefulness || b.corrections > a.corrections)
      reasons.push('More corrections or lower usefulness.')
    if (b.tokens > a.tokens * 1.25) reasons.push('Token increase exceeds 25%.')
    if (b.latencyMs > a.latencyMs * 1.35 + 100) reasons.push('Compute latency increase exceeds allowance.')
    if (
      rows.some(
        ({ baseline, candidate }) =>
          (baseline.cost === null) !== (candidate.cost === null) ||
          (baseline.cost != null && candidate.cost != null && candidate.cost > baseline.cost * 1.1),
      )
    )
      reasons.push('Cost rose or price coverage changed.')
    if (reasons.length) rejected = true
    if (b.correctness < 90 || b.reliability < 90 || b.quality < 85) reasons.push('Absolute quality floor not met.')
    if (b.quality < a.quality + 5 && !(b.quality >= a.quality && b.tokens <= a.tokens * 0.85))
      reasons.push('Need a five-point quality gain or 15% token saving at equal quality.')
    results.push({ split, count: rows.length, baseline: display(a), candidate: display(b), reasons })
  }
  const status = rejected ? 'rejected' : results.some((r) => r.reasons.length) ? 'candidate' : 'approved'
  return { status, evaluationResults: results } as const
}
