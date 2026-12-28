import { createServer, type IncomingMessage } from 'node:http'
import { z } from 'zod'
import { TeamError, type TeamStore } from './access'

export type Assets = { page: string; script: string; css: string }
async function body(req: IncomingMessage) {
  if (req.headers['content-type'] !== 'application/json' || req.headers['content-encoding'])
    throw new TeamError(415, 'Expected a JSON request.')
  if (Number(req.headers['content-length']) > 8192) throw new TeamError(413, 'Request too large.')
  const data: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 8192) throw new TeamError(413, 'Request too large.')
    data.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(data).toString())
  } catch {
    throw new TeamError(400, 'Invalid request.')
  }
}
const noInput = z.strictObject({})
export async function serve(store: TeamStore, assets: Assets, port: number) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Choose a valid loopback port.')
  let origin = ''
  let interval = 0,
    attempts = 0
  const server = createServer(
    { maxHeaderSize: 8192, requestTimeout: 10000, headersTimeout: 8000 },
    async (req, res) => {
      const reply = (status: number, data: unknown, mime = 'application/json') => {
        res.writeHead(status, {
          'Content-Type': mime + '; charset=utf-8',
          'Content-Security-Policy':
            "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'",
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY',
          'Cross-Origin-Resource-Policy': 'same-origin',
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
        })
        res.end(mime === 'application/json' ? JSON.stringify(data) : data)
      }
      try {
        if (
          !origin ||
          req.socket.remoteAddress !== '127.0.0.1' ||
          'http://' + req.headers.host !== origin ||
          Object.keys(req.headers).some((name) => name === 'forwarded' || name.startsWith('x-forwarded-'))
        )
          throw new TeamError(403, 'Direct loopback access required.')
        const url = req.url
        if (req.method === 'GET') {
          if (url === '/') return reply(200, assets.page, 'text/html')
          if (url === '/companion.js') return reply(200, assets.script, 'text/javascript')
          if (url === '/companion.css') return reply(200, assets.css, 'text/css')
        }
        if (req.method !== 'POST' || !url || !['/join', '/read', '/check', '/reply', '/logout'].includes(url))
          throw new TeamError(404, 'Unavailable.')
        if (
          req.headers.origin !== origin ||
          (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
        )
          throw new TeamError(403, 'Use the local companion page.')
        const input = await body(req)
        if (url === '/join') {
          const now = Date.now()
          if (now - interval >= 60000) {
            interval = now
            attempts = 0
          }
          if (++attempts > 24) throw new TeamError(429, 'Please retry after one minute.')
          return reply(200, store.join(z.strictObject({ code: z.string() }).parse(input).code))
        }
        const key = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '')?.[1]
        if (!key) throw new TeamError(401, 'Start a new session.')
        if (url === '/reply') return reply(200, store.comment(key, input))
        noInput.parse(input)
        if (url === '/logout') return reply(200, store.logout(key))
        if (url === '/check') return reply(200, store.check(key))
        return reply(200, store.read(key))
      } catch (e) {
        if (e instanceof TeamError) return reply(e.status, { error: e.message })
        if (e instanceof z.ZodError) return reply(400, { error: 'Check the fields and remove sensitive text.' })
        reply(500, { error: 'Project temporarily unavailable.' })
      }
    },
  )
  server.maxConnections = 48
  server.maxRequestsPerSocket = 100
  server.setTimeout(15000)
  await new Promise<void>((resolve, reject) => {
    const fail = (error: Error) => reject(error)
    server.once('error', fail)
    server.listen(port, '127.0.0.1', () => {
      server.off('error', fail)
      const address = server.address()
      if (!address || typeof address === 'string') return reject(Error('Loopback unavailable.'))
      origin = 'http://127.0.0.1:' + address.port
      resolve()
    })
  })
  return {
    origin,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      }),
  }
}
