// Exercise real Firefox storage with an isolated guest-loopback owner fixture.
// Only example.org goes through the network relay. No external login attempts.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
const base = resolve('qa/guest-browser')
await mkdir(base, { recursive: true })
const out = await mkdtemp(join(base, 'sign-in-'))
const outfile = join(out, 'bridge.cjs')
await build({
  stdin: {
    contents:
      "export * from './electron/runtime/dockerComputer';export {GuestBrowser} from './electron/runtime/guestBrowser'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile,
})
const { GuestBrowser, DockerComputer, cli, optional, docker, localEngine } = createRequire(import.meta.url)(
  outfile,
)
const name = 'runorgs-handoff-' + randomUUID()
const policies = [{ mode: 'approved', approved: ['example.org'], blocked: [] }]
const machine = new DockerComputer(name, { image: 'runorgs-computer:runorgs-v2', network: true })
const driver = new GuestBrowser(docker, await localEngine(), name)
const employee = { session: 'employee', taskId: randomUUID() }
const step = (action, ctx = employee) => driver.step(action, policies, () => {}, undefined, ctx)
const url = 'https://example.org/'
const key = (key) => machine.request({ op: 'input', kind: 'key', key })
const type = (text) => machine.request({ op: 'input', kind: 'text', text })
const until = async (expected) => {
  for (let n = 0; n < 90; n++) {
    const title = await cli('exec', name, 'xdotool', 'getactivewindow', 'getwindowname').catch(() => '')
    if (title.startsWith(expected)) return
    await delay(175)
  }
  throw Error('Expected local test state ' + expected)
}
const start = async () => {
  await machine.start(2, 2048)
  await machine.setNetwork(policies)
  await cli(
    'exec',
    '-d',
    name,
    'python3',
    '-I',
    '-c',
    String.raw`
from http.server import BaseHTTPRequestHandler,HTTPServer
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type","text/html")
        self.send_header("Cache-Control","no-store")
        self.end_headers()
        if "controlled=active" in self.headers.get("Cookie",""):
            page="<title>Missing fixture storage</title><script>if(localStorage.getItem('mode')==='fixture')document.title='Confirmed fixture'</script>"
        else:
            page="""<title>Owner fixture</title><input type=password autofocus>
<script>document.querySelector('input').onkeydown=e=>{
 if(e.key==='Enter'&&e.target.value.length===36){
 document.cookie='controlled=active; SameSite=Lax; Max-Age=3600; Path=/';
 localStorage.setItem('mode','fixture');location.reload();
 }}</script>"""
        self.wfile.write(page.encode())
HTTPServer(("127.0.0.1",8844),Handler).serve_forever()
`,
  )
}
const visitLocalAsOwner = async () => {
  await driver.drain()
  await delay(700)
  await key('ctrl+l')
  await type('http://127.0.0.1:8844/')
  await key('Return')
  await delay(400)
}
const stop = async () => {
  driver.close()
  await machine.stop()
}
// Give Firefox a chance to flush cookies and origin storage. Closing the
// container on a fixed timer can interrupt shutdown on a loaded host.
const quitFirefox = async () => {
  await key('ctrl+q')
  await cli(
    'exec',
    name,
    'python3',
    '-I',
    '-c',
    String.raw`
import time
from pathlib import Path
for _ in range(125):
    running=False
    for proc in Path('/proc').glob('[0-9]*/cmdline'):
        try:
            exe=proc.read_bytes().split(b'\0')[0].split(b'/')[-1]
            running |= exe in (b'firefox',b'firefox-esr')
        except FileNotFoundError:
            pass
    if not running:
        break
    time.sleep(.1)
else:
    raise SystemExit('Firefox did not finish closing the test profile')
`,
  )
}
assert.equal(await optional('volume', 'inspect', name), undefined)
await machine.provision()
try {
  await start()
  const entry = await step({ op: 'signIn', url })
  assert.equal(entry.handoff, 'sign-in')
  assert(!entry.title && !entry.text && !entry.links.length)
  await until('Example Domain')
  await visitLocalAsOwner()
  await until('Owner fixture')
  await type(randomUUID())
  await key('Return')
  await until('Confirmed fixture')
  const restricted = await step({ op: 'observe' })
  assert.equal(restricted.handoff, 'restricted')
  assert(!restricted.text && !restricted.title && !restricted.links.length)
  console.log('PASS owner-only local input and no private observations')
  await quitFirefox()
  await stop()
  await start()
  const resumed = await step({ op: 'navigate', url })
  assert.equal(resumed.title, 'Example Domain')
  await until('Example Domain')
  await visitLocalAsOwner()
  await until('Confirmed fixture')
  console.log('PASS same employee profile after recreation retained cookie and local storage')
  await quitFirefox()
  const anonymous = await step({ op: 'navigate', url }, { session: 'public', taskId: randomUUID() })
  assert.equal(anonymous.title, 'Example Domain')
  await until('Example Domain')
  await visitLocalAsOwner()
  await until('Owner fixture')
  console.log('PASS public task did not receive the persistent session')
} finally {
  await stop()
  await machine.remove([])
}
