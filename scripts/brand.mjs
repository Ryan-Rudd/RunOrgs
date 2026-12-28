import fs from 'node:fs'
import sharp from 'sharp'
const symbol =
  '<path fill-rule="evenodd" d="M3 2h14a10 10 0 0 1 4 19.17L30 30h-9.8L10 19.4V30H3zm7 4.2v12l10-6z"/>'
const svg = (content, fill, w = 32) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' 32" fill="' + fill + '">' + content + '</svg>'
for (const [name, fill] of Object.entries({
  symbol: 'currentColor',
  'symbol-light': '#fff',
  'symbol-dark': '#111114',
  loading: '#f3f3f5',
  favicon: '#929297',
}))
  fs.writeFileSync('public/' + name + '.svg', svg(symbol, fill))
fs.writeFileSync(
  'public/wordmark.svg',
  svg(
    symbol +
      '<text x="38" y="25" font-size="25" font-family="Inter,Helvetica,sans-serif" font-weight="600" letter-spacing="-1">RunOrgs</text>',
    'currentColor',
    150,
  ),
)
const icon = svg(
  '<rect x="2" y="2" width="28" height="28" rx="6.4" fill="#19191e" stroke="#35353a" stroke-width=".16"/><g transform="translate(6.8 6.5) scale(.59)">' +
    symbol +
    '</g>',
  '#fff',
)
fs.writeFileSync('public/app-icon.svg', icon)
await sharp(Buffer.from(icon), { density: 2304 }).png().toFile('build/icon.png')
if (process.platform === 'darwin') {
  const dir = 'build/icon.iconset'
  fs.mkdirSync(dir, { recursive: true })
  for (const n of [16, 32, 128, 256, 512])
    for (const x of [1, 2])
      await sharp('build/icon.png')
        .resize(n * x)
        .toFile(dir + '/icon_' + n + 'x' + n + (x === 2 ? '@2x' : '') + '.png')
}
await sharp('build/icon.png').resize(64).toFile('public/icon.png')
