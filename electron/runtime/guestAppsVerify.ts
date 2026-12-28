// Loaded into the guest over the same fixed Docker exec bridge as app control.
// Never verify an existing document by its window alone. LibreOffice can reuse
// an already-open model for the same URL, including its unsaved editor state.
export const verifyArtifact = String.raw`
import hashlib, os, stat, tempfile
from pathlib import Path

def checked_total(rows, check):
    from decimal import Decimal
    import re
    def number(i):
        value=rows[i-1][check["column"]-1]
        if not re.fullmatch(r"[+-]?[0-9]{1,18}(?:\.[0-9]{1,6})?",value):
            raise ValueError("Use plain decimal amounts.")
        return Decimal(value)
    start,end=check["firstRow"],check["lastRow"]
    if sum(number(n) for n in range(start,end+1))!=number(check["totalRow"]):
        raise ValueError("Total does not match.")

def artifact_bytes(name):
    path=office._location(name,False)
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,"rb") as stream:
        info=os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_nlink!=1:
            raise ValueError("Unsafe artifact.")
        data=stream.read(4194305)
        if not data or len(data)>4194304 or len(data)!=info.st_size:
            raise ValueError("Invalid artifact size.")
        return data

def reopen_artifact(desktop,name,expected,sheet,digest=None,check=None):
    extension=".ods" if sheet else ".odt"
    if not name.lower().endswith(extension):
        raise ValueError("Incorrect document extension.")
    data=artifact_bytes(name)
    if digest and hashlib.sha256(data).hexdigest()!=digest:
        raise ValueError("Saved file changed.")
    # /tmp is guest tmpfs. Copy the exact bytes to a new, private URL so
    # LibreOffice actually decodes what was saved without closing the user's view.
    with tempfile.TemporaryDirectory(dir="/tmp",prefix="runorgs-verify-") as folder:
        copy=Path(folder)/("check"+extension)
        copy.write_bytes(data)
        office._check_package(copy)
        options=office._props(Hidden=True,ReadOnly=True,Silent=True,
                              FilterName="calc8" if sheet else "writer8",
                              MacroExecutionMode=uno.Any("short",0),
                              UpdateDocMode=uno.Any("short",0))
        target=uno.systemPathToFileUrl(str(copy))
        reopened=desktop.loadComponentFromURL(target,"_blank",0,options)
        if reopened is None:
            raise ValueError("Cannot reopen saved document.")
        try:
            if reopened.getURL()!=target or not reopened.isReadonly():
                raise ValueError("Unexpected document.")
            if sheet:
                if reopened.Sheets.Count!=1:
                    raise ValueError("Unexpected sheets.")
                table=reopened.Sheets.getByIndex(0)
                h,w=len(expected),len(expected[0])
                # Ignore blank formatted columns. Test actual value, date,
                # text and formula cells, including out-of-range additions.
                for block in table.queryContentCells(1|2|4|16).getRangeAddresses():
                    if block.EndRow>=h or block.EndColumn>=w:
                        raise ValueError("Unexpected spreadsheet contents.")
                cells=table.getCellRangeByPosition(0,0,w-1,h-1).getDataArray()
                if cells!=expected:
                    raise ValueError("Saved cells differ.")
                if check:checked_total(cells,check)
            elif reopened.Text.String.replace("\r\n","\n").replace("\r","\n")!=expected.replace("\r\n","\n").replace("\r","\n"):
                raise ValueError("Saved text differs.")
        finally:
            reopened.close(True)
    if data!=artifact_bytes(name):
        raise ValueError("Saved document changed during verification.")
`

export const verifyNamedArtifact = String.raw`
import sys, json, signal
${verifyArtifact}
signal.alarm(15)
os.umask(0o077)
sys.path.insert(0,"/opt/runorgs")
import office, uno
os.environ["DBUS_SESSION_BUS_ADDRESS"]=Path("/tmp/runtime/bus").read_text()
q=json.loads(sys.stdin.buffer.read(2097152))
if q["op"] not in ("spreadsheet","document"):
    raise ValueError("Unsupported operation.")
sheet=q["op"]=="spreadsheet"
expected=office._matrix(q["rows"]) if sheet else office._text(q["text"],250000)
with office._office_lock():
    desktop,_=office._connect()
    reopen_artifact(desktop,q["name"],expected,sheet)
print('{"verified":true}')
`
