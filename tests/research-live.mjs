// Opt in with node tests/research-live.mjs. The optional --wikipedia probe
// only contacts the requested public article and its History section.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { research } from '../desktop/service/research.mjs'
import { parseDocument } from '../desktop/service/publicReader.mjs'
import { stopManagedOllama } from '../desktop/service/hermes.mjs'

const home = await mkdtemp(join(tmpdir(), 'runorgs-reader-test-'))
const args = {
  home, settings:{model:process.env.RUNORGS_TEST_MODEL || 'llama3.2:1b'},
  requestId:'synthetic-question', employee:{id:'j',name:'James',role:'Research',instructions:'Check the facts against public documents.'}
}
try {
  const url = 'https://museum.example/exhibition'
  const shown = []
  const [answer] = await research({...args,url,instruction:'Follow the Exhibition dates link. When did the museum exhibition open?'}, {
    read:async href => {
      if (href === url) return parseDocument('<title>New exhibition</title><p>A display of ceramic mosaics.</p><a href="/dates">Exhibition dates</a>',href)
      assert.equal(href,'https://museum.example/dates')
      return parseDocument('<title>Exhibition dates</title><p>The museum exhibition opened in 1963.</p>',href)
    },
    show:async page => { shown.push(page.url) }
  })
  assert.deepEqual(shown,[url,'https://museum.example/dates'])
  assert.match(answer.body, /\b1963\b/)
  assert.ok(answer.sources[1].excerpt.includes('1963'))
  console.log('Synthetic two-document question passed.', answer.body)
  const explored = [], progress = []
  const [choice] = await research({...args,url,requestId:'synthetic-explore',explore:true,
    instruction:'What year did the art gallery open?',onProgress:value=>progress.push(value)},{
    read:async href=>{
      if(href===url)return parseDocument('<title>Art gallery</title><p>We exhibit mosaics.</p><a href="/hours">Visiting hours</a><a href="/opening">Gallery opening year</a><a href="/cafe">Cafe menu</a>',href)
      assert.equal(href,'https://museum.example/opening')
      return parseDocument('<title>Gallery opening year</title><p>The art gallery opened in 1958.</p><a href="/more">More</a>',href)
    },
    show:async page=>explored.push(page.url)
  })
  assert.ok(progress.some(text=>text.includes('Opening selected link')),progress.join('\n'))
  assert.deepEqual(explored,[url,'https://museum.example/opening'])
  assert.match(choice.body,/\b1958\b/)
  assert.ok(choice.sources[1].excerpt.includes('1958'))
  console.log('Synthetic local Hermes link selection and answer passed.',choice.body)
  if (process.argv.includes('--wikipedia')) {
    const article = 'https://en.wikipedia.org/wiki/Boca_Raton,_Florida'
    const history = article + '#History'
    const viewed = []
    const [result] = await research({...args, requestId:'section-question', url:article,
      instruction:'Open the History section and tell me what year Boca Raton was incorporated.'},
      {show:async page => { viewed.push(page.url) }})
    assert.deepEqual(viewed,[article,history])
    const source = result.sources.find(item => item.url === history)
    assert.ok(source)
    const rows = source.excerpt.split('\n').filter(line => /\bincorporated\b/iu.test(line))
    assert.ok(rows.length >= 2)
    for (const row of rows) assert.ok(result.body.includes(row.match(/^\d{4}/u)[0]))
    console.log('Wikipedia article, section and matching timeline dates passed.')
  }
} finally {
  stopManagedOllama()
  await rm(home,{recursive:true,force:true})
}
