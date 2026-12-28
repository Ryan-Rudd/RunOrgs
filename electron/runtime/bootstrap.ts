import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import JSZip from 'jszip'

// Official PyPI wheels. Keep downloads private to this managed installation.
const wheels: Record<string, { url: string; sha256: string }> = {
  'darwin-arm64': {
    url: 'https://files.pythonhosted.org/packages/3c/46/3e8d0ee7ebe23c7740e15950e8c9c8af77e6cdd9c03a477ee666fa243aef/uv-0.13.14-py3-none-macosx_11_0_arm64.whl',
    sha256: 'a1d70549ff14511278c6617326c3e19e4e27c4715c0573bdcb2e672f119cbda0',
  },
  'darwin-x64': {
    url: 'https://files.pythonhosted.org/packages/d4/18/aacd4170df00d086321b38be9d780ce630101f5a78ec586e2fd23bb5fc9b/uv-0.13.14-py3-none-macosx_10_12_x86_64.whl',
    sha256: '4e5768e68ca3eabea1be2b44d19e0c0d5cf8336b27399da18f787dcc7ecd8563',
  },
  'linux-x64': {
    url: 'https://files.pythonhosted.org/packages/fa/b1/e01d6b8b1941530c1cac5553cbcfd3d28715afb18438032b7fe6a87f8dda/uv-0.13.14-py3-none-manylinux2014_x86_64.manylinux_2_17_x86_64.whl',
    sha256: '85c4e2d5f0523ada5960ac12795462083e0b5a28a32498637563704d7bff4632',
  },
  'linux-arm64': {
    url: 'https://files.pythonhosted.org/packages/10/56/4bd857dbb0509bccddf45c0ea741ed68e3b9614e45bb1ff4f15722e071f4/uv-0.13.14-py3-none-manylinux2014_aarch64.manylinux_2_17_aarch64.musllinux_1_1_aarch64.whl',
    sha256: '98ca7cfb83b47c85dd565ff4f208d35abdfaca98c62ed71a49262108ee51b63d',
  },
  'win32-x64': {
    url: 'https://files.pythonhosted.org/packages/35/c4/717cd58b8dc78a4637d97f06f0f8327b41a0078b77875ac36e532765603b/uv-0.13.14-py3-none-win_amd64.whl',
    sha256: 'b52376a09340fb7dd62a62bff6a506477b7fdedc43f93ddc95c746954844b0fc',
  },
  'win32-arm64': {
    url: 'https://files.pythonhosted.org/packages/b2/7b/5d9029013c39fc1f1d9559da98404b327d2b530c01cccd32a20bfceb1a6c/uv-0.13.14-py3-none-win_arm64.whl',
    sha256: 'f44daa71272225dbf25cdde65107c49f869bc41019a0784948794f4dadde3a56',
  },
}
export async function downloadUv(directory: string, signal: AbortSignal) {
  const wheel = wheels[process.platform + '-' + process.arch]
  if (!wheel) throw Error('Install uv for this platform and retry.')
  const response = await fetch(wheel.url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
    redirect: 'error',
  })
  if (!response.ok) throw Error('Could not download uv.')
  const bytes = Buffer.from(await response.arrayBuffer())
  if (createHash('sha256').update(bytes).digest('hex') !== wheel.sha256)
    throw Error('Installer verification failed.')
  const zip = await JSZip.loadAsync(bytes)
  const name = process.platform === 'win32' ? 'uv.exe' : 'uv'
  const binary = zip.file('uv-0.13.14.data/scripts/' + name)
  if (!binary) throw Error('Missing installer executable.')
  const target = join(directory, name)
  await writeFile(target, await binary.async('nodebuffer'), { mode: 0o700, flag: 'wx', signal })
  return target
}
