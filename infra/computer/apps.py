"""Install only the first-party applications shipped with this read-only image."""
from contextlib import contextmanager
import fcntl
import os
from pathlib import Path
import secrets
import select
import stat
import subprocess

CATALOG = {
    "image-tools": ("Image Tools", "1.0.0", "image_tools.py"),
    "text-diff": ("Text Diff", "1.0.0", "text_diff.py"),
}
if os.getenv('RUNORGS_FLAVOR') == 'headless':
    CATALOG.clear()
elif os.getenv('RUNORGS_FLAVOR'):
    CATALOG['structured-data'] = ('Structured Data', '1.0.0', 'structured_data.py')
BUNDLES = Path("/opt/runorgs/bundles")
INSTALL_DIR = "/home/employee/.runorgs-apps"


@contextmanager
def _directory(create=False):
    if create:
        try:
            os.mkdir(INSTALL_DIR, 0o700)
        except FileExistsError:
            pass
    try:
        fd = os.open(INSTALL_DIR, os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY)
    except FileNotFoundError:
        yield None
        return
    try:
        if os.fstat(fd).st_uid != os.getuid():
            raise ValueError("Invalid application directory.")
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield fd
    finally:
        os.close(fd)


def _installed(folder, filename):
    if folder is None:
        return None
    try:
        fd = os.open(filename, os.O_NOFOLLOW | os.O_RDONLY | os.O_NONBLOCK, dir_fd=folder)
    except FileNotFoundError:
        return None
    with os.fdopen(fd, "rb") as source:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_uid != os.getuid():
            raise ValueError("Invalid application file.")
        return source.read(256 * 1024)


def optional_apps():
    result = []
    with _directory() as folder:
        for app, (name, version, filename) in CATALOG.items():
            source = (BUNDLES / filename).read_bytes()
            installed = _installed(folder, filename)
            result.append(dict(id=app, name=name, publisher="RunOrgs", optional=True, version=version,
                               size=len(source), installed=installed is not None,
                               updateAvailable=installed is not None and installed != source))
    return result


def manage_app(op, app):
    if app not in CATALOG or op not in ("installApp", "removeApp"):
        raise ValueError("Unsupported application action.")
    filename = CATALOG[app][2]
    with _directory(create=op == "installApp") as folder:
        previous = _installed(folder, filename)
        if op == "removeApp":
            if previous is not None:
                os.unlink(filename, dir_fd=folder)
            return {}
        source = (BUNDLES / filename).read_bytes()
        if previous == source:
            return {}
        temporary = ".install-" + secrets.token_hex(12)
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=folder)
        try:
            with os.fdopen(fd, "wb") as target:
                target.write(source)
                target.flush()
                os.fsync(fd)
            os.replace(temporary, filename, src_dir_fd=folder, dst_dir_fd=folder)
        except Exception:
            os.unlink(temporary, dir_fd=folder)
            raise
    return {}


def launch_app(app):
    if app not in CATALOG:
        raise ValueError("Unsupported application.")
    filename = CATALOG[app][2]
    with _directory() as folder:
        source = _installed(folder, filename)
        if source != (BUNDLES / filename).read_bytes():
            raise ValueError("Install the approved version before launching.")
    # Run exactly the checked bytes, never re-open a user-controlled pathname.
    # Isolated Python ignores user site packages, the current directory and PYTHONPATH.
    proc = subprocess.Popen(
        ["/usr/bin/python3", "-I", "-B", "-", app], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL, start_new_session=True,
    )
    try:
        with proc.stdout, proc.stdin:
            proc.stdin.write(source)
            proc.stdin.close()
            if not select.select([proc.stdout], [], [], 18)[0] or proc.stdout.readline(16) != b"ready\n":
                raise RuntimeError("Application window did not start.")
    except Exception:
        proc.kill()
        proc.wait()
        raise
    return {}
