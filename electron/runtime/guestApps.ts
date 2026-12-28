import { createHash, randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { z } from 'zod'
import { verifyArtifact, verifyNamedArtifact } from './guestAppsVerify'

const documentApp = z.enum(['writer', 'calc'])
const literal = (max: number) =>
  z
    .string()
    .max(max)
    .refine((text) => !/[^\P{Cc}\t\n]|\p{Cf}|\p{Cs}/u.test(text))
const operand = z.int().min(0).max(999999)
export const guestAppAction = z
  .union([
    z.strictObject({
      app: z.literal('writer'),
      op: z.literal('write'),
      text: literal(24000).refine((s) => !!s.trim() && s.split('\n').length <= 500),
    }),
    z.strictObject({
      app: z.literal('calc'),
      op: z.literal('write'),
      checkTotal: z
        .strictObject({
          column: z.int().min(1).max(20),
          firstRow: z.int().min(1).max(200),
          lastRow: z.int().min(1).max(200),
          totalRow: z.int().min(1).max(200),
        })
        .optional(),
      rows: z
        .array(z.array(literal(256)).min(1).max(20))
        .min(1)
        .max(200)
        .refine(
          (rows) =>
            rows.every((r) => r.length === rows[0].length) &&
            rows.flat().join('').length <= 24000 &&
            rows.flat().some((s) => s.trim()),
        ),
    }),
    z.strictObject({ app: documentApp, op: z.literal('verify') }),
    z.strictObject({ app: documentApp, op: z.literal('scroll'), direction: z.enum(['up', 'down']) }),
    z.strictObject({ app: z.literal('writer'), op: z.literal('select'), line: z.int().min(1).max(500) }),
    z.strictObject({
      app: z.literal('calc'),
      op: z.literal('select'),
      row: z.int().min(1).max(200),
      column: z.int().min(1).max(20),
    }),
    z.strictObject({
      app: z.literal('calculator'),
      op: z.literal('calculate'),
      left: operand,
      operator: z.enum(['+', '-', '*', '/']),
      right: operand,
    }),
  ])
  .refine((a) => a.op !== 'calculate' || a.operator !== '/' || a.right !== 0)
  .refine((a) => {
    if (a.app !== 'calc' || a.op !== 'write' || !a.checkTotal) return true
    const { firstRow, lastRow, totalRow, column } = a.checkTotal
    return firstRow <= lastRow && lastRow < totalRow && totalRow <= a.rows.length && column <= a.rows[0].length
  })
export type GuestAppAction = z.infer<typeof guestAppAction>
export type GuestAppResult = {
  app: GuestAppAction['app']
  summary: string
  verified: true
  path?: string
  result?: string
  position?: number
  frame?: string
}

// A scratch capability is in memory, scoped to the local engine, guest, task,
// and app. Losing the capability (restart, eviction) never authorizes reopening
// a path by name. Its contents are never included in the worker's reply.
const scratchSchema = z.strictObject({
  id: z.uuid(),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  pid: z.int().positive(),
  window: z.int().positive(),
  height: z.int().min(1).max(500),
  width: z.int().min(1).max(20),
})
const replySchema = z.strictObject({
  owner: scratchSchema.optional(),
  position: z.int().positive().max(500).optional(),
  frame: z
    .string()
    .max(1500000)
    .regex(/^\/9j\/[a-zA-Z0-9+/]+=*$/)
    .optional(),
})
type Scratch = z.infer<typeof scratchSchema>
const owners = new Map<string, { stamp: Scratch; content: string }>()
const active = new Map<string, { container: string; revoked: boolean }>()
// A human takeover must retire every scratch capability, even if the human
// has only begun editing a formula bar and Office still reports a clean file.
export function revokeGuestApps(container: string) {
  for (const key of owners.keys()) if (JSON.parse(key)[1] === container) owners.delete(key)
  for (const pending of active.values()) if (pending.container === container) pending.revoked = true
}
const unavailable = 'This task’s application could not be verified. Check focus and review the scratch window.'
export async function guestApp(
  docker: string,
  host: string,
  container: string,
  taskId: string,
  action: GuestAppAction,
  authorize: () => void,
  capture = false,
): Promise<GuestAppResult> {
  if (
    !/^unix:\/\/\/[^\r\n\0]+$/.test(host) ||
    !/^runorgs-[a-z0-9-]{1,90}$/.test(container) ||
    !taskId ||
    typeof taskId !== 'string' ||
    taskId.length > 256 ||
    typeof authorize !== 'function'
  )
    throw Error('Invalid application session.')
  const checked = guestAppAction.safeParse(action)
  if (!checked.success) throw Error('Choose a supported application action and bounded literal data.')
  const requested = checked.data
  const app = requested.app
  const scope = JSON.stringify([host, container])
  const key = JSON.stringify([host, container, taskId, app])
  const existing = owners.get(key)
  const owner = existing?.stamp
  // A planner retry of the current version must verify that same file. Preserve
  // previous drafts when content changes. Never reuse a revoked capability.
  const content =
    requested.op === 'write' ? createHash('sha256').update(JSON.stringify(requested)).digest('hex') : ''
  const q =
    content && content === existing?.content && requested.op === 'write'
      ? ({ app: requested.app, op: 'verify' } as const)
      : requested
  if (q.op !== 'write' && q.op !== 'calculate' && !owner) throw Error('Create this task’s scratch document first.')
  if (
    q.op === 'select' &&
    owner &&
    (q.app === 'writer' ? q.line > owner.height : q.row > owner.height || q.column > owner.width)
  )
    throw Error('Choose a position in this task’s document.')
  if (active.has(scope)) throw Error('Another application action is in progress.')
  const id = q.op === 'write' || !owner ? randomUUID() : owner.id
  let result: string | undefined
  if (q.op === 'calculate') {
    const { left: l, right: r, operator: op } = q
    const expected = op === '+' ? l + r : op === '-' ? l - r : op === '*' ? l * r : l / r
    result = String(expected)
    if (!/^-?\d{1,12}(?:\.\d{1,6})?$/.test(result)) throw Error('Choose a result with at most six decimal places.')
  }
  const permit = capture === true
  const input = JSON.stringify({ q, id, owner: q.op === 'write' ? undefined : owner, result, capture: permit })
  authorize()
  const pending = { container, revoked: false }
  active.set(scope, pending)
  const check = () => {
    authorize()
    if (pending.revoked) throw Error(unavailable)
  }
  try {
    const raw = await execute(docker, host, container, input, check)
    check()
    const reply = replySchema.safeParse(raw)
    if (!reply.success || !!reply.data.frame !== permit) throw Error(unavailable)
    const { frame, position } = reply.data
    const common = { verified: true as const, ...(permit && frame ? { frame } : {}) }
    if (q.op === 'calculate')
      return {
        ...common,
        app,
        result,
        summary: 'Calculator verified ' + q.left + ' ' + q.operator + ' ' + q.right + ' = ' + result,
      }
    const stamp = reply.data.owner
    if (!stamp || stamp.id !== id || !position || position > stamp.height) throw Error(unavailable)
    if (q.op === 'write') {
      const [height, width] = q.app === 'calc' ? [q.rows.length, q.rows[0].length] : [q.text.split('\n').length, 1]
      if (stamp.height !== height || stamp.width !== width) throw Error(unavailable)
      if (owners.size >= 1024) owners.delete(owners.keys().next().value!)
      owners.set(key, { stamp, content })
    } else if (!owner || JSON.stringify(stamp) !== JSON.stringify(owner)) throw Error(unavailable)
    const path = 'Documents/Task-' + id + (app === 'writer' ? '.odt' : '.ods')
    const label = app === 'writer' ? 'Writer' : 'Calc'
    const point =
      app === 'writer'
        ? 'line ' + position
        : 'row ' + position + (q.op === 'select' && q.app === 'calc' ? ', column ' + q.column : '')
    const summary =
      q.op === 'write'
        ? label +
          ' saved, reopened and verified ' +
          stamp.height +
          (app === 'writer' ? ' lines.' : ' rows.') +
          (q.app === 'calc' && q.checkTotal ? ' Total checked.' : '')
        : q.op === 'verify'
          ? label + ' reopened and verified the saved scratch file.'
          : label + ' selected ' + point + '.'
    return { ...common, app, path, summary, position }
  } finally {
    active.delete(scope)
  }
}

export async function checkNamedArtifact(
  docker: string,
  host: string,
  container: string,
  q: Record<string, unknown>,
  authorize: () => void,
) {
  if (!/^unix:\/\/\/[^\r\n\0]+$/.test(host) || !/^runorgs-[a-z0-9-]{1,90}$/.test(container))
    throw Error('Invalid application session.')
  authorize()
  try {
    const reply = await execute(docker, host, container, JSON.stringify(q), authorize, verifyNamedArtifact)
    if (!z.strictObject({ verified: z.literal(true) }).safeParse(reply).success) throw Error(unavailable)
  } catch {
    throw Error('The file was saved but could not be verified. Inspect it in Documents before retrying.')
  }
  authorize()
}

function execute(
  docker: string,
  host: string,
  container: string,
  input: string,
  authorize: () => void,
  program = bridge,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      docker,
      ['--host', host, 'exec', '-i', '--user', '1000:1000', container, 'python3', '-I', '-u', '-c', program],
      {
        stdio: ['pipe', 'pipe', 'ignore'],
        shell: false,
      },
    )
    let output = ''
    const fail = () => {
      clearTimeout(timer)
      child.kill()
      reject(Error(unavailable))
    }
    const timer = setTimeout(fail, 36000)
    child.once('error', fail)
    child.stdin.once('error', fail)
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      if (output.length + chunk.length > 1600000) return fail()
      output += chunk
    })
    child.once('close', (code) => {
      clearTimeout(timer)
      if (code !== 0) return reject(Error(unavailable))
      try {
        resolve(JSON.parse(output))
      } catch {
        reject(Error(unavailable))
      }
    })
    child.once('spawn', () => {
      try {
        authorize()
        child.stdin.end(input)
      } catch {
        fail()
      }
    })
  })
}

// Only this fixed program enters the guest. Inputs use a bounded JSON object
// on stdin, never argv or an executable expression. XComposite supplies the
// redirected client pixmap, so other windows cannot enter a reviewed frame.
const bridge = String.raw`
import os,sys,json,time,signal,io,base64,hashlib,subprocess as sp
from pathlib import Path
from Xlib import X, XK, display
from Xlib.ext import composite,xtest
from PIL import Image

signal.alarm(32)
os.umask(0o077)
os.environ["DBUS_SESSION_BUS_ADDRESS"]=Path("/tmp/runtime/bus").read_text()
def require(condition):
    if not condition: raise ValueError("Application changed")
require(os.getuid()==1000 and Path("/tmp/runtime/ready").exists())
r=json.loads(sys.stdin.buffer.read(200000))
q=r["q"]
app=q["app"]
tag=r["id"]
owner=r.get("owner")
folder=Path("/tmp/runtime")/("task-"+tag)
if not owner: folder.mkdir(mode=0o700)
require(folder.resolve()==folder and folder.is_dir())
os.environ.update(XDG_CONFIG_HOME=str(folder),XDG_CACHE_HOME=str(folder),XDG_DATA_HOME=str(folder))
D=display.Display()
root=D.screen().root
pidAtom=D.intern_atom("_NET_WM_PID")
activeAtom=D.intern_atom("_NET_ACTIVE_WINDOW")
def active():
    w=root.get_full_property(activeAtom,0)
    if w and w.value[0]:
        return D.create_resource_object("window",w.value[0])
def pid(w):
    prop=w.get_full_property(pidAtom,0)
    return int(prop.value[0]) if prop else None
def taskwin():
    for _ in range(1 if owner else 100):
        w=active()
        if w:
            p=pid(w)
            if p and w.get_attributes().map_state==X.IsViewable:
                if app=="calculator":
                    if p==proc.pid and w.get_wm_class()==("galculator","Galculator"):return w
                elif tag.encode() in getattr(w.get_full_property(D.intern_atom("_NET_WM_NAME"),0),"value",b"") and tag.encode() in Path("/proc",str(p),"cmdline").read_bytes():
                    return w
        time.sleep(.04)
    raise ValueError("No task window")
def guard():
    current=active()
    require(current and current.id==window.id and pid(current)==process and current.get_attributes().map_state==X.IsViewable)
    f=D.get_input_focus().focus
    require(f.id==window.id or f.query_tree().parent.id==window.id)
def redirect():
    require(D.has_extension("Composite"))
    window.composite_redirect_window(composite.RedirectAutomatic)
    D.sync()
def pixels():
    guard()
    g=window.get_geometry()
    require(180<=g.width<=1600 and 120<=g.height<=1024 and g.depth==24)
    pix=window.composite_name_window_pixmap()
    try:
        require(pix.id!=window.id)
        raw=pix.get_image(0,0,g.width,g.height,X.ZPixmap,0xffffffff)
        img=Image.frombytes("RGB",(g.width,g.height),raw.data,"raw","BGRX")
    finally:pix.free()
    guard()
    return img
def answer(**kwargs):
    guard()
    if r["capture"]:
        time.sleep(.15)
        image=pixels()
        image.thumbnail((1152,800))
        buf=io.BytesIO()
        image.save(buf,"JPEG",quality=82)
        kwargs["frame"]=base64.b64encode(buf.getvalue()).decode("ascii")
    print(json.dumps(kwargs))

if app=="calculator":
    # Never type into the employee's existing Calculator. A clean profile
    # prevents loading stored expressions, history, constants or preferences.
    os.environ["HOME"]=str(folder)
    proc=sp.Popen(["/usr/bin/galculator"],start_new_session=True,stdin=sp.DEVNULL,stdout=sp.DEVNULL,stderr=sp.DEVNULL)
    window=taskwin()
    process=proc.pid
    redirect()
    def key(name):
        D.grab_server()
        try:
            guard()
            require(proc.poll() is None and not any(D.query_keymap()))
            # Reject active client grabs and modifiers. Do not change their state.
            require(not (root.query_pointer().mask & ~(X.LockMask | X.Mod2Mask)))
            require(window.grab_keyboard(False,X.GrabModeAsync,X.GrabModeAsync,X.CurrentTime)==X.GrabSuccess)
            D.ungrab_keyboard(X.CurrentTime)
            code=D.keysym_to_keycode(XK.string_to_keysym(name))
            require(code>0)
            xtest.fake_input(D,X.KeyPress,code)
            xtest.fake_input(D,X.KeyRelease,code)
        finally:
            D.ungrab_server()
            D.sync()
        time.sleep(.16) # Let GTK complete digit activation, including repeated digits.
    def digits(s):
        for d in s:
            require(d in "0123456789.")
            key(d if d!="." else "period")
    def display_value():
        time.sleep(.23)
        img=pixels()
        return img.crop((4,39,img.width-4,76)).tobytes()
    time.sleep(.28)
    expected=r["result"]
    digits("3" if expected!="3" else "5")
    contrast=display_value()
    key("Escape")
    if expected.startswith("-"):
        digits("0")
        key("KP_Subtract")
    digits(expected.lstrip("-"))
    key("Return")
    reference=display_value()
    require(reference!=contrast)
    key("Escape")
    digits(str(q["left"]))
    key({"+":"KP_Add","-":"KP_Subtract","*":"KP_Multiply","/":"KP_Divide"}[q["operator"]])
    digits(str(q["right"]))
    key("Return")
    require(display_value()==reference)
    answer()
    sys.exit(0)

sys.path.insert(0,"/opt/runorgs")
import office,uno
${verifyArtifact}
from com.sun.star.connection import NoConnectException
sheet=app=="calc"
name="Documents/Task-"+tag+(".ods" if sheet else ".odt")
op=q["op"]
path=office._location(name,op=="write")
url=uno.systemPathToFileUrl(str(path))
pipe="pipe,name=runorgs_"+tag.replace("-","")+";urp;StarOffice.ComponentContext"
def digest():
    return hashlib.sha256(artifact_bytes(name)).hexdigest()
def connect():
    ctx=uno.getComponentContext()
    resolver=ctx.ServiceManager.createInstanceWithContext("com.sun.star.bridge.UnoUrlResolver",ctx)
    if not owner:
        user=folder/"user"
        user.mkdir()
        (user/"registrymodifications.xcu").write_bytes(office._PREFS)
        sp.Popen(["/usr/bin/libreoffice","--nologo","--nodefault","--norestore","--nofirststartwizard",
                  "-env:UserInstallation="+folder.as_uri(),"--accept="+pipe],
                 stdin=sp.DEVNULL,stdout=sp.DEVNULL,stderr=sp.DEVNULL,start_new_session=True)
    for _ in range(2 if owner else 240):
        try:
            remote=resolver.resolve("uno:"+pipe)
            return remote.ServiceManager.createInstanceWithContext("com.sun.star.frame.Desktop",remote)
        except NoConnectException:time.sleep(.08)
    raise ValueError("Task session expired")
with office._office_lock():
    if owner:require(digest()==owner["digest"])
    if not owner and sheet and q.get("checkTotal"):
        checked_total(q["rows"],q["checkTotal"])
    desk=connect()
    if not owner:
        doc=office._load(desk,"private:factory/"+("scalc" if sheet else "swriter"))
        if sheet:
            rows=office._matrix(q["rows"])
            office._write_sheet(doc,rows)
            h,w=len(rows),len(rows[0])
        else:
            doc.Text.String=q["text"].replace("\n","\r")
            h,w=len(q["text"].split("\n")),1
        office._location(name,True)
        doc.storeAsURL(url,office._props(FilterName="calc8" if sheet else "writer8",Overwrite=False))
        office._window(doc)
        window=taskwin()
        process=pid(window)
        owner=dict(id=tag,pid=process,window=window.id,height=h,width=w,digest=digest())
    else:
        h,w=owner["height"],owner["width"]
        window=taskwin()
        process=owner["pid"]
        require(window.id==owner["window"])
        guard()
        doc=desk.CurrentComponent
    def safe_doc():
        require(doc and doc.getURL()==url and not doc.isModified() and not doc.isReadonly())
        require(desk.CurrentComponent==doc and owner["digest"]==digest())
        guard()
    safe_doc()
    if r["capture"]:redirect()
    controller=doc.CurrentController
    if sheet:
        table=doc.Sheets.getByIndex(0)
        require(doc.Sheets.Count==1 and controller.ActiveSheet.Name==table.Name)
        if op=="write":
            require(table.getCellRangeByPosition(0,0,w-1,h-1).getDataArray()==rows)
        sel=doc.CurrentSelection
        at=sel.RangeAddress.StartRow
        col=sel.RangeAddress.StartColumn
    else:
        content=doc.Text.String
        if op=="write":require(content==q["text"])
        cursor=controller.ViewCursor
        head=doc.Text.createTextCursorByRange(cursor.Start)
        head.gotoStart(True)
        at=head.String.count("\n")
    if op in ("write","verify"):
        expected=table.getCellRangeByPosition(0,0,w-1,h-1).getDataArray() if sheet else content
        reopen_artifact(desk,name,expected,sheet,owner["digest"],q.get("checkTotal"))
        safe_doc()
    if op=="select":at=(q["row"] if sheet else q["line"])-1
    if op=="scroll":
        delta=(15 if sheet else 20)*(1 if q["direction"]=="down" else -1)
        at=max(0,min(h-1,at+delta))
    if op in ("select","scroll"):
        require(0<=at<h)
        safe_doc()
        if sheet:
            if op=="select":col=q["column"]-1
            require(0<=col<w)
            controller.select(table.getCellByPosition(col,at))
            if op=="scroll":controller.setFirstVisibleRow(at)
            selected=doc.CurrentSelection.RangeAddress
            require(selected.StartRow==at and selected.StartColumn==col)
        else:
            target=doc.Text.createTextCursor()
            target.gotoStart(False)
            for _ in range(at):require(target.gotoNextParagraph(False))
            cursor.gotoRange(target.Start,False)
            check=doc.Text.createTextCursorByRange(cursor.Start)
            check.gotoStart(True)
            require(check.String.count("\n")==at)
    safe_doc()
    answer(owner=owner,position=at+1)
`
