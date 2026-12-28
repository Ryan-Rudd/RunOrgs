import { bundles } from './catalog'
import { environmentImage, imageApplications } from './environments'
import type { CatalogEntry, DesiredWorkstation, Environment, PlanOptions, Requirements } from './planTypes'

const unique = (values: string[]) => [...new Set(values)]
const stop = (reason: string) => ({ reason })
const badImage = (s: string | undefined) => !s || !/^sha256:[0-9a-f]{64}$/.test(s)

export function selectImage(
  env: Environment,
  catalog: readonly CatalogEntry[],
  d: DesiredWorkstation,
  r: Requirements,
  o: PlanOptions,
) {
  const policy = o.policy ?? {}
  if (policy.allowedEnvironments && !policy.allowedEnvironments.includes(env.id))
    return stop('Excluded by company environment policy.')
  if (r.osVersions.some((v) => env.version !== v && !env.version.startsWith(v + '.')))
    return stop('Requires ' + r.operatingSystems.join(' and ') + ' ' + r.osVersions.join(' and ') + '.')
  if (r.operatingSystems.some((os) => os !== env.os))
    return stop(
      'Requires ' +
        r.operatingSystems
          .map((os) =>
            os === 'windows'
              ? 'a licensed Windows workstation'
              : os === 'macos'
                ? 'a compatible macOS workstation'
                : os,
          )
          .join(' and ') +
        '.',
    )
  if (r.hardware.length) return stop(r.hardware.join(', ') + ' requires a different provider.')
  if (r.requiredCapabilities.includes('glibc') && env.os === 'alpine')
    return stop('Alpine uses musl. This software needs glibc.')
  if (r.requiredCapabilities.includes('headless') && env.desktop !== 'none')
    return stop('A headless environment is required.')
  if (r.requiredCapabilities.includes('desktop') && env.desktop === 'none')
    return stop('A graphical desktop is required.')
  const arch = o.host?.arch ?? r.architectures[0]
  if (arch && (!env.architectures.includes(arch) || r.architectures.some((a) => a !== arch)))
    return stop('Incompatible CPU architecture.')
  const ids = new Set([...env.apps, ...(env.optionalApps ?? [])])
  const lookup = (id: string) => catalog.find((a) => a.id === id)
  const blocked = policy.blockedApps ?? []
  const excluded = env.apps.find((id) => blocked.includes(id))
  if (excluded) return stop('Company policy blocks ' + excluded + ' in the base image.')
  const requestedBundles = unique(d.bundles ?? [])
  const mandatory = [...r.requiredApps]
  if (mandatory.some((id) => ['excel-vba', 'microsoft-excel'].includes(id)))
    return stop(
      'Microsoft Excel requires a compatible workstation and a license. LibreOffice cannot guarantee VBA compatibility.',
    )
  for (const id of requestedBundles) {
    const bundle = bundles.find((b) => b.id === id)
    if (!bundle || !env.bundles.includes(id)) return stop('Bundle unavailable: ' + id + '.')
    mandatory.push(...bundle.apps)
  }
  if (r.browserAutomation) {
    const tool = catalog.find((a) => a.capabilities.includes('browser-automation') && ids.has(a.id))
    if (!tool) return stop('Browser automation requires a supported automation tool.')
    mandatory.push(tool.id)
  }
  const resolve = (apps: string[]) => {
    const result = unique(apps)
    for (const id of result) {
      const entry = lookup(id)
      if (!entry || !ids.has(id)) return stop('Missing required application: ' + id + '.')
      if (blocked.includes(id)) return stop('Company policy blocks ' + entry.name + '.')
      if (entry.requiresLicense) return stop(entry.name + ' needs a verified license.')
      if (arch && entry.architectures && !entry.architectures.includes(arch))
        return stop(entry.name + ' is incompatible with ' + arch + '.')
      for (const dep of entry.dependencies ?? []) if (!result.includes(dep)) result.push(dep)
    }
    for (const app of result)
      if (lookup(app)?.conflicts?.some((c) => result.includes(c) || env.apps.includes(c)))
        return stop('Conflicting software: ' + app + '.')
    let image = environmentImage(env, result, requestedBundles)
    if (!image) return stop('No single image supports all requested applications.')
    if (
      o.imageDigests !== undefined &&
      badImage(o.imageDigests[image]) &&
      env.bundleImages?.development === image &&
      env.bundleImages.data &&
      !badImage(o.imageDigests[env.bundleImages.data])
    )
      image = env.bundleImages.data
    for (const id of imageApplications(env, image)) {
      if (blocked.includes(id)) return stop('Company policy blocks ' + id + ' in this image.')
      const installed = lookup(id)
      if (installed?.requiresLicense) return stop(installed.name + ' needs a verified license.')
      if (arch && installed?.architectures && !installed.architectures.includes(arch))
        return stop(installed.name + ' is incompatible with ' + arch + '.')
    }
    const digest = o.imageDigests?.[image]
    if (o.imageDigests !== undefined && badImage(digest)) return stop('No verified local image for ' + image + '.')
    return { image, digest, apps: result }
  }
  // An installed development layer can satisfy an optional preference even
  // when the corresponding base tag isn't present, and vice versa.
  const preferred = unique(r.preferredApps).filter((id) => !mandatory.includes(id))
  const attempts = [resolve([...mandatory, ...preferred]), resolve(mandatory)]
  for (const id of preferred) attempts.push(resolve([...mandatory, id]))
  const matches = attempts.filter((a) => 'apps' in a)
  if (!matches.length) return attempts[1] as { reason: string }
  const best = matches.sort(
    (a, b) =>
      preferred.filter((id) => b.apps.includes(id)).length - preferred.filter((id) => a.apps.includes(id)).length,
  )[0]
  let result = best
  for (const id of preferred) {
    if (result.apps.includes(id)) continue
    const more = resolve([...result.apps, id])
    if (!('reason' in more)) result = more
  }
  const optionalMissing = preferred.filter((id) => !result.apps.includes(id))
  const matchedBundles = bundles.filter(
    (b) => b.apps.length && env.bundles.includes(b.id) && b.apps.every((id) => result.apps.includes(id)),
  )
  return { ...result, optionalMissing, bundles: unique([...requestedBundles, ...matchedBundles.map((b) => b.id)]) }
}
