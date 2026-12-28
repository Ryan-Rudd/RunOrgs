import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Employee } from '../model'
import { go, open, useOrg } from '../store'
import { computer } from '../runtime/computer'
import { RuntimeModel } from '../people/RuntimeModel'
import { Editor, type Draft } from './Editor'
import { RecordDetail, RecordRow } from './Record'
import { canPrefer, Library } from './Library'
import { stateLabel, taskState } from '../chat/liveTasks'
import { stringList, useLibrary, useRecords } from './data'
import './intelligence.css'

export function Expertise({ employee: e }: { employee: Employee }) {
  const org = useOrg(),
    query = useRecords(),
    library = useLibrary()
  const [select, view] = useState<string>(),
    [draft, write] = useState<Draft>()
  const records = query.data?.records || []
  const current = records.find((r) => r.id === select)
  const relevant = records.filter(
    (r) =>
      (r.scope === 'employee' && r.target === e.id) ||
      (r.scope === 'department' && r.target === e.department) ||
      r.scope === 'company',
  )
  const skills = relevant.filter((r) => r.kind === 'skill' && r.status === 'approved')
  const preferred = library.data?.filter(
    (i) =>
      canPrefer(i.kind) &&
      stringList(e.profile?.intelligencePacks).includes(i.id) &&
      !stringList(org.settings.intelligenceDisabledModules).includes(i.id),
  )
  const history = org.tasks
    .filter(
      (t) =>
        t.employeeId === e.id &&
        t.data?.live === true &&
        ['completed', 'failed', 'needs_review', 'cancelled'].includes(taskState(t)),
    )
    .sort((a, b) => Number(b.data?.updated ?? b.at ?? 0) - Number(a.data?.updated ?? a.at ?? 0))
  const enabled =
    org.settings.employeeDesktop === true && e.profile?.desktopMode !== 'none' && e.permissions?.computer !== false
  const apps = useQuery({
    queryKey: ['expertise-apps', org.id, e.id],
    queryFn: async () => {
      const status = await computer(org.id, e.id, { op: 'status' })
      if (!status.status?.running) return []
      return (
        (await computer(org.id, e.id, { op: 'apps' })).apps
          ?.filter((a) => a.installed !== false && !a.updateAvailable)
          .map((a) => a.name) || []
      )
    },
    enabled,
    retry: false,
    gcTime: 0,
  })
  function show(id?: string) {
    view(id)
    write(undefined)
  }
  if (draft) return <Editor draft={draft} done={(r) => show(r?.id)} cancel={() => show(select)} />
  if (current)
    return (
      <>
        <button className="btn" onClick={() => show()}>
          Back to expertise
        </button>
        <RecordDetail key={current.id} record={current} records={records} select={show} edit={write} />
      </>
    )
  return (
    <div className="stack intel-expertise">
      <div>
        <strong>{e.role}</strong>
        <p className="muted">{[e.profile?.purpose, e.profile?.responsibilities].filter(Boolean).join(' · ')}</p>
      </div>
      {query.error && (
        <p role="alert" className="danger">
          {query.error.message}
        </p>
      )}
      <div>
        <h4>Professional competencies</h4>
        <p>{[...new Set(skills.map((r) => r.skill?.competency))].join(' · ') || 'No approved skills yet.'}</p>
      </div>
      <div className="row intel-wrap">
        <button
          className="btn"
          onClick={() =>
            write({ seed: { kind: 'skill', scope: 'employee', target: e.id, category: 'operations' } })
          }
        >
          Add skill
        </button>
        <button
          className="btn"
          onClick={() => write({ seed: { kind: 'standard', scope: 'employee', target: e.id } })}
        >
          Add quality standard
        </button>
      </div>
      <details className="intel-disclosure">
        <summary>Knowledge packs and playbooks</summary>
        <div className="stack">
          <p>{preferred?.map((i) => i.title).join(' · ') || 'Automatic selection'}</p>
          <Library employee={e} />
        </div>
      </details>
      <details className="intel-disclosure">
        <summary>Skills and quality standards</summary>
        {relevant
          .filter((r) => ['skill', 'standard'].includes(r.kind))
          .map((r) => (
            <RecordRow key={r.id} record={r} select={show} />
          ))}
        {!relevant.some((r) => ['skill', 'standard'].includes(r.kind)) && (
          <p className="muted">No skills or standards assigned.</p>
        )}
      </details>
      <details className="intel-disclosure">
        <summary>Applications, model and permissions</summary>
        <div className="stack">
          <p>
            {!enabled
              ? 'Linux desktop disabled.'
              : apps.data?.length
                ? 'Available applications · ' + apps.data.join(', ')
                : 'Check installed applications while the desktop is running.'}
          </p>
          <RuntimeModel />
          <div className="row intel-wrap">
            <button className="btn" onClick={() => open('employee', e.id, 'Permissions')}>
              Permission boundaries
            </button>
            <button className="btn" onClick={() => open('settings', undefined, 'AI providers')}>
              Model configuration
            </button>
          </div>
        </div>
      </details>
      <details className="intel-disclosure">
        <summary>Historical performance</summary>
        {history.length ? (
          <div className="stack">
            <div className="muted">
              {['completed', 'needs_review', 'failed', 'cancelled']
                .map((state) => stateLabel(state) + ' · ' + history.filter((t) => taskState(t) === state).length)
                .join('   /   ')}
            </div>
            {history.slice(0, 5).map((t) => (
              <button key={t.id} className="pe-line" onClick={() => open('task', t.id)}>
                <span className="grow">{t.title}</span>
                <span className="muted">{stateLabel(taskState(t))}</span>
              </button>
            ))}
            {history.length > 5 && (
              <button className="btn" onClick={() => open('employee', e.id, 'Tasks')}>
                View all tasks
              </button>
            )}
          </div>
        ) : (
          <p className="muted">No past assignments for this employee.</p>
        )}
      </details>
      <h4>Recent improvements</h4>
      {relevant
        .filter(
          (r) => r.status === 'approved' && ['correction', 'skill', 'standard', 'preference'].includes(r.kind),
        )
        .slice(0, 5)
        .map((r) => (
          <RecordRow key={r.id} record={r} select={show} />
        ))}
      {!relevant.some(
        (r) => r.status === 'approved' && ['correction', 'skill', 'standard', 'preference'].includes(r.kind),
      ) && <p className="muted">No approved improvements yet.</p>}
      <button className="btn" onClick={() => go('Intelligence')}>
        Company intelligence
      </button>
    </div>
  )
}
