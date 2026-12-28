import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { expect, it, vi } from 'vitest'
import { validateDesktopFrame, workerConfiguration } from './acpClient'
import { acpLauncher } from './acpLauncher'
import { runEmployee } from './adapters'
import { hermesPython, isolatedEnv, verifySource } from './discovery'
import { runHermes, type HermesInput } from './hermes'

const checkout = process.env.RUNORGS_TEST_HERMES
async function sample(width = 320) {
  const image = await sharp({ create: { width, height: 200, channels: 3, background: '#fc8460' } })
    .jpeg()
    .toBuffer()
  return image.toString('base64')
}

it('requires positive provider metadata and broker JPEGs before launching a worker', async () => {
  const desktopFrame = await sample()
  const input = {
    vision: true,
    provider: 'Ollama',
    desktopFrame,
    signal: new AbortController().signal,
  } as HermesInput
  for (const provider of ['Ollama', 'openai-codex']) {
    expect(() => validateDesktopFrame({ ...input, provider })).not.toThrow()
    for (const vision of [false, undefined]) {
      await expect(runHermes({ ...input, provider, vision })).rejects.toThrow(/verified vision/)
    }
  }
  await expect(runHermes({ ...input, provider: 'Custom' })).rejects.toThrow(/verified vision/)
  await expect(
    runEmployee({ ...input, runtime: 'local', localDigest: 'a'.repeat(64), model: 'fixture' }),
  ).rejects.toThrow(/require Hermes/)
  for (const value of [
    '',
    desktopFrame.slice(0, -4),
    'data:image/jpeg;base64,' + desktopFrame,
    '/9j/' + 'A'.repeat(4000000),
    desktopFrame + '!',
    await sample(1281),
  ]) {
    await expect(runHermes({ ...input, desktopFrame: value })).rejects.toThrow(/valid JPEG/)
  }
})

async function noImageOnDisk(root: string, frame: string) {
  for (const f of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue
    const data = await readFile(join(f.parentPath, f.name))
    for (const marker of [
      'data:image/jpeg',
      frame.slice(0, 80),
      Buffer.from(frame, 'base64').subarray(0, 64),
      'synthetic-observation-marker',
    ]) {
      expect(data.includes(marker), f.name).toBe(false)
    }
  }
}

it.skipIf(!checkout)(
  'sends the reviewed pixels through real pinned ACP to a loopback SSE provider without retaining them',
  async () => {
    const root = await mkdtemp(join(tmpdir(), 'runorgs-vision-'))
    const desktopFrame = await sample()
    const onText = vi.fn()
    const cancel = new AbortController()
    const events: string[] = []
    const requests: { messages: { role: string; content: unknown }[]; tools?: unknown[] }[] = []
    const server = createServer(async (req, res) => {
      if (req.method !== 'POST' || req.url !== '/v1/chat/completions') {
        res.writeHead(404).end()
        return
      }
      let raw = ''
      for await (const data of req) raw += data
      requests.push(JSON.parse(raw))
      if (requests.length === 3) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: { message: 'Invalid API key ' + desktopFrame } }))
        return
      }
      if (requests.length >= 4) {
        cancel.abort()
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      const chunks =
        requests.length === 1 ? ['Orange', ' panel.'] : [desktopFrame.slice(0, 11), desktopFrame.slice(11)]
      for (const part of [...chunks, '']) {
        res.write(
          'data: ' +
            JSON.stringify({
              id: 'chatcmpl-fixture',
              model: 'fixture-128k',
              object: 'chat.completion.chunk',
              created: 1700000000,
              choices: [{ index: 0, delta: part ? { content: part } : {}, finish_reason: part ? null : 'stop' }],
            }) +
            '\n\n',
        )
      }
      res.end('data: [DONE]\n\n')
    })
    try {
      await new Promise<void>((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
      const address = server.address()
      if (!address || typeof address === 'string') throw Error('No loopback fixture')
      const input: HermesInput = {
        root,
        checkout: checkout!,
        provider: 'Ollama',
        endpoint: 'http://127.0.0.1:' + address.port,
        model: 'fixture-128k',
        vision: true,
        desktopFrame,
        instructions: 'Read this synthetic screenshot.',
        prompt: 'synthetic-observation-marker',
        orgId: 'org',
        employeeId: 'employee',
        conversationId: 'thread',
        sessionId: 'never-resume-this',
        onText,
        onEvent: (event, detail) => events.push(event, detail),
        signal: AbortSignal.timeout(135_000),
      }
      const result = await runHermes(input)
      expect(result).toMatchObject({ text: 'Orange panel.', sessionId: '' })
      expect(requests).toHaveLength(1)
      expect(requests[0].tools ?? []).toHaveLength(0)
      expect(requests[0].messages.at(-1)).toMatchObject({
        role: 'user',
        content: [
          { type: 'text', text: expect.stringContaining(input.prompt) },
          { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + desktopFrame } },
        ],
      })
      expect(JSON.stringify(requests[0]).split(desktopFrame)).toHaveLength(2)
      expect(onText.mock.calls).toEqual([['Orange panel.']])
      onText.mockClear()
      await expect(runHermes(input)).rejects.toThrow(/image data/)
      expect(requests).toHaveLength(2)
      await expect(runHermes(input)).rejects.toThrow(/^The model provider rejected authorization\./)
      expect(requests).toHaveLength(3)
      await expect(
        runHermes({ ...input, signal: AbortSignal.any([input.signal, cancel.signal]) }),
      ).rejects.toMatchObject({ name: 'AbortError' })
      expect(requests).toHaveLength(4)
      expect(onText).not.toHaveBeenCalled()
      expect(events.join('')).not.toContain(desktopFrame.slice(0, 64))
      await noImageOnDisk(root, desktopFrame)
    } finally {
      server.closeAllConnections()
      server.close()
      await rm(root, { recursive: true, force: true })
    }
  },
  150_000,
)

// Serialize a real Responses SDK request, with sockets and credential loading
// disabled. Avoid a billable cloud call and test the exact bytes in memory.
it.skipIf(!checkout)(
  'attaches a single non-stored Codex input_image without mutating ACP history',
  async () => {
    const home = await mkdtemp(join(tmpdir(), 'runorgs-codex-vision-'))
    const desktopFrame = await sample()
    const route = {
      provider: 'openai-codex',
      apiMode: 'codex_responses',
      endpoint: 'https://chatgpt.com/backend-api/codex',
      apiKey: 'fixture-only',
    }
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
    assert frame not in json.dumps(cfg)
    user = body["input"][-1]
    assert user["role"] == "user"
    assert user["content"][-1] == {"type": "input_image", "image_url": "data:image/jpeg;base64," + frame}
    assert request.content.count(frame.encode()) == 1
    print(json.dumps([str(request.url),body.get("store"),body.get("tools",[])]))
    assert body["stream"] is True
    events = [
        {"type":"response.output_text.delta","delta":"Orange."},
        {"type":"response.completed","response":{"id":"synthetic","status":"completed"}},
    ]
    return httpx.Response(200, headers={"content-type":"text/event-stream"},
        content="".join("data: " + json.dumps(event) + "\n\n" for event in events))

async def inspect_worker(server, **options):
    agent = server.session_manager._make_agent(session_id=str(uuid4()), cwd=os.getcwd())
    history = [{"role":"user","content":"synthetic-observation-marker"}]
    kwargs = agent._build_api_kwargs(history)
    kwargs = agent._get_transport().preflight_kwargs(kwargs,allow_stream=False)
    def client(**_kwargs):
        return OpenAI(base_url=agent.base_url,api_key=cfg["apiKey"],
            http_client=httpx.Client(transport=httpx.MockTransport(capture)))
    agent._create_request_openai_client = client
    result = agent._interruptible_streaming_api_call(kwargs)
    assert result.output[0].content[0].text == "Orange."
    assert frame not in json.dumps(history)
    assert frame not in json.dumps(kwargs)
    try:
        agent._observation_request(kwargs)
    except RuntimeError:
        pass
    else:
        raise AssertionError("Observation was replayable")
acp.run_agent = inspect_worker
exec(sys.argv[2])
`
      const result = execFileSync(
        hermesPython(checkout!),
        ['-I', '-B', '-u', '-c', probe, checkout!, acpLauncher],
        {
          env,
          cwd: home,
          encoding: 'utf8',
          timeout: 30000,
          input:
            workerConfiguration(
              { model: 'gpt-6.3-astra', instructions: 'Read the synthetic fixture.', desktopFrame },
              route,
            ) + '\n',
        },
      )
      expect(result).not.toContain(desktopFrame.slice(0, 48))
      expect(
        result
          .split('\n')
          .filter((s) => s.startsWith('['))
          .map((s) => JSON.parse(s)),
      ).toEqual([[route.endpoint + '/responses', false, []]])
      await noImageOnDisk(home, desktopFrame)
    } finally {
      await rm(home, { recursive: true, force: true })
    }
  },
  40000,
)
