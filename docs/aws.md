# Bring your own AWS account

[RunOrgs](../README.md) · [Connection manager](../electron/runtime/aws.ts) · [Browser stack](../infra/aws/browser.json)

Local RunOrgs works without AWS. The desktop app can discover local AWS profiles, verify an identity with STS and produce a CloudFormation template for review. AWS bills the owner of the account for services they deploy. **Connecting or downloading a template starts no cloud resources.**

| Capability          | This build                                                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profile discovery   | Reads names through AWS CLI v2. Checks for a local AgentCore session command using its offline input schema.                                                     |
| Identity check      | Explicit STS request from the control service. Requires your signed-in profile.                                                                                  |
| Browser permissions | Downloadable CloudFormation template. Target account, quotas, effective permissions and stack creation require independent review.                               |
| Browser lifecycle   | Backend library with offline tests for session ownership, automation controls, idle shutdown and reconciliation. Disabled in the desktop and worker interfaces.  |
| Hosted execution    | No AgentCore employee browser, signed viewing bridge, persistent browser profiles, EC2 desktop, cloud orchestrator, automatic deployment or billing integration. |

## Check your account

1. Install [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) in its standard location. RunOrgs looks in `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin` or the AWSCLIV2 folder under Windows Program Files.
2. Use an existing trusted shared profile, including a profile for an authorized role. For a new [IAM Identity Center profile](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sso.html), run `aws configure sso` in your terminal. Enter the start or issuer URL, SSO region and registration details provided by your administrator. Approve in your browser. Select the account and role, then use a new profile name. For an existing SSO profile, replace `PROFILE` in `aws sso login --profile PROFILE` with the profile name. A cancelled or expired sign-in can be retried there.
3. Open **My AWS account** in onboarding or **Infrastructure → AWS connections** in settings. Choose **Find AWS profiles**, then select a profile and region. The list uses a subset of [published AgentCore endpoints](https://docs.aws.amazon.com/general/latest/gr/bedrock_agentcore.html). Check the [regional feature matrix](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/agentcore-regions.html) and your [actual service quotas](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/bedrock-agentcore-limits.html) before planning capacity.
4. Choose **Verify identity with AWS**. Compare the returned account ID, principal ARN, profile and region with your intended account. [GetCallerIdentity](https://docs.aws.amazon.com/cli/latest/reference/sts/get-caller-identity.html) identifies the caller. It does not establish permission to start a browser, deploy a stack, access data or control costs. RunOrgs infers the role type from the ARN. Check the original authentication method in your AWS profile.
5. Choose **Confirm account** to save only the profile name, chosen region and a random workspace identifier in preferences. The principal and verification result stay in the current view. **Forget selection** clears the profile name and region. The workspace identifier stays stable for resource ownership. To end an AWS session, use your organization's sign-out procedure.

The [connection manager](../electron/runtime/aws.ts) uses the official AWS CLI's credential providers and signing. The CLI reads the selected shared profile under the control service user's home. It can invoke a configured external credential helper, so use profiles you control. RunOrgs does not accept AWS passwords, copy keys to Hermes, import shell credentials or support EC2 instance metadata here. Root principals are rejected. The app never runs the SSO configuration wizard or overwrites profiles.

If a profile is missing, check `aws configure list-profiles` in the same user account. Names may be up to 128 characters. Use letters, numbers, underscores and internal punctuation from `@.+-`. For an expired SSO token, sign in again. For access denial, check the role trust relationship and organization policy with your administrator. Older CLIs may support STS and lack AgentCore. Upgrade the CLI before using any AgentCore commands.

## Review a browser plan

Select **View deployment plan** after confirming an account. Set sessions per month and minutes per session. The calculator follows the [AWS Browser pricing example](https://aws.amazon.com/bedrock/agentcore/pricing/) with these assumptions.

| Input   | Example value                                                      |
| ------- | ------------------------------------------------------------------ |
| Memory  | 4 GB throughout at USD 0.00945 per GB-hour                         |
| CPU     | 2 vCPUs at USD 0.0895 per vCPU-hour, active 20–100% of the session |
| Example | 100 sessions × 10 minutes gives about USD 1.23–3.61 per month      |

These are scenario estimates. Verify current regional rates, data transfer, taxes and any storage or logging costs separately. There is no spending cap or billing query.

**Download template** creates a local JSON copy of the [browser module](../infra/aws/browser.json). It includes workspace, organization and environment IDs as parameter defaults, plus account and region metadata. Treat those identifiers as private. Metadata does not enforce where a template is deployed.

For a new stack, the module proposes two additions and zero changes or removals.

- One dedicated [custom browser](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-bedrockagentcore-browsercustom.html) with public internet egress and five ownership tags. No inbound debugging port, profile storage, session recording or browser execution role is configured.
- One unattached managed policy. It grants a narrow set of lifecycle actions on the browser ARN with matching ownership tags. The [service authorization reference](https://docs.aws.amazon.com/service-authorization/latest/reference/list_bedrock-agentcore.html) lists the supported resource types. The policy omits account-wide listing, data stream connections and rights to create, retag or delete browsers.

Deploying this module alone does not connect employees to AWS. If independently evaluating it, ask your AWS administrator to review a new CloudFormation change set in the correct account and region, including IAM capabilities, browser and policy creation, tagging, replacement and deletion permissions. Keep deployment privileges separate from the runtime role. Execute only after explicit approval. Verify the completed stack, its exact stack ID, the browser ARN and status, all five tags and the policy ARN. Retain these identifiers alongside the approved plan. Avoid attaching the policy to a general employee role.

## Session isolation and cleanup

The [lifecycle library](../electron/runtime/awsBrowser.ts) is for a trusted backend with a dedicated deployed browser. It is intentionally outside the renderer's AWS request allowlist. It requires a short-lived approval for one account, company, employee and browser. The caller remains responsible for authenticating the owner, checking the budget and enforcing policy. Each dedicated browser permits one RunOrgs lease per control database. AWS or other programs can create sessions independently.

The library records a SQLite reservation before [starting a session](https://docs.aws.amazon.com/bedrock-agentcore/latest/APIReference/API_StartBrowserSession.html) with a unique client token and a ten-minute AWS lifetime. It stores receipt, employee, account-scoped browser ARN, ownership IDs, session ID and timestamps. It checks the ARN, resource tags, session name and ID before changing or stopping a session. It verifies [automation stream changes](https://docs.aws.amazon.com/cli/latest/reference/bedrock-agentcore/update-browser-stream.html) by querying session state. A caller can start the reconciliation monitor on startup. It checks at 30-second intervals and requests shutdown after two minutes without a confirmed control change. Only a verified terminated session releases its lease. The desktop does not instantiate this monitor or provision remote sessions.

A missing start response, changed tags or unconfirmed termination requires manual review. A process crash stops local monitoring. The requested AWS lifetime is the fallback. Never start a replacement simply because the local view lost its connection.

1. Review the original stack ID, account, region, browser ARN and tags. Check sessions in AWS against the recorded receipt and employee. Investigate any mismatch before taking action.
2. Confirm the exact sessions to stop and verify termination in AWS. Inspect any separately configured profile storage, recordings, logs, network resources or shared roles. They may retain data and incur charges.
3. With explicit removal approval, detach the generated policy from any role you attached it to. Delete only the reviewed stack. Never sweep resources by name or tag alone.
4. Check the stack events and deletion result, then verify the browser and policy are gone and review any remaining charges. Preserve the receipts and any failed deletion details until resolved.

## What remains for a live browser

Hermes would need a restricted, authenticated per-worker CDP connection. A plain AgentCore endpoint is insufficient. [Live View](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/browser-dcv-integration.html) uses AWS DCV and a short-lived SigV4-presigned URL. An approved backend would need to issue that session-specific URL without exposing AWS credentials. [Browser profiles](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/browser-profiles.html) require additional permissions, retention rules, explicit save and restore, and storage cost review. None of these capabilities is silently substituted with a demo browser.

Run the offline tests with `npx vitest run electron/runtime/aws.test.ts electron/runtime/awsUi.test.ts`. The suite uses a fixture CLI, in-memory SQLite and a mocked desktop bridge. It makes no live AWS calls.
