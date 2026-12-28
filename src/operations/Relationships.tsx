import { useState } from 'react'
import { ArrowRight, ChevronRight, Link2, Link2Off, Plus } from 'lucide-react'
import { type Relationship, type Options, uid, log } from '../model'
import { useApp, useOrg, edit, toast, confirmAction, open } from '../store'
import { Dialog, OrgIcon } from '../ui'
import { DateField, dayKey, Empty, Select, Toggle } from './controls'
import { usesHermes } from './execution'
import { relationshipAvailable } from './policy'

export function Relationships() {
  const o = useOrg()
  const orgs = useApp((s) => s.ws.orgs)
  const others = orgs.filter((org) => !usesHermes(org) && org.id !== o.id)
  const [draft, setDraft] = useState<Relationship>()
  const linked = o.relationships.filter((rel) => !rel.revoked && others.some((t) => t.id === rel.targetId))
  const incoming = others.flatMap((org) =>
    org.relationships.filter((r) => r.targetId === o.id && !r.revoked).map((r) => ({ org, r })),
  )
  function revoke(r: Relationship) {
    const employees = o.employees
      .filter((e) => r.employees.includes(e.id))
      .map((e) => e.name)
      .join(', ')
    const pending = o.approvals.filter((a) => a.status === 'Pending' && a.data?.relationId === r.id)
    confirmAction(
      'Revoke ' + r.name + '?',
      employees +
        ' will lose access. Pending requests (' +
        pending.length +
        ') will expire. Previously shared messages stay in both companies.',
      () => {
        edit((org) => {
          const rel = org.relationships.find((rel) => rel.id === r.id)
          if (!rel) return
          rel.revoked = true
          log(org, 'Revoked ' + rel.name, 'Relationships', undefined, r.id)
        })
        toast('Relationship revoked.')
      },
    )
  }
  return (
    <>
      <div className="ops-head">
        <h2>Cross-company access</h2>
        {others.length > 0 && (
          <button
            className="btn"
            onClick={() =>
              setDraft({
                id: uid(),
                targetId: others[0].id,
                name: '',
                employees: [],
                data: { channels: ['Messages'], approval: true, files: [], financial: false, tasks: '' },
              })
            }
          >
            <Plus />
            New relationship
          </button>
        )}
      </div>
      <p className="muted">
        Each relationship is one-way. Only reviewed messages can travel between companies in supervised mode.
        Credentials, files, memory and budgets stay private.
      </p>
      {linked.length ? (
        <div className="ops-list">
          {linked.map((r) => {
            const target = others.find((org) => org.id === r.targetId)
            return (
              <div className="ops-mail" key={r.id}>
                <button className="ops-entry" onClick={() => setDraft(r)}>
                  {target && <OrgIcon org={target} size={24} />}
                  <span className="grow ops-lines">
                    <strong>{r.name}</strong>
                    <small className="row">
                      {o.name} <ArrowRight size={12} />
                      {target?.name ?? 'Unavailable'}
                    </small>
                    <small>
                      {r.employees.length} authorized ·{' '}
                      {!target
                        ? 'Unavailable'
                        : relationshipAvailable(r)
                          ? 'Active'
                          : r.expires && r.expires <= Date.now()
                            ? 'Expired'
                            : 'Messaging disabled'}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
                <button className="btn danger" onClick={() => revoke(r)}>
                  <Link2Off />
                  Revoke
                </button>
              </div>
            )
          })}
        </div>
      ) : (
        <Empty
          title="No outbound relationships"
          help={
            others.length
              ? 'Add a relationship to allow text requests.'
              : 'Another company is needed to exchange messages.'
          }
          icon={<Link2 />}
        >
          {!others.length && (
            <button className="btn" onClick={() => open('create')}>
              Create organization
            </button>
          )}
        </Empty>
      )}
      {!!incoming.length && (
        <section className="ops-section">
          <h3>Incoming requests</h3>
          {incoming.map(({ org, r }) => (
            <div className="ops-lines" key={r.id}>
              <strong>{r.name}</strong>
              <small>
                From {org.name} · {relationshipAvailable(r) ? 'Active' : 'Inactive'}
              </small>
            </div>
          ))}
        </section>
      )}
      {draft && <RelationEditor initial={draft} onClose={() => setDraft(undefined)} />}
    </>
  )
}

function RelationEditor({ initial, onClose }: { initial: Relationship; onClose: () => void }) {
  const o = useOrg()
  const others = useApp((s) => s.ws.orgs).filter((org) => !usesHermes(org) && org.id !== o.id)
  const [r, set] = useState(initial)
  const d = r.data ?? {}
  const patch = (delta: Options) => set({ ...r, data: { ...d, ...delta } })
  const exists = o.relationships.some((rel) => rel.id === initial.id)
  const people = o.employees.filter((e) => !e.archived)
  const conflict = o.relationships.find(
    (rel) =>
      rel.id !== r.id &&
      rel.targetId === r.targetId &&
      !rel.revoked &&
      rel.employees.some((id) => r.employees.includes(id)),
  )
  const valid =
    r.name.trim() &&
    r.employees.some((id) => people.some((e) => e.id === id)) &&
    others.some((org) => org.id === r.targetId) &&
    !conflict
  return (
    <Dialog title={exists ? 'Edit relationship' : 'New relationship'} width={610} onClose={onClose}>
      <form
        className="ops ops-form"
        onSubmit={(ev) => {
          ev.preventDefault()
          if (!valid) return
          edit((org) => {
            const index = org.relationships.findIndex((rel) => rel.id === r.id)
            const saved = {
              ...r,
              name: r.name.trim(),
              employees: r.employees.filter((id) => people.some((e) => e.id === id)),
            }
            if (index < 0) org.relationships.push(saved)
            else org.relationships[index] = saved
            log(org, (index < 0 ? 'Created ' : 'Updated ') + r.name, 'Relationships', undefined, r.id)
          })
          onClose()
          toast('Relationship saved.')
        }}
      >
        <label className="ops-field">
          Relationship name
          <input required value={r.name} onChange={(ev) => set({ ...r, name: ev.target.value })} />
        </label>
        <div className="ops-columns">
          <label className="ops-field">
            Source
            <input readOnly value={o.name} />
          </label>
          {exists ? (
            <label className="ops-field">
              Destination
              <input readOnly value={others.find((org) => org.id === r.targetId)?.name ?? 'Unavailable'} />
            </label>
          ) : (
            <Select
              label="Destination"
              items={others.map((org) => [org.id, org.name])}
              value={r.targetId}
              onChange={(targetId) => set({ ...r, targetId })}
            />
          )}
        </div>
        <fieldset>
          <legend>Authorized employees</legend>
          <div className="ops-checks">
            {people.map((e) => (
              <label key={e.id}>
                <input
                  type="checkbox"
                  checked={r.employees.includes(e.id)}
                  onChange={(ev) =>
                    set({
                      ...r,
                      employees: ev.target.checked
                        ? [...r.employees, e.id]
                        : r.employees.filter((id) => id !== e.id),
                    })
                  }
                />
                {e.name}
              </label>
            ))}
          </div>
        </fieldset>
        {conflict && (
          <p role="alert" className="ops-amber">
            An employee is already authorized under “{conflict.name}”. Remove the overlapping grant first.
          </p>
        )}
        <div className="ops-columns">
          <Select
            label="Communication channels"
            value={String(d.channels ?? 'Messages')}
            items={['Messages', 'None']}
            onChange={(channel) => patch({ channels: channel === 'None' ? ['None'] : [channel] })}
          />
          <DateField
            label="Expires at end of day"
            value={r.expires ? dayKey(r.expires) : ''}
            min={dayKey()}
            onChange={(day) => set({ ...r, expires: day ? +new Date(day + 'T23:59:59') : undefined })}
          />
          <label className="ops-field">
            Permitted tasks
            <input value={String(d.tasks ?? '')} onChange={(ev) => patch({ tasks: ev.target.value })} />
          </label>
          <label className="ops-field">
            Allowed file categories
            <input
              placeholder="None"
              value={Array.isArray(d.files) ? d.files.join(',') : ''}
              onChange={(ev) => patch({ files: ev.target.value.split(',') })}
            />
          </label>
        </div>
        <Toggle
          label="Require owner approval"
          checked={d.approval !== false}
          help="Company and employee rules still apply."
          onChange={(approval) => patch({ approval })}
        />
        <Toggle
          label="Allow financial proposals"
          checked={!!d.financial}
          help="File and payment permissions are configuration only. This simulation transfers text only."
          onChange={(financial) => patch({ financial })}
        />
        <div className="ops-buttons">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={!valid}>
            Save relationship
          </button>
        </div>
      </form>
    </Dialog>
  )
}
