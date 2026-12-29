// Service-only reader. A document cannot supply request headers, destinations,
// cookies, credentials, scripts or images to an employee's computer.
import dns from 'node:dns/promises'
import https from 'node:https'
import { BlockList, isIP } from 'node:net'
import { Transform, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'

const LIMIT = 8 * 1024 * 1024
const MAX_TEXT = 160_000
const BAD_URL = 'Choose a public HTTPS page without a login, credentials or query parameters.'
const RESTRICTED = 'This address is outside the public internet. Choose a public HTTPS page.'
const LOGIN = 'This page needs sign-in or verification. Choose a public page that opens without an account.'
const TOO_LARGE = 'The page exceeds the 8 MB reading limit. Choose a smaller document.'
class ReaderError extends Error {}
function refuse(message) { throw new ReaderError(message) }

// Intentionally conservative subset of the IANA IPv4 and IPv6 special-purpose
// address registries. Accept only globally assigned IPv6 unicast space.
const excluded = new BlockList()
for (const cidr of [
  '0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','168.63.129.16/32','169.254.0.0/16',
  '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.31.196.0/24','192.52.193.0/24',
  '192.88.99.0/24','192.168.0.0/16','192.175.48.0/24','198.18.0.0/15',
  '198.51.100.0/24','203.0.113.0/24','224.0.0.0/3','2001::/23','2001:db8::/32',
  '2002::/16','2620:4f:8000::/48','3fff::/20'
]) {
  const [address, prefix] = cidr.split('/')
  excluded.addSubnet(address, Number(prefix), isIP(address) === 4 ? 'ipv4' : 'ipv6')
}
const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')

export function publicAddress(address) {
  if (typeof address !== 'string' || address.includes('%')) return false
  if (isIP(address) === 4) return !excluded.check(address)
  return isIP(address) === 6 && globalV6.check(address, 'ipv6') && !excluded.check(address, 'ipv6')
}

const reservedName = /(?:^|\.)(?:localhost|local|internal|home|lan|onion|arpa|corp|localdomain)$/i
const privateRoute = /(?:^|[./:#_-])(?:log[-_]?(?:in|out)|sign[-_]?(?:in|out|up)|oauth2?|authorize|authorization|sso|auth|password|reset[-_]?password|sessions?|magic[-_]?link|unsubscribe|checkout|delete|cancel|confirm|verify|token)(?:$|[./:#_-])/i
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

export function publicURL(raw, base) {
  if (typeof raw !== 'string' || !raw || raw.length > 2048 || /[\x00-\x20\x7f\\]/u.test(raw) ||
      (!base && !/^https:\/\/[^/]/i.test(raw))) refuse(BAD_URL)
  let url, route
  try {
    url = new URL(raw, base)
    route = decodeURIComponent(url.pathname + url.hash)
  } catch { refuse(BAD_URL) }
  const name = url.hostname
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.href.includes('?') ||
      url.href.length > 2048 || name.length > 253 || !name.includes('.') || isIP(name) || reservedName.test(name) ||
      !name.split('.').every(part => label.test(part)) || privateRoute.test(name + route) ||
      /[\\?;&=@\x00-\x1f\x7f]|%[0-9a-f]{2}/i.test(route)) refuse(BAD_URL)
  if (base && url.origin !== new URL(base).origin) refuse('This link leaves the selected website. Open the other site as a separate assignment.')
  return url
}

function bounded(promise, signal) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason)
    signal.addEventListener('abort', stop, {once:true})
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop))
  })
}

async function get(url, signal) {
  // Resolve once per hop. Pin only the verified records into the TLS connection.
  // Keep SNI, certificate verification and the Host header on the original name.
  const addresses = await bounded(dns.lookup(url.hostname, {all:true, order:'ipv4first'}), signal)
  if (!addresses.length || addresses.some(a => a.family !== isIP(a.address) || !publicAddress(a.address))) refuse(RESTRICTED)
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const request = https.request({
      hostname: url.hostname, servername: url.hostname, port:443, path:url.pathname, method:'GET',
      agent:false, signal, rejectUnauthorized:true, maxHeaderSize:32_768, autoSelectFamily:true,
      lookup(host, options, callback) {
        if (host !== url.hostname) return callback(new ReaderError(RESTRICTED))
        if (options.all) callback(null, addresses)
        else callback(null, addresses[0].address, addresses[0].family)
      },
      headers:{
        Accept:'text/html, application/xhtml+xml, text/plain;q=0.9',
        'Accept-Encoding':'gzip, deflate, br',
        'User-Agent':'RunOrgsDesktop/1.0 (user-initiated public document reader)'
      }
    }, resolve)
    request.on('error', reject)
    request.end()
  })
}

async function documentBody(res, signal) {
  if (Number(res.headers['content-length']) > LIMIT) refuse(TOO_LARGE)
  const type = res.headers['content-type'] || ''
  const mime = type.split(';')[0].trim().toLowerCase()
  if (!['text/html','application/xhtml+xml','text/plain'].includes(mime))
    refuse('This reader supports HTML and plain text. Choose a public document in one of those formats.')
  const charset = /charset\s*=\s*["']?([a-z0-9_-]+)/i.exec(type)?.[1] || 'utf-8'
  let decoder
  try { decoder = new TextDecoder(charset) } catch { refuse('This page uses an unsupported character encoding.') }
  const encoding = (res.headers['content-encoding'] || 'identity').trim().toLowerCase()
  const streams = []
  if (encoding === 'gzip') streams.push(createGunzip())
  else if (encoding === 'br') streams.push(createBrotliDecompress())
  else if (encoding === 'deflate') streams.push(createInflate())
  else if (encoding !== 'identity') refuse('The site used unsupported compression. Choose a different public page.')
  let transferred = 0, expanded = 0
  const chunks = []
  await pipeline(res,
    new Transform({transform(chunk, _, done) {
      transferred += chunk.length
      if (transferred > LIMIT) return done(new ReaderError(TOO_LARGE))
      done(null, chunk)
    }}),
    ...streams,
    new Writable({write(chunk, _, done) {
      expanded += chunk.length
      if (expanded > LIMIT) return done(new ReaderError(TOO_LARGE))
      chunks.push(chunk)
      done()
    }}),
    {signal}
  )
  return {html:mime !== 'text/plain', text:decoder.decode(Buffer.concat(chunks))}
}

export async function readPublic(raw, {signal, focus} = {}) {
  let url = publicURL(raw)
  const timeout = AbortSignal.timeout(25_000)
  const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout
  const visited = new Set()
  try {
    for (let hop = 0; hop <= 4; hop++) {
      deadline.throwIfAborted()
      if (visited.has(url.pathname)) refuse('The website keeps redirecting. Choose a direct document link.')
      visited.add(url.pathname)
      const res = await get(url, deadline)
      try {
        if ([301,302,303,307,308].includes(res.statusCode)) {
          const next = publicURL(res.headers.location, url)
          if (!next.hash) next.hash = url.hash
          url = next
          continue
        }
        if ([401,403,407].includes(res.statusCode) || res.headers['www-authenticate']) refuse(LOGIN)
        if (res.statusCode === 429) refuse('The website is limiting requests. Try again later.')
        if (res.statusCode !== 200) refuse('The website did not return a complete document (HTTP ' + res.statusCode + ').')
        const doc = await documentBody(res, deadline)
        deadline.throwIfAborted()
        return parseDocument(doc.text, url, doc.html, focus)
      } finally { res.destroy() }
    }
    refuse('Too many redirects. Choose a direct document link.')
  } catch (error) {
    signal?.throwIfAborted()
    if (timeout.aborted) refuse('The website took too long. Retry or choose a different public page.')
    if (error instanceof ReaderError) throw error
    refuse('Could not read this public page securely. Check the address or try again later.')
  }
}

const entities = {
  amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',thinsp:' ',emsp:' ',ensp:' ',ndash:'–',mdash:'—',
  lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',hellip:'…',pound:'£',euro:'€',copy:'©',middot:'·',times:'×',shy:''
}
function decoded(text) {
  return text.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]{2,10});/gi,(all,name) => {
    if (name[0] !== '#') return Object.hasOwn(entities,name) ? entities[name] : all
    const n = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2),16) : Number(name.slice(1))
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' '
  })
}
function clean(value) {
  return value.replace(/[\x00-\x09\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .replace(/[^\S\n]+/gu,' ').replace(/ *\n[ \n]*/gu,'\n').trim()
}
const voidTags = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '))
const blockedTags = new Set('style template nav footer form iframe svg canvas math object button textarea select'.split(' '))
const blocks = new Set('p br hr div article section main ul ol li h1 h2 h3 h4 h5 h6 table tr dd dt pre blockquote figure figcaption'.split(' '))
function attributes(tag) {
  const result = Object.create(null)
  for (const hit of tag.matchAll(/([^\s=/>'"]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gu)) {
    const name = hit[1].toLowerCase()
    if (['href','id','name','type','role','style','hidden','aria-hidden','class','autocomplete'].includes(name))
      result[name] = decoded(hit[2] ?? hit[3] ?? hit[4] ?? '')
  }
  return result
}
function sectionName(value) {
  return value.normalize('NFC').toLowerCase().replace(/[_\s]+/gu, ' ').trim()
}

export const previewGap = '\n[Document preview shortened]\n'

function preview(raw, focus) {
  if (raw.length <= MAX_TEXT) return raw
  // A trusted caller may nominate a location, never replacement content.
  // Keep both ends visible and mark each omitted passage in the reader.
  const center = focus?.(raw) ?? 0
  const start = Math.max(20_000, Math.min(raw.length - 139_900, center - 59_950))
  const end = start + 119_900
  return raw.slice(0,20_000) + (start === 20_000 ? '' : previewGap) + raw.slice(start,end) +
    (end === raw.length - 20_000 ? '' : previewGap) + raw.slice(-20_000)
}

// Text-only, bounded scanner. Never insert these strings as markup. Hidden
// descendants are not evidence. No external styles, resources or scripts run.
export function parseDocument(source, url, html = true, focus) {
  if (typeof url === 'string') url = publicURL(url)
  if (source.length > LIMIT) refuse(TOO_LARGE)
  const pieces = [], stack = [], headings = [], anchors = new Map(), links = new Map()
  const fragment = sectionName(decodeURIComponent(url.hash.slice(1)))
  let title = '', cursor = 0, tags = 0
  function finish(node) {
    if (node.hidden) return
    if (blocks.has(node.name)) pieces.push('\n')
    if (node.name === 'title' || (node.href && links.size < 100) || node.level) {
      // Limit work for long, nested or malformed headings and link labels.
      let label = ''
      for (let i = node.start; i < pieces.length && label.length < 1024; i++) label += pieces[i].slice(0,1024)
      const text = clean(label).replace(/\s+/gu,' ').slice(0,220)
      if (node.name === 'title') {
        if (!title) title = text
        pieces.length = node.start
      } else if (node.level && text) {
        headings.push({text, id:node.id, level:node.level, start:node.start})
      } else if (node.href && text && links.size < 100) {
        try {
          const href = publicURL(node.href, url).href
          if (href !== url.href && !links.has(href)) links.set(href,{text:text.slice(0,120), url:href})
        } catch { /* Off-site, interactive and private links are unavailable. */ }
      }
    }
  }
  if (!html) pieces.push(source)
  else while (cursor < source.length) {
    const at = source.indexOf('<', cursor)
    const parent = stack.at(-1)
    if (!parent?.hidden && (at < 0 || at > cursor)) {
      pieces.push(decoded(source.slice(cursor, at < 0 ? undefined : at)).replace(/\s+/gu,' '))
    }
    if (at < 0) break
    if (++tags > 400_000) refuse('This document is too complex. Choose a smaller page.')
    if (source.startsWith('<!--',at)) {
      const end = source.indexOf('-->',at + 4)
      if (end < 0) break
      cursor = end + 3
      continue
    }
    const match = /^<(\/?)([a-z][a-z0-9:-]{0,63})(?=[\s/>])/i.exec(source.slice(at, at + 68))
    if (!match && !source.startsWith('<!', at) && !source.startsWith('<?', at)) {
      if (!parent?.hidden) pieces.push('<')
      cursor = at + 1
      continue
    }
    // Respect '>' in quoted attributes without allowing an unbounded tag scan.
    let quote = '', end = at + (match?.[0].length ?? 2)
    for (; end < source.length && end - at < 512_000; end++) {
      const c = source[end]
      if (quote) { if (c === quote) quote = '' }
      else if (c === '"' || c === "'") quote = c
      else if (c === '>') break
    }
    if (source[end] !== '>') refuse('The page markup is incomplete. Choose a different public page.')
    cursor = end + 1
    if (!match) continue
    const name = match[2].toLowerCase()
    if (match[1]) {
      const found = stack.findLastIndex(item => item.name === name)
      if (found >= 0) while (stack.length > found) finish(stack.pop())
      continue
    }
    if (['script','style','noscript','iframe','textarea'].includes(name)) {
      const close = new RegExp('</' + name + '\\s*>','ig')
      close.lastIndex = cursor
      if (!close.exec(source)) break
      cursor = close.lastIndex
      continue
    }
    const attrs = attributes(source.slice(at + match[0].length, end))
    if (name === 'input' && (/^\s*password\s*$/i.test(attrs.type) || /password|one-time-code/i.test(attrs.autocomplete))) refuse(LOGIN)
    const hidden = parent?.hidden || blockedTags.has(name) || 'hidden' in attrs || attrs['aria-hidden'] === 'true' ||
      /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attrs.style) ||
      /^(?:navigation|contentinfo|dialog|banner)$/i.test(attrs.role) ||
      /(?:^|\s)(?:reference|mw-editsection|mw-references-wrap|navbox|reflist|noprint|sr-only)(?:\s|$)/i.test(attrs.class)
    if (!hidden && blocks.has(name)) pieces.push('\n')
    if (!hidden && (name === 'td' || name === 'th')) pieces.push(' ')
    const id = attrs.id || (name === 'a' ? attrs.name : '') || ''
    if (!hidden && id && id.length < 256) {
      if (fragment && sectionName(id) === fragment && !anchors.has(fragment)) anchors.set(fragment, pieces.length)
      if (parent?.level && !parent.id) parent.id = id
    }
    if (!voidTags.has(name)) {
      if (stack.length > 180) refuse('This document is too deeply nested. Choose another page.')
      stack.push({name, hidden, level:/^h[1-6]$/.test(name) ? Number(name[1]) : 0,
        id, start:pieces.length, href:name === 'a' ? attrs.href : null})
    }
  }
  while (stack.length) finish(stack.pop())
  let from = 0, to = pieces.length
  if (fragment) {
    const index = headings.findIndex(h => sectionName(h.id) === fragment || sectionName(h.text) === fragment)
    if (index >= 0) {
      from = headings[index].start
      to = headings.slice(index + 1).find(h => h.level <= headings[index].level)?.start ?? to
    } else if (anchors.has(fragment)) from = anchors.get(fragment)
    else refuse('The requested section was not found. Try the page without its section link.')
  }
  const navigation = new Map()
  for (const h of headings) {
    if (h.start < from || h.start >= to || !h.id || navigation.size >= 50) continue
    try {
      const href = publicURL('#' + encodeURIComponent(h.id), url).href
      if (href !== url.href) navigation.set(href, {text:h.text.slice(0,120), url:href})
    } catch { /* Unavailable section. */ }
  }
  for (const [href, entry] of links) {
    if (navigation.size >= 100) break
    if (!navigation.has(href)) navigation.set(href, entry)
  }
  title ||= headings[0]?.text || url.hostname
  const raw = clean(pieces.slice(from,to).join('')).replace(/^(\d{4})\n/gmu, '$1 — ')
  if (/^(?:log ?in|sign ?in|access denied|just a moment|verify (?:you|your)|security check|captcha|authentication required)\b/i.test(title) ||
      /\b(?:sign in to (?:continue|view)|verify (?:that )?you are human|checking your browser)\b/i.test(raw.slice(0,400))) refuse(LOGIN)
  if (!raw) refuse('No readable text was available. Choose a public page that works without scripts.')
  return {title,url:url.href,text:preview(raw, focus),links:Array.from(navigation.values())}
}
