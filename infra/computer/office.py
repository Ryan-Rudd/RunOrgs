"""Visible, employee-local LibreOffice automation. No shell, TCP listener or model-provided UNO commands."""
import fcntl
import os
from contextlib import contextmanager
from pathlib import Path
import stat
import subprocess
import time
from zipfile import ZipFile, BadZipFile
from xml.etree import ElementTree as ET

HOME = Path("/home/employee")
FOLDERS = {"Desktop", "Documents", "Downloads", "Pictures", "Projects", "Shared", "Work"}
TYPES = {".ods": ("scalc", "calc8", "spreadsheet"),
         ".odt": ("swriter", "writer8", "text"),
         ".odp": ("simpress", "impress8", "presentation")}
PIPE = "pipe,name=runorgs_employee_office;urp;StarOffice.ComponentContext"
MAX_BYTES = 4 * 1024 * 1024
MAX_CELLS = 20000
_PREFS = b"""<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
<item oor:path="/org.openoffice.Office.Common/Misc">
<prop oor:name="ShowTipOfTheDay" oor:op="fuse"><value>false</value></prop>
<prop oor:name="CrashReport" oor:op="fuse"><value>false</value></prop>
</item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting">
<prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop>
<prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop>
</item></oor:items>"""


def _location(name, create):
    if not isinstance(name, str) or len(name) > 512:
        raise ValueError("Invalid office filename.")
    parts = name.split("/")
    if (len(parts) < 2 or parts[0] not in FOLDERS or
            any(not p or p.startswith(".") or not p.isprintable() or "\\" in p or ":" in p for p in parts)):
        raise ValueError("Choose an employee document folder.")
    folder = HOME
    for part in parts[:-1]:
        folder /= part
        if not stat.S_ISDIR(folder.lstat().st_mode):
            raise ValueError("Use an existing folder without links.")
    path = folder / parts[-1]
    if path.suffix.lower() not in TYPES:
        raise ValueError("Choose a supported OpenDocument file.")
    try:
        info = path.lstat()
    except FileNotFoundError:
        if create:
            return path
        raise ValueError("Office file not found.") from None
    if create:
        raise ValueError("An office file already exists at this location.")
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > MAX_BYTES:
        raise ValueError("Unsupported office file or link.")
    return path


def _check_package(path):
    """Limit the automation bridge to simple, passive ODF files."""
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        with os.fdopen(fd, "rb") as stream, ZipFile(stream) as package:
            items = package.infolist()
            names = {item.filename for item in items}
            if (len(items) > 512 or len(items) != len(names) or "content.xml" not in names or
                    sum(entry.file_size for entry in items) > 16 * 1024 * 1024):
                raise ValueError("Invalid or oversized OpenDocument package.")
            mime = b"application/vnd.oasis.opendocument." + TYPES[path.suffix.lower()][2].encode()
            if package.read("mimetype") != mime:
                raise ValueError("The file type does not match its name.")
            for item in items:
                name = item.filename.lower()
                if (item.flag_bits & 1 or name.startswith(("/", "basic/", "scripts/", "object")) or
                        ".." in name.split("/") or "\\" in name or stat.S_ISLNK(item.external_attr >> 16)):
                    raise ValueError("Active or encrypted office content is unsupported.")
                if name not in {"content.xml", "styles.xml", "settings.xml", "meta.xml"}:
                    continue
                data = package.read(item)
                if b"<!DOCTYPE" in data or b"<!ENTITY" in data or b"\0" in data:
                    raise ValueError("External entities are not supported.")
                for node in ET.fromstring(data).iter():
                    if node.tag.rsplit("}", 1)[-1] in {"script", "event-listener", "dde-link", "applet", "plugin"}:
                        raise ValueError("Active office content is unsupported.")
                    for key, value in node.attrib.items():
                        attr = key.rsplit("}", 1)[-1]
                        if attr == "formula":
                            raise ValueError("Open a values-only document.")
                        if attr == "href" and not (value.startswith("#") or
                                (value.startswith("Pictures/") and value in names and "%" not in value)):
                            raise ValueError("External links are not supported.")
    except (KeyError, BadZipFile, ET.ParseError) as exc:
        raise ValueError("Invalid OpenDocument package.") from exc


def _connect():
    import uno
    from com.sun.star.connection import NoConnectException

    context = uno.getComponentContext()
    resolver = context.ServiceManager.createInstanceWithContext("com.sun.star.bridge.UnoUrlResolver", context)
    for attempt in range(260):
        try:
            remote = resolver.resolve("uno:" + PIPE)
            return remote.ServiceManager.createInstanceWithContext("com.sun.star.frame.Desktop", remote), remote
        except NoConnectException:
            if attempt == 0:
                profile = HOME / ".runorgs-office"
                for directory in (profile, profile / "user"):
                    directory.mkdir(mode=0o700, exist_ok=True)
                    if not stat.S_ISDIR(directory.lstat().st_mode):
                        raise ValueError("Unsafe office profile.")
                prefs = profile / "user" / "registrymodifications.xcu"
                try:
                    with prefs.open("xb") as output:
                        output.write(_PREFS)
                except FileExistsError:
                    if not stat.S_ISREG(prefs.lstat().st_mode):
                        raise ValueError("Unsafe office preferences.") from None
                subprocess.Popen([
                    "/usr/bin/libreoffice", "--nologo", "--nodefault", "--norestore", "--nofirststartwizard",
                    "-env:UserInstallation=" + profile.as_uri(), "--accept=" + PIPE,
                ], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                   start_new_session=True)
            time.sleep(.1)
    raise RuntimeError("LibreOffice did not become ready on the employee display.")


def _props(**options):
    import uno
    properties = []
    for name, value in options.items():
        prop = uno.createUnoStruct("com.sun.star.beans.PropertyValue")
        prop.Name = name
        prop.Value = value
        properties.append(prop)
    return tuple(properties)


def _window(doc):
    frame = doc.CurrentController.Frame
    frame.ContainerWindow.setVisible(True)
    frame.activate()
    frame.ContainerWindow.toFront()
    return frame


@contextmanager
def _office_lock():
    lock = os.open("/tmp/runtime/office.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    with os.fdopen(lock, "r+b") as mutex:
        fcntl.flock(mutex, fcntl.LOCK_EX)
        yield


def _load(desktop, source, **options):
    import uno
    props = _props(Hidden=False, Silent=True, MacroExecutionMode=uno.Any("short", 0),
                   UpdateDocMode=uno.Any("short", 0), **options)
    doc = desktop.loadComponentFromURL(source, "_blank", 0, props)
    if doc is None:
        raise RuntimeError("LibreOffice could not open the requested file.")
    return doc


def launch_office(app):
    """Open a blank document in the same visible session used for file operations."""
    if app not in {"calc", "writer", "impress"}:
        raise ValueError("Unsupported office application.")
    with _office_lock():
        desktop, _ = _connect()
        _window(_load(desktop, "private:factory/s" + app))
    return {}


def _text(value, limit):
    if not isinstance(value, str) or len(value) > limit or any(ord(c) < 32 and c not in "\n\r\t" for c in value):
        raise ValueError("Invalid office text.")
    return value


def _matrix(rows):
    if not isinstance(rows, list) or not rows or not all(isinstance(row, list) for row in rows):
        raise ValueError("Supply spreadsheet rows.")
    width = max(map(len, rows))
    if not 1 <= width <= 128 or len(rows) * width > MAX_CELLS:
        raise ValueError("Spreadsheet is empty or too large.")
    data = tuple(tuple(_text(v, 32767) for v in row) + ("",) * (width - len(row)) for row in rows)
    if sum(len(s.encode()) for row in data for s in row) > 1024 * 1024:
        raise ValueError("Spreadsheet text exceeds 1 MiB.")
    return data


def _write_sheet(doc, rows):
    sheet = doc.Sheets.getByIndex(0)
    last = len(rows[0]) - 1
    area = sheet.getCellRangeByPosition(0, 0, last, len(rows) - 1)
    # XCellRangeData receives literal strings. Never assign Formula or FormulaArray.
    area.setDataArray(rows)
    if len(rows) > 1:
        title = sheet.getCellRangeByPosition(0, 0, last, 0)
        title.CharWeight = 150.0
        title.CellBackColor = 0xE4ECFA
        title.CharColor = 0x172A44
        title.Rows.Height = 720
    for index in range(last + 1):
        length = max(len(row[index]) for row in rows)
        sheet.Columns.getByIndex(index).Width = max(3000, min(9200, length * 215 + 680))
    doc.CurrentController.setActiveSheet(sheet)
    doc.CurrentController.select(sheet.getCellByPosition(0, 0))


def _read_sheet(doc, remote):
    frame = _window(doc)
    if not doc.isReadonly():
        # Flush the in-place Calc editor via its UI command before reading the model.
        dispatch = remote.ServiceManager.createInstanceWithContext("com.sun.star.frame.DispatchHelper", remote)
        dispatch.executeDispatch(frame, ".uno:Save", "", 0, ())
        if doc.isModified():
            doc.store()
    sheet = doc.Sheets.getByIndex(0)
    cursor = sheet.createCursor()
    cursor.gotoEndOfUsedArea(False)
    end = cursor.RangeAddress
    if end.EndColumn >= 128 or (end.EndColumn + 1) * (end.EndRow + 1) > MAX_CELLS:
        raise ValueError("Spreadsheet exceeds the read limit.")
    data = sheet.getCellRangeByPosition(0, 0, end.EndColumn, end.EndRow).getDataArray()
    rows = [[str(int(v)) if isinstance(v, float) and v.is_integer() else str(v) for v in row] for row in data]
    _matrix(rows)
    return {"rows": rows}


def office(req):
    op, name = req.get("op"), req.get("name")
    if op not in {"spreadsheet", "document", "readSheet", "open"}:
        raise ValueError("Unsupported office operation.")
    create = op in {"spreadsheet", "document"}
    with _office_lock():
        path = _location(name, create)
        ext = path.suffix.lower()
        if (op in {"spreadsheet", "readSheet"} and ext != ".ods") or (op == "document" and ext != ".odt"):
            raise ValueError("Incorrect document extension.")
        if op == "spreadsheet":
            rows = _matrix(req.get("rows"))
        elif op == "document":
            text = _text(req.get("text"), 250000)
        else:
            _check_package(path)
        desktop, remote = _connect()
        import uno
        url = uno.systemPathToFileUrl(str(path))
        app, file_filter, _ = TYPES[ext]
        docs = desktop.Components.createEnumeration()
        doc = None
        while docs.hasMoreElements():
            current = docs.nextElement()
            if hasattr(current, "getURL") and current.getURL() == url:
                if create:
                    raise ValueError("A file with this name is already open.")
                doc = current
                break
        if doc is None:
            doc = _load(desktop, "private:factory/" + app) if create else _load(desktop, url, FilterName=file_filter)
        if create:
            try:
                if op == "spreadsheet":
                    _write_sheet(doc, rows)
                else:
                    doc.Text.String = text
                _location(name, True)
                doc.storeAsURL(url, _props(FilterName=file_filter, Overwrite=False))
            except Exception:
                doc.close(True)
                raise
        if op == "readSheet":
            return _read_sheet(doc, remote)
        _window(doc)
        return {"name": name}

def _logout():
    # Connect only to a running instance. Do not start Office at shutdown.
    import uno
    context = uno.getComponentContext()
    resolver = context.ServiceManager.createInstanceWithContext("com.sun.star.bridge.UnoUrlResolver", context)
    remote = resolver.resolve("uno:" + PIPE)
    desktop = remote.ServiceManager.createInstanceWithContext("com.sun.star.frame.Desktop", remote)
    docs = desktop.Components.createEnumeration()
    while docs.hasMoreElements():
        doc = docs.nextElement()
        if doc.hasLocation() and not doc.isReadonly() and doc.isModified():
            doc.store()
    desktop.terminate()


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["logout"]:
        _logout()
