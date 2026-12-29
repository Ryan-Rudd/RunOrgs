"""Small, replay-resistant control set for a fresh GTK document or calculation.

Only the new process and its verified foreground window are eligible. No file
chooser, window selector, keyboard chord or command comes from an assignment.
"""
import os
from pathlib import Path
import re
import secrets
import select
import stat
import subprocess as sp
import time

APPS = {'editor': 'mousepad', 'calculator': 'galculator'}
EDITOR = {'type': 'Type text', 'append': 'Append text', 'select': 'Select all',
          'undo': 'Undo', 'redo': 'Redo', 'save': 'Save document'}
CALC = {'expression': 'Enter calculation', **{'digit'+str(i): str(i) for i in range(10)},
        'decimal': 'Decimal point', 'plus': 'Add', 'minus': 'Subtract',
        'multiply': 'Multiply', 'divide': 'Divide', 'equals': 'Equals', 'clear': 'Clear'}
KEYS = {'decimal': 'period', 'plus': 'plus', 'minus': 'minus', 'multiply': 'asterisk',
        'divide': 'slash', 'equals': 'Return', 'clear': 'Escape'}
OPERATORS = {'.': 'period', '+': 'plus', '-': 'minus', '*': 'asterisk', '/': 'slash'}
NUMBER = r'[0-9]{1,10}(?:\.[0-9]{1,6})?'
SECRET = re.compile(r'\b(?:password|passcode|api[_ -]?key|secret|(?:access|refresh|id)[_ -]?token|otp|'
                    r'(?:one[_ -]?time|verification|security)[_ -]?code)\s*(?:[:=]|\bis\b)|'
                    r'\bsk-[\w-]{15,}|-----BEGIN [A-Z ]*PRIVATE KEY|authorization\s*:\s*bearer\b|'
                    r'https?://[^/\s]+@|https?://\S*[?#&](?:code|state|signature|session|token|key)=', re.I)


def require(valid):
    if not valid:
        raise ValueError('Unavailable control')


def arithmetic(value):
    require(isinstance(value, str) and len(value) <= 64)
    value = value.translate(str.maketrans({'×': '*', '÷': '/', '−': '-'})).strip(' ')
    require(re.fullmatch(NUMBER + r'(?: *[-+*/] *' + NUMBER + r'){1,6}', value))
    value = value.replace(' ', '')
    require(not re.search(r'/0+(?:\.0+)?(?=$|[-+*/])', value))
    return [OPERATORS.get(c, c) for c in value]


def document(value):
    require(isinstance(value, str) and len(value) <= 12000 and
            not re.search(r'[\x00-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]', value)
            and not SECRET.search(value))
    return value


def owner_mode():
    return (Path(os.environ['XDG_RUNTIME_DIR']) / 'owner').exists()


class Native:
    def __init__(self):
        self.proc = None
        self.snapshot = None

    def _active(self):
        from Xlib import Xatom
        require(not owner_mode() and self.proc.poll() is None)
        current = self.root.get_full_property(self.conn.intern_atom('_NET_ACTIVE_WINDOW'), Xatom.WINDOW)
        require(current and len(current.value) == 1)
        window = self.conn.create_resource_object('window', current.value[0])
        self._same_process(window)
        require(APPS[self.app] in [c.lower() for c in window.get_wm_class() or ()])
        require(Path(os.readlink('/proc/'+str(self.proc.pid)+'/exe')).name == APPS[self.app])
        if self.app == 'editor':
            title = window.get_full_property(self.conn.intern_atom('_NET_WM_NAME'), self.utf8)
            require(title and self.name in bytes(title.value).decode())
        require(self.window is None or self.window == window.id)
        return window.id

    def _same_process(self, window):
        from Xlib import Xatom
        pid = window.get_full_property(self.conn.intern_atom('_NET_WM_PID'), Xatom.CARDINAL)
        require(pid and len(pid.value) == 1 and pid.value[0] == self.proc.pid)

    def _keys(self, *keys):
        self._active()
        sp.run(['xdotool', 'key', '--clearmodifiers', '--delay', '28', *keys],
               check=True, stdin=sp.DEVNULL, stdout=sp.DEVNULL, stderr=sp.DEVNULL, timeout=5)
        self._active()

    def _events(self):
        end = time.monotonic() + 1.2
        while time.monotonic() < end:
            if self.conn.pending_events() or select.select([self.conn], [], [], .04)[0]:
                yield self.conn.next_event()
        raise ValueError()

    def _claim(self):
        from Xlib import X
        self.sink.set_selection_owner(self.clip, X.CurrentTime)
        self.conn.sync()
        require(self.conn.get_selection_owner(self.clip) == self.sink)

    def _paste(self, value):
        # An ephemeral guest-only X selection. Offer plain text to this exact
        # Mousepad process. Never send document text on argv or to the host.
        from Xlib import X, Xatom, protocol
        self._claim()
        self._keys('ctrl+v')
        targets = self.conn.intern_atom('TARGETS')
        for event in self._events():
            if event.type != X.SelectionRequest or event.selection != self.clip:
                continue
            self._active()
            self._same_process(event.requestor)
            prop = event.property
            if event.target == targets:
                event.requestor.change_property(prop, Xatom.ATOM, 32, [self.utf8])
            elif event.target == self.utf8:
                event.requestor.change_property(prop, self.utf8, 8, value.encode())
            else:
                prop = X.NONE
            event.requestor.send_event(protocol.event.SelectionNotify(time=event.time,
                requestor=event.requestor, selection=self.clip, target=event.target, property=prop))
            self.conn.flush()
            if event.target == self.utf8:
                time.sleep(.06)
                return

    def _read(self):
        # Clear any previous selection first. Accept only a newly acquired
        # selection from the verified app, then relinquish it on channel exit.
        from Xlib import X
        self._claim()
        self._keys(*(['ctrl+a', 'ctrl+c'] if self.app == 'editor' else ['ctrl+c']))
        end = time.monotonic() + .25
        while self.conn.get_selection_owner(self.clip) == self.sink:
            if time.monotonic() >= end:
                require(self.app == 'editor')
                return ''
            time.sleep(.015)
        owner = self.conn.get_selection_owner(self.clip)
        self._same_process(owner)
        prop = self.conn.intern_atom('_RUNORGS_NATIVE')
        self.sink.convert_selection(self.clip, self.utf8, prop, X.CurrentTime)
        self.conn.flush()
        for event in self._events():
            if event.type != X.SelectionNotify:
                continue
            self._active()
            require(event.requestor == self.sink and event.property == prop and event.selection == self.clip
                    and event.target == self.utf8 and self.conn.get_selection_owner(self.clip) == owner)
            value = self.sink.get_property(prop, self.utf8, 0, 12000, delete=True)
            require(value and not value.bytes_after and value.format == 8)
            self._claim()
            text = bytes(value.value).decode()
            if self.app == 'calculator':
                require(re.fullmatch(r'[-+−]?[0-9., ]+(?:[eE][-+]?[0-9]+)?', text) and len(text) <= 80)
                return text.strip()
            if not self.selected:
                self._keys('ctrl+End')
            return document(text)

    def _open(self, app):
        require(app in APPS and not owner_mode())
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
            self.proc.wait(timeout=2)
        self.window = self.snapshot = None
        self.app = app
        self.saved = self.selected = False
        self.history = {''}
        args = [APPS[app]]
        if app == 'editor':
            self.name = 'Draft-' + secrets.token_hex(5) + '.txt'
            folder = Path.home() / 'Documents'
            require(stat.S_ISDIR(folder.lstat().st_mode))
            self.path = folder / self.name
            require(not os.path.lexists(self.path))
            args.extend(['--disable-server', str(self.path)])
        # Ignore owner shortcuts, plugins, session restore and calculator mode.
        env = dict(os.environ, GSETTINGS_BACKEND='memory',
                   XDG_CONFIG_HOME=os.environ['XDG_RUNTIME_DIR']+'/native-config')
        self.proc = sp.Popen(args, env=env, stdin=sp.DEVNULL, stdout=sp.DEVNULL,
                             stderr=sp.DEVNULL, start_new_session=True)
        end = time.monotonic() + 5
        while self.window is None:
            require(time.monotonic() < end and self.proc.poll() is None and not owner_mode())
            time.sleep(.08)
            try:
                self.window = self._active()
            except ValueError:
                pass
        time.sleep(.15)
        if app == 'calculator':
            self._keys('Escape')
        self.value = self._read()
        require(self.value == ('' if app == 'editor' else '0'))

    def _save(self):
        require(self.value.strip() and not self.saved and not os.path.lexists(self.path))
        require(stat.S_ISDIR(self.path.parent.lstat().st_mode))
        self._keys('ctrl+s')
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            self._active()
            if self.path.exists():
                fd = os.open(self.path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
                with os.fdopen(fd, 'rb') as handle:
                    statinfo = os.fstat(fd)
                    require(stat.S_ISREG(statinfo.st_mode) and statinfo.st_nlink == 1)
                    if handle.read(48001) == self.value.encode():
                        self.saved = True
                        return
            time.sleep(.05)
        raise ValueError()

    def _edit(self, key, text):
        expected = self.value
        if key in ('type', 'append'):
            require(document(text))
            expected = document(('' if self.selected and key == 'type' else self.value) + text)
            if key == 'append' and self.selected:
                self._keys('ctrl+End')
            self._paste(text)
        elif key in ('undo','redo'):
            self._keys('ctrl+z' if key == 'undo' else 'ctrl+shift+z')
            expected = None
        elif key == 'save':
            self._save()
        self.selected = key == 'select'
        current = self._read()
        require(current in self.history if expected is None else current == expected)
        self.history.add(current)
        self.value = current

    def _calculate(self, key, text):
        if key == 'expression':
            self._keys('Escape', *arithmetic(text))
        else:
            self._keys(key[-1] if key.startswith('digit') else KEYS[key])
        self.value = self._read()

    def _request(self, req):
        op = req['op']
        if op == 'nativeOpen':
            require(set(req) <= {'op','id','app'})
            self._open(req['app'])
        else:
            require(self.snapshot and self.window and not owner_mode())
            if op == 'nativeObserve':
                require(set(req) <= {'op','id'})
                require(self._read() == self.value)
            else:
                require(op == 'nativeAct' and not self.saved and req['snapshot'] == self.snapshot)
                key = req['controlId']
                require(key in (EDITOR if self.app == 'editor' else CALC))
                text = key in ('type','append','expression')
                require(set(req) <= {'op','id','controlId','snapshot','text'} and ('text' in req) == text)
                self.snapshot = None
                require(self._read() == self.value)
                if self.app == 'editor':
                    self._edit(key,req.get('text'))
                else:
                    self._calculate(key,req.get('text'))
        self._active()
        self.snapshot = secrets.token_hex(16)
        labels = {} if self.saved else EDITOR if self.app == 'editor' else CALC
        result = {'app':self.app, 'snapshot':self.snapshot,
                  'controls':[{'id':key, 'label':label, 'kind':'text' if key in ('type','append','expression') else 'button'}
                              for key,label in labels.items()]}
        if self.app == 'editor':
            result.update(title='Text Editor', saved=self.saved, text=self.value)
            if self.saved:
                result.update(filename=self.name)
        else:
            result.update(title='Calculator', text='Display: '+self.value, display=self.value)
        return result

    def handle(self, req):
        from Xlib import X, display
        require(not owner_mode())
        self.conn = display.Display()
        try:
            self.root = self.conn.screen().root
            self.sink = self.root.create_window(0, 0, 1, 1, 0, X.CopyFromParent, X.InputOnly)
            self.clip = self.conn.intern_atom('CLIPBOARD')
            self.utf8 = self.conn.intern_atom('UTF8_STRING')
            return self._request(req)
        finally:
            self.conn.close()
