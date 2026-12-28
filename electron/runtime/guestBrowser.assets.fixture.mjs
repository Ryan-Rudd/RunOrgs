// Opt-in live smoke test. Disposable, empty Firefox profile. Do not reuse an
// owner's browser or provide credentials. No frames or page content saved.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
const base = resolve('qa/guest-browser')
await mkdir(base, { recursive: true })
const outfile = join(await mkdtemp(join(base, 'assets-')), 'test.cjs')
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
const { GuestBrowser, DockerComputer, optional, docker, localEngine } = createRequire(import.meta.url)(outfile)
const name = 'runorgs-assets-' + randomUUID()
const vm = new DockerComputer(name, { image: 'runorgs-computer:runorgs-v2', network: true })
const driver = new GuestBrowser(docker, await localEngine(), name)
const context = { session: 'employee', taskId: randomUUID() }
const online = [{ mode: 'standard', approved: [], blocked: [] }]
const offline = [{ mode: 'offline', approved: [], blocked: [] }]
const target = { op: 'navigate', url: 'https://example.org/' }
const step = (action, policy = online) =>
  driver.step(
    action,
    [...policy, { mode: 'approved', approved: [new URL(action.url).hostname], blocked: [] }],
    () => {},
    undefined,
    context,
  )

assert.equal(await optional('volume', 'inspect', name), undefined)
await vm.provision()
try {
  await vm.start(2, 2048)
  await vm.setNetwork(online)
  const failures = []
  for (const url of ['https://www.instagram.com/accounts/login/', 'https://github.com/login']) {
    const origin = new URL(url).origin
    try {
      const response = await step({ op: 'signIn', url })
      assert.equal(response.handoff, 'sign-in')
      assert.equal(response.text, '')
      assert.equal(response.title, '')
      // Fixture-only readiness probe. Return a single boolean from Firefox.
      // No screenshots, field values, form submissions or interaction.
      let loaded = false
      for (let i = 0; i < 40; i++) {
        loaded = await driver.transport.request('ExecuteScript', {
          script: `
          if(location.origin!==arguments[0]||document.visibilityState!=='visible')return false;
          const shown=selector=>Array.from(document.querySelectorAll(selector)).some(n=>
            n.getClientRects().length>0&&getComputedStyle(n).visibility==='visible'&&!n.disabled);
          return shown('input[type=password]')&&shown('input[type=text],input[type=email],input[autocomplete=username]');`,
          args: [origin],
          newSandbox: true,
          sandbox: 'default',
          line: 1,
          filename: 'empty-profile-readiness',
        })
        if (loaded === true) break
        await delay(500)
      }
      assert.equal(loaded, true)
      console.log('PASS', origin, 'visible public login controls', vm.networkStatus())
    } catch {
      failures.push(origin)
      console.log('UNVERIFIED', origin, vm.networkStatus())
    }
  }
  await vm.setNetwork(offline)
  assert.equal(vm.networkStatus().active, 0)
  await assert.rejects(step(target, offline))
  await vm.setNetwork(online)
  const result = await step(target)
  assert.equal(result.title, 'Example Domain')
  assert.ok(result.text.length)
  console.log('PASS live network revocation, denied navigation then recovery', vm.networkStatus())
  assert.deepEqual(failures, [])
} finally {
  driver.close()
  await vm.stop()
  await vm.remove([])
}
