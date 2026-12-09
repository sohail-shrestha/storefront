/**
 * Demo tenant seed — creates a sample store with clothing and guitar products.
 *
 * Usage: pnpm --filter @storefront/api db:seed:demo
 *
 * Safe to run multiple times — skips if the demo tenant already exists.
 * The owner can log in with:
 *   Email:    demo@storefront.local
 *   Password: demo123
 */

import { getPrismaClient } from '../lib/prisma.js'
import { hashPassword } from '../lib/crypto.js'

const prisma = getPrismaClient()

const OWNER_PERMISSIONS = [
  'products:read',
  'products:write',
  'orders:read',
  'orders:update_status',
  'theme:read',
  'theme:publish',
  'billing:manage',
  'staff:manage',
  'analytics:read',
  'customers:read',
  'settings:manage',
]
const MANAGER_PERMISSIONS = [
  'products:read',
  'products:write',
  'orders:read',
  'orders:update_status',
  'theme:read',
  'analytics:read',
  'customers:read',
]
const STAFF_PERMISSIONS = ['products:read', 'orders:read', 'orders:update_status']

async function main() {
  // ---- Guard ---------------------------------------------------------------
  const existing = await prisma.tenant.findUnique({ where: { slug: 'demo' } })
  if (existing) {
    console.log('Demo tenant already exists — skipping.')
    return
  }

  console.log('Creating demo tenant…')

  const passwordHash = await hashPassword('demo123')
  const platformDomain = process.env['PLATFORM_BASE_DOMAIN'] ?? 'localhost'

  // ---- Tenant + owner + roles in one transaction ---------------------------
  const { tenant } = await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: { slug: 'demo', name: 'Demo Store' },
    })

    const ownerRole = await tx.role.create({
      data: {
        tenantId: tenant.id,
        name: 'Owner',
        isSystem: true,
        permissions: { create: OWNER_PERMISSIONS.map((p) => ({ permission: p })) },
      },
    })
    await tx.role.create({
      data: {
        tenantId: tenant.id,
        name: 'Manager',
        isSystem: true,
        permissions: { create: MANAGER_PERMISSIONS.map((p) => ({ permission: p })) },
      },
    })
    await tx.role.create({
      data: {
        tenantId: tenant.id,
        name: 'Staff',
        isSystem: true,
        permissions: { create: STAFF_PERMISSIONS.map((p) => ({ permission: p })) },
      },
    })

    await tx.staffUser.create({
      data: {
        tenantId: tenant.id,
        email: 'demo@storefront.local',
        passwordHash,
        name: 'Demo Owner',
        roleId: ownerRole.id,
        emailVerifiedAt: new Date(), // pre-verified for demo
      },
    })

    await tx.tenantDomain.create({
      data: {
        tenantId: tenant.id,
        hostname: `demo.${platformDomain}`,
        isPrimary: true,
        verifiedAt: new Date(),
      },
    })

    return { tenant }
  })

  console.log(`  ✓ Tenant created: demo (id: ${tenant.id})`)

  // ---- Assign Free plan ----------------------------------------------------
  const freePlan = await prisma.plan.findUnique({ where: { name: 'Free' } })
  if (freePlan) {
    const now = new Date()
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
    await prisma.tenantSubscription.create({
      data: {
        tenantId: tenant.id,
        planId: freePlan.id,
        status: 'active',
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
      },
    })
    console.log('  ✓ Free plan assigned')
  }

  // ---- Attributes ----------------------------------------------------------
  console.log('Creating attributes…')
  const tenantId = tenant.id

  const sizeAttr = await prisma.attribute.create({
    data: {
      tenantId,
      name: 'Size',
      type: 'text',
      values: {
        create: [
          { tenantId, value: 'S', sortOrder: 0 },
          { tenantId, value: 'M', sortOrder: 1 },
          { tenantId, value: 'L', sortOrder: 2 },
          { tenantId, value: 'XL', sortOrder: 3 },
        ],
      },
    },
    include: { values: true },
  })

  const colorAttr = await prisma.attribute.create({
    data: {
      tenantId,
      name: 'Color',
      type: 'color',
      values: {
        create: [
          { tenantId, value: 'Black', colorHex: '#000000', sortOrder: 0 },
          { tenantId, value: 'White', colorHex: '#FFFFFF', sortOrder: 1 },
          { tenantId, value: 'Red', colorHex: '#E53E3E', sortOrder: 2 },
        ],
      },
    },
    include: { values: true },
  })

  const finishAttr = await prisma.attribute.create({
    data: {
      tenantId,
      name: 'Finish',
      type: 'text',
      values: {
        create: [
          { tenantId, value: 'Gloss', sortOrder: 0 },
          { tenantId, value: 'Satin', sortOrder: 1 },
        ],
      },
    },
    include: { values: true },
  })

  const handAttr = await prisma.attribute.create({
    data: {
      tenantId,
      name: 'Handedness',
      type: 'text',
      values: {
        create: [
          { tenantId, value: 'Right-handed', sortOrder: 0 },
          { tenantId, value: 'Left-handed', sortOrder: 1 },
        ],
      },
    },
    include: { values: true },
  })

  console.log('  ✓ Attributes: Size, Color, Finish, Handedness')

  // ---- Categories ----------------------------------------------------------
  const clothingCat = await prisma.category.create({
    data: { tenantId, name: 'Clothing', slug: 'clothing', sortOrder: 0 },
  })
  const guitarCat = await prisma.category.create({
    data: { tenantId, name: 'Guitars', slug: 'guitars', sortOrder: 1 },
  })
  console.log('  ✓ Categories: Clothing, Guitars')

  // ---- Helper: create a product with variants ------------------------------
  type AttrValueRow = { id: string; value: string; attributeId: string }
  function cartesian(arrays: AttrValueRow[][]): AttrValueRow[][] {
    return arrays.reduce<AttrValueRow[][]>(
      (acc, arr) => acc.flatMap((combo) => arr.map((v) => [...combo, v])),
      [[]],
    )
  }

  async function createProductWithVariants(params: {
    name: string
    slug: string
    description: string
    basePrice: number
    categoryId: string
    attributes: { attr: { id: string; values: AttrValueRow[] }; values: AttrValueRow[] }[]
    stockQty: number
  }) {
    const product = await prisma.product.create({
      data: {
        tenantId,
        name: params.name,
        slug: params.slug,
        description: params.description,
        basePrice: params.basePrice,
        currency: 'NPR',
        status: 'active',
        categoryId: params.categoryId,
        options: {
          create: params.attributes.map((a, i) => ({
            tenantId,
            attributeId: a.attr.id,
            sortOrder: i,
          })),
        },
      },
    })

    const combos = cartesian(params.attributes.map((a) => a.values))
    let skuIndex = 1
    for (const combo of combos) {
      const skuSuffix = combo.map((v) => v.value.substring(0, 3).toUpperCase()).join('-')
      const sku = `${params.slug.toUpperCase().substring(0, 6)}-${skuSuffix}`
      const variant = await prisma.variant.create({
        data: {
          tenantId,
          productId: product.id,
          sku: `${sku}-${skuIndex++}`,
          price: params.basePrice,
          stockQty: params.stockQty,
          isActive: true,
        },
      })
      await prisma.variantOption.createMany({
        data: combo.map((v) => ({
          variantId: variant.id,
          attributeValueId: v.id,
          tenantId,
        })),
      })
    }

    return product
  }

  // ---- Clothing products ---------------------------------------------------
  console.log('Creating clothing products…')

  const sizeVals = sizeAttr.values
  const colorVals = colorAttr.values

  await createProductWithVariants({
    name: 'Classic Cotton Tee',
    slug: 'classic-cotton-tee',
    description:
      'A timeless everyday tee made from 100% organic cotton. Available in multiple sizes and colors.',
    basePrice: 149900, // NPR 1,499
    categoryId: clothingCat.id,
    attributes: [
      { attr: sizeAttr, values: sizeVals },
      { attr: colorAttr, values: colorVals },
    ],
    stockQty: 25,
  })
  console.log('    ✓ Classic Cotton Tee (4 sizes × 3 colors = 12 variants)')

  await createProductWithVariants({
    name: 'Slim Fit Chinos',
    slug: 'slim-fit-chinos',
    description: 'Versatile slim-fit chinos that transition from casual to smart casual with ease.',
    basePrice: 349900, // NPR 3,499
    categoryId: clothingCat.id,
    attributes: [
      { attr: sizeAttr, values: sizeVals.filter((v) => ['M', 'L', 'XL'].includes(v.value)) },
      { attr: colorAttr, values: colorVals.filter((v) => ['Black', 'White'].includes(v.value)) },
    ],
    stockQty: 15,
  })
  console.log('    ✓ Slim Fit Chinos (3 sizes × 2 colors = 6 variants)')

  await createProductWithVariants({
    name: 'Oversized Hoodie',
    slug: 'oversized-hoodie',
    description:
      'Ultra-soft fleece hoodie in an oversized fit. Perfect for layering in cool weather.',
    basePrice: 499900, // NPR 4,999
    categoryId: clothingCat.id,
    attributes: [
      { attr: sizeAttr, values: sizeVals },
      { attr: colorAttr, values: colorVals },
    ],
    stockQty: 20,
  })
  console.log('    ✓ Oversized Hoodie (4 sizes × 3 colors = 12 variants)')

  // ---- Guitar products -----------------------------------------------------
  console.log('Creating guitar products…')

  const finishVals = finishAttr.values
  const handVals = handAttr.values

  await createProductWithVariants({
    name: 'Dreadnought Acoustic Guitar',
    slug: 'dreadnought-acoustic-guitar',
    description:
      'Full-sized dreadnought acoustic with solid spruce top and mahogany back and sides. Rich, balanced tone.',
    basePrice: 4999900, // NPR 49,999
    categoryId: guitarCat.id,
    attributes: [
      { attr: colorAttr, values: colorVals.filter((v) => ['Black', 'White'].includes(v.value)) },
      { attr: finishAttr, values: finishVals },
      { attr: handAttr, values: handVals },
    ],
    stockQty: 5,
  })
  console.log(
    '    ✓ Dreadnought Acoustic Guitar (2 colors × 2 finishes × 2 handedness = 8 variants)',
  )

  await createProductWithVariants({
    name: 'Single Cutaway Electric Guitar',
    slug: 'single-cutaway-electric-guitar',
    description:
      'Classic single-cutaway body with humbucker pickups. Versatile for blues, rock, and jazz.',
    basePrice: 7999900, // NPR 79,999
    categoryId: guitarCat.id,
    attributes: [
      { attr: colorAttr, values: colorVals },
      { attr: finishAttr, values: finishVals },
      { attr: handAttr, values: handVals },
    ],
    stockQty: 3,
  })
  console.log(
    '    ✓ Single Cutaway Electric Guitar (3 colors × 2 finishes × 2 handedness = 12 variants)',
  )

  console.log('\nDemo seed complete!')
  console.log('  Tenant slug:  demo')
  console.log('  Login:        demo@storefront.local / demo123')
  console.log(`  Storefront:   http://demo.${platformDomain}:3000`)
}

main()
  .catch((err) => {
    console.error('Demo seed failed:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
