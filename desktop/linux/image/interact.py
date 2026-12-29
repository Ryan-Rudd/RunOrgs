"""Scoped actions in a dedicated, single-origin website session.

Only the trusted host can address the guest. The site is still trusted with
the effects of clicks and reads. A site could mutate on GET or misrepresent a
button, so never connect an account with more rights than the intended work.
"""
from html import escape
from decimal import Decimal
import json
import os
from pathlib import Path
import re
import secrets
import tempfile
import time
from urllib.parse import urlsplit

from browser import Driver, SENSITIVE, runtime, website_origin

ELEMENT = 'element-6066-11e4-a52e-4f735466cecf'

# A content script in Firefox's extension world witnesses real user activation.
# No page messages, request bodies, cookie access, injected page code, arbitrary
# script arguments or selectors. Browser-generated trusted clicks come only
# from WebDriver on this isolated desktop. A real click alone is not enough
# to authorize a write, because navigation may be automatic.
WITNESS = r"""
window.addEventListener('click', event => {
  if (event.isTrusted && event.button === 0 &&
      event.target.closest('button,[role=button],[role=tab],[role=menuitem],input[type=button],input[type=submit]'))
    browser.runtime.sendMessage({clicked:Date.now()});
}, true);
"""

FILTER = r"""
const origin = new URL(start).origin;
const all = {urls:['<all_urls>']}, deny = {cancel:true};
let tab = -1, activation = null, initial = true, reads = 0;
// Unpacked, private extension resource. The website has neither a web
// accessible resource nor a message channel into this approval latch.
async function permit() {
  try {
    const address = browser.runtime.getURL('permit.json')+'?check='+(++reads);
    const res = await fetch(address,{cache:'no-store'});
    return res.ok ? await res.json() : null;
  } catch { return null; }
}
const risky = /(?:^|[\/._-])(?:log-?(?:in|out)|sign-?(?:in|up|out)|oauth2?|auth|password|credential|secret|token|reset|delete|cancel|unsubscribe|checkout|pay|billing|purchase|confirm|verify|download)(?:$|[\/._-])/i;
browser.runtime.onMessage.addListener((message, sender) => {
  if (Number.isFinite(message?.clicked) && sender.tab?.id === tab && sender.frameId === 0 &&
      new URL(sender.url).origin === origin) {
    activation = permit().then(p => p?.id && p.from <= message.clicked &&
      message.clicked <= p.until ? {id:p.id,expires:message.clicked+900} : null);
  }
});
browser.tabs.onCreated.addListener(other => {
  if (other.id !== tab) browser.tabs.remove(other.id).catch(() => {});
});
browser.webRequest.onBeforeRequest.addListener(async r => {
  if (tab < 0 || r.tabId !== tab || r.frameId !== 0 ||
      !['main_frame','xmlhttprequest','script','stylesheet','font','image'].includes(r.type)) return deny;
  const u = new URL(r.url);
  if (asset && u.origin === asset) {
    // A named static server is never a page, API, or input destination.
    if (!initial && r.method==='GET' && !u.username && !u.password &&
        ['script','stylesheet','font','image'].includes(r.type)) return {};
    return deny;
  }
  if (u.origin !== origin || u.username || u.password || risky.test(u.pathname) ||
      /[%\\;@&=]/.test(u.pathname)) return deny;
  if (r.type === 'main_frame') {
    if (r.method !== 'GET' || u.search || (initial && u.href !== start)) return deny;
    initial = false;
    activation = null;
    return {};
  }
  if (initial) return deny;
  if (['GET','HEAD'].includes(r.method)) return {};
  if (r.type !== 'xmlhttprequest' || u.search || !['POST','PUT','PATCH'].includes(r.method)) return deny;
  const atStart = await permit();
  if (!atStart?.id || r.timeStamp < atStart.from || r.timeStamp > atStart.until) return deny;
  // Firefox may dispatch onBeforeRequest just before the witness message.
  await new Promise(resolve => setTimeout(resolve, 45));
  // Take the pending promise before awaiting. Only one request can use it.
  const candidate = activation;
  activation = null;
  const click = await candidate;
  if (!click || click.id !== atStart.id || Date.now()>click.expires) return deny;
  const current = await permit();
  if (current?.id !== click.id || Date.now()>current.until || Date.now()>click.expires) return deny;
  return {};
}, all, ['blocking']);
if (asset) browser.webRequest.onBeforeSendHeaders.addListener(r => {
  if (new URL(r.url).origin!==asset) return {};
  return {requestHeaders:r.requestHeaders.filter(h=>!['cookie','referer','authorization'].includes(h.name.toLowerCase()))};
}, all, ['blocking','requestHeaders']);
browser.webRequest.onHeadersReceived.addListener(r => {
  if (r.tabId !== tab || (r.statusCode >= 300 && r.statusCode < 400)) return deny;
  if (asset && new URL(r.url).origin===asset) {
    return {responseHeaders:r.responseHeaders.filter(h=>h.name.toLowerCase()!=='set-cookie')};
  }
  if (r.type !== 'main_frame') return {};
  if (r.statusCode !== 200 || r.responseHeaders.some(h => h.name.toLowerCase() === 'content-disposition') ||
      !r.responseHeaders.some(h => h.name.toLowerCase() === 'content-type' &&
        /^text\/html(?:;|$)/i.test(h.value))) return deny;
  // Enforce even for page-authored JavaScript and generated links. Only
  // append a policy. Do not inspect, record or export cookie values.
  r.responseHeaders.push({name:'Content-Security-Policy',value:
    "sandbox allow-same-origin allow-scripts; form-action 'none'; frame-src 'none'; object-src 'none'; worker-src 'none'; connect-src 'self'; "+
    // Some approved sites embed bootstrap scripts as data URLs. Keep
    // their own CSP intact and never give those scripts extra network access.
    "script-src 'self' 'unsafe-inline' "+(asset?"data: "+asset:"")+"; img-src 'self' data: "+asset+"; font-src 'self' "+asset+"; style-src 'self' 'unsafe-inline' "+asset});
  return {responseHeaders:r.responseHeaders};
}, all, ['blocking','responseHeaders']);
browser.tabs.query({active:true,currentWindow:true}).then(([current]) => {
  tab = current.id;
  browser.tabs.update(tab, {url:browser.runtime.getURL('ready.html')});
});
"""

# Keep WebDriver element references in the guest only. Re-read the entire
# eligible action set, identity, form context, labels and visible text before
# every action, rejecting changes even if the button has the same name.
OBSERVE = r"""
const blocked = {sensitive:true};
if (!document.body || document.documentURI !== location.href ||
    document.querySelector('input[type=password], input[autocomplete*=password i], input[autocomplete*=username i], input[autocomplete*=one-time-code i], input[autocomplete^="cc-" i], iframe[src*=captcha i], [data-sitekey], #errorPageContainer, #errorShortDesc')) return blocked;
const visible = e => {
  if (!e.getClientRects().length || e.closest('[hidden],[inert],[aria-hidden=true]')) return false;
  for (let p=e; p; p=p.parentElement) {
    const s = getComputedStyle(p);
    if (s.visibility !== 'visible' || s.display === 'none' || Number(s.opacity) < .1) return false;
  }
  return true;
};
const compact = s => s?.trim().replace(/\s+/g, ' ') || '';
const controls = [];
// Contenteditable fields render inside body.innerText. Omit their contents
// from page and context text without changing the live DOM or focus.
function visibleText(root) {
  if (!root) return '';
  if (root.isContentEditable) return '';
  if (!root.querySelector('[contenteditable]')) return root.innerText || '';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const lines = [];
  while (walker.nextNode()) {
    const t=walker.currentNode, p=t.parentElement;
    if (p && !p.isContentEditable && !p.closest('textarea,script,style,noscript') &&
        compact(t.data) && visible(p)) lines.push(compact(t.data));
  }
  return lines.join('\n');
}
const danger = /\b(password|passcode|passphrase|secret|credential|username|log in|sign in|verify|captcha|authentication|one.time|otp|pin|api.key|token|card number|credit card|account number|security code|private key|routing number)\b/i;
// A public page can have a header link to a login page. Omit just that
// link, never an authentication form, dialog, prompt or private challenge.
let loginLink=false;
for (const e of document.querySelectorAll('a[href],button,input,textarea,select,[contenteditable],[role=button],[role=link],[role=tab],[role=menuitem],[role=radio]')) {
  if (!visible(e) || e.matches(':disabled,[readonly]') || e.closest('[aria-disabled=true],[aria-readonly=true]') ||
      e.parentElement?.isContentEditable ||
      getComputedStyle(e).pointerEvents === 'none') continue;
  const editable = e.isContentEditable && e.hasAttribute('contenteditable');
  const kind = e.matches('select') ? 'select' : editable || e.matches('textarea,input[type=text],input[type=search],input[type=number],input:not([type])') ? 'text' :
    e.matches('input[type=radio],[role=radio]') ? 'radio' :
    e.matches('input[type=checkbox]') ? 'checkbox' : e.matches('a[href],[role=link]') ? 'link' :
    e.matches('button,input[type=button],input[type=submit],[role=button],[role=tab],[role=menuitem]') ? 'button' : null;
  if (!kind) continue;
  const labelled = (e.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => visibleText(document.getElementById(id))).join(' ').trim();
  const label = compact(e.getAttribute('aria-label') || labelled ||
    (e.labels?.length ? Array.from(e.labels).map(l => Array.from(l.childNodes).map(n =>
      n === e ? '' : n.nodeType===3 ? n.data : visibleText(n)).join(' ')).join(' ') : '') ||
    (['link','button','radio'].includes(kind) ? visibleText(e) : '') ||
    e.placeholder || e.getAttribute('aria-placeholder') || (kind==='button' ? e.value : '') || e.title ||
    e.querySelector('svg[aria-label]')?.getAttribute('aria-label') || e.querySelector('img[alt]')?.alt);
  if (['button','link'].includes(kind) && /^(log|sign)[ -]?in$/i.test(label) &&
      !e.closest('form,dialog,[role=dialog],[aria-modal=true]') && !e.form) {
    loginLink=true;
    continue;
  }
  if (danger.test([label,e.id,e.name,e.getAttribute('autocomplete'),e.placeholder,e.getAttribute('aria-placeholder')].join(' '))) return blocked;
  if (!label || label.length>120 || e.hasAttribute('download') ||
      [e.target, e.formTarget, e.form?.target, document.querySelector('base[target]')?.target].some(t=>t && t !== '_self')) continue;
  let dest = '';
  if (e.href || e.form || e.hasAttribute('formaction')) {
    const u = new URL(e.href || e.formAction || e.form?.action || location.href,location.href);
    if (u.origin !== location.origin || u.username || u.password || u.search || u.hash ||
        /[%\\;@&=]/.test(u.pathname)) continue;
    dest = u.pathname;
  }
  const row = {node:e,kind,label,dest,context:[e.id,e.name,e.type,e.form?.method,e.form?.id,e.maxLength,
    visibleText(e.closest('tr,li,article,section,[role=row],[role=dialog]')).slice(0,800),
    e.getAttribute('role'),e.getAttribute('aria-selected'),e.getAttribute('aria-expanded'),
    e.getAttribute('aria-pressed'),editable].map(v=>v??null)};
  if (kind==='text') {
    row.value = editable ? e.innerText.replace(/^\n$/,'') : e.value;
    if (row.value.length>1000) continue;
    if (e.type==='number') row.number = [e.min,e.max,e.step,e.defaultValue];
  } else if (kind==='checkbox' || kind==='radio') {
    row.checked = e.matches('input') ? e.checked : e.getAttribute('aria-checked') === 'true';
    row.context.push(e.value ?? null);
  }
  else if (kind==='select') {
    if (e.multiple || e.options.length>40) continue;
    row.options = Array.from(e.options).filter(o=>!o.matches(':disabled,[hidden]') && !o.closest('[hidden]'))
      .map(o=>({node:o,label:compact(o.label),selected:o.selected,key:o.value}));
    if (row.options.some(o=>!o.label || o.label.length>120)) continue;
  }
  controls.push(row);
  if (controls.length>=50) break;
}
let text = visibleText(document.body).trim();
if (loginLink) {
  if (!controls.length || document.querySelector('input[type=email], input[type=tel], [autocomplete=email], [autocomplete=username], dialog[open], [role=dialog], [aria-modal=true]') ||
      /\b(?:sign|log)[ -]?in\s+(?:to|with|or|for|before|first|required)\b/i.test(text)) return blocked;
  text=text.replace(/^[ \t]*(?:log|sign)[ -]?in[ \t]*$/gim,'[account link omitted]');
}
if (text.length>60000) return blocked;
return {documentNode:document.documentElement,url:location.href,title:document.title,text,controls};
"""

UNSAFE = re.compile(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ue000-\uf8ff]|'
                    r'\b(?:captcha|access.denied|verify.you|checking.your.browser|just.a.moment|'
                    r'bank.account|social.security|date.of.birth|government.id|security.question)\b|'
                    r'\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b', re.I)
RISKY = re.compile(r'\b(?:delete|destroy|transfer|purchase|checkout|payment|pay|billing|'
                   r'authorize|reset|download|revoke|unsubscribe|credential|log.out|sign.out)\b',re.I)


# Keep the original page inside the guest to detect a changed recipient
# between review and input. Withhold even ordinary footer contact addresses
# before truncation or export. Input values and labels are still checked raw.
def page_text(text):
    return re.sub(r'[\w.+-]+@[\w.-]+\.[a-z]{2,}', '[email omitted]', text, flags=re.I)


def safe(text):
    return isinstance(text, str) and not (UNSAFE.search(text) or SENSITIVE.search(text))


def number_allowed(text, constraints):
    # Keep the syntax unambiguous and cap precision before Decimal arithmetic.
    minimum, maximum, step, initial = constraints
    for v in (text, minimum, maximum, initial, '' if step == 'any' else step):
        if v and not re.fullmatch(r'-?(?:0|[1-9]\d{0,11})(?:\.\d{1,8})?',v,re.ASCII):
            return False
    value = Decimal(text)
    if (minimum and value < Decimal(minimum)) or (maximum and value > Decimal(maximum)):
        return False
    if step == 'any':
        return True
    increment = Decimal(step or '1')
    base = Decimal(minimum or initial or '0')
    return increment > 0 and (value-base) % increment == 0


def install(driver, address, assets=''):
    if assets and not re.fullmatch(r'[a-z0-9.-]{1,253}', assets):
        raise ValueError()
    extension = 'restricted-website@runorgs.invalid'
    directory = Path(tempfile.mkdtemp(dir=runtime, prefix='interactive-'))
    (directory/'manifest.json').write_text(json.dumps({
        'manifest_version':2, 'name':'RunOrgs website session','version':'1.0',
        'browser_specific_settings':{'gecko':{'id':extension}},
        'permissions':['<all_urls>','webRequest','webRequestBlocking'],
        'background':{'scripts':['filter.js']},
        'content_scripts':[{'matches':['<all_urls>'],'js':['click.js'],'run_at':'document_start'}]
    }))
    static = 'https://'+assets if assets else ''
    (directory/'filter.js').write_text('const start = '+json.dumps(address)+', asset = '+json.dumps(static)+';\n'+FILTER)
    (directory/'click.js').write_text(WITNESS)
    (directory/'permit.json').write_text('null')
    (directory/'ready.html').write_text('<title>Website filter ready</title>')
    result = driver.send('Addon:Install',{'path':str(directory),'temporary':True})
    if result.get('value') != extension:
        raise ValueError()
    for _ in range(60):
        if (driver.send('GetCurrentURL', {})['value'].startswith('moz-extension://') and
                driver.send('GetTitle', {})['value'] == 'Website filter ready'):
            return directory
        time.sleep(.08)
    raise RuntimeError()


class Interactive:
    def __init__(self, profile, url, address, assets=''):
        self.origin = website_origin(url)
        if not safe(url) or RISKY.search(url):
            raise ValueError()
        self.local = address.removesuffix(urlsplit(address).path)
        self.driver = Driver(profile)
        self.current = self.token = self.form = None
        self.directory = install(self.driver, address, assets)
        self.driver.send('Navigate', {'url':address})
        self.wait_for_page()

    def wait_for_page(self):
        # A first paint can precede client-rendered content and a site's
        # account challenge. Wait for a stable view before choosing a target.
        # Never refresh an approval or replay input on an unstable screen.
        previous = None
        stable = 0
        for _ in range(30):
            time.sleep(.25)
            page = self.read()
            if page is None:
                return
            stable = stable + 1 if previous == page else 0
            if page['controls'] and stable >= 9:
                return
            previous = page

    def read(self):
        current_url = self.driver.send('GetCurrentURL', {})['value']
        if not current_url.startswith(self.local + '/'):
            return None
        url = self.origin + current_url[len(self.local):]
        if not safe(url) or RISKY.search(url) or website_origin(url) != self.origin:
            return None
        raw = self.driver.send('ExecuteScript', {
            'script':OBSERVE,'args':[],'newSandbox':True,'sandbox':'default',
            'line':1,'filename':'runorgs'
        })['value']
        if (raw.get('url') != current_url or current_url != self.driver.send('GetCurrentURL', {})['value']
                or not safe(raw['title'] + '\n' + page_text(raw['text']))):
            return None
        raw['url'] = url
        for control in raw['controls']:
            if (not safe(control['label']) or not safe(control.get('value',''))
                    or any(not safe(o['label']) for o in control.get('options',[]))):
                return None
        return raw

    def observe(self, expected=None, edited=None):
        raw = self.read()
        if raw is None:
            self.current = self.token = self.form = None
            return {'sensitive':True}
        if edited:
            # Fail closed on a truncated, ignored or reformatted entry. If
            # navigation removed the field, the new view requires a new review.
            for row in raw['controls']:
                if row['node'] != edited['node']:
                    continue
                if (row['kind'] != edited['kind'] or row.get('value') != edited.get('value')
                        or [o['node'] for o in row.get('options',[]) if o['selected']] !=
                           [o['node'] for o in edited.get('options',[]) if o['selected']]):
                    self.current = self.token = self.form = None
                    raise ValueError()
        if raw != self.current:
            self.token = secrets.token_hex(12)
            # Strict equality includes the document, all element references,
            # destinations, context and every other field. Only the one
            # explicitly predicted edit may preserve the form review.
            if raw != expected:
                self.form = secrets.token_hex(12)
        self.current = raw
        self.targets = {}
        self.paths = {}
        controls = []
        for i, c in enumerate(raw['controls']):
            if RISKY.search(c['label']) or RISKY.search(c['dest']):
                continue
            if c['dest']:
                try:
                    website_origin(self.origin+c['dest'])
                except ValueError:
                    continue
            cid = 'c'+str(i+1)
            self.targets[cid] = c
            item = {'id':cid,'kind':c['kind'],'label':c['label']}
            context = c.get('context',[])
            role = (context[7] or '').strip().lower() if len(context)>7 else ''
            if role in ('tab','menuitem','button','link','radio','textbox','checkbox','combobox'):
                item['role'] = role
            if (c['kind']=='link' and safe(c['dest'])
                    and re.fullmatch(r'/(?!/)[A-Za-z0-9/_.~-]{0,160}', c['dest'])
                    and not re.search(r'[a-z0-9]{20,}|\d{6,}|(?:^|[/._-])(?:session|code|private|'
                                      r'password|sign(?:ature|ed)|secret|key|token|otp)(?:$|[/._-])',
                                      c['dest'],re.I)):
                item['path'] = c['dest']
                self.paths[cid] = c['dest']
            if c['kind'] in ('checkbox','radio'):
                item['checked'] = c['checked']
            if c['kind'] == 'text':
                # Never send pre-existing form contents to a model.
                item['filled'] = bool(c['value'])
            if c['kind'] == 'select':
                item['options'] = []
                for j, opt in enumerate(c['options']):
                    oid = cid+'o'+str(j+1)
                    item['options'].append({'id':oid, 'label':opt['label'], 'selected':opt['selected']})
                    self.targets[oid] = {**opt,'kind':'option'}
            controls.append(item)
        return {'snapshot':self.token, 'form':self.form, 'url':raw['url'], 'text':page_text(raw['text'])[:3000], 'controls':controls}

    def act(self, req):
        automatic = req.get('automatic',False)
        if type(automatic) is not bool or not self.current or req.get('snapshot') != self.token:
            raise ValueError()
        target = self.targets.get(req.get('controlId'))
        if target is None:
            raise ValueError()
        text = req.get('text')
        if target['kind'] == 'select':
            matches = [o for o in target['options'] if o['label'] == text]
            if len(matches) != 1 or RISKY.search(text):
                raise ValueError()
            target = {**matches[0], 'kind':'option'}
        elif target['kind'] == 'text':
            if (not safe(text) or not 0 < len(text) <= 500 or not text.strip()
                    or re.search(r'[\r\n\t]|https?://', text,re.I)):
                raise ValueError()
            limit = target['context'][5]
            if limit is not None and 0 <= limit < len(text.encode('utf-16-le'))//2:
                raise ValueError()
            if 'number' in target and not number_allowed(text, target['number']):
                raise ValueError()
        elif text is not None or RISKY.search(target['label']):
            raise ValueError()
        if self.read() != self.current:
            self.token = self.current = None
            raise ValueError()
        previous = self.current
        self.token = self.current = None
        node = target['node'][ELEMENT]
        edited = None
        path = self.paths.get(req.get('controlId')) if automatic else None
        if path and previous['url'] != self.origin+path and target['context'][7] in (None,'','link'):
            # Follow the actual, just-rechecked anchor once by GET. Do not
            # depend on a site's client router issuing a background POST.
            # Never construct a link from a model or caller-supplied address.
            self.driver.send('Navigate', {'url':self.local+path})
            self.wait_for_page()
            result = self.observe()
            if not result.get('sensitive'):
                if result['url'] != self.origin+path:
                    raise ValueError()
                result['openedPath'] = True
            return result
        if target['kind'] == 'button' and not automatic:
            # The temporary extension's own files are unreachable from site
            # JS. Bind this one approval to a fresh token and clear it before
            # any subsequent input, even if the click or observation fails.
            start = int(time.time()*1000)
            self.permit({'id':secrets.token_hex(20), 'from':start, 'until':start+3000})
            try:
                self.driver.send('ElementClick',{'id':node})
                time.sleep(.42)
            finally:
                self.permit(None)
            return self.after_click(previous)
        if target['kind'] == 'text':
            if target['value']:
                self.driver.send('ElementClear',{'id':node})
                page = self.read()
                target['value'] = ''
                if page != previous:
                    raise ValueError()
            self.driver.send('ElementSendKeys',{'id':node,'text':text,'value':list(text)})
            target['value'] = text
            edited = target
        else:
            self.driver.send('ElementClick',{'id':node})
            if target['kind'] == 'option':
                edited = next(c for c in previous['controls']
                              if any(o['node']==target['node'] for o in c.get('options',[])))
                for option in edited['options']:
                    option['selected'] = option['node'] == target['node']
        if target['kind'] == 'link':
            self.wait_for_page()
        else:
            time.sleep(.42)
        return self.observe(previous, edited) if edited else self.after_click(previous)

    def after_click(self, previous):
        # Each dispatch consumes its token, even on a no-op. Rotating that
        # token alone must never be reported as evidence of a changed page.
        result = self.observe()
        for _ in range(5):
            if self.current != previous:
                return result
            time.sleep(.2)
            result = self.observe()
        if self.current == previous:
            result['unchanged'] = True
        return result

    def permit(self, grant):
        fd, path = tempfile.mkstemp(dir=self.directory)
        with os.fdopen(fd, 'w') as f:
            json.dump(grant,f)
        os.replace(path,self.directory/'permit.json')


# Synthetic, loopback-only guest test application. Its own authenticated API
# stores a single synthetic draft in the disposable test volume. No real site
# reads it. A test can restart Firefox and check the actual server-side state.
def save_fixture(data):
    from browser import fixture_enabled
    if not fixture_enabled:
        return False
    try:
        draft = json.loads(data)
        if (set(draft) != {'title','message','priority','summary'} or
                draft['priority'] not in ('Normal','Urgent') or type(draft['summary']) is not bool or
                any(not safe(draft[k]) or not 0 < len(draft[k].strip()) <= 500
                    for k in ('title','message'))):
            return False
    except (KeyError, TypeError, ValueError):
        return False
    fd, temp = tempfile.mkstemp(dir=Path.home())
    with os.fdopen(fd, 'w') as f:
        json.dump(draft, f)
    os.replace(temp, Path.home()/'.studio-example')
    return True


def fixture_page():
    from browser import fixture_enabled
    if not fixture_enabled:
        raise RuntimeError()
    previous = ''
    path = Path.home()/'.studio-example'
    if path.exists():
        saved = json.loads(path.read_text())
        previous = escape(' · '.join([saved['title'], saved['message'], saved['priority'],
                                      'Summary included' if saved['summary'] else 'No summary']))
    return """<style>
body {margin:25px auto} main{margin:auto;width:680px} [hidden]{display:none!important}
body>p{display:none}input,button,textarea,select,label{font:inherit;margin:4px;padding:5px}
label{display:block}label input{display:inline}h1.ok.saved:before{background:#2358c4}
</style><main><h1 class="ok """+('saved' if previous else '')+"""">Drafts</h1>
<p id="result">"""+previous+"""</p><button id="create">New draft</button>
<section hidden>
<label>Title <input maxlength=100></label>
<label>Message <textarea rows=2 maxlength=500></textarea></label>
<label>Priority <select><option>Normal</option><option>Urgent</option></select></label>
<label><input type=checkbox> Include summary</label>
<button id="save">Save draft</button></section></main>
<script nonce="UXR1ZGlv">
const $ = s => document.querySelector(s);
$('#create').onclick = () => { $('#create').hidden=true; $('section').hidden=false; };
$('#save').onclick = async () => {
  const title=$('input').value.trim(), message=$('textarea').value.trim();
  const priority=$('select').value, summary=$('[type=checkbox]').checked;
  if (!title || !message) { $('#result').textContent='Enter Title and Message.'; return; }
  try {
    const response=await fetch('/workspace/save',{method:'POST',body:JSON.stringify({title,message,priority,summary})});
    if (!response.ok) throw Error();
    $('section').hidden=true;
    $('#create').hidden=false;
    $('h1').classList.add('saved');
    $('#result').textContent=['Draft saved',title,message,priority,summary?'Summary included':'No summary'].join(' · ');
  } catch { $('#result').textContent='Could not save.'; }
};
</script>"""
