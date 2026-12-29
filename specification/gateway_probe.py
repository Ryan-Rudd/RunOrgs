"""RunOrgs adapter lab. Use a disposable clean macOS or Linux environment.
No real model, account, outbound messages or installed Hermes profile are needed.
Requires Node 24.11+, uv, Python 3.14, git and npm. First create an empty directory,
copy this file there, and install the two upstream components into local subfolders.

  npm install --prefix cli --ignore-scripts --no-audit --no-fund paperclipai@2026.1221.0
  git clone --depth 1 -b v1.1.2 https://github.com/NousResearch/hermes-agent.git agent
  uv sync --directory agent --python 3.14 --frozen --no-dev --no-install-project
  agent/.venv/bin/python -I gateway_probe.py

Free loopback ports 46301 and 46302 first. Use a disposable VM with external networking
disabled after install. The Python audit hook limits sockets during the probe but is
not a sandbox. This is an adapter test, not a Paperclip server or real inference test.
The responses and usage are invented fixtures. No proposals are actually generated.
"""
import asyncio, json, os, secrets, sys, tempfile
from pathlib import Path
import subprocess
work=Path.cwd().resolve()
assert (work / 'agent/.venv').is_dir(), 'First set up the test directory described above'
assert subprocess.check_output(['git','-C','agent','rev-parse','HEAD'],text=True).strip()=='d8778557d325ba4ad5c7da02ec9717c7e7b72e66'
module=work/'cli/node_modules/@paperclipai/hermes-paperclip-adapter'
assert json.loads((module/'package.json').read_text())['version']=='2026.1221.0'
sys.path.insert(0,str(work/'agent'))
from aiohttp import web

WIRE=r'''import {execute} from './cli/node_modules/@paperclipai/hermes-paperclip-adapter/dist/gateway/server/execute.js'
import assert from 'node:assert/strict'
const config={apiBaseUrl:'http://127.0.0.1:46301',apiKey:process.env.LAB_KEY,timeoutSec:15}
const ctx={runId:'pc1',config,agent:{id:'mia',companyId:'forma',name:'Mia',adapterType:'hermes_gateway',adapterConfig:config},runtime:{sessionId:null,sessionParams:null,sessionDisplayId:null,taskKey:null},context:{issueId:'i1',wakeReason:'manual',paperclipWake:{issue:{identifier:'FOR-1',title:'Draft five proposals'}}},onLog:async(_,s)=>{if(s.startsWith('[hermes-gateway:event]')) console.log(s.match(/event=[a-z.]+/i)?.[0])},onMeta:async()=>{}}
const native=globalThis.fetch
let duplicate
globalThis.fetch=async (url,init)=>{
  if(new URL(url).origin!==config.apiBaseUrl)throw Error('Loopback fixture only')
  if(new URL(url).pathname==='/v1/runs') duplicate=(change={})=>native(url,{method:'POST',headers:init.headers,body:JSON.stringify({...JSON.parse(init.body),...change})})
  return native(url,init)
}
const x=await execute(ctx)
console.log('Result', x.exitCode,x.resultJson?.status,x.errorCode,x.summary,x.usage)
assert.equal(x.exitCode,0)
assert.equal(x.summary,'Five review drafts. Nothing sent.')
const exact=await duplicate(), match=await exact.json()
console.log('Replay',exact.status, match.status, match.run_id===x.resultJson.run_id)
assert.equal(match.run_id,x.resultJson.run_id)
const altered=await duplicate({input:'different instruction'})
console.log('Altered input',altered.status)
assert.equal(altered.status,409)
const timeout=await execute({...ctx,runId:'pc2',config:{...config,timeoutSec:1,payloadTemplate:{input:'WAIT FOR STOP'}}})
console.log('Stop',timeout.exitCode,timeout.resultJson?.status,timeout.errorCode)
assert.equal(timeout.timedOut,true)
'''
DOUBLES=r'''import { execute } from './cli/node_modules/@paperclipai/hermes-paperclip-adapter/dist/gateway/server/execute.js'
import assert from 'node:assert/strict'
for (const mode of ['stream','poll','401','429','empty','timeout']) {
 const config={apiBaseUrl:'http://127.0.0.1:8642',apiKey:'dummy',timeoutSec:mode==='timeout'?0.12:3}
 const calls=[],result={run_id:'h1',session_id:'s1',status:'completed',output:'proposal ready',usage:{input_tokens:140,output_tokens:80}}
 let stopped=false
 globalThis.fetch=async(url,init)=>{
 const route=new URL(url).pathname
 calls.push((init.method||'GET')+' '+route)
 if(route==='/v1/runs'){
 const headers=new Headers(init.headers)
 if(!headers.has('authorization') || headers.get('Idempotency-Key')!=='pc1' || headers.get('X-Hermes-Session-Key')!=='paperclip:company:forma:agent:mia:issue:i1')throw Error("wire mismatch")
 if(/^\d/.test(mode))return Response.json({error:'upstream'},{status:Number(mode)})
 return Response.json(mode==='empty'?{}:{run_id:'h1',status:'started'},{status:202})
 }
 if(route.endsWith('/events')) return mode==='stream'?new Response('event: run.completed\ndata: '+JSON.stringify(result)+'\n\n',{headers:{'content-type':'text/event-stream'}}):new Response(null,{status:503})
 if(route.endsWith('/stop')){stopped=true;return Response.json({status:'cancelled'})}
 return Response.json(mode==='poll'?result:{run_id:'h1',status:stopped?'cancelled':'running'})
 }
 try {
 const x=await execute({runId:'pc1',config,agent:{id:'mia',companyId:'forma',name:'Mia',adapterType:'hermes_gateway',adapterConfig:config},runtime:{sessionId:null,sessionParams:null,sessionDisplayId:null,taskKey:null},context:{issueId:'i1',wakeReason:'manual',paperclipWake:{issue:{identifier:'FOR-1',title:'Draft five proposals'}}},onLog:async()=>{},onMeta:async()=>{}})
 console.log(mode,calls.join(', '),x.exitCode,x.resultJson?.status,x.errorCode,x.errorMessage,x.usage)
 const expected={'401':'auth_failed','429':'rate_limited','empty':'protocol_error','timeout':'timeout'}[mode]
 if(expected)assert.equal(x.errorCode,'hermes_gateway_'+expected)
 else {assert.equal(x.exitCode,0); assert.equal(x.usage.outputTokens,80)}
 if(mode==='timeout')assert.equal(stopped,true)
 }catch(e){console.log(mode,e.message);throw e}
}
'''
LEDGER=r'''from tempfile import TemporaryDirectory
from gateway.platforms.api_server_run_idempotency import RunIdempotencyStore
with TemporaryDirectory() as root:
    p=root+'/ids.sqlite'
    db=RunIdempotencyStore(p)
    def admit(name,fp,rid):
        x,y=db.reserve(name,'pc1',fp,rid,{'status':'running'})
        print(x, y['run_id'] if y else None)
    admit('forma','a','h1')
    db.update_status('h1',{'status':'completed'})
    db.close()
    db=RunIdempotencyStore(p)
    admit('forma','a','h2')
    admit('forma','b','h3')
    admit('other','a','h4')
    print(db.status_for_run('forma','h1')['status'])
    db.close()
'''
def script(body):
    return body.replace('./cli/node_modules/@paperclipai/hermes-paperclip-adapter',module.as_uri())


def fence(event, args):
    if event in ("socket.connect","socket.bind","socket.getaddrinfo","socket.sendto"):
        endpoint=args[0] if event=="socket.getaddrinfo" else args[1]
        host=endpoint[0] if isinstance(endpoint,tuple) else endpoint
        if host not in ("127.0.0.1","localhost","::1",None):raise PermissionError("Non-loopback networking disabled by fixture")

async def serve(temp):
    calls=[]
    async def model(request):
        req=await request.json()
        calls.append(request.path)
        if "WAIT FOR STOP" in str(req.get("messages",[])): await asyncio.sleep(3)
        print('Fixture call',request.path,req.get('model'),len(req.get('messages',[])))
        head=dict(id="chatcmpl-1",object="chat.completion",model="fixture",created=1800000000)
        text="Five review drafts. Nothing sent."
        usage=dict(prompt_tokens=140,completion_tokens=80,total_tokens=220)
        if req.get("stream"):
            head['object']="chat.completion.chunk"
            def chunk(delta,stop=None):
                return "data: "+json.dumps(dict(head,choices=[dict(index=0,delta=delta,finish_reason=stop)],usage=usage if stop else None))+"\n\n"
            return web.Response(content_type='text/event-stream',text=chunk(dict(role="assistant",content=text))+chunk({},"stop")+"data: [DONE]\n\n")
        return web.json_response(dict(head,choices=[dict(index=0,message=dict(role="assistant",content=text),finish_reason="stop")],usage=usage))
    app=web.Application()
    app.router.add_post('/v1/chat/completions',model)
    runner=web.AppRunner(app)
    import threading
    model_loop=asyncio.new_event_loop()
    model_thread=threading.Thread(target=model_loop.run_forever,daemon=True)
    model_thread.start()
    async def start_model():
        await runner.setup()
        await web.TCPSite(runner,'127.0.0.1',46302).start()
    asyncio.run_coroutine_threadsafe(start_model(),model_loop).result(timeout=6)
    os.environ['HERMES_HOME']=temp
    Path(temp,'config.yaml').write_text("""model:
  default: fixture
  provider: custom
  base_url: http://127.0.0.1:46302/v1
  api_key: fixture
platform_toolsets:
  api_server: []
""")
    from gateway.platforms.api_server import APIServerAdapter,PlatformConfig
    key=secrets.token_urlsafe(32)
    api=APIServerAdapter(PlatformConfig(enabled=True,extra=dict(host='127.0.0.1',port=46301,key=key)))
    assert await api.connect()
    try:
        test=await asyncio.create_subprocess_exec("node","--input-type=module","--eval",script(WIRE),env={"PATH":os.environ["PATH"],"HOME":temp,"LAB_KEY":key})
        try:
            assert await asyncio.wait_for(test.wait(),timeout=30)==0
            print("Model calls",len(calls))
        finally:
            if test.returncode is None:test.kill()
    finally:
        await api.disconnect()
        asyncio.run_coroutine_threadsafe(runner.cleanup(),model_loop).result(timeout=6)
        model_loop.call_soon_threadsafe(model_loop.stop)
        model_thread.join(1)

if __name__=="__main__":
    import signal
    signal.alarm(40)
    sys.addaudithook(fence)
    with tempfile.TemporaryDirectory() as temp:
        path=os.environ['PATH']
        os.environ.clear()
        os.environ.update(HOME=temp, HERMES_HOME=temp, PATH=path, DO_NOT_TRACK='1')
        os.chdir(temp)
        subprocess.run(['node','--input-type=module','--eval',script(DOUBLES)],check=True,timeout=10)
        exec(LEDGER,{})
        asyncio.run(serve(temp))
        os.chdir(work)
