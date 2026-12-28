// Build only predefined workstation variants, without host mounts or user scripts.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'
import { resolve } from 'node:path'
const root = fileURLToPath(new URL('../infra/computer/', import.meta.url))
const variants = [
  'runorgs',
  'alpine',
  'ubuntu',
  'runorgs-development',
  'ubuntu-development',
  'runorgs-data',
  'ubuntu-data',
  'runorgs-media',
  'ubuntu-media',
]
function localDocker() {
  const socket = execFileSync('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], {
    encoding: 'utf8',
  }).trim()
  if (!/^unix:\/\/\/[^\r\n]+$/.test(socket)) throw Error('Use a local Docker engine.')
  const env = { ...process.env }
  delete env.DOCKER_CONTEXT
  delete env.BUILDX_BUILDER
  return (args) =>
    execFileSync('docker', ['--host', socket, ...args], {
      env,
      encoding: 'utf8',
      ...(args[0] === 'build' ? { stdio: 'inherit', timeout: 1800000 } : { timeout: 30000 }),
    })
}
export function selected(args) {
  const ids = args.length === 1 && args[0] === 'all' ? variants : args
  if (!ids.length || !ids.every((id) => variants.includes(id)))
    throw Error('Choose all or one or more of ' + variants.join(', '))
  return ids.map((id) => ({
    id,
    image: 'runorgs-computer:' + id + '-v2',
    distro: id.startsWith('ubuntu') ? 'noble' : 'trixie',
    flavor: id === 'alpine' ? 'headless' : id.split('-')[1] || 'desktop',
  }))
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const docker = localDocker()
  const targets = selected(process.argv.slice(2))
  for (const { image, distro, flavor } of targets) {
    const start = performance.now()
    docker([
      'build',
      '--progress=plain',
      '--build-arg',
      'DISTRO=' + distro,
      '--build-arg',
      'FLAVOR=' + flavor,
      '-f',
      root + 'Workstations.Dockerfile',
      '-t',
      image,
      root,
    ])
    const [digest, arch, size] = docker([
      'image',
      'inspect',
      '--format',
      '{{.Id}} {{.Architecture}} {{.Size}}',
      image,
    ])
      .trim()
      .split(' ')
    console.log(
      JSON.stringify({ image, digest, arch, bytes: Number(size), buildMs: Math.round(performance.now() - start) }),
    )
  }
}
