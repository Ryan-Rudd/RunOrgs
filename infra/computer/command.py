"""Framed commands over Docker exec. No shell, host paths or network listener."""
import base64
import io
import json
import os
from pathlib import Path
import re
import subprocess as sp
import sys
import time
flavor = os.getenv('RUNORGS_FLAVOR')
if flavor != 'headless':
    from PIL import ImageGrab, ImageDraw
from apps import CATALOG, launch_app, manage_app, optional_apps

home = Path.home()
os.umask(0o077)
for _ in range(160):
    if Path("/tmp/runtime/ready").exists():
        break
    time.sleep(.05)
else:
    raise SystemExit("Session unavailable")
if flavor != 'headless':
    os.environ["DBUS_SESSION_BUS_ADDRESS"] = Path("/tmp/runtime/bus").read_text()

def launch(*args):
    sp.Popen(args, stdin=sp.DEVNULL, stdout=sp.DEVNULL, stderr=sp.DEVNULL, start_new_session=True)

def x(*args):
    return sp.check_output(["xdotool", *map(str, args)], timeout=8, stderr=sp.DEVNULL).decode()

def command(q):
    op = q["op"]
    if op == "ping":
        return {"ready": True}
    if flavor:
        from health import inventory, status
        if op == 'health':
            return status()
        if op == 'apps':
            return {'apps':inventory()}
        if op == 'transformCsv':
            from bundles.structured_data import transform
            if not any(a['id']=='structured-data' and a['ready'] for a in inventory()):
                raise ValueError("Install Structured Data first.")
            return transform(q)
        if flavor == 'headless' and op not in ('list','read','write'):
            raise ValueError("Desktop not available.")
        if op == 'buildTypeScript' and flavor in ('development','data'):
            from project import build
            return build(q)
        if op == 'app' and q['app'] in ('terminal','vector'):
            if not any(a['id']==q['app'] and a['ready'] for a in inventory()):
                raise ValueError("Application unavailable.")
            launch('xterm' if q['app']=='terminal' else 'inkscape')
            return {}
    if op == "apps":
        apps = []
        for app, package, title in [
            ("browser","firefox-esr","Firefox ESR"), ("writer","libreoffice-writer","LibreOffice Writer"),
            ("calc","libreoffice-calc","LibreOffice Calc"), ("impress","libreoffice-impress","LibreOffice Impress"),
            ("files","thunar","Thunar"), ("editor","mousepad","Mousepad"), ("calculator","galculator","Calculator"),
            ("pdf","evince","Document Viewer"), ("archive","xarchiver","Xarchiver"),
            ("screenshot","xfce4-screenshooter","Screenshot")]:
            metadata = sp.check_output(["dpkg-query","-W","-f=${Version}\\n${Installed-Size}\\n${Maintainer}",package]).decode().splitlines()
            apps.append(dict(id=app,name=title,version=metadata[0],size=int(metadata[1])*1024,publisher=metadata[2].split("<")[0].strip()))
        return {"apps":apps + optional_apps()}
    if op in ("installApp", "removeApp"):
        return manage_app(op, q["app"])
    if op == "frame":
        screen = ImageGrab.grab(xdisplay=":99")
        pos = x("getmouselocation", "--shell").splitlines()
        a, b = [int(p.split("=")[1]) for p in pos[:2]]
        ImageDraw.Draw(screen).polygon([(a,b),(a,b+16),(a+4,b+12),(a+7,b+18),(a+10,b+16),(a+7,b+11),(a+13,b+11)],fill="white",outline="black")
        w = min(1280, max(160, int(q.get("width",1280))))
        if w < 1280:
            screen = screen.resize((w, round(w*800/1280)))
        data = io.BytesIO()
        screen.save(data, "JPEG", quality=min(95, max(25,int(q.get("quality",72)))))
        return {"image":base64.b64encode(data.getvalue()).decode(), "width":1280, "height":800}
    if op == "input":
        kind = q["kind"]
        if kind == "text":
            sp.run(["xdotool","type","--clearmodifiers","--delay","3","--file","-"], input=q["text"].encode(), check=True, timeout=25)
        elif kind == "key" and re.fullmatch(r"[a-zA-Z0-9_+]{1,80}",q["key"]):
            x("key", "--clearmodifiers", q["key"])
        elif kind in ("move","down","up","click","scroll"):
            x("mousemove",int(q["x"]),int(q["y"]))
            if kind != "move":
                x({"down":"mousedown","up":"mouseup","click":"click","scroll":"click"}[kind],int(q.get("button",1)))
        else:
            raise ValueError()
    elif op == "app":
        if q["app"] in CATALOG:
            return launch_app(q["app"])
        if q["app"] in ("writer","calc","impress"):
            from office import launch_office
            return launch_office(q["app"])
        launch({"editor":"mousepad","files":"thunar","browser":"firefox-esr","calculator":"galculator",
                "pdf":"evince","archive":"xarchiver",
                "screenshot":"xfce4-screenshooter"}[q["app"]])
    elif op in ("list","read","write","open"):
        name = q["path"]
        path = home / name
        if name and (not re.match(r"^(Documents|Desktop|Downloads|Work|Shared|Projects|Pictures)(/|$)",name)
                     or path.resolve() != path or ".." in path.parts):
            raise ValueError()
        if op == "list":
            return {"files":[{"path":str(p.relative_to(home)),"directory":p.is_dir(),"size":p.stat().st_size,
                              "updated":int(p.stat().st_mtime*1000)}
                             for p in sorted(path.iterdir()) if not p.is_symlink() and not p.name.startswith(".")
                             and (name or p.name in ("Documents","Desktop","Downloads","Work","Shared","Projects","Pictures"))
                             and (p.is_dir() or p.is_file())][:1000]}
        if op == "read" and path.is_file() and path.stat().st_size <= 4194304:
            return {"content":base64.b64encode(path.read_bytes()).decode()}
        if op == "write":
            with path.open("xb") as f:
                f.write(base64.b64decode(q["content"],validate=True))
        elif op == "open" and path.suffix.lower() in (".txt",".md",".html",".csv",".pdf",".htm"):
            launch({".pdf":"evince",".html":"firefox-esr",".htm":"firefox-esr"}.get(path.suffix.lower(),"mousepad"),str(path))
        elif op == "open":
            from office import office
            return office({"op":"open","name":name})
        else:
            raise ValueError()
    elif op in ("spreadsheet","readSheet","document"):
        from office import office
        return office(q)
    else:
        raise ValueError()
    return {}

for line in sys.stdin:
    try:
        result = command(json.loads(line))
        print(json.dumps(result), flush=True)
    except Exception as error:
        print(json.dumps({"error":type(error).__name__}), flush=True)
