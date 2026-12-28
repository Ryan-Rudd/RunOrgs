// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Aws } from '../../src/runtime/Aws'
import { blank, flush, useApp } from '../../src/store'
import { downloadBlob } from '../../src/resources/documentIO'

vi.mock('../../src/storage', () => ({ repo: { save: vi.fn() } }))
vi.mock('../../src/resources/documentIO', () => ({ downloadBlob: vi.fn() }))
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const select = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
afterEach(async () => {
  cleanup()
  await flush()
  delete window.desktop
  vi.resetAllMocks()
})

test('AWS checks require an owner action, persist only the selection and invalidate stale results', async () => {
  const runtime = vi.fn(async (_method: string, payload: Record<string, string>) => {
    if (payload.action === 'discover') return { version: '2.23.15', profiles: ['demo-role'], browserCLI: false }
    if (payload.action === 'verify')
      return {
        profile: payload.profile,
        account: '123456789012',
        arn: 'arn:aws:sts::123456789012:assumed-role/Dev/test',
        region: payload.region,
        principal: 'Assumed role',
        verifiedAt: Date.now(),
      }
    throw Error('Unexpected runtime call')
  })
  Object.defineProperty(window, 'desktop', { configurable: true, value: { platform: 'darwin', runtime } })
  useApp.setState({ ws: blank(), loaded: true })
  render(createElement(Aws))
  expect(runtime).not.toHaveBeenCalled()
  click('Find AWS profiles')
  expect(await screen.findByText(/Update CLI for AgentCore/)).toBeDefined()
  select('AWS profile', 'demo-role')
  select('AWS region', 'us-west-2')
  expect(runtime).toHaveBeenCalledTimes(1)
  click('Verify identity with AWS')
  expect(await screen.findByText(/Identity verified/)).toBeDefined()
  expect(runtime).toHaveBeenCalledWith('aws', {
    action: 'verify',
    profile: 'demo-role',
    region: 'us-west-2',
    confirmIdentityCheck: true,
  })
  expect(useApp.getState().ws.prefs).toEqual({})
  click('Confirm account')
  expect(useApp.getState().ws.prefs).toEqual({
    awsWorkspace: expect.any(String),
    awsRegion: 'us-west-2',
    awsProfile: 'demo-role',
  })
  fireEvent.click(screen.getByText('View deployment plan'))
  click('Download template')
  expect(downloadBlob).toHaveBeenCalledWith('RunOrgs-Browser.json', expect.any(Blob))
  expect(runtime).toHaveBeenCalledTimes(2)
  select('AWS region', 'us-east-1')
  expect(screen.queryByText(/Identity verified/)).toBeNull()
  expect(screen.queryByText('View deployment plan')).toBeNull()
  click('Forget selection')
  expect(useApp.getState().ws.prefs).toEqual({ awsWorkspace: expect.any(String) })
})
