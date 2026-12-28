import type { Employee } from '../model'
type ComputerProfile = NonNullable<Employee['profile']>
export const desktopModes = { automatic: 'Automatic', always: 'Always running', none: 'No desktop' }
const presets = { micro: 'Micro', standard: 'Standard', professional: 'Professional', developer: 'Developer' }

export function DesktopFields({
  person,
  change,
}: {
  person: Employee
  change: (profile: ComputerProfile) => void
}) {
  const mode = person.profile?.desktopMode || 'automatic'
  const preset = person.profile?.desktopPreset || 'standard'
  const suggested = /engineer|develop|software/i.test(person.role)
    ? 'developer'
    : /design|creative|video/i.test(person.role)
      ? 'professional'
      : 'standard'
  return (
    <div className="stack">
      <div className="ob-pair">
        <label className="field">
          Computer
          <select
            value={mode}
            onChange={(e) =>
              change({ ...person.profile, desktopMode: e.target.value as keyof typeof desktopModes })
            }
          >
            {Object.entries(desktopModes).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {mode !== 'none' && (
          <label className="field">
            Computer type
            <select
              value={preset}
              onChange={(e) =>
                change({ ...person.profile, desktopPreset: e.target.value as keyof typeof presets })
              }
            >
              {Object.entries(presets).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="pe-hint">
        {mode === 'always'
          ? 'Keep the desktop available while the host is running and has capacity. This uses CPU and memory even without an assignment.'
          : mode === 'none'
            ? 'This employee cannot use a Linux desktop. Separate browser permissions still apply.'
            : 'Start the desktop when an assignment needs it. Idle shutdown releases compute and preserves the employee’s home folder.'}
      </p>
      {mode !== 'none' && (
        <details>
          <summary>Linux desktop on the configured execution host</summary>
          <p className="pe-hint">
            {presets[suggested]} is recommended for this role. The preset applies at provision time. Manage
            resources, snapshots and access in Computers.
          </p>
          <p className="pe-hint">
            The desktop uses a separate Linux container and shares the host kernel. Keep untrusted workloads on a
            separate host.
          </p>
        </details>
      )}
    </div>
  )
}
