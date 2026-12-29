// Shared by the assignment form and the trusted dispatcher. Each choice
// identifies a fixed application and an allowed set of actions.
export const linuxApps = Object.freeze({
  firefox: 'Browse in Firefox',
  account: 'Read a signed-in page',
  site: 'Use signed-in website',
  editor: 'Write in Text Editor',
  editApp: 'Control Text Editor',
  calculator: 'Use Calculator',
  calcApp: 'Control Calculator'
})

// Best-effort prevention of credential-shaped inputs before autosave. Never
// treat a negative pattern match as permission to automate account sign-in.
export function looksPrivate(value) {
  return /\b(?:password|passcode|api[_ -]?key|secret|(?:access|refresh|id)[_ -]?token|otp|(?:one[_ -]?time|verification|security)[_ -]?code)\s*(?:[:=]|\bis\b)/i.test(value) ||
    /https?:\/\/\S*[?#&](?:code|state|signature|session|token|key)=/iu.test(value) ||
    /\bsk-[\w-]{15,}|-----BEGIN [A-Z ]*PRIVATE KEY|authorization\s*:\s*bearer\s+\S+|https?:\/\/[^/\s]+@/i.test(value) ||
    /\b(?:log|sign)\s*in(?:to)?\b[^\n]{0,100}?\b(?:using|with)\s+\S+\s+(?:and|password)\b/i.test(value)
}

export function linuxBlocked(computer,mode) {
  if(computer?.archived)return 'Restore the employee computer first.'
  if(computer?.linux!==true)return 'Start this employee’s Linux desktop before assigning app work.'
  if(['firefox','account','site'].includes(mode)&&computer.network!==true)return 'Turn on website access on this employee’s Linux desktop first.'
  if(mode==='account'&&(!computer.pageGrant||computer.siteGrant||!computer.grantVersion))
    return 'Choose Take control privately → Connect employee account, then approve one page for this employee.'
  if(mode==='site'&&(!computer.siteGrant||computer.pageGrant||!computer.grantVersion))
    return 'Choose Take control privately → Connect employee account, then allow this employee to interact with the website.'
  return ''
}

export const accountChanged='Signed-in access expired, changed or was revoked. Review access under Connect employee account and create a new assignment.'
export function accountMatches(computer,job){
  if(!computer||!['account','site'].includes(job?.linux)||linuxBlocked(computer,job.linux))return false
  const grant=job.linux==='site'?computer.siteGrant:computer.pageGrant
  if(typeof job.employeeId!=='string'||!job.employeeId||job.employeeId!==job.accountEmployeeId||
    typeof job.url!=='string'||!job.url||job.url!==grant||
    typeof job.grantVersion!=='string'||!job.grantVersion||job.grantVersion!==computer.grantVersion)return false
  try{
    const address=new URL(job.url)
    return address.protocol==='https:'&&address.href===job.url&&address.origin===computer.connectedOrigin
  }catch{return false}
}

// The signed-in browser profile is independent of these grants. Keep the
// origin pinned until the profile itself has been removed.
export function clearAccountAccess(computer){
  if(!computer)return false
  const changed=!!(computer.pageGrant||computer.siteGrant||computer.grantVersion||computer.accountSetup||computer.siteAutonomy)
  delete computer.pageGrant
  delete computer.siteGrant
  delete computer.siteAutonomy
  delete computer.grantVersion
  delete computer.accountSetup
  return changed
}

// Pausing the employee leaves the dedicated sign-in in place. A paused or
// queued assignment cannot resume with yesterday's automatic permission.
export function resetSiteAutonomy(computer,ctx){
  if(computer?.siteAutonomy!==true)return false
  delete computer.siteAutonomy
  if(computer.siteGrant&&computer.grantVersion)computer.grantVersion=ctx.id()
  return true
}

export function privateAccountText(value){
  return looksPrivate(value)||/https?:\/\/\S*[?#]|\b(?:password|passcode|one[- ]time code|verification code|security code|private key|api key|bearer)\b|\b(?:cookie|code|state|signature|session|[\w-]*token)\s*[:=]|\b\d{6,8}\b|[a-zA-Z0-9_=-]{36,}|[\u0000-\u0008\u000e-\u001f\u202a-\u202e\u2066-\u2069]/iu.test(value)
}

// Single binary operation only. The separate expression field (never text
// from a page or model) supplies the exact keys that may reach Calculator.
export function calculate(raw) {
  const match=typeof raw==='string'&&raw.length<=48&&
    /^(\d{1,7}(?:\.\d{1,3})?)\s*([+\-*/×÷−])\s*(\d{1,7}(?:\.\d{1,3})?)$/u.exec(raw.trim())
  if(!match)throw Error('Use two numbers with +, −, × or ÷. Each can have seven digits and three decimal places.')
  const [,left,symbol,right]=match
  const op=symbol==='×'?'*':symbol==='÷'?'/':symbol==='−'?'-':symbol
  const scaled=s=>{
    const [integer,decimal='']=s.split('.')
    return BigInt(integer+decimal.padEnd(3,'0'))
  }
  const a=scaled(left),b=scaled(right)
  if(op==='/'&&!b)throw Error('Choose a divisor other than zero.')
  const [value,denominator]={
    '+':[a+b,1000n],'-':[a-b,1000n],'*':[a*b,1000000n],'/':[a,b]
  }[op]
  const numerator=(value<0n?-value:value)*1000000n
  const rounded=numerator%denominator!==0n
  const digits=((numerator+denominator/2n)/denominator).toString().padStart(7,'0')
  const decimals=digits.slice(-6).replace(/0+$/u,'')
  const result=(value<0n?'-':'')+digits.slice(0,-6)+(decimals?'.'+decimals:'')
  return {expression:left+op+right,result,rounded}
}

export function validateLinux(org,j) {
  const signedIn=j.linux==='account'||j.linux==='site'
  if(!signedIn&&(j.grantVersion!=null||j.accountEmployeeId!=null))throw Error(accountChanged)
  if(!j.linux)return
  if(typeof j.linux!=='string'||!Object.hasOwn(linuxApps,j.linux))
    throw Error('Choose an available app on the employee computer.')
  if(signedIn){
    if(!accountMatches(org.computers?.[j.employeeId],j))throw Error(accountChanged)
    if(j.explore)throw Error('Automatic public link selection is unavailable for signed-in work.')
    if(privateAccountText(j.instruction)||privateAccountText(j.title))
      throw Error('Remove credentials and verification codes. Sign in from private control.')
  }
  const reason=linuxBlocked(org.computers?.[j.employeeId],j.linux)
  if(reason)throw Error(reason)
  if(j.review||j.leadIds.length||j.documents?.length||j.milestoneId||j.routineId)
    throw Error('Assign Linux work separately from company records or files.')
  if(looksPrivate(j.instruction)||looksPrivate(j.title))
    throw Error('Keep passwords and codes out of work. Sign in from private control.')
  if((j.linux==='firefox'||signedIn)!==Boolean(j.url))
    throw Error('Supply a page for Firefox only.')
  if(j.explore&&j.linux!=='firefox')throw Error('Automatic public link selection is available only in Firefox.')
  if(j.linux==='calculator'){
    if(calculate(j.expression).expression!==j.expression)throw Error('Review the saved calculation.')
  }else if(j.expression)throw Error('Use Calculator to enter an expression.')
}

export function calculationCopy(calculation,comment) {
  const {expression,result,rounded}=calculation
  const receipt=expression+(rounded?' ≈ ':' = ')+result+(rounded?' (rounded to six decimal places)':'')
  // The entered keys are acknowledged by the guest. Derive the result in
  // the service, never claim to have read the calculator display or trust
  // a model-provided replacement amount.
  const note=comment.trim()
  if(!note||note.length>360||/[\d=$%€£¥]/.test(note)||looksPrivate(note))return receipt
  return receipt+'\n\nEmployee note · '+note
}
