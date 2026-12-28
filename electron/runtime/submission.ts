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
