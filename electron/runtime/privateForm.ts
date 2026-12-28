// Runs only in the employee browser. No field contents or page data return to the host.
export const privateForm = String.raw`
const [origin,username,password]=arguments;
const safePage=()=>window===window.top && location.protocol==='https:' && location.origin===origin &&
   document.visibilityState==='visible' && !/captcha|challenge|verify you|security check|reset password|create account/i.test(document.title) &&
   !document.querySelector('input[autocomplete~="one-time-code" i],input[autocomplete~="new-password" i],iframe[src*="captcha" i],iframe[src*="challenge" i],[class*=captcha i],#challenge-form,base[target]');
if(!safePage())return false;
const visible=n=>n.isConnected && n.getClientRects().length && !n.disabled && !n.readOnly &&
  getComputedStyle(n).visibility==='visible' && !n.closest('[hidden],[inert],[aria-hidden=true]');
const secrets=[...document.querySelectorAll('input[type=password]')].filter(visible);
if(secrets.length!==1)return false;
const secret=secrets[0],form=secret.form;
if(!form || secret.value)return false;
const fields=[...form.elements].filter(visible);
const users=fields.filter(n=>n instanceof HTMLInputElement && ['email','text','tel'].includes(n.type));
const buttons=fields.filter(n=>n.type==='submit');
if(users.length!==1 || buttons.length!==1)return false;
const button=buttons[0],user=users[0];
if(user.value && user.value!==username)return false;
const originalAction=form.action;
const valid=()=>{
  if(!safePage() || !form.isConnected || form.method!=='post' || form.action!==originalAction ||
      (form.target && form.target!=='_self') || !['email','text','tel'].includes(user.type) ||
      secret.type!=='password' || button.type!=='submit' ||
      ![user,secret,button].every(n=>n.form===form && visible(n)) ||
      ['formaction','formmethod','formtarget'].some(k=>button.hasAttribute(k)) ||
      !/^(?:log\s*in|sign\s*in|continue|submit)$/i.test((button.innerText||button.value||'').trim()))return false;
  const url=new URL(form.action);
  return url.origin===origin && !url.username && !url.password;
};
const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
for(const [field,value] of [[user,username],[secret,password]]){
  if(!valid() || (field===secret && (user.value!==username || secret.value)))return false;
  set.call(field,value);
  field.dispatchEvent(new Event('input',{bubbles:true}));
  field.dispatchEvent(new Event('change',{bubbles:true}));
}
if(!valid() || user.value!==username || secret.value!==password || !form.checkValidity()) {
  set.call(secret,'');
  return false;
}
form.requestSubmit(button);
return true;
`
