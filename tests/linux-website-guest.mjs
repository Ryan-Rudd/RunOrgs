// Opt-in integration check. Include the current guest sources via stdin, even
// while an image rebuild is pending. The test never connects a real website
// or mounts a host directory. The entire home dies with the container.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFile} from 'node:fs/promises'

const image = process.env.RUNORGS_TEST_WEBSITE_IMAGE || 'runorgs-desktop:1'
assert.match(image,/^(?:[a-f0-9]{12,64}|runorgs-desktop:1)$/)
const files = await Promise.all(['bridge.py','browser.py','interact.py','session.py'].map(async name =>
  [name,await readFile(new URL('../desktop/linux/image/'+name,import.meta.url),'utf8')]))
const source = files.map(([name,code])=>'open('+JSON.stringify(name)+',"w").write('+JSON.stringify(code)+')').join('\n')
const test = String.raw`
import http.server
import subprocess
import tempfile
import time
from pathlib import Path

import browser, bridge, interact

subprocess.Popen(['python3','-Bu','session.py'],stdin=subprocess.DEVNULL)
for _ in range(160):
    if bridge.ready.exists():
        break
    time.sleep(.08)
assert bridge.ready.exists(), 'X11 did not start'
url = 'https://studio.example/workspace'
report = 'https://studio.example/'
original = interact.fixture_page

def guest():
    # Isolate process locks while exercising multiple sequential Firefox
    # launches against the same disposable home in one offline test.
    browser.runtime = Path(tempfile.mkdtemp())
    return browser.Browser()

def close(g):
    g.handle({'op':'hide'})
    if g.fixture:
        g.fixture.shutdown()
        g.fixture.server_close()

def connect(address, interactive):
    g = guest()
    assert g.handle({'op':'connect','url':address,'interactive':interactive})
    time.sleep(.8)
    bridge.input_events([{'type':'text','text':'studio'}, {'type':'key','key':'Tab'},
                         {'type':'text','text':'practice'}, {'type':'key','key':'Enter'}])
    time.sleep(1)
    close(g)

def refuse(call):
    try:
        call()
    except (FileNotFoundError,FileExistsError,ValueError):
        return
    raise AssertionError('Unexpectedly accepted an out-of-scope operation')

def open_site():
    g = guest()
    view = g.handle({'op':'siteOpen','url':url})
    assert view['url']==url and 'Drafts' in view['text']
    return g, view

def control(view,label):
    return next(c for c in view['controls'] if c['label']==label)

def step(g,view,label,text=None,automatic=False):
    assert view == g.handle({'op':'siteObserve'})
    target = control(view,label)
    request = {'op':'siteAct','snapshot':view['snapshot'],'controlId':target['id'],
               'text':text,'automatic':automatic}
    result = g.handle(request)
    assert result['snapshot'] != view['snapshot']
    refuse(lambda:g.handle(request))
    return result

# A read-only session gets just the approved report. The fixture tries to
# load an image, CSS, prefetch, redirect and POST, none of which should arrive.
connect(report,False)
standard = http.server.ThreadingHTTPServer
seen = []
class Report:
    def do_GET(self):
        seen.append(('GET',self.path))
        assert 'studio_sample=ok' in self.headers.get('Cookie','')
        self.send_response(200)
        self.send_header('Content-Type','text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(b'''<!doctype html><title>Report</title>
<main>Approved report.</main><img src="/tracker">
<link rel=stylesheet href="/tracker.css"><link rel=prefetch href="/next">
<script>fetch('/workspace/save',{method:'POST',body:'sample'});location.href='/other';</script>''')
    def do_POST(self):
        seen.append(('POST',self.path))
        self.send_error(400)

def local(bind,handler):
    class Test(Report,handler): pass
    return standard(bind,Test)

http.server.ThreadingHTTPServer = local
g = guest()
read = {'op':'accountRead','url':report}
assert g.handle(read)['text']=='Approved report.'
assert g.handle(read)=={'sensitive':True}
refuse(lambda:g.handle({'op':'siteOpen','url':url}))
refuse(lambda:browser.dedicated_profile(url,False,True))
close(g)
assert seen==[('GET','/')], seen
http.server.ThreadingHTTPServer = standard
print('PASS read-only report limited to one GET, interactive sign-in required')

# Exercise the real sign-in fields with a separate persistent Firefox profile.
connect(url,True)
mutations = []
def watch(bind, handler):
    class Logged(handler):
        # Count methods only in this synthetic signed-in test. Never inspect
        # request bodies or headers in the observer.
        def do_POST(self):
            mutations.append('POST')
            super().do_POST()
        def do_PUT(self):
            mutations.append('PUT')
            self.send_error(405)
        def do_PATCH(self):
            mutations.append('PATCH')
            self.send_error(405)
    return standard(bind, Logged)
http.server.ThreadingHTTPServer = watch
g, view = open_site()
for label,value in [('New draft',None),('Title','First'),('Title','Budget'),
                    ('Message','Check the scope.'),('Priority','Urgent'),
                    ('Include summary',None),('Save draft',None)]:
    old = view
    if label == 'Save draft':
        # The same real button cannot write when used automatically.
        old = step(g,old,label,value,automatic=True)
        assert 'Could not save' in old['text'] and mutations==[]
    view = step(g,old,label,value,automatic=label!='Save draft')
    assert (view['form']==old['form']) == (label in ('Title','Message','Priority'))
assert 'Draft saved' in view['text'] and mutations==['POST']
close(g)
g, view = open_site()
assert 'Budget · Check the scope. · Urgent · Summary included' in view['text']
close(g)
print('PASS authenticated JavaScript draft, select, checkbox, revocable form and saved result after restart')

# The additional fixture cases live only in this test harness. All interaction
# commands still go through the same siteOpen / siteObserve / siteAct guest.
def exercise():
    return original()+'''<form action="/workspace/form" method="post"><button>Send</button></form>
<a target="_blank" href="/new">New window</a><a href="https://example.com/">Different host</a>
<a href="/file" download>Save file</a><a href="/workspace">Visit page</a>
<a href="/private/project">Personal area</a><a href="/workspace/abc123def456abc123def456">Opaque path</a>
<a href="/secret?pin=value">Private URL</a><input hidden placeholder="Hidden control">
<button disabled>Unavailable</button><div role="tab" aria-selected="false">Plans</div>
<div role="menuitem">Settings</div>
<button id="dashboard">Dashboard</button>
<div contenteditable="true" role="textbox" aria-label="Description">Previous private description</div>
<label>Count<input type=number min=1 max=15 step=0.5></label>
<label><input type=radio name=day value=day1 checked>Monday</label>
<label><input type=radio name=day value=day2>Tuesday</label>
<script nonce="UXR1ZGlv">
$('[role=tab]').onclick=()=>{$('[role=tab]').setAttribute('aria-selected','true')};
$('[role=menuitem]').onclick=()=>{$('#result').textContent='Menu displayed'};
$('input').addEventListener('input',()=>{$('textarea').value='Unexpected second change';});
$('textarea').addEventListener('input',()=>{$('textarea').value=$('textarea').value.slice(0,3);});
const data=JSON.stringify({title:'Unexpected',message:'Unapproved',priority:'Normal',summary:false});
const fire=()=>Promise.all(['POST','PUT','PATCH'].map(method=>
  fetch('/workspace/save',{method,body:data}).then(()=>1,()=>0)));
$('#dashboard').onclick=()=>fire().then(sent=>{
  $('#result').textContent=sent.every(x=>!x)?'Navigation only':'Write leaked';
});
$('[type=number]').addEventListener('input',fire);
fetch('/workspace/save',{method:'POST',body:data})
  .then(()=>{$('#result').textContent='Unexpected write'})
  .catch(()=>{$('#result').textContent='Blocked'});
$('form').submit();
$('[target]').click();
window.open('/popup');
</script>'''

interact.fixture_page = exercise
path = Path.home()/'.studio-example'
saved = path.read_bytes()
g, view = open_site()
assert 'Blocked' in view['text'] and path.read_bytes()==saved
assert control(view,'Plans')['role']=='tab' and control(view,'Settings')['role']=='menuitem'
assert control(view,'Visit page')['path']=='/workspace'
assert 'path' not in control(view,'Personal area') and 'path' not in control(view,'Opaque path')
assert not {c['label'] for c in view['controls']} & {
    'New window','Different host','Save file','Hidden control','Private URL','Unavailable'}
assert 'Previous private description' not in str(view)
refuse(lambda:step(g,view,'Count','16'))
refuse(lambda:step(g,view,'Count','2.25'))
for label,value in [('Plans',None),('Settings',None),('Description','A new description'),
                    ('Description','Edited again'),('Count','2.5'),('Tuesday',None)]:
    old = view
    view = step(g,old,label,value,automatic=True)
    assert (view['form']==old['form']) == (label in ('Description','Count'))
    assert 'A new description' not in str(view) and 'Edited again' not in str(view)
assert 'Menu displayed' in view['text']
assert control(view,'Tuesday')['checked'] and not control(view,'Monday')['checked']
refuse(lambda:step(g,view,'Dashboard',automatic='true'))
view = step(g,view,'Settings')
# The menu is already displayed. Its second activation consumes the token
# without changing the page. This flag belongs only to the action response.
assert view.pop('unchanged') is True
view = step(g,view,'Dashboard',automatic=True)
assert 'Navigation only' in view['text'] and mutations==['POST']
print('PASS automatic navigation and field entry withheld POST, PUT and PATCH after a reviewed click')
print('PASS blocked unapproved write, hidden and unsafe controls, menu, tab, contenteditable, decimal and radio')
view = step(g,view,'New draft')
previous = view['form']
view = step(g,view,'Title','Heading')
assert view['form'] != previous
refuse(lambda:step(g,view,'Message','This will be truncated'))
assert g.site.current is None
print('PASS extra edit invalidated batch, truncated input rejected')

# Replace an element in the fixture without changing its visible label. The
# old snapshot must fail even if a label-only check would have succeeded.
def change_fixture(script):
    g.site.driver.send('ExecuteScript',{'script':script,'args':[],'newSandbox':True,
                                        'sandbox':'default','line':1,'filename':'fixture'})

view = g.handle({'op':'siteObserve'})
request = {'op':'siteAct','snapshot':view['snapshot'],'controlId':control(view,'Save draft')['id']}
change_fixture("const n=document.querySelector('#save');n.replaceWith(n.cloneNode(true));")
refuse(lambda:g.handle(request))
assert path.read_bytes()==saved
change_fixture("const a=document.createElement('a'); a.href='/signin'; a.id='head'; a.style.display='block'; a.textContent='Log in'; document.body.appendChild(a);")
public = g.handle({'op':'siteObserve'})
assert public.get('controls') and all(c['label']!='Log in' for c in public['controls'])
assert 'Log in' not in public['text']
change_fixture("const m=document.createElement('div'); m.setAttribute('role','dialog'); document.body.appendChild(m); m.appendChild(document.getElementById('head'));")
assert g.handle({'op':'siteObserve'})=={'sensitive':True}
change_fixture("document.getElementById('head').parentElement.remove()")
change_fixture("let i=document.createElement('input'); i.type='password'; document.body.appendChild(i);")
assert g.handle({'op':'siteObserve'})=={'sensitive':True}
close(g)
print('PASS replaced element rejected, sign-in challenge withheld')
`
const result = spawnSync('docker',['run','--rm','-i','--pull','never','--network','none',
  '--user','1000:1000','--init','--security-opt','no-new-privileges','--cap-drop','ALL',
  '--memory','2g','--cpus','2','--pids-limit','512','--shm-size','512m','-e','RUNORGS_FIXTURE=1',
  '--entrypoint','timeout',image,'120','python3','-Bu','-'],
  {input:source+'\n'+test,stdio:['pipe','inherit','inherit'],timeout:140000})
if(result.error)throw result.error
assert.equal(result.status,0,'Isolated Firefox website check failed')
