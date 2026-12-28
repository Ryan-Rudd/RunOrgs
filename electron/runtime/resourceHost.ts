import { cpus, freemem, totalmem, tmpdir } from 'node:os'
import { statfs, readFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import type { Allocation, HostSafety, ResourceHost } from '../../src/workstations/resources'

const exec = promisify(execFile)
const mib = 2 ** 20
function counters() {
  const cores = cpus()
  return cores.reduce(
    (a, cpu) => {
      a.idle += cpu.times.idle
      a.total += Object.values(cpu.times).reduce((sum, n) => sum + n, 0)
      return a
    },
    { idle: 0, total: 0, count: cores.length },
  )
}
export type Physical = Pick<
  ResourceHost,
  | 'physical'
  | 'availableMemory'
  | 'availableCpu'
  | 'cpuPercent'
  | 'memoryPressure'
  | 'pressureSource'
  | 'diskFreeMiB'
  | 'diskTotalMiB'
>

/** The macOS percentage is an OS pressure indicator. It is not a free-byte reading. */
async function memory() {
  const free = Math.floor(freemem() / mib)
  try {
    if (process.platform === 'darwin') {
      const [pressure, vm] = await Promise.allSettled([
        exec('/usr/bin/memory_pressure', ['-Q'], { timeout: 1800, encoding: 'utf8' }),
        exec('/usr/bin/vm_stat', [], { timeout: 1800, encoding: 'utf8' }),
      ])
      const output = vm.status === 'fulfilled' ? vm.value.stdout : ''
      const page = Number(output.match(/page size of (\d+) bytes/)?.[1])
      const idle = Number(output.match(/Pages inactive:\s*(\d+)/)?.[1])
      const pages = Number(output.match(/Pages free:\s*(\d+)/)?.[1])
      const estimate = Math.floor(((idle + pages) * page) / mib)
      const percentage = pressure.status === 'fulfilled' ? Number(pressure.value.stdout.match(/(\d+)%/)?.[1]) : NaN
      if (Number.isFinite(percentage))
        return {
          availableMemory: Number.isFinite(estimate) ? Math.max(free, estimate) : free,
          memoryPressure:
            percentage < 8 ? ('critical' as const) : percentage < 15 ? ('elevated' as const) : ('normal' as const),
          pressureSource: Number.isFinite(estimate)
            ? 'macOS memory_pressure · free and inactive pages'
            : 'macOS memory_pressure · free pages',
        }
    }
    if (process.platform === 'linux') {
      const contents = await readFile('/proc/meminfo', 'utf8')
      const availableMemory = Math.floor(Number(contents.match(/MemAvailable:\s+(\d+)/)?.[1]) / 1024)
      const pressure = await readFile('/proc/pressure/memory', 'utf8').catch(() => '')
      const avg10 = Number(pressure.match(/full avg10=([0-9.]+)/)?.[1])
      if (Number.isFinite(availableMemory))
        return {
          availableMemory,
          memoryPressure: Number.isFinite(avg10)
            ? avg10 > 2
              ? ('critical' as const)
              : avg10 > 0.5
                ? ('elevated' as const)
                : ('normal' as const)
            : undefined,
          pressureSource: Number.isFinite(avg10) ? 'Linux MemAvailable and memory PSI' : 'Linux MemAvailable',
        }
    }
  } catch {
    /* Unsupported or restricted OS probes retain the free-memory lower bound. */
  }
  return { availableMemory: free, pressureSource: 'OS free memory' }
}
export class HostSampler {
  private prior = counters()
  private priorTime = performance.now()
  async read(root = tmpdir()): Promise<Physical> {
    // A single timer tick immediately after construction is not a utilization sample.
    const wait = 350 - (performance.now() - this.priorTime)
    if (wait > 0) await delay(wait)
    const sample = counters()
    this.priorTime = performance.now()
    const delta = sample.total - this.prior.total
    const cpuPercent =
      delta > 0 && sample.count === this.prior.count
        ? Math.max(0, Math.min(100, Math.round(100 - ((sample.idle - this.prior.idle) * 100) / delta)))
        : undefined
    this.prior = sample
    const [ram, fs] = await Promise.all([memory(), statfs(root).catch(() => undefined)])
    return {
      physical: { cpu: sample.count, memory: Math.floor(totalmem() / mib) },
      ...ram,
      cpuPercent,
      availableCpu: cpuPercent === undefined ? undefined : Math.round(sample.count * (100 - cpuPercent)) / 100,
      diskFreeMiB: fs ? Math.floor((fs.bavail * fs.bsize) / mib) : undefined,
      diskTotalMiB: fs ? Math.floor((fs.blocks * fs.bsize) / mib) : undefined,
    }
  }
}

/** Apply margins once to the raw provider limits. A busy host pauses admissions only. */
export function headroom(provider: Allocation, host: Physical, s: HostSafety, real = true): ResourceHost {
  if (
    !Number.isFinite(provider.cpu) ||
    !Number.isFinite(provider.memory) ||
    provider.cpu <= 0 ||
    provider.memory <= 0
  )
    throw Error('Unable to determine runtime capacity.')
  const cpu = Math.min(provider.cpu, host.physical?.cpu || provider.cpu)
  const memory = Math.min(provider.memory, host.physical?.memory || provider.memory)
  const usable = real
    ? {
        cpu: Math.max(0, Math.floor((cpu - s.reserveCpu) * 2) / 2),
        memory: Math.max(0, Math.floor(memory - Math.max(s.reserveMemory, Math.ceil(memory * 0.1)))),
      }
    : provider
  let warning: string | undefined
  if (host.diskFreeMiB !== undefined && host.diskFreeMiB < s.minDiskMiB)
    warning = 'Host disk space is below the safety margin.'
  else if (host.memoryPressure === 'critical') warning = 'Host memory pressure is critical. Waiting for recovery.'
  else if (host.availableMemory !== undefined && host.availableMemory < s.reserveMemory)
    warning = 'Available host memory is below the safety margin.'
  else if ((host.cpuPercent || 0) >= 96) warning = 'Host CPU is saturated. Waiting for capacity.'
  return { at: Date.now(), provider, ...host, usable, warning }
}
