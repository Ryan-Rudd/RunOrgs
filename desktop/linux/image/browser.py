"""Separate public, private owner and single-site delegated Firefox profiles.

Owner input and private profiles never use Marionette. Delegated reads have
their own host-scoped network relay and a single-document request filter.
"""
import ipaddress
import json
import os
from pathlib import Path
import re
import signal
import socket
import stat
import subprocess as sp
import tempfile
import threading
import time
from urllib.parse import unquote, urlsplit

runtime = Path(os.environ['XDG_RUNTIME_DIR'])
fixture_address = 'http://127.0.0.1:8765/'
fixture_enabled = os.environ.get('RUNORGS_FIXTURE') == '1'


def firefox_pids():
    result = []
    for path in Path('/proc').glob('[0-9]*/exe'):
        try:
            if Path(os.readlink(path)).name in ('firefox', 'firefox-esr'):
                result.append(int(path.parent.name))
        except OSError:
            continue
    return result


def close_browsers():
    # Ask the parent browser windows to close before terminating helpers.
    windows = sp.run(['wmctrl', '-lx'], input=b'', capture_output=True, timeout=1)
    for line in windows.stdout.decode('utf-8', 'ignore').splitlines():
        fields = line.split(maxsplit=4)
        if len(fields) >= 3 and 'firefox' in fields[2].lower() and re.fullmatch('0x[0-9A-Fa-f]+', fields[0]):
            sp.run(['wmctrl', '-ic', fields[0]], input=b'', capture_output=True, timeout=1)
    for _ in range(45):
        if not firefox_pids():
            return
        time.sleep(.1)
    for pid in firefox_pids():
        try:
            os.kill(pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    for _ in range(30):
        if not firefox_pids():
            return
        time.sleep(.1)
    raise RuntimeError()


def configure(profile, private, account=False):
    interactive = not private and not account and profile.name == '.runorgs-website-interactive'
    loopback = (private or account or interactive) and fixture_enabled
    profile.mkdir(mode=0o700, exist_ok=True)
    info = profile.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid():
        raise ValueError()
    opts = {
        'network.proxy.type':1,
        'network.proxy.http':'127.0.0.1', 'network.proxy.http_port':7888,
        'network.proxy.ssl':'127.0.0.1', 'network.proxy.ssl_port':7888,
        'network.proxy.no_proxies_on':'127.0.0.1' if loopback else '',
        'network.proxy.allow_hijacking_localhost':not loopback,
        'network.proxy.failover_direct':False,
        'network.proxy.share_proxy_settings':False,
        'network.trr.mode':5, 'network.dns.disablePrefetch':True,
        'network.prefetch-next':False, 'network.http.speculative-parallel-limit':0,
        'network.http.http3.enable':False,
        'dom.security.https_first':True,
        'media.peerconnection.enabled':False,
        'network.captive-portal-service.enabled':False,
        'network.connectivity-service.enabled':False,
        'browser.aboutwelcome.enabled':False,
        'browser.shell.checkDefaultBrowser':False, 'browser.startup.page':0,
        'browser.startup.homepage':'about:blank', 'browser.newtabpage.enabled':False,
        'browser.startup.homepage_override.mstone':'ignore',
        'browser.sessionstore.resume_from_crash':False,
        'browser.sessionstore.resume_session_once':False,
        'browser.tabs.warnOnClose':False, 'browser.warnOnQuitShortcut':False,
        'signon.rememberSignons':False, 'signon.autofillForms':False,
        'extensions.formautofill.addresses.enabled':False,
        'extensions.formautofill.creditCards.enabled':False,
        'browser.formfill.enable':False, 'browser.search.suggest.enabled':False,
        'browser.urlbar.suggest.searches':False, 'browser.urlbar.suggest.quicksuggest.sponsored':False,
        'browser.translations.automaticallyPopup':False,
        'browser.disableResetPrompt':True, 'identity.fxaccounts.enabled':False,
        'datareporting.policy.dataSubmissionPolicyBypassNotification':True,
        'datareporting.healthreport.uploadEnabled':False, 'toolkit.telemetry.enabled':False,
        'dom.webnotifications.enabled':False, 'dom.disable_open_during_load':True,
        'permissions.default.camera':2, 'permissions.default.microphone':2, 'permissions.default.geo':2,
        'dom.ipc.processCount':3, 'dom.ipc.processCount.webIsolated':2,
        'browser.download.useDownloadDir':False,
        'devtools.debugger.remote-enabled':False,
        'marionette.enabled':not private,
    }
    if not private:
        opts['marionette.port'] = 2828
    if private or interactive:
        # Firefox can persist preferences from the previous user.js in
        # prefs.js. Explicitly reset the restrictions that prevent an owner
        # reauthenticating after a single-document read. Password saving,
        # prefetch, telemetry and ambient permissions stay disabled.
        opts.update({
            'javascript.enabled':True, 'dom.serviceWorkers.enabled':True,
            'network.http.redirection-limit':20, 'network.http.sendRefererHeader':2,
            'network.http.use-cache':True, 'browser.cache.memory.enable':True,
            'browser.cache.disk.enable':False, 'network.predictor.enabled':False,
            'browser.chrome.site_icons':True, 'browser.chrome.favicons':True,
            'browser.display.use_document_fonts':1, 'accessibility.blockautorefresh':False,
            'permissions.default.image':1, 'permissions.default.stylesheet':1,
            'permissions.default.subdocument':1, 'permissions.default.object':1,
            'permissions.default.script':1, 'permissions.default.media':1,
            'permissions.default.font':1, 'pdfjs.disabled':False,
        })
    if interactive:
        opts.update({
            'network.http.redirection-limit':0, 'network.http.use-cache':False,
            'dom.serviceWorkers.enabled':False, 'dom.push.enabled':False,
            'browser.cache.memory.enable':False, 'accessibility.blockautorefresh':True,
            'permissions.default.subdocument':2, 'permissions.default.object':2,
            'permissions.default.media':2, 'pdfjs.disabled':True,
        })
    if account:
        opts.update({
            'javascript.enabled':False, 'dom.serviceWorkers.enabled':False,
            'dom.push.enabled':False, 'network.http.redirection-limit':0,
            'network.http.sendRefererHeader':0, 'network.http.use-cache':False,
            'browser.cache.disk.enable':False, 'browser.cache.memory.enable':False,
            'network.dns.disablePrefetchFromHTTPS':True, 'network.predictor.enabled':False,
            'browser.chrome.site_icons':False, 'browser.chrome.favicons':False,
            'browser.display.use_document_fonts':0, 'accessibility.blockautorefresh':True,
            'permissions.default.image':2, 'permissions.default.stylesheet':2,
            'permissions.default.subdocument':2, 'permissions.default.object':2,
            'permissions.default.script':2, 'permissions.default.media':2,
            'permissions.default.font':2, 'plugin.default.state':0, 'pdfjs.disabled':True,
        })
    fd, path = tempfile.mkstemp(dir=profile)
    with os.fdopen(fd, 'w') as file:
        for name, value in opts.items():
            file.write('user_pref('+json.dumps(name)+', '+json.dumps(value)+');\n')
    os.replace(path, profile / 'user.js')


def launch(profile, private, address, account=False):
    configure(profile, private, account)
    args = ['/usr/bin/firefox-esr', '--no-remote', '--profile', str(profile)]
    if not private:
        args.append('--marionette')
    if account:
        args.append('--headless')
    return sp.Popen([*args, address], stdin=sp.DEVNULL, stdout=sp.DEVNULL,
                    stderr=sp.DEVNULL, start_new_session=True)


class Driver:
    def __init__(self, profile, account=False):
        self.proc = launch(profile, False, 'about:blank', account)
        for _ in range(200):
            try:
                self.sock = socket.create_connection(('127.0.0.1',2828), timeout=23)
                break
            except OSError:
                if self.proc.poll() is not None:
                    raise
                time.sleep(.08)
        else:
            raise TimeoutError()
        self.reader = self.sock.makefile('rb')
        self.seq = 0
        if self.receive().get('marionetteProtocol') != 3:
            raise ValueError()
        result = self.send('NewSession', {'capabilities':{'alwaysMatch':{
            'acceptInsecureCerts':False, 'pageLoadStrategy':'eager',
            'unhandledPromptBehavior':'ignore',
            'timeouts':{'pageLoad':20000,'script':7000,'implicit':0}
        }}})
        if result.get('capabilities',{}).get('moz:profile') != str(profile):
            raise ValueError()

    def receive(self):
        size = bytearray()
        while len(size) < 8:
            c = self.reader.read(1)
            if c == b':':
                break
            if not c.isdigit():
                raise ValueError()
            size.extend(c)
        else:
            raise ValueError()
        length = int(size)
        if not 0 < length <= 3_000_000:
            raise ValueError()
        return json.loads(self.reader.read(length))

    def send(self, method, args):
        self.seq += 1
        name = method if method == 'Addon:Install' else 'WebDriver:'+method
        packet = json.dumps([0,self.seq,name,args]).encode()
        self.sock.sendall(str(len(packet)).encode()+b':'+packet)
        kind, seq, error, value = self.receive()
        if kind != 1 or self.seq != seq or error:
            raise RuntimeError()
        return value


class Public(Driver):
    def __init__(self):
        super().__init__(Path(tempfile.mkdtemp(dir=runtime, prefix='public-')))

    def focus(self):
        from bridge import focus
        if not focus('firefox'):
            raise RuntimeError()

    def navigate(self, url):
        self.focus()
        self.send('Navigate', {'url': url})
        time.sleep(.5)

    def read(self):
        # Fixed script in an isolated content sandbox. Only rendered public text
        # and bounded same-site links return. Never enumerate user input values.
        result = self.send('ExecuteScript', {
            'script':EXTRACT, 'args':[], 'newSandbox':True, 'sandbox':'default',
            'line':1,'filename':'runorgs'
        })['value']
        if result.get('sensitive') is not False:
            return {'url':'','title':'','text':'','links':[],'sensitive':True}
        if not valid_url(result['url']):
            raise ValueError()
        return result


EXTRACT = r"""
const u = new URL(location.href);
const blocked = {sensitive:true};
const risky = /(?:^|[./:#_-])(?:login|log-in|signin|sign-in|oauth2?|auth|password|verification|verify|captcha|checkout|payment|reset|sessions?|token)(?:$|[./:#_-])/i;
if (u.protocol !== 'https:' || u.search || u.password || u.username || risky.test(u.href) ||
    document.querySelector('input[type=password],input[autocomplete="one-time-code"],input[autocomplete^="cc-"],iframe[src*="captcha"]')) return blocked;
const root = document.querySelector('main, [role=main], article') || document.body;
if (!root) return blocked;
let target = null;
try {if (u.hash) target = document.getElementById(decodeURIComponent(u.hash.slice(1)))} catch {}
let area = root;
if (target) {
  const section = target.closest('section');
  if (section && section.innerText.trim().length > 40) area = section;
  // Expand searchable article sections as Find in Page would. Do not
  // click arbitrary page controls, inspect form inputs or reveal hidden forms.
  for (const row of Array.from(area.querySelectorAll('[hidden="until-found"]')).slice(0,32)) {
    if (!row.closest('form') && !row.querySelector('input,form,textarea,iframe,select')) {
      row.removeAttribute('hidden');
    }
  }
  target.scrollIntoView({block:'start'});
}
const links = [], seen = new Set();
// Include real section targets when the table of contents is outside main,
// collapsed by responsive CSS or drawn only after a menu opens.
for (const h of area.querySelectorAll('h1,h2,h3,h4')) {
  if (links.length >= 40) break;
  const anchor = h.id || h.querySelector('[id]')?.id;
  const text = h.innerText.replace(/\s*\[edit\]\s*$/i,'').trim().replace(/\s+/g,' ').slice(0,140);
  if (!anchor || !text || !h.getClientRects().length) continue;
  const v = new URL(u.href);
  v.hash = anchor;
  if (v.href.length > 2048 || risky.test(v.href) || seen.has(v.href)) continue;
  links.push({url:v.href,text});
  seen.add(v.href);
}
for (const a of area.querySelectorAll('a[href]')) {
  if (links.length >= 90) break;
  try {
    const v = new URL(a.href);
    if (v.origin !== u.origin || v.search || v.username || v.password || v.href.length > 2048 ||
        risky.test(v.href) || seen.has(v.href) || !a.getClientRects().length) continue;
    const text = a.innerText.trim().replace(/\s+/g,' ').slice(0,140);
    if (!text) continue;
    links.push({url:v.href,text});
    seen.add(v.href);
  } catch {}
}
let text = area.innerText.trim();
if (target && area === root && target.innerText) {
  const i = text.indexOf(target.innerText);
  if (i >= 0) text = text.slice(i);
}
// Firefox renders a nested list as "year\nfirst event". Preserve the
// year with its first child when selecting a short excerpt downstream.
for (const child of Array.from(area.querySelectorAll('li > ul, li > ol')).slice(0,300)) {
  const line = child.parentElement.innerText.match(/^([12]\d{3})\n([^\n]+)/u);
  if (line) text = text.replace(line[0], () => line[1]+' – '+line[2]);
}
if (/^(?:sign in|log in|verify you are human|just a moment|access denied)\b/i.test(text)) return blocked;
return {url:u.href,title:document.title.slice(0,180),text:text.slice(0,42000),links,sensitive:false};
"""


def valid_url(url):
    if not isinstance(url, str) or not re.fullmatch(r'https://[^\\\x00-\x20\x7f]{1,2040}', url):
        return False
    u = urlsplit(url)
    return bool(u.hostname and '.' in u.hostname and not u.port and not u.username and not u.password and not u.query)


# This filter runs in Firefox's temporary extension process, before the first
# navigation. It does not request cookie, header, content script or tab access.
# Only the trusted host's exact owner-approved URL becomes a JSON string.
FILTER = r"""
const all = {urls:['<all_urls>']};
let granted = null;
browser.webRequest.onBeforeRequest.addListener(r => {
  if (granted !== null || r.type !== 'main_frame' || r.url !== allowed ||
      r.method !== 'GET' || r.frameId !== 0 || r.tabId < 0) return {cancel:true};
  granted = r.requestId;
  return {};
}, all, ['blocking']);
browser.webRequest.onHeadersReceived.addListener(r => {
  if (r.requestId !== granted || r.type !== 'main_frame' || r.url !== allowed ||
      r.statusCode !== 200) return {cancel:true};
  return {};
}, all, ['blocking']);
browser.tabs.update({url:browser.runtime.getURL('ready.html')});
"""
SENSITIVE = re.compile(
    r"(?:\b(?:sign[ -]?in|log[ -]?in|password|passcode|passphrase|captcha|otp|"
    r"pay(?:ment)? information|access denied|secret|recovery codes?|security code|"
    r"verify your|verify you are|api[ _-]?key|access[ _-]?token|authorization|bearer|"
    r"private key|credit card|card number|social security|routing number|account number|"
    r"authentication code|two.factor|verification code|one.time code|key fingerprint|"
    r"password reset|session id|refresh.token|token|client secret)\b|"
    r"\b\d{6,8}\b|\b(?:[0-9][ -]?){13,19}\b|sk-[\w-]{16,}|https?://\S*[?@]|"
    r"[\u202a-\u202e\u2066-\u2069]|\b[\w=-]{36,}\b)", re.I)


def website_origin(url):
    if not valid_url(url) or '?' in url or '#' in url:
        raise ValueError()
    parts = urlsplit(url)
    if (parts.netloc != parts.hostname or len(parts.hostname) > 253
            or not all(re.fullmatch('[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?', part)
                       for part in parts.hostname.split('.'))):
        raise ValueError()
    try:
        ipaddress.ip_address(parts.hostname)
    except ValueError:
        pass
    else:
        raise ValueError()
    path = unquote(parts.path)
    if (not path.startswith('/') or re.search(r'[\x00-\x20\x7f\\?;&=@#%]', path)
            or re.search(r'(?:^|/)\.{1,2}(?:/|$)', path)
            or re.search(r'(?:^|[/._-])(?:log-?(?:in|out)|sign-?(?:in|up|out)|oauth2?|auth|'
                         r'password|reset|token|delete|cancel|unsubscribe|checkout|pay|confirm|verify)'
                         r'(?:$|[/._-])', path, re.I)):
        raise ValueError()
    return 'https://'+parts.hostname


def dedicated_profile(url, connect, interactive=False):
    origin = website_origin(url)
    # Never upgrade a read-only sign-in in place, even on the same origin.
    name = '.runorgs-website-interactive' if interactive else '.runorgs-website'
    profile = Path.home()/name
    marker = Path.home()/(name+'-origin')
    if connect and not profile.exists() and not marker.exists():
        # Fail closed if a different controller creates the file first.
        fd = os.open(marker, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, 'w', encoding='ascii') as file:
            file.write(origin)
            file.flush()
            os.fsync(fd)
    fd = os.open(marker, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'r', encoding='ascii') as file:
        info = os.fstat(fd)
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_nlink != 1
                or file.read(300) != origin):
            raise ValueError()
    if not connect and not profile.is_dir():
        raise ValueError()
    return profile


def account_result(url, title, text):
    if (not text.strip() or len(text) > 42000 or len(title) > 300
            or SENSITIVE.search(title + '\n' + text)
            or re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', title + text)):
        return {'sensitive':True}
    return {'url':url,'title':title,'text':text.strip(),'links':[]}


def one_page(profile, url, address):
    directory = Path(tempfile.mkdtemp(dir=runtime, prefix='filter-'))
    extension = 'single-document@runorgs.invalid'
    (directory/'manifest.json').write_text(json.dumps({
        'manifest_version':2,'name':'RunOrgs single document','version':'1.0',
        'browser_specific_settings':{'gecko':{'id':extension}},
        'permissions':['<all_urls>','webRequest','webRequestBlocking'],
        'background':{'scripts':['filter.js']},
    }))
    (directory/'filter.js').write_text('const allowed = '+json.dumps(address)+';\n'+FILTER)
    (directory/'ready.html').write_text('<title>RunOrgs filter ready</title>')
    reader = Driver(profile, account=True)
    try:
        def get(cmd):
            return reader.send(cmd, {})['value']
        def find(selector):
            return reader.send('FindElements', {'using':'css selector','value':selector})
        installed = reader.send('Addon:Install',{'path':str(directory),'temporary':True})
        if installed.get('value') != extension:
            raise ValueError()
        for _ in range(50):
            if get('GetCurrentURL').startswith('moz-extension://') and get('GetTitle')=='RunOrgs filter ready':
                break
            time.sleep(.08)
        else:
            raise RuntimeError()
        reader.send('Navigate', {'url':address})
        # No script evaluation, HTML, screenshots, headers, cookies or form
        # contents. Withheld pages require a fresh owner review.
        if (get('GetCurrentURL') != address or find(
                'form,input,textarea,select,[contenteditable],iframe,frame,object,embed,'
                'meta[http-equiv="refresh" i],#errorPageContainer,#errorShortDesc')):
            return {'sensitive':True}
        roots = find('main') or find('body')
        if len(roots) != 1:
            return {'sensitive':True}
        element = roots[0]['element-6066-11e4-a52e-4f735466cecf']
        text = reader.send('GetElementText', {'id':element})['value']
        title = get('GetTitle')
        if get('GetCurrentURL') != address:
            return {'sensitive':True}
        return account_result(url,title,text)
    finally:
        reader.reader.close()
        reader.sock.close()
        reader.proc.terminate()
        reader.proc.wait(timeout=6)


class Browser:
    def __init__(self):
        self.public = None
        self.owner = None
        self.fixture = None
        self.site = None
        self.lock = runtime / 'owner'
        self.delegated = runtime / 'website'

    def website(self, req):
        connect = req['op'] == 'connect'
        url = req['url']
        try:
            if self.lock.exists() or self.public or self.owner or firefox_pids():
                raise ValueError()
            self.delegated.touch(exist_ok=False)
            interactive = connect and req.get('interactive') is True
            profile = dedicated_profile(url, connect, interactive)
            address = url
            if fixture_enabled and (url == 'https://studio.example/' or
                                    interactive and url == 'https://studio.example/workspace'):
                address = fixture_address + urlsplit(url).path[1:]
                self.fixture = fixture_server()
            if not connect:
                return one_page(profile, url, address)
            from bridge import focus
            self.owner = launch(profile, True, address)
            if not focus('firefox', 15):
                raise RuntimeError()
            time.sleep(.6)
            return True
        except Exception:
            if connect:
                raise
            return {'sensitive':True}
        finally:
            if not connect and self.delegated.exists() and self.owner is None:
                close_browsers()

    def handle(self, req):
        op = req['op']
        if op == 'hide':
            self.lock.touch()
            close_browsers()
            self.site = self.owner = self.public = None
            return True
        if op == 'siteOpen':
            if self.lock.exists() or self.public or self.owner or firefox_pids():
                raise ValueError()
            self.delegated.touch(exist_ok=False)
            # Account runs intentionally have no control channel. Keep the
            # desktop alive during review while this browser pipe is attached.
            from bridge import keep_alive
            threading.Thread(target=keep_alive, daemon=True).start()
            from interact import Interactive
            url = address = req['url']
            profile = dedicated_profile(url, False, interactive=True)
            if fixture_enabled and url == 'https://studio.example/workspace':
                address = fixture_address + 'workspace'
                self.fixture = fixture_server()
            self.site = Interactive(profile, url, address, req.get('assets',''))
            return self.site.observe()
        if self.site and op in ('siteAct','siteObserve'):
            return self.site.act(req) if op == 'siteAct' else self.site.observe()
        if self.delegated.exists():
            if op == 'accountRead':
                return {'sensitive':True}
            raise ValueError()
        if op in ('connect','accountRead'):
            return self.website(req)
        if op == 'show':
            url = req.get('url') or 'about:blank'
            if url == fixture_address and fixture_enabled:
                if self.fixture is None:
                    self.fixture = fixture_server()
            elif url != 'about:blank' and not valid_url(url):
                raise ValueError()
            from bridge import focus
            if self.owner is not None and self.owner.poll() is None and focus('firefox', .1):
                return True
            self.lock.touch()
            close_browsers()
            self.public = None
            self.owner = launch(Path.home()/'.runorgs-private', True, url)
            if not focus('firefox', 15):
                raise RuntimeError()
            time.sleep(.6)
            return True
        if self.lock.exists() or op not in ('browse','read'):
            raise ValueError()
        if op == 'browse':
            url = req['url']
            if not valid_url(url):
                raise ValueError()
            if self.public is None or self.public.proc.poll() is not None:
                close_browsers()
                self.public = Public()
            self.public.navigate(url)
        if self.public is None:
            raise ValueError()
        return self.public.read()


def fixture_server():
    # Only a trusted test controller can set this process environment. Test
    # accepts a fixed synthetic pair and keeps no request information.
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    if not fixture_enabled:
        raise RuntimeError()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_GET(self):
            self.page('studio_sample=ok' in self.headers.get('Cookie',''))

        def do_POST(self):
            size = int(self.headers.get('Content-Length', '0'))
            if self.path == '/workspace/save':
                from interact import save_fixture
                if ('studio_sample=ok' not in self.headers.get('Cookie','') or
                        not 0 < size <= 4096 or not save_fixture(self.rfile.read(size))):
                    self.send_error(400)
                    return
                self.send_response(204)
                self.end_headers()
                return
            ok = 0 < size < 100 and self.rfile.read(size) == b'name=studio&pass=practice'
            self.page(ok)

        def page(self, ok):
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control','no-store')
            workspace = ok and self.path == '/workspace'
            policy = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'"
            self.send_header('Content-Security-Policy', policy + ("; script-src 'nonce-UXR1ZGlv'; connect-src 'self'" if workspace else ''))
            if ok:
                self.send_header('Set-Cookie','studio_sample=ok; Max-Age=86400; Path=/; HttpOnly; SameSite=Strict')
            self.end_headers()
            content = """<!doctype html><title>Local studio test</title>
<style>body{font:22px sans-serif;background:#f7f7f4;color:#191a18;text-align:center;margin:10% auto}
form,input,button{font:inherit;display:block;margin:16px auto;padding:8px}
h1{font-size:34px}h1:before{content:"";display:block;margin:0 auto 20px;width:110px;height:110px;border-radius:10px;background:#c34713}
.ok{color:#207147}.ok:before{background:#207147}</style><p>Local example</p>"""
            if workspace:
                from interact import fixture_page
                self.wfile.write((content + fixture_page()).encode())
                return
            content += ("""<h1 class="ok">Signed in</h1><p>Welcome, Studio.</p>
<p style="position:fixed;left:160px;bottom:70px;width:960px;line-height:80px;margin:0">The studio opens on Tuesday.</p>""" if ok else
                        '<h1>Sign in</h1><form method=post><input name=name placeholder=Username autofocus>'
                        '<input name=pass placeholder=Password type=password><button>Sign in</button></form>')
            self.wfile.write(content.encode())

    server = ThreadingHTTPServer(('127.0.0.1',8765),Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    return server
