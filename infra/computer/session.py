"""Non-root session supervisor. Only the home volume survives shutdown."""
import os
from pathlib import Path
import signal
import subprocess as sp
import time

home = Path.home()
for folder in ("Desktop", "Documents", "Downloads", "Pictures", "Projects", "Work", "Shared"):
    (home / folder).mkdir(exist_ok=True)
os.umask(0o077)
Path(os.environ["XDG_RUNTIME_DIR"]).mkdir(exist_ok=True)
Path("/tmp/runtime/bus").write_text(os.environ["DBUS_SESSION_BUS_ADDRESS"])
display = sp.Popen(["Xvfb", ":99", "-screen", "0", "1280x800x24", "-nolisten", "tcp", "-noreset"])
for _ in range(80):
    if not sp.call(["xdpyinfo"], stdout=sp.DEVNULL, stderr=sp.DEVNULL):
        break
    time.sleep(.05)
else:
    raise SystemExit("Display failed")
sp.call(["xsetroot", "-solid", "#25354c", "-cursor_name", "left_ptr"])
wm = sp.Popen(["openbox"])
sp.Popen(["xfdesktop"])
sp.Popen(["xfce4-panel", "--disable-wm-check"])
Path("/tmp/runtime/ready").touch()

def shutdown(*_):
    # Let GUI clients flush their own preferences and profiles before closing X.
    sp.call(["xdotool", "search", "--onlyvisible", "--name", ".+", "windowclose", "%@"],
            stdout=sp.DEVNULL, stderr=sp.DEVNULL)
    time.sleep(1)
    display.terminate()
    raise SystemExit(0)

signal.signal(signal.SIGTERM, shutdown)
while wm.poll() is None and display.poll() is None:
    if Path("/tmp/runtime/logout").exists():
        shutdown()
    time.sleep(.5)

