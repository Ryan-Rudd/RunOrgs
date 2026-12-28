#!/usr/bin/env node
import { lstatSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { parseArgs } from 'node:util'
import { buildSync } from 'esbuild'

const root = fileURLToPath(new URL('../', import.meta.url))
const help = `RunOrgs • Project review companion

Use an existing control.sqlite ledger on this computer. No listener starts unless you choose serve or run the isolated proof.

  node scripts/team.mjs serve   --db PATH [--port 18761]
  node scripts/team.mjs projects --db PATH
  node scripts/team.mjs reports --db PATH --org ID --project ID [--show]
  node scripts/team.mjs invite  --db PATH --org ID --project ID --reports REF[,REF] --role observer|reviewer --name LABEL [--minutes 60]
  node scripts/team.mjs history --db PATH --org ID --project ID
  node scripts/team.mjs reply   --db PATH --org ID --project ID --report ID < note.txt
  node scripts/team.mjs revoke  --db PATH --org ID --project ID --member ID
  node scripts/team.mjs proof

Inspect reports using --show before sharing. For REF use each exact shareRef from that preview. Invitations expire after 1–1440 minutes. Share the one-time code privately with one person. Access grants include existing and future notes on each selected report version. Observer access is read only. Reviewer feedback cannot authorize employee actions.

Open the printed http://127.0.0.1 address directly in a trusted browser on this computer. Never expose it through a tunnel or proxy. Close the server with Ctrl+C. Read docs/implementation/TEAM.md before use.`
const spec = {
  serve: ['db', 'port'],
  projects: ['db'],
  reports: ['db', 'org', 'project', 'show'],
  invite: ['db', 'org', 'project', 'reports', 'role', 'name', 'minutes'],
  history: ['db', 'org', 'project'],
  reply: ['db', 'org', 'project', 'report'],
  revoke: ['db', 'org', 'project', 'member'],
  proof: [],
}
const print = (value) => console.log(JSON.stringify(value, null, 2))
const assets = () => {
  const dir = join(root, 'electron/team')
  return {
    page: readFileSync(join(dir, 'page.html'), 'utf8'),
    css: readFileSync(join(dir, 'style.css'), 'utf8'),
    script: buildSync({
      entryPoints: [join(dir, 'client.ts')],
      bundle: true,
      format: 'iife',
      target: 'es2022',
      platform: 'browser',
      write: false,
    }).outputFiles[0].text,
  }
}
async function load() {
  const code = buildSync({
    stdin: {
      contents:
        "export {Ledger} from './electron/runtime/ledger'; export * from './electron/team/access'; export * from './electron/team/server'",
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    write: false,
  }).outputFiles[0].contents
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}
class Invalid extends Error {}
function verify(file) {
  if (!file || !lstatSync(file, { throwIfNoEntry: false })?.isFile())
    throw new Invalid('Provide an existing control.sqlite file using --db.')
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    if (
      db.prepare('PRAGMA user_version').get()?.user_version !== 1 ||
      db
        .prepare(
          "SELECT count(*) AS n FROM sqlite_schema WHERE type='table' AND name IN ('metadata','company','job','identity','session','review','attempt','schedule','event')",
        )
        .get()?.n !== 9
    )
      throw new Invalid('Use an existing RunOrgs runtime ledger.')
  } finally {
    db.close()
  }
}
const command = process.argv[2]
async function main() {
  if (!command || command === '--help' || command === 'help' || process.argv[3] === '--help')
    return console.log(help)
  if (!Object.hasOwn(spec, command)) throw new Invalid('Unknown command. Use --help.')
  const { values: v } = parseArgs({
    args: process.argv.slice(3),
    options: Object.fromEntries(
      spec[command].map((key) => [key, { type: key === 'show' ? 'boolean' : 'string' }]),
    ),
  })
  if (command !== 'proof') verify(v.db)
  const api = await load()
  if (command === 'proof') {
    const { proof } = await import('../electron/team/proof.mjs')
    return print(await proof(api, assets()))
  }
  const ledger = new api.Ledger(v.db)
  try {
    const store = new api.TeamStore(ledger)
    const scope = { org: v.org, project: v.project }
    switch (command) {
      case 'serve': {
        const server = await api.serve(store, assets(), Number(v.port ?? 18761))
        console.log('Local review companion on ' + server.origin + ' • Ctrl+C to stop')
        await new Promise((resolve) => {
          process.once('SIGINT', resolve)
          process.once('SIGTERM', resolve)
        })
        await server.close()
        break
      }
      case 'projects':
        return print(store.projects())
      case 'reports':
        return print(
          store.reports(scope).map((r) => ({
            id: r.id,
            title: r.title,
            author: r.author,
            updated: r.updated,
            ...(v.show ? { text: r.text, notes: r.notes, shareRef: r.id + '@' + r.version } : {}),
          })),
        )
      case 'invite':
        return print(
          ledger.atomic(() => {
            const reports = store.reports(scope)
            const selected = v.reports?.split(',').map((ref) => {
              const report = reports.find((r) => r.id + '@' + r.version === ref)
              if (!report) throw new Invalid('Preview the latest report with --show and use its exact shareRef.')
              return report.id
            })
            return store.invite({
              ...scope,
              name: v.name,
              role: v.role,
              minutes: Number(v.minutes ?? 60),
              reports: selected,
            })
          }),
        )
      case 'reply':
        return print(store.ownerNote(scope, v.report, readFileSync(0, 'utf8')))
      case 'revoke':
        return print(store.revoke(scope, v.member))
      case 'history':
        return print(store.history(scope))
    }
  } catch (e) {
    if (e instanceof api.TeamError) throw new Invalid(e.message)
    throw e
  } finally {
    ledger.close()
  }
}
main().catch((error) => {
  const reason =
    error instanceof Invalid
      ? error.message
      : command === 'proof'
        ? String(error.message).slice(0, 450)
        : error.code === 'EADDRINUSE'
          ? 'Choose an unused port.'
          : error.name === 'ZodError'
            ? 'Check all fields and remove sensitive text. Use --help.'
            : 'Could not open the project or run the command. Verify access and options using --help.'
  console.error(reason)
  process.exitCode = 1
})
