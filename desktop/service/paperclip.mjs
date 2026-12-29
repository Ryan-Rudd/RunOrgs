import { createHash } from 'node:crypto'

// RunOrgs owns dispatch. Keep the journal unassigned, even during recovery.
// An upstream assignee can start a second run and trigger disposition repair.
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const DIGEST = /^[a-f0-9]{64}$/
const documentKey = 'runorgs-output'
const sha = value => createHash('sha256').update(value).digest('hex')
const pending = new Map()

function fail(message, code = 'PAPERCLIP_CONFLICT') {
  throw Object.assign(new Error(message), { code })
}

function nonempty(value, limit) {
  return typeof value === 'string' && value.trim() && value.length <= limit
}

// A single, immutable, human-readable snapshot. Indentation keeps untrusted
// document links, embeds and mentions inert in upstream Markdown.
function renderArtifacts(artifacts) {
  if (!Array.isArray(artifacts) || !artifacts.length) {
    fail('Save at least one draft before completing this task.')
  }
  const sections = ['# Saved drafts', 'For review only. Nothing sent.']
  let remaining = 524_288 - sections.join('\n\n').length
  for (const file of artifacts) {
    if (!nonempty(file?.name, 240) || !nonempty(file.content, 500_000) ||
        /[\r\n\0]/.test(file.name) || file.content.includes('\0')) {
      fail('Only named, nonempty text drafts can be recorded in Paperclip.')
    }
    const body = [file.name, '', file.content].join('\n').replace(/\r\n?/g, '\n')
    const section = body.replace(/^/gm, '    ')
    remaining -= section.length + 2
    if (remaining < 0) fail('This draft set exceeds the Paperclip document limit.')
    sections.push(section)
  }
  return sections.join('\n\n')
}

export function paperclipForWorkspace(workspaceId, env = process.env) {
  if (!workspaceId || workspaceId !== env.RUNORGS_PAPERCLIP_WORKSPACE_ID) return null
  return createPaperclipJournal({
    workspaceId,
    baseUrl: env.RUNORGS_PAPERCLIP_URL,
    companyId: env.RUNORGS_PAPERCLIP_COMPANY_ID,
    token: env.RUNORGS_PAPERCLIP_TOKEN,
  })
}

export function createPaperclipJournal({ baseUrl, companyId, workspaceId, token, timeoutMs = 12_000 }) {
  let url
  try { url = new URL(baseUrl) } catch { fail('Set a local Paperclip URL.', 'PAPERCLIP_CONFIG') }
  if (!['http:', 'https:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      !['/', '/api', '/api/'].includes(url.pathname) ||
      url.username || url.password || url.search || url.hash ||
      !UUID.test(companyId) || !UUID.test(workspaceId) ||
      !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000 ||
      (token && (typeof token !== 'string' || /[\r\n]/.test(token)))) {
    fail('Check the local Paperclip URL, workspace and company IDs.', 'PAPERCLIP_CONFIG')
  }
  const root = url.origin + '/api'
  const issues = '/companies/' + companyId + '/issues'

  // Serialize same-attempt writes within the single trusted service. A timeout
  // never causes an automatic second dispatch. The next call reads state first.
  async function transact({ id, signal }, operation) {
    if (!nonempty(id, 256)) fail('Choose a saved assignment before using Paperclip.')
    const key = sha(JSON.stringify([workspaceId, id]))
    const lock = [root, companyId, key].join('/')
    const previous = pending.get(lock)
    const deadline = AbortSignal.timeout(timeoutMs)
    const bounded = signal ? AbortSignal.any([signal, deadline]) : deadline
    const work = (async () => {
      if (previous) await previous.catch(() => {})
      bounded.throwIfAborted()
      const request = async (path, method = 'GET', data, allowMissing = false) => {
        bounded.throwIfAborted()
        let response
        try {
          response = await fetch(root + path, {
            method, redirect: 'error', signal: bounded,
            headers: {
              accept: 'application/json',
              ...(token ? { authorization: 'Bearer ' + token } : {}),
              ...(data && { 'content-type': 'application/json' }),
            },
            ...(data && { body: JSON.stringify(data) }),
          })
        } catch {
          bounded.throwIfAborted()
          fail('Cannot reach the local Paperclip board. Reconnect and check the task.', 'PAPERCLIP_UNAVAILABLE')
        }
        if (!response.ok) {
          await response.body?.cancel()
          if (response.status === 404 && allowMissing) return null
          if ([401, 403].includes(response.status)) fail('Reconnect Paperclip with board access.', 'PAPERCLIP_DENIED')
          fail('Paperclip could not confirm this change (HTTP ' + response.status + '). Check the task before retrying.', 'PAPERCLIP_HTTP')
        }
        try { return await response.json() } catch {
          bounded.throwIfAborted()
          fail('Paperclip returned an unreadable receipt. Check the task before retrying.')
        }
      }
      const check = (issue, issueId) => {
        if (!issue || !UUID.test(issue.id) || (issueId && issue.id !== issueId) ||
            issue.companyId !== companyId || issue.kvLabels?.runorgs !== key ||
            issue.assigneeAgentId || issue.assigneeUserId ||
            !['backlog', 'done', 'cancelled'].includes(issue.status)) {
          fail('This Paperclip task has changed owners or no longer matches this assignment.')
        }
        return issue
      }
      const read = async issueId => {
        if (!UUID.test(issueId)) fail('A valid Paperclip task ID is required.')
        return check(await request('/issues/' + issueId), issueId)
      }
      const lookup = async () => {
        const matches = await request(issues + '?kvLabel=runorgs%3D' + key + '&limit=2')
        if (!Array.isArray(matches) || matches.length > 1) fail('Check for duplicate Paperclip tasks before resuming.')
        return matches.length ? read(matches[0].id) : null
      }
      const document = issue => '/issues/' + issue.id + '/documents/' + documentKey
      const receipt = async (issue, expected) => {
        const result = { issueId: issue.id, identifier: issue.identifier, status: issue.status }
        if (issue.status === 'done') {
          const saved = await request(document(issue), 'GET', undefined, true)
          const digest = issue.kvLabels.runorgs_digest
          if (!DIGEST.test(digest) || typeof saved?.body !== 'string' || !saved.body.trim() ||
              sha(saved.body) !== digest || (expected && expected !== saved.body)) {
            fail('The saved Paperclip draft is missing or changed. Compare it with the local draft.')
          }
          result.digest = digest
          result.documentKey = documentKey
        }
        return result
      }
      return operation({ request, key, lookup, read, check, document, receipt })
    })()
    pending.set(lock, work)
    const release = () => { if (pending.get(lock) === work) pending.delete(lock) }
    work.then(release, release)
    if (!previous) return work

    // A cancelled waiter must return immediately but leave its place in the
    // chain until the preceding write settles. No later call can jump the lock.
    bounded.throwIfAborted()
    const { promise, reject } = Promise.withResolvers()
    const cancel = () => reject(bounded.reason)
    bounded.addEventListener('abort', cancel, { once: true })
    try { return await Promise.race([work, promise]) } finally {
      bounded.removeEventListener('abort', cancel)
    }
  }

  return {
    start(input) {
      return transact(input, async ({ request, key, lookup, check, receipt }) => {
        const { title, employee } = input
        if (!nonempty(title, 10_000) || !nonempty(employee?.name, 256)) fail('Set the task title and employee first.')
        const intent = sha(JSON.stringify([title, employee.id ?? employee.name]))
        const previous = await lookup()
        const issue = previous || check(await request(issues, 'POST', {
          title: title.replace(/[\r\n]+/g, ' ').trim().slice(0, 200),
          description: 'RunOrgs employee · ' + employee.name.replace(/[\r\n@]/g, ' ') +
            '\n\nRunOrgs controls this assignment. Leave it unassigned here.',
          status: 'backlog', scope: 'board', idempotencyKey: 'runorgs-' + key, allowDuplicate: true,
          kvLabels: { runorgs: key, runorgs_intent: intent },
        }))
        if (issue.kvLabels.runorgs_intent !== intent) fail('A different request already uses this attempt ID.')
        return receipt(issue)
      })
    },
    recover(input) {
      return transact(input, async ({ lookup, receipt }) => {
        const issue = await lookup()
        return issue ? receipt(issue) : null
      })
    },
    finish(input) {
      return transact(input, async ({ request, read, document, receipt }) => {
        const body = renderArtifacts(input.artifacts)
        const issue = await read(input.issueId)
        if (issue.status === 'done') return receipt(issue, body)
        if (issue.status !== 'backlog') fail('The Paperclip task was cancelled. Keep the draft locally.')
        const path = document(issue)
        let saved = await request(path, 'GET', undefined, true)
        if (!saved) {
          await request(path, 'PUT', { title: 'Saved drafts', format: 'markdown', body })
          saved = await request(path)
        }
        if (saved?.body !== body) fail('The Paperclip draft differs from the saved version. Review the local copy.')
        const latest = await read(issue.id)
        if (latest.status === 'done') return receipt(latest, body)
        if (latest.status !== 'backlog') fail('The Paperclip task was cancelled during review.')
        await request('/issues/' + issue.id, 'PATCH', { status: 'done', kvLabels: { runorgs_digest: sha(body) } })
        const final = await read(issue.id)
        if (final.status !== 'done') fail('Paperclip has not confirmed completion. Check the saved draft.')
        return receipt(final, body)
      })
    },
    stop(input) {
      return transact(input, async ({ request, read, lookup, receipt }) => {
        const issue = input.issueId ? await read(input.issueId) : await lookup()
        if (!issue) return null
        if (issue.status !== 'backlog') return receipt(issue)
        await request('/issues/' + issue.id, 'PATCH', { status: 'cancelled' })
        const final = await read(issue.id)
        if (final.status !== 'cancelled') fail('Paperclip has not confirmed cancellation. Refresh the task.')
        return receipt(final)
      })
    },
  }
}
