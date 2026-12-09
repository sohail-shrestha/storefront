import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

/**
 * AES-256-GCM encryption service for secrets stored at rest.
 *
 * Key source: APP_ENCRYPTION_KEY env var (base64-encoded 32-byte key).
 * Generate with: openssl rand -base64 32
 *
 * Encrypted values are stored with the prefix "enc:" so the system
 * can transparently read legacy unencrypted values during migration.
 */

const ALGO = 'aes-256-gcm' as const
const PREFIX = 'enc:'

function buildKey(keyBase64: string): Buffer {
  if (!keyBase64) return Buffer.alloc(32) // dev fallback — zero key
  const decoded = Buffer.from(keyBase64, 'base64')
  if (decoded.length >= 32) return decoded.subarray(0, 32)
  const padded = Buffer.alloc(32)
  decoded.copy(padded)
  return padded
}

export class CryptoService {
  private key: Buffer

  constructor(keyBase64 = '') {
    this.key = buildKey(keyBase64)
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv(ALGO, this.key, iv)
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return PREFIX + iv.toString('hex') + ':' + tag.toString('hex') + ':' + encrypted.toString('hex')
  }

  decrypt(value: string): string {
    if (!value.startsWith(PREFIX)) return value // legacy plaintext — pass through
    const payload = value.slice(PREFIX.length)
    const colonAfterIv = payload.indexOf(':')
    const colonAfterTag = payload.indexOf(':', colonAfterIv + 1)
    const ivHex = payload.slice(0, colonAfterIv)
    const tagHex = payload.slice(colonAfterIv + 1, colonAfterTag)
    const encHex = payload.slice(colonAfterTag + 1)
    const decipher = createDecipheriv(ALGO, this.key, Buffer.from(ivHex, 'hex'))
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
    return decipher.update(Buffer.from(encHex, 'hex')).toString('utf8') + decipher.final('utf8')
  }
}

export const cryptoService = new CryptoService(process.env['APP_ENCRYPTION_KEY'])
