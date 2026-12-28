// Read-only observations, restricted to the two test desktops selected in
// RunOrgs. No desktop actions, shell, model access or login data here.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { setTimeout as sleep } from 'node:timers/promises'
import JSZip from 'jszip'
import sharp from 'sharp'

const exec = promisify(execFile)
export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const docker = async (...args) =>
  (await exec('docker', args, { timeout: 15_000, maxBuffer: 128 * 1024 })).stdout.trim()

// Read selected fields only. In particular never retrieve Docker's full
// inspection result, process arguments, environment or filesystem contents.
export async function identifyDesktop(name) {
  assert.match(name, /^runorgs-[a-zA-Z0-9_.-]+$/)
  const template = [
    '{{.Id}}',
    '{{.State.Running}}',
    '{{.State.Pid}}',
    '{{.HostConfig.NanoCpus}}',
    '{{.HostConfig.Memory}}',
    '{{.HostConfig.NetworkMode}}',
    '{{range .Mounts}}{{if eq .Destination "/home/employee"}}{{.Name}}{{end}}{{end}}',
  ].join('|')
  const [id, running, pid, cpu, ram, network, volume] = (
    await docker('container', 'inspect', '--format', template, name)
  ).split('|')
  assert.match(id, /^[0-9a-f]{64}$/)
  assert.equal(running, 'true')
  assert.ok(Number(pid) > 0)
  assert.ok(Number(cpu) > 0 && Number(ram) > 0, 'Dedicated resource limits must be set')
  assert.equal(network, 'none')
  assert.ok(volume, 'Expected an employee home volume')
  return { id, volume, vCPU: Number(cpu) / 1e9, memoryMiB: Number(ram) / 2 ** 20, network }
}

export async function verifyStopped(desktops) {
  for (const { id } of desktops) {
    assert.match(id, /^[0-9a-f]{64}$/)
    const deadline = Date.now() + 25_000
    while (await docker('container', 'ls', '--filter', 'id=' + id, '--format', '{{.ID}}')) {
      if (Date.now() > deadline) throw Error('An employee container was still running after shutdown')
      await sleep(400)
    }
  }
}

// Read the current application title only in the synthetic test company.
export async function activeWindow(desktop) {
  assert.match(desktop.id, /^[0-9a-f]{64}$/)
  return docker('exec', desktop.id, 'xdotool', 'getactivewindow', 'getwindowname')
}

export async function guestScreen(desktop) {
  assert.match(desktop.id, /^[0-9a-f]{64}$/)
  const code =
    'from PIL import ImageGrab; import sys; ImageGrab.grab(xdisplay=":99").save(sys.stdout.buffer,"PNG")'
  const { stdout } = await exec('docker', ['exec', desktop.id, 'python3', '-I', '-B', '-c', code], {
    timeout: 15_000,
    maxBuffer: 8 * 1024 * 1024,
    encoding: 'buffer',
  })
  return stdout
}

// Compare the live viewer to the active guest display independently. Ignore
// JPEG noise and one moving pointer. A title change can precede a fresh
// video frame by several seconds on a memory-constrained host.
export async function readerDifference(guest, viewer) {
  // Limit the comparison to the browser's source text area. Ignore the
  // clock, tabs and dynamic system controls outside this region.
  const reduce = (b) =>
    sharp(b).resize(256, 160).extract({ left: 56, top: 27, width: 144, height: 60 }).greyscale().raw().toBuffer()
  const [a, b] = await Promise.all([reduce(guest), reduce(viewer)])
  assert.ok(a.filter((pixel) => pixel < 225).length > 150, 'Guest browser has not rendered the approved text yet')
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i])
  return sum / a.length
}

export async function inspectDocument(page, content, kind) {
  const bytes = Buffer.from(content, 'base64')
  assert.ok(bytes.length > 500 && bytes.length <= 4 * 1024 * 1024, 'Missing or oversized office document')
  const archive = await JSZip.loadAsync(bytes, { checkCRC32: true })
  const mime = await archive.file('mimetype')?.async('string')
  assert.equal(mime, 'application/vnd.oasis.opendocument.' + kind)
  const xml = await archive.file('content.xml')?.async('string')
  assert.ok(xml)
  // DOMParser operates on an inert XML document, never appending live nodes.
  const paragraphs = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    if (doc.querySelector('parsererror')) throw Error('Malformed OpenDocument')
    const ns = 'urn:oasis:names:tc:opendocument:xmlns:text:1.0'
    for (const [element, text] of [
      ['line-break', '\n'],
      ['tab', '\t'],
      ['s', ' '],
    ]) {
      for (const node of Array.from(doc.getElementsByTagNameNS(ns, element)))
        node.replaceWith(doc.createTextNode(text))
    }
    return Array.from(doc.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:text:1.0', 'p'), (p) =>
      p.textContent.trim(),
    ).filter(Boolean)
  }, xml)
  assert.ok(paragraphs.length, 'Empty office document')
  return { size: bytes.length, sha256: digest(bytes), paragraphs }
}

// The guest image installs these settings once, when it creates the profile.
// Check the same preference file before shutdown and before reopening any
// application after boot. Never export the profile or unrelated settings.
export async function officePreferences(desktop) {
  assert.match(desktop.id, /^[0-9a-f]{64}$/)
  const result = await docker(
    'exec',
    desktop.id,
    'python3',
    '-I',
    '-B',
    '-c',
    `
from pathlib import Path
from xml.etree.ElementTree import parse
import json
prefs = Path.home()/".runorgs-office"/"user"/"registrymodifications.xcu"
names = {"ShowTipOfTheDay", "MacroSecurityLevel", "DisableMacrosExecution"}
values = {}
for prop in parse(prefs).iter("prop"):
    key = prop.get("{http://openoffice.org/2001/registry}name")
    if key in names:
        values[key] = prop.findtext("value")
print(json.dumps(values))
`,
  )
  const settings = JSON.parse(result)
  assert.equal(settings.DisableMacrosExecution, 'true', 'The test profile must keep macro execution off')
  assert.equal(settings.MacroSecurityLevel, '3')
  return settings
}
