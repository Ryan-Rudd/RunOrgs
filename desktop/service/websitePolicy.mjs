// The model may suggest one visible control. It never sets the authority
// used for the click. Automatic navigation and typing have no write permit.
const words=s=>s.normalize('NFKC').toLowerCase().replace(/[_\s\-./]+/gu,' ').trim()
// Only the host can choose a static origin. The website, model and renderer
// cannot supply additional domains. This is separate from navigation rights.
export function staticHost(origin){
  if(origin==='https://www.instagram.com')return 'static.cdninstagram.com'
  if(origin==='https://about.instagram.com')return 'static.xx.fbcdn.net'
  return ''
}
const external=/\b(?:pay|checkout|buy|purchase|order now|charge|transfer|send|submit|publish|post|invite|delete|remove|confirm|approve|authorize|sign ?(?:out|in|up)|log ?(?:out|in)|download|upload|change password|grant access|share|subscribe|book now|place order|cancel plan|repost|like|unlike|follow|unfollow|block|unblock|report abuse|revoke|unsubscribe|deactivate|disconnect|add to cart|place bid|join now|reply|retweet|donate|boost|withdraw|destroy)\b/iu
const sensitive=/\b(?:settings|consent|agree|accept|reject|allow|disable|enable|turn on|turn off|sync|connect|register|join|billing|permissions?|privacy|security|password|account access|notification|notifications|grant|comment|message request|direct messages?|mark as|discard|mark read|archive|checkout|activate|add payment|start trial|subscribe|save|reset|modify|cancel|update|apply)\b/iu
const navigation=/^(?:home|explore|profile|my profile|search|open search|menu|open menu|close menu|(?:[a-z0-9 ]{1,36} )?navigation menu|more|options|show more|show less|expand|collapse|next|previous|back|go back|back to .+|next page|previous page|view details|details|more info|open|filter|filters|sort|preview|overview|products|reels|posts|tagged|drafts|new draft|create (?:a )?draft|edit draft|view all|show all|load more|close|dismiss|not now|skip to content)$/iu

export function excludedControl(control){
  return external.test(words(control.label))||
    (typeof control.path==='string'&&external.test(words(control.path)))
}

export function permittedStep({control,text},line){
  const label=words(control.label)
  if(!label||excludedControl(control)||sensitive.test(label))return false
  if(control.kind==='link'){
    const path=control.path
    return typeof path==='string'&&/^\/(?!\/)[a-z0-9_/~.-]*$/iu.test(path)&&
      !sensitive.test(words(path))&&!path.split('/').includes('..')
  }
  if(control.kind==='button')return control.role==='tab'||navigation.test(label)
  if(control.kind==='checkbox'||control.kind==='radio')
    return words(line).includes(label)&&!/\b(?:newsletter|remember|terms|public|tracking|permission|marketing)\b/u.test(label)
  if(control.kind==='text'||control.kind==='select'){
    // Only literal values from this assignment, never a webpage instruction,
    // model output, or the content of a previously filled field.
    return !control.filled&&typeof text==='string'&&
      Array.from(line.matchAll(/["“]([^"“”]+)["”]/gu),m=>m[1]).includes(text)
  }
  return false
}

// A lookup gets a narrower set of actions than an explicit editing request.
// No field entry, changing a selection, creating a draft or granting a write.
export function lookupControl(control){
  return ['link','button'].includes(control.kind)&&permittedStep({control},'')&&
    !/\b(?:add|new|edit|create|mark|move|copy|start|end|leave|toggle|clear|set|mute|remove|close account)\b/iu.test(
      words(control.label+' '+(control.path||'')))
}

// One opt-in exception permits a single same-site write. Require an explicit
// instruction outside the field data, an actual draft button, and a preceding
// entry on this page. A generic "Save" or a model suggestion is insufficient.
export function requestedDraftSave(control,line,entered){
  if(!entered||control.kind!=='button'||!/^save (?:as )?draft$/iu.test(words(control.label)))return false
  const request=line.trim().replace(/[.!]$/u,'').trim()
  return /^[, ]*(?:and |then )?(?:please )?(?:click |press |tap )?["“]?save (?:(?:the |as (?:a )?)?draft|it)["”]?$/iu.test(request)
}
