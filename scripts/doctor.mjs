// Read-only first-run checks. Never import installed project code, invoke a detected
// executable, contact a daemon, or emit filenames, machine names or diagnostics.
import { accessSync, constants, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, delimiter, isAbsolute, join } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'

const project = fileURLToPath(new URL('../', import.meta.url))
const validVersion = (value) =>
  typeof value === 'string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}(?:\.\d{1,5})?$/.test(value) ? value : ''
const pythonVersion = (value) =>
  typeof value === 'string' && /^\d{1,3}\.\d{1,3}(?:\.\d{1,5})?$/.test(value) ? value : ''
const localPath = (dir) =>
  typeof dir === 'string' && isAbsolute(dir) && !/^(?:[\\/]{2}|\/(?:net|Network)\/)/i.test(dir)
function read(file, limit = 65536) {
  try {
    const info = statSync(file)
    if (info.isFile() && info.size <= limit) return readFileSync(file, 'utf8').trim()
  } catch {
    /* Absence and access failures have the same safe remedy. */
  }
  return ''
}
function json(file) {
  try {
    return JSON.parse(read(file, 4 * 1024 * 1024))
  } catch {
    return null
  }
}
function executable(file) {
  try {
    const target = realpathSync(file)
    if (!localPath(target)) return false
    accessSync(target, constants.X_OK)
    const stat = statSync(target)
    return stat.isFile() && (process.platform === 'win32' || !(stat.mode & 0o002))
  } catch {
    return false
  }
}
function regular(file) {
  try {
    const s = statSync(file)
    return s.isFile() && s.size > 0
  } catch {
    return false
  }
}

// Requiring Electron's JS entry point may automatically download a missing
// runtime. Read the package's launch marker and adjacent metadata instead.
export function electronVersion(dir, os) {
  const relative =
    os === 'darwin' ? 'Electron.app/Contents/MacOS/Electron' : os === 'win32' ? 'electron.exe' : 'electron'
  const marker = read(join(dir, 'path.txt'))
  if (marker !== relative || !executable(join(dir, 'dist', relative))) return ''
  return validVersion(read(join(dir, 'dist/version')))
}

export function sourceChecks(root) {
  const manifest = json(join(root, 'package.json'))
  const modules = json(join(root, 'package-lock.json'))?.packages
  const deps = { ...manifest?.dependencies, ...manifest?.devDependencies }
  const names = Object.keys(deps)
  const requested = { ...modules?.['']?.dependencies, ...modules?.['']?.devDependencies }
  if (
    !modules?.[''] ||
    !deps.electron ||
    !deps.vite ||
    !deps.typescript ||
    !deps.esbuild ||
    !deps.react ||
    names.length !== Object.keys(requested).length ||
    names.some((n) => requested[n] !== deps[n]) ||
    names.some(
      (n) =>
        !/^(?:@[\w-]+\/)?[\w.-]+$/.test(n) ||
        /^\.{1,2}$/.test(n.split('/').pop()) ||
        !validVersion(modules['node_modules/' + n]?.version),
    )
  ) {
    return { count: 0, missing: 0, different: 0, electron: '' }
  }
  const installed = names.map((n) => ({
    expected: modules['node_modules/' + n].version,
    actual: validVersion(json(join(root, 'node_modules', n, 'package.json'))?.version),
  }))
  return {
    count: names.length,
    missing: installed.filter((p) => !p.actual).length,
    different: installed.filter((p) => p.actual && p.expected !== p.actual).length,
    electron: modules['node_modules/electron'].version,
  }
}
function npmVersion() {
  const bin = dirname(process.execPath)
  const paths = [join(bin, 'node_modules/npm'), join(bin, '../lib/node_modules/npm'), '/usr/share/nodejs/npm']
  if (localPath(process.env.npm_execpath)) paths.unshift(dirname(dirname(process.env.npm_execpath)))
  for (const dir of paths) {
    const pkg = json(join(dir, 'package.json'))
    if (pkg?.name === 'npm' && validVersion(pkg.version) && regular(join(dir, 'bin/npm-cli.js')))
      return pkg.version
  }
  return ''
}

const browsers = {
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ],
  win32: [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ],
  linux: [
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ],
}
function optionalTool(name, dirs) {
  const candidate = dirs.map((d) => join(d, name + (process.platform === 'win32' ? '.exe' : ''))).find(executable)
  if (!candidate) return ''
  try {
    const path = realpathSync(candidate)
    const version = path.match(/\/Cellar\/[\w.-]+\/(\d+\.\d+\.\d+)(?:_\d+)?\//)
    return validVersion(version?.[1]) || 'detected'
  } catch {
    return ''
  }
}
export function inspect() {
  const os = process.platform
  const dirs = [
    ...(os === 'win32' ? [] : ['/usr/bin', '/bin', '/usr/sbin', '/sbin', '/opt/homebrew/bin', '/usr/local/bin']),
    join(homedir(), '.local/bin'),
    ...(process.env.PATH || '').split(delimiter),
  ].filter(localPath)
  const chrome = (browsers[os] || []).find(executable)
  const info = chrome && os === 'darwin' ? read(join(dirname(chrome), '../Info.plist'), 1024 * 1024) : ''
  const python = join(homedir(), '.hermes', 'hermes-agent', 'venv', 'pyvenv.cfg')
  const existing = localPath(python) ? read(python) : ''
  return {
    platform: os,
    arch: process.arch,
    node: process.versions.node,
    npm: npmVersion(),
    source: sourceChecks(project),
    electron: electronVersion(join(project, 'node_modules/electron'), os),
    override: Boolean(process.env.ELECTRON_OVERRIDE_DIST_PATH),
    graphical: os !== 'linux' || !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY),
    git: optionalTool('git', dirs),
    uv: optionalTool('uv', dirs),
    python: pythonVersion(existing.match(/^version(?:_info)?\s*=\s*(\d+\.\d+(?:\.\d+)?)\s*$/m)?.[1]),
    chrome: chrome
      ? validVersion(info.match(/<key>CFBundleShortVersionString<\/key>\s*<string>([\d.]+)<\/string>/)?.[1]) ||
        'detected'
      : '',
    docker: optionalTool('docker', dirs),
    ollama: optionalTool('ollama', dirs),
    build: [
      'dist/index.html',
      'dist-electron/main.cjs',
      'dist-electron/preload.cjs',
      'dist-electron/runorgsd.cjs',
    ].every((f) => regular(join(project, f))),
  }
}
export function report(f) {
  const checks = []
  function add(required, name, pass, detail, next = '') {
    checks.push({
      required,
      name,
      status: pass ? 'found' : required ? 'blocked' : 'check',
      detail,
      ...(next ? { next } : {}),
    })
  }
  const known = ['darwin', 'linux', 'win32'].includes(f.platform) && ['arm64', 'x64'].includes(f.arch)
  if (f.override)
    add(
      false,
      'Custom Electron runtime',
      false,
      'Override detected',
      'Only the default installation was checked. Verify your custom runtime separately.',
    )
  add(
    true,
    'Desktop target',
    known,
    known
      ? { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }[f.platform] + ' ' + f.arch
      : 'Unverified platform or CPU',
    !known ? 'Use a listed desktop target. Only macOS arm64 packaging has been checked here.' : '',
  )
  const node = validVersion(f.node),
    [major, minor] = node.split('.').map(Number)
  const compatible = major === 24 || (major === 22 && minor >= 13) || major >= 26
  add(
    true,
    'Node.js',
    compatible,
    node || 'Unknown version',
    major !== 24 ? 'Use Node.js 24, the tested development and CI line.' : '',
  )
  const npm = validVersion(f.npm),
    [npmMajor, npmMinor] = npm.split('.').map(Number)
  const supportsOverrides = npmMajor > 8 || (npmMajor === 8 && npmMinor >= 3)
  add(
    true,
    'npm',
    supportsOverrides,
    npm || 'CLI metadata unavailable',
    supportsOverrides ? '' : 'Use npm bundled with Node.js 24 for the lockfile and overrides.',
  )
  const source = f.source,
    locked = validVersion(source.electron)
  const depsOk = !!source.count && !source.missing && !source.different && !!locked
  add(
    true,
    'Project dependencies',
    depsOk,
    source.count
      ? source.count + ' direct packages, ' + source.missing + ' missing, ' + source.different + ' out of sync'
      : 'Manifest or lockfile unavailable',
    depsOk
      ? ''
      : source.count
        ? 'Run npm ci in this trusted checkout, then recheck.'
        : 'Restore the matching package manifest and lockfile before installing.',
  )
  const binary = validVersion(f.electron)
  add(
    true,
    'Electron runtime',
    !!binary && binary === locked,
    (binary || 'Binary or version unavailable') + (locked ? ' · expected ' + locked : ''),
    binary && binary === locked
      ? ''
      : 'For desktop use, allow Electron download during npm ci. Build-only CI may omit it.',
  )
  if (f.platform === 'linux')
    add(
      true,
      'Graphical session',
      f.graphical,
      f.graphical ? 'Display setting present' : 'No display setting',
      'Use a desktop session to launch the UI. A headless service has different requirements.',
    )
  add(
    false,
    'Compiled app',
    f.build,
    f.build ? 'Renderer and service files present' : 'No complete build detected',
    'Use npm run dev for source work, or npm run build before npm start.',
  )
  function tool(key, label, purpose) {
    const version = validVersion(f[key]),
      found = !!version || f[key] === 'detected'
    add(false, label, found, version || (found ? 'Executable found, version unverified' : 'Not detected'), purpose)
  }
  tool('git', 'Git', 'Needed to verify local Hermes sources. Use a trusted Git installation.')
  tool('uv', 'uv', 'Needed for managed Hermes setup. The installer supplies a private Python.')
  const py = pythonVersion(f.python)
  add(
    false,
    'Existing Hermes Python',
    /^3\.(?:11|12|13)(?:\.|$)/.test(py),
    py || 'Default environment version unavailable',
    'Existing Hermes needs Python 3.11–3.13. Verify your chosen checkout in setup or install the managed runtime.',
  )
  tool(
    'chrome',
    'Chrome or Chromium',
    'Used for browser work. Run the in-app browser checks before assigning research.',
  )
  tool('ollama', 'Ollama', 'Optional local model provider. Verify a specific model in AI providers.')
  tool(
    'docker',
    'Docker CLI',
    'Only for employee Linux desktops. Check the engine and image separately on the execution host.',
  )
  return { ready: !checks.some((c) => c.status === 'blocked'), checks }
}
export function format(r) {
  const lines = ['RunOrgs desktop · offline preflight']
  for (const required of [true, false]) {
    lines.push('', required ? 'Required for a desktop source launch' : 'Optional or feature-specific')
    for (const c of r.checks.filter((k) => k.required === required)) {
      lines.push('[' + c.status + '] ' + c.name + ' · ' + c.detail)
      if (c.next) lines.push('  ' + c.next)
    }
  }
  lines.push(
    '',
    r.ready ? 'Desktop prerequisites detected.' : 'Resolve the blocked checks before a desktop launch.',
    'Local metadata only. Runtime health, model access, signing and updates were not checked.',
  )
  return lines.join('\n')
}

function mainScript() {
  if (typeof import.meta.main === 'boolean') return import.meta.main
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
  } catch {
    return false
  }
}
if (mainScript()) {
  const machine = process.argv.includes('--json')
  try {
    const result = report(inspect())
    console.log(machine ? JSON.stringify(result) : format(result))
    process.exitCode = result.ready ? 0 : 1
  } catch {
    console.log(
      machine
        ? '{"ready":false,"error":"Preflight incomplete"}'
        : 'Preflight incomplete. Check read access to the project files.',
    )
    process.exitCode = 2
  }
}
