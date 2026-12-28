"""Check the interactive session without reporting any titles or private data."""
import json
import os
from pathlib import Path
import subprocess
import time

from apps import optional_apps
from bundles.structured_data import selfcheck

HEADLESS = os.environ['RUNORGS_FLAVOR'] == 'headless'
BASE = json.loads(Path('/opt/runorgs/manifest.json').read_text())
# Report catalog IDs only. Never expose the untrusted window class or title.
WINDOW_CLASSES = {
    'firefox-esr':'browser','firefox':'browser','mousepad':'editor','thunar':'files',
    'xterm':'terminal','evince':'pdf','inkscape':'vector','galculator':'calculator',
    'libreoffice-writer':'writer','libreoffice-calc':'calc','libreoffice-impress':'impress',
    'xarchiver':'archive','xfce4-screenshooter':'screenshot','image tools':'image-tools',
    'text diff':'text-diff','csv preview':'structured-data',
}


def inventory():
    result = []
    for record in BASE:
        app = record.copy()
        app['ready'] = os.access(app.pop('program'),os.X_OK)
        if app['id'] == 'structured-data':
            selfcheck()
        result.append(app)
    if not HEADLESS:
        for app in optional_apps():
            ready = app['installed'] and not app['updateAvailable']
            if ready and app['id'] == 'structured-data':
                selfcheck()
            result.append(dict(app, ready=ready, launchable=True))
    return result


def interaction():
    """Exercise an actual key event and framebuffer before reporting ready."""
    from Xlib import display, X
    from PIL import ImageGrab
    d = display.Display()
    root = d.screen().root
    for _ in range(90):
        if root.get_full_property(d.intern_atom('_NET_SUPPORTING_WM_CHECK'),0):
            break
        time.sleep(.04)
    else:
        raise RuntimeError("Window manager failed to start.")
    w = root.create_window(0,0,8,8,0,X.CopyFromParent,override_redirect=True,event_mask=X.KeyPressMask)
    w.map()
    d.sync()
    subprocess.run(['xdotool','key','--window',str(w.id),'F16'],check=True,timeout=3)
    d.sync()
    if not any(d.next_event().type == X.KeyPress for _ in range(d.pending_events())):
        raise RuntimeError("Desktop is not accepting input.")
    w.destroy()
    d.close()
    if ImageGrab.grab(xdisplay=':99').size != (1280,800):
        raise RuntimeError("Framebuffer unavailable.")


def windows():
    from Xlib import display
    d = display.Display()
    try:
        root = d.screen().root
        prop = root.get_full_property(d.intern_atom('_NET_CLIENT_LIST'),0)
        if prop is None:
            return True, False, []
        busy = unsaved = False
        apps = set()
        for n in prop.value:
            win = d.create_resource_object('window',n)
            types = win.get_full_property(d.intern_atom('_NET_WM_WINDOW_TYPE'),0)
            if types and any(d.get_atom_name(t) in ('_NET_WM_WINDOW_TYPE_DESKTOP','_NET_WM_WINDOW_TYPE_DOCK')
                             for t in types.value):
                continue
            busy = True
            for name in win.get_wm_class() or ():
                if name.lower() in WINDOW_CLASSES:
                    apps.add(WINDOW_CLASSES[name.lower()])
            title = str(win.get_wm_name() or '').lower()
            unsaved |= '*' in title or 'unsaved' in title or 'untitled' in title
        return busy, unsaved, sorted(apps)
    finally:
        d.close()


def background():
    # Unknown processes conservatively veto automatic shutdown. Ignore only
    # expected session infrastructure, including the framed exec channels.
    for pid in Path('/proc').glob('[0-9]*'):
        try:
            cmd = (pid/'cmdline').read_bytes().split(b'\x00')
        except FileNotFoundError:
            continue
        if not cmd[0]:
            continue
        exe = os.path.basename(os.fsdecode(cmd[0]))
        if exe == 'Thunar' and cmd[1:-1] in ([b'--gapplication-service'], [b'--daemon']):
            continue
        if exe == 'python3' and cmd[1:-1] in ([b'-s', b'/opt/runorgs/session.py'], [b'/opt/runorgs/command.py'],
             [b'-I',b'-u',b'/opt/runorgs/network.py']):
            continue
        if exe not in {'tini','dbus-run-session','dbus-daemon','Xvfb','openbox','xfdesktop','xfce4-panel',
                       'xfconfd','wrapper-2.0','at-spi-bus-launcher','at-spi2-registryd','gvfsd','gvfsd-metadata',
                       'xfce4-notifyd','tumblerd'}:
            return True
    return False


def status():
    busy, unsaved, apps = (False,False,[]) if HEADLESS else windows()
    active = background()
    return dict(ready=Path('/tmp/runtime/ready').exists(), headless=HEADLESS, busy=busy or active,
                unsaved=unsaved, background=active, activeApps=apps, apps=inventory())
