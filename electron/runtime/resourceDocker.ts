import { cli } from './dockerComputer'
import type { Allocation } from '../../src/workstations/resources'
const mib = 2 ** 20
function nameOf(name: string) {
  if (!/^runorgs-[a-z0-9-]{1,90}$/.test(name)) throw Error('Invalid computer identity.')
  return name
}
async function inspect(name: string) {
  const line = await cli(
    'inspect',
    '--type',
    'container',
    '--format',
    '{{.Id}} {{.HostConfig.NanoCpus}} {{.HostConfig.Memory}} {{.State.OOMKilled}} {{.State.Running}}',
    nameOf(name),
  )
  const [id, cpus, memory, killed, running] = line.split(/\s+/)
  if (
    !/^[a-f0-9]{64}$/.test(id) ||
    !Number.isFinite(Number(cpus)) ||
    !Number.isFinite(Number(memory)) ||
    Number(memory) <= 0 ||
    Number(cpus) <= 0 ||
    !['true', 'false'].includes(running)
  )
    throw Error('The runtime did not return verifiable resource limits.')
  return {
    id,
    cpu: Number(cpus) / 1e9,
    memory: Number(memory) / mib,
    oom: Number(killed === 'true'),
    running: running === 'true',
  }
}
export async function inspectDesktop(name: string) {
  const reading = await inspect(name)
  if (reading.running) {
    // Prefer cgroup v2 event counters, including a child killed while the desktop survives.
    const events = await cli('exec', reading.id, 'cat', '/sys/fs/cgroup/memory.events').catch(() => '')
    const kills = Number(events.match(/^oom_kill\s+(\d+)/m)?.[1])
    if (Number.isSafeInteger(kills)) reading.oom = Math.max(kills, reading.oom)
  }
  return { cpu: reading.cpu, memory: reading.memory, oom: reading.oom, running: reading.running }
}

/** No live memory reductions. Target the inspected container ID across restarts. */
export async function resizeDesktop(name: string, cpu: number, memory: number): Promise<Allocation> {
  if (
    !Number.isInteger(cpu * 2) ||
    cpu < 0.5 ||
    cpu > 16 ||
    !Number.isInteger(memory) ||
    memory < 512 ||
    memory > 16384
  )
    throw Error('Invalid desktop allocation.')
  const before = await inspect(name)
  if (!before.running) throw Error('The desktop is no longer running.')
  if (memory < before.memory) throw Error('Reduce memory only at a safe restart.')
  const args = ['update', '--cpus', String(cpu)]
  if (memory > before.memory) args.push('--memory', memory + 'm', '--memory-swap', memory + 'm')
  await cli(...args, before.id)
  const after = await inspect(name)
  if (!after.running || after.id !== before.id || after.cpu !== cpu || after.memory !== memory)
    throw Error('The runtime did not verify the new allocation.')
  return { cpu: after.cpu, memory: after.memory }
}
