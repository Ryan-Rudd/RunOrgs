import { useState } from 'react'
import { Check, Download, RotateCw } from 'lucide-react'
import { update, useApp } from '../store'
import { downloadBlob } from '../resources/documentIO'
import { runtimeCall } from './client'
import {
  awsRegions,
  browserEstimate,
  browserPlan,
  type AwsProfiles,
  type AWSRegion,
  type AwsIdentity,
} from '../../electron/runtime/awsPlan'

function Deployment({ identity }: { identity: AwsIdentity }) {
  const workspace = useApp((s) => String(s.ws.prefs.awsWorkspace ?? ''))
  const organization = useApp((s) => s.ws.onboarding?.draft.id || s.ws.active)
  const [environment] = useState(() => crypto.randomUUID().replaceAll('-', ''))
  const [minutes, setMinutes] = useState(10)
  const [sessions, setSessions] = useState(100)
  if (!organization) return <p className="ob-hint">Select a company to generate its deployment plan.</p>
  let plan
  try {
    plan = browserPlan(identity, {
      WorkspaceID: workspace,
      OrganizationID: organization,
      EnvironmentID: environment,
    })
  } catch {
    return <p role="alert">Choose a company with a valid deployment ID.</p>
  }
  const valid =
    Number.isInteger(minutes) &&
    minutes >= 1 &&
    minutes <= 480 &&
    Number.isInteger(sessions) &&
    sessions >= 1 &&
    sessions <= 10000
  const estimate = valid ? browserEstimate(minutes, sessions) : undefined
  const template = JSON.stringify(plan.template, null, 2)
  return (
    <details className="ob-details">
      <summary>View deployment plan</summary>
      <div className="ob-fields">
        <strong>Cloud browsers only · New stack</strong>
        <p className="ob-hint">
          Account {identity.account} · {identity.region} · Company {organization}. Add one browser with public
          internet access and one unattached IAM policy. No modifications or removals. No sessions start on
          deployment.
        </p>
        <div className="ob-pair">
          <label className="field">
            Sessions per month
            <input
              type="number"
              min={1}
              max={10000}
              value={sessions || ''}
              onChange={(e) => setSessions(Number(e.target.value))}
            />
          </label>
          <label className="field">
            Minutes per session
            <input
              type="number"
              min={1}
              max={480}
              value={minutes || ''}
              onChange={(e) => setMinutes(Number(e.target.value))}
            />
          </label>
        </div>
        {estimate ? (
          <div aria-live="polite">
            <strong>
              ${estimate.low.toFixed(2)}–${estimate.high.toFixed(2)} USD per month
            </strong>
            <p className="ob-hint">
              Example only. Assumes 4 GB throughout at $0.00945/GB-hour and 2 vCPUs active 20–100% of the time at
              $0.0895/vCPU-hour. Regional prices, networking, storage and taxes may differ. No billing data or
              spending cap.
            </p>
          </div>
        ) : (
          <p role="alert">Enter whole numbers from 1–10,000 sessions and 1–480 minutes.</p>
        )}
        <details>
          <summary>Permissions and cleanup</summary>
          <div className="ob-fields">
            <p className="ob-hint">
              Review browser creation, tagging and IAM policy creation with your AWS administrator. The runtime
              policy covers only this browser. Account permissions and quotas are unchecked.
            </p>
            <ul className="ob-hint">
              {plan.actions.map((action) => (
                <li key={action}>{action}</li>
              ))}
            </ul>
            <p className="ob-hint">
              One local lease per dedicated browser. Stop sessions, verify termination, detach the policy and
              review the exact stack before deleting it. Other resources and stored data can still incur charges.
            </p>
          </div>
        </details>
        <div className="row ob-wrap">
          <button
            type="button"
            className="btn"
            onClick={() =>
              downloadBlob('RunOrgs-Browser.json', new Blob([template], { type: 'application/json' }))
            }
          >
            <Download size={15} /> Download template
          </button>
        </div>
        <p className="ob-hint">
          Review in CloudFormation before deploying. RunOrgs cannot deploy or attach cloud browsers, virtual
          machines, storage or remote workers from this screen.
        </p>
      </div>
    </details>
  )
}

export function Aws() {
  const saved = useApp((s) => s.ws.prefs)
  const [catalog, setCatalog] = useState<AwsProfiles>()
  const [profile, setProfile] = useState('')
  const [region, setRegion] = useState<AWSRegion>(awsRegions.find((r) => r === saved.awsRegion) ?? awsRegions[0])
  const [identity, setIdentity] = useState<AwsIdentity>()
  const [busy, setBusy] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const reset = () => {
    setIdentity(undefined)
    setConfirmed(false)
    setError('')
  }
  async function check(action: 'discover' | 'verify') {
    reset()
    setBusy(true)
    try {
      if (action === 'discover') {
        setCatalog(undefined)
        setProfile('')
        const result = await runtimeCall<AwsProfiles>('aws', { action })
        setCatalog(result)
        setProfile(result.profiles.find((name) => name === saved.awsProfile) ?? '')
      } else {
        setIdentity(await runtimeCall<AwsIdentity>('aws', { action, profile, region, confirmIdentityCheck: true }))
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not reach the AWS connection manager.')
    } finally {
      setBusy(false)
    }
  }
  function remember() {
    if (!identity) return
    update((w) => {
      w.prefs.awsProfile = identity.profile
      w.prefs.awsRegion = identity.region
      if (!w.prefs.awsWorkspace) w.prefs.awsWorkspace = crypto.randomUUID()
    })
    setConfirmed(true)
  }
  return (
    <section className="ob-fields" aria-label="AWS connections">
      <p className="ob-hint">
        Use a trusted AWS CLI v2 profile on this computer. Identity checks contact AWS STS. No resources are
        created.
      </p>
      <details>
        <summary>Set up IAM Identity Center or an authorized role</summary>
        <div className="ob-fields">
          <p className="ob-hint">
            In a terminal, run <code>aws configure sso</code>. Enter your start or issuer URL and SSO region, sign
            in through your browser, select the account and role, and choose a new profile name.
          </p>
          <p className="ob-hint">
            For an existing SSO profile, run <code>aws sso login --profile {profile || 'PROFILE'}</code>. An
            existing CLI role profile also works. Return here and refresh the list when sign-in finishes.
          </p>
        </div>
      </details>
      <div className="row ob-wrap">
        <button className="btn" type="button" disabled={busy} onClick={() => check('discover')}>
          <RotateCw size={14} />
          {catalog ? 'Refresh profiles' : 'Find AWS profiles'}
        </button>
        {catalog && (
          <small className="muted">
            AWS CLI {catalog.version} ·{' '}
            {catalog.browserCLI ? 'Browser command detected' : 'Update CLI for AgentCore'}
          </small>
        )}
        {saved.awsProfile && (
          <button
            className="btn"
            type="button"
            disabled={busy}
            onClick={() => {
              reset()
              setProfile('')
              update((w) => {
                delete w.prefs.awsProfile
                delete w.prefs.awsRegion
              })
            }}
          >
            Forget selection
          </button>
        )}
      </div>
      {catalog &&
        (catalog.profiles.length === 0 ? (
          <p className="ob-hint">No supported profiles found. Configure AWS CLI and refresh.</p>
        ) : (
          <>
            <div className="ob-pair">
              <label className="field">
                AWS profile
                <select
                  disabled={busy}
                  value={profile}
                  onChange={(e) => {
                    reset()
                    setProfile(e.target.value)
                  }}
                >
                  <option value="">Choose a profile</option>
                  {catalog.profiles.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                AWS region
                <select
                  disabled={busy}
                  value={region}
                  onChange={(e) => {
                    reset()
                    setRegion(e.target.value as AWSRegion)
                  }}
                >
                  {awsRegions.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            </div>
            <p className="ob-hint">
              These regions have published AgentCore endpoints. Verification can use the profile's configured
              credential helper.
            </p>
            <div className="row">
              <button type="button" className="btn" disabled={busy || !profile} onClick={() => check('verify')}>
                Verify identity with AWS
              </button>
            </div>
          </>
        ))}
      {busy && (
        <p role="status" className="ob-hint">
          Checking {catalog ? 'AWS identity' : 'local profiles'}…
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {identity && (
        <>
          <div role="status">
            <strong className="row">
              <Check size={14} /> Identity verified · {identity.account}
            </strong>
            <div className="ob-hint">
              {identity.principal} · {identity.arn}
            </div>
            <div className="ob-hint">
              {identity.profile} · {identity.region} · Profile default {identity.defaultRegion || 'unset'} ·{' '}
              {new Date(identity.verifiedAt).toLocaleTimeString()}
            </div>
          </div>
          <p className="ob-hint">
            {confirmed
              ? 'Profile and region saved. Verify again after switching roles or signing in again.'
              : 'This check identifies the caller only. Confirm the account to save the profile name and region in workspace preferences.'}{' '}
            No credentials or principal details are saved.
          </p>
          <details>
            <summary>Service access and requirements</summary>
            <dl className="rt-diagnostics">
              <div>
                <dt>Browser execution</dt>
                <dd>Required for cloud browsers. Permissions and quota unchecked.</dd>
              </div>
              <div>
                <dt>Browser profiles</dt>
                <dd>Optional persistence. Excluded from the template.</dd>
              </div>
              <div>
                <dt>Virtual desktops</dt>
                <dd>EC2 management unavailable.</dd>
              </div>
              <div>
                <dt>Storage and secrets</dt>
                <dd>No S3 or Secrets Manager access requested.</dd>
              </div>
              <div>
                <dt>Logging and remote workers</dt>
                <dd>No CloudWatch or remote service deployment requested.</dd>
              </div>
            </dl>
          </details>
          {confirmed ? (
            <Deployment identity={identity} />
          ) : (
            <div className="row">
              <button className="btn" type="button" onClick={remember}>
                Confirm account
              </button>
              <button className="btn" type="button" onClick={reset}>
                Cancel
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
