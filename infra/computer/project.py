"""Create a new project from bounded source in a fresh compiler workspace."""
import json
import os
import re
import subprocess
from tempfile import TemporaryDirectory

HTML = """<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Local project</title><body><main id="app"></main><script src="index.js"></script></body></html>
"""


def build(q):
    name, source, html = q['project'], q['source'], q.get('html', HTML)
    if not re.fullmatch('[a-z][a-z0-9-]{0,47}', name):
        raise ValueError("Use a project slug.")
    if any(not s.strip() or len(s) > 12000 or '\0' in s for s in (source, html)):
        raise ValueError("Invalid project source.")
    with TemporaryDirectory(dir='/tmp') as temp:
        env = {'HOME':temp, 'PATH':'/usr/local/bin:/usr/bin:/bin', 'LANG':'C.UTF-8',
               'GIT_CONFIG_NOSYSTEM':'1', 'GIT_CONFIG_GLOBAL':'/dev/null',
               'npm_config_userconfig':'/dev/null', 'npm_config_globalconfig':'/etc/npmrc',
               'npm_config_offline':'true', 'npm_config_ignore_scripts':'true'}

        def run(*cmd, data=b''):
            return subprocess.check_output(cmd, cwd=temp, env=env, timeout=20, input=data,
                                           stderr=subprocess.DEVNULL)

        tools = {tool:run(tool,'--version').decode().strip() for tool in ('git','node','npm','tsc')}
        code = run('node','--max-old-space-size=256','/opt/runorgs/compiler.cjs',data=source.encode())
        # Initialize only Git's metadata in the fresh directory. Do not run any
        # tooling inside the employee tree or reuse a writable .git directory.
        run('git','-c','core.hooksPath=/dev/null','init','--quiet','--template=','--initial-branch=main')
        package = dict(name=name,private=True,scripts={'build':'tsc -p tsconfig.json'})
        config = dict(compilerOptions=dict(target='ES2022', module='none', strict=True, types=[],
                                           skipLibCheck=True, noEmitOnError=True, outDir='dist'),
                      files=['index.ts'])
        files = {'index.ts':source.encode(), 'dist/index.js':code, 'dist/index.html':html.encode(),
                 'package.json':json.dumps(package, indent=2).encode(),
                 'tsconfig.json':json.dumps(config, indent=2).encode()}
        dirs = {'':os.open('/home/employee/Projects',os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)}
        try:
            os.mkdir(name, 0o700, dir_fd=dirs[''])
            dirs['root'] = os.open(name,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=dirs[''])
            for path in ['dist','.git','.git/objects','.git/refs','.git/refs/heads','.git/refs/tags']:
                parent, _, child = path.rpartition('/')
                folder = dirs[parent or 'root']
                os.mkdir(child, 0o700, dir_fd=folder)
                dirs[path] = os.open(child,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=folder)
            for leaf in ['HEAD','config']:
                with open(temp+'/.git/'+leaf,'rb') as metadata:
                    files['.git/'+leaf] = metadata.read(8192)
            for path, body in files.items():
                parent, _, leaf = path.rpartition('/')
                fd = os.open(leaf,os.O_CREAT|os.O_EXCL|os.O_WRONLY|os.O_NOFOLLOW,
                             0o600,dir_fd=dirs[parent or 'root'])
                with os.fdopen(fd,'wb') as output:
                    output.write(body)
        finally:
            for fd in dirs.values():
                os.close(fd)
        return dict(path='Projects/'+name+'/dist/index.html',tools=tools)
