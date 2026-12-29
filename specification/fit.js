window.done = (async()=>{
 await document.fonts.ready
 const sections=Array.from(document.querySelectorAll('main'),main=>({main,c:main.firstElementChild,id:main.parentElement.id,scale:1}))
 for(let pass=0;pass<5;pass++){
  const grow=[]
  for (const s of sections){
   const {main,c}=s, height=main.clientHeight
   if (c.offsetHeight>height) {
    s.scale*=.986*height/c.offsetHeight
    grow.push(s)
   }
  }
  if(!grow.length)break
  for(const s of grow)s.c.style.fontSize=(22*s.scale)+'px'
 }
 return sections.map(({main,c,id,scale},i)=>({id,p:i+1,h:c.offsetHeight,ratio:Math.round(scale*1000)/1000,overflow:Math.max(c.scrollWidth-main.clientWidth,c.scrollHeight-main.clientHeight,0),small:[...c.querySelectorAll('td, p')].reduce((a,b)=>Math.min(a,parseFloat(getComputedStyle(b).fontSize)),25)}))
})()
