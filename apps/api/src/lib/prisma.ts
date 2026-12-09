import { PrismaClient } from '@prisma/client'

// Singleton PrismaClient for the process lifetime.
// In tests each suite should close the client after use.
let _prisma: PrismaClient | null = null

export function getPrismaClient(): PrismaClient {
  if (!_prisma) {
    _prisma = new PrismaClient({
      log:
        process.env['NODE_ENV'] === 'development' ? ['query', 'warn', 'error'] : ['warn', 'error'],
    })
  }
  return _prisma
}

export { PrismaClient }
