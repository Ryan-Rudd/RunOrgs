// Exercise the actual guest JSONL bridge and X11 display, using only disposable storage.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'

const image = process.argv[2] ?? 'runorgs-computer:1'
assert.match(image, /^runorgs-(?:computer|apps-probe-[a-z0-9]+):[a-z0-9._-]+$/)
const name = 'runorgs-app-test-' + randomUUID()
const env = { ...process.env }
const docker = (args, input) =>
  execFileSync('docker', args, { env, encoding: 'utf8', input, timeout: 120000 }).trim()
const host = docker(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'])
assert.match(host, /^unix:\/\/\//, 'Use a local Docker socket on the execution host.')
delete env.DOCKER_CONTEXT
env.DOCKER_HOST = host
const imageId = docker(['image', 'inspect', '--format', '{{.Id}}', image])

// Run each phase in a fresh container. Only the synthetic home volume is reused.
const test = String.raw`
import json
import os
from pathlib import Path
import subprocess as sp
import sys
import time
from PIL import Image

stage = sys.argv[1]
bridge = sp.Popen(["python3", "-u", "/opt/runorgs/command.py"], text=True, stdin=sp.PIPE, stdout=sp.PIPE)
def command(op, reject=False, **data):
    bridge.stdin.write(json.dumps(dict(op=op, **data)) + "\n")
    bridge.stdin.flush()
    result = json.loads(bridge.stdout.readline())
    assert ("error" in result) == reject, (op, result)
    return result

def inventory():
    return {item["id"]: item for item in command("apps")["apps"] if item.get("optional")}

def wait_for(check, reason):
    end = time.monotonic() + 18
    while time.monotonic() < end:
        if check():
            return
        time.sleep(.15)
    raise AssertionError(reason)

def launch(app, title):
    command("app", app=app)
    def visible():
        return sp.run(["xdotool", "getactivewindow", "getwindowname"],
                      capture_output=True, text=True).stdout.strip() == title
    wait_for(visible, "Missing active window " + title)

def press(*keys):
    for key in keys:
        command("input", kind="key", key=key)

def outputs():
    return list(Path("Pictures").glob("edited-*.png")), list(Path("Documents").glob("comparison-*.diff"))

def check_outputs():
    images, patches = outputs()
    assert len(images) == len(patches) == 1
    with Image.open(images[0]) as photo:
        assert photo.size == (100, 300) and photo.getpixel((0, 0))[:3] == (238, 85, 34)
    assert "-Red\n+Blue\n" in patches[0].read_text()
    assert Path("Documents/a.txt").read_text() == "Color\nRed\n"
    assert Image.open("Pictures/source.png").size == (300, 100)

assert os.getuid() == 1000 and command("ping")["ready"]
ids = {"text-diff": "Text Diff", "image-tools": "Image Tools"}
assert inventory().keys() == ids.keys()
root = Path(".runorgs-apps")
installed = root / "text_diff.py"
if stage == "install":
    for op in ("installApp", "removeApp"):
        for bad in ("../outside", "writer", "x;false"):
            command(op, reject=True, app=bad)
    for app, entry in inventory().items():
        assert not entry["installed"] and entry["size"] > 0
        command("app", reject=True, app=app)
        command("installApp", app=app)
    assert all(a["installed"] and not a["updateAvailable"] for a in inventory().values())
    Path("Documents/a.txt").write_text("Color\nRed\n")
    Path("Documents/b.txt").write_text("Color\nBlue\n")
    Image.new("RGB", (300, 100), "#ee5522").save("Pictures/source.png")
    launch("image-tools", ids["image-tools"])
    press("Return", "r", "s")
    wait_for(lambda: outputs()[0], "PNG was not saved")
    press("Escape")
    launch("text-diff", ids["text-diff"])
    press("Return", "Down", "Return", "s")
    wait_for(lambda: outputs()[1], "Diff was not saved")
    press("Escape")
    check_outputs()
    print("PASS  Installed two offline apps, rotated a PNG and exported a unified diff")
elif stage == "restart":
    check_outputs()
    for app, title in ids.items():
        assert inventory()[app]["installed"]
        launch(app, title)
        press("Escape")
    installed.write_bytes(b"# stale copy\n")
    assert inventory()["text-diff"]["updateAvailable"]
    command("app", reject=True, app="text-diff")
    command("installApp", app="text-diff")
    assert not inventory()["text-diff"]["updateAvailable"]
    for app in ids:
        command("removeApp", app=app)
        command("app", reject=True, app=app)
    assert not installed.exists() and not (root / "image_tools.py").exists()
    check_outputs()
    print("PASS  Reopened both after restart, rejected changed code, repaired and removed both")
else:
    check_outputs()
    assert all(not a["installed"] for a in inventory().values())
    def blocked():
        for op in ("app", "installApp", "removeApp"):
            command(op, reject=True, app="text-diff")
    target = Path("Documents/a.txt")
    installed.symlink_to(target.absolute())
    blocked()
    installed.unlink()
    os.link(target, installed)
    blocked()
    installed.unlink()
    root.rmdir()
    root.symlink_to(Path("Documents").absolute())
    blocked()
    root.unlink()
    check_outputs()
    print("PASS  Removal persisted, documents survived, file and directory link tricks rejected")
bridge.stdin.close()
assert bridge.wait(timeout=5) == 0
`

docker(['volume', 'create', name])
try {
  for (const stage of ['install', 'restart', 'removed']) {
    const container = docker([
      'run',
      '-d',
      '--pull=never',
      '--network=none',
      '--read-only',
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges',
      '--tmpfs',
      '/tmp:size=128m,mode=1777',
      '--memory=512m',
      '--memory-swap=512m',
      '--cpus=1',
      '--pids-limit=192',
      '--mount',
      'type=volume,source=' + name + ',target=/home/employee',
      '--name',
      name,
      imageId,
    ])
    try {
      console.log(docker(['exec', '-i', container, 'python3', '-u', '-', stage], test))
    } finally {
      docker(['rm', '-f', container])
    }
  }
} finally {
  docker(['volume', 'rm', name])
}
