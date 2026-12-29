import {chromium} from 'playwright'
import {writeFile,mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
await mkdir('../tmp/pdfs',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
const page=await browser.newPage({viewport:{width:1586,height:1121}})
await page.emulateMedia({media:'print'})
await page.goto(new URL('manual.html',import.meta.url).href)
const sizes=await page.evaluate(()=>window.done)
console.log(browser.version(),sizes.length, 'overflow',sizes.filter(s=>s.overflow).length,'<16px',sizes.filter(s=>s.small<16).length)
console.log(sizes.slice().sort((a,b)=>a.ratio-b.ratio).slice(0,6))
await writeFile('../tmp/pdfs/sizes.json',JSON.stringify(sizes,null,1))
const clipped=await page.evaluate(()=>{
 const err=[]
 for (const el of document.querySelectorAll('figure,.desk,.qright,aside,.panel,.rail,.bench,.chrome,.tile,.phone,.hero,.prog,.scene')){
  if(el.scrollHeight>el.clientHeight+2||el.scrollWidth>el.clientWidth+2)err.push([el.closest('article').id,el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])
 }
 for (const item of document.querySelectorAll('svg text')){
  const {x,y,width,height}=item.getBBox(),vb=item.ownerSVGElement.viewBox.baseVal
  if(x<0||x+width>vb.width+2||y<0||y+height>vb.height+2)err.push([item.closest('article').id,item.textContent])
 }
 return err
})
console.log('Nested overflow',clipped.length,clipped.slice(0,5))
await writeFile('../tmp/pdfs/bounds.json',JSON.stringify(clipped))
if(!process.argv.includes('--layout')){
await page.pdf({path:'../output/pdf/RunOrgs-Product-Specification.pdf',printBackground:true,preferCSSPageSize:true,tagged:true,outline:true,timeout:180000})
}
}finally{await browser.close()}
