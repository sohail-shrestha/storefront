/**
 * Seed script: creates the first super-admin platform staff account.
 *
 * Usage:
 *   pnpm --filter @storefront/api db:seed
 *
 * Or with explicit credentials via env vars:
 *   SUPERADMIN_EMAIL=admin@example.com SUPERADMIN_PASSWORD=changeme123 \
 *     pnpm --filter @storefront/api db:seed
 */

import { getPrismaClient } from '../lib/prisma.js'
import { hashPassword } from '../lib/crypto.js'

const email = process.env['SUPERADMIN_EMAIL'] ?? 'admin@storefront.local'
const password = process.env['SUPERADMIN_PASSWORD'] ?? 'changeme123'
const name = process.env['SUPERADMIN_NAME'] ?? 'Platform Admin'

const prisma = getPrismaClient()

async function main() {
  const existing = await prisma.platformStaff.findUnique({ where: { email } })
  if (existing) {
    console.log(`Super-admin already exists: ${email}`)
    return
  }

  const passwordHash = await hashPassword(password)
  await prisma.platformStaff.create({ data: { email, name, passwordHash } })
  console.log(`Super-admin created: ${email}`)
  console.log('IMPORTANT: Change the default password immediately after first login.')
}

main()
  .catch((err) => {
    console.error('Seed failed:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
