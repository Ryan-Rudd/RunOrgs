import { levels, uid, type Conversation, type Employee, type Level, type Org } from '../model'

export function participants(org: Org, conversation: Conversation) {
  return conversation.members.flatMap((id) => org.employees.find((e) => e.id === id) ?? [])
}
export function threadName(org: Org, conversation: Conversation) {
  return (
    conversation.title ||
    participants(org, conversation)
      .map((e) => e.name)
      .join(', ') ||
    'Conversation'
  )
}

export function autonomyCap(org: Org, members: Employee[]): Level {
  return (
    levels[
      Math.min(levels.indexOf(org.autonomy), ...members.map((m) => levels.indexOf(m.autonomy ?? org.autonomy)))
    ] ?? 'Advisory'
  )
}

export function effectiveAutonomy(org: Org, conversation: Conversation): Level {
  const cap = autonomyCap(org, participants(org, conversation))
  return conversation.autonomy && levels.indexOf(conversation.autonomy) <= levels.indexOf(cap)
    ? conversation.autonomy
    : cap
}
export function orderedHistory(conversations: Conversation[]) {
  return [...conversations].sort(
    (a, b) =>
      Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
      (b.messages.at(-1)?.at || 0) - (a.messages.at(-1)?.at || 0),
  )
}
export function selectThread(org: Org, conversation: Conversation) {
  org.page = 'Chat'
  org.chatId = conversation.id
  org.lastEmployeeId = conversation.members[0]
  conversation.unread = false
}
export function createThread(org: Org, members: string[], title = '', relationId?: string) {
  const live = new Set(org.employees.filter((e) => !e.archived).map((e) => e.id))
  const recipients = Array.from(new Set(members.filter((id) => live.has(id))))
  if (!recipients.length) throw new Error('Select at least one active employee.')
  const newThread: Conversation = {
    id: uid(),
    members: recipients,
    messages: [],
    title: title.trim() || undefined,
    relationId,
    category: relationId ? 'Cross-company messages' : 'Employee messages',
  }
  org.conversations.unshift(newThread)
  selectThread(org, newThread)
  return newThread
}
export function removeThread(org: Org, id: string) {
  org.conversations = org.conversations.filter((c) => c.id !== id)
  for (const task of org.tasks) if (task.conversationId === id) delete task.conversationId
  for (const request of org.approvals) if (request.conversationId === id) delete request.conversationId
  if (org.chatId !== id) return
  const remaining = orderedHistory(org.conversations.filter((c) => !c.archived))
  const next = remaining.find((c) => c.members.includes(org.lastEmployeeId ?? '')) ?? remaining[0]
  if (next) selectThread(org, next)
  else {
    org.chatId = undefined
    org.lastEmployeeId = undefined
  }
}
