import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { research } from '../desktop/service/research.mjs'

// Sites, page transitions and selector output are entirely synthetic.
const url = 'https://studio.example/entrance'
const request = {
  url, explore:true, requestId:'visit', instruction:'What room has the ceramic collection?',
  employee:{id:'j',name:'James',memory:[{text:'Private project',active:true}]}
}
const initial = {url,title:'Studio',text:'Ceramics in room 32.',links:[{text:'More information',url:'/second'}]}
const later = {url:'https://studio.example/second',title:'Archive',text:'The mural is in the south wing.',links:[]}
const answer = [{body:'Ceramics in room 32.'}]

test('Linux explorer limits the walk to four further public same-site choices and cites every visit',async()=>{
  const shown=[], calls=[]
  const [result] = await research(request,{
    maxPages:999,
    read:async address=>{
      const i=shown.length
      assert.equal(address,i?'https://studio.example/entry/'+i:url)
      return {url:address,title:'Gallery',text:'Collection fact '+i+'.',links:[
        {text:'Login',url:'/login'},{text:'External',url:'https://other.example/collection'},
        {text:'Purchase',url:'/checkout'},{text:'Hidden query',url:'/page?state=secret'},
        {text:'Earlier page',url:shown.at(-1) || address},
        {text:'Ceramics',url:'/entry/'+(i+1)}
      ]}
    },
    show:async page=>shown.push(page.url),
    run:async input=>{
      calls.push(input.requestId)
      if (input.requestId === 'visit') {
        for(let i=0;i<5;i++)assert.ok(input.instruction.includes('Collection fact '+i+'.'))
        return [{body:'Fact 4.'}]
      }
      assert.match(input.instruction,/1\. "Ceramics"/)
      assert.doesNotMatch(JSON.stringify(input),/https?:|Private project|External|Earlier page|Purchase|Hidden query|Collection fact|Login/)
      return [{body:'1'}]
    }
  })
  assert.deepEqual(calls,['visit-link','visit-2-link','visit-3-link','visit-4-link','visit'])
  assert.deepEqual(result.sources.map(s=>s.url),shown)
  assert.equal(result.body,'Fact 4.')
})

test('explicit do-not-follow and absent consent override the optional Linux page budget',async()=>{
  for (const instruction of [
    'Do not follow links.', 'Don’t open the More information link.', 'Only read the first page.',
    'This page only.', 'Check the ceramics without clicking links.', 'No additional links.'
  ]) {
    const [output]=await research({...request,instruction},{
      maxPages:5,read:async()=>initial,show:async()=>{},run:async input=>{
        assert.equal(input.requestId,'visit')
        return answer
      }
    })
    assert.equal(output.sources.length,1)
  }
  for(const explore of [false,undefined,'true',1]){
    const [output]=await research({...request,explore,instruction:'Open More information.'},{
      maxPages:5,read:async addr=>addr===url?initial:{...later,links:[{text:'More information',url:'/third'}]},
      show:async()=>{},run:async input=>{assert.equal(input.requestId,'visit');return answer}
    })
    assert.deepEqual(output.sources.map(page=>page.url),[url,later.url])
  }
})

test('a stop, malformed selection, repeated URL or redirect to a visited page ends exploration',async()=>{
  for (const mode of ['STOP','https://studio.example/third','2','cycle','redirect']) {
    const shown=[], visits=[]
    const [result]=await research(request,{
      maxPages:5,
      read:async target=>{
        visits.push(target)
        if(target===url)return initial
        if(target===later.url)return {...later,links:[{text:'Other rooms',url:mode==='cycle'?url:'/third'}]}
        return {...initial,text:'Unexpected redirect contents'}
      },
      show:async page=>shown.push(page.url),
      run:async input=>{
        if(input.requestId==='visit')return answer
        return [{body:input.requestId==='visit-link'||mode==='redirect'?'1':mode}]
      }
    })
    assert.equal(visits.length,mode==='redirect'?3:2)
    assert.deepEqual(shown,[url,later.url])
    assert.equal(result.sources.length,2)
    assert.doesNotMatch(JSON.stringify(result),/Unexpected redirect contents/)
  }
})

test('a later failure preserves earlier evidence, omits restricted data and marks even a rejected answer partial',async()=>{
  for(const failure of ['offline','sensitive','offsite','timeout']){
    const pages=[]
    const [result]=await research(request,{
      maxPages:5,followTimeoutMs:failure==='timeout'?15:1000,
      read:async(addr,{signal})=>{
        if(addr===url)return initial
        if(failure==='sensitive')return {...later,sensitive:true,text:'Hidden detail'}
        if(failure==='offsite')return {...later,url:'https://other.example/secret',text:'Hidden detail'}
        if(failure==='timeout')await delay(100,null,{signal})
        throw Error('Hidden detail')
      },
      show:async page=>pages.push(page.url),
      run:async input=>{
        assert.doesNotMatch(input.instruction,/Hidden detail/)
        assert(!input.signal?.aborted)
        return input.requestId==='visit-link'?[{body:'1'}]:failure==='offline'?[{body:'Room 909.'}]:answer
      }
    })
    assert.deepEqual(pages,[url])
    assert.deepEqual(result.sources.map(s=>s.excerpt),[initial.text])
    assert.match(result.body,/^Partial research/)
    assert.doesNotMatch(JSON.stringify(result),/Hidden detail|other\.example|909/)
    assert.match(result.body,failure==='offline'?/could not verify/:/room 32/)
    if(failure==='timeout')assert.match(result.body,/too long/)
    if(failure==='sensitive')assert.match(result.body,/sign-in/)
  }
})

test('revocation, owner stop and failed screen handoff never publish a partial result',async()=>{
  for(const stage of ['read','select','show']){
    const c=new AbortController()
    let answers=0
    await assert.rejects(research({...request,signal:c.signal},{
      maxPages:5,
      read:async target=>{
        if(target===url)return initial
        if(stage==='read')c.abort()
        return later
      },
      show:async page=>{if(page.url===later.url&&stage==='show')throw Error('Access revoked')},
      run:async input=>{
        if(input.requestId==='visit')answers++
        if(stage==='select')c.abort()
        return [{body:'1'}]
      }
    }),stage==='show'?/Access revoked/:{name:'AbortError'})
    assert.equal(answers,0)
  }
})
