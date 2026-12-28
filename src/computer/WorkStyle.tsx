import * as Popover from '@radix-ui/react-popover'
import { Check, ChevronDown, Clock3, ShieldCheck } from 'lucide-react'
import { log, type Employee, type Org } from '../model'
import { edit, open, toast } from '../store'
import { openBusiness } from '../business/navigate'
import { interactivePolicy } from '../operations/computerPolicy'
import './workStyle.css'

type Style = 'independent' | 'supervised' | 'inherit'
export function WorkStyle({ org, person }: { org: Org; person?: Employee }) {
  const company = org.settings.workStyle
  const saved = person ? person.permissions?.workStyle : company
  const style = saved ?? company
  const independent = style === 'independent'
  const name = person?.name || org.name
  const enabled = org.settings.employeeDesktop === true
  const options = person ? person.permissions : org.settings
  const legacy =
    style === undefined &&
    ['computerPublic', 'computerScratch'].some((k) => (options?.[k] ?? org.settings[k]) === 'automatic')
  const label = independent ? 'Independent' : legacy ? 'Custom' : 'Supervised'
  function apply(choice: Style) {
    let changed = false
    edit((o) => {
      if (
        o.id !== org.id ||
        o.settings.workStyle !== company ||
        (choice === 'independent' && !o.settings.employeeDesktop)
      )
        return
      const e = person && o.employees.find((x) => x.id === person.id && !x.archived)
      if (person && (!e || e.permissions?.workStyle !== saved)) return
      const target = e ? (e.permissions ??= {}) : o.settings
      if (choice === 'inherit') delete target.workStyle
      else target.workStyle = choice
      log(o, name + ' · Desktop work style · ' + choice, 'Computer')
      changed = true
    })
    if (!changed) toast('Settings changed. Reopen work style to review.')
  }
  const row = (value: Style, title: string, hint: string) => (
    <Popover.Close asChild>
      <button
        type="button"
        aria-pressed={value === 'inherit' ? saved === undefined : saved === value}
        disabled={!enabled && value === 'independent'}
        onClick={() => apply(value)}
      >
        <span>
          {title}
          <small>{hint}</small>
        </span>
        {(saved ?? 'inherit') === value && <Check size={16} />}
      </button>
    </Popover.Close>
  )
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={person ? 'ro-autonomy' : 'btn'}
          aria-label={'Work style · ' + label}
          title={'Desktop work style for ' + name}
        >
          <ShieldCheck />
          {!person && 'Work style · '}
          {label}
          <ChevronDown />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="ro-workstyle"
          aria-label="Desktop work style"
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
        >
          <strong>Work style · {name}</strong>
          {row(
            'inherit',
            person ? 'Company default' : 'Use individual settings',
            person
              ? 'Follow company settings and existing exceptions.'
              : 'Use the existing web and draft permissions.',
          )}
          {row('supervised', 'Supervised', 'Ask before public browsing and new office drafts.')}
          {row(
            'independent',
            'Independent',
            enabled
              ? 'Allow public research and new drafts without prompting. Page text goes to the model. Apps share temporary public HTTPS.'
              : 'Enable desktop actions first.',
          )}
          <p>
            Explicit restrictions still apply. Account access, private data and screenshots need separate
            permission.
          </p>
          {person && independent && (
            <p>
              {['search', 'scratch'].map((key, i) => {
                const d = interactivePolicy(org, person, key)
                return d.review ? (
                  <small key={key}>
                    {i ? 'Drafts' : 'Web'} · {d.reason}
                  </small>
                ) : null
              })}
            </p>
          )}
          <Popover.Close asChild>
            <button type="button" onClick={() => openBusiness('automation')}>
              <span>
                Routines<small>Manage tested workflows and schedules</small>
              </span>
              <Clock3 size={16} />
            </button>
          </Popover.Close>
          {person && (
            <Popover.Close asChild>
              <button type="button" onClick={() => open('employee', person.id, 'Permissions')}>
                Employee permissions
              </button>
            </Popover.Close>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
