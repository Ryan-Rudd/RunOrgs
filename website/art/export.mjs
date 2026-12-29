import sharp from 'sharp'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
for(let i=Number(process.argv[2]||0);i<=117;i++){
  if(i>=95&&((i-95)%8===0||(i-95)%8===7))continue
  if(i>46 && i<=50) continue
  const still=[0,46,94].includes(i)
  const src='../qa/website/tray-'+(still?1536:i>=95?800:704)+'-'+i+'.png'
  if(!existsSync(src)) {console.warn('Missing '+src);continue}
  const {data,info:{width:w,height:h}}=await sharp(src).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  // Feather the shadow catcher only. Preserve every edge of the hard surface model.
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const j=(y*w+x)*4
    if(data[j+3]>=251)continue
    const d=Math.min(x/w,1-x/w,y/h,1-y/h)
    const r=Math.hypot((x/w-.5)/.53,(y/h-.615)/.33)
    let a=Math.max(0,Math.min(1,d*7,(1-r)*3.6))
    const shadow=Math.max(0,(data[j+3]-6)/249)
    data[j+3]=Math.round(255*a*a*(3-2*a)*Math.pow(shadow,1.48))
    if(data[j+3]<2)data[j+3]=0
  }
  for(const [prefix,size] of [['',w],['m',still?832:448]]){
    await sharp(data,{raw:{width:w,height:h,channels:4}}).resize(size).webp({
      quality:still?90:78,alphaQuality:100,effort:5
    }).toFile('public/tray/'+prefix+i+'.webp')
  }
}
