import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { workerConfiguration } from './acpClient'
import { acpLauncher } from './acpLauncher'
import { hermesPython, isolatedEnv, verifySource } from './discovery'
import { runHermes, type HermesInput } from './hermes'

const model = 'gpt-6.3-astra'
const route = {
  provider: 'openai',
  apiMode: 'codex_responses',
  endpoint: 'https://api.openai.com/v1',
  apiKey: 'test-placeholder',
}
const instructions = 'Synthetic test worker.'
const efforts = ['low', 'medium', 'high', 'xhigh', 'max'] as const

it('includes only an explicit per-turn effort on the private worker pipe', () => {
  const config = { model, instructions }
  expect(JSON.parse(workerConfiguration(config, route))).toEqual({ ...config, ...route })
  for (const reasoningEffort of efforts) {
    const input = { ...config, reasoningEffort }
    expect(JSON.parse(workerConfiguration(input, route))).toEqual({ ...input, ...route })
  }
})

it.each([
  ['OpenAI', model, 'ultra'],
  ['OpenAI', model, 'minimal'],
  ['OpenAI', 'gpt-5.4', 'high'],
  ['OpenAI', model + '-other', 'low'],
  ['openai-codex', model, 'ultra'],
  ['Custom', model, 'medium'],
  ['Ollama', model, 'xhigh'],
])('rejects unsupported %s / %s / %s before opening any worker', async (provider, model, reasoningEffort) => {
  await expect(
    runHermes({
      provider,
      model,
      reasoningEffort,
      instructions,
      prompt: 'test',
      signal: new AbortController().signal,
    } as HermesInput),
  ).rejects.toThrow(/supported reasoning effort/)
})

// No socket, server or provider credentials. Exercise the pinned worker factory
// and its Responses kwargs, then capture the SDK-serialized body in memory.
const checkout = process.env.RUNORGS_TEST_HERMES
it
  .skipIf(!checkout)
  .each([route, { ...route, provider: 'openai-codex', endpoint: 'https://chatgpt.com/backend-api/codex' }])(
  'serializes supported efforts on the pinned Hermes $provider transport without networking',
  async (route) => {
    const home = await mkdtemp(join(tmpdir(), 'runorgs-effort-'))
    try {
      const env = isolatedEnv(home, join(home, '.hermes'))
      await verifySource(checkout!, home, env)
      const probe = String.raw`
import sys, socket
def offline(event, args):
    if event in {"socket.getaddrinfo", "socket.connect", "socket.sendto"}:
        raise PermissionError("Offline fixture")
sys.addaudithook(offline)
socket.getaddrinfo = lambda *_args, **_kwargs: [(2, 1, 6, "", ("127.0.0.1",443))]
import acp, httpx
from openai import OpenAI
from uuid import uuid4
def capture(request):
    body = json.loads(request.content)
    print(json.dumps([str(request.url), body["model"], body["reasoning"]["effort"], body.get("tools", [])]))
    return httpx.Response(200, json={"object":"response","output":[]})

async def inspect_worker(server, **options):
    agent = server.session_manager._make_agent(session_id=str(uuid4()), cwd=os.getcwd())
    kwargs = agent._build_api_kwargs([{"role":"user","content":"Test."}])
    with httpx.Client(transport=httpx.MockTransport(capture)) as client:
        OpenAI(base_url=agent.base_url,api_key=cfg["apiKey"],http_client=client).responses.create(**kwargs)

acp.run_agent = inspect_worker
for _ in range(int(sys.argv[3])):
    exec(sys.argv[2])
`
      const levels = [...efforts, undefined]
      const result = execFileSync(
        hermesPython(checkout!),
        ['-I', '-B', '-u', '-c', probe, checkout!, acpLauncher, String(levels.length)],
        {
          env,
          cwd: home,
          encoding: 'utf8',
          timeout: 30000,
          input:
            levels
              .map((reasoningEffort) => workerConfiguration({ model, instructions, reasoningEffort }, route))
              .join('\n') + '\n',
        },
      )
      const bodies = result
        .split('\n')
        .filter((s) => s.startsWith('['))
        .map((s) => JSON.parse(s))
      expect(bodies).toEqual(levels.map((level) => [route.endpoint + '/responses', model, level ?? 'medium', []]))
    } finally {
      await rm(home, { recursive: true, force: true })
    }
  },
  40000,
)
