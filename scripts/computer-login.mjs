// Isolated test. The only network is a loopback server inside the guest.
// A fresh server accepts the first guest's cookie but no login after restart.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { loginFixture } from './computer-login-fixture.mjs'

const name = 'runorgs-login-' + randomUUID()
const password = randomUUID()
const session = randomUUID()
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', timeout: 30000 }).trim()
const command = (data) => {
  const result = JSON.parse(
    execFileSync('docker', ['exec', '-i', name, 'python3', '/opt/runorgs/command.py'], {
      input: JSON.stringify(data) + '\n',
      encoding: 'utf8',
      timeout: 30000,
    }),
  )
  assert.ok(!result.error, 'Desktop command failed')
  return result
}

let running = false
function boot() {
  docker(
    'run',
    '--pull',
    'never',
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
  running = true
  assert.equal(command({ op: 'ping' }).ready, true)
}

async function startFixture(restarted) {
  return loginFixture({
    name,
    password,
    session,
    restarted,
    submit() {
      command({ op: 'input', kind: 'text', text: password })
      command({ op: 'input', kind: 'key', key: 'Return' })
    },
    recovered() {
      mkdirSync('qa', { recursive: true })
      writeFileSync('qa/login-restored.jpg', Buffer.from(command({ op: 'frame' }).image, 'base64'))
    },
    quit: () => command({ op: 'input', kind: 'key', key: 'ctrl+q' }),
  })
}

try {
  boot()
  await startFixture(false)
  console.log('PASS  Firefox login through a real X11 password field in the isolated guest')
  docker('stop', '-t', '5', name)
  docker('rm', name)
  running = false
  boot()
  await startFixture(true)
  console.log('PASS  Replacement guest sent a valid persistent cookie without entering the password again')
} finally {
  if (running) docker('rm', '-f', name)
  docker('volume', 'rm', name)
}
