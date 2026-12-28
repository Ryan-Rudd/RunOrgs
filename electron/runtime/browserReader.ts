/**
 * Anonymous one-document policy boundary for an approved employee read. Never
 * send profile cookies or run remote scripts on behalf of an employee.
 */
import { Resolver } from 'node:dns/promises'
import { isIP, BlockList } from 'node:net'
import * as http from 'node:http'
import * as https from 'node:https'

const privateNetworks = new BlockList()
for (const [network, mask] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  privateNetworks.addSubnet(network, mask)

export const publicV4 = (ip: string) => isIP(ip) === 4 && !privateNetworks.check(ip)
export function browserUrl(input: string, fixtureOrigin?: string, employee = false) {
  let url: URL
  try {
    url = new URL(input)
  } catch {
    throw new Error('Enter a complete HTTPS address.')
  }
  if (url.username || url.password || (employee && (url.search || url.hash)) || input.length > 2048)
    throw new Error('Use a public document address without credentials or private parameters.')
  if (fixtureOrigin && url.origin === fixtureOrigin && url.protocol === 'http:' && url.hostname === '127.0.0.1')
    return url
  if (
    url.protocol !== 'https:' ||
    url.port ||
    isIP(url.hostname) ||
    url.hostname.startsWith('[') ||
    !url.hostname.replace(/\.$/, '').includes('.') ||
    /\.(localhost|localdomain|test|example|invalid|local|internal|onion|arpa|home)\.?$/i.test(url.hostname)
  )
    throw new Error('Only public HTTPS sites on the standard port are permitted.')
  return url
}

function readable(html: string) {
  // This lossy HTML-to-text conversion is for relevance only. The browser
  // receives escaped text under an inert document policy, never raw markup.
  let skip = '',
    text = ''
  for (const token of html.split(/(<[^<>]{0,4096}>)/)) {
    if (token.startsWith('<!') || token.startsWith('<?')) continue
    const tag = /^<\s*(\/?)\s*([a-zA-Z0-9]+)/.exec(token)
    if (!tag && !skip) text += token
    if (!tag) continue
    const name = tag[2].toLowerCase()
    if (skip) {
      if (tag[1] && name === skip) skip = ''
    } else if (!tag[1] && ['script', 'style', 'svg', 'noscript', 'template', 'head'].includes(name)) skip = name
    else if (['p', 'div', 'li', 'br', 'h1', 'h2', 'h3', 'section', 'tr'].includes(name)) text += '\n'
  }
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
}

async function addressesFor(host: string, signal: AbortSignal): Promise<string[]> {
  const resolver = new Resolver({ timeout: 3000, tries: 2 })
  const cancel = () => resolver.cancel()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    return await resolver.resolve4(host).catch(() => [])
  } finally {
    signal.removeEventListener('abort', cancel)
    signal.throwIfAborted()
  }
}

// The query stays on this host. Preserve one contiguous window so a table of
// contents and unrelated examples cannot be spliced together as one quotation.
export function documentWindow(text: string, question = '') {
  if (!question || text.length <= 5600) return text.slice(0, 8000)
  const terms = (value: string) => (value.toLowerCase().match(/[a-z]{4,}/g) ?? []).map((word) => word.slice(0, 5))
  const query = new Set(
    terms(question.replace(/https?:\/\/\S+/gi, '').slice(0, 1500)).filter(
      (word) =>
        !/^(?:this|that|from|what|with|which|first|page|would|about|actua|publi|resea|befor|only|other|need|evide|curre|sourc|reque|autho|using|exact|ident|actio)$/.test(
          word,
        ),
    ),
  )
  // A leading noun phrase tends to name the subject. Later terms often
  // describe a related use case in a different section of the same manual.
  const subject = [...query].slice(0, 3)
  const windows: { at: number; matches: Set<string> }[] = []
  const freq = new Map<string, number>()
  for (let at = 0; at < text.length; at += 480) {
    const matches = new Set(terms(text.slice(at, at + 980)).filter((t) => query.has(t)))
    for (const word of matches) freq.set(word, (freq.get(word) ?? 0) + 1)
    windows.push({ at, matches })
  }
  let best = 0,
    start = 0
  for (const { at, matches } of windows) {
    // Indexes repeat section headings but usually have no substantive details.
    const index = /\b(table of contents|on this page)\b/i.test(text.slice(Math.max(0, at - 480), at + 980))
    const passage = terms(text.slice(at, at + 980))
    const phrase =
      subject.length > 1 &&
      passage.some((t, i) => t === subject[0] && passage.slice(i + 1, i + 4).includes(subject[1]))
    const score =
      (index ? 0.15 : 1) *
      (Number(phrase) * 6 +
        [...matches].reduce(
          (sum, word) => sum + Math.log(1 + windows.length / freq.get(word)!) * (subject.includes(word) ? 2 : 1),
          0,
        ))
    if (score > best) {
      best = score
      start = Math.max(0, Math.min(at - 900, text.length - 5500))
    }
  }
  const boundary = text.lastIndexOf('\n', start)
  if (boundary >= 0 && start - boundary < 160) start = boundary + 1
  return (
    (start ? '[Earlier text omitted]\n' : '') +
    text.slice(start, start + 5500) +
    (start + 5500 < text.length ? '\n[Later text omitted]' : '')
  )
}

export async function fetchDocument(url: URL, signal: AbortSignal, fixtureOrigin?: string, question?: string) {
  signal.throwIfAborted()
  const fixture = fixtureOrigin === url.origin && url.protocol === 'http:' && url.hostname === '127.0.0.1'
  const addresses = fixture ? ['127.0.0.1'] : await addressesFor(url.hostname, signal)
  if (!addresses.length || (!fixture && !addresses.every(publicV4)))
    throw new Error('The site did not resolve to a public IPv4 address.')
  signal.throwIfAborted()
  return new Promise<string>((resolve, reject) => {
    // Connect to the checked address once, retaining TLS certificate validation
    // and the requested host header. Do not follow redirects or delegate DNS.
    const req = (fixture ? http : https).get(
      {
        hostname: addresses[0],
        family: 4,
        servername: url.hostname,
        rejectUnauthorized: true,
        port: fixture ? Number(url.port) : 443,
        path: url.pathname,
        agent: false,
        signal,
        headers: {
          Host: url.host,
          Accept: 'text/html, text/plain',
          'Accept-Encoding': 'identity',
          'User-Agent': 'RunOrgs/1.0 (approved document reader)',
        },
      },
      (res) => {
        const fail = (message: string) => {
          reject(new Error(message))
          res.destroy()
        }
        if (res.statusCode !== 200)
          return fail(
            'Document returned HTTP ' + res.statusCode + '. Redirects and sign-in prompts require owner review.',
          )
        const type = (res.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
        if (
          !['text/html', 'text/plain'].includes(type) ||
          (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity')
        )
          return fail('Only uncompressed HTML or plain text can be inspected.')
        let bytes = 0
        const data: Buffer[] = []
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length
          if (bytes > 512 * 1024) return fail('The page exceeded the 512 KB document limit.')
          data.push(chunk)
        })
        res.on('error', () => reject(new Error('The site interrupted the read.')))
        res.on('end', () => {
          const source = Buffer.concat(data).toString('utf8')
          if (
            type === 'text/html' &&
            /<input\b[^>]{0,1024}(?:password|one-time-code)|verify (?:you are|that you are) human|enter your verification code|captcha challenge/i.test(
              source,
            )
          )
            return reject(new Error('Sign-in or verification required. Ask the owner to inspect the browser.'))
          const text = documentWindow(type === 'text/html' ? readable(source) : source.trim(), question)
          if (!text) return reject(new Error('No readable public text. The owner can inspect this page directly.'))
          resolve(text)
        })
      },
    )
    req.on('error', () =>
      reject(new Error(signal.aborted ? 'Browser read stopped.' : 'The HTTPS document could not be retrieved.')),
    )
  })
}
