// The invitation and session stay in this page's memory. No cookies, URL
// tokens, local storage, external images, analytics or service API calls.
type Thread = {
  id: string
  title: string
  author: string
  text: string
  updated: number
  notes: { name: string; role: string; at: number; body: string; decision: string }[]
}
type Page = { name: string; role: 'reviewer' | 'observer'; expires: number; reports: Thread[] }
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const code = el<HTMLInputElement>('code')
const notify = (s: string) => {
  el('status').textContent = s
}
let session = '',
  checking = false
function reset(reason: string) {
  session = ''
  code.value = ''
  el('welcome').hidden = false
  el('workspace').hidden = true
  el('reports').replaceChildren()
  el('mode').textContent = 'Project review'
  el('identity').textContent = ''
  notify(reason)
}
async function post<T>(url: string, payload: unknown = {}): Promise<T> {
  const key = session
  const response = await fetch(url, {
    method: 'POST',
    body: JSON.stringify(payload),
    mode: 'same-origin',
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(9000),
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
  })
  const result = await response.json()
  if (key !== session) throw Error('Session changed.')
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) reset(result.error)
    throw Error(result.error || 'Unable to open this project.')
  }
  return result
}
const label = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const node = <T extends keyof HTMLElementTagNameMap>(tag: T, text?: string) => {
  const element = document.createElement(tag)
  if (text !== undefined) element.textContent = text
  return element
}
const message = (e: unknown) => (e instanceof Error ? e.message : 'Request failed.')
function showReport(report: Thread, reviewer: boolean) {
  const article = node('article')
  article.dataset.report = report.id
  article.append(
    node('small', 'AI employee · ' + report.author + ' · ' + label(report.updated)),
    node('h2', report.title),
    node('pre', report.text),
  )
  const notes = node('section')
  notes.className = 'thread'
  notes.append(node('h3', 'Project notes (' + report.notes.length + ')'))
  for (const note of report.notes) {
    const item = node('div')
    item.append(
      node(
        'small',
        (note.role === 'owner' ? 'Project owner' : 'Human reviewer · ' + note.name) +
          ' · ' +
          label(note.at) +
          (note.decision === 'comment'
            ? ''
            : ' · ' + (note.decision === 'ready' ? 'Ready for owner' : 'Changes requested')),
      ),
      node('pre', note.body),
    )
    notes.append(item)
  }
  article.append(notes)
  if (reviewer) {
    const form = node('form'),
      decision = node('select'),
      body = node('textarea'),
      button = node('button', 'Post note'),
      status = node('small')
    decision.setAttribute('aria-label', 'Review outcome')
    for (const [id, label] of [
      ['comment', 'Comment'],
      ['ready', 'Ready for owner'],
      ['changes', 'Request changes'],
    ]) {
      const option = node('option', label)
      option.value = id
      decision.append(option)
    }
    body.required = true
    body.maxLength = 2000
    body.placeholder = 'Add a note for this report…'
    body.setAttribute('aria-label', 'Review note')
    body.autocomplete = 'off'
    status.setAttribute('role', 'status')
    form.append(decision, body, button, status)
    let previous = '',
      request = ''
    form.onsubmit = async (event) => {
      event.preventDefault()
      if (button.disabled || !body.value.trim()) return
      button.disabled = true
      const key = JSON.stringify([decision.value, body.value])
      if (previous !== key) {
        previous = key
        request = crypto.randomUUID()
      }
      try {
        await post('/reply', { report: report.id, body: body.value, decision: decision.value, request })
        body.value = ''
        status.textContent = 'Saved. Refresh to see the conversation.'
      } catch (e) {
        status.textContent = message(e)
      } finally {
        button.disabled = false
      }
    }
    article.append(form)
  }
  return article
}
async function refresh() {
  const page = await post<Page>('/read')
  if (!session) return
  el('mode').textContent = page.role === 'reviewer' ? 'Reviewer' : 'Read only'
  el('identity').textContent = page.name + ' · Access expires ' + label(page.expires)
  el('reports').replaceChildren(...page.reports.map((r) => showReport(r, page.role === 'reviewer')))
  el('welcome').hidden = true
  el('workspace').hidden = false
  notify(page.reports.length ? '' : 'No shared reports are currently available.')
}
el<HTMLFormElement>('join').onsubmit = async (e) => {
  e.preventDefault()
  const button = el('join').querySelector('button')!
  if (button.disabled) return
  button.disabled = true
  const value = code.value.trim()
  code.value = ''
  try {
    const login = await post<{ session: string }>('/join', { code: value })
    session = login.session
    await refresh()
  } catch (e) {
    reset(message(e))
  } finally {
    button.disabled = false
  }
}
el('refresh').onclick = () => void refresh().catch((e) => notify(message(e)))
el('leave').onclick = async () => {
  try {
    await post('/logout')
  } catch {
    reset('Access closed here. The owner can revoke the session.')
    return
  }
  reset('Signed out.')
}
async function check() {
  if (!session || checking) return
  checking = true
  const key = session
  try {
    const { reports } = await post<{ reports: string[] }>('/check')
    if (key !== session) return
    for (const item of Array.from(el('reports').querySelectorAll('article'))) {
      if (!reports.includes(item.dataset.report!)) {
        item.remove()
        notify('A report is no longer available. Refresh for the current list.')
      }
    }
  } catch {
    if (key === session) reset('Session closed. Request a new invitation if needed.')
  } finally {
    checking = false
  }
}
window.addEventListener('pagehide', () => reset('Session closed.'))
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void check()
})
window.setInterval(() => void check(), 12000)
export {}
