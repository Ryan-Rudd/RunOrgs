import { useState } from 'react'
import { type Org, type Employee, log } from '../model'
import { edit, toast, confirmAction, secondary } from '../store'
import type { ComputerStatus, WorkstationHost } from '../runtime/computer'
import type { Allocation } from '../workstations/resources'
import type { DesiredWorkstation } from '../workstations/planTypes'
import { applyWorkstation, parseWorkstation } from '../workstations/planSettings'
import { WorkstationFields } from '../workstations/WorkstationFields'
import type { Session } from './desktopSession'
import { detail, stopped } from './MachineTools'

export function describe(s: ComputerStatus) {
  const p = s.plan?.resolved
  if (!p) return s.actual?.image || 'Environment unconfirmed'
  const os = p.os === 'debian' ? 'Debian' : p.os === 'ubuntu' ? 'Ubuntu' : 'Alpine'
  return (
    (p.environment === 'runorgs' ? 'RunOrgs OS · ' : '') +
    os +
    ' ' +
    p.osVersion +
    ' · ' +
    (p.desktop === 'none' ? 'Headless' : 'Xfce')
  )
}
export function suggested(s: ComputerStatus, proposal: Allocation): DesiredWorkstation {
  const resolved = s.plan?.resolved
  if (!resolved) throw Error('Refresh the computer plan.')
  const { hardware, resources } = resolved
  return {
    ...s.plan?.desired,
    profile: 'custom',
    environment: resolved.environment,
    desktop: resolved.desktop,
    cpu: proposal.cpu,
    memory: proposal.memory,
    minCpu: Math.min(resources.minCpu, proposal.cpu),
    minMemory: Math.min(resources.minMemory, proposal.memory),
    maxCpu: Math.max(resources.maxCpu, proposal.cpu),
    maxMemory: Math.max(resources.maxMemory, proposal.memory),
    storage: hardware.storage,
    idleMinutes: hardware.idleMinutes,
    priority: hardware.priority,
    adaptive: resources.scaling === 'adaptive',
    burst: resources.burst,
    maxIntensive: resources.maxIntensive,
  }
}
export function Environment({
  org,
  person,
  session,
  host,
  proposal,
}: {
  org: Org
  person: Employee
  session: Session
  host?: WorkstationHost
  proposal?: Allocation
}) {
  const s = session.status!
  const [issue, report] = useState('')
  const [original] = useState(() => JSON.stringify(person.profile))
  const [profile, set] = useState<NonNullable<Employee['profile']>>(() => {
    if (!s.plan || (s.pending && !proposal)) return { ...person.profile }
    return {
      ...applyWorkstation(person.profile, proposal && s.plan.resolved ? suggested(s, proposal) : s.plan.desired),
      desktopMode: s.hardware.mode,
    }
  })
  const parsed = parseWorkstation(profile)
  const mode = profile.desktopMode || s.hardware.mode
  const locked = secondary || !stopped(s) || !!session.busy || s.private || s.revision == null
  const stale = JSON.stringify(person.profile) !== original
  const apply = () => {
    if (!parsed.success || locked || stale || issue || s.revision == null) return
    const desired = parsed.data,
      revision = s.revision
    confirmAction(
      'Apply the reviewed configuration?',
      [
        'The computer must stay stopped while the host checks compatibility. A change of environment can migrate the home folder and require a restart.',
        mode === 'always' ? 'This may start the computer and consume resources.' : '',
        'Review your backups before proceeding.',
      ].join(' '),
      async () => {
        const reply = await session.submit({ op: 'applyPlan', desired, revision, mode })
        if (!reply || reply.status.error) return
        let saved = false
        edit((o) => {
          const employee = o.employees.find((e) => e.id === person.id && !e.archived)
          if (o.id !== org.id || !employee || JSON.stringify(employee.profile) !== original) return
          const next = applyWorkstation(employee.profile, desired)
          next.desktopMode = mode
          for (const key of ['workstationTemplateId', 'workstationTemplateVersion']) {
            if (profile[key] != null) next[key] = profile[key]
            else delete next[key]
          }
          employee.profile = next
          log(o, 'Applied computer settings', 'Computer', person.id)
          saved = true
        })
        toast(
          saved
            ? 'Computer configuration applied.'
            : 'Host settings changed. Review this employee’s newer preferences.',
        )
      },
    )
  }
  return (
    <>
      {detail('Current environment', describe(s))}
      {detail('Architecture', s.actual?.arch || s.plan?.resolved?.arch || host?.arch || 'Not reported')}
      {s.actual?.image && detail('Current image', s.actual.image)}
      {s.actual?.digest && (
        <details>
          <summary>Image version</summary>
          <code>{s.actual.digest}</code>
          <p>The existing image stays pinned until a reviewed update.</p>
        </details>
      )}
      {secondary ? (
        <p>Change the computer environment in the main window.</p>
      ) : !stopped(s) ? (
        <p className="muted">Save your work and shut down before applying changes.</p>
      ) : null}
      {proposal && (
        <p>
          Review the suggested size of {proposal.cpu} CPU and {proposal.memory} MiB. Adjustments only take effect
          after you apply them.
        </p>
      )}
      <WorkstationFields
        org={org}
        person={{ ...person, profile }}
        status={s}
        change={set}
        disabled={locked}
        onValidityChange={report}
        host={host}
      />
      {stale && <p role="alert">Employee preferences changed. Reopen this page before applying.</p>}
      {!parsed.success && <p role="alert">Check the selected computer settings.</p>}
      <button className="btn primary" disabled={locked || stale || !!issue || !parsed.success} onClick={apply}>
        Apply configuration
      </button>
    </>
  )
}
