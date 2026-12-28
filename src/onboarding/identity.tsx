import { BotPicker } from '../Bot'
import { ChevronDown, Globe } from 'lucide-react'
import type { Owner, Org } from '../model'
import { OrgIcon } from '../ui'
import { Picture } from './Picture'
import { currencies, industries, languages, localZone, stages, zones } from './options'
import './onboarding.css'

interface FieldProps<T> {
  value: T
  onChange: (patch: Partial<T>) => void
}

function Zone({ value = localZone, change }: { value?: string; change: (value: string) => void }) {
  return (
    <label className="field">
      Time zone
      <select value={value} onChange={(event) => change(event.target.value)}>
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone.replaceAll('_', ' ')}
          </option>
        ))}
      </select>
    </label>
  )
}

export function ProfileFields({ value: owner, onChange }: FieldProps<Owner>) {
  return (
    <div className="ob-fields">
      <div className="ob-profile">
        <BotPicker seed="owner" value={owner.photo} onChange={(photo) => onChange({ photo })} />
        <div className="grow">
          <div className="truncate">{owner.name.trim() || 'Your name'}</div>
          <div className="muted">Owner</div>
        </div>
        <span className="subtle">Sidebar preview</span>
      </div>
      <div className="ob-pair">
        <label className="field">
          Full name
          <input
            required
            name="fullName"
            autoComplete="name"
            placeholder="Your full name"
            value={owner.name}
            onChange={(e) => onChange({ name: e.target.value })}
            maxLength={120}
          />
        </label>
        <label className="field">
          Preferred name
          <input
            name="nickname"
            autoComplete="nickname"
            placeholder={owner.name.trim().split(/\s+/)[0] || 'Optional'}
            value={owner.preferred || ''}
            onChange={(e) => onChange({ preferred: e.target.value })}
            maxLength={80}
          />
        </label>
      </div>
      <label className="field">
        Email address
        <input
          name="email"
          type="email"
          autoComplete="email"
          placeholder="Optional"
          value={owner.email || ''}
          onChange={(e) => onChange({ email: e.target.value })}
          maxLength={254}
        />
      </label>
      <div className="ob-pair">
        <Zone value={owner.timezone} change={(timezone) => onChange({ timezone })} />
        <label className="field">
          Preferred language
          <select value={owner.language || 'English'} onChange={(e) => onChange({ language: e.target.value })}>
            {languages.map((language) => (
              <option key={language}>{language}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  )
}

export function OrganizationFields({ value: org, onChange, preview }: FieldProps<Org> & { preview?: boolean }) {
  return (
    <div className={preview ? 'ob-org-editor' : ''}>
      <div className="ob-fields">
        <div className="ob-company-logo">
          <Picture name={org.name} value={org.logo} onChange={(logo) => onChange({ logo })} />
          <label className="field grow">
            Company name
            <input
              name="company"
              required
              value={org.name}
              placeholder="StrideACI"
              maxLength={140}
              onChange={(e) => onChange({ name: e.target.value })}
            />
          </label>
        </div>
        <div className="ob-pair">
          <label className="field">
            Industry
            <input
              list="ob-industries"
              value={org.industry || ''}
              onChange={(e) => onChange({ industry: e.target.value })}
              placeholder="Search or add your own"
              maxLength={140}
            />
            <datalist id="ob-industries">
              {industries.map((industry) => (
                <option key={industry} value={industry} />
              ))}
            </datalist>
          </label>
          <label className="field">
            Company website
            <input
              inputMode="url"
              value={org.website || ''}
              onChange={(e) => onChange({ website: e.target.value })}
              placeholder="example.com (optional)"
              maxLength={512}
            />
          </label>
        </div>
        <label className="field">
          Company description
          <textarea
            rows={2}
            value={org.description || ''}
            onChange={(e) => onChange({ description: e.target.value })}
            placeholder="What does this company do?"
            maxLength={4000}
          />
        </label>
        <label className="field">
          Primary objective
          <textarea
            rows={3}
            value={org.objective || ''}
            onChange={(e) => onChange({ objective: e.target.value })}
            placeholder="What would you like this organization to accomplish?"
            maxLength={4000}
          />
        </label>
        <div className="ob-triple">
          <Zone value={org.timezone} change={(timezone) => onChange({ timezone })} />
          <label className="field">
            Currency
            <select value={org.currency || 'USD'} onChange={(e) => onChange({ currency: e.target.value })}>
              {currencies.map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Business stage
            <select value={org.stage || 'Idea'} onChange={(e) => onChange({ stage: e.target.value })}>
              {stages.map((stage) => (
                <option key={stage}>{stage}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {preview && (
        <aside>
          <span className="section-label">Workspace preview</span>
          <div className="ob-preview">
            <div>
              <div className="ob-preview-tab">
                {org.name || org.logo ? <OrgIcon org={org} size={15} /> : <Globe size={15} />}
                <span className="truncate">{org.name || 'Company name'}</span>
              </div>
            </div>
            <div className="ob-preview-sidebar">
              {org.name || org.logo ? <OrgIcon org={org} size={24} /> : <Globe size={24} />}
              <span className="truncate">{org.name || 'Company name'}</span>
              <ChevronDown size={14} />
            </div>
          </div>
          <p>This creates a local workspace only. It doesn’t register a legal business.</p>
        </aside>
      )}
    </div>
  )
}
