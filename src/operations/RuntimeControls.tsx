import { ShieldCheck } from 'lucide-react'
import { go, open, useOrg } from '../store'

const restrictions = {
  'Financial controls': [
    [
      'AI inference',
      'Provider usage may incur charges. Execution settings limit worker concurrency and daily attempts. Check charges with the provider.',
    ],
    ['Browser infrastructure', 'Cloud browser provisioning is disabled for these employees.'],
    ['Virtual desktops', 'Employees cannot allocate cloud desktops.'],
    ['Storage', 'Local workspace files. No cloud storage charges are tracked.'],
    ['Subscriptions', 'Purchases, upgrades and renewals are blocked.'],
    ['Business purchases', 'Payment processing and credential access are blocked.'],
  ],
  Accounts: [
    ['External accounts', 'Employees cannot register accounts or accept terms.'],
    ['Credential access', 'Vault items are available to the owner only.'],
    [
      'Integration access',
      'Authenticated third-party tools and MCP servers are unavailable in this execution profile.',
    ],
  ],
  'Computer access': [
    [
      'Public research',
      'Text-only research requires review of the exact URL. Interactive public browsing and search ask by default.',
    ],
    [
      'Computer approvals',
      'Open Computers to set company rules for interactive browsing and new office drafts. Use Permissions in an employee profile for individual limits or exceptions.',
    ],
    [
      'Authenticated browsing',
      'Sign-in requires owner control. Browser sessions may persist on the employee desktop. Returning to a private session requires separate review.',
    ],
    [
      'Device access',
      'Employees cannot run terminal commands, access personal files or use the system clipboard.',
    ],
  ],
  'Data access': [
    [
      'File creation',
      'Employees can propose text files in this company. Owner approval can be required under Approvals.',
    ],
    ['Deletion', 'Only the owner can delete local files.'],
    [
      'Knowledge',
      'Documents are private by default. Only explicitly shared versions of owner-written notes can supply excerpts. The execution host receives the entire shared text. The model provider may see excerpts. Uploads and attachments stay private.',
    ],
    ['Credentials', 'Employees cannot request or view owner secrets.'],
  ],
  'Employee management': [
    ['Appointments', 'Only the owner can appoint employees or change reporting relationships.'],
    ['Delegation', 'Assignments must stay within the requesting employee’s direct reports.'],
    ['Permissions', 'Use the employee profile for individual restrictions. A company block takes precedence.'],
  ],
  'Cross-company access': [
    [
      'Sharing disabled',
      'The background service does not support cross-company requests. Employees cannot request another company’s files, messages, credentials or budgets.',
    ],
    ['Existing relationships', 'Relationships created in demonstration mode cannot be used for Hermes execution.'],
  ],
}

export function isRestrictedSection(section: string): section is keyof typeof restrictions {
  return Object.hasOwn(restrictions, section)
}
export function RuntimeControls({ section }: { section: keyof typeof restrictions }) {
  const o = useOrg()
  return (
    <>
      <h2>{section}</h2>
      <p className="ops-notice muted">
        <ShieldCheck />
        Restricted execution · {o.name}
      </p>
      {restrictions[section].map(([name, detail]) => (
        <div className="ops-lines" key={name}>
          <strong>{name}</strong>
          <p className="muted">{detail}</p>
        </div>
      ))}
      <div className="row">
        {section === 'Financial controls' && (
          <button className="btn" onClick={() => open('settings', undefined, 'AI providers')}>
            AI providers
          </button>
        )}
        {section === 'Financial controls' && (
          <button className="btn" onClick={() => open('settings', undefined, 'Execution')}>
            Execution limits
          </button>
        )}
        {section === 'Accounts' && (
          <button className="btn" onClick={() => go('Vault')}>
            Open Vault
          </button>
        )}
        {section === 'Data access' && (
          <button className="btn" onClick={() => go('Knowledge')}>
            Manage knowledge
          </button>
        )}
        {section === 'Employee management' && (
          <button className="btn" onClick={() => go('Employees')}>
            Manage employees
          </button>
        )}
        {section === 'Computer access' && (
          <button className="btn" onClick={() => go('Computers')}>
            View computers
          </button>
        )}
      </div>
    </>
  )
}
