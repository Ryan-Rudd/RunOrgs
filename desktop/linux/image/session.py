"""Container init. Only the employee home is durable. X and DBus stay local."""
from contextlib import suppress
import fcntl
import os
from pathlib import Path
import signal
import subprocess as sp
import time

home = Path.home()
runtime = Path(os.environ['XDG_RUNTIME_DIR'])
ready = Path('/tmp/.runorgs-ready')
heartbeat = runtime / 'heartbeat'
shutdown = False


def stop(*_):
    global shutdown
    shutdown = True


def launch(*args):
    return sp.Popen(args, stdin=sp.DEVNULL, stdout=sp.DEVNULL, stderr=sp.DEVNULL)


def try_command(*args):
    try:
        return sp.run(args, stdout=sp.DEVNULL, stderr=sp.DEVNULL, timeout=1).returncode == 0
    except (sp.TimeoutExpired, OSError):
        return False


def background():
    from PIL import Image, ImageDraw, ImageFont
    from Xlib import X, display

    x = display.Display()
    screen = x.screen()
    root = screen.root
    img = Image.new('RGB', (1280, 800), '#273030')
    draw = ImageDraw.Draw(img)
    font = '/usr/share/fonts/truetype/dejavu/DejaVuSans'
    draw.rounded_rectangle((58, 64, 72, 78), radius=4, fill='#ef834a')
    draw.text((86, 60), 'RunOrgs', fill='#f7f7f4', font=ImageFont.truetype(font+'-Bold.ttf', 18))
    draw.text((56, 334), 'Linux desktop', fill='#f7f7f4', font=ImageFont.truetype(font+'-Bold.ttf', 34))
    draw.text((58, 396), 'Open an application from the computer controls.', fill='#c9d4d0',
              font=ImageFont.truetype(font+'.ttf', 21))
    draw.text((58, 716), 'Alt + Tab    Switch windows', fill='#c9d4d0',
              font=ImageFont.truetype(font+'.ttf', 16))
    pix = root.create_pixmap(1280, 800, screen.root_depth)
    gc = pix.create_gc()
    # 32 rows per request stay below the 256 KiB standard X11 request size.
    for y in range(0, 800, 32):
        data = img.crop((0, y, 1280, y + 32)).tobytes('raw', 'BGRX')
        pix.put_image(gc, 0, y, 1280, 32, X.ZPixmap, screen.root_depth, 0, data)
    root.change_attributes(background_pixmap=pix)
    root.clear_area()
    x.sync()
    return x


def run():
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    # Never open the same Firefox profile on two machines.
    lock = os.open(home, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    runtime.mkdir(mode=0o700, exist_ok=True)
    (home / 'Documents').mkdir(mode=0o700, exist_ok=True)
    bus = launch('dbus-daemon', '--session', '--nofork', '--address='+os.environ['DBUS_SESSION_BUS_ADDRESS'])
    xvfb = launch('Xvfb', ':99', '-screen', '0', '1280x800x24', '-nolisten', 'tcp', '-noreset')
    for _ in range(100):
        if try_command('xdpyinfo'):
            break
        time.sleep(0.08)
    else:
        raise SystemExit('Display unavailable')
    try_command('xsetroot', '-solid', '#273030', '-cursor_name', 'left_ptr')
    try_command('xset', 's', 'off')
    wm = launch('openbox')
    for _ in range(100):
        if try_command('wmctrl', '-m'):
            break
        time.sleep(0.08)
    else:
        raise SystemExit('Window manager unavailable')
    # Decoration is optional. Keep its pixmap alive while the display is up.
    with suppress(Exception):
        wallpaper = background()
    heartbeat.touch()
    ready.touch()
    while not shutdown and all(p.poll() is None for p in (wm, xvfb, bus)):
        if time.time() - heartbeat.stat().st_mtime > 180:
            break
        time.sleep(0.5)
    ready.unlink(missing_ok=True)
    # Close application windows before ending X11, so the browser can flush
    # persistent account cookies. Browser recovery never reopens a private tab.
    from browser import close_browsers
    with suppress(Exception):
        close_browsers()
    try_command('xdotool', 'search', '--onlyvisible', '--name', '.+', 'windowclose', '%@')
    time.sleep(0.4)
    for p in (wm, xvfb, bus):
        p.terminate()


if __name__ == '__main__':
    run()
