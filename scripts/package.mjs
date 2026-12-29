// npm run package                          Build for this computer.
// npm run package -- --platform=win32 --arch=x64     Cross-package Windows.
// node scripts/package.mjs                 Reuse the last Vite build.
import { execFileSync } from 'node:child_process'
import { access, copyFile, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { packager } from '@electron/packager'
import sharp from 'sharp'

const root = resolve(import.meta.dirname, '..')
const out = join(root, 'release','alpha-5')
const linuxFiles = [
  'controller.mjs','host.mjs','network.mjs','pipe.mjs',
  'image/.dockerignore','image/Dockerfile','image/start.sh','image/bridge.py',
  'image/browser.py','image/interact.py','image/native.py','image/proxy.py','image/session.py'
].map(file=>join('desktop','linux',file))
const { values } = parseArgs({options: {platform: {type:'string'}, arch: {type:'string'}}})
const platform = values.platform || process.platform
const arch = values.arch || (platform === process.platform ? process.arch : 'x64')
const mac = platform === 'darwin'
if (!['darwin','win32','linux'].includes(platform) || !['arm64','x64'].includes(arch)) {
  throw Error('Choose darwin, win32 or linux with arm64 or x64.')
}
if (mac && process.platform !== 'darwin') throw Error('Build the signed macOS app on a Mac.')
const readJSON = async path => JSON.parse(await readFile(join(root,path),'utf8'))
const {name,productName,version,license,description,main,type} = await readJSON('package.json')
const {version:electronVersion} = await readJSON('node_modules/electron/package.json')
const checksums = await readJSON('node_modules/electron/checksums.json')
if (!checksums['electron-v'+electronVersion+'-'+platform+'-'+arch+'.zip']) {
  throw Error('The installed Electron release has no checksum for this target.')
}

async function stage(dir) {
  // A positive file list keeps private data, other products and development tools out.
  const copy = async (source,target=source) => {
    if (!(await lstat(join(root, source))).isFile()) throw Error('Expected a regular file: '+source)
    await mkdir(dirname(join(dir,target)), {recursive:true})
    await copyFile(join(root,source), join(dir,target))
  }
  await mkdir(dir)
  for (const file of linuxFiles) await copy(file)
  await writeFile(join(dir,'package.json'), JSON.stringify({name,productName,version,description,type,main,license},null,2)+'\n')
  for (const file of ['LICENSE','scripts/hermes-worker.py',main,'desktop/preload.cjs','desktop/backup.mjs','desktop/inspection.mjs','desktop/inspection/index.html','desktop/inspection/style.css','desktop/inspection/preload.cjs','desktop/scheduled-backup.mjs',
    'desktop/native.mjs','desktop/computers.mjs','desktop/guest/index.html','desktop/guest/style.css','desktop/guest/preload.cjs','desktop/guest/guest.js','desktop/dist/index.html']) await copy(file)
  for (const folder of ['desktop/service','desktop/dist/assets']) {
    for (const file of await readdir(join(root,folder))) {
      const allowed = folder === 'desktop/service'
        ? /^[\w-]+\.mjs$/
        : /^[\w.-]+\.(?:js|css|woff2|svg|png)$/
      if (allowed.test(file)) await copy(join(folder,file))
    }
  }
  for (const module of ['@fontsource-variable/inter','react','react-dom','scheduler','lucide-react','electron']) {
    await copy('node_modules/'+module+'/LICENSE','licenses/'+module.replace('/','-')+'.txt')
  }
}

async function makeIcon(temp) {
  const source = await readFile(join(root,'desktop/assets/app-icon.svg'))
  const png = size => sharp(source).resize(size,size).png().toBuffer()
  const base = join(temp,productName)
  if (mac) {
    // ICNS uses a four-byte code and big-endian total length for each frame.
    const chunk = (code, image) => {
      const header = Buffer.alloc(8)
      header.write(code)
      header.writeUInt32BE(image.length + header.length, 4)
      return Buffer.concat([header,image])
    }
    const frames = {icp4:16,icp5:32,icp6:64,ic07:128,ic08:256,ic09:512,ic10:1024,
      ic11:32,ic12:64,ic13:256,ic14:512}
    const icons = await Promise.all(Object.entries(frames).map(async ([code,size]) => chunk(code,await png(size))))
    await writeFile(base+'.icns',chunk('icns',Buffer.concat(icons)))
    return base+'.icns'
  }
  if (platform === 'win32') {
    // ICO directory entries point to PNG frames. 256 px is encoded as zero.
    const sizes = [16,24,32,48,64,128,256]
    const images = await Promise.all(sizes.map(png))
    const header = Buffer.alloc(6 + sizes.length * 16)
    header.writeUInt16LE(1,2)
    header.writeUInt16LE(sizes.length,4)
    let offset = header.length
    sizes.forEach((size,i) => {
      const p = 6 + i * 16
      header[p] = header[p+1] = size % 256
      header.writeUInt16LE(1,p+4)
      header.writeUInt16LE(32,p+6)
      header.writeUInt32LE(images[i].length,p+8)
      header.writeUInt32LE(offset,p+12)
      offset += images[i].length
    })
    await writeFile(base+'.ico',Buffer.concat([header,...images]))
    return base+'.ico'
  }
  await writeFile(base+'.png',await png(512))
  return base+'.png'
}

async function verify(path) {
  const bundle = join(path,productName+'.app')
  const resources = mac ? join(bundle,'Contents','Resources') : join(path,'resources')
  await access(mac ? join(bundle,'Contents','MacOS',productName) :
    join(path,productName+(platform === 'win32' ? '.exe' : '')))
  const app = join(resources,'app')
  for (const file of [...linuxFiles,main,'desktop/preload.cjs','scripts/hermes-worker.py','LICENSE','licenses/@fontsource-variable-inter.txt']) {
    await access(join(app,file))
  }
  const html = await readFile(join(app,'desktop/dist/index.html'),'utf8')
  const assets = [...html.matchAll(/(?:src|href)="\.\/(assets\/[\w.-]+)"/g)].map(m => m[1])
  if (!assets.some(file => file.endsWith('.js'))) throw Error('Build the desktop UI before packaging.')
  for (const file of assets) await access(join(app,'desktop/dist',file))
  if (mac) {
    // Keep Chromium's notice with the app even when it is copied out of the release folder.
    await rename(join(path,'LICENSES.chromium.html'),join(resources,'LICENSES.chromium.html'))
    execFileSync('/usr/bin/codesign',['--force','--deep','--sign','-','--timestamp=none',bundle],{stdio:'inherit'})
    execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',bundle],{stdio:'inherit'})
  }
}

// Verify and stage first so a failed build leaves the previous build usable.
async function publish(built, destination) {
  const previous = join(temp,'previous')
  const exists = await lstat(destination).catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
  if (!exists) return rename(built,destination)
  const app = mac ? join(productName+'.app','Contents','Resources') : 'resources'
  const prior = JSON.parse(await readFile(join(destination,app,'app','package.json'),'utf8'))
  if (!exists.isDirectory() || prior.name !== name || prior.main !== main) {
    throw Error('The target is not a RunOrgs build. Choose another release directory.')
  }
  await rename(destination,previous)
  try {
    await rename(built,destination)
  } catch (error) {
    await rename(previous,destination)
    throw error
  }
}

await mkdir(out,{recursive:true})
const temp = await mkdtemp(join(out,'.stage-'))
try {
  const dir = join(temp,'payload')
  await stage(dir)
  const icon = await makeIcon(temp)
  const [built] = await packager({
    dir, out:join(temp,'build'), tmpdir:join(temp,'work'), platform, arch, icon,
    name:productName, appBundleId:'com.runorgs.desktop', appCategoryType:'public.app-category.business',
    appVersion:version, buildVersion:version.split('-')[0],
    win32metadata:{CompanyName:productName}, electronVersion, download:{checksums},
    asar:false, prune:false,
  })
  if (!built) throw Error('The packager returned no build for this target.')
  await verify(built)
  const destination = join(out,[productName,platform,arch].join('-'))
  await publish(built,destination)
  console.log('Created '+join(destination,mac ? productName+'.app' : platform === 'win32' ? productName+'.exe' : productName))
  console.log(mac ? 'Ad hoc signature verified. No Developer ID or notarization.' : 'Unsigned local build.')
} finally {
  await rm(temp,{recursive:true,force:true})
}
