"""Fixed guest operations on an inherited pipe, never a listening control port."""
import argparse
import base64
from io import BytesIO
import json
import math
import os
from pathlib import Path
import re
import select
import secrets
import subprocess as sp
import sys
import threading
import time

runtime = Path(os.environ['XDG_RUNTIME_DIR'])
ready = Path('/tmp/.runorgs-ready')
WIDTH, HEIGHT = 1280, 800
KEYS = {
    'Enter': 'Return', 'Return': 'Return', 'Backspace': 'BackSpace', 'Delete': 'Delete',
    'Tab': 'Tab', 'Escape': 'Escape', 'ArrowLeft': 'Left', 'ArrowRight': 'Right',
    'ArrowUp': 'Up', 'ArrowDown': 'Down', 'PageUp': 'Prior', 'PageDown': 'Next',
    'Home': 'Home', 'End': 'End', ' ': 'space', 'Space': 'space', '.': 'period',
    '-': 'minus', '=': 'equal', '+': 'plus', '/': 'slash', ',': 'comma',
    **{'F'+str(i): 'F'+str(i) for i in range(1, 13)}
}


class Invalid(Exception):
    pass


def run(*args, text=None):
    sp.run(args, check=True, input=text.encode() if text is not None else b'',
           stdout=sp.DEVNULL, stderr=sp.DEVNULL, timeout=6)


def frame():
    from PIL import Image, ImageDraw
    from Xlib import X, display
    conn = display.Display()
    try:
        root = conn.screen().root
        pixels = root.get_image(0, 0, WIDTH, HEIGHT, X.ZPixmap, 0xffffffff)
        image = Image.frombytes('RGB', (WIDTH, HEIGHT), pixels.data, 'raw', 'BGRX')
        point = root.query_pointer()
        x, y = point.root_x, point.root_y
        ImageDraw.Draw(image).polygon([(x, y), (x+2, y+16), (x+6, y+11), (x+13, y+11)],
                                      fill='white', outline='black')
        out = BytesIO()
        image.save(out, format='JPEG', quality=82, subsampling=1)
        return {'jpeg': base64.b64encode(out.getvalue()).decode('ascii'),
                'width': WIDTH, 'height': HEIGHT}
    finally:
        conn.close()


def decode_input(event):
    kind = event['type']
    if kind == 'text':
        value = event['text']
        if not isinstance(value, str) or not 0 < len(value) <= 512 or re.search(r'[\x00-\x1f\x7f]', value):
            raise Invalid()
        # Keep the text off argv, out of ps, logs and the X clipboard.
        return ('type', '--clearmodifiers', '--delay', '2', '--file', '-'), value
    if kind == 'key':
        raw = event['key']
        key = KEYS.get(raw)
        if not key and re.fullmatch('[a-zA-Z0-9]', raw):
            key = raw.lower()
        if not key:
            raise Invalid()
        chord = [m for m in ('ctrl', 'alt', 'shift') if event.get(m) is True]
        return ('key', '--clearmodifiers', '+'.join([*chord, key])), None
    if kind in ('click', 'scroll', 'move', 'drag'):
        x, y = event['x'], event['y']
        if type(x) is not int or type(y) is not int or not (0 <= x < WIDTH and 0 <= y < HEIGHT):
            raise Invalid()
        action = ('mousemove', str(x), str(y))
        if kind == 'drag':
            a, b = event['toX'], event['toY']
            if (type(a) is not int or type(b) is not int or not (0 <= a < WIDTH and 0 <= b < HEIGHT)
                    or event.get('button', 1) != 1):
                raise Invalid()
            action += ('mousedown', '1', 'sleep', '0.06',
                       'mousemove', str((a+x)//2), str((b+y)//2), 'sleep', '0.06',
                       'mousemove', str(a), str(b), 'sleep', '0.06', 'mouseup', '1')
        if kind == 'click':
            button = event.get('button', 1)
            if type(button) is not int or not 1 <= button <= 3:
                raise Invalid()
            action += ('click', '--delay', '10', str(button))
        if kind == 'scroll':
            delta = event['delta']
            if type(delta) not in (int, float) or not math.isfinite(delta) or not delta:
                raise Invalid()
            action += ('click', '--delay', '12', '--repeat', str(min(5, math.ceil(abs(delta)/100))),
                       '5' if delta > 0 else '4')
        return action, None
    raise Invalid()


def input_events(events):
    if not isinstance(events, list) or not 1 <= len(events) <= 64:
        raise Invalid()
    commands = [decode_input(e) for e in events]
    for args, value in commands:
        run('xdotool', *args, text=value)
    return True


def selection():
    # Read only PRIMARY from the owner's active Firefox window. No CLIPBOARD,
    # document scraping or fallback to cached text. Selection is untrusted
    # until the owner has separately reviewed it in the host application.
    from Xlib import X, Xatom, display
    if not (runtime / 'owner').is_file():
        raise Invalid()
    conn = display.Display()
    try:
        screen = conn.screen()
        root = screen.root
        primary = Xatom.PRIMARY
        owner = conn.get_selection_owner(primary)
        if not owner:
            raise Invalid()

        def foreground():
            state = root.get_full_property(conn.intern_atom('_NET_ACTIVE_WINDOW'), Xatom.WINDOW)
            if not state or not len(state.value):
                raise Invalid()
            window = conn.create_resource_object('window', state.value[0])
            classes = window.get_wm_class() or ()
            if not any(name.lower() in ('firefox-esr', 'firefox') for name in classes):
                raise Invalid()
            pid = conn.intern_atom('_NET_WM_PID')
            app = window.get_full_property(pid, Xatom.CARDINAL)
            source = owner.get_full_property(pid, Xatom.CARDINAL)
            if not app or not source or len(app.value) != 1 or app.value != source.value:
                raise Invalid()
            if Path(os.readlink('/proc/'+str(app.value[0])+'/exe')).name not in ('firefox-esr', 'firefox'):
                raise Invalid()
            return window

        active = foreground()
        sink = root.create_window(0, 0, 1, 1, 0, X.CopyFromParent, X.InputOnly)
        prop = conn.intern_atom('_RUNORGS_SELECTION')
        utf8 = conn.intern_atom('UTF8_STRING')
        sink.convert_selection(primary, utf8, prop, X.CurrentTime)
        conn.flush()
        deadline = time.monotonic() + 1.5
        while time.monotonic() < deadline:
            if not conn.pending_events() and not select.select([conn], [], [], .05)[0]:
                continue
            event = conn.next_event()
            if event.type != X.SelectionNotify:
                continue
            if (event.requestor != sink or event.property != prop or event.selection != primary
                    or event.target != utf8 or conn.get_selection_owner(primary) != owner or foreground() != active):
                raise Invalid()
            value = sink.get_property(prop, utf8, 0, 4000, delete=True)
            if not value or value.bytes_after or value.property_type != utf8 or value.format != 8:
                raise Invalid()
            text = bytes(value.value).decode('utf-8').strip()
            if not text or len(text) > 4000 or re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', text):
                raise Invalid()
            return {'text':text}
        raise Invalid()
    finally:
        conn.close()


def focus(app, timeout=5):
    # Select using WM_CLASS only. No user-provided titles or text in arguments.
    deadline = time.monotonic() + timeout
    while True:
        try:
            windows = sp.run(['wmctrl', '-lx'], input=b'', capture_output=True, timeout=1)
        except sp.TimeoutExpired:
            # X11 may stall during a cold start. Retry this read only, never
            # replay owner input or application actions on a timeout.
            if time.monotonic() >= deadline:
                return False
            continue
        for line in reversed(windows.stdout.decode('utf-8', 'ignore').splitlines()):
            fields = line.split(maxsplit=4)
            if len(fields) >= 3 and app in fields[2].lower() and re.fullmatch('0x[0-9a-fA-F]+', fields[0]):
                run('wmctrl', '-ia', fields[0])
                if app != 'galculator':
                    run('wmctrl', '-ir', fields[0], '-b', 'add,maximized_vert,maximized_horz')
                return True
        if time.monotonic() >= deadline:
            return False
        time.sleep(.08)


def launch(app, *args):
    return sp.Popen([app, *args], stdin=sp.DEVNULL, stdout=sp.DEVNULL,
                    stderr=sp.DEVNULL, start_new_session=True)


def open_app(request):
    if request['app'] == 'editor':
        args = []
        result = {'title': 'Text editor'}
        if 'text' in request:
            text = request['text']
            if not isinstance(text, str) or len(text.encode('utf-8')) > 128000 or '\0' in text:
                raise Invalid()
            # Generated basename and directory descriptor exclude path inputs,
            # symlinks and overwriting the owner's changes.
            folder = os.open(Path.home() / 'Documents', os.O_DIRECTORY | os.O_NOFOLLOW)
            name = 'Draft-'+secrets.token_hex(5)+'.txt'
            try:
                fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
                             0o600, dir_fd=folder)
                with os.fdopen(fd, 'w', encoding='utf-8') as handle:
                    handle.write(text)
                    handle.flush()
                    os.fsync(fd)
            finally:
                os.close(folder)
            args.append(str(Path.home() / 'Documents' / name))
            result['filename'] = name
        launch('mousepad', *args)
        if not focus('mousepad'):
            raise Invalid()
        return result
    if request['app'] == 'calculator':
        if not focus('galculator', 0):
            launch('galculator')
            if not focus('galculator'):
                raise Invalid()
        expr = request.get('expression', '')
        number = r'[0-9]{1,16}(?:\.[0-9]{1,12})?'
        valid = bool(isinstance(expr, str) and re.fullmatch(number+r'[-+*/]'+number, expr))
        if valid:
            # Decimal operands only, sent to the calculator window.
            time.sleep(0.18)
            keys = {'.':'period', '-':'minus', '+':'plus', '*':'asterisk', '/':'slash'}
            run('xdotool', 'key', '--clearmodifiers', '--delay', '40', 'Escape',
                *(keys.get(c, c) for c in expr), 'Return')
        return {'title': 'Calculator', 'entered':valid}
    raise Invalid()


def keep_alive():
    while True:
        (runtime / 'heartbeat').touch()
        time.sleep(15)


def handle(req, browser, native=None):
    if req['op'] == 'ping':
        return {'ready': ready.exists()}
    if not ready.exists():
        raise Invalid()
    if browser:
        return browser.handle(req)
    if req['op'] == 'frame':
        return frame()
    if req['op'] in ('nativeOpen', 'nativeObserve', 'nativeAct'):
        return native.handle(req)
    # Manual interaction or an app switch invalidates the worker's snapshot.
    if native is not None:
        native.snapshot = None
    if req['op'] == 'input':
        return input_events(req['events'])
    if req['op'] == 'selection':
        return selection()
    if req['op'] == 'app':
        return open_app(req)
    raise Invalid()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--mode', choices=('control','browser'), required=True)
    mode = parser.parse_args().mode
    os.umask(0o077)
    browser = None
    native = None
    if mode == 'control':
        from native import Native
        native = Native()
        threading.Thread(target=keep_alive, daemon=True).start()
    else:
        from browser import Browser
        browser = Browser()
    while True:
        line = sys.stdin.buffer.readline(1024*1024)
        if not line or not line.endswith(b'\n'):
            break
        key = None
        try:
            req = json.loads(line)
            key = req['id']
            if type(key) not in (int, str) or len(str(key)) > 128:
                key = None
                raise Invalid()
            reply = {'id':key, 'ok':True, 'value':handle(req, browser, native)}
        except Exception:
            # Even printing an error stack could disclose input or a signed URL.
            reply = {'id':key, 'ok':False, 'error':'Firefox could not finish this step.' if browser
                     else 'The Linux desktop could not finish this step.'}
        print(json.dumps(reply, separators=(',', ':')), flush=True)
        req = line = reply = key = None


if __name__ == '__main__':
    main()
