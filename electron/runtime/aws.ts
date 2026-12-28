import { execFile } from 'node:child_process'
import { statSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { awsRegions, type AwsIdentity, type AwsProfiles } from './awsPlan'
import { AgentCoreLifecycle, type BrowserTarget } from './awsBrowser'

const windows = process.platform === 'win32'
const paths = windows
  ? [join(process.env.ProgramFiles || 'C:\\Program Files', 'Amazon', 'AWSCLIV2')]
  : ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin']

export function awsEnvironment(): NodeJS.ProcessEnv {
  // Neither an inherited AWS key nor an arbitrary endpoint may shadow the selected profile.
  return {
    HOME: homedir(),
    USERPROFILE: homedir(),
    PATH: [...paths, ...(windows ? [join(process.env.SystemRoot || 'C:\\Windows', 'System32')] : ['/bin'])].join(
      delimiter,
    ),
    ...(windows && { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP }),
    AWS_EC2_METADATA_DISABLED: 'true',
    AWS_IGNORE_CONFIGURED_ENDPOINT_URLS: 'true',
    AWS_CLI_AUTO_PROMPT: 'off',
    AWS_MAX_ATTEMPTS: '1',
    AWS_PAGER: '',
    PYTHONNOUSERSITE: '1',
    LANG: 'en_US.UTF-8',
  }
}

const profileName = z.string().regex(/^[a-zA-Z0-9_][a-zA-Z0-9_@.+-]{0,127}$/)
const request = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('discover') }),
  z.strictObject({
    action: z.literal('verify'),
    profile: profileName,
    region: z.enum(awsRegions),
    confirmIdentityCheck: z.literal(true),
  }),
])
const absent = 'Install AWS CLI v2 in its standard location, then check profiles again.'

export function awsDiagnostic(input: string) {
  // Never include CLI output, command arguments, raw credential errors or AWS responses.
  if (
    /ExpiredToken|invalid_grant|UnauthorizedSSOToken|SSO session|token has expired|TokenRetrievalError/i.test(
      input,
    )
  )
    return 'Your session expired. Sign in again with AWS CLI, then retry.'
  if (/AccessDenied|UnauthorizedOperation|not authorized|Forbidden/i.test(input))
    return 'Access denied. Check the selected role and account policy.'
  if (
    /InvalidClientTokenId|InvalidAccessKeyId|SignatureDoesNotMatch|Unable to locate credentials|Partial credentials/i.test(
      input,
    )
  )
    return 'AWS rejected the credentials. Check your profile or renew your sign-in.'
  if (/ServiceQuotaExceeded|LimitExceeded|Throttl/i.test(input))
    return 'AWS reported a service limit. Check the regional quota before retrying.'
  if (/Could not connect|timed out|EndpointConnection|SSL validation/i.test(input))
    return 'Could not reach AWS. Check the region, network and trusted certificate settings.'
  return 'AWS CLI could not finish. Verify your local profile and sign-in in a terminal.'
}

export type AwsRunner = (args: string[]) => Promise<string>
const run: AwsRunner = async (args) => {
  const cli = paths
    .map((path) => join(path, windows ? 'aws.exe' : 'aws'))
    .find((path) => {
      try {
        return statSync(path).isFile()
      } catch {
        return false
      }
    })
  if (!cli) throw Error(absent)
  return new Promise((resolve, reject) => {
    const child = execFile(
      cli,
      args,
      {
        env: awsEnvironment(),
        cwd: homedir(),
        windowsHide: true,
        timeout: 16_000,
        maxBuffer: 128 * 1024,
        encoding: 'utf8',
        shell: false,
      },
      (error, stdout, stderr) => {
        if (error)
          reject(
            Error(error.killed ? 'AWS CLI timed out. Check your sign-in and connection.' : awsDiagnostic(stderr)),
          )
        else resolve(stdout.trim())
      },
    )
    child.stdin?.end()
  })
}

export class AWSConnectionManager {
  constructor(private readonly invoke: AwsRunner = run) {}

  // Trusted backend only. The RPC below deliberately exposes no lifecycle operations.
  lifecycle(db: DatabaseSync, target: BrowserTarget) {
    return new AgentCoreLifecycle(db, target, this.invoke)
  }

  private async list() {
    const version = (await this.invoke(['--version'])).match(/^aws-cli\/(2\.\d+\.\d+)\b/)?.[1]
    if (!version) throw Error(absent)
    const output = await this.invoke(['configure', 'list-profiles', '--no-cli-pager'])
    const profiles = [...new Set(output.split(/\r?\n/).filter((p) => profileName.safeParse(p).success))]
    return { version, profiles }
  }

  async discover(): Promise<AwsProfiles> {
    const profiles = await this.list()
    // Input skeleton generation runs offline. An old CLI can verify STS without knowing AgentCore.
    const browserCLI = await this.invoke([
      'bedrock-agentcore',
      'get-browser-session',
      '--generate-cli-skeleton',
      'input',
      '--no-cli-pager',
    ])
      .then((value) => {
        const skeleton = JSON.parse(value)
        return 'browserIdentifier' in skeleton && 'sessionId' in skeleton
      })
      .catch(() => false)
    return { ...profiles, browserCLI }
  }

  async verify(profile: string, selectedRegion: string): Promise<AwsIdentity> {
    const parsed = z.enum(awsRegions).safeParse(selectedRegion)
    if (!parsed.success) throw Error('Select a supported AgentCore region.')
    if (!profileName.safeParse(profile).success || !(await this.list()).profiles.includes(profile))
      throw Error('Select an existing AWS profile and try again.')
    const region = parsed.data
    const selected = ['--profile', profile, '--no-cli-pager']
    const configured = await this.invoke(['configure', 'get', 'region', ...selected]).catch(() => '')
    const output = await this.invoke([
      'sts',
      'get-caller-identity',
      ...selected,
      '--region',
      region,
      '--endpoint-url',
      'https://sts.' + region + '.amazonaws.com',
      '--query',
      '{Account:Account,Arn:Arn}',
      '--output',
      'json',
    ])
    let result: unknown
    try {
      result = JSON.parse(output)
    } catch {
      throw Error('AWS returned an invalid identity response.')
    }
    const identity = z
      .object({ Account: z.string().regex(/^\d{12}$/), Arn: z.string().max(512) })
      .safeParse(result)
    if (!identity.success) throw Error('AWS returned an invalid account or principal.')
    const { Account: account, Arn: arn } = identity.data
    if (arn === 'arn:aws:iam::' + account + ':root')
      throw Error('Choose a role or IAM Identity Center profile. Root access is unsupported.')
    const principal = arn.match(/^arn:aws:(sts|iam)::(\d{12}):(user|assumed-role|federated-user)\/([\w+=,.@/-]+)$/)
    if (!principal || principal[2] !== account || (principal[1] === 'iam') !== (principal[3] === 'user'))
      throw Error('AWS returned an unexpected principal. Check the account and role.')
    return {
      profile,
      account,
      arn,
      region,
      verifiedAt: Date.now(),
      defaultRegion: /^[a-z]{2}(-[a-z]+){1,3}-[1-9]\d?$/.test(configured) ? configured : undefined,
      principal:
        principal[3] === 'user'
          ? 'IAM user'
          : principal[3] === 'federated-user'
            ? 'Federated user'
            : principal[4].startsWith('AWSReservedSSO_')
              ? 'IAM Identity Center role'
              : 'Assumed role',
    }
  }
}

export async function awsRequest(input: unknown): Promise<unknown> {
  const parsed = request.safeParse(input)
  if (!parsed.success) throw Error('Unknown AWS operation or missing identity check confirmation.')
  const manager = new AWSConnectionManager()
  return parsed.data.action === 'discover'
    ? manager.discover()
    : manager.verify(parsed.data.profile, parsed.data.region)
}
