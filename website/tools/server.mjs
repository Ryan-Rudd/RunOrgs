import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { brotliCompressSync, constants } from 'node:zlib'
import { extname } from 'node:path'
const types = {
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
}
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  try {
    if (!/^\/[a-zA-Z0-9_./-]*$/.test(path) || path.includes('..')) throw Error()
    let body = await readFile(
      new URL('../dist' + (path.endsWith('/') ? path + 'index.html' : path), import.meta.url),
    )
    const type = types[extname(path)] || types['.html']
    res.setHeader('content-type', type)
    if (type.startsWith('text/') && req.headers['accept-encoding']?.includes('br')) {
      body = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })
      res.setHeader('vary', 'Accept-Encoding')
      res.setHeader('content-encoding', 'br')
    }
    res.setHeader(
      'cache-control',
      /^\/assets\/.+-[\w-]{8}\.js$/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache',
    )
    res.end(body)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
}).listen(Number(process.env.PORT || 4832), '127.0.0.1', () => console.log('http://127.0.0.1:4832'))
