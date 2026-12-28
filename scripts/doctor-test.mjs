import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { electronVersion, format, report, sourceChecks } from './doctor.mjs'

const clean = {
  platform: 'darwin',
  arch: 'arm64',
  node: '24.7.0',
  npm: '11.5.1',
  electron: '44.13.3',
  source: { count: 5, missing: 0, different: 0, electron: '44.13.3' },
  graphical: true,
}
const check = (options, key) => report({ ...clean, ...options }).checks.find((c) => c.name === key)

test('a desktop launch does not require live services or a previous build', () => {
  const result = report(clean)
  assert.equal(result.ready, true)
  assert.ok(result.checks.some((c) => c.name === 'Docker CLI' && c.status === 'check' && !c.required))
  assert.ok(result.checks.some((c) => c.name === 'Ollama' && c.status === 'check' && !c.required))
  assert.match(format(result), /Optional or feature-specific/)
  for (const python of ['3.11', '3.12.5', '3.13.2'])
    assert.equal(check({ python }, 'Existing Hermes Python').status, 'found')
  for (const python of ['3.10', '3.14.0', 'bad'])
    assert.equal(check({ python }, 'Existing Hermes Python').status, 'check')
})
test('unsupported engines, missing binaries and incompatible platforms return actionable blockers', () => {
  for (const options of [
    { node: '20.19.0' },
    { node: '22.12.0' },
    { node: '23.0.0' },
    { node: '25.0.0' },
    { npm: '7.1.1' },
    { npm: '' },
    { electron: '' },
    { electron: '43.0.1' },
    { platform: 'linux', graphical: false },
    { platform: 'unknown' },
    { arch: 'unknown' },
  ]) {
    const result = report({ ...clean, ...options })
    assert.equal(result.ready, false)
    assert.ok(result.checks.some((c) => c.status === 'blocked' && c.required && c.next))
  }
  for (const options of [
    { node: '22.13.0' },
    { platform: 'linux', arch: 'x64' },
    { platform: 'win32', arch: 'x64' },
  ])
    assert.ok(report({ ...clean, ...options }).ready)
})
test('only safe numeric versions and recognized platform labels reach either output', () => {
  const malicious = '/private/confidential/owner-credential'
  const values = Object.fromEntries(
    ['arch', 'platform', 'node', 'npm', 'electron', 'chrome', 'uv', 'git', 'ollama', 'docker', 'python'].map(
      (k) => [k, '1.2.3' + malicious],
    ),
  )
  const result = report({ ...clean, ...values, source: { ...clean.source, electron: malicious } })
  assert.doesNotMatch(JSON.stringify(result) + format(result), /confidential|credential/)
})
function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'ro-doctor-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}
test('metadata compares installed direct package versions with the matching lockfile', (t) => {
  const root = sandbox(t)
  assert.equal(sourceChecks(root).count, 0)
  const names = ['react', 'electron', 'vite', 'typescript', 'esbuild']
  const dependencies = Object.fromEntries(names.map((n) => [n, '^1.0.0']))
  const files = Object.fromEntries(names.map((n) => ['node_modules/' + n, { version: '1.0.1' }]))
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies }))
  writeFileSync(join(root, 'package-lock.json'), JSON.stringify({ packages: { '': { dependencies }, ...files } }))
  assert.equal(sourceChecks(root).missing, 5)
  for (const name of names) {
    const dir = join(root, 'node_modules', name)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: name === 'electron' ? '1.0.0' : '1.0.1' }))
  }
  assert.deepEqual(sourceChecks(root), { count: 5, missing: 0, different: 1, electron: '1.0.1' })
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { ...dependencies, vite: '^3.0.0' } }))
  assert.equal(sourceChecks(root).count, 0)
})
test('an absent or altered Electron marker never triggers a runtime install', (t) => {
  const root = sandbox(t)
  mkdirSync(join(root, 'dist'))
  writeFileSync(join(root, 'dist', 'version'), '44.13.3')
  writeFileSync(join(root, 'dist', 'electron'), 'mock executable', { mode: 0o700 })
  writeFileSync(join(root, 'index.js'), 'throw new Error("Do not import Electron")')
  assert.equal(electronVersion(root, 'linux'), '')
  writeFileSync(join(root, 'path.txt'), '../unexpected')
  assert.equal(electronVersion(root, 'linux'), '')
  writeFileSync(join(root, 'path.txt'), 'electron')
  assert.equal(electronVersion(root, 'linux'), '44.13.3')
  assert.equal(electronVersion(root, 'darwin'), '')
})
test('CLI does not run discovered commands, reveal private input or require project packages', (t) => {
  const root = sandbox(t)
  const script = fileURLToPath(new URL('./doctor.mjs', import.meta.url))
  const testScript = join(root, 'scripts', 'doctor.mjs')
  mkdirSync(join(root, 'scripts'))
  // Executing from a deliberately empty checkout must result in a clean exit 1.
  copyFileSync(script, testScript)
  const marker = join(root, 'ran')
  for (const cmd of ['ollama', 'docker', 'uv', 'git'])
    writeFileSync(join(root, cmd), '#!/bin/sh\necho SECRET_TEST > "' + marker + '"\n', { mode: 0o700 })
  const env = {
    PATH: root,
    HOME: root,
    USERPROFILE: root,
    API_KEY: 'SECRET_TEST',
    npm_execpath: join(root, 'sensitive/bin/npm-cli.js'),
    ...(process.platform === 'win32' && { SystemRoot: process.env.SystemRoot }),
  }
  const result = spawnSync(process.execPath, [testScript, '--json'], { env, encoding: 'utf8', timeout: 6000 })
  assert.equal(result.status, 1)
  assert.equal(result.stderr, '')
  assert.equal(JSON.parse(result.stdout).ready, false)
  assert.ok(!result.stdout.includes(root))
  assert.doesNotMatch(result.stdout, /SECRET_TEST|sensitive/)
  assert.ok(!existsSync(marker))
})
