import { expect, it } from 'vitest'
import { guardChat, privateEntryMessage } from './chatPrivacy'

it.each([
  'Please log into demo for me using account-fixture and throwaway-value',
  'Sign in with test@example.invalid, fixture-user-secret',
  'password: synthetic',
  '{"username":"demo","password":"fixture"}',
  'username fixture password test-fixture',
  'verification code 123456',
  'https://fixture:example@example.invalid',
  'Bearer test123456789012345',
  'API key = test123456789012345',
  'sk-fake-fixture-1111',
])('rejects credential-like owner requests without repeating their content (%#)', (value) => {
  expect(() => guardChat(value)).toThrow(privateEntryMessage)
})
it.each([
  'Please open the sign-in page. Then wait for me.',
  'Open https://example.org/ for my private sign-in test.',
  'Sign in using my saved password and check orders.',
  'Sign in with the saved Vault login and watch for changes.',
  'Use my password manager for sign-in.',
  'Review the password reset page.',
  'Write a guide that compares API keys and OAuth.',
])('allows safe instructions about authentication (%#)', (value) => expect(() => guardChat(value)).not.toThrow())
