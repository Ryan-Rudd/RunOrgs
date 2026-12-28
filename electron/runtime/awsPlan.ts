import browserTemplate from '../../infra/aws/browser.json'

// Shared data only. CLI access lives exclusively in the control service.
// Commercial regions with both AgentCore plane endpoints in the AWS General Reference.
// This list describes possible locations, never account permissions or available quota.
export const awsRegions = [
  'us-east-1',
  'us-east-2',
  'us-west-2',
  'ap-southeast-1',
  'ap-southeast-2',
  'ap-south-1',
  'ap-northeast-1',
  'eu-west-1',
  'eu-central-1',
] as const
export type AWSRegion = (typeof awsRegions)[number]
export interface AwsProfiles {
  version: string
  profiles: string[]
  browserCLI: boolean
}
export interface AwsIdentity {
  profile: string
  account: string
  arn: string
  principal: 'IAM Identity Center role' | 'Assumed role' | 'IAM user' | 'Federated user'
  region: AWSRegion
  defaultRegion?: string
  verifiedAt: number
}

// AWS's Browser pricing example uses these rates. They are illustrative, not a regional quote.
export function browserEstimate(minutes: number, sessions: number) {
  if (
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > 480 ||
    !Number.isInteger(sessions) ||
    sessions < 1 ||
    sessions > 10_000
  )
    throw Error('Choose 1–480 minutes and 1–10,000 sessions.')
  const hours = (minutes * sessions) / 60
  const memory = 4 * 0.00945 * hours
  const cpu = 2 * 0.0895 * hours
  return { low: memory + cpu * 0.2, high: memory + cpu }
}

export interface BrowserOwner {
  WorkspaceID: string
  OrganizationID: string
  EnvironmentID: string
}

export function browserPlan(identity: AwsIdentity, owner: BrowserOwner) {
  if (!/^\d{12}$/.test(identity.account) || !awsRegions.includes(identity.region))
    throw Error('Check the AWS account and region.')
  const template = structuredClone(browserTemplate)
  for (const name of Object.keys(template.Parameters) as (keyof BrowserOwner)[]) {
    const param = template.Parameters[name]
    if (!owner[name] || !new RegExp('^' + param.AllowedPattern + '$').test(owner[name]))
      throw Error('Use an organization with a valid ID for a deployment plan.')
    Object.assign(param, { Default: owner[name] })
  }
  return {
    additions: Object.keys(template.Resources),
    actions: template.Resources.BrowserLifecyclePolicy.Properties.PolicyDocument.Statement[0].Action,
    template: {
      ...template,
      Metadata: { RunOrgs: { ExpectedAccount: identity.account, ExpectedRegion: identity.region } },
    },
  }
}
