import React from 'react'
import {compareScope} from '../service/scope.mjs'

function Compared({value,edits}){
  const out=[]
  let pos=0
  for(const t of edits){
    out.push(value.slice(pos,t.start),<mark key={t.start} style={{background:'var(--tint)',color:'var(--accent)',textDecoration:'underline',textUnderlineOffset:3}}>{t.raw}</mark>)
    pos=t.end
  }
  return <p className="qr-copy">{out}{value.slice(pos)}</p>
}

export function ScopeCheck({quote,onRestore}){
  const {brief,body,company}=quote
  if(!brief||!body)return null
  const {added,missing}=compareScope(brief,body,company)
  if(!added.length&&!missing.length)return null
  return <details className="card">
    <summary>Compare wording with the brief</summary>
    <div className="stack" style={{marginTop:12}}>
      <small>Underlined words appear on only one side. Check for missing terms and extra promises. Some wording changes may be harmless.</small>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,270px),1fr))',gap:20}}>
        <div><h3>Original brief</h3><Compared value={brief} edits={missing}/></div>
        <div><h3>Proposal text</h3><Compared value={body} edits={added}/></div>
      </div>
      {onRestore&&<div className="between"><button onClick={onRestore}>Edit from original brief</button>
        <small>Remove any private notes before saving.</small></div>}
    </div>
  </details>
}
