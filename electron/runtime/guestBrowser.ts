import { privateForm } from './privateForm'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { z } from 'zod'
import { networkPolicySchema, permittedWebsite, type NetworkPolicy } from '../../src/workstations/network'
import { browserUrl } from './browserReader'

const actionSchema = z.discriminatedUnion('op', [
  z.strictObject({ op: z.enum(['navigate', 'signIn']), url: z.string().min(1).max(2048) }),
  z.strictObject({ op: z.literal('observe') }),
  z.strictObject({
    op: z.literal('search'),
    query: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .regex(/^[\p{L}\p{N}\p{M} ,.()!?&:+_/'’-]+$/u),
  }),
  z.strictObject({ op: z.literal('click'), id: z.number().int().positive() }),
  z.strictObject({ op: z.literal('section'), heading: z.string().trim().min(1).max(180) }),
  z.strictObject({ op: z.literal('scroll'), direction: z.enum(['up', 'down']) }),
])
export type GuestBrowserAction = z.input<typeof actionSchema>
export type GuestBrowserContext = { session?: 'public' | 'employee'; taskId?: string }
export type GuestBrowserView = {
  url: string
  title: string
  text: string
  firstParagraph?: string
  links: { id: number; label: string }[]
  headings: string[]
  canSearch: boolean
  canScroll: boolean
  table?: { rows: string[][]; page: number; next?: number }
  pagination?: { from: number; to: number }
  handoff?: 'sign-in' | 'challenge' | 'restricted'
  actions?: string[]
}

// One private exec stream per managed Firefox. The only listener is on the
// guest's loopback interface. No host socket, profile mount or browser extension.
// stdin carries the fixed WebDriver commands below, never a shell program.
const bridge = String.raw`
import json,os,select,shutil,socket,stat,subprocess,sys,time,tempfile
from pathlib import Path
os.umask(0o077)
if os.getuid()!=1000 or not Path('/tmp/runtime/ready').exists():
    raise SystemExit(1)
employee=sys.argv[1]!='public'
profile=Path('/home/employee/.runorgs-firefox') if employee else Path(tempfile.mkdtemp(prefix='firefox-',dir='/tmp/runtime'))
port=2828
if not employee:
    with socket.socket() as probe:
        probe.bind(('127.0.0.1',0))
        port=probe.getsockname()[1]
profile.mkdir(mode=0o700,exist_ok=True)
meta=profile.lstat()
if not stat.S_ISDIR(meta.st_mode) or meta.st_uid!=os.getuid():
    raise SystemExit(1)
prefs=profile/'user.js'
try:
    fd=os.open(prefs,os.O_CREAT|os.O_EXCL|os.O_WRONLY|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'w') as f:
        f.write('user_pref("browser.aboutwelcome.enabled",false);\n'
                'user_pref("browser.shell.checkDefaultBrowser",false);\n'
                'user_pref("browser.startup.page",0);\n'
                'user_pref("browser.sessionstore.resume_from_crash",false);\n'
                'user_pref("datareporting.policy.dataSubmissionPolicyBypassNotification",true);\n'
                'user_pref("signon.rememberSignons",false);\n'
                'user_pref("marionette.port",%d);\n'%port)
except FileExistsError:
    if not stat.S_ISREG(prefs.lstat().st_mode): raise SystemExit(1)
def connect():
    return socket.create_connection(('127.0.0.1',port),timeout=25)
proc=sock=None
try:
    if employee:sock=connect()
except OSError:
    if sys.argv[1]=='resume':raise SystemExit(1)
if sock is None:
    # An additional Firefox can exhaust the desktop's PID quota and crash an
    # owner window. Keep room for the browser threads and the control channel.
    cgroup=Path('/sys/fs/cgroup')
    try:
        limit=(cgroup/'pids.max').read_text().strip()
        if limit.isdigit() and int(limit)-int((cgroup/'pids.current').read_text())<256:
            raise SystemExit(1)
    except OSError:pass
    env={**os.environ,'DBUS_SESSION_BUS_ADDRESS':Path('/tmp/runtime/bus').read_text()}
    proc=subprocess.Popen(['/usr/bin/firefox-esr','--no-remote','--profile',str(profile),'--marionette','about:blank'],
         env=env,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True)
    for _ in range(300):
        time.sleep(.08)
        try:
            sock=connect()
            break
        except OSError:
            if proc.poll() is not None: raise SystemExit(1)
    else: raise SystemExit(1)
reader=sock.makefile('rb')
def receive():
    size=b''
    while len(size)<9:
        ch=reader.read(1)
        if ch==b':':break
        if not ch.isdigit():raise SystemExit(1)
        size+=ch
    else:raise SystemExit(1)
    if not size or int(size)>1000000:raise SystemExit(1)
    return json.loads(reader.read(int(size)))
if receive().get('marionetteProtocol')!=3:raise SystemExit(1)
seq=0
allowed={'NewSession','Navigate','ExecuteScript','ElementClick','ElementClear','ElementSendKeys'}
while True:
    pending=select.select([sock,sys.stdin],[],[])[0]
    if sock in pending:break
    line=sys.stdin.buffer.readline(64000)
    if not line:break
    method,params=json.loads(line)
    # Closing the last WebDriver window can leave the Firefox process alive.
    # Release only the child that this bridge launched for an ephemeral task.
    if method=='RetirePublic' and not employee and proc is not None:
        proc.terminate()
        proc.wait(timeout=10)
        if os.path.samestat(meta,profile.lstat()) and shutil.rmtree.avoids_symlink_attacks:
            shutil.rmtree(profile)
        print('{"ok":true}',flush=True)
        break
    if method not in allowed:raise SystemExit(1)
    seq+=1
    data=json.dumps([0,seq,'WebDriver:'+method,params],ensure_ascii=False).encode()
    sock.sendall(str(len(data)).encode()+b':'+data)
    kind,n,error,result=receive()
    if kind!=1 or n!=seq:raise SystemExit(1)
    if error: print(json.dumps({'error':error.get('error','unknown')}),flush=True)
    elif method=='NewSession':
        caps=result.get('capabilities',{})
        if caps.get('moz:profile')!=str(profile):raise SystemExit(1)
        print('{"ok":true}',flush=True)
    else: print(json.dumps({'ok':True,'value':result.get('value')}),flush=True)
`

const failure = 'Firefox did not complete the browser step. Check the visible desktop and website permissions.'
const blocked = 'Choose an approved public HTTPS page or a search result shown on the current page.'
const badAction =
  /(?:^|[^a-z])(?:delete|remove|buy|order|purchase|checkout|payment|pay|subscribe|unsubscribe|confirm|accept|agree|download|upload|post|send|share|publish|edit|save|vote|transfer|invite|follow|create|change|logout|signout|authorize|revoke|reset|connect|install|grant|token|password|secret|session|billing|settings|credentials|account|oauth)(?:[^a-z]|$)/i
const login =
  /(?:^|[^a-z])(?:log[-_ ]?in|sign[-_ ]?in|signup|authenticate|authentication|password|otp|mfa|oauth|sso)(?:[^a-z]|$)/i
const challenge =
  /(?:captcha|challenge|verify[ -]?(?:you|human)|security[ -]?check|just a moment|access denied|unusual traffic)/i
const opaque = /(?:[a-z0-9_-]{36,}|[\w.+-]+@[\w.-]+\.\w+)/i
const sanitize = (text: string) =>
  text
    .replace(/[\p{Cc}\p{Cf}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(
      /\b(?:password|passcode|otp|token|api[-_ ]?key|secret|cookie|authorization|bearer)\s*[:= ]\s*\S+/gi,
      '[redacted]',
    )
    .replace(/[\w.+-]+@[\w.-]+\.\w+|[A-Za-z0-9_-]{36,}|\b(?:\d[ -]?){13,19}\b/g, '[redacted]')

function href(
  raw: string,
  policies: NetworkPolicy[],
  purpose: 'open' | 'signIn' | 'read' | 'search' | 'link' = 'open',
) {
  const u = browserUrl(raw)
  const path = decodeURIComponent(u.pathname)
  if (!permittedWebsite(policies, u.hostname) || opaque.test(path) || /[\\%?@\p{Cc}]/u.test(path))
    throw Error(blocked)
  if (u.search && purpose !== 'read') throw Error(blocked)
  if (u.hash && (purpose !== 'link' || !/^#[\p{L}\p{N}_().,~-]{1,120}$/u.test(decodeURIComponent(u.hash))))
    throw Error(blocked)
  if (purpose !== 'signIn' && (badAction.test(path) || login.test(path) || challenge.test(path)))
    throw Error(blocked)
  if (purpose === 'search' && !/\/(?:search(?:-redirect)?(?:\.php)?\/?|w\/index\.php)$/i.test(path))
    throw Error(blocked)
  if (
    purpose === 'link' &&
    !/^\/(?:wiki|articles?|docs?|topics?|guides?|blog|reference|help|learn|news|resources)\/[\p{L}\p{M}\p{N} _.,()/’'~-]+$/iu.test(
      path,
    )
  )
    throw Error(blocked)
  return u
}

type Handoff = NonNullable<GuestBrowserView['handoff']>
function stop(reason: Handoff, url = ''): GuestBrowserView {
  return { url, title: '', text: '', headings: [], links: [], canSearch: false, canScroll: false, handoff: reason }
}

const element = z.object({
  'element-6066-11e4-a52e-4f735466cecf': z
    .string()
    .max(100)
    .regex(/^[0-9a-f-]+$/i),
})
type ElementRef = z.infer<typeof element>
const ref = (e: ElementRef) => e['element-6066-11e4-a52e-4f735466cecf']
const tableSchema = z
  .object({
    rows: z
      .array(z.array(z.string().max(256)).min(1).max(10))
      .min(2)
      .max(50),
    hasNext: z.boolean(),
  })
  .refine(({ rows }) => {
    const header = rows[0].map((name) => name.trim().toLowerCase())
    return (
      header.every(Boolean) &&
      new Set(header).size === header.length &&
      rows.every(
        (row) =>
          row.length === header.length &&
          row.every(
            (value) =>
              value === sanitize(value) &&
              !/^(?:[=+@]|-(?!\d))|\b(?:pass(?:word|phrase|code)|secret|token|bearer|cookie|otp|cvv|authorization|credential|api[ _-]?key|private[ _-]?key)\b|https?:\/\/\S*[@?#]/i.test(
                value,
              ),
          ),
      )
    )
  })
const pageSchema = z.object({
  url: z.string().max(2048),
  handoff: z.enum(['sign-in', 'challenge', 'restricted']).optional(),
  title: z.string().max(240).optional(),
  paragraphs: z.array(z.string().max(2000)).max(30).default([]),
  firstParagraph: z.string().max(2000).optional(),
  headings: z.array(z.string().max(180)).max(80).default([]),
  links: z
    .array(z.object({ label: z.string().max(120), href: z.string().max(2048), node: element }))
    .max(90)
    .default([]),
  search: z
    .object({ url: z.string().max(2048), input: element, submit: element })
    .nullable()
    .optional(),
  canScroll: z.boolean().default(false),
  loading: z.boolean().optional(),
  retryable: z.boolean().optional(),
  table: tableSchema.optional().catch(undefined),
  pageNumber: z.number().int().min(1).max(99999).optional(),
  status: z.number().int().min(0).max(599).optional(),
  toc: element.nullable().optional(),
  section: element.nullable().optional(),
})

// A fixed extractor, isolated by Marionette's sandbox. No page source, cookies,
// input values, data attributes, URL parameters or password nodes are returned.
// Keep browser-generated errors separate from page text. Never return the
// internal failure URL, which can include the full address and query string.
const locationCheck = String.raw`
return document.documentURI.startsWith('about:') ? (()=>{
  const uri = new URL(document.documentURI);
  const reason = uri.searchParams.get('e');
  if(uri.pathname==='certerror'||reason==='nssBadCert'||reason==='nssFailure2')return 'certificate';
  if(reason==='dnsNotFound'||reason==='proxyResolveFailure')return 'dns';
  if(reason==='netTimeout'||reason==='netReset'||reason==='connectionFailure')return 'network';
  if(reason==='proxyConnectFailure')return 'proxy';
  return null;
})() : location.origin+location.pathname;
`
const diagnostics = new Map([
  ['certificate', 'Firefox could not establish a trusted TLS connection.'],
  ['dns', 'Firefox could not resolve the website address.'],
  ['network', 'Firefox lost the connection or the website timed out.'],
  ['proxy', 'Firefox could not reach the computer’s website relay.'],
])

const extract = String.raw`
const wanted=arguments[0], expected=arguments[1];
const loc=location.origin+location.pathname;
const quiet=handoff=>({url:loc,handoff});
if(loc!==expected || location.protocol!=='https:' || document.visibilityState!=='visible'||
   /(?:password|token|secret|access_key|session|oauth|code=|api_key)/i.test(location.search+location.hash))return quiet('restricted');
const shown=n=>!!n && n.getClientRects().length>0 && getComputedStyle(n).visibility==='visible' &&
  !n.closest('[hidden],[inert],[aria-hidden=true],dialog:not([open])');
const has=q=>Array.from(document.querySelectorAll(q)).some(shown);
if(/captcha|verify (you|human)|security check|just a moment|access denied|unusual traffic/i.test(document.title)||
  has('iframe[src*="captcha"],iframe[src*="challenge"],[class*=captcha],#challenge-form'))return quiet('challenge');
if(has('input[type=password],input[autocomplete=username],input[autocomplete=one-time-code],input[autocomplete=current-password],input[type=email][required]'))return quiet('sign-in');
if(has('[contenteditable=true],textarea,input[autocomplete^=cc-],[role=dialog][aria-modal=true]'))return quiet('restricted');
const exclude='input,form,textarea,script,style,button,select,option,nav,header,footer,aside,template,noscript,output,[contenteditable],[role=textbox],[role=dialog],[aria-hidden=true],[hidden],.mw-editsection,.reference,.noprint,[data-private]';
const plain=(n,max=180)=>{
  if(!shown(n)||n.closest(exclude))return '';
  const walk=document.createTreeWalker(n,NodeFilter.SHOW_TEXT);
  let s='',count=0;
  while(walk.nextNode()&&s.length<max&&count++<500){
    const p=walk.currentNode.parentElement;
    if(!p.closest(exclude)&&shown(p))s+=' '+walk.currentNode.nodeValue.slice(0,max);
  }
  return s.replace(/\s+/g,' ').trim().slice(0,max);
};
const status=performance.getEntriesByType?.('navigation')[0]?.responseStatus||0;
if(status>=400)return {url:loc,status};
const root=document.querySelector('article')||document.querySelector('main,[role=main]')||document.body;
if(!root)return {url:loc,loading:true};
const pending=document.readyState==='loading'||has('main[aria-busy=true],[role=main][aria-busy=true],body[aria-busy=true]');
const retryable=!location.search&&!location.hash&&!document.querySelector('form,iframe,input');
const pageNumber=!location.search ? 1 : /^\?page=[1-9]\d{0,4}$/.test(location.search) ?
  Number(location.search.slice(6)) : undefined;
const hd=Array.from(root.querySelectorAll('h1,h2,h3,h4')).slice(0,120).map(node=>({node,label:plain(node)})).filter(h=>h.label);
const match=hd.find(h=>wanted&&h.label.toLowerCase()===wanted.toLowerCase());
const heading=match?.node||null;
const anchor=heading?.id||heading?.querySelector('[id]')?.id;
let toc=null;
if(anchor){
  for(const a of document.querySelectorAll('a[href*="#"]')){
    if(!shown(a)||a.origin!==location.origin||a.pathname!==location.pathname||a.search!==location.search||
      a.closest('form,button')||a.hasAttribute('download')||a.hasAttribute('onclick')||a.hasAttribute('ping')||a.target&&a.target!=='_self')continue;
    if(a.hash==='#'+anchor||a.hash==='#'+encodeURIComponent(anchor)){toc=a;break}
  }
}
const top=n=>n.getBoundingClientRect().top;
const begin=heading?top(heading)-1:-50;
const after=heading?hd.find(h=>h.node!==heading&&h.node.tagName<=heading.tagName&&
  (heading.compareDocumentPosition(h.node)&Node.DOCUMENT_POSITION_FOLLOWING)):null;
const end=after?top(after.node):Infinity;
const paragraphs=[];
const info=root.querySelector('table.infobox,[role=complementary] table');
if(info){
  const fields=Array.from(info.rows).slice(0,80).filter(tr=>tr.cells.length>=2&&tr.querySelector('th'))
    .map(tr=>plain(tr,220)).filter(Boolean);
  const dates=fields.filter(s=>/\b(?:1\d{3}|20\d{2})\b/.test(s));
  paragraphs.push(...Array.from(new Set([...dates,...fields])).slice(0,11));
}
let used=0,firstParagraph='';
for(const n of root.querySelectorAll('h1,h2,h3,h4,p,dt,dd,li,pre,blockquote,tr')){
  if(used>=10500||paragraphs.length>=30)break;
  if(n.closest('.infobox,nav,header,footer,aside,form,[role=navigation]')||top(n)<begin||top(n)>=end)continue;
  const s=plain(n,2000);
  if(arguments[2] && !firstParagraph && n.tagName==='P' && s)firstParagraph=s;
  if(s&&!paragraphs.includes(s)){paragraphs.push(s);used+=s.length}
}
// Discover only an adjacent page of this document. Raw query values and form
// controls never become model-facing navigation targets.
const links=[];
if(pageNumber && !location.hash && !document.querySelector('base[target]')){
  for(const delta of [1,-1]){
    const dest=pageNumber+delta;
    if(dest<1||dest>99999)continue;
    const query='?page='+dest;
    for(const a of root.ownerDocument.querySelectorAll('a[href]')){
      if(a.href!==loc+query||!shown(a)||a.closest('button,form,[role=button],[role=dialog],[data-private]')||
        (a.target&&a.target!=='_self')||a.hasAttribute('download')||a.hasAttribute('ping')||a.hasAttribute('onclick'))continue;
      const label=(a.getAttribute('aria-label')||a.innerText||a.textContent||'').trim();
      if(!(delta===1?/^(?:next(?: page)?|›|»|→)$/i:/^(?:prev(?:ious)?(?: page)?|‹|«|←)$/i).test(label)&&
        !(label===String(dest)&&a.closest('nav,[role=navigation]')))continue;
      links.push({label:(delta===1?'Next':'Previous')+' page ('+dest+')',href:a.href,node:a});break;
    }
  }
}
for(const a of root.querySelectorAll('a[href]')){
  if(links.length>=90)break;
  if(!shown(a)||a.closest('form,button,[role=button]')||a.target&&a.target!=='_self'||a.hasAttribute('onclick')||
    a.hasAttribute('download')||a.hasAttribute('ping')||a.origin!==location.origin||a.search||
    a.href.length>2048||top(a)<-20||top(a)>innerHeight*2)continue;
  const label=plain(a,120);
  if(label&&!links.some(l=>l.href===a.href))links.push({label,href:a.href,node:a});
}
let search=null;
for(const input of document.querySelectorAll('input[type=search],input[name=search],input[name=q]')){
  const form=input.form;
  if(!form||!shown(input)||input.disabled||input.readOnly||!['search','text'].includes(input.type)||
    !['search','q','query'].includes(input.name)||form.method!=='get'||form.target&&form.target!=='_self'||
    form.action.length>2048||new URL(form.action).origin!==location.origin||form.hasAttribute('onsubmit'))continue;
  const submit=Array.from(form.querySelectorAll('button[type=submit],input[type=submit],button:not([type])')).find(shown);
  if(!submit||submit.disabled||submit.form!==form||submit.hasAttribute('formaction')||submit.hasAttribute('formmethod')||
    submit.hasAttribute('formtarget')||submit.hasAttribute('onclick'))continue;
  if(Array.from(form.elements).some(e=>e!==input&&e!==submit&&!e.disabled&&e.name&&
    (!['family','language','title','go','ns0','uselang'].includes(e.name)||!['hidden','select-one','submit'].includes(e.type))))continue;
  search={url:form.action,input,submit};break;
}
const loading=pending||(arguments[2]===true&&document.readyState!=='complete'&&document.querySelectorAll('table').length===1)||(!search&&!links.length&&paragraphs.length>0&&
  paragraphs.every(p=>/^(?:loading|please wait|starting|one moment)[. …]*$/i.test(p)));
// Optional public-only structured export. Never infer complete records from
// the intentionally truncated model-facing paragraph excerpt above.
const records=()=>{
  if(arguments[2]!==true||!pageNumber||location.hash||loading||document.readyState!=='complete')return;
  const tables=document.querySelectorAll('table');
  if(tables.length!==1||document.querySelector('[aria-busy=true],[role=grid],iframe,[role=progressbar]'))return;
  const table=tables[0];
  if(table.rows.length<2||table.rows.length>50||table.closest(exclude)||
    table.querySelector('tfoot,[rowspan],[colspan],[aria-rowindex],[aria-colindex],'+exclude)||
    table.matches('[aria-rowcount],[aria-colcount],[role=presentation]'))return;
  const visible=n=>{
    if(!shown(n))return false;
    for(let e=n;e;e=e.parentElement){
      const css=getComputedStyle(e);
      if(css.display==='none'||css.visibility!=='visible'||css.opacity==='0'||css.contentVisibility==='hidden')return false;
    }
    return true;
  };
  const rows=[];
  for(const tr of table.rows){
    if(!visible(tr)||!tr.cells.length||tr.cells.length>10||(rows.length&&tr.cells.length!==rows[0].length))return;
    const row=[];
    for(const cell of tr.cells){
      if(cell.tagName!==(rows.length?'TD':'TH')||cell.childElementCount||!visible(cell))return;
      const text=cell.textContent.replace(/\s+/g,' ').trim();
      if(text.length>256)return;
      row.push(text);
    }
    rows.push(row);
  }
  // A hidden, duplicate, disabled, nonnumeric or otherwise unsupported pager
  // is not evidence that this is the last page.
  const candidate=links.find(l=>l.href===loc+'?page='+(pageNumber+1));
  let forward=0;
  for(const node of document.querySelectorAll('a,button,[role=button],[role=link],input[type=submit],input[type=button],link[rel~=next]')){
    const label=(node.getAttribute('aria-label')||node.innerText||node.textContent||'').trim();
    const hint=node.getAttribute('href')||'';
    const numeric=label.match(/^(?:page\s*)?(\d+)$/i);
    const isForward=node.matches('[rel~=next]')||/\b(?:next|load more|show more|last page)\b|[›»→]/i.test(label)||
      (!!numeric && Number(numeric[1])>pageNumber && node.closest('nav,[role=navigation]'))||
      (/[?&](?:page|cursor|offset|after|start)=/i.test(hint) && !links.some(l=>l.node===node&&l.href===loc+'?page='+(pageNumber-1)));
    if(!isForward)continue;
    if(node!==candidate?.node||!visible(node)||node.closest('[aria-disabled=true],[disabled]')||++forward>1)return;
  }
  if(!!candidate!==!!forward)return;
  return {rows,hasNext:!!forward};
};
const table=records();
return {url:loc,title:document.title.slice(0,240),paragraphs,links,loading,retryable,...(firstParagraph?{firstParagraph}:{}),...(table?{table}:{}),...(pageNumber ? {pageNumber} : {}),headings:hd.slice(0,80).map(h=>h.label),
 search,canScroll:scrollY+innerHeight+5<document.documentElement.scrollHeight,toc,section:heading};
`

type Page = z.output<typeof pageSchema>
function pagination(link: { href: string; label: string }, page: Page) {
  if (!page.pageNumber) return
  for (const delta of [1, -1]) {
    const dest = page.pageNumber + delta
    if (dest < 1 || dest > 99999) continue
    if (
      link.href === page.url + '?page=' + dest &&
      link.label === (delta === 1 ? 'Next' : 'Previous') + ' page (' + dest + ')'
    )
      return dest
  }
}
const contentChanged = (before: Page, after: Page) =>
  before.paragraphs.join('\n') !== after.paragraphs.join('\n') ||
  before.headings.join('\n') !== after.headings.join('\n') ||
  (!after.paragraphs.length &&
    before.links.map((l) => l.label).join('\n') !== after.links.map((l) => l.label).join('\n'))

type Reply = { ok?: boolean; value?: unknown; error?: string }
class Transport {
  private pending?: { resolve: (value: unknown) => void; reject: (err: Error) => void }
  private buffer = ''
  private ended = false
  readonly ready: Promise<unknown>
  constructor(private process: ChildProcessWithoutNullStreams) {
    process.on('error', () => this.close()).on('close', () => this.close())
    process.stdin.on('error', () => this.close())
    process.stderr.resume()
    process.stdout.setEncoding('utf8').on('data', (s: string) => {
      if (this.ended) return
      this.buffer += s
      if (this.buffer.length > 1_000_000 || !this.pending) return this.close()
      if (!this.buffer.includes('\n')) return
      try {
        const result: Reply = JSON.parse(this.buffer)
        this.buffer = ''
        if (result.ok === true) this.pending.resolve(result.value)
        else
          this.pending.reject(
            Error(
              failure +
                (result.error === 'element click intercepted'
                  ? ' A page overlay blocked the click.'
                  : result.error === 'stale element reference'
                    ? ' The page changed.'
                    : ''),
            ),
          )
        this.pending = undefined
      } catch {
        this.close()
      }
    })
    this.ready = this.request('NewSession', {
      capabilities: {
        alwaysMatch: {
          acceptInsecureCerts: false,
          pageLoadStrategy: 'eager',
          unhandledPromptBehavior: 'ignore',
          timeouts: { pageLoad: 20000, script: 7000, implicit: 0 },
        },
      },
    })
  }
  get closed() {
    return this.ended
  }
  close() {
    if (this.ended) return
    this.ended = true
    this.pending?.reject(Error(failure))
    this.pending = undefined
    this.process.stdin.end()
    this.process.kill()
  }
  request(method: string, params: object = {}): Promise<unknown> {
    if (this.ended || this.pending) return Promise.reject(Error(failure))
    const timer = setTimeout(() => this.close(), method === 'NewSession' ? 45000 : 30000)
    return new Promise<unknown>((resolve, reject) => {
      this.pending = { resolve, reject }
      this.process.stdin.write(JSON.stringify([method, params]) + '\n')
    }).finally(() => clearTimeout(timer))
  }
}

export class GuestBrowser {
  private transport?: Transport
  private session = ''
  private loginOrigin?: string
  async submitLogin(origin: string, username: string, password: string, guard: () => void) {
    guard()
    if (
      !this.ownerIntervened ||
      this.session !== 'employee' ||
      this.loginOrigin !== origin ||
      !this.transport ||
      this.transport.closed
    )
      throw Error(blocked)
    this.loginOrigin = undefined
    const submitted = await this.transport.request('ExecuteScript', {
      script: privateForm,
      args: [origin, username, password],
      newSandbox: true,
      sandbox: 'default',
      line: 1,
      filename: 'private-input',
    })
    if (submitted !== true) throw Error(blocked)
  }
  private ownerIntervened = false
  private tail: Promise<void> = Promise.resolve()
  private epoch = 0
  private sequence = 0
  private links = new Map<number, { url: string; label: string; element: string }>()
  constructor(
    private docker: string,
    private host: string,
    private name: string,
  ) {
    if (!/^unix:\/\/\/[^\r\n]+$/.test(host) || !/^runorgs-[a-z0-9-]{1,90}$/.test(name))
      throw Error('Choose a local employee computer.')
  }
  close() {
    this.epoch++
    this.links.clear()
    this.transport?.close()
    this.transport = undefined
    this.session = ''
  }
  async drain() {
    this.epoch++
    this.links.clear()
    this.ownerIntervened = true
    await this.tail
  }
  step(
    action: GuestBrowserAction,
    policies: NetworkPolicy[],
    authorize?: () => void,
    signal?: AbortSignal,
    context: GuestBrowserContext = {},
  ): Promise<GuestBrowserView> {
    const epoch = this.epoch
    const parsed = actionSchema.safeParse(action)
    const rules = z.array(networkPolicySchema).min(1).safeParse(policies)
    if (!parsed.success || !rules.success || rules.data.some((p) => p.mode === 'offline'))
      return Promise.reject(Error(blocked))
    const guard = () => {
      if (epoch !== this.epoch || signal?.aborted) throw Error('Browser activity was interrupted.')
      authorize?.()
    }
    const employee = context.session === 'employee'
    if (employee && !authorize)
      return Promise.reject(Error('Owner approval is required to use an employee session.'))
    if (parsed.data.op === 'signIn' && !employee)
      return Promise.reject(Error('Owner sign-in requires an employee session.'))
    const session = employee ? 'employee' : 'public:' + (context.taskId ?? '')
    const run = this.tail.then(() => this.perform(parsed.data, rules.data, guard, session))
    this.tail = run.then(
      () => {},
      () => {},
    )
    return run
  }
  private async perform(
    action: GuestBrowserAction,
    rules: NetworkPolicy[],
    guard: () => void,
    session: string,
  ): Promise<GuestBrowserView> {
    guard()
    this.loginOrigin = undefined
    const target =
      'url' in action ? href(action.url, rules, action.op === 'signIn' ? 'signIn' : 'open') : undefined
    if (session !== this.session) {
      if (!target && !(session === 'employee' && action.op === 'observe')) throw Error(blocked)
      // Retire only a prior task's temporary browser before starting a fresh
      // one. Never close an employee profile or a window touched by the owner.
      if (
        this.session.startsWith('public:') &&
        !this.ownerIntervened &&
        this.transport &&
        !this.transport.closed
      ) {
        await this.transport.request('RetirePublic').catch(() => {})
        guard()
      }
      this.transport?.close()
      this.transport = undefined
      this.session = session
      this.ownerIntervened = false
      this.links.clear()
    }
    const prior = action.op === 'click' ? this.links.get(action.id) : undefined
    this.links.clear()
    if (action.op === 'click' && !prior) throw Error(blocked)
    if (!this.transport || this.transport.closed) {
      const resume = session === 'employee' && action.op === 'observe'
      if (!target && !resume) throw Error('Open an approved website in the employee browser first.')
      this.transport = new Transport(
        spawn(
          this.docker,
          [
            '--host',
            this.host,
            'exec',
            '-i',
            this.name,
            'python3',
            '-I',
            '-u',
            '-c',
            bridge,
            resume ? 'resume' : session === 'employee' ? 'employee' : 'public',
          ],
          {
            stdio: 'pipe',
          },
        ),
      )
    }
    const connection = this.transport
    try {
      await connection.ready
    } catch {
      connection.close()
      throw Error('Firefox could not start or reconnect. Close other Firefox windows and retry.')
    }
    const send = async (method: string, params?: object) => {
      guard()
      const result = await connection.request(method, params)
      guard()
      return result
    }
    const js = (script: string, ...args: unknown[]) =>
      send('ExecuteScript', { script, args, newSandbox: true, sandbox: 'default', line: 1, filename: 'runorgs' })
    const click = (e: ElementRef) => send('ElementClick', { id: ref(e) })
    const actions: string[] = []
    let transition: GuestBrowserView['pagination']
    if (target) {
      await send('Navigate', { url: target.href })
      actions.push('Opened the website')
      if (action.op === 'signIn') this.loginOrigin = target.origin
      if (action.op === 'signIn') return { ...stop('sign-in', target.origin), actions }
    }
    const observe = async (heading = '') => {
      const loc = await js(locationCheck.trim())
      if (typeof loc !== 'string') throw Error(failure)
      if (diagnostics.has(loc)) throw Error(diagnostics.get(loc))
      const reason = challenge.test(loc) ? 'challenge' : login.test(loc) ? 'sign-in' : 'restricted'
      let url: URL
      try {
        url = href(loc, rules, 'read')
      } catch {
        if (loc.startsWith('null') || loc.startsWith('about:')) throw Error(failure)
        return pageSchema.parse({ url: '', handoff: reason })
      }
      const page = pageSchema.safeParse(
        await js(extract, heading, loc, session.startsWith('public:') && !this.ownerIntervened),
      )
      if (!page.success || page.data.url !== loc) throw Error(failure)
      const status = page.data.status ?? 0
      if (status === 401) return pageSchema.parse({ url: '', handoff: 'sign-in' })
      if (status === 429) throw Error('The website is limiting requests. Wait before trying again.')
      if (status >= 400) throw Error('The website returned HTTP ' + status + '. Firefox stopped without retrying.')
      if (page.data.search) {
        try {
          const u = href(page.data.search.url, rules, 'search')
          if (u.origin !== url.origin) page.data.search = null
        } catch {
          page.data.search = null
        }
      }
      return page.data
    }
    // WebDriver's eager load returns before many apps finish rendering. Use
    // bounded, guarded reads that also work for same-document transitions.
    // Never replay a click, search, employee navigation or an HTTP error.
    const ready = async (heading = '', previous?: Page, destination?: number) => {
      let retried = false
      const started = Date.now()
      for (let i = 0; i < 42 && Date.now() - started < 14000; i++) {
        const snapshot = await observe(heading)
        if (snapshot.handoff) return snapshot
        const readable =
          !snapshot.loading &&
          (snapshot.paragraphs.length || snapshot.search || snapshot.headings.length || snapshot.links.length)
        if (
          readable &&
          (!previous || contentChanged(previous, snapshot)) &&
          (!destination || (snapshot.url === previous?.url && snapshot.pageNumber === destination))
        )
          return snapshot
        if (
          i === 20 &&
          !previous &&
          action.op === 'navigate' &&
          target &&
          session.startsWith('public:') &&
          !this.ownerIntervened &&
          snapshot.retryable &&
          snapshot.url === target.href &&
          !readable
        ) {
          await send('Navigate', { url: target.href })
          actions.push('Retried a public page that did not finish loading')
          retried = true
        }
        await delay(250)
      }
      if (previous) throw Error('Firefox could not verify changed page content. The action was not repeated.')
      throw Error(
        'Firefox found no usable content' +
          (retried ? ' after one retry' : '') +
          '. Check for missing scripts or blocked resources.',
      )
    }
    let page = await ready(action.op === 'section' ? action.heading : '')
    if (page.handoff) return { ...stop(page.handoff), actions }
    if (action.op === 'search') {
      const field = page.search
      if (
        !field ||
        opaque.test(action.query) ||
        /(?:password|passcode|api key|bearer|secret|verification code)/i.test(action.query)
      )
        throw Error('No approved website search box is available for this query.')
      const id = ref(field.input)
      await click(field.input)
      actions.push('Clicked the search field')
      await send('ElementClear', { id })
      await send('ElementSendKeys', { id, text: action.query })
      actions.push('Typed the search terms')
      await delay(240)
      const fresh = await observe()
      if (fresh.handoff) return { ...stop(fresh.handoff), actions }
      if (
        !fresh.search ||
        ref(fresh.search.input) !== id ||
        fresh.search.url !== field.url ||
        ref(fresh.search.submit) !== ref(field.submit)
      )
        throw Error('The website changed before searching.')
      await send('ElementSendKeys', { id, text: '\uE007' })
      actions.push('Pressed Enter to search')
      page = await ready('', fresh)
    } else if (action.op === 'scroll') {
      const changed = await js(
        'const y=scrollY;window.scrollBy({top:arguments[0]*innerHeight*.8,behavior:"instant"});return scrollY!==y;',
        action.direction === 'down' ? 1 : -1,
      )
      actions.push(changed ? 'Scrolled ' + action.direction : 'Reached the page boundary')
      page = await observe()
    } else if (action.op === 'click') {
      const item = page.links.find(
        (link) => link.href === prior?.url && link.label === prior.label && ref(link.node) === prior.element,
      )
      if (!item) throw Error('The page changed. Read it again before choosing a link.')
      const destination = pagination(item, page)
      if (!destination && href(item.href, rules, 'link').origin !== href(page.url, rules, 'read').origin)
        throw Error(blocked)
      const from = page.pageNumber
      await click(item.node)
      page = await ready('', page, destination)
      if (from && destination && !page.handoff && session.startsWith('public:'))
        transition = { from, to: destination }
      if (!page.handoff) actions.push(destination ? 'Opened page ' + destination : 'Clicked an article link')
    } else if (action.op === 'section') {
      if (!page.section) throw Error('Choose a section shown in the article headings.')
      if (page.toc) {
        await click(page.toc)
        actions.push('Clicked the contents link')
        await delay(350)
      }
      if (
        !page.toc ||
        !(await js('const y=arguments[0].getBoundingClientRect().top;return y>=0&&y<innerHeight;', page.section))
      ) {
        await js('arguments[0].scrollIntoView({behavior:"instant",block:"start"});', page.section)
        actions.push('Scrolled to the section')
      }
      page = await observe(action.heading)
      if (!page.section && !page.handoff) throw Error('The section changed. Read the article again.')
    }
    guard()
    if (page.handoff) return { ...stop(page.handoff), actions }
    const url = href(page.url, rules, 'read')
    const links: GuestBrowserView['links'] = []
    let next: number | undefined
    for (const link of page.links) {
      if (badAction.test(link.label) || login.test(link.label) || opaque.test(link.label)) continue
      try {
        if (!pagination(link, page) && href(link.href, rules, 'link').origin !== url.origin) continue
      } catch {
        continue
      }
      const id = ++this.sequence
      if (page.pageNumber && pagination(link, page) === page.pageNumber + 1) next = id
      this.links.set(id, { url: link.href, label: link.label, element: ref(link.node) })
      links.push({ id, label: sanitize(link.label) })
      if (links.length >= 40) break
    }
    actions.push('Read the visible page')
    return {
      url: url.href,
      ...(transition ? { pagination: transition } : {}),
      ...(session.startsWith('public:') &&
      !this.ownerIntervened &&
      page.table &&
      page.pageNumber &&
      !page.loading &&
      page.table.hasNext === !!next
        ? { table: { rows: page.table.rows, page: page.pageNumber, ...(next ? { next } : {}) } }
        : {}),
      title: sanitize(page.title ?? ''),
      ...(session.startsWith('public:') && !this.ownerIntervened && page.firstParagraph
        ? { firstParagraph: sanitize(page.firstParagraph) }
        : {}),
      text: page.paragraphs.map(sanitize).join('\n').slice(0, 10500),
      links,
      headings: page.headings.map(sanitize),
      canSearch: !!page.search,
      canScroll: page.canScroll,
      actions,
    }
  }
}
