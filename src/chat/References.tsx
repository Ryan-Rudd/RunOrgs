import { BookOpen, ClipboardList, File, Monitor } from 'lucide-react'
import { type Conversation, type Org } from '../model'
import { canAttach, canRead } from '../resources/decisions'
import { open, viewComputer } from '../store'
import { participants } from './threads'

// Resolve plain @references against currently available local resources. A
// reference does not add access, copy content or expose a second organization.
export function References({ org, thread, text }: { org: Org; thread: Conversation; text: string }) {
  if (thread.sourceId || thread.relationId || !text.includes('@')) return null
  const recipients = participants(org, thread)
  function mentioned(name: string) {
    const term = '@' + name
    const start = text.indexOf(term)
    return (
      start >= 0 &&
      (start === 0 || /\s/.test(text[start - 1])) &&
      /[\s.,;!?]/.test(text[start + term.length] ?? ' ')
    )
  }
  const links = [
    ...org.knowledge.flatMap((d) =>
      mentioned(d.name) && recipients.every((e) => canRead(d, e))
        ? [{ key: d.id, name: d.name, icon: BookOpen, action: () => open('knowledge', d.id) }]
        : [],
    ),
    ...org.tasks.flatMap((t) =>
      mentioned(t.title)
        ? [{ key: t.id, name: t.title, icon: ClipboardList, action: () => open('task', t.id) }]
        : [],
    ),
    ...org.computers.flatMap((c) =>
      mentioned(c.name) && c.employeeId
        ? [{ key: c.id, name: c.name, icon: Monitor, action: () => viewComputer(c.employeeId!) }]
        : [],
    ),
    ...org.files.flatMap((f) =>
      mentioned(f.name) && canAttach(f, org)
        ? [{ key: f.id, name: f.name, icon: File, action: () => open('file', f.id) }]
        : [],
    ),
  ]
  if (!links.length) return null
  return (
    <div className="ro-chips ro-references">
      {links.map(({ key, name, icon: Icon, action }) => (
        <button key={key} onClick={action} title={name}>
          <Icon />
          <span className="truncate">{name}</span>
        </button>
      ))}
    </div>
  )
}
