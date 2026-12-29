import { cp, readFile, writeFile, mkdir } from 'node:fs/promises'
import { getReleases } from './releases.mjs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const origin = process.env.SITE_ORIGIN ? new URL(process.env.SITE_ORIGIN).origin : ''
const repo = 'https://github.com/Ryan-Rudd/RunOrgs'
const releases = await getReleases()
const setup = await readFile('setup.html', 'utf8')
const head = await readFile('head.html', 'utf8')
await mkdir('dist', { recursive: true })
await cp('public', 'dist', { recursive: true })
for (const [file, path, title] of [
  ['index', '/', 'RunOrgs — Open-source desktop for managing AI employees'],
  ['install', '/install.html', 'Run RunOrgs locally — Desktop setup'],
]) {
  const html = (await readFile(file + '.html', 'utf8'))
    .replace('@head', head)
    .replace('@setup', setup)
    .replace(
      '@downloads',
      releases
        .map(
          (r) =>
            `<a class="pill" data-event="download_click" href="${r.url}">Download for ${r.platform} · ${r.arch} · ${r.version} ${r.type}</a>`,
        )
        .join(''),
    )
    .replaceAll('@repo', repo)
    .replaceAll('@title', title)
    .replace(
      '@canonical',
      origin
        ? `<link rel="canonical" href="${origin + path}"><meta property="og:url" content="${origin + path}"><meta property="og:image" content="${origin}/share.jpg">`
        : '<meta name="robots" content="noindex">',
    )
  await writeFile('dist/' + file + '.html', html)
}
await writeFile(
  'dist/robots.txt',
  origin ? 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml' : 'User-agent: *\nDisallow: /',
)
if (origin)
  await writeFile(
    'dist/sitemap.xml',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      ['/', '/install.html'].map((p) => '<url><loc>' + origin + p + '</loc></url>').join('') +
      '</urlset>',
  )
console.log('Public installers:', releases.length)
