import type { LiveJob } from './types'

// Only compare explicit, like-for-like monetary statements. This does not
// validate an economic model, prices, forecasts, or the truth of a source.
function ceiling(text: string) {
  const pattern =
    /\bmonthly (?:budget|cap|ceiling|limit|spending limit)\b[\s*]*(?:is|of|=|:)?[\s*]*(?:USD\s*)?\$?\s*([0-9][\d,]*(?:\.\d+)?)(?![\w,])/gi
  return [...text.matchAll(pattern)].map((m) => Number(m[1].replaceAll(',', ''))).filter(Number.isFinite)
}
export function submissionIssues(job: Pick<LiveJob, 'text' | 'result' | 'work'>) {
  const issues: string[] = []
  if (!job.result) return issues
  const stated = new Set(ceiling(job.text))
  if (stated.size === 1 && ceiling(job.result).some((v) => !stated.has(v)))
    issues.push(
      'The stated monthly limit differs from the brief. Confirm the amount before relying on this answer.',
    )
  if (
    /\b(?:no|without)\b[^.\n]{0,40}\b(?:(?:customer|external|client|prospect) contact|outreach)\b|\bdo not (?:email|contact|call)\b/i.test(
      job.text,
    ) &&
    /(?:^|\n)\s*(?:(?:day |step )?\d+(?:[–-]\d+)?[. :)\-]+|[-*] )*(?:send\b[^\n]{0,100}\b(?:email|offices|clients|customers|prospects|message|invitation)|(?:email|call|contact|reach out to)\s+(?:\d+\s+|(?:the |potential )?(?:customer|office|lead|prospect|client)))/im.test(
      job.result,
    )
  )
    issues.push('A proposed outreach step may conflict with the no-contact brief. No message was sent.')
  const missing = job.work?.required?.filter((term) => !job.result!.toLowerCase().includes(term.toLowerCase()))
  if (missing?.length) issues.push('Missing required wording: ' + missing.join(', ') + '.')
  return issues
}

// Derive a closed set of constraints from the owner turn. A manager cannot
// weaken these by paraphrasing the brief or omitting them in another handoff.
// Never forward the parent conversation or a knowledge excerpt.
export function delegatedLimits(owner: string) {
  const found = [
    ...owner.matchAll(
      /\b(under|fewer than|less than|no more than|at most|up to|maximum of)\s+([1-9]\d{0,3})\s+words?\b/gi,
    ),
  ]
  const max = found.length
    ? Math.max(1, Math.min(...found.map((m) => Number(m[2]) - Number(/under|fewer|less/i.test(m[1])))))
    : undefined
  const links = /\b(?:no|without) (?:links?|urls?)\b/i.test(owner)
  const named = /\b(?:cite|cited) by (?:company |source )?name\b/i.test(owner)
  const sources = /\b(?:provided|supplied) sources only\b/i.test(owner)
  const prompt = [
    max ? 'The final answer must contain at most ' + max + ' words.' : '',
    links ? 'Omit links.' : '',
    named ? 'Use source names for attribution. Do not reproduce internal record identifiers.' : '',
    sources
      ? 'Use only supplied observations. Distinguish missing evidence in these notes from facts about the companies.'
      : '',
  ]
    .filter(Boolean)
    .join(' ')
  return {
    prompt: prompt ? '\nOwner requirements for every handoff and final report: ' + prompt : '',
    max,
    links,
    named,
  }
}

export function delegatedIssues(limits: ReturnType<typeof delegatedLimits>, result: string) {
  const issues: string[] = []
  if (limits.max && result.trim().split(/\s+/).length > limits.max)
    issues.push('Owner limit exceeded (' + limits.max + ' words).')
  if (limits.links && /https?:\/\/|www\./i.test(result)) issues.push('Owner excluded links.')
  if (limits.named && /[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}@\d+/i.test(result))
    issues.push('Replace internal references with source names.')
  return issues
}
