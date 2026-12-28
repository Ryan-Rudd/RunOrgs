import { mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync, existsSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { SafeStorage } from 'electron'

export type CredentialProvider = Pick<
  SafeStorage,
  'isEncryptionAvailable' | 'getSelectedStorageBackend' | 'encryptString' | 'decryptString'
>
const reference =
  /^(?:provider:(?:OpenAI|Anthropic|Google Gemini|OpenRouter|Ollama|Custom):[\w-]+|vault:[\w-]+:[\w-]+)$/

export class Credentials {
  private session = new Map<string, string>()
  constructor(
    private directory: string,
    private service: CredentialProvider,
  ) {}

  secure() {
    try {
      return (
        this.service.isEncryptionAvailable() &&
        (process.platform !== 'linux' ||
          !['basic_text', 'unknown'].includes(this.service.getSelectedStorageBackend()))
      )
    } catch {
      return false
    }
  }

  private file(ref: string) {
    if (typeof ref !== 'string' || ref.length > 160 || !reference.test(ref))
      throw Error('Invalid credential reference.')
    return join(this.directory, Buffer.from(ref).toString('base64url') + '.enc')
  }

  has(ref: string) {
    const file = this.file(ref)
    return this.session.has(ref) || (existsSync(file) && this.secure())
  }

  forProvider(ref: string, provider: string): string {
    if (!ref.startsWith('provider:' + provider + ':')) throw Error('Invalid provider reference.')
    return this.read(ref)
  }

  forNativeDisplay(ref: string): string {
    if (!ref.startsWith('vault:')) throw Error('Select a Vault item.')
    return this.read(ref)
  }

  // There is intentionally no IPC channel returning the result of this method.
  private read(ref: string) {
    const file = this.file(ref)
    const temp = this.session.get(ref)
    if (temp) return temp
    if (this.secure()) {
      try {
        const stored = JSON.parse(this.service.decryptString(readFileSync(file)))
        if (stored.ref === ref && typeof stored.value === 'string') return stored.value
      } catch {
        /* Report without low-level details. */
      }
    }
    throw Error('Credential unavailable. Please re-enter it.')
  }

  // A grant is bound to the exact encrypted login revision. Listing grants
  // must never decrypt the password or accept a session-only fallback.
  computerVersion(ref: string) {
    if (!ref.startsWith('vault:') || this.session.has(ref) || !this.secure()) return
    const file = this.file(ref)
    if (existsSync(file)) return createHash('sha256').update(readFileSync(file)).digest('hex')
  }

  forPrivateInput(ref: string, version: string) {
    if (!version || version !== this.computerVersion(ref)) throw Error('Login changed.')
    return this.read(ref)
  }

  computerPolicy(ref: string): unknown {
    if (!ref.startsWith('vault:') || !this.secure()) throw Error('Encrypted storage required.')
    const path = this.file(ref) + '.access'
    if (!existsSync(path)) return
    const record = JSON.parse(this.service.decryptString(readFileSync(path)))
    if (record.ref !== 'access:' + ref || !record.policy) throw Error('Invalid login policy.')
    return record.policy
  }

  setComputerPolicy(ref: string, policy: unknown) {
    if (!ref.startsWith('vault:') || !this.secure()) throw Error('Encrypted storage required.')
    this.writeEncrypted(this.file(ref) + '.access', { ref: 'access:' + ref, policy })
  }

  private writeEncrypted(file: string, data: unknown) {
    const encrypted = this.service.encryptString(JSON.stringify(data))
    mkdirSync(this.directory, { recursive: true, mode: 0o700 })
    writeFileSync(file + '.tmp', encrypted, { mode: 0o600 })
    renameSync(file + '.tmp', file)
  }

  save(ref: string, value: string | null, requireSecure = false): 'secure' | 'session' {
    const file = this.file(ref)
    const secure = this.secure()
    if (value !== null && requireSecure && !secure) throw Error('Encrypted storage required.')
    if (value !== null && (typeof value !== 'string' || !value.length || value.length > 65_536)) {
      throw Error('Check the credential length.')
    }
    try {
      if (value && secure) this.writeEncrypted(file, { ref, value, revision: randomUUID() })
      else if (existsSync(file)) unlinkSync(file)
      if (value === null && existsSync(file + '.access')) unlinkSync(file + '.access')
    } catch {
      throw Error('Operating system credential storage failed. Please retry.')
    }
    if (value && !secure) this.session.set(ref, value)
    else this.session.delete(ref)
    return secure ? 'secure' : 'session'
  }

  clear() {
    this.session.clear()
    if (!existsSync(this.directory)) return
    for (const file of readdirSync(this.directory)) {
      if (/^[\w-]+\.enc(?:\.access)?(?:\.tmp)?$/.test(file)) unlinkSync(join(this.directory, file))
    }
  }
}
