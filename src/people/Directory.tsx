import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Ellipsis,
  MessageSquare,
  Monitor,
  Pause,
  Pencil,
  Play,
  Plus,
  UserRound,
  Users,
} from 'lucide-react'
import { levels, log, status, uid, type Employee, type Item } from '../model'
import { edit, message, open, pauseEmployee, toast, useApp, useOrg, viewComputer } from '../store'
import { Avatar, Dialog, Menu, PageView, type MenuItem } from '../ui'
import {
  active,
  Choices,
  computer,
  currentTask,
  departments,
  Find,
  Identity,
  list,
  OwnerPicker,
  personName,
  Tabs,
  unique,
} from './common'
import { Hierarchy } from './Chart'

function actions(e: Employee): MenuItem[] {
  return [
    { label: 'View profile', icon: UserRound, onSelect: () => open('employee', e.id) },
    { label: 'Message', icon: MessageSquare, onSelect: () => message(e.id) },
    { label: 'View computer', icon: Monitor, onSelect: () => viewComputer(e.id) },
    { label: 'Assign task', icon: Plus, onSelect: () => open('assign', e.id) },
    { label: e.paused ? 'Resume' : 'Pause', icon: e.paused ? Play : Pause, onSelect: () => pauseEmployee(e.id) },
    'separator',
    { label: 'Edit employee', icon: Pencil, onSelect: () => open('employee', e.id, 'Settings') },
    { label: 'Change manager', onSelect: () => open('employee', e.id, 'Manager') },
    { label: 'Manage permissions', onSelect: () => open('employee', e.id, 'Permissions') },
    { label: 'Archive employee', danger: true, onSelect: () => open('employee', e.id, 'Archive') },
  ]
}

export function OrgChart() {
  const org = useOrg()
  const owner = useApp((s) => s.ws.owner)
  return (
    <Hierarchy
      people={org.employees}
      owner={
        <div className="pe-node-head">
          <Avatar person={owner} />
          <div className="grow pe-person">
            <span className="truncate">{owner.name}</span>
            <small>Owner</small>
          </div>
        </div>
      }
      renderEmployee={(p) => (
        <>
          <button className="pe-node-head" onClick={() => open('employee', p.id)}>
            <Identity person={p} org={org} size={30} />
          </button>
          <div className="pe-node-info">
            <span className="grow">{status(org, p)}</span>
            <button
              title="Change manager"
              aria-label={'Change manager for ' + p.name}
              onClick={() => open('employee', p.id, 'Manager')}
            >
              <Pencil size={13} />
            </button>
          </div>
        </>
      )}
    />
  )
}

const columns = ['Employee', 'Department', 'Reports to', 'Status', 'Current assignment', 'Computer', 'Autonomy']

function Directory() {
  const org = useOrg()
  const [search, find] = useState('')
  const [department, filter] = useState('')
  const [state, choose] = useState('')
  const [sort, setSort] = useState({ column: -1, direction: 1 })
  const archived = state === 'Archived'
  const rows = org.employees
    .filter(
      (e) =>
        !!e.archived === archived &&
        !e.profile?.removed &&
        (!department || e.department === department) &&
        (archived || !state || status(org, e) === state),
    )
    .map((e) => {
      const task = currentTask(org, e.id)
      const autonomy = levels[Math.min(levels.indexOf(org.autonomy), levels.indexOf(e.autonomy || org.autonomy))]
      return {
        e,
        task,
        fields: [
          e.name,
          e.department || '—',
          personName(org, e.managerId),
          archived ? 'Archived' : status(org, e),
          task?.title || '—',
          computer(org, e.id)?.name || '—',
          autonomy,
        ],
      }
    })
    .filter((row) => [...row.fields, row.e.role].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  if (sort.column !== -1)
    rows.sort((a, b) => sort.direction * a.fields[sort.column].localeCompare(b.fields[sort.column]))

  function restore(id: string) {
    edit((o) => {
      const e = o.employees.find((p) => p.id === id)
      if (!e) return
      e.archived = false
      e.paused = true
      if (!o.employees.some((p) => p.id === e.managerId && !p.archived)) e.managerId = ''
      e.profile = { ...e.profile, computer: 'None' }
      log(o, 'Restored ' + e.name, 'Employee', id)
    })
    choose('')
    toast('Restored in paused mode. Review permissions before resuming.')
  }

  return (
    <>
      <div className="pe-filters">
        <Find value={search} set={find} placeholder="Search employees" />
        <select aria-label="Filter by department" value={department} onChange={(e) => filter(e.target.value)}>
          <option value="">All departments</option>
          {departments(org).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select aria-label="Filter by status" value={state} onChange={(e) => choose(e.target.value)}>
          <option value="">All statuses</option>
          {unique([...active(org).map((p) => status(org, p)), 'Archived', state]).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      {!rows.length ? (
        <div className="empty">
          <Users />
          {active(org).length === 0 && !archived ? (
            <>
              Your organization has no employees yet.
              <button className="btn" onClick={() => open('appoint')}>
                Appoint employee
              </button>
            </>
          ) : (
            <>
              No matching employees.
              <button
                className="btn"
                onClick={() => {
                  find('')
                  choose('')
                  filter('')
                }}
              >
                Clear filters
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="pe-directory">
          <table>
            <colgroup>
              {[21, 12, 13, 11, 16, 12, 11, 4].map((size, i) => (
                <col key={i} style={{ width: size + '%' }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {columns.map((column, i) => (
                  <th
                    key={column}
                    scope="col"
                    aria-sort={sort.column === i ? (sort.direction === 1 ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      onClick={() => setSort({ column: i, direction: sort.column === i ? -sort.direction : 1 })}
                    >
                      <span className="truncate">{column}</span>
                      {sort.column === i &&
                        (sort.direction === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                    </button>
                  </th>
                ))}
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ e, fields, task }) => {
                const row = (
                  <tr key={e.id}>
                    <td>
                      {archived ? (
                        <Identity person={e} org={org} />
                      ) : (
                        <button className="pe-cell" onClick={() => open('employee', e.id)}>
                          <Identity person={e} org={org} />
                        </button>
                      )}
                    </td>
                    {fields.slice(1).map((value, i) => (
                      <td key={i} title={value}>
                        {i === 3 && task && !archived ? (
                          <button className="pe-cell" onClick={() => open('task', task.id)}>
                            <span className="truncate">{value}</span>
                          </button>
                        ) : i === 4 && value !== '—' && !archived ? (
                          <button className="pe-cell" onClick={() => viewComputer(e.id)}>
                            <span className="truncate">{value}</span>
                          </button>
                        ) : archived && i === 5 ? (
                          <button className="btn" onClick={() => restore(e.id)}>
                            Restore
                          </button>
                        ) : (
                          value
                        )}
                      </td>
                    ))}
                    <td>
                      {!archived && (
                        <Menu
                          trigger={
                            <button className="ro-icon" aria-label={'Actions for ' + e.name}>
                              <Ellipsis />
                            </button>
                          }
                          items={actions(e)}
                        />
                      )}
                    </td>
                  </tr>
                )
                return archived ? row : <Menu key={e.id} context trigger={row} items={actions(e)} />
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function DepartmentEditor({ item, dismiss }: { item: Item; dismiss: () => void }) {
  const org = useOrg()
  const [draft, change] = useState<Item>(item)
  const [members, set] = useState(() =>
    active(org)
      .filter((p) => p.department === item.name)
      .map((p) => p.id),
  )
  const data = draft.data ?? {}
  const existing = !!item.name
  const duplicate = departments(org).some(
    (name) => name !== item.name && name.toLowerCase() === draft.name.trim().toLowerCase(),
  )
  const transfers = active(org).filter((p) => p.department && p.department !== item.name && members.includes(p.id))
  return (
    <Dialog title={existing ? 'Department settings' : 'Create department'} onClose={dismiss}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault()
          if (duplicate || !draft.name.trim()) return
          edit((o) => {
            const final = { ...draft, name: draft.name.trim(), at: Date.now() }
            o.departments = [...o.departments.filter((d) => d.id !== item.id), final]
            const root = o.files.find((f) => !f.parentId && f.name === 'Departments' && f.type === 'folder')
            if (root) {
              const folder = o.files.find(
                (f) => f.parentId === root.id && f.name === item.name && f.type === 'folder',
              )
              if (folder) folder.name = final.name
              else o.files.push({ id: uid(), name: final.name, type: 'folder', parentId: root.id, at: Date.now() })
            }
            for (const person of o.employees) {
              if (members.includes(person.id)) person.department = final.name
              else if (existing && person.department === item.name) person.department = ''
            }
            if (existing && final.name !== item.name) {
              for (const rule of o.policies)
                if (rule.data?.scope === 'd:' + item.name) rule.data.scope = 'd:' + final.name
              for (const resource of [...o.files, ...o.knowledge, ...o.integrations]) {
                if (resource.data?.department === item.name) resource.data.department = final.name
                if (Array.isArray(resource.data?.departments))
                  resource.data.departments = resource.data.departments.map((d) =>
                    d === item.name ? final.name : d,
                  )
              }
            }
            log(o, (existing ? 'Updated ' : 'Created ') + final.name, 'Department')
          })
          dismiss()
          toast(existing ? 'Department updated.' : 'Department created.')
        }}
      >
        <label className="field">
          Name
          <input required value={draft.name} onChange={(e) => change({ ...draft, name: e.target.value })} />
        </label>
        {duplicate && (
          <span role="alert" className="danger">
            A department already has this name.
          </span>
        )}
        <div className="pe-pair">
          <OwnerPicker
            label="Manager"
            org={org}
            value={draft.employeeId}
            set={(employeeId) => change({ ...draft, employeeId })}
          />
          <label className="field">
            Monthly budget ({org.currency || 'USD'})
            <input
              type="number"
              min="0"
              step=".01"
              max={1e9}
              value={String(data.budget ?? '')}
              placeholder="Inherit"
              onChange={(e) =>
                change({
                  ...draft,
                  data: { ...data, budget: e.target.value === '' ? '' : Number(e.target.value) },
                })
              }
            />
          </label>
        </div>
        <Choices label="Members" items={active(org)} value={members} set={set} />
        {!!transfers.length && (
          <p className="pe-hint">
            Will move from their current department · {transfers.map((p) => p.name).join(', ')}
          </p>
        )}
        <Choices
          label="Shared resources"
          items={org.files.filter((f) => !f.trashed)}
          value={data.files}
          set={(files) => change({ ...draft, data: { ...data, files } })}
        />
        <Choices
          label="Shared objectives"
          items={org.objectives}
          value={data.objectives}
          set={(objectives) => change({ ...draft, data: { ...data, objectives } })}
        />
        <label className="field">
          Department policies
          <textarea
            value={String(data.policies ?? '')}
            placeholder="Operating guidance. Configure enforceable rules in Governance."
            onChange={(e) => change({ ...draft, data: { ...data, policies: e.target.value } })}
          />
        </label>
        <div className="dialog-actions">
          <button type="submit" className="primary" disabled={duplicate || !draft.name.trim()}>
            {existing ? 'Save changes' : 'Create department'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function Departments() {
  const org = useOrg()
  const [selected, choose] = useState<Item>()
  return (
    <>
      <div className="pe-heading">
        <h3>{departments(org).length} departments</h3>
        <button className="btn" onClick={() => choose({ id: uid(), name: '' })}>
          <Plus />
          Create department
        </button>
      </div>
      {departments(org).map((name) => {
        const item = org.departments.find((d) => d.name === name)
        const members = active(org).filter((p) => p.department === name)
        return (
          <button className="pe-line" key={name} onClick={() => choose(item || { id: uid(), name })}>
            <Building2 />
            <span className="pe-copy grow">
              {name}
              <small>Managed by {personName(org, item?.employeeId)}</small>
            </span>
            <span className="muted">
              {members.length} members · {list(item?.data?.objectives).length} objectives
            </span>
            <Pencil size={14} />
          </button>
        )
      })}
      {!departments(org).length && (
        <p className="muted">Group employees by function and give them shared objectives.</p>
      )}
      {selected && <DepartmentEditor item={selected} dismiss={() => choose(undefined)} />}
    </>
  )
}

export function Employees() {
  const [tab, choose] = useState('Directory')
  return (
    <PageView
      title="Employees"
      actions={
        <button className="primary" onClick={() => open('appoint')}>
          <Plus />
          Appoint employee
        </button>
      }
    >
      <Tabs options={['Directory', 'Organization chart', 'Departments']} current={tab} choose={choose} />
      {tab === 'Directory' ? <Directory /> : tab === 'Departments' ? <Departments /> : <OrgChart />}
    </PageView>
  )
}
