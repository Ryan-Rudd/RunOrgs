// Build-time only. Keep the documented source install whenever GitHub cannot
// confirm a public release and a reachable, explicitly labelled desktop asset.
const repo = 'Ryan-Rudd/RunOrgs'
const latest = `https://api.github.com/repos/${repo}/releases/latest`
const formats = {
  dmg: ['macOS', 'DMG'],
  pkg: ['macOS', 'PKG'],
  zip: ['macOS', 'ZIP'],
  exe: ['Windows', 'EXE'],
  msi: ['Windows', 'MSI'],
  appimage: ['Linux', 'AppImage'],
  deb: ['Linux', 'DEB'],
  rpm: ['Linux', 'RPM'],
}
const arches = {
  arm64: 'arm64',
  aarch64: 'arm64',
  x64: 'x64',
  amd64: 'x64',
  x86_64: 'x64',
  ia32: 'x86',
  x86: 'x86',
  universal: 'universal',
}
const markers = {
  macOS: ['mac', 'macos', 'darwin'],
  Windows: ['win', 'win32', 'windows', 'setup'],
  Linux: ['linux'],
}

function describe(asset, version) {
  const { name, state, size, browser_download_url: url } = asset
  if (state !== 'uploaded' || !Number.isSafeInteger(size) || size < 1) return
  if (!/^RunOrgs[.-][a-z0-9._-]+$/i.test(name)) return
  if (url !== `https://github.com/${repo}/releases/download/${version}/${name}`) return
  const tokens = name
    .toLowerCase()
    .replace(/([.-])v?(\d+\.\d+\.\d+)(?=[.-])/, (match, separator, number) =>
      number === version.replace(/^v/, '') ? separator : match,
    )
    .split(/[.-]/)
    .filter(Boolean)
    .slice(1)
  const format = tokens.pop()
  if (!Object.hasOwn(formats, format)) return
  const [platform, type] = formats[format]
  const labels = tokens.filter((t) => Object.hasOwn(arches, t))
  if (labels.length !== 1) return
  const arch = arches[labels[0]]
  if (arch === 'universal' && platform !== 'macOS') return
  const qualifiers = tokens.filter((t) => t !== labels[0])
  if (qualifiers.some((t) => !markers[platform].includes(t))) return
  // Unlike platform-specific formats, app archives need an explicit Mac marker.
  if (type === 'ZIP' && !qualifiers.length) return
  return { platform, arch, version, type, url }
}

export async function getReleases(request = fetch) {
  const signal = AbortSignal.timeout(5000)
  try {
    const response = await request(latest, { signal, cache: 'no-store' })
    if (!response.ok) return []
    const { draft, prerelease, tag_name: version, assets } = await response.json()
    if (draft !== false || prerelease !== false || !/^v?\d+\.\d+\.\d+$/.test(version)) return []
    const downloads = await Promise.all(
      assets.map(async (asset) => {
        const candidate = describe(asset, version)
        if (!candidate) return
        try {
          const head = await request(candidate.url, { method: 'HEAD', signal, cache: 'no-store' })
          if (!head.ok || head.headers.get('content-type')?.startsWith('text/')) return
          if (Number(head.headers.get('content-length')) === asset.size) return candidate
        } catch {
          // A single broken download should not hide verified sibling assets.
        }
      }),
    )
    return downloads.filter(Boolean)
  } catch {
    return []
  }
}
