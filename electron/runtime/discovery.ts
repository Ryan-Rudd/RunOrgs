import { downloadUv } from './bootstrap'
import { setTimeout as delay } from 'node:timers/promises'
import { spawn } from 'node:child_process'
import { accessSync, constants, existsSync, lstatSync, mkdirSync, statSync } from 'node:fs'
import { mkdtemp, readFile, rename, rm, statfs, writeFile } from 'node:fs/promises'
import { arch, freemem, homedir, platform, totalmem } from 'node:os'
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { findChrome } from './browserChrome'

export const hermesRevision = '9259d1e5dacbaae8f6692d9e910c190e64f234a9'
const version = '0.17.0'
const source = 'https://github.com/NousResearch/hermes-agent.git'
const windows = platform() === 'win32'
const osPaths = windows
  ? [process.env.SystemRoot || 'C:\\Windows', join(process.env.SystemRoot || 'C:\\Windows', 'System32')]
  : ['/usr/bin', '/bin', '/usr/sbin', '/sbin', '/opt/homebrew/bin', '/usr/local/bin']

export const hermesPython = (checkout: string) =>
  join(checkout, 'venv', windows ? 'Scripts/python.exe' : 'bin/python')

export function isolatedEnv(home: string, hermesHome: string): NodeJS.ProcessEnv {
  const tmp = join(home, 'tmp')
  for (const dir of [home, hermesHome, tmp]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    if (!lstatSync(dir).isDirectory()) throw Error('Runtime home must be a private directory.')
  }
  // An allowlist, even when the daemon was started from a shell with provider keys.
  return {
    PATH: osPaths.join(delimiter),
    ...(windows && {
      SystemRoot: process.env.SystemRoot,
      APPDATA: join(home, 'AppData/Roaming'),
      LOCALAPPDATA: join(home, 'AppData/Local'),
    }),
    HOME: home,
    USERPROFILE: home,
    HERMES_HOME: hermesHome,
    CODEX_HOME: join(home, '.codex'),
    TMPDIR: tmp,
    TMP: tmp,
    TEMP: tmp,
    NO_COLOR: '1',
    LANG: 'en_US.UTF-8',
    PYTHONDONTWRITEBYTECODE: '1',
    PYTHONNOUSERSITE: '1',
    PYTHONUNBUFFERED: '1',
    HERMES_SKIP_NODE_BOOTSTRAP: '1',
    HERMES_REDACT_SECRETS: 'true',
    GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_OPTIONAL_LOCKS: '0',
  }
}

function executable(path: string) {
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function find(command: string) {
  const paths = [...osPaths, join(homedir(), '.local/bin'), ...(process.env.PATH ?? '').split(delimiter)]
  return (
    paths
      .filter((p) => isAbsolute(p))
      .map((p) => join(p, command + (windows ? '.exe' : '')))
      .find(
        (path) =>
          executable(path) &&
          !(
            command === 'git' &&
            platform() === 'darwin' &&
            path === '/usr/bin/git' &&
            !existsSync('/Library/Developer/CommandLineTools/usr/bin/git') &&
            !existsSync('/Applications/Xcode.app/Contents/Developer/usr/bin/git') &&
            !existsSync('/var/db/xcode_select_link/usr/bin/git')
          ),
      ) ?? ''
  )
}

interface CommandOptions {
  cwd: string
  env: NodeJS.ProcessEnv
  signal?: AbortSignal
  timeout?: number
  onOutput?: (s: string) => void
}

// Do not place arguments, stdout, stderr or env in errors or progress events.
export function runRuntime(
  file: string,
  args: string[],
  { cwd, env, signal, timeout = 15_000, onOutput }: CommandOptions,
) {
  signal?.throwIfAborted()
  return new Promise<{ ok: boolean; output: string }>((accept, reject) => {
    const child = spawn(file, args, {
      cwd,
      env,
      windowsHide: true,
      detached: !windows,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    let stopped = false
    function stop() {
      if (stopped) return
      stopped = true
      try {
        if (!windows && child.pid) process.kill(-child.pid, 'SIGKILL')
        else child.kill('SIGKILL')
      } catch {
        child.kill()
      }
    }
    const timer = setTimeout(stop, timeout)
    signal?.addEventListener('abort', stop, { once: true })
    if (!onOutput) child.stderr.resume()
    for (const stream of onOutput ? [child.stdout, child.stderr] : [child.stdout]) {
      stream.setEncoding('utf8').on('data', (s: string) => {
        output = (output + s).slice(-32768)
        onOutput?.(output)
      })
    }
    child.once('error', () => {
      stopped = true
    })
    child.once('close', (code) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
      if (signal?.aborted) return reject(new Error('Cancelled.'))
      accept({ ok: code === 0 && !stopped, output })
    })
  })
}

function absent(path: string) {
  try {
    return !lstatSync(path, { throwIfNoEntry: false })
  } catch {
    return false
  }
}

export async function verifySource(checkout: string, cwd: string, env: NodeJS.ProcessEnv, signal?: AbortSignal) {
  if (!isAbsolute(checkout) || !existsSync(join(checkout, '.git')) || !existsSync(join(checkout, 'uv.lock'))) {
    throw Error('Choose a trusted Hermes source checkout containing .git and uv.lock.')
  }
  if (!absent(join(checkout, '.env')))
    throw Error('Choose a clean checkout without a project .env or install a managed runtime.')
  const git = find('git')
  if (!git) throw Error('Install Git to verify your Hermes checkout.')
  const check = (...args: string[]) =>
    runRuntime(git, ['-c', 'core.fsmonitor=false', '-C', checkout, ...args], { cwd, env, signal })
  const head = await check('rev-parse', '--verify', 'HEAD')
  if (!head.ok || head.output.trim() !== hermesRevision)
    throw Error('Incompatible checkout. Choose the tested Hermes revision 9259d1e5 or install a managed runtime.')
  const clean = await check('diff', '--quiet', '--no-ext-diff', '--no-textconv', 'HEAD', '--')
  if (!clean.ok) throw Error('Hermes source differs from the tested revision. Use a clean or managed checkout.')
}

async function managerDirectory(root: string) {
  if (!isAbsolute(root)) throw Error('An absolute runtime storage path is required.')
  const dir = join(root, 'runtimes')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (!lstatSync(dir).isDirectory()) throw Error('Choose a private runtime directory.')
  return dir
}

async function locate(dir: string) {
  try {
    const name = (await readFile(join(dir, 'current'), 'utf8')).trim()
    if (/^hermes-[0-9a-f]{8}-[A-Za-z0-9]{6}$/.test(name) && lstatSync(join(dir, name)).isDirectory())
      return join(dir, name, 'source')
  } catch {
    /* No managed runtime selected. */
  }
  const system = find('hermes')
  return (
    [join(homedir(), '.hermes/hermes-agent'), ...(system ? [resolve(dirname(system), '../..')] : [])].find((p) =>
      existsSync(join(p, 'hermes_cli/main.py')),
    ) ?? ''
  )
}

const inspectPython = `
import sys,json,pathlib
import hermes_cli,hermes_cli.auth,hermes_cli.runtime_provider
assert pathlib.Path(hermes_cli.__file__).resolve().parent.parent == pathlib.Path(sys.argv[1]).resolve()
assert (3,11) <= sys.version_info[:2] <= (3,13)
assert callable(hermes_cli.auth.get_codex_auth_status)
assert callable(hermes_cli.runtime_provider.resolve_runtime_provider)
print(json.dumps([hermes_cli.__version__,sys.version.split()[0]]))`

async function virtualization(cwd: string, env: NodeJS.ProcessEnv, signal?: AbortSignal) {
  if (platform() === 'darwin') {
    const result = await runRuntime('/usr/sbin/sysctl', ['-n', 'kern.hv_support'], {
      cwd,
      env,
      signal,
      timeout: 2000,
    })
    if (result.ok) return result.output.trim() === '1' ? 'Hypervisor supported' : 'Hypervisor unavailable'
  }
  if (platform() === 'linux') {
    try {
      accessSync('/dev/kvm', constants.R_OK | constants.W_OK)
      return 'KVM is accessible'
    } catch {
      return 'KVM unavailable or inaccessible'
    }
  }
  return 'Not verified'
}

export async function discover(root: string, checkout?: string, signal?: AbortSignal) {
  const dir = await managerDirectory(root)
  const selected = checkout || (await locate(dir))
  const binary = findChrome() || ''
  const fs = await statfs(dir)
  const diagnostics = {
    platform: platform(),
    arch: arch(),
    freeBytes: fs.bavail * fs.bsize,
    memoryBytes: totalmem(),
    freeMemoryBytes: freemem(),
    docker: find('docker'),
    chromium: binary,
    virtualization: 'Not verified',
    network: 'Checked on installation or connection',
  }
  const info = {
    checkout: selected,
    ready: false,
    version: '',
    python: '',
    browser: binary ? 'Chromium detected' : 'Not installed',
    revision: '',
    git: find('git'),
    uv: find('uv'),
    acp: false,
    auth: false,
    device: false,
    browserLogin: false,
    diagnostics,
    detail: 'No local Hermes checkout found. Choose an existing directory or install a managed runtime.',
  }
  const cwd = await mkdtemp(join(dir, 'check-'))
  try {
    const env = isolatedEnv(cwd, join(cwd, 'hermes'))
    diagnostics.virtualization = await virtualization(cwd, env, signal)
    if (!selected) return info
    await verifySource(selected, cwd, env, signal)
    info.revision = hermesRevision
    const python = hermesPython(selected)
    if (!executable(python)) throw Error('Python environment missing. Install a managed runtime with Git and uv.')
    const run = (...args: string[]) =>
      runRuntime(python, ['-I', '-B', '-u', ...args], { cwd, env, signal, timeout: 30_000 })
    const inspect = await run('-c', inspectPython, selected)
    const metadata = inspect.output.match(/\["(\d+\.\d+\.\d+)", "(\d+\.\d+\.\d+)"\]/)
    if (!inspect.ok || !metadata)
      throw Error('Hermes imports failed. Check Python 3.11–3.13 and the isolated environment.')
    info.version = metadata[1]
    info.python = metadata[2]
    if (info.version !== version)
      throw Error('Incompatible Hermes package version. Reinstall the managed runtime.')
    const [acp, auth] = await Promise.all([
      run('-m', 'hermes_cli.main', 'acp', '--check'),
      run('-m', 'hermes_cli.main', 'auth', 'add', '--help'),
    ])
    info.acp = acp.ok && acp.output.includes('Hermes ACP check OK')
    info.auth = auth.ok && auth.output.includes('openai-codex')
    info.device = info.auth
    info.browserLogin = info.auth && /\s--browser\b/.test(auth.output)
    if (!info.acp || !info.auth)
      throw Error('Hermes ACP or provider checks failed. Install a managed runtime and retry.')
    info.ready = true
    info.detail = 'Hermes CLI, ACP and provider authentication checks passed.'
  } catch (e) {
    signal?.throwIfAborted()
    info.detail =
      e instanceof Error && !('code' in e)
        ? e.message
        : 'Could not inspect Hermes. Check the directory permissions.'
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
  return info
}

export async function install(root: string, signal: AbortSignal, progress: (s: string) => void): Promise<string> {
  signal.throwIfAborted()
  const dir = await managerDirectory(root)
  const prefix = 'hermes-' + hermesRevision.slice(0, 8) + '-'
  const stage = await mkdtemp(join(dir, prefix))
  const checkout = join(stage, 'source')
  const pointer = join(dir, 'pending-' + randomUUID())
  let selected = false
  try {
    const home = join(stage, 'home')
    const env = {
      ...isolatedEnv(home, join(home, 'hermes')),
      UV_PROJECT_ENVIRONMENT: join(checkout, 'venv'),
      UV_CACHE_DIR: join(home, 'uv-cache'),
      UV_PYTHON_INSTALL_DIR: join(home, 'python'),
      UV_PYTHON_BIN_DIR: join(home, 'bin'),
      UV_NO_PROGRESS: '1',
      GIT_LFS_SKIP_SMUDGE: '1',
    }
    let git = find('git')
    if (!git && platform() === 'darwin') {
      progress('Waiting for Apple developer tools')
      await runRuntime('/usr/bin/xcode-select', ['--install'], { cwd: stage, env, signal })
      for (let n = 0; n < 600 && !git; n++) {
        await delay(3000, undefined, { signal })
        git = find('git')
      }
    }
    if (!git) throw Error('Install Git and retry.')
    let uv = find('uv')
    if (!uv) {
      progress('Downloading the Python installer')
      uv = await downloadUv(stage, signal)
    }
    const run = async (tool: string, args: string[], message: string, cwd = stage) => {
      progress(message)
      const result = await runRuntime(tool, args, { cwd, env, signal, timeout: 15 * 60_000 })
      if (!result.ok)
        throw Error(message + ' failed. Check network access, available disk space and tool versions, then retry.')
    }
    await run(git, ['init', '--quiet', checkout], 'Creating isolated checkout')
    await run(
      git,
      ['-C', checkout, 'fetch', '--quiet', '--depth=1', '--no-tags', source, hermesRevision],
      'Fetching the pinned Hermes revision from GitHub',
    )
    await run(
      git,
      ['-C', checkout, 'checkout', '--quiet', '--detach', hermesRevision],
      'Checking out pinned source',
    )
    await verifySource(checkout, stage, env, signal)
    await run(
      uv,
      [
        'sync',
        '--no-config',
        '--frozen',
        '--no-dev',
        '--managed-python',
        '--python',
        '3.11.15',
        '--extra',
        'acp',
        '--extra',
        'anthropic',
        '--extra',
        'cli',
        '--extra',
        'mcp',
      ],
      'Installing private Python and locked Hermes dependencies',
      checkout,
    )
    progress('Running Hermes CLI, ACP and authentication diagnostics')
    const status = await discover(root, checkout, signal)
    if (!status.ready) throw Error(status.detail)
    await writeFile(
      join(stage, 'verified.json'),
      JSON.stringify({
        version,
        revision: hermesRevision,
        python: status.python,
        acp: status.acp,
        device: status.device,
      }),
      { mode: 0o600 },
    )
    await writeFile(pointer, stage.slice(dir.length + 1), { mode: 0o600, flag: 'wx' })
    signal.throwIfAborted()
    await rename(pointer, join(dir, 'current'))
    selected = true
    return checkout
  } finally {
    if (!selected) {
      await rm(pointer, { force: true })
      await rm(stage, { recursive: true, force: true })
    }
  }
}
