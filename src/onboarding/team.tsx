import { DesktopFields } from '../people/DesktopFields'
import { useState } from 'react'
import { Check, ChevronDown, Monitor, Plus, Trash2 } from 'lucide-react'
import { Avatar } from '../ui'
import { canReportTo, reportingTree } from '../people/hierarchy'
import { schedules, days } from '../people/roles'
import type { Employee, Org } from '../model'
import { newEmployee, templates, teamFor, withoutEmployee, type Template } from './templates'

interface TeamProps {
  org: Org
  employees: Employee[]
  current: string
  hermes?: boolean
  onChange: (employees: Employee[], template?: Template) => void
}

export function Team({ org, employees, current, onChange, hermes }: TeamProps) {
  const [expanded, setExpanded] = useState('')
  const branches = reportingTree(employees)

  function patch(e: Employee, data: Partial<Employee>) {
    onChange(employees.map((item) => (item.id === e.id ? { ...item, ...data } : item)))
  }

  function renderBranch(parent = '', depth = 0): React.ReactNode {
    return branches.get(parent)?.map((e) => {
      const workdays = Array.isArray(e.profile?.days) ? e.profile.days : days.slice(0, 5)
      const receivesComputer = !hermes && e.profile?.computer !== 'None'
      return (
        <div className="ob-employee" key={e.id}>
          <button
            type="button"
            className="ob-employee-button"
            aria-expanded={expanded === e.id}
            style={{ paddingLeft: 8 + Math.min(depth, 4) * 18 }}
            onClick={() => setExpanded(e.id === expanded ? '' : e.id)}
          >
            <Avatar person={e} size={32} />
            <span className="grow">
              <strong className="truncate">{e.name || 'New employee'}</strong>
              <small className="truncate">{e.role || 'Add a role'}</small>
            </span>
            {receivesComputer && <Monitor aria-label="Dedicated computer" size={15} />}
            <ChevronDown size={14} />
          </button>
          {expanded === e.id && (
            <div className="ob-fields ob-configuration">
              <div className="ob-pair">
                <label className="field">
                  Name
                  <input
                    autoFocus={!e.name}
                    value={e.name}
                    onChange={(event) => patch(e, { name: event.target.value })}
                    maxLength={120}
                  />
                </label>
                <label className="field">
                  Role
                  <input
                    value={e.role}
                    onChange={(event) => patch(e, { role: event.target.value })}
                    maxLength={120}
                  />
                </label>
                <label className="field">
                  Reports to
                  <select
                    value={e.managerId || ''}
                    onChange={(event) => patch(e, { managerId: event.target.value || undefined })}
                  >
                    <option value="">Owner</option>
                    {employees
                      .filter((other) => canReportTo(employees, e.id, other.id))
                      .map((other) => (
                        <option key={other.id} value={other.id}>
                          {other.name || 'New employee'}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="field">
                  Department
                  <input
                    value={e.department || ''}
                    onChange={(event) => patch(e, { department: event.target.value })}
                    maxLength={100}
                  />
                </label>
                {!hermes && (
                  <label className="field">
                    Model
                    <input
                      value={e.model || ''}
                      placeholder="Company default"
                      onChange={(event) => patch(e, { model: event.target.value })}
                      maxLength={200}
                    />
                  </label>
                )}
                <label className="field">
                  Schedule
                  <select
                    value={e.schedule}
                    onChange={(event) =>
                      patch(e, {
                        schedule: event.target.value,
                        profile: { start: '09:00', end: '17:00', days: days.slice(0, 5), ...e.profile },
                      })
                    }
                  >
                    {schedules.map((schedule) => (
                      <option key={schedule}>{schedule}</option>
                    ))}
                  </select>
                </label>
              </div>
              {e.schedule === 'Custom schedule' && (
                <>
                  <div className="ob-week" role="group" aria-label="Working days">
                    {days.map((day) => (
                      <button
                        type="button"
                        key={day}
                        aria-pressed={workdays.includes(day)}
                        disabled={workdays.includes(day) && workdays.length === 1}
                        onClick={() =>
                          patch(e, {
                            profile: {
                              ...e.profile,
                              days: workdays.includes(day)
                                ? workdays.filter((d) => d !== day)
                                : [...workdays, day],
                            },
                          })
                        }
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                  <div className="ob-pair">
                    <label className="field">
                      From
                      <input
                        type="time"
                        value={String(e.profile?.start || '')}
                        onChange={(event) => patch(e, { profile: { ...e.profile, start: event.target.value } })}
                      />
                    </label>
                    <label className="field">
                      Until
                      <input
                        type="time"
                        value={String(e.profile?.end || '')}
                        onChange={(event) => patch(e, { profile: { ...e.profile, end: event.target.value } })}
                      />
                    </label>
                  </div>
                </>
              )}
              {hermes && (
                <DesktopFields org={org} onboarding person={e} change={(profile) => patch(e, { profile })} />
              )}
              <div className="row">
                {!hermes && (
                  <label className="row grow">
                    <input
                      type="checkbox"
                      checked={receivesComputer}
                      onChange={(event) =>
                        patch(e, {
                          profile: { ...e.profile, computer: event.target.checked ? 'Dedicated' : 'None' },
                        })
                      }
                    />
                    Assign computer
                  </label>
                )}
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    onChange(withoutEmployee(employees, e))
                    setExpanded('')
                  }}
                >
                  <Trash2 /> Remove
                </button>
              </div>
            </div>
          )}
          {renderBranch(e.id, depth + 1)}
        </div>
      )
    })
  }

  return (
    <div className="ob-team">
      <div className="ob-options">
        {(Object.keys(templates) as Template[])
          .filter((name) => hermes || name !== 'Founding team')
          .map((name) => (
            <div key={name} className="ob-option">
              <button
                className="ob-choice"
                type="button"
                aria-pressed={name === current}
                onClick={() => {
                  if (name !== current) {
                    onChange(
                      hermes ? teamFor(name).map((e) => ({ ...e, schedule: 'On demand' })) : teamFor(name),
                      name,
                    )
                    setExpanded('')
                  }
                }}
              >
                <span className="grow">
                  <strong>
                    {name}
                    {templates[name][1] > 0 && <span className="subtle"> · {templates[name][1]}</span>}
                  </strong>
                  <small>{templates[name][0]}</small>
                </span>
                <span className="ob-check">{name === current && <Check />}</span>
              </button>
            </div>
          ))}
      </div>
      <div className="ob-hierarchy">
        <div className="row">
          <span className="section-label grow">Team · {employees.length}</span>
          <button
            type="button"
            className="ob-link"
            onClick={() => {
              const next = newEmployee(employees)
              if (hermes) next.schedule = 'On demand'
              onChange([...employees, next])
              setExpanded(next.id)
            }}
          >
            <Plus /> Add employee
          </button>
        </div>
        {renderBranch()}
        {!employees.length && (
          <p className="ob-hint">Add your first AI employee, or start with an empty organization.</p>
        )}
      </div>
    </div>
  )
}
