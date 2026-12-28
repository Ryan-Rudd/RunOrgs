import { mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync, existsSync } from 'node:fs'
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

  save(ref: string, value: string | null): 'secure' | 'session' {
    const file = this.file(ref)
    const secure = this.secure()
    if (value !== null && (typeof value !== 'string' || !value.length || value.length > 65_536)) {
      throw Error('Check the credential length.')
    }
    try {
      if (value && secure) {
        const encrypted = this.service.encryptString(JSON.stringify({ ref, value }))
        mkdirSync(this.directory, { recursive: true, mode: 0o700 })
        writeFileSync(file + '.tmp', encrypted, { mode: 0o600 })
        renameSync(file + '.tmp', file)
      } else if (existsSync(file)) unlinkSync(file)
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
      if (/^[\w-]+\.enc(?:\.tmp)?$/.test(file)) unlinkSync(join(this.directory, file))
    }
  }
}
