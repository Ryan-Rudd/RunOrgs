"""Non-root session supervisor. Only the home volume survives shutdown."""
import fcntl
import os
from pathlib import Path
import signal
import stat
import subprocess as sp
import time

home = Path.home()
os.umask(0o077)
# A crashed guest may leave LibreOffice's profile and document locks behind.
# Only the sole session on this volume can reconcile those before any apps run.
session_lock = os.open(home, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
fcntl.flock(session_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)

def clear_lock(path):
    if path.is_symlink():
        return
    if path.is_file() and path.stat().st_nlink == 1 and path.stat().st_size <= 4096:
        path.unlink()

profile = home / ".runorgs-office"
if profile.exists() and stat.S_ISDIR(profile.lstat().st_mode):
    clear_lock(profile / ".lock")
for folder in ("Desktop", "Documents", "Downloads", "Pictures", "Projects", "Work", "Shared"):
    directory = home / folder
    directory.mkdir(exist_ok=True)
    if not stat.S_ISDIR(directory.lstat().st_mode):
        raise SystemExit("Invalid desktop directory")
    for lock in directory.glob(".~lock.*#"):
        original = directory / lock.name[7:-1]
        if original.suffix.lower() in (".ods",".odt",".odp") and original.is_file() and not original.is_symlink():
            clear_lock(lock)
Path(os.environ["XDG_RUNTIME_DIR"]).mkdir(exist_ok=True)
flavor = os.getenv('RUNORGS_FLAVOR')
if flavor == 'headless':
    from health import inventory
    if not all(app['ready'] for app in inventory()):
        raise SystemExit("Headless worker unavailable")
    Path("/tmp/runtime/ready").touch()
    while not Path("/tmp/runtime/logout").exists():
        time.sleep(.25)
    raise SystemExit(0)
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
if os.getenv('RUNORGS_ENVIRONMENT') == 'runorgs' and not (home/'.config/xfce4/xfconf/xfce-perchannel-xml/xfce4-desktop.xml').exists():
    sp.run(['xfconf-query','-c','xfce4-desktop','-p','/backdrop/screen0/monitorscreen/workspace0/last-image',
            '-n','-t','string','-s','/opt/runorgs/workspace.png'], timeout=3)
sp.Popen(["xfdesktop"])
sp.Popen(["xfce4-panel", "--disable-wm-check"])
if flavor:
    from health import interaction
    interaction()
Path("/tmp/runtime/ready").touch()

def shutdown(*_):
    # Let GUI clients flush their own preferences and profiles before closing X.
    if (profile / ".lock").exists():
        try:
            sp.run(["python3", "/opt/runorgs/office.py", "logout"], timeout=1.5,
                   stdout=sp.DEVNULL, stderr=sp.DEVNULL)
        except sp.TimeoutExpired:
            pass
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
