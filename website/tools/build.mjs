import { build } from 'vite'
import { writeFile, readFile } from 'node:fs/promises'
import { buildPages } from './pages.mjs'
const origin = process.env.SITE_ORIGIN ? new URL(process.env.SITE_ORIGIN).origin : ''
await build({ configFile: false, build: { target: 'es2022', chunkSizeWarningLimit: 750 } })
await buildPages()
const html = await readFile('dist/index.html', 'utf8')
await writeFile(
  'dist/index.html',
  html.replace(
    '<!-- origin -->',
    origin
      ? `<link rel="canonical" href="${origin}/"><meta property="og:url" content="${origin}/"><meta property="og:image" content="${origin}/posters/share.jpg">`
      : '<meta name="robots" content="noindex">',
  ),
)
await writeFile(
  'dist/robots.txt',
  origin ? 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml' : 'User-agent: *\nDisallow: /',
)
if (origin)
  await writeFile(
    'dist/sitemap.xml',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      ['', 'product/', 'docs/', 'open-source/', 'cloud/', 'privacy/', 'terms/']
        .map((p) => '<url><loc>' + origin + '/' + p + '</loc></url>')
        .join('') +
      '</urlset>',
  )
