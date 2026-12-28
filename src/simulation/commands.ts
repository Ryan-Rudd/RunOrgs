import { uid, log, type Employee, type Org, type Workspace, type Message } from '../model'
import { effectivePolicy, relationshipAvailable, shareMessage } from '../operations/policy'
import { assign, classify, requestedCount, syncStatus, teamSummary, titleFor } from './tasks'

const key = (name: string) => name.trim().toLowerCase()
const firstName = (e: Employee) => e.name.trim().split(/\s/)[0]
function namesPerson(text: string, e: Employee) {
  return text
    .toLowerCase()
    .split(/[^\p{L}\d-]+/u)
    .includes(key(firstName(e)))
}

function mentionsOrg(text: string, name: string) {
  const tag = '@' + key(name)
  return text
    .split(/(?:^|\s)@/)
    .slice(1)
    .some((s) => {
      const mention = '@' + s
      return mention.startsWith(tag) && /^(?:$|[\s/!?,:;]|\.(?:\s|$))/.test(mention.slice(tag.length))
    })
}

function prospectCampaign(o: Org, id: string, actor: Employee, text: string, people: Employee[]) {
  const research = people.find((e) => /research|analyst/i.test(e.role)) || actor
  const writer = people.find((e) => /business development|sales|community/i.test(e.role)) || actor
  const reviewer = people.find(
    (e) => /operations|operating officer/i.test(e.role) && e !== research && e !== writer,
  )
  const count = requestedCount(text)
  const launch = (e: Employee, title: string, workflow: string) => {
    const task = assign(o, e.id, title, text, id, e === actor ? undefined : actor.id)
    task.data = { ...task.data, workflow }
    return task
  }
  const researchTask = launch(research, 'Researching prospects', 'research')
  researchTask.total = count
  const drafts = launch(writer, 'Preparing outreach', 'campaign')
  drafts.status = 'Queued'
  drafts.dependencies = [researchTask.id]
  drafts.total = count
  const tasks = [researchTask.id, drafts.id]
  if (reviewer) {
    const criteria = launch(reviewer, 'Reviewing criteria', 'criteria')
    drafts.dependencies.push(criteria.id)
    tasks.push(criteria.id)
  }
  const names = new Set([research, writer, reviewer].filter(Boolean))
  return {
    text:
      (names.size === 1 ? 'I’ll research' : firstName(research) + ' will research') +
      ' ' +
      count +
      ' simulated prospects. ' +
      (reviewer ? firstName(reviewer) + ' will review the criteria. ' : '') +
      (names.size === 1 ? 'I’ll prepare' : firstName(writer) + ' will prepare') +
      ' outreach for your approval. Nothing will be sent.',
    tasks,
  }
}

function replyFor(
  o: Org,
  id: string,
  actor: Employee,
  text: string,
  w?: Workspace,
): Partial<Message> & { text: string } {
  const c = o.conversations.find((c) => c.id === id)!
  const people = o.employees.filter((e) => !e.archived)
  const requested = people.find((e) => namesPerson(text, e))
  const lower = key(text)
  const relation = o.relationships.find((r) => r.id === c.relationId)
  const mentioned = lower.includes('@')
    ? (w?.orgs.filter((t) => t.id !== o.id && mentionsOrg(lower, t.name)) ?? [])
    : []
  if (c.relationId || mentioned.length) {
    if (
      mentioned.length > 1 ||
      (c.relationId && mentioned.length === 1 && relation?.targetId !== mentioned[0].id)
    ) {
      return { text: 'Please address a single company through its approved relationship. Nothing was shared.' }
    }
    if (c.relationId && (!relation || !relationshipAvailable(relation, actor.id))) {
      return { text: 'This relationship doesn’t allow outbound messages. No information was shared.' }
    }
    if (o.paused || actor.paused)
      return { text: 'Resume operations before requesting a shared message. Nothing was shared.' }
    const target = relation?.targetId || mentioned[0]?.id
    const result = target && w ? shareMessage(w, o, target, actor.id, text) : 'blocked'
    if (result === 'pending') {
      o.approvals[0].conversationId = id
      return { text: 'I’ve put the message in Approvals. Only the reviewed text can be shared.' }
    }
    if (result === 'sent')
      return { text: 'Shared the text in the linked simulation. Files and credentials stayed here.' }
    return {
      text: 'No information was shared. Check the direction, employees and channels allowed in Governance → Cross-company access.',
    }
  }
  if (/\b(pause|resume|unpause|restart)\b/.test(lower) && !/\b(create|write|draft)\b/.test(lower)) {
    const paused = /\bpause\b/.test(lower)
    const department = o.departments.find((d) => lower.includes(key(d.name)))
    const group = requested
      ? [requested]
      : department
        ? people.filter((e) => e.department === department.name)
        : /\b(everyone|all|organization|company)\b/.test(lower)
          ? people
          : /team|department/.test(lower)
            ? []
            : [actor]
    if (!group.length)
      return { text: 'I couldn’t match that team. Try a department name or one employee’s first name.' }
    for (const e of group) {
      e.paused = paused
      log(o, (paused ? 'Paused ' : 'Resumed ') + e.name, 'Employee', e.id)
    }
    return {
      text:
        (paused ? 'Paused ' : 'Resumed ') +
        group.map((e) => e.name).join(', ') +
        '.' +
        (o.paused ? ' The organization is still paused.' : ''),
    }
  }
  if (/\b(computer|desktop|screen)\b/.test(lower) && /show|view|open|see/.test(lower)) {
    const e = requested || actor
    const pc = o.computers.find((c) => c.employeeId === e.id && c.status !== 'Terminated')
    if (!pc) return { text: 'No computer is assigned to ' + e.name + '. You can assign one in Computers.' }
    o.computerId = pc.id
    o.panel = true
    return { text: 'Opened ' + e.name + '’s simulated computer, ' + pc.name + '.' }
  }
  if (/team structure|reports to|org chart|organization chart/.test(lower)) {
    return {
      text: people
        .map(
          (e) =>
            '- **' +
            e.name +
            '** · ' +
            e.role +
            ' → ' +
            (people.find((m) => m.id === e.managerId)?.name || 'Owner'),
        )
        .join('\n'),
    }
  }
  if (/summari[sz]e|what.*(?:doing|working)|status update|team status|what.*progress/.test(lower)) {
    return { text: teamSummary(o) }
  }
  if (
    /^(?:please )?(?:focus on|prioriti[sz]e|check for|include|exclude|also check|look for|flag|add a note)\b/.test(
      lower,
    )
  ) {
    const task = o.tasks.find(
      (t) =>
        t.status === 'Working' &&
        (t.employeeId === actor.id || t.conversationId === id) &&
        (t.data?.workflow === 'research' || t.data?.workflow === 'pilot'),
    )
    if (task) {
      const subject = o.employees.find((e) => e.id === task.employeeId)
      const instructions = task.instructions || task.title
      task.data = { ...task.data, originalInstructions: task.data?.originalInstructions ?? instructions }
      task.instructions = instructions + '\n\n' + text
      // This is an amendment, not a restart. Keep completed rows and reviewed drafts intact.
      task.data.executing = task.instructions
      task.data.activity = 'Reviewing updated research criteria…'
      const notes = task.data.criteria
      task.data.criteria = [...(Array.isArray(notes) ? notes : []), text]
      syncStatus(o, task.employeeId)
      log(o, 'Updated research criteria', 'Tasks', task.employeeId, task.id)
      return {
        text:
          'I added that to ' +
          (subject ? firstName(subject) + '’s' : 'the') +
          ' research instructions. The next spreadsheet update will include a Criteria sheet. Existing drafts stay unchanged.',
        tasks: [task.id],
      }
    }
  }
  const kind = classify(text)
  if (
    kind === 'assignment' &&
    !requested &&
    !/assign|delegate|prepare|please |make |build |research|investigate|review|check |analy[sz]e|create /i.test(
      text,
    )
  ) {
    return {
      text: 'I can run local simulations for this team. Try one of these instructions or name an employee and a task. No external service is used.',
      suggestions: ['Prepare a weekly report', 'Create a project plan', 'Summarize what everyone is doing'],
    }
  }

  const preferred: Partial<Record<typeof kind, RegExp[]>> = {
    research: [/research/i, /sales|business development/i],
    expenses: [/financial|finance/i, /operations/i],
    email: [/business development|sales|community/i],
  }
  const match = preferred[kind]
  // In a direct conversation only a manager delegates automatically.
  const candidate =
    requested ||
    (!actor.managerId && match ? match.flatMap((re) => people.filter((e) => re.test(e.role)))[0] : undefined) ||
    actor
  const delegated = candidate.id !== actor.id
  const policy = effectivePolicy(o, actor, 'delegate')
  if (
    kind === 'email' &&
    !actor.paused &&
    !requested &&
    /\b(find|research|identify|locate)\b.*\b(customers?|prospects?|leads?|companies|businesses)\b/is.test(text) &&
    policy.behavior === 'Permitted' &&
    c.autonomy !== 'Advisory'
  ) {
    return prospectCampaign(o, id, actor, text, people)
  }
  if (delegated && actor.paused) return { text: 'Resume ' + actor.name + ' to delegate this assignment.' }
  if (delegated && policy.behavior === 'Blocked') {
    return { text: 'I can’t delegate to ' + candidate.name + '. ' + policy.reason + '.' }
  }
  if (delegated && (policy.behavior === 'Approval required' || c.autonomy === 'Advisory')) {
    const task = assign(o, candidate.id, titleFor(text), text, id, actor.id, true)
    return { text: 'Delegation needs your authorization. I’ve added the request to Approvals.', tasks: [task.id] }
  }
  const task = assign(o, candidate.id, titleFor(text), text, id, delegated ? actor.id : undefined)
  const queued = task.status === 'Queued'
  const response = queued
    ? 'Queued for ' + candidate.name + '. Work will start when the employee and computer are available.'
    : kind === 'briefing'
      ? 'I’ll prepare the first briefing now and repeat it every 24 hours while the app is running.'
      : (delegated ? firstName(candidate) + ' is working on this.' : 'I’ve started the task.') +
        (kind === 'email'
          ? ' The draft will go to Approvals. Nothing will be sent.'
          : kind === 'research'
            ? ' I’ll share a spreadsheet of ' + task.total + ' fictional prospects here.'
            : kind === 'assignment'
              ? ' The simulation will prepare a local work brief for review.'
              : ' I’ll attach the result here.')
  return { text: response, tasks: [task.id] }
}

/** Mutates one workspace transaction. Returns the owner message so the composer can add reply metadata. */
export function send(o: Org, conversationId: string, text: string, files?: string[], w?: Workspace): Message {
  const c = o.conversations.find((t) => t.id === conversationId && !t.archived)
  const actor = c?.members.flatMap((id) => o.employees.filter((e) => e.id === id && !e.archived))[0]
  if (!c || !actor) throw Error('Select a conversation with an active employee.')
  const at = Date.now()
  const attachments = files?.filter((id) => o.files.some((f) => f.id === id && !f.trashed))
  const user: Message = { id: uid(), text: text.trim(), sender: 'owner', at }
  if (attachments?.length) user.files = attachments
  if (!user.text && !user.files) throw Error('Enter a message or attach a file.')
  c.messages.push(user)
  c.unread = false
  const reply = replyFor(o, c.id, actor, user.text, w)
  c.messages.push({ id: uid(), at, sender: actor.id, ...reply })
  return user
}
