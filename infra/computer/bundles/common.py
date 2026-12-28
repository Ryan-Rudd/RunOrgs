"""Shared X11 window and bounded employee file picker for offline applications."""
from contextlib import contextmanager
from functools import lru_cache
from itertools import islice
import os
import secrets
import stat

from PIL import Image, ImageDraw, ImageFont
from Xlib import X, XK, Xutil, display

WIDTH, HEIGHT, SIDE = 1024, 650, 250
INK, MUTED, BORDER, BLUE = "#172737", "#566b7f", "#dde4eb", "#1559ae"
FOLDERS = ("Documents", "Pictures", "Downloads", "Shared", "Projects", "Work", "Desktop")
MAX_BYTES = 4 * 1024 * 1024


@contextmanager
def directory(folder):
    if folder not in FOLDERS:
        raise ValueError("Choose an employee folder.")
    fd = os.open("/home/employee/" + folder, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        yield fd
    finally:
        os.close(fd)


def regular(info):
    return stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_uid == os.getuid()


def files(extensions):
    for folder in FOLDERS:
        try:
            with directory(folder) as parent:
                with os.scandir(parent) as listing:
                    for item in listing:
                        if item.name.startswith(".") or not item.name.isprintable():
                            continue
                        if item.name.lower().endswith(extensions) and regular(item.stat(follow_symlinks=False)):
                            yield folder + "/" + item.name
        except OSError:
            continue


def read_file(path, limit):
    folder, name = path.split("/", 1)
    if "/" in name or name.startswith("."):
        raise ValueError("Choose a visible employee file.")
    with directory(folder) as parent:
        fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=parent)
        with os.fdopen(fd, "rb") as source:
            if not regular(os.fstat(fd)):
                raise ValueError("Linked files are unsupported.")
            data = source.read(limit + 1)
    if len(data) > limit:
        raise ValueError("This file exceeds the input size limit.")
    return data


def export(folder, prefix, suffix, data):
    if len(data) > MAX_BYTES:
        raise ValueError("Output exceeds 4 MiB. Reduce the size and try again.")
    name = prefix + "-" + secrets.token_hex(5) + suffix
    with directory(folder) as parent:
        fd = os.open(name, os.O_WRONLY | os.O_EXCL | os.O_CREAT | os.O_NOFOLLOW, 0o600, dir_fd=parent)
        with os.fdopen(fd, "wb") as target:
            target.write(data)
    return folder + "/" + name


@lru_cache(maxsize=16)
def font(size, style):
    family = {"normal": "Sans", "bold": "Sans-Bold", "mono": "SansMono"}[style]
    return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVu" + family + ".ttf", size)


class Window:
    """Fixed-size guest window. Every widget also has a keyboard command."""
    def __init__(self):
        self.display = display.Display()
        screen = self.display.screen()
        self.window = screen.root.create_window(
            80, 50, WIDTH, HEIGHT, 0, screen.root_depth, X.InputOutput, X.CopyFromParent,
            background_pixel=screen.white_pixel, event_mask=X.ExposureMask | X.ButtonPressMask | X.KeyPressMask)
        self.window.set_wm_name(self.title)
        self.window.set_wm_class("runorgs", self.title)
        self.window.set_wm_normal_hints(flags=Xutil.PMinSize | Xutil.PMaxSize, min_width=WIDTH,
                                        min_height=HEIGHT, max_width=WIDTH, max_height=HEIGHT)
        self.close = self.display.intern_atom("WM_DELETE_WINDOW")
        self.window.set_wm_protocols([self.close])
        self.gc = self.window.create_gc()
        self.window.map()
        self.status = self.help
        self.index = self.first = 0
        self.refresh()

    def refresh(self):
        self.paths = sorted(islice(files(self.extensions), 1000), key=str.casefold)
        self.index = self.first = 0

    def label(self, x, y, value, size=14, color=INK, style="normal", width=None):
        face = font(size, style)
        if width and face.getlength(value) > width:
            while value and face.getlength(value + "…") > width:
                value = value[:-1]
            value += "…"
        self.draw.text((x, y), value, font=face, fill=color, anchor="lm")

    def button(self, x, width, text, action, primary=False, enabled=True):
        bounds = (x, 14, x + width, 48)
        self.draw.rounded_rectangle(bounds, 7, fill=BLUE if primary and enabled else "#ffffff",
                                    outline=BLUE if primary and enabled else BORDER)
        color = ("white" if primary else INK) if enabled else "#98a6b7"
        self.draw.text((x + width // 2, 31), text, font=font(13, "bold"), fill=color, anchor="mm")
        if enabled:
            self.buttons.append((bounds, action))

    def paint(self):
        self.canvas = Image.new("RGB", (WIDTH, HEIGHT), "white")
        self.draw = ImageDraw.Draw(self.canvas)
        self.buttons = []
        self.draw.rectangle((0, 61, SIDE, 611), "#f6f8fb")
        self.draw.line((SIDE, 0, SIDE, 611), BORDER)
        self.draw.line((0, 61, WIDTH, 61), BORDER)
        self.draw.line((0, 611, WIDTH, 611), BORDER)
        self.label(16, 30, self.title, 18, style="bold")
        self.button(153, 82, "Refresh", self.refresh)
        self.label(16, 84, f"Files   {len(self.paths)}", 12, MUTED, "bold")
        if not self.paths:
            self.label(16, 119, "No matching files", 14, MUTED)
        for row, path in enumerate(self.paths[self.first:self.first + 11]):
            i, y = self.first + row, 103 + row * 45
            folder, name = path.split("/", 1)
            if i == self.index:
                self.draw.rounded_rectangle((8, y, SIDE - 8, y + 44), 6, fill="#dceaff")
            self.label(17, y + 14, name, 13, INK, "bold", SIDE - 38)
            self.label(17, y + 31, folder, 12, MUTED)
        self.body()
        self.label(16, 631, self.status, 13, MUTED, width=WIDTH - 32)
        # A 24-bit Xvfb display stores one BGRX word per pixel. Keep requests below 256 KiB.
        for y in range(0, HEIGHT, 48):
            tile = self.canvas.crop((0, y, WIDTH, min(y + 48, HEIGHT)))
            self.window.put_image(self.gc, 0, y, WIDTH, tile.height, X.ZPixmap, 24, 0, tile.tobytes("raw", "BGRX"))
        self.display.flush()

    def move(self, step):
        self.index = max(0, min(len(self.paths) - 1, self.index + step))
        self.first = min(self.index, max(self.first, self.index - 10))

    def key(self, key):
        if key == "F5":
            self.refresh()
        elif key in ("Up", "Down"):
            self.move(1 if key == "Down" else -1)
        elif key == "Return" and self.paths:
            self.choose(self.paths[self.index])
        else:
            self.shortcut(key)

    def click(self, x, y, button):
        if button in (4, 5):
            if x < SIDE:
                self.move(1 if button == 5 else -1)
            else:
                self.shortcut("Next" if button == 5 else "Prior")
        elif button == 1:
            for (x0, y0, x1, y1), action in self.buttons:
                if x0 <= x <= x1 and y0 <= y <= y1:
                    return action()
            if x < SIDE and 103 <= y < 598:
                index = self.first + (y - 103) // 45
                if index < len(self.paths):
                    self.index = index
                    self.choose(self.paths[index])

    def run(self):
        self.paint()
        self.display.sync()
        print("ready", flush=True)
        while True:
            event = self.display.next_event()
            if event.type == X.ClientMessage and event.data[1][0] == self.close:
                break
            try:
                if event.type == X.ButtonPress:
                    self.click(event.event_x, event.event_y, event.detail)
                elif event.type == X.KeyPress:
                    symbol = self.display.keycode_to_keysym(event.detail, 0)
                    if symbol == XK.XK_Escape:
                        break
                    key = next((name for name in ("F5", "Up", "Down", "Left", "Right", "Return", "Next", "Prior")
                                if symbol == XK.string_to_keysym(name)), XK.keysym_to_string(symbol))
                    self.key(key)
                elif event.type != X.Expose or event.count:
                    continue
            except OSError:
                self.status = "Could not access the file. Refresh the list and check available space."
            except ValueError as error:
                self.status = str(error)
            self.paint()
        self.display.close()
