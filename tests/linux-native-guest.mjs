// Opt-in, offline integration check. Requires a local engine and a prepared
// RunOrgs base image. Exercise the current Python sources even if a rebuild is
// pending. No mounted files, persistent volume, account, model or network.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {once} from 'node:events'
import {createInterface} from 'node:readline'

const image = process.env.RUNORGS_TEST_NATIVE_IMAGE || 'runorgs-desktop:1'
assert.match(image,/^(?:[a-f0-9]{12,64}|runorgs-desktop:1)$/)
const files = await Promise.all(['native.py','bridge.py'].map(name =>
  readFile(new URL('../desktop/linux/image/'+name, import.meta.url),'utf8')))
const run = `
  /bin/sh /opt/runorgs/start.sh </dev/null >/dev/null 2>&1 &
  i=0
  until [ -f /tmp/.runorgs-ready ]; do
    i=$((i+1)); [ "$i" -lt 160 ] || exit 1; sleep .05
  done
  exec timeout 55 python3 -u -c '
import sys, tempfile, json
from pathlib import Path
with tempfile.TemporaryDirectory() as d:
    for name, code in zip(("native.py", "bridge.py"), json.loads(sys.stdin.buffer.readline())):
        (Path(d)/name).write_text(code)
    sys.path.insert(0,d)
    import bridge
    bridge.main()
    docs = list((Path.home()/"Documents").iterdir())
    assert len(docs)==1 and docs[0].read_text()=="Revised ✓\\nReady for review."
' --mode control
`
const child = spawn('docker',['run','--rm','-i','--pull','never','--network','none',
  '--user','1000:1000','--init','--security-opt','no-new-privileges','--cap-drop','ALL',
  '--memory','640m','--cpus','1','--pids-limit','160','--entrypoint','/bin/sh',image,'-c',run],
  {stdio:['pipe','pipe','inherit']})
const exited = once(child,'close')
const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]()
child.stdin.write(JSON.stringify(files)+'\n')
let view, id=0
async function rpc(op,fields={},reject=false){
  child.stdin.write(JSON.stringify({op,id:++id,...fields})+'\n')
  const response = await lines.next()
  assert(!response.done, 'The isolated desktop stopped responding')
  const reply = JSON.parse(response.value)
  assert.equal(reply.id,id)
  assert.equal(reply.ok,!reject,op+' '+(fields.controlId || fields.app || ''))
  if(reject){
    assert.deepEqual(Object.keys(reply).sort(),['error','id','ok'])
    assert.equal(reply.error,'The Linux desktop could not finish this step.')
  } else view = reply.value
}
const act = (controlId,text)=>rpc('nativeAct',{snapshot:view.snapshot,controlId,text})
try {
  await rpc('nativeOpen',{app:'terminal'},true)
  await rpc('nativeOpen',{app:'editor'})
  assert.equal(view.text,'')
  const stale = view.snapshot
  await rpc('nativeObserve')
  await rpc('nativeAct',{snapshot:stale,controlId:'type',text:'Out of date'},true)
  await rpc('nativeAct',{snapshot:view.snapshot,controlId:'save',path:'/tmp/forbidden'},true)
  await rpc('nativeAct',{snapshot:view.snapshot,controlId:'key',text:'Ctrl+Shift+S'},true)
  await act('type','Team notes')
  await act('append',' are ready')
  assert.equal(view.text,'Team notes are ready')
  await act('undo')
  assert.equal(view.text,'Team notes')
  await act('redo')
  assert.equal(view.text,'Team notes are ready')
  await act('select')
  await act('type','Revised ✓')
  await act('append','\nReady for review.')
  assert.equal(view.text,'Revised ✓\nReady for review.')
  const token = view.snapshot
  await act('save')
  assert(view.saved)
  assert.match(view.filename,/^Draft-[a-f0-9]{10}\.txt$/)
  assert.deepEqual(view.controls,[])
  await rpc('nativeAct',{snapshot:token,controlId:'save'},true)
  await rpc('nativeAct',{snapshot:view.snapshot,controlId:'save'},true)
  await rpc('nativeOpen',{app:'editor'})
  assert.equal(view.text,'')
  await rpc('nativeAct',{snapshot:view.snapshot,controlId:'type',text:'Password: synthetic'},true)
  await rpc('nativeOpen',{app:'calculator'})
  const previous = view.snapshot
  await rpc('input',{events:[{type:'move',x:20,y:20}]})
  await rpc('nativeAct',{snapshot:previous,controlId:'digit9'},true)
  await rpc('nativeObserve',{},true)
  await rpc('nativeOpen',{app:'calculator'})
  await act('expression','123 × 4')
  await act('equals')
  assert.equal(view.display,'492')
  await act('clear')
  for(const key of ['digit1','digit5','divide','digit3','equals'])await act(key)
  assert.equal(view.display,'5')
  await rpc('nativeAct',{snapshot:view.snapshot,controlId:'expression',text:'1+3;clear'},true)
} finally {
  child.stdin.end()
}
const [code]=await exited
assert.equal(code,0,'Guest exited before confirming saved file contents')
console.log('PASS actual GTK editor input, Unicode, undo/redo, verified save, replay denial, fresh document and two calculator results.')
