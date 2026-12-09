/**
 * Seed placeholder plans: Free, Basic, Pro.
 * Safe to run multiple times — upserts by name.
 *
 * Usage: pnpm --filter @storefront/api db:seed:plans
 */

import { getPrismaClient } from '../lib/prisma.js'

const prisma = getPrismaClient()

const PLANS = [
  {
    name: 'Free',
    description: 'Get started at no cost. Limited to 1 000 monthly visitors.',
    displayOrder: 0,
    priceNPR: 0,
    priceUSD: 0,
    visitorLimit: 1_000,
    salesLimit: null,
    pageBuilderEnabled: false,
    maxStaffUsers: 2,
    maxProducts: 50,
  },
  {
    name: 'Basic',
    description: 'For growing stores. Up to 5 000 monthly visitors.',
    displayOrder: 1,
    priceNPR: 149_900, // NPR 1 499 per month
    priceUSD: 999, // USD 9.99 per month
    visitorLimit: 5_000,
    salesLimit: null,
    pageBuilderEnabled: false,
    maxStaffUsers: 5,
    maxProducts: 500,
  },
  {
    name: 'Pro',
    description: 'Full-featured. Up to 20 000 monthly visitors + page builder.',
    displayOrder: 2,
    priceNPR: 349_900, // NPR 3 499 per month
    priceUSD: 2499, // USD 24.99 per month
    visitorLimit: 20_000,
    salesLimit: null,
    pageBuilderEnabled: true,
    maxStaffUsers: 20,
    maxProducts: 10_000,
  },
]

const PLATFORM_SETTINGS = [
  { key: 'over_limit_grace_days', value: '14' },
  { key: 'unpaid_grace_days', value: '7' },
  { key: 'platform_esewa_merchant_code', value: '' },
  { key: 'platform_esewa_secret_key', value: '' },
]

async function main() {
  console.log('Seeding plans…')
  for (const plan of PLANS) {
    await prisma.plan.upsert({
      where: { name: plan.name },
      create: plan,
      update: { description: plan.description, priceNPR: plan.priceNPR, priceUSD: plan.priceUSD },
    })
    console.log(`  ✓ ${plan.name}`)
  }

  console.log('Seeding platform settings…')
  for (const s of PLATFORM_SETTINGS) {
    await prisma.platformSetting.upsert({
      where: { key: s.key },
      create: s,
      update: {},
    })
    console.log(`  ✓ ${s.key}`)
  }

  console.log('Done.')
  await prisma.$disconnect()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
