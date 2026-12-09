/**
 * Vitest global setup — loads .env into process.env for integration tests.
 * Vitest runs in the context of the apps/api directory, so the .env file
 * is at the root of that package.
 */
import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Load apps/api/.env (two levels up from src/tests/)
const envPath = resolve(__dirname, '../../.env')

if (existsSync(envPath)) {
  const content = readFileSync(envPath, 'utf8')
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx === -1) continue
    const key = trimmed.slice(0, eqIdx).trim()
    const value = trimmed.slice(eqIdx + 1).trim()
    if (key && !(key in process.env)) {
      process.env[key] = value
    }
  }
}

// Test-specific overrides
if (!process.env['JWT_SECRET']) {
  process.env['JWT_SECRET'] = 'test-only-secret-do-not-use-in-production!!'
}
