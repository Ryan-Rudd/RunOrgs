import { DatabaseSync } from 'node:sqlite'
import { afterEach, expect, test, vi } from 'vitest'
import { AWSConnectionManager, awsDiagnostic, awsEnvironment, awsRequest } from './aws'
import { awsRegions, browserPlan, browserEstimate, type AwsIdentity } from './awsPlan'

// All successful commands are fixtures. The real RPC is invoked only for validation failures.
const account = '123456789012'
const principal = 'arn:aws:sts::' + account + ':assumed-role/AWSReservedSSO_Developer_01/owner'
const identity: AwsIdentity = {
  account,
  arn: principal,
  region: 'us-east-1',
  profile: 'role-team',
  verifiedAt: 1,
  principal: 'IAM Identity Center role',
}
const owner = { WorkspaceID: 'workspace-1', OrganizationID: 'team-1', EnvironmentID: 'env01' }

function manager(sts = JSON.stringify({ Account: account, Arn: principal, UserId: 'private-field' })) {
  const cli = vi.fn(async (args: string[]) => {
    switch (args[1]) {
      case undefined:
        return 'aws-cli/2.42.0 Linux'
      case 'list-profiles':
        return 'default\nrole-team\n--debug\nfile://abc\nrole-team\nunsafe\u0001'
      case 'get-browser-session':
        return '{"browserIdentifier":"","sessionId":""}'
      case 'get':
        return 'eu-west-1'
      case 'get-caller-identity':
        return sts
      default:
        throw Error('Unexpected CLI command')
    }
  })
  return { cli, conn: new AWSConnectionManager(cli) }
}
test('discovery enumerates profile names and uses an offline CLI model check', async () => {
  const { conn, cli } = manager()
  expect(await conn.discover()).toEqual({
    version: '2.42.0',
    profiles: ['default', 'role-team'],
    browserCLI: true,
  })
  expect(cli.mock.calls.map(([args]) => args.slice(0, 2))).toEqual([
    ['--version'],
    ['configure', 'list-profiles'],
    ['bedrock-agentcore', 'get-browser-session'],
  ])
  expect(cli.mock.calls[2][0]).toContain('--generate-cli-skeleton')
  const old = new AWSConnectionManager(async () => 'aws-cli/1.16.0')
  await expect(old.discover()).rejects.toThrow('AWS CLI v2')
  cli.mockRejectedValueOnce(Error('no cli'))
  await expect(conn.discover()).rejects.toThrow('no cli')
})
test('one explicit profile and one supported region are required for STS', async () => {
  const { conn, cli } = manager()
  await expect(conn.verify('role-team', 'us-west-2')).resolves.toEqual({
    ...identity,
    region: 'us-west-2',
    defaultRegion: 'eu-west-1',
    verifiedAt: expect.any(Number),
  })
  const args = cli.mock.calls.at(-1)![0]
  expect(args.slice(0, 4)).toEqual(['sts', 'get-caller-identity', '--profile', 'role-team'])
  expect(args).toContain('https://sts.us-west-2.amazonaws.com')
  await expect(conn.verify('unknown', 'us-west-2')).rejects.toThrow('existing')
  await expect(conn.verify('--endpoint-url', 'us-east-1')).rejects.toThrow('existing')
  await expect(conn.verify('role-team', '../../example.invalid')).rejects.toThrow('region')
  expect(cli.mock.calls.filter(([args]) => args[0] === 'sts')).toHaveLength(1)
})
test('AWS credentials, arbitrary endpoints, lifecycle and unconfirmed identity requests cannot enter through RPC', async () => {
  const verify = { action: 'verify', profile: 'role-team', region: 'us-west-2' }
  for (const payload of [
    verify,
    { ...verify, confirmIdentityCheck: true, endpoint: 'http://localhost' },
    { action: 'start' },
    { action: 'deploy' },
    { action: 'discover', key: 'private-field' },
  ])
    await expect(awsRequest(payload)).rejects.toThrow('Unknown AWS operation')
  const env = awsEnvironment()
  expect(env.AWS_IGNORE_CONFIGURED_ENDPOINT_URLS).toBe('true')
  expect(env.AWS_EC2_METADATA_DISABLED).toBe('true')
  expect(
    Object.keys(env).filter((k) => /TOKEN|CREDENTIAL|KEY|PROFILE|SECRET/.test(k) && k !== 'USERPROFILE'),
  ).toEqual([])
})
test('root, malformed and cross-account STS responses fail closed', async () => {
  for (const output of [
    'private-field',
    JSON.stringify({ Account: account, Arn: 'arn:aws:iam::' + account + ':root' }),
    JSON.stringify({ Account: '000000000000', Arn: principal }),
  ]) {
    const { conn } = manager(output)
    await expect(conn.verify('default', 'us-east-1')).rejects.toThrow(/invalid|unexpected|Root/)
  }
})
test('credential failures, missing permissions and throttling return bounded public diagnoses', () => {
  expect(awsDiagnostic('ExpiredToken session')).toContain('expired')
  expect(awsDiagnostic('AccessDenied private-field')).toContain('Access denied')
  expect(awsDiagnostic('InvalidClientTokenId private-field')).toContain('credentials')
  expect(awsDiagnostic('ServiceQuotaExceeded')).toContain('quota')
  expect(awsDiagnostic('private-field')).not.toContain('private-field')
})
test('deployment plan scopes the policy to an exact tagged browser and excludes profiles, streams and account credentials', () => {
  const plan = browserPlan(identity, owner)
  expect(plan.additions).toEqual(['Browser', 'BrowserLifecyclePolicy'])
  const { BrowserLifecyclePolicy: policy, Browser: browser } = plan.template.Resources
  expect(browser.Properties.Tags).toMatchObject({ Application: 'RunOrgs', ManagedBy: 'RunOrgs' })
  expect(policy.Properties.PolicyDocument.Statement[0].Resource).toEqual({
    'Fn::GetAtt': ['Browser', 'BrowserArn'],
  })
  expect(JSON.stringify(plan.template)).not.toMatch(
    /"\*"|role-team|ConnectBrowser|SessionProfile|AWSReservedSSO|Principal/,
  )
  expect(awsRegions).toContain(identity.region)
  expect(() => browserPlan(identity, { ...owner, EnvironmentID: '../team2' })).toThrow()
  expect(browserEstimate(10, 1).low).toBeCloseTo(0.0122667, 6)
  expect(browserEstimate(10, 1).high).toBeGreaterThan(browserEstimate(10, 1).low)
  expect(() => browserEstimate(481, 10)).toThrow()
})

const databases: DatabaseSync[] = []
afterEach(() => {
  for (const db of databases.splice(0)) db.close()
  vi.useRealTimers()
})
function fixture() {
  const db = new DatabaseSync(':memory:')
  databases.push(db)
  const target = { identity, owner, browserId: 'RunOrgs_env01-abcdef0123' }
  const arn = 'arn:aws:bedrock-agentcore:us-east-1:' + account + ':browser-custom/' + target.browserId
  const tags = { ...owner, Application: 'RunOrgs', ManagedBy: 'RunOrgs' }
  const session = {
    sessionId: 'fixture001',
    name: '',
    browserIdentifier: target.browserId,
    status: 'READY',
    automation: 'ENABLED',
  }
  const state = { dropStart: false, ignoreStop: false }
  const cli = vi.fn(async (args: string[]) => {
    const value = (flag: string) => args[args.indexOf(flag) + 1]
    switch (args[1]) {
      case 'get-browser':
        return JSON.stringify({ browserArn: arn, status: 'READY' })
      case 'list-tags-for-resource':
        return JSON.stringify(tags)
      case 'start-browser-session':
        session.name = value('--name')
        expect(value('--session-timeout-seconds')).toBe('600')
        expect(session.name).toEqual('RunOrgs-' + value('--client-token'))
        if (state.dropStart) throw Error('Lost response')
        break
      case 'update-browser-stream':
        session.automation = JSON.parse(value('--stream-update')).automationStreamUpdate.streamStatus
        break
      case 'stop-browser-session':
        if (!state.ignoreStop) session.status = 'TERMINATED'
        break
      case 'get-browser-session':
        break
      default:
        throw Error('Unexpected command')
    }
    return JSON.stringify(session)
  })
  const service = new AWSConnectionManager(cli)
  const browser = service.lifecycle(db, target)
  const approval = {
    approvalId: crypto.randomUUID(),
    account,
    browserArn: arn,
    organizationId: owner.OrganizationID,
    employeeId: 'james',
    expires: Date.now() + 30000,
    allowBillableSession: true as const,
  }
  return { browser, approval, tags, session, cli, service, db, target, state }
}

test('approval is required and a changed ownership tag blocks start', async () => {
  const { browser, approval, tags, cli } = fixture()
  await expect(browser.start({ ...approval, expires: 1 })).rejects.toThrow('approval')
  await expect(browser.start({ ...approval, organizationId: 'other' })).rejects.toThrow('approval')
  expect(cli).not.toHaveBeenCalled()
  tags.OrganizationID = 'other'
  await expect(browser.start(approval)).rejects.toThrow('ownership tags')
  expect(cli.mock.calls.some(([args]) => args[1] === 'start-browser-session')).toBe(false)
})
test('the lease survives restart and applies stream controls only to its verified employee', async () => {
  const { browser, approval, service, db, target } = fixture()
  const { receipt } = await browser.start(approval)
  await expect(browser.start(approval)).rejects.toThrow('lease')
  const resumed = service.lifecycle(db, target)
  await expect(resumed.automation('different', receipt, false)).rejects.toThrow('employee')
  await expect(resumed.automation('james', receipt, false)).resolves.toBe('DISABLED')
  await expect(resumed.automation('james', receipt, true)).resolves.toBe('ENABLED')
  await expect(resumed.reconcile('wrong')).rejects.toThrow('Wrong')
  await expect(resumed.reconcile(receipt)).resolves.toBe('terminated')
  await expect(resumed.reconcile()).resolves.toBe('absent')
  await expect(resumed.start(approval)).rejects.toThrow('approval was used')
})
test('scheduled monitoring rechecks ownership and shuts down a known idle lease after restart', async () => {
  vi.useFakeTimers()
  const { browser, approval, db, service, target, session } = fixture()
  await browser.start(approval)
  const onIssue = vi.fn()
  const close = service.lifecycle(db, target).monitor(onIssue)
  try {
    await vi.advanceTimersByTimeAsync(90_000)
    expect(session.status).toBe('READY')
    await vi.advanceTimersByTimeAsync(30_000)
    expect(session.status).toBe('TERMINATED')
    expect(onIssue).not.toHaveBeenCalled()
  } finally {
    close()
  }
})
test('idle restart reconciliation never stops a borrowed session or claims unconfirmed termination', async () => {
  vi.useFakeTimers()
  const { browser, approval, session, cli, state, db, service, target } = fixture()
  await browser.start(approval)
  const resumed = service.lifecycle(db, target)
  await expect(resumed.reconcile()).resolves.toBe('active')
  const name = session.name
  session.name = 'another-owner'
  vi.setSystemTime(Date.now() + 121_000)
  await expect(resumed.reconcile()).rejects.toThrow('ownership')
  expect(cli.mock.calls.some(([args]) => args[1] === 'stop-browser-session')).toBe(false)
  session.name = name
  state.ignoreStop = true
  await expect(resumed.reconcile()).rejects.toThrow('unconfirmed')
  state.ignoreStop = false
  await expect(resumed.reconcile()).resolves.toBe('terminated')
})
test('a lost start response retains a reservation and never repeats a chargeable operation', async () => {
  const { browser, approval, state, cli } = fixture()
  state.dropStart = true
  await expect(browser.start(approval)).rejects.toThrow('Lost response')
  await expect(browser.start(approval)).rejects.toThrow('lease')
  await expect(browser.reconcile()).rejects.toThrow('not acknowledged')
  expect(cli.mock.calls.filter(([args]) => args[1] === 'start-browser-session')).toHaveLength(1)
})
