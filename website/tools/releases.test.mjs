import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getReleases } from './releases.mjs'

const version = 'v1.2.3'
const base = 'https://github.com/Ryan-Rudd/RunOrgs/releases/download/' + version + '/'
function asset(name) {
  return { name, state: 'uploaded', size: 150000000, browser_download_url: base + name }
}
const mac = asset('RunOrgs-1.2.3-arm64-mac.zip')
const release = { draft: false, prerelease: false, tag_name: version, assets: [mac] }
const ok = () => new Response(null, { headers: { 'Content-Length': mac.size } })
const fixture = (data, check = ok) =>
  getReleases(async (url, opts) => (opts.method === 'HEAD' ? check(url) : Response.json(data)))

test('missing, unavailable or unpublished releases give source setup', async () => {
  assert.deepEqual(await getReleases(async () => new Response(null, { status: 404 })), [])
  assert.deepEqual(
    await getReleases(async () => {
      throw Error('offline')
    }),
    [],
  )
  for (const override of [{ draft: true }, { prerelease: true }, { assets: [] }, { tag_name: 'nightly' }]) {
    assert.deepEqual(await fixture({ ...release, ...override }), [])
  }
})

test('one verified architecture', async () => {
  assert.deepEqual(await fixture(release), [
    { platform: 'macOS', arch: 'arm64', version, type: 'ZIP', url: mac.browser_download_url },
  ])
})

test('multiple explicit platforms and architectures stay available for manual selection', async () => {
  const assets = [
    mac,
    asset('RunOrgs-mac-x64.dmg'),
    asset('RunOrgs.Setup.x64.exe'),
    asset('RunOrgs-amd64.AppImage'),
  ]
  const results = await fixture({ ...release, assets })
  assert.deepEqual(
    results.map(({ platform, arch }) => [platform, arch]),
    [
      ['macOS', 'arm64'],
      ['macOS', 'x64'],
      ['Windows', 'x64'],
      ['Linux', 'x64'],
    ],
  )
})

test('never advertise source archives, ambiguous architectures or foreign links', async () => {
  const assets = [
    asset('RunOrgs-source.zip'),
    asset('RunOrgs-source-arm64-mac.zip'),
    asset('RunOrgs-v1.2.0-arm64-mac.zip'),
    asset('RunOrgs-windows-arm64-mac.zip'),
    asset('RunOrgs-mac-arm64-sources.zip'),
    asset('RunOrgs-x64.zip'),
    asset('RunOrgs.Setup.1.2.3.exe'),
    asset('RunOrgs-x64-arm64.dmg'),
    { ...mac, state: 'new' },
    { ...mac, browser_download_url: 'https://example.org/other.zip' },
  ]
  const checked = []
  assert.deepEqual(await fixture({ ...release, assets }, (url) => checked.push(url)), [])
  assert.deepEqual(checked, [])
})

test('a broken URL or unexpected size or type suppresses only that asset', async () => {
  const assets = [mac, asset('RunOrgs-x64.exe')]
  for (const bad of [
    () => new Response(null, { status: 404 }),
    () => {
      throw Error('timeout')
    },
    () => new Response(null, { headers: { 'Content-Length': 1 } }),
    () => new Response(null, { headers: { 'Content-Length': mac.size, 'Content-Type': 'text/html' } }),
  ]) {
    const results = await fixture({ ...release, assets }, (url) => (url.endsWith('.exe') ? bad() : ok()))
    assert.deepEqual(
      results.map((item) => item.url),
      [mac.browser_download_url],
    )
  }
})
