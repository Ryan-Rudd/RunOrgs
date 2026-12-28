// First-line guard for common paste mistakes. A standalone password cannot be
// reliably distinguished from prose. Never use this heuristic to authorize input.
export const privateEntryMessage =
  'Keep credentials out of chat. Ask the employee to open the sign-in page, then use Private input or a Vault login.'

export function containsCredentials(value: string) {
  const text = value.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '')
  if (
    /\b(?:pass(?:word|code|wd)|pwd|api[ _-]?key|access[ _-]?token|client[ _-]?secret|one[- ]time code|verification code|otp)\s*["']?\s*(?:[:=]|\bis\b)\s*["']?\S/i.test(
      text,
    ) ||
    /\b(?:otp|verification code|passcode|2fa code|mfa code)\s+\d{4,10}\b/i.test(text) ||
    /\b(?:sk-|gh[pousr]_|github_pat_|xox[bpa]-)[\w-]{12,}|\bbearer\s+[\w.-]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i.test(
      text,
    ) ||
    /https?:\/\/[^\s/:@]+:[^\s/@]+@/i.test(text)
  )
    return true
  if (!/\b(?:log|sign)[ -]?in(?:to)?\b|\b(?:credentials?|username)\b/i.test(text)) return false
  return (
    /\b(?:using|with|credentials?|username)\s*[:=]?\s+(?!my\b|your\b|the\b|a\b|saved\b)\S{2,320}\s*(?:\band\b|[,;]|\r?\n|\bpassword\b)\s*(?!then\b|check\b|show\b|read\b|tell\b|open\b|click\b|leave\b|wait\b)\S{3,}/i.test(
      text,
    ) ||
    /\b(?:password|passcode|pwd)\s+(?!field\b|reset\b|manager\b|page\b|and\b|for\b|to\b|from\b)\S{3,}/i.test(text)
  )
}

export function guardChat(text: string) {
  if (containsCredentials(text)) throw Error(privateEntryMessage)
}
