"""Bake package provenance and validate the software in each image, without network access."""
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess

flavor = os.environ['RUNORGS_FLAVOR']
home = Path('/opt/runorgs')
manifest = []


def execute(*args):
    return subprocess.check_output(args, timeout=15, text=True).strip()


def record(app, name, program, version, size, publisher, launchable=False):
    binary = shutil.which(program)
    if not binary:
        raise RuntimeError('Missing required tool ' + program)
    manifest.append(dict(id=app, name=name, program=binary, version=version, size=size,
                         publisher=publisher, launchable=launchable, installed=True))


def package(app, name, deb, program, launchable=False):
    version, size, publisher = execute('dpkg-query','-W','-f=${Version}\n${Installed-Size}\n${Maintainer}',deb).splitlines()
    record(app, name, program, version, int(size) * 1024, publisher.split('<')[0].strip(), launchable)


if flavor == 'headless':
    record('python', 'Python 3', 'python3', platform.python_version(),
           int(execute('du','-sk', '/usr/lib/python' + '.'.join(platform.python_version_tuple()[:2])).split()[0])*1024, 'Alpine Linux')
    record('structured-data', 'Structured Data', 'python3', '1.0.0',
           (home/'bundles/structured_data.py').stat().st_size, 'RunOrgs')
    execute('python3','-I',str(home/'bundles/structured_data.py'),'--check')
else:
    from PIL import Image, ImageDraw, ImageFont
    import uno
    import Xlib
    for app, title, deb, program in [
        ('browser','Firefox ESR','firefox-esr','firefox-esr'),
        ('writer','LibreOffice Writer','libreoffice-writer','lowriter'),
        ('calc','LibreOffice Calc','libreoffice-calc','localc'),
        ('impress','LibreOffice Impress','libreoffice-impress','loimpress'),
        ('files','Thunar','thunar','thunar'), ('editor','Mousepad','mousepad','mousepad'),
        ('calculator','Calculator','galculator','galculator'), ('pdf','Document Viewer','evince','evince'),
        ('archive','Xarchiver','xarchiver','xarchiver'), ('terminal','XTerm','xterm','xterm'),
        ('screenshot','Screenshot','xfce4-screenshooter','xfce4-screenshooter'),
    ]:
        package(app, title, deb, program, True)
    package('clipboard','xclip','xclip','xclip')
    package('python','Python 3','python3','python3')
    manifest[-1]['version'] = platform.python_version()
    # Firefox sends a dummy ECH extension even with DNS-over-HTTPS off.
    # The broker refuses ECH and cannot distinguish this placeholder.
    # Use a local, read-only AutoConfig for this single setting. No remote
    # configuration, private CA, certificate exception or TLS downgrade.
    firefox, = [lib.parent for root in ('/usr/lib','/opt') for lib in Path(root).rglob('libxul.so')]
    defaults = firefox/'defaults/pref'
    defaults.mkdir(parents=True, exist_ok=True)
    (defaults/'autoconfig.js').write_text('pref("general.config.filename", "firefox.cfg");\n'
                                         'pref("general.config.obscure_value", 0);\n')
    (firefox/'firefox.cfg').write_text('// RunOrgs HTTPS relay\nlockPref("security.tls.ech.grease_probability", 0);\n')
    for exe in ['firefox-esr','libreoffice']:
        execute(exe, '--version')
    # Refuse GUI tools with unresolved shared libraries.
    for item in manifest:
        exe = item['program']
        with open(exe,'rb') as stream:
            if stream.read(4) == b'\x7fELF' and 'not found' in execute('ldd',exe):
                raise RuntimeError('Missing library for ' + exe)
    # The XFCE sample panel references missing launcher helpers. Point
    # first-run shortcuts directly at real desktop applications.
    config = Path('/etc/xdg/xfce4/panel/default.xml')
    if config.exists():
        xml = config.read_text()
        for old, new in [('xfce4-terminal-emulator','debian-xterm'), ('xfce4-file-manager','thunar'),
                         ('xfce4-web-browser','firefox-esr'), ('xfce4-appfinder','libreoffice-writer')]:
            if Path('/usr/share/applications/'+new+'.desktop').is_file():
                xml = xml.replace(old+'.desktop',new+'.desktop')
        xml = xml.replace('<value type="int" value="10"/>','')
        config.write_text(xml)
    # Default only. A persisted XFCE background preference always takes precedence.
    if os.environ['RUNORGS_ENVIRONMENT'] == 'runorgs':
        image = Image.new('RGB', (1280,800))
        draw = ImageDraw.Draw(image)
        for y in range(800):
            draw.line((0,y,1280,y), fill=(20-y//90,35-y//52,61-y//32))
        for n in range(52):
            draw.arc((200+14*n, -420+7*n, 2060+9*n, 630+7*n), 78, 175, fill=(35,70+n,109+n))
        font = '/usr/share/fonts/truetype/dejavu/DejaVuSans'
        draw.text((1215,683),'RunOrgs',anchor='ra',font=ImageFont.truetype(font+'-Bold.ttf',33),fill='#ecf3ff')
        draw.text((1213,730),'Debian 13   /   Employee workspace',anchor='ra',
                  font=ImageFont.truetype(font+'.ttf',14),fill='#adbed8')
        image.save(home/'workspace.png')

if flavor in ('development','data'):
    for app, name, deb, program in [
        ('git','Git','git','git'), ('venv','Python venv','python3-venv','python3'),
        ('build','Build tools','build-essential','make'), ('sqlite','SQLite','sqlite3','sqlite3'),
        ('postgres','PostgreSQL client','postgresql-client','psql'),
    ]:
        package(app,name,deb,program)
    for exe in ('git','make','gcc','g++','sqlite3','psql'):
        execute(exe,'--version')
    execute('python3','-I','-m','venv','--help')
    for app, name, program, location in [
        ('node','Node.js','node','/usr/local/bin/node'), ('npm','npm','npm','/usr/local/lib/node_modules/npm'),
        ('typescript','TypeScript','tsc','/usr/local/lib/node_modules/typescript'),
    ]:
        record(app,name,program,execute(program,'--version').removeprefix('Version ').removeprefix('v'),
               int(execute('du','-sk',location).split()[0])*1024, 'Microsoft' if app=='typescript' else 'Node.js image')

if flavor == 'data':
    import matplotlib
    import numpy
    import pandas
    package('numpy','NumPy','python3-numpy','python3')
    package('pandas','pandas','python3-pandas','python3')
    package('plot','Matplotlib','python3-matplotlib','python3')

if flavor == 'media':
    package('media','FFmpeg','ffmpeg','ffmpeg')
    package('vector','Inkscape','inkscape','inkscape',True)
    execute('ffmpeg','-version')
    execute('inkscape','--version')

(home/'manifest.json').write_text(json.dumps(manifest))
