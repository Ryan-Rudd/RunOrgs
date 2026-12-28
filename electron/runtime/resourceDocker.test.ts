import { beforeEach, it, expect, vi } from 'vitest'
import { inspectDesktop, resizeDesktop } from './resourceDocker'
import { cli } from './dockerComputer'
vi.mock('./dockerComputer', () => ({ cli: vi.fn() }))
const name = 'runorgs-disposable',
  id = 'd'.repeat(64)
const before = id + ' 1000000000 1073741824 false true'
const after = id + ' 1500000000 1342177280 false true'
const docker = vi.mocked(cli)
beforeEach(() => docker.mockReset())
it('only targets the inspected container and keeps swap bounded during a live memory increase', async () => {
  docker.mockResolvedValueOnce(before).mockResolvedValueOnce(id).mockResolvedValueOnce(after)
  await expect(resizeDesktop(name, 1.5, 1280)).resolves.toEqual({ cpu: 1.5, memory: 1280 })
  expect(docker.mock.calls[1]).toEqual([
    'update',
    '--cpus',
    '1.5',
    '--memory',
    '1280m',
    '--memory-swap',
    '1280m',
    id,
  ])
})
it('refuses arbitrary targets and live reductions, even if a stale measurement suggested idle memory', async () => {
  await expect(resizeDesktop('other', 1, 1024)).rejects.toThrow(/identity/)
  expect(docker).not.toHaveBeenCalled()
  docker.mockResolvedValueOnce(before)
  await expect(resizeDesktop(name, 1, 768)).rejects.toThrow(/restart/)
  expect(docker).toHaveBeenCalledTimes(1)
})
it('does not report success on stale or mismatched post-update limits', async () => {
  for (const line of [before, after.replace(id, 'c'.repeat(64)), after.replace('true', 'false')]) {
    docker.mockResolvedValueOnce(before).mockResolvedValueOnce(id).mockResolvedValueOnce(line)
    await expect(resizeDesktop(name, 1.5, 1280)).rejects.toThrow(/verify/)
  }
})
it('captures child OOM kills and tolerates providers without memory.events', async () => {
  docker.mockResolvedValueOnce(before).mockResolvedValueOnce('oom 5\noom_kill 3\n')
  await expect(inspectDesktop(name)).resolves.toMatchObject({ oom: 3, running: true, memory: 1024 })
  docker.mockResolvedValueOnce(before).mockRejectedValueOnce(Error('No file'))
  await expect(inspectDesktop(name)).resolves.toMatchObject({ oom: 0 })
})
