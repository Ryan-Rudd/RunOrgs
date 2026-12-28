// Local, opt-in generation only. Raw first attempts are immutable per case.
// Scores, reference answers and expected routing labels never reach inference.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildSync } from 'esbuild'
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

export async function benchmark(root, order, confirmation = false) {
  mkdirSync(root, { recursive: true, mode: 0o700 })
  let compilerHash
  async function bundle(entry, freeze = false) {
    const build = buildSync({
      entryPoints: [entry],
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node24',
      write: false,
      metafile: freeze,
    })
    const output = build.outputFiles[0].contents
    const code = Buffer.from(output).toString('base64')
    const module = await import('data:text/javascript;base64,' + code)
    if (freeze) {
      const digest = (b) => createHash('sha256').update(b).digest('hex')
      compilerHash = digest(output)
      const file = join(root, 'compiler-' + compilerHash + '.mjs')
      const paths = Object.keys(build.metafile.inputs).filter((file) => file.startsWith('electron/intelligence/'))
      if (!existsSync(file)) {
        writeFileSync(file, output, { flag: 'wx', mode: 0o600 })
        writeFileSync(
          file + '.json',
          JSON.stringify(Object.fromEntries(paths.map((p) => [p, digest(readFileSync(p))])), null, 2),
          { flag: 'wx', mode: 0o600 },
        )
      }
      console.log('Frozen compiler', compilerHash)
    }
    return module
  }
  const { instructions } = await bundle('electron/runtime/actions.ts')
  const compiler = order.some(([arm]) => arm === 'B')
    ? await bundle('electron/intelligence/index.ts', true)
    : undefined
  const host = 'http://127.0.0.1:18756/api/'
  const model = 'qwen3:4b-instruct'
  const digest = '0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0'
  const installed = (await (await fetch(host + 'tags', { redirect: 'error' })).json()).models
  assert.equal(installed.find((m) => m.name === model)?.digest, digest, 'Missing pinned local model')
  const employee = {
    id: 'lead',
    name: 'Casey',
    role: 'Chief Executive Officer',
    profile: {
      responsibilities:
        'Advise the owner and produce concise, directly usable work. Answer in under 50 words unless the owner requests an exact output.',
    },
    permissions: { delegate: false, communication: false, files: false, browse: false },
  }
  const org = {
    id: 'bench',
    name: 'Pilot Office',
    employees: [employee],
    settings: {},
    objective: 'Help the owner make practical decisions within the available evidence and authority.',
  }
  for (const [arm, trial] of order) {
    const { id, text, context, limit, split } = trial
    const system = instructions(org, employee, { id, text })
    const prompt = text + (context ? '\nCompany context and supplied evidence:\n' + context : '')
    const options = { temperature: 0, seed: 42, num_predict: limit }
    const fingerprint = hash({ system, prompt, options, digest, deadlineMs: 60_000 })
    const file = join(root, id + '-' + arm + '.json')
    const load = (path) => JSON.parse(readFileSync(path, 'utf8'))
    const other = join(root, id + (arm === 'B' ? '-A.json' : '-B.json'))
    if ((arm === 'B' && !confirmation) || existsSync(other))
      assert.equal(load(other).fingerprint, fingerprint, 'Paired inputs changed: ' + id)
    const began = performance.now()
    const plan =
      arm === 'B'
        ? await compiler.compileAssignment({
            text,
            ...(confirmation ? { responsibilities: employee.profile.responsibilities } : {}),
            role: employee.role,
            context,
            tools: [],
            model,
            provider: 'Ollama',
            objective: org.objective,
          })
        : undefined
    if (arm === 'B') assert.equal(typeof plan.prompt, 'string')
    const supplement = plan?.prompt ?? ''
    const version = hash({ fingerprint, supplement })
    if (existsSync(file)) {
      assert.equal(load(file).version, version, 'Incompatible existing record ' + file)
      continue
    }
    const record = {
      id,
      arm,
      compilerHash: arm === 'B' ? compilerHash : undefined,
      split,
      fingerprint,
      version,
      model,
      digest,
      options,
      system,
      prompt,
      plan,
      supplement,
      started: new Date().toISOString(),
      compileMs: performance.now() - began,
    }
    const messages = [
      { role: 'system', content: system + (supplement ? '\n' + supplement : '') },
      { role: 'user', content: prompt },
    ]
    try {
      const response = await fetch(host + 'chat', {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, stream: false, options, messages }),
        signal: AbortSignal.timeout(Math.max(1, Math.floor(60000 - record.compileMs))),
      })
      if (!response.ok) throw Error('HTTP ' + response.status)
      const out = await response.json()
      assert.equal(out.model, model)
      assert.equal(out.done, true)
      assert.equal(typeof out.message.content, 'string')
      Object.assign(record, {
        reply: out.message.content,
        stop: out.done_reason,
        input: out.prompt_eval_count,
        output: out.eval_count,
        modelMs: out.total_duration / 1e6,
        promptMs: out.prompt_eval_duration / 1e6,
        generationMs: out.eval_duration / 1e6,
      })
    } catch (e) {
      record.error = e.name + ': ' + e.message
    }
    record.wallMs = performance.now() - began
    writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
    console.log(arm, id, record.input, record.output, Math.round(record.wallMs), record.error || record.stop)
    if (record.error) throw Error('Stopping after failed request to preserve first attempts')
  }
}
