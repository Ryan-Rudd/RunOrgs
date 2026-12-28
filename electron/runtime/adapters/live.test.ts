import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { it, expect } from 'vitest'
import { Service } from '../service'
import type { ExecutionOrg, Connection } from '../types'
import { localDigest } from './local'

const checkout = process.env.RUNORGS_TEST_HERMES
const endpoint = process.env.RUNORGS_TEST_OLLAMA
const model = process.env.RUNORGS_TEST_MODEL
it.skipIf(!checkout || !endpoint || !model)(
  'compares the two daemon workers with the same real local model on synthetic, text-only requests',
  async () => {
    const route = { model: model!, provider: 'Ollama', endpoint }
    const digest = await localDigest(route, new AbortController().signal)
    if (!digest) throw Error('The test requires installed, non-cloud Ollama weights on loopback.')
    const root = await mkdtemp(join(tmpdir(), 'runorgs-live-adapters-'))
    const service = new Service(root)
    const org: ExecutionOrg = {
      id: 'adapter-lab',
      name: 'Test Lab',
      timezone: 'UTC',
      autonomy: 'Advisory',
      policies: [],
      settings: { execution: 'hermes', intelligenceEnabled: false },
      employees: [
        {
          id: 'worker',
          name: 'Sam',
          role: 'Assistant',
          status: 'Idle',
          profile: { runtimeQuality: process.env.RUNORGS_TEST_QUALITY === 'thorough' ? 'thorough' : 'balanced' },
          permissions: { computer: false, files: false, browse: false, communication: false, delegate: false },
        },
      ],
    }
    try {
      await service.request('select', { checkout })
      const approved = (await service.request('configure', route)) as Connection
      expect(approved.localDigest).toBe(digest)
      await service.request('sync', [org])
      const queued = [
        [
          'Across these three fictional boxes, only the blue box contains a spoon. Which box contains the spoon? Reply with only the color.',
          /\bblue\b/i,
        ],
        [
          'Sort three words alphabetically and reply with only the sorted words. Words are pear, apple, plum.',
          /apple[\s\S]+pear[\s\S]+plum/i,
        ],
      ] as const
      for (const [i, [text, expected]] of queued.entries())
        for (const runtime of i ? ['local', 'hermes'] : ['hermes', 'local']) {
          const id = randomUUID()
          const started = Date.now()
          await service.request('enqueue', {
            id,
            orgId: org.id,
            employeeId: 'worker',
            conversationId: randomUUID(),
            runtime,
            text,
            title: 'Comprehension check',
          })
          const read = () => service.coordinator.ledger.job(id, org.id)
          service.coordinator.tick()
          while (['running', 'queued'].includes(read().status) && Date.now() - started < 125000) {
            await sleep(100)
            service.coordinator.tick()
          }
          const job = read()
          console.info(
            JSON.stringify({
              runtime,
              question: i + 1,
              ms: Date.now() - started,
              tokens: job.usage,
              quality: expected.test(job.result || ''),
            }),
          )
          expect(job.status, job.error).toBe('completed')
          expect(job.runtime).toBe(runtime)
          expect.soft(job.result).toMatch(expected)
          if (runtime === 'local') expect(job.usage).toBeGreaterThan(0)
        }
    } finally {
      await service.close()
      await rm(root, { force: true, recursive: true })
    }
  },
  550000,
)
