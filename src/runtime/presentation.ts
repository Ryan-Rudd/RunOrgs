import type { LiveJob } from './client'

// Protocol and prose share the same ACP stream. Never display a prefix:
// it may be the start of a fenced, malformed or mixed tool call.
export function displayText(text: string, fallback = 'Structured output is available in task details.') {
  const sample = text.replace(/&(?:#123|#x7b|lbrace);/gi, '{')
  if (
    /[{}]|\x60\x60\x60\s*json|"(?:action|employee|instructions|then|recipient|body)"\s*:|<\/?(?:tool_call|function_call)>/i.test(
      sample,
    ) ||
    /\[\s*(?:"|\[|\]|-?\d|true\b|false\b|null\b)/i.test(sample)
  )
    return fallback
  return text
}

export function replyFor(job: LiveJob) {
  if (job.status === 'failed' || job.status === 'cancelled' || job.status === 'blocked' || job.status === 'queued')
    return ''
  if (job.summary) return displayText(job.summary)
  if (job.status !== 'completed') return ''
  return displayText(job.result || '')
}
