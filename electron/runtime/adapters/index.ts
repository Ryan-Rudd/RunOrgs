import { runHermes, type HermesInput, type HermesResult } from '../hermes'
import type { Connection, RuntimeDescription, RuntimeId, LiveJob } from '../types'
import { localReady, runLocal } from './local'
export { recentLocal, selectRuntime, validateRuntime, validateRuntimePreferences } from './routing'
export { localDigest, localReady } from './local'

export type RuntimeTaskInput = HermesInput &
  Pick<LiveJob, 'runtime' | 'runtimeFallback' | 'runtimeQuality'> &
  Pick<Connection, 'localDigest'>

/** The daemon owns session storage, timeouts, cancellation and policy. A
 * worker consumes compiled text, emits deltas, and returns a final receipt.
 * A blank sessionId explicitly declares a stateless turn. */
export interface EmployeeRuntimeAdapter {
  capabilities: Omit<RuntimeDescription, 'ready' | 'reason'>
  validate(connection: Connection): string | undefined
  execute(input: RuntimeTaskInput): Promise<HermesResult>
}

const common = {
  platforms: ['darwin', 'linux', 'win32'],
  tools: 'Structured proposals only. RunOrgs applies employee policies and approval checks.',
  computer: 'Via the RunOrgs desktop broker only. No native host control.',
  streaming: true,
  cost: 'Token counts when reported. Monetary charges depend on provider billing.',
}

const registry: Record<RuntimeId, EmployeeRuntimeAdapter> = {
  hermes: {
    capabilities: {
      ...common,
      id: 'hermes',
      name: 'Hermes Agent',
      version: '0.17.0 · ACP',
      models: 'Verified Infrastructure model through the pinned Hermes worker.',
      authentication: 'Approved connection only. Private worker environment.',
      sessions: 'ACP conversation handles scoped by company, employee and model route.',
      cancellation: 'Abort the ACP turn and terminate the worker.',
      limitations: 'Requires the trusted Hermes installation. Native worker actions are restricted.',
    },
    validate: (r) => (r.ready ? undefined : 'Connect a verified model in Infrastructure.'),
    execute: runHermes,
  },
  local: {
    capabilities: {
      ...common,
      id: 'local',
      name: 'RunOrgs Local',
      version: '1 · Ollama chat',
      models: 'Installed Ollama GGUF text models on the execution host.',
      authentication: 'Verified loopback route without a key. Model digest rechecked per turn.',
      sessions: 'Stateless. Receives only approved context from the assignment compiler.',
      cancellation: 'Aborts the request and stops accepting output. Server cleanup is provider-dependent.',
      limitations: 'No cloud models, native tool calls, binary inputs or automatic retries.',
    },
    validate: (r) => (localReady(r) ? undefined : 'Verify an installed local Ollama model in Infrastructure.'),
    execute: runLocal,
  },
}

export function describeRuntimes(connection: Connection): RuntimeDescription[] {
  return Object.values(registry).map((adapter) => {
    const reason = adapter.validate(connection)
    return { ...adapter.capabilities, ready: !reason, reason }
  })
}

export async function runEmployee(input: RuntimeTaskInput) {
  const id = input.runtime ?? 'hermes'
  if (!Object.hasOwn(registry, id)) throw Error('Unsupported employee runtime.')
  const adapter = registry[id]
  input.signal.throwIfAborted()
  const issue = adapter.validate({ ...input, ready: true })
  if (issue) throw Error(issue)
  // Never replay on a second worker after a failed or interrupted attempt.
  const guidance =
    input.runtimeQuality === 'thorough'
      ? '\nIndependently check each constraint against your answer before returning it. Compare structured results element by element. Keep the requested format. Do not include hidden reasoning.'
      : input.runtimeQuality === 'fast'
        ? '\nFavor a brief direct answer while preserving required details, checks and format.'
        : ''
  return adapter.execute(guidance ? { ...input, instructions: input.instructions + guidance } : input)
}
