import type { Environment } from './planTypes'
import { bundles } from './catalog'

const office = [
  'browser',
  'files',
  'writer',
  'calc',
  'impress',
  'editor',
  'pdf',
  'archive',
  'calculator',
  'screenshot',
]
const extensions = ['image-tools', 'text-diff']
const development = ['git', 'node', 'npm', 'typescript', 'venv', 'build', 'sqlite', 'postgres']
const data = ['pandas', 'numpy', 'plot']
const media = ['media', 'vector']
const architectures = ['amd64', 'arm64'] as const
const desktop = (id: 'ubuntu' | 'runorgs'): Environment => ({
  id,
  architectures,
  desktop: 'xfce',
  image: 'runorgs-computer:' + id + '-v2',
  ...(id === 'ubuntu'
    ? { name: 'Ubuntu 24.04 LTS', os: 'ubuntu', version: '24.04' }
    : { name: 'RunOrgs OS', os: 'debian', version: '13' }),
  apps: [...office, 'terminal', 'clipboard', 'python'],
  optionalApps: [...extensions, 'structured-data', ...development, ...data, ...media],
  bundles: bundles.map((b) => b.id),
  bundleImages: {
    development: 'runorgs-computer:' + id + '-development-v2',
    data: 'runorgs-computer:' + id + '-data-v2',
    media: 'runorgs-computer:' + id + '-media-v2',
  },
})

export const environments: readonly Environment[] = [
  desktop('runorgs'),
  desktop('ubuntu'),
  {
    id: 'alpine',
    name: 'Alpine Linux',
    os: 'alpine',
    version: '3.22',
    architectures,
    desktop: 'none',
    image: 'runorgs-computer:alpine-v2',
    apps: ['python', 'structured-data'],
    bundles: ['automation'],
  },
  {
    id: 'debian12',
    name: 'Debian 12',
    os: 'debian',
    version: '12',
    architectures,
    desktop: 'xfce',
    image: 'runorgs-computer:1',
    apps: office,
    optionalApps: extensions,
    bundles: ['business', 'sales'],
  },
]

// A data image includes the entire development layer. Media and development
// currently live on sibling layers so a combined request cannot be fulfilled.
export function environmentImage(
  environment: Environment,
  apps: readonly string[],
  requested: readonly string[],
): string | undefined {
  const ids = new Set(apps)
  for (const id of requested) {
    const bundle = bundles.find((b) => b.id === id)
    if (!bundle || !environment.bundles.includes(id)) return
    for (const app of bundle.apps) ids.add(app)
  }
  for (const id of ids) if (!environment.apps.includes(id) && !environment.optionalApps?.includes(id)) return
  const has = (group: string[]) => group.some((id) => ids.has(id))
  if (has(media)) return has(development) || has(data) ? undefined : environment.bundleImages?.media
  if (has(data)) return environment.bundleImages?.data
  if (has(development)) return environment.bundleImages?.development
  return environment.image
}

export function imageApplications(env: Environment, image: string): string[] {
  if (env.image === image) return [...env.apps]
  if (env.bundleImages?.data === image) return [...env.apps, ...development, ...data]
  if (env.bundleImages?.development === image) return [...env.apps, ...development]
  if (env.bundleImages?.media === image) return [...env.apps, ...media]
  return []
}
