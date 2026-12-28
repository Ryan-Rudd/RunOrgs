// Offline by default. --public-github makes one credential-free public GET.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const temp = await mkdtemp(join(root, 'node_modules', '.integration-proof-'))
const file = join(temp, 'proof.cjs')
try {
  await build({
    stdin: {
      contents: [
        'export {readIntegration} from "./electron/runtime/integration"',
        'export {CompanyDrive} from "./electron/runtime/drive"',
        'export {applicationConnector} from "./src/resources/connectors/connector"',
        'export {inspectSelection} from "./src/resources/connectors/formats"',
        'export {newOrg} from "./src/model"',
      ].join('\n'),
      loader: 'ts',
      resolveDir: root,
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    outfile: file,
  })
  const { readIntegration, CompanyDrive, applicationConnector, inspectSelection, newOrg } = createRequire(
    import.meta.url,
  )(file)
  const org = newOrg('Harbor Notes')
  org.settings.execution = 'hermes'
  const orgId = org.id
  const current = () => ({ ready: true, prefs: {}, active: orgId, orgs: [org] })
  const deny = () => {
    throw Error('Unexpected provider or Vault operation')
  }
  const vault = { computerVersion: deny, forPrivateInput: deny }
  const db = new DatabaseSync(':memory:')
  try {
    const store = new CompanyDrive(db)
    const local = async (request) => store.request(org, null, request)
    const inspect = async (text) => inspectSelection('Orders.csv', new TextEncoder().encode(text))
    const tools = { current: () => true, drive: local, read: deny }
    const imports = applicationConnector('import', orgId, tools)
    assert((await imports.connect()).ready)
    for (const [amount, version, changed] of [
      [12, 1, true],
      [12, 1, false],
      [15, 2, true],
    ]) {
      const selection = await inspect('Item,Amount\r\nTea,' + amount)
      const result = await imports.execute({ kind: 'import', selection, sheet: 'Data', format: 'csv' })
      assert(!('content' in result))
      const saved = await imports.save()
      assert.equal(saved.version, version)
      assert.equal(saved.changed, changed)
      const res = await local({ action: 'read', id: saved.id })
      assert.equal(Buffer.from(res.content, 'base64').toString(), '"Item","Amount"\r\n"Tea","' + amount + '"')
    }
    await imports.disconnect()
    assert(!imports.verify().ready)
    const message = {
      from: 'owner@example.invalid',
      to: 'customer@example.invalid',
      subject: 'Visit request',
      body: 'Which date works?',
    }
    const visit = {
      title: 'Order review',
      start: '2030-01-04T12:00',
      end: '2030-01-04T13:00',
      location: 'Studio',
      notes: 'Review orders',
    }
    for (const req of [
      { kind: 'mail', message },
      { kind: 'calendar', visit },
    ]) {
      const connector = applicationConnector(req.kind, orgId, tools)
      await connector.connect()
      await connector.execute(req)
      const { id } = await connector.save()
      const content = Buffer.from((await local({ action: 'read', id })).content, 'base64').toString()
      assert(content.startsWith(req.kind === 'mail' ? 'X-Unsent: 1' : 'BEGIN:VCALENDAR'))
      await connector.disconnect()
    }
    assert.equal((await local({ action: 'list' })).files.length, 3)
    console.log(
      'Offline · Company Drive created, deduplicated, versioned and read back a table, unsent email and single event.',
    )
    if (process.argv.includes('--public-github')) {
      const slug = 'octocat/Hello-World'
      const connector = applicationConnector('GitHub', orgId, {
        ...tools,
        read: (req) =>
          readIntegration(
            req,
            current,
            vault,
            async (provider, company, scope) => provider === 'GitHub' && company === org.name && scope === slug,
          ),
      })
      await connector.connect()
      await connector.execute({ kind: 'GitHub', repository: slug })
      const { id } = await connector.save()
      const res = await local({ action: 'read', id })
      assert.equal(Buffer.from(res.content, 'base64').toString().split('\n')[0], slug)
      await connector.disconnect()
      console.log(
        'Public GET · Verified GitHub repository identity and snapshot readback. No credential or external write.',
      )
    }
  } finally {
    db.close()
  }
} finally {
  await rm(temp, { recursive: true, force: true })
}
