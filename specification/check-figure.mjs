import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {writeFile,mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true})
const results=[]
try{
const p=await browser.newPage(), traffic=[]
p.on("request",r=>{if(!r.url().startsWith("file:"))traffic.push(r.url())})
const url=new URL('figures/price-review.html',import.meta.url)
for(const [width,height] of [[1440,900],[1280,800],[1024,768],[768,960],[390,844],[320,720]]){
for(const factor of [1,2]){
await p.setViewportSize({width,height})
await p.emulateMedia({forcedColors:factor===2?'active':'none',reducedMotion:factor===2?'reduce':'no-preference'})
await p.goto(url.href)
await p.evaluate(async f=>{document.documentElement.style.fontSize=16*f+'px';await document.fonts.ready},factor)
await p.keyboard.press('Tab');await p.keyboard.press('Tab')
for(const action of ['See calculation','Use $2,000','Save revised draft','Approve draft','Activity','Reset example']){
assert.equal(await p.locator(':focus').textContent(),action)
const state=await p.evaluate(()=>{
const el=document.querySelector(':focus')
return {overflow:document.documentElement.scrollWidth-window.innerWidth,height:el.getBoundingClientRect().height,ring:getComputedStyle(el).outlineWidth,status:document.querySelector('#status').textContent}
})
assert.ok(state.overflow<=0 && state.height>=44 && parseFloat(state.ring)>=2,JSON.stringify({width,factor,action,state}))
assert.match(state.status,/Nothing sent|Not sent/)
if(action==='Activity')assert.equal(await p.locator('#price').innerText(),'$2,000.00')
if(action==='Reset example')assert.match(await p.locator('#history').innerText(),/Zero delivery attempts/)
results.push({width,height,factor,action,...state})
await p.keyboard.press('Enter')
}
}
}
assert.deepEqual(traffic,[])
await mkdir(new URL('../tmp/pdfs/',import.meta.url),{recursive:true})
await writeFile(new URL('../tmp/pdfs/figure-test.json',import.meta.url),JSON.stringify({chrome:browser.version(),results,traffic},null,1))
console.log('Pass',results.length,'states, 0 outbound requests',browser.version())
}finally{await browser.close()}
