// Runs only in the employee browser. No field contents or page data return to the host.
export const privateForm = String.raw`
const [origin,username,password]=arguments;
if(window!==window.top || location.protocol!=='https:' || location.origin!==origin ||
   document.visibilityState!=='visible' || /captcha|challenge|verify you|security check/i.test(document.title) ||
   document.querySelector('input[autocomplete="one-time-code"],input[autocomplete="new-password"],iframe[src*="captcha"],iframe[src*="challenge"],[class*=captcha],#challenge-form'))return false;
const visible=n=>n.getClientRects().length && !n.disabled && !n.readOnly &&
  getComputedStyle(n).visibility==='visible' && !n.closest('[hidden],[inert],[aria-hidden=true]');
const secrets=[...document.querySelectorAll('input[type=password]')].filter(visible);
if(secrets.length!==1)return false;
const secret=secrets[0],form=secret.form;
if(!form || form.method!=='post' || new URL(form.action).origin!==origin ||
   (form.target && form.target!=='_self') || document.querySelector('base[target]'))return false;
const fields=[...form.elements].filter(visible);
const users=fields.filter(n=>n instanceof HTMLInputElement && ['email','text','tel'].includes(n.type));
const buttons=fields.filter(n=>n.type==='submit');
if(users.length!==1 || buttons.length!==1)return false;
const button=buttons[0];
if(['formaction','formmethod','formtarget'].some(k=>button.hasAttribute(k)) ||
   !/^(?:log\s*in|sign\s*in|continue|submit)$/i.test((button.innerText||button.value||'').trim()))return false;
const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
for(const [field,value] of [[users[0],username],[secret,password]]){
  if(field.form!==form || !visible(field))return false;
  set.call(field,value);
  field.dispatchEvent(new Event('input',{bubbles:true}));
  field.dispatchEvent(new Event('change',{bubbles:true}));
}
if(form.method!=='post'||new URL(form.action).origin!==origin||button.form!==form||
   button.hasAttribute('formaction')||button.hasAttribute('formmethod')||button.hasAttribute('formtarget')||
   !visible(button)||!form.checkValidity())return false;
form.requestSubmit(button);
return true;
`
