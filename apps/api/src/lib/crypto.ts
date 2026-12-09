import argon2 from 'argon2'
import { randomBytes } from 'node:crypto'

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password)
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  return argon2.verify(hash, password)
}

/** Generates a URL-safe random token of the given byte length (hex-encoded). */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex')
}
