// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Tooltip } from 'radix-ui'
import { demo } from '../simulation'
import { edit, switchOrg, useApp } from '../store'
import { MessageBody } from './Markdown'
import { Chat } from './index'

vi.mock('../storage', () => ({
  repo: { save: vi.fn().mockResolvedValue(undefined) },
}))
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
  useApp.setState({ ws: demo(), loaded: true })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderChat() {
  render(
    <Tooltip.Provider>
      <Chat />
    </Tooltip.Provider>,
  )
  return screen.getByRole('textbox', { name: 'Message' })
}

it('preserves drafts across companies and sends once only', () => {
  const entry = renderChat()
  const { orgs } = useApp.getState().ws
  const text = 'Prepare a weekly report'
  fireEvent.change(entry, { target: { value: text } })
  act(() => switchOrg(orgs[1].id))
  expect(screen.queryByDisplayValue(text)).toBeNull()
  act(() => switchOrg(orgs[0].id))
  const restored = screen.getByDisplayValue(text)
  fireEvent.keyDown(restored, { key: 'Enter' })
  fireEvent.keyDown(restored, { key: 'Enter', repeat: true })
  expect(screen.getAllByText(text)).toHaveLength(1)
  expect((restored as HTMLTextAreaElement).value).toEqual('')
})
it('respects reversed Enter preference', () => {
  useApp.setState((s) => ({ ws: { ...s.ws, prefs: { enterToSend: false } } }))
  const entry = renderChat()
  fireEvent.change(entry, { target: { value: 'Summarize the team' } })
  fireEvent.keyDown(entry, { key: 'Enter' })
  expect((entry as HTMLTextAreaElement).value).toBe('Summarize the team')
  fireEvent.keyDown(entry, { key: 'Enter', shiftKey: true })
  expect((entry as HTMLTextAreaElement).value).toBe('')
})
it('collapses a delegation and shows current employee and task state', () => {
  renderChat()
  const toggle = screen.getByRole('button', { name: 'Delegated to 3 agents' })
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  act(() =>
    edit((o) => {
      o.employees[5].paused = true
      o.employees[4].name = 'Sofia Edited'
    }),
  )
  expect(screen.getByText('Paused')).toBeTruthy()
  expect(screen.getByText('Eleanor messaged Sofia Edited')).toBeTruthy()
})
it('does not load remote images or execute HTML in messages', () => {
  const { container } = render(
    <MessageBody
      text={
        '![remote](https://example.com/image)\n\n<script>alert(1)</script>\n\n[unsafe](javascript:alert(1))\n\n## Safe heading'
      }
    />,
  )
  expect(container.querySelector('img,script,a')).toBeNull()
  expect(screen.getByRole('heading').textContent).toBe('Safe heading')
})

it('shows links for local references only while every participant has access', () => {
  const entry = renderChat()
  const doc = useApp.getState().ws.orgs[0].knowledge[0]
  fireEvent.change(entry, { target: { value: 'Check @' + doc.name } })
  fireEvent.keyDown(entry, { key: 'Enter' })
  expect(screen.getByRole('button', { name: doc.name })).toBeTruthy()
  act(() =>
    edit((org) => {
      org.knowledge[0].data = { scope: 'Owner only' }
    }),
  )
  expect(screen.queryByRole('button', { name: doc.name })).toBeNull()
})

it('mounts only one page of a 50,000-message thread', () => {
  const ws = demo()
  const thread = ws.orgs[0].conversations[0]
  const at = Date.now()
  thread.messages = Array.from({ length: 50000 }, (_, i) => ({
    id: 'm' + i,
    text: 'Prospect research update ' + i,
    sender: thread.members[0],
    at: at + i,
  }))
  useApp.setState({ ws })
  renderChat()
  expect(document.querySelectorAll('[data-message]')).toHaveLength(60)
  expect(screen.getByText('Prospect research update 49999')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Load earlier messages' })).toBeTruthy()
})
