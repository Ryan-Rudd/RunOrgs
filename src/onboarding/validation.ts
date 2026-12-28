import { z } from 'zod'
import { defaultPolicy } from './policy'

export const profileSchema = z.object({
  name: z.string().trim().min(1, 'Enter your full name.').max(120),
  email: z
    .string()
    .trim()
    .refine((v) => !v || z.email().safeParse(v).success, 'Check your email address.')
    .optional(),
})

export const orgSchema = z.object({
  name: z.string().trim().min(1, 'Enter a company name.').max(140),
  website: z
    .string()
    .trim()
    .refine((value) => {
      if (!value) return true
      try {
        const url = new URL(value.includes('://') ? value : 'https://' + value)
        return (
          ['https:', 'http:'].includes(url.protocol) &&
          !url.username &&
          !url.password &&
          url.hostname.includes('.')
        )
      } catch {
        return false
      }
    }, 'Enter a valid company website, such as example.com.')
    .optional(),
})

const money = z
  .number()
  .min(0)
  .max(1e12)
  .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 0.001)

const limits = z.object({
  aiBudget: money,
  monthlyBudget: money,
  maxTransaction: money,
  maxEmployees: z.number().int().min(1).max(10000),
})

export function policyError(settings: Record<string, unknown>) {
  const result = limits.safeParse({ ...defaultPolicy, ...settings })
  if (!result.success)
    return result.error.issues[0].path[0] === 'maxEmployees'
      ? 'Use a whole number from 1 to 10,000 for concurrent employees.'
      : 'Use non-negative amounts with up to two decimal places.'
  if (settings.spendingEnabled && (!result.data.monthlyBudget || !result.data.maxTransaction)) {
    return 'Set monthly and per-transaction spending limits to enable spending.'
  }
  if (result.data.maxTransaction > result.data.monthlyBudget)
    return 'The transaction limit cannot exceed the monthly business budget.'
  return ''
}
