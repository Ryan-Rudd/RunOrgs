// Disposable, disconnected desktop. No access to the owner's files or accounts.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { writeFileSync, mkdirSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
const name = 'runorgs-proof-' + randomUUID()
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim()
const command = (data) => {
  const result = JSON.parse(
    execFileSync('docker', ['exec', '-i', name, 'python3', '/opt/runorgs/command.py'], {
      input: JSON.stringify(data) + '\n',
      encoding: 'utf8',
    }),
  )
  if (result.error) throw Error(data.op + ' ' + result.error)
  return result
}
function boot() {
  docker(
    'run',
    '--name',
    name,
    '-d',
    '--network',
    'none',
    '--read-only',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--tmpfs',
    '/tmp:size=256m,mode=1777',
    '--shm-size',
    '256m',
    '--memory',
    '1g',
    '--memory-swap',
    '1g',
    '--cpus',
    '1',
    '--pids-limit',
    '384',
    '--mount',
    'type=volume,source=' + name + ',target=/home/employee',
    'runorgs-computer:1',
  )
  console.log(command({ op: 'ping' }))
}
function frame(stage) {
  const result = command({ op: 'frame' })
  const bytes = Buffer.from(result.image, 'base64')
  assert.ok(bytes.length > 5000)
  writeFileSync('qa/proof-' + stage + '.jpg', bytes)
  console.log(stage, bytes.length)
}
mkdirSync('qa', { recursive: true })
const path = 'Documents/check.txt'
const text = 'RunOrgs desktop test ' + randomUUID()
const verify = () =>
  assert.equal(
    Buffer.from(command({ op: 'read', path }).content, 'base64')
      .toString()
      .trim(),
    text,
  )
try {
  boot()
  await wait(2200)
  frame('initial')
  command({ op: 'write', path, content: '' })
  command({ op: 'open', path })
  await wait(1900)
  console.log(docker('exec', name, 'xdotool', 'getactivewindow', 'getwindowname'))
  command({ op: 'input', kind: 'text', text })
  command({ op: 'input', kind: 'key', key: 'ctrl+s' })
  await wait(500)
  frame('edited')
  verify()
  docker('stop', '-t', '5', name)
  docker('rm', name)
  boot()
  verify()
  command({ op: 'open', path })
  await wait(2100)
  frame('recovered')
  console.log('PASS: real X11 input, save and recovery on independent volume')
} catch (e) {
  console.log(docker('logs', '--tail', '12', name))
  throw e
} finally {
  docker('rm', '-f', name)
  docker('volume', 'rm', name)
}
