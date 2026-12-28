// A disposable employee home, literal example.org GETs and no login data.
// Run after building runorgs-computer:runorgs-v2. No image pull or fallback.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { promisify } from 'node:util'
import { build } from 'esbuild'

const run = promisify(execFile)
const dir = await mkdtemp(join(tmpdir(), 'runorgs-website-'))
const name = 'runorgs-website-' + randomUUID()
const image = 'runorgs-computer:runorgs-v2'
const policy = (mode, approved = [], blocked = []) => ({ mode, approved, blocked })
let machine, provisioned
try {
  const entry = join(dir, 'guest.cjs')
  await build({
    entryPoints: ['electron/runtime/dockerComputer.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: entry,
  })
  const { DockerComputer, docker } = (await import(entry)).default
  machine = new DockerComputer(name, { image, network: true })
  const host = (await run(docker, ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'])).stdout.trim()
  assert.match(host, /^unix:\/\/\//)
  const cli = async (...args) => (await run(docker, ['--host', host, ...args], { timeout: 30000 })).stdout.trim()
  const guest = (...args) => cli('exec', name, ...args)
  const python = (code) => guest('python3', '-I', '-c', code)
  const key = (key) => machine.request({ op: 'input', kind: 'key', key })
  const title = () => guest('xdotool', 'getactivewindow', 'getwindowname').catch(() => '')
  const status = () => machine.networkStatus()
  const until = async (check, label) => {
    for (let tries = 0; tries < 80; tries++) {
      if (await check()) return
      await wait(300)
    }
    throw Error(
      'Timed out waiting for ' +
        label +
        '. ' +
        status().detail +
        ' (allowed ' +
        status().allowed +
        ', denied ' +
        status().denied +
        ')',
    )
  }
  const navigate = async (address) => {
    await key('ctrl+l')
    await machine.request({ op: 'input', kind: 'text', text: address })
    await key('Return')
  }
  assert.equal(await cli('volume', 'ls', '-q', '--filter', 'name=' + name), '')
  await machine.provision()
  provisioned = true
  await machine.start(1, 1536)
  console.log('Testing', image, machine.actual().digest)
  assert.equal(await cli('inspect', '--format', '{{.HostConfig.NetworkMode}}', name), 'none')
  // Docker Desktop may also expose inactive kernel tunnel devices.
  assert.equal(
    await python(`
from pathlib import Path
print(",".join(p.name for p in Path("/sys/class/net").iterdir() if p.is_dir() and int((p/"flags").read_text(),16)&1))
`),
    'lo',
  )
  await machine.setNetwork([policy('offline')])
  await machine.request({ op: 'app', app: 'browser' })
  await until(async () => /firefox/i.test(await title()), 'Firefox')
  await wait(1200)
  await navigate('https://example.org/')
  await until(async () => /problem|error|unavailable|connect/i.test(await title()), 'offline error page')
  assert.equal(status().allowed, 0)
  console.log('PASS  Offline Firefox could not load example.org. The only active interface is loopback.')

  const approved = policy('approved', ['example.org'])
  await machine.setNetwork([approved])
  assert.equal(status().state, 'ready')
  await navigate('https://example.org/')
  await until(async () => (await title()).startsWith('Example Domain'), 'real HTTPS Example Domain page')
  assert.ok(status().allowed > 0)
  const frame = await machine.request({ op: 'frame', width: 1280, quality: 92 })
  await mkdir('qa', { recursive: true })
  await writeFile('qa/workstation-website.jpg', Buffer.from(frame.image, 'base64'))
  console.log('PASS  Actual employee Firefox loaded Example Domain over the approved HTTPS relay.')

  const allowed = status().allowed
  const denied = status().denied
  await machine.setNetwork([approved, policy('custom', [], ['example.org'])])
  assert.equal(status().active, 0)
  await key('ctrl+shift+r')
  await until(
    async () => status().denied > denied && /problem|error|unavailable|connect/i.test(await title()),
    'company/employee restriction',
  )
  assert.equal(status().allowed, allowed)
  console.log('PASS  Employee block took effect on the live desktop and prevented a hard refresh.')
  await machine.setNetwork([policy('standard'), approved])
  await navigate('https://example.org/')
  await until(
    async () => status().allowed > allowed && (await title()).startsWith('Example Domain'),
    'renewed access in standard mode',
  )
  console.log('PASS  Standard access with an employee allowlist restored browsing on the same desktop.')
  // A fresh guest keeps the standard-mode check independent from browser
  // background traffic and from any cached or still-connected page.
  await machine.stop()
  await machine.start(1, 1536)
  const afterBrowser = status().allowed

  // The HTTP proxy is guest-local. No packet is sent to these infrastructure targets.
  await machine.setNetwork([policy('standard')])
  assert.equal(
    await python(`
import socket
for target in ("127.0.0.1:443","169.254.169.254:443","host.docker.internal:443","[::1]:443","example.org:2375"):
    with socket.create_connection(("127.0.0.1",17717),timeout=5) as proxy:
        proxy.sendall(("CONNECT "+target+" HTTP/1.1\\r\\n\\r\\n").encode())
        assert proxy.recv(512).startswith(b"HTTP/1.1 403")
print("blocked")
`),
    'blocked',
  )
  assert.equal(status().allowed, afterBrowser)
  console.log('PASS  Loopback, metadata, Docker host aliases, IPv6 literals and arbitrary ports were rejected.')
  assert.equal(
    await python(`
import http.client
client = http.client.HTTPSConnection("127.0.0.1", 17717, timeout=15)
client.set_tunnel("example.org", 443)
client.request("GET", "/")
response = client.getresponse()
assert response.status == 200 and b"Example Domain" in response.read(65536)
client.close()
print("verified")
`),
    'verified',
  )
  assert.ok(status().allowed > afterBrowser)
  await machine.setNetwork([policy('offline')])
  assert.equal(status().active, 0)
  assert.equal(status().state, 'offline')
  console.log('PASS  Standard mode completed a verified HTTPS request. Switching offline revoked all connections.')
} finally {
  try {
    if (provisioned) {
      await machine.stop(true)
      await machine.remove([])
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
