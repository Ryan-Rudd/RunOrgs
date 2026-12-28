// Regenerate after npm ci. The generator uses only local files.
// Review new prebundled libraries, icons and nested assets when dependencies change.
import { globSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import * as icons from 'simple-icons'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (path) => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n').trimEnd()
const { packages } = JSON.parse(read('package-lock.json'))
const runtime = new Set(['electron', 'tailwindcss', 'vite', 'rolldown', 'esbuild'])
const rule = '='.repeat(76)

// The published npm archive omits the license. Source:
// https://raw.githubusercontent.com/lddubeau/saxes/v5.0.1/LICENSE
const saxes = `The ISC License

Copyright (c) Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR
IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

====

The following license is the one that governed sax, from which saxes
was forked. Isaac Schlueter is not *directly* involved with saxes so
don't go bugging him for saxes issues.

The ISC License

Copyright (c) Isaac Z. Schlueter and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR
IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

====

\`String.fromCodePoint\` by Mathias Bynens is no longer used, but it can
still be found in old commits. It was once used according to terms of
MIT License, as follows:

    Copyright Mathias Bynens <https://mathiasbynens.be/>

    Permission is hereby granted, free of charge, to any person obtaining
    a copy of this software and associated documentation files (the
    "Software"), to deal in the Software without restriction, including
    without limitation the rights to use, copy, modify, merge, publish,
    distribute, sublicense, and/or sell copies of the Software, and to
    permit persons to whom the Software is furnished to do so, subject to
    the following conditions:

    The above copyright notice and this permission notice shall be
    included in all copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
    EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
    MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
    NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
    LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
    OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
    WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`

// ExcelJS 4.4.0 ships a Browserify bundle with additional embedded modules.
// These notices cover entries in dist/exceljs.min.js.map outside the production
// lockfile. They were collected from corresponding upstream npm LICENSE files
// or README license sections. Group identical grants and retain copyright lines.
const workbook = `Supplemental notices for the ExcelJS 4.4.0 browser bundle
https://github.com/exceljs/exceljs/tree/v4.4.0

MIT License

asn1.js — Copyright (c) 2017 Fedor Indutny
bn.js — Copyright Fedor Indutny, 2015.
brorand — Copyright Fedor Indutny, 2014.
browser-pack
browserify-aes — Copyright (c) 2014-2017 browserify-aes contributors
browserify-cipher — Copyright (c) 2014-2017 Calvin Metcalf & contributors
browserify-des — Copyright (c) 2014-2017 Calvin Metcalf, Fedor Indutny & contributors
browserify-rsa — Copyright (c) 2014-2016 Calvin Metcalf & contributors
buffer-xor — Copyright (c) 2015 Daniel Cousens
cipher-base — Copyright (c) 2017 crypto-browserify contributors
core-js — Copyright (c) 2014-2023 Denis Pushkarev
create-ecdh — Copyright (c) 2014-2017 createECDH contributors
create-hash — Copyright (c) 2017 crypto-browserify contributors
create-hmac — Copyright (c) 2017 crypto-browserify contributors
crypto-browserify — Copyright (c) 2013 Dominic Tarr
des.js — Copyright Fedor Indutny, 2015.
diffie-hellman — Copyright (c) 2017 Calvin Metcalf
elliptic — Copyright Fedor Indutny, 2014.
events — Copyright Joyent, Inc. and other Node contributors.
evp_bytestokey — Copyright (c) 2017 crypto-browserify contributors
hash-base — Copyright (c) 2016 Kirill Fomichev
hash.js — Copyright Fedor Indutny, 2014.
hmac-drbg — Copyright Fedor Indutny, 2017.
md5.js — Copyright (c) 2016 Kirill Fomichev
miller-rabin — Copyright Fedor Indutny, 2014.
minimalistic-crypto-utils — Copyright Fedor Indutny, 2017.
pbkdf2 — Copyright (c) 2014 Daniel Cousens
process — Copyright (c) 2013 Roman Shtylman <shtylman@gmail.com>
public-encrypt — Copyright (c) 2017 Calvin Metcalf
randombytes — Copyright (c) 2017 crypto-browserify
randomfill — Copyright (c) 2017 crypto-browserify
regenerator-runtime — Copyright (c) 2014-present, Facebook, Inc.
ripemd160 — Copyright (c) 2016 crypto-browserify
safer-buffer — Copyright (c) 2018 Nikita Skovoroda <chalkerx@gmail.com>
sha.js — Copyright (c) 2013-2018 sha.js contributors
stream-browserify — Copyright (c) James Halliday
timers-browserify — Copyright © 2012 J. Ryan Stinnett <jryans@gmail.com>
util — Copyright Joyent, Inc. and other Node contributors. All rights reserved.
timers-browserify, stream-browserify, readable-stream and string_decoder
  Copyright Joyent, Inc. and other Node contributors. All rights reserved.
JavaScript MD5 in uuid — Copyright 2011, Sebastian Tschan
  https://blueimp.net

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

ISC License

browserify-sign — Copyright (c) 2014-2015 Calvin Metcalf and browserify-sign contributors
minimalistic-assert — Copyright 2015 Calvin Metcalf
parse-asn1 — Copyright (c) 2017, crypto-browserify contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

BSD notice for sha.js and the UUID browser code
Version 2.1a Copyright Paul Johnston 2000 - 2002.
Version 2.2-beta Copyright Angel Marin, Paul Johnston 2000 - 2009.
Version 2.2 Copyright (C) Paul Johnston 1999 - 2009
Other contributors include Greg Holt, Andrew Kepert, Ydnar and Lostinet.

Copyright (c) 1998 - 2009, Paul Johnston & Contributors
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

Redistributions of source code must retain the above copyright notice, this
list of conditions and the following disclaimer.

Redistributions in binary form must reproduce the above copyright notice, this
list of conditions and the following disclaimer in the documentation and/or
other materials provided with the distribution.

Neither the name of the author nor the names of its contributors may be used to
endorse or promote products derived from this software without specific prior
written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`

function terms(path, { name, version }) {
  const file = (name) => read(join(path, name))
  if (name === 'saxes' && version === '5.0.1') return saxes
  if (name === 'isarray') {
    return file('README.md').split('## License')[1]?.trim().replaceAll('&lt;', '<').replaceAll('&gt;', '>')
  }
  if (name === 'exceljs' && version !== '4.4.0') {
    throw Error('Review the embedded ExcelJS browser licenses before updating this generator.')
  }
  const files = readdirSync(join(root, path))
    .filter((f) => /^(?:licen[cs]e|copying|notice|copyrightnotice|third-party-license)(?:\..+)?$/i.test(f))
    .sort()
  let text = files.map(file).join('\n\n')
  if (name === 'jszip') text = text.split('\nGPL version 3\n')[0].trimEnd() // Select upstream MIT option.
  if (name === 'vite') text = text.split('# Licenses of bundled dependencies')[0].trimEnd() // Runtime helpers only.
  if (name === 'pako') {
    const zlib = file('lib/zlib/inflate.js').match(/(?:^\/\/.*\n)+/m)?.[0]
    if (!zlib?.includes('Jean-loup Gailly')) throw Error('Review pako Zlib attribution')
    text += '\n\n' + zlib.replace(/^\/\/ ?/gm, '').trimEnd()
  }
  if (name === 'pdfjs-dist') text = 'Copyright 2024 Mozilla Foundation\n\n' + text
  if (name === 'crc-32') text = 'crc32.js (C) 2014-present SheetJS -- http://sheetjs.com\n\n' + text
  return text
}

function serviceIcons() {
  const keys = new Set()
  for (const path of globSync('src/**/*.{ts,tsx}', { cwd: root })) {
    for (const [, names] of read(path).matchAll(/import\s*\{([^{}]+)\}\s*from ['"]simple-icons['"]/g)) {
      for (const name of names.split(',')) if (name.trim()) keys.add(name.trim())
    }
  }
  if (!keys.size) throw Error('Review Simple Icons imports')
  return [...keys]
    .sort()
    .map((key) => {
      const { title, guidelines, source, license } = icons[key]
      if (license) throw Error(`Review individual license for ${title}`)
      return `  ${title}  ${guidelines ?? source}`
    })
    .join('\n')
}

const groups = new Map()
for (const [path, entry] of Object.entries(packages)) {
  if (!path || (entry.dev && !runtime.has(path.slice('node_modules/'.length)))) continue
  // PDF.js can use a native canvas optional dependency in Node. The browser
  // renderer uses built-in canvas and the desktop bundle excludes node_modules.
  if (entry.optional && path.startsWith('node_modules/@napi-rs/canvas')) continue
  const pkg = JSON.parse(read(join(path, 'package.json')))
  if (pkg.version !== entry.version) throw Error(`Run npm ci to restore ${path}`)
  const text = terms(path, pkg)?.replace(/[ \t]+$/gm, '')
  if (!text || !entry.license) throw Error(`Review missing license for ${path}`)
  const label = `${pkg.name}@${pkg.version}  ${entry.license}`
  if (!groups.has(text)) groups.set(text, new Set())
  groups.get(text).add(label)
}

const sections = [...groups].map(([text, labels]) => [...labels].sort().join('\n') + '\n\n' + text).sort()
const intro = `RunOrgs | Third-party notices

Generated with node scripts/third-party-notices.mjs after npm ci.

This inventory covers the npm production dependency tree in package-lock.json,
including modules that bundling can omit. It also includes Electron, selected
runtime helpers, and additional libraries embedded in the ExcelJS browser build.
Optional native canvas packages for Node are excluded. Identical notices appear
together. Package names are followed by their declared license identifiers.
RunOrgs uses the MIT option for JSZip.

Redistributors should preserve the separate Electron and Chromium license files
supplied with their runtime, including LICENSES.chromium.html.

Inter is bundled through Fontsource under the SIL Open Font License. Lucide's
notice includes its Feather-derived icons. Simple Icons publishes its collection
under CC0. Individual brand marks may carry separate rights and guidelines.
Their appearance identifies providers and implies no sponsorship or endorsement.
https://github.com/simple-icons/simple-icons/blob/develop/DISCLAIMER.md

Service marks and source or brand guidance
${serviceIcons()}`

const output = [intro, workbook, ...sections].join(`\n\n${rule}\n\n`) + '\n'
// Entries in a prebundled library can bypass npm's dependency tree.
const { sources } = JSON.parse(read('node_modules/exceljs/dist/exceljs.min.js.map'))
for (const source of sources) {
  const name = source
    .split('node_modules/')
    .slice(1)
    .pop()
    ?.match(/^(?:@[^/]+\/)?[^/]+/)?.[0]
  if (name && !['@', ' —', '\n'].some((end) => output.includes('\n' + name + end))) {
    throw Error(`Review notices for ExcelJS's embedded ${name}`)
  }
}
const target = join(root, 'THIRD_PARTY_NOTICES.txt')
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== output) {
    throw Error('Run node scripts/third-party-notices.mjs and review changes')
  }
} else {
  writeFileSync(target, output)
}
console.log(`Third-party notices cover ${[...groups.values()].reduce((n, s) => n + s.size, 0)} package versions`)
