// Disposable loopback login UI for both the provider and the private runtime test.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', timeout: 30000 }).trim()

async function until(check, label) {
  for (let i = 0; i < 100; i++) {
    if (check()) return
    await wait(300)
  }
  throw Error('Timed out waiting for ' + label)
}

export async function loginFixture({
  name,
  password,
  session,
  restarted = false,
  isolated = false,
  submit,
  recovered,
  quit,
}) {
  assert.match(name, /^runorgs-[a-z0-9-]{1,90}$/)
  for (const value of [password, session])
    assert.ok(/^[a-f0-9-]{36}$/.test(value), 'Use generated test values only')
  const title = () => docker('exec', name, 'xdotool', 'getactivewindow', 'getwindowname')
  const server = spawn('docker', ['exec', '-i', name, 'python3', '-'], { stdio: ['pipe', 'ignore', 'ignore'] })
  // Never put the disposable password or cookie on the command line.
  server.stdin.end(`
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs

profile = Path.home() / ".mozilla/firefox/login-fixture"
profile.mkdir(parents=True, exist_ok=True)
(profile / "user.js").write_text("""
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.warnOnQuitShortcut", false);
user_pref("browser.tabs.warnOnClose", false);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("browser.aboutwelcome.enabled", false);
user_pref("datareporting.policy.dataSubmissionPolicyBypassNotification", true);
user_pref("signon.rememberSignons", false);
""")
cookie = "fixture=${session}"
restarted = ${restarted ? 'True' : 'False'}
isolated = ${isolated ? 'True' : 'False'}
marker = Path("/tmp/runtime/fixture")
storage = """<script>
const restored = ${restarted}, isolated = ${isolated}
const db = indexedDB.open('fixture', 1)
db.onupgradeneeded = () => db.result.createObjectStore('preferences')
db.onsuccess = () => {
    const tx = db.result.transaction('preferences', restored || isolated ? 'readonly' : 'readwrite')
    const store = tx.objectStore('preferences')
    if (!restored && !isolated) {
        localStorage.setItem('preference','compact')
        store.put('compact', 'preference')
    }
    const value = store.get('preference')
    tx.oncomplete = () => {
        if (isolated && value.result === undefined && localStorage.getItem('preference') === null) {
            document.title = 'Independent browser'
        } else if (!isolated && value.result === 'compact' && localStorage.getItem('preference') === 'compact') {
            document.title = 'Signed in locally'
        }
        db.result.close()
    }
}
</script>"""
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        if self.path != "/":
            self.send_error(404)
            return
        if isolated:
            marker.write_text("unexpected cookie" if self.headers.get("Cookie") else "anonymous")
            html = "<title>Checking storage</title>" + storage
        elif self.headers.get("Cookie") == cookie:
            marker.write_text("authenticated")
            html = "<title>Checking storage</title><h1>Signed in</h1><p>Verified by the guest's local test server.</p>" + storage
        else:
            marker.write_text("anonymous")
            html = """<title>Local login</title><form method=post><input autofocus id=p name=password type=password autocomplete=off><button>Sign in</button></form>
            <script>onload=()=>{p.focus(); if(document.activeElement===p)document.title="Ready for private input"}</script>"""
        self.send_response(200)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(html.encode())
    def do_POST(self):
        if isolated or restarted or self.path != "/" or parse_qs(self.rfile.read(int(self.headers["Content-Length"])).decode()).get("password") != ["${restarted || isolated ? '' : password}"]:
            self.send_error(403)
            return
        self.send_response(303)
        self.send_header("Set-Cookie", cookie + "; Path=/; Max-Age=900; HttpOnly; SameSite=Strict")
        self.send_header("Location", "/")
        self.end_headers()
httpd = HTTPServer(("127.0.0.1", 8844), Handler)
marker.write_text("ready")
httpd.serve_forever()
`)
  const status = () =>
    docker('exec', name, 'sh', '-c', 'test ! -f /tmp/runtime/fixture || cat /tmp/runtime/fixture')
  await until(() => server.exitCode === null && status() === 'ready', 'guest loopback')
  docker(
    'exec',
    '-d',
    name,
    'firefox-esr',
    '--no-remote',
    '--profile',
    '/home/employee/.mozilla/firefox/login-fixture',
    'http://127.0.0.1:8844/',
  )
  if (!restarted && !isolated) {
    await until(
      () => status() === 'anonymous' && title().startsWith('Ready for private input'),
      'focused Firefox login field',
    )
    await submit()
  }
  if (isolated)
    await until(
      () => status() === 'anonymous' && title().startsWith('Independent browser'),
      'isolated Firefox storage',
    )
  else
    await until(
      () => status() === 'authenticated' && title().startsWith('Signed in locally'),
      'authenticated Firefox session',
    )
  await wait(800)
  if (restarted) await recovered?.()
  await quit()
  await until(
    () => !docker('exec', name, 'sh', '-c', 'grep -hs "^firefox" /proc/[0-9]*/comm || true'),
    'Firefox profile flush',
  )
}
