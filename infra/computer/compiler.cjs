// Offline single-file compiler. The only inputs are stdin and the image's
// standard type declarations. Never load project configuration or plugins.
const ts = require('/usr/local/lib/node_modules/typescript')
const fs = require('node:fs')
const lib = '/usr/local/lib/node_modules/typescript/lib/'
const source = fs.readFileSync(0, 'utf8')
const options = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.None,
  strict: true,
  types: [],
  skipLibCheck: true,
  noEmitOnError: true,
}
const host = ts.createCompilerHost(options)
host.getCurrentDirectory = () => '/'
host.directoryExists = () => false
host.getDirectories = () => []
host.realpath = (file) => file
host.readFile = (file) => {
  if (file === '/index.ts') return source
  if (file.startsWith(lib) && /^lib\.[a-z0-9.]+\.d\.ts$/.test(file.slice(lib.length)) && fs.existsSync(file))
    return fs.readFileSync(file, 'utf8')
}
host.fileExists = (file) => host.readFile(file) !== undefined
host.getSourceFile = (file, target) => {
  const text = host.readFile(file)
  if (text !== undefined) return ts.createSourceFile(file, text, target)
}
host.writeFile = (name, data) => {
  if (name !== '/index.js' || Buffer.byteLength(data) > 512 * 1024) process.exit(2)
  process.stdout.write(data)
}
const program = ts.createProgram(['/index.ts'], options, host)
if (program.emit().emitSkipped) process.exit(1)
