import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import type { AwsRunner } from './aws'
import { browserPlan, type AwsIdentity, type BrowserOwner } from './awsPlan'

export interface BrowserTarget {
  identity: AwsIdentity
  owner: BrowserOwner
  browserId: string
}
export interface BrowserApproval {
  approvalId: string
  account: string
  organizationId: string
  browserArn: string
  employeeId: string
  expires: number
  allowBillableSession: true
}
type Lease = {
  employee: string
  receipt: string
  session: string | null
  created: number
  touched: number
}
const seconds = 600
const idle = 120_000
const sessionId = z.string().regex(/^[0-9a-zA-Z]{1,40}$/)
const query =
  '{sessionId:sessionId,browserIdentifier:browserIdentifier,name:name,status:status,automation:streams.automationStream.streamStatus}'

/**
 * Trusted service component, deliberately unreachable from the read-only AWS RPC.
 * Use a dedicated, already deployed BrowserCustom and one control service per database.
 * Callers must issue approval only after owner consent, policy and budget checks.
 */
export class AgentCoreLifecycle {
  private readonly target: BrowserTarget
  readonly arn: string
  private readonly ownership: string
  private pending = false

  constructor(
    private db: DatabaseSync,
    target: BrowserTarget,
    private invoke: AwsRunner,
  ) {
    this.target = structuredClone(target)
    const { identity, browserId, owner } = this.target
    browserPlan(identity, owner)
    if (
      !/^[A-Za-z0-9_][A-Za-z0-9_@.+-]{0,127}$/.test(identity.profile) ||
      !browserId.startsWith('RunOrgs_' + owner.EnvironmentID + '-') ||
      !/^[A-Za-z][A-Za-z0-9_]{0,47}-[a-zA-Z0-9]{10}$/.test(browserId)
    )
      throw Error('Select a dedicated RunOrgs browser and trusted profile.')
    this.arn =
      'arn:aws:bedrock-agentcore:' + identity.region + ':' + identity.account + ':browser-custom/' + browserId
    this.ownership = JSON.stringify([owner.WorkspaceID, owner.OrganizationID, owner.EnvironmentID])
    db.exec(`CREATE TABLE IF NOT EXISTS runorgs_aws_browser_lease(
      arn TEXT NOT NULL, ownership TEXT NOT NULL, employee TEXT NOT NULL, receipt TEXT PRIMARY KEY,
      session TEXT, created INTEGER NOT NULL, touched INTEGER NOT NULL, ended INTEGER
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS runorgs_aws_open_browser ON runorgs_aws_browser_lease(arn)
    WHERE ended IS NULL;`)
  }

  private async call(
    service: 'bedrock-agentcore' | 'bedrock-agentcore-control',
    operation: string,
    args: string[],
    select: string,
  ) {
    const { identity } = this.target
    const raw = await this.invoke([
      service,
      operation,
      ...args,
      '--profile',
      identity.profile,
      '--region',
      identity.region,
      '--endpoint-url',
      'https://' + service + '.' + identity.region + '.amazonaws.com',
      '--no-cli-pager',
      '--output',
      'json',
      '--query',
      select,
    ])
    try {
      return z.record(z.string(), z.unknown()).parse(JSON.parse(raw))
    } catch {
      throw Error('Unexpected AgentCore response. Check the session in AWS.')
    }
  }

  private async verifyResource() {
    const { browserId, owner } = this.target
    const details = await this.call(
      'bedrock-agentcore-control',
      'get-browser',
      ['--browser-id', browserId],
      '{browserArn:browserArn,status:status}',
    )
    if (details.browserArn !== this.arn || details.status !== 'READY')
      throw Error('The dedicated browser does not match the expected account or is unavailable.')
    const tags = await this.call(
      'bedrock-agentcore-control',
      'list-tags-for-resource',
      ['--resource-arn', this.arn],
      'tags',
    )
    const expected = { Application: 'RunOrgs', ManagedBy: 'RunOrgs', ...owner }
    if (Object.entries(expected).some(([key, value]) => tags[key] !== value))
      throw Error('Browser ownership tags changed. Check the browser in AWS.')
  }

  private async exclusive<T>(work: () => Promise<T>) {
    if (this.pending) throw Error('A browser operation is still in progress.')
    this.pending = true
    try {
      return await work()
    } finally {
      this.pending = false
    }
  }
  private lease(): Lease | undefined {
    return this.db
      .prepare(
        'SELECT employee,receipt,session,created,touched FROM runorgs_aws_browser_lease WHERE arn=? AND ownership=? AND ended IS NULL',
      )
      .get(this.arn, this.ownership) as Lease | undefined
  }
  private async inspect(lease: Lease) {
    if (!sessionId.safeParse(lease.session).success || !lease.session)
      throw Error('Session creation was not acknowledged. Verify the dedicated browser in AWS before recovery.')
    if (!z.uuid().safeParse(lease.receipt).success) throw Error('Invalid session receipt.')
    await this.verifyResource()
    const args = ['--browser-identifier', this.target.browserId, '--session-id', lease.session]
    const data = await this.call('bedrock-agentcore', 'get-browser-session', args, query)
    if (
      data.browserIdentifier !== this.target.browserId ||
      data.sessionId !== lease.session ||
      data.name !== 'RunOrgs-' + lease.receipt ||
      (data.status !== 'READY' && data.status !== 'TERMINATED')
    )
      throw Error('Session ownership or status could not be verified.')
    const terminated = data.status === 'TERMINATED'
    if (terminated)
      this.db
        .prepare('UPDATE runorgs_aws_browser_lease SET ended=? WHERE arn=? AND receipt=? AND ended IS NULL')
        .run(Date.now(), this.arn, lease.receipt)
    return { terminated, args, automation: data.automation, elapsedMs: Math.max(0, Date.now() - lease.created) }
  }

  start(approval: BrowserApproval) {
    const intent = structuredClone(approval)
    return this.exclusive(async () => {
      const { identity, browserId, owner } = this.target
      if (
        intent.allowBillableSession !== true ||
        !z.uuid().safeParse(intent.approvalId).success ||
        intent.account !== identity.account ||
        intent.browserArn !== this.arn ||
        intent.organizationId !== owner.OrganizationID ||
        !intent.employeeId ||
        !Number.isSafeInteger(intent.expires) ||
        intent.expires <= Date.now() ||
        intent.expires > Date.now() + 60_000
      )
        throw Error('A current approval for this company, employee and browser is required.')
      if (this.lease()) throw Error('This browser already has a lease.')
      await this.verifyResource()
      const now = Date.now()
      if (intent.expires <= now) throw Error('Session approval expired.')
      const receipt = intent.approvalId
      const reserved = this.db
        .prepare('INSERT OR IGNORE INTO runorgs_aws_browser_lease VALUES(?,?,?,?,NULL,?,?,NULL)')
        .run(this.arn, this.ownership, intent.employeeId, receipt, now, now)
      if (!reserved.changes) throw Error('This approval was used or another owner reserved the browser.')
      // Reserve before making a billable call. A lost response must never cause a second start.
      const created = await this.call(
        'bedrock-agentcore',
        'start-browser-session',
        [
          '--browser-identifier',
          browserId,
          '--name',
          'RunOrgs-' + receipt,
          '--client-token',
          receipt,
          '--session-timeout-seconds',
          String(seconds),
        ],
        query,
      )
      const id = sessionId.safeParse(created.sessionId)
      if (created.browserIdentifier !== browserId || !id.success)
        throw Error('Unexpected session identity. Check AgentCore before retrying.')
      this.db
        .prepare('UPDATE runorgs_aws_browser_lease SET session=? WHERE arn=? AND receipt=?')
        .run(id.data, this.arn, receipt)
      return { receipt, sessionId: id.data, expires: now + seconds * 1000 }
    })
  }

  automation(employee: string, receipt: string, enabled: boolean) {
    return this.exclusive(async () => {
      const lease = this.lease()
      if (!lease || lease.employee !== employee || receipt !== lease.receipt || typeof enabled !== 'boolean')
        throw Error('A matching employee lease is required.')
      const before = await this.inspect(lease)
      if (before.terminated || before.elapsedMs >= seconds * 1000 || Date.now() - lease.touched >= idle)
        throw Error('This browser lease expired.')
      const status = enabled ? 'ENABLED' : 'DISABLED'
      await this.call(
        'bedrock-agentcore',
        'update-browser-stream',
        [...before.args, '--stream-update', JSON.stringify({ automationStreamUpdate: { streamStatus: status } })],
        query,
      )
      const after = await this.inspect(lease)
      if (after.terminated || after.automation !== status) throw Error('AWS did not confirm the stream change.')
      this.db
        .prepare('UPDATE runorgs_aws_browser_lease SET touched=? WHERE arn=? AND receipt=?')
        .run(Date.now(), this.arn, receipt)
      return status
    })
  }

  reconcile(stopReceipt?: string) {
    return this.exclusive(async () => {
      const lease = this.lease()
      if (!lease) return 'absent'
      if (stopReceipt !== undefined && lease.receipt !== stopReceipt) throw Error('Wrong browser lease.')
      const result = await this.inspect(lease)
      if (result.terminated) return 'terminated'
      if (stopReceipt === undefined && Date.now() - lease.touched < idle && result.elapsedMs < seconds * 1000)
        return 'active'
      await this.call('bedrock-agentcore', 'stop-browser-session', result.args, query)
      if (!(await this.inspect(lease)).terminated) throw Error('Termination is still unconfirmed. Recheck in AWS.')
      return 'terminated'
    })
  }

  monitor(onIssue: (message: string) => void) {
    const poll = async () => {
      if (this.pending) return
      try {
        await this.reconcile()
      } catch {
        onIssue('Could not reconcile the dedicated AWS browser. Verify it in AWS.')
      }
    }
    void poll()
    const timer = setInterval(poll, 30_000)
    timer.unref()
    return () => clearInterval(timer)
  }
}
