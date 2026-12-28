// Native image validation using the production Docker adapter. No host mounts,
// network, arbitrary user input or existing employee volumes are accepted.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { setTimeout as wait } from 'node:timers/promises'
import { build } from 'esbuild'
import { activeWindow, identifyDesktop, verifyStopped } from './computer-acceptance-observe.mjs'
import { selected } from './workstation-images.mjs'

const launchers = process.argv[2] === '--launchers'
const targets = selected(process.argv.slice(launchers ? 3 : 2))
if (launchers && targets.some((v) => v.flavor === 'headless'))
  throw Error('Choose a graphical environment to check desktop launchers.')
const base = resolve('qa/workstation-images')
await mkdir(base, { recursive: true })
const out = await mkdtemp(join(base, 'matrix-'))
console.log('Private QA evidence', out)
const outfile = join(out, 'guest.cjs')
await build({
  stdin: {
    contents: [
      "export * from './electron/runtime/dockerComputer'",
      "export {environments,imageApplications} from './src/workstations/environments'",
    ].join('\n'),
    resolveDir: process.cwd(),
  },
  bundle: true,
  outfile,
  format: 'cjs',
  platform: 'node',
})
const { DockerComputer, cli, optional, environments, imageApplications } = createRequire(import.meta.url)(outfile)
async function until(test, message) {
  for (let i = 0; i < 65; i++) {
    if (await test()) return
    await wait(220)
  }
  throw Error(message)
}
const sheet = [
  ['Region', 'Sales'],
  ['North', '13'],
]
const file = 'Documents/Source.csv'
const request = {
  op: 'transformCsv',
  input: file,
  output: 'Documents/Summary.csv',
  group: 'Region',
  column: 'Sales',
}
const project = {
  op: 'buildTypeScript',
  project: 'inspection',
  source:
    'const count: number = 3; document.title = "Verified build " + count; document.body.textContent = document.title',
}
const expected = 'Projects/inspection/dist/index.html'

async function verify({ id, image, flavor }) {
  const name = 'runorgs-matrix-' + randomUUID()
  assert.equal(await optional('volume', 'inspect', name), undefined)
  assert.equal(await optional('container', 'inspect', name), undefined)
  const env = environments.find((e) => e.id === id.split('-')[0])
  const headless = flavor === 'headless'
  const vm = new DockerComputer(name, { image, headless })
  const send = (q) => vm.request(q)
  const read = async (path) => Buffer.from((await send({ op: 'read', path })).content, 'base64').toString()
  const write = async (path, s) => send({ op: 'write', path, content: Buffer.from(s).toString('base64') })
  const guest = (...args) => cli('exec', name, ...args)
  const report = { image, checks: [] }
  const pass = (s) => {
    report.checks.push(s)
    console.log(id, s)
  }
  const startup = async () => {
    await vm.start(headless ? 0.5 : 1, headless ? 512 : 1536)
    const desktop = await identifyDesktop(name)
    const health = await send({ op: 'health' })
    assert(health.ready && health.headless === headless)
    assert.equal(await guest('id', '-u'), '1000')
    assert.deepEqual(
      health.apps
        .filter((a) => !a.optional && a.ready && a.installed)
        .map((a) => a.id)
        .sort(),
      imageApplications(env, image).sort(),
    )
    report.version = vm.actual().digest
    return desktop
  }
  const shot = async (label) => {
    const bytes = Buffer.from((await send({ op: 'frame', quality: 88 })).image, 'base64')
    assert.equal(bytes.readUInt16BE(0), 0xffd8)
    await writeFile(join(out, id + '-' + label + '.jpg'), bytes)
  }
  try {
    await vm.provision()
    const first = await startup()
    await wait(900)
    await until(() => vm.canSleep(), 'Unattended guest should be idle')
    pass('Non-root isolated start, inventory, idle')
    if (launchers) {
      // Additional graphical launch probes. Exercise the real app operation
      // and demand an actual client window, not merely a spawned process.
      const ids = [
        'image-tools',
        'text-diff',
        'files',
        'terminal',
        'editor',
        'calculator',
        'archive',
        'pdf',
        'screenshot',
        'impress',
      ]
      if (flavor === 'media') ids.push('vector')
      for (const app of ids) {
        if (['image-tools', 'text-diff'].includes(app)) await send({ op: 'installApp', app })
        await send({ op: 'app', app })
        await until(
          async () => (await send({ op: 'health' })).activeApps.includes(app),
          'Missing desktop application window for ' + app,
        )
        pass('Opened ' + app)
      }
      await vm.stop()
      await verifyStopped([first])
      await writeFile(join(out, id + '.json'), JSON.stringify(report, null, 2))
      return
    }
    if (headless) {
      assert.doesNotMatch(await cli('top', name, '-o', 'pid,comm'), /Xvfb|openbox|xfce|firefox|dbus/i)
      await assert.rejects(send({ op: 'frame' }))
      await assert.rejects(send({ op: 'installApp', app: 'image-tools' }))
      pass('No desktop processes, frame or optional GUI install')
    } else {
      await shot('home')
      assert.equal(
        await guest(
          'python3',
          '-I',
          '-c',
          "import subprocess as s;s.run(['xclip','-selection','clipboard','-loops','1'],input=b'clip',stderr=s.DEVNULL,check=True);print(s.check_output(['xclip','-o','-selection','clipboard']).decode())",
        ),
        'clip',
      )
      await assert.rejects(send({ op: 'installApp', app: 'invalid' }))
      await assert.rejects(send({ op: 'app', app: 'structured-data' }))
      await send({ op: 'installApp', app: 'structured-data' })
      await send({ op: 'app', app: 'structured-data' })
      await until(
        async () => (await activeWindow(first).catch(() => '')) === 'CSV Preview',
        'Structured Data did not open',
      )
      assert.equal(await vm.canSleep(), false)
      assert((await send({ op: 'health' })).activeApps.includes('structured-data'))
      await send({ op: 'input', kind: 'key', key: 'Escape' })
      await until(() => vm.canSleep(), 'Closing add-on should clear active state')
      pass('Framebuffer, clipboard, verified application launch and shutdown veto')
    }
    await write(file, 'Region,Sales\nEast,0.10\nEast,0.20\nWest,1.23\n')
    const { count, path } = await send(request)
    assert.equal(count, 2)
    assert.equal(path, request.output)
    assert.equal(await read(path), 'Region,Sales\nEast,0.30\nWest,1.23\n')
    await assert.rejects(send(request))
    await assert.rejects(send({ ...request, input: 'Documents/../hidden.csv', output: 'Documents/No.csv' }))
    await guest('ln', '-s', 'Source.csv', 'Documents/Link.csv')
    await assert.rejects(send({ ...request, input: 'Documents/Link.csv', output: 'Documents/No.csv' }))
    await write('Documents/Unsafe.csv', 'Region,Sales\n=Bad,1\n')
    await assert.rejects(send({ ...request, input: 'Documents/Unsafe.csv', output: 'Documents/No.csv' }))
    pass('Exact CSV totals, overwrite, traversal, link and formula rejection')
    const developer = ['development', 'data'].includes(flavor)
    if (developer) {
      const result = await send(project)
      assert.equal(result.path, expected)
      assert.match(await read(expected.replace('.html', '.js')), /Verified build/)
      assert.match(await read('Projects/inspection/index.ts'), /count: number/)
      assert.equal(await guest('git', '-C', 'Projects/inspection', 'rev-parse', '--is-inside-work-tree'), 'true')
      await assert.rejects(send(project))
      await assert.rejects(send({ ...project, project: '../bad' }))
      await assert.rejects(send({ ...project, project: 'broken', source: 'const bad: string = 9' }))
      await assert.rejects(
        send({ ...project, project: 'password', source: '/// <reference path="/etc/passwd" />\nconst a=1' }),
      )
      await guest('python3', '-I', '-m', 'venv', '/tmp/example')
      assert.equal(
        await guest('/tmp/example/bin/python', '-I', '-c', 'import sys;print(sys.prefix)'),
        '/tmp/example',
      )
      report.tools = result.tools
      pass('TypeScript project, Git repository, compiler errors, path rejection and Python venv')
    } else await assert.rejects(send(project))
    if (flavor === 'data') {
      assert.equal(
        await guest(
          'python3',
          '-I',
          '-c',
          "import pandas as p,numpy as n,matplotlib.pyplot as m;a=p.Series(n.arange(10));a.plot();m.savefig('Pictures/Line.png');print(a.sum())",
        ),
        '45',
      )
      pass('pandas, NumPy and Matplotlib PNG export')
    }
    if (flavor === 'media') {
      await guest(
        'ffmpeg',
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=blue:s=64x64',
        '-frames:v',
        '1',
        'Pictures/Tile.png',
      )
      await write(
        'Pictures/Design.svg',
        '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="red"/></svg>',
      )
      await guest('inkscape', 'Pictures/Design.svg', '--export-filename=Pictures/Red.png')
      assert.equal(
        await guest(
          'python3',
          '-I',
          '-c',
          "from PIL import Image;print([Image.open('Pictures/'+n+'.png').size for n in ['Tile','Red']])",
        ),
        '[(64, 64), (20, 20)]',
      )
      pass('FFmpeg and Inkscape PNG exports')
    }
    if (!headless) {
      const local = 'Documents/Inspect.html'
      if (!developer)
        await write(local, '<!doctype html><title>Verified page 3</title><p>Local browser check.</p>')
      // Only inspect the hardcoded local fixture here, never a model-generated page.
      await send({ op: 'open', path: developer ? expected : local })
      await until(
        async () => /Verified (build|page) 3/.test(await activeWindow(first).catch(() => '')),
        'Firefox did not render the test page',
      )
      await shot('browser')
      pass('Firefox rendered known local page')
      await send({ op: 'input', kind: 'key', key: 'ctrl+q' })
      await send({ op: 'document', name: 'Documents/Brief.odt', text: 'Example' })
      await send({ op: 'spreadsheet', name: 'Documents/Sales.ods', rows: sheet })
      assert.deepEqual((await send({ op: 'readSheet', name: 'Documents/Sales.ods' })).rows, sheet)
      assert.equal(await vm.canSleep(), false)
      await shot('calc')
      pass('Writer and Calc files, exact spreadsheet readback')
    }
    await vm.stop()
    await verifyStopped([first])
    const second = await startup()
    assert.notEqual(first.id, second.id)
    assert.equal(first.volume, second.volume)
    assert.equal(await read(path), 'Region,Sales\nEast,0.30\nWest,1.23\n')
    if (developer) {
      assert.equal(await read('Projects/inspection/index.ts'), project.source)
      assert.match(await read(expected.replace('.html', '.js')), /Verified build/)
      assert.match(await read(expected), /index.js/)
    }
    if (!headless) {
      const find = async () => (await send({ op: 'apps' })).apps.find((a) => a.id === 'structured-data')
      assert((await find()).ready)
      await guest('python3', '-I', '-c', "open('.runorgs-apps/structured_data.py','w').write('# stale')")
      assert((await find()).updateAvailable)
      await assert.rejects(send({ op: 'app', app: 'structured-data' }))
      await assert.rejects(send({ ...request, output: 'Documents/No.csv' }))
      await send({ op: 'installApp', app: 'structured-data' })
      assert((await find()).ready)
      await send({ op: 'removeApp', app: 'structured-data' })
      assert.equal((await find()).installed, false)
      await assert.rejects(send({ ...request, output: 'Documents/No.csv' }))
      assert.equal(await read(path), 'Region,Sales\nEast,0.30\nWest,1.23\n')
      pass('Persisted approved add-on, stale code rejected, repaired and removed')
    }
    await vm.stop()
    await verifyStopped([second])
    pass('Container recreated, output preserved, compute released')
    await writeFile(join(out, id + '.json'), JSON.stringify(report, null, 2))
  } finally {
    await vm.stop(true)
    await vm.remove([])
  }
}
const failures = []
for (const target of targets) {
  try {
    await verify(target)
  } catch (e) {
    console.error(target.id, e)
    failures.push(target.id)
  }
}
assert.deepEqual(failures, [])
