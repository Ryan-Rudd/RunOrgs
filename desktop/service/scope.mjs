// This is a literal comparison. It flags changes for a human and makes no
// inference about meaning. Never use a match to authorize a proposal.
const glue=new Set('a about an and are as at be by for from has have i in is it of on or our that the their this to us we will with you your'.split(' '))
function parts(text){
  return Array.from(String(text??'').matchAll(/[\p{L}\p{M}]+|[£€¥$]?\d+(?:[.,/-]\d+)*%?/gu),
    m=>({raw:m[0],key:m[0].normalize('NFKC').toLowerCase(),start:m.index,end:m.index+m[0].length}))
}
export function compareScope(brief,body,company){
  const source=parts(brief),copy=parts(body)
  const ignore=new Set([...glue,...parts(company).filter(t=>!/[\d]/.test(t.raw)).map(t=>t.key)])
  function changes(tokens,reference){
    const known=new Set(reference.map(t=>t.key))
    return tokens.filter(t=>!known.has(t.key)&&!ignore.has(t.key))
  }
  return {added:changes(copy,source),missing:changes(source,copy)}
}
