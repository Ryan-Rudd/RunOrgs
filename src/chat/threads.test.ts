import { describe, expect, it } from 'vitest'
import { newOrg, type Org } from '../model'
import { createThread, effectiveAutonomy, orderedHistory, removeThread } from './threads'

function team(): Org {
  const org = newOrg('Local')
  org.employees.push(
    { id: 'a', name: 'Eleanor', role: 'CEO', status: 'Working' },
    { id: 'b', name: 'James', role: 'Research', status: 'Working', autonomy: 'Advisory' },
    { id: 'c', name: 'Sofia', role: 'Sales', status: 'Offline', archived: true },
  )
  return org
}

describe('Conversations', () => {
  it('opens a local group without duplicate, archived or foreign employees', () => {
    const org = team()
    const thread = createThread(org, ['a', 'a', 'c', 'foreign', 'b'], '  Research  ')
    expect(thread.members).toEqual(['a', 'b'])
    expect(thread.title).toBe('Research')
    expect(org.chatId).toBe(thread.id)
    expect(org.lastEmployeeId).toBe('a')
    expect(() => createThread(org, ['foreign'])).toThrow('Select')
  })
  it('limits a thread by both company and every participant', () => {
    const org = team()
    const solo = createThread(org, ['a'])
    const group = createThread(org, ['a', 'b'])
    solo.autonomy = group.autonomy = 'Autonomous'
    expect(effectiveAutonomy(org, solo)).toBe('Supervised')
    expect(effectiveAutonomy(org, group)).toBe('Advisory')
    org.autonomy = 'Advisory'
    expect(effectiveAutonomy(org, solo)).toBe('Advisory')
  })
  it('prioritizes pinned threads and preserves independent drafts on deletion', () => {
    const org = team()
    const first = createThread(org, ['a'])
    first.pinned = true
    first.draft = 'Unsaved response'
    const second = createThread(org, ['a'])
    second.messages.push({ id: 'm', at: 123, sender: 'a', text: 'Hello' })
    org.tasks.push({ id: 't', title: 'Write', employeeId: 'a', status: 'Working', conversationId: second.id })
    expect(orderedHistory(org.conversations)[0].id).toBe(first.id)
    removeThread(org, second.id)
    expect(org.chatId).toBe(first.id)
    expect(org.conversations[0].draft).toBe(first.draft)
    expect(org.tasks[0].conversationId).toBeUndefined()
    expect(org.tasks[0].status).toBe('Working')
  })
})
