// Opt-in live read of public Wikipedia. Temporary employee home only.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
const base = resolve('qa/guest-browser')
await mkdir(base, { recursive: true })
const out = await mkdtemp(join(base, 'probe-'))
console.log('Evidence', out)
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
const { GuestBrowser, DockerComputer, optional, docker, localEngine } = createRequire(import.meta.url)(outfile)
const name = 'runorgs-firefox-' + randomUUID()
const allowed = ['www.wikipedia.org', 'en.wikipedia.org', 'upload.wikimedia.org', 'thumb.wikimedia.org']
const policies = [{ mode: 'approved', approved: allowed, blocked: [] }]
const directory = 'runorgs-computer:runorgs-v2'
const vm = new DockerComputer(name, { image: directory, network: true })
const host = await localEngine()
const driver = new GuestBrowser(docker, host, name)
const context = { session: 'public', taskId: randomUUID() }
const step = async (action) => {
  const result = await driver.step(action, policies, undefined, undefined, context)
  console.log(
    action.op,
    result.url,
    result.handoff ?? result.title,
    result.canSearch,
    result.headings.slice(0, 5),
    result.links.length,
    result.actions,
    result.text.length,
  )
  const shot = await vm.request({ op: 'frame', quality: 85 })
  await writeFile(join(out, action.op + '.jpg'), Buffer.from(shot.image, 'base64'))
  return result
}
assert.equal(await optional('volume', 'inspect', name), undefined)
await vm.provision()
try {
  await vm.start(2, 2048)
  await vm.setNetwork(policies)
  const view = await step({ op: 'navigate', url: 'https://www.wikipedia.org/' })
  assert(view.canSearch)
  const article = await step({ op: 'search', query: 'Boca Raton, Florida' })
  assert.match(article.url, /^https:\/\/en\.wikipedia\.org\/wiki\/Boca_Raton,_Florida/)
  assert(article.headings.includes('History'))
  const history = await step({ op: 'section', heading: 'History' })
  assert.ok(/Incorporated[^\n]*1925/.test(history.text), 'Expected the article infobox date')
  assert(history.actions.some((a) => a.includes('contents link')))
  await step({ op: 'scroll', direction: 'down' })
  const prior = await step({ op: 'observe' })
  assert(prior.links.length)
  const link = prior.links.find((l) => l.label.length >= 4 && /^[a-z ]+$/i.test(l.label))
  assert(link)
  const linked = await step({ op: 'click', id: link.id })
  assert(linked.title)
  await assert.rejects(driver.step({ op: 'click', id: link.id }, policies, undefined, undefined, context))
  const fresh = await driver.step(
    { op: 'navigate', url: 'https://www.wikipedia.org/' },
    policies,
    undefined,
    undefined,
    { session: 'public', taskId: randomUUID() },
  )
  assert(fresh.canSearch)
  console.log('PASS public Firefox', vm.networkStatus())
} finally {
  driver.close()
  await vm.stop()
  await vm.remove([])
}
