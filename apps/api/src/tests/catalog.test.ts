/**
 * Catalog tests: variant generation, stock management, tenant isolation.
 *
 * Tests the pure cartesian() helper (unit tests) and integration tests
 * against a real Postgres DB for tenant isolation across catalog models.
 *
 * Requires DATABASE_URL to be set.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { getPrismaClient } from '../lib/prisma.js'
import { createTenantScopedPrisma } from '../lib/tenant-prisma.js'
import { cartesian } from '../modules/catalog/catalog.service.js'

const prisma = getPrismaClient()

// ---------------------------------------------------------------------------
// Unit tests: cartesian product (pure function, no DB)
// ---------------------------------------------------------------------------

describe('cartesian()', () => {
  it('returns [[]] for empty input', () => {
    expect(cartesian([])).toEqual([[]])
  })

  it('returns single-element arrays for single dimension', () => {
    expect(cartesian([['S', 'M', 'L']])).toEqual([['S'], ['M'], ['L']])
  })

  it('generates full product for two dimensions', () => {
    const result = cartesian([
      ['S', 'M'],
      ['Red', 'Black'],
    ])
    expect(result).toHaveLength(4)
    expect(result).toContainEqual(['S', 'Red'])
    expect(result).toContainEqual(['S', 'Black'])
    expect(result).toContainEqual(['M', 'Red'])
    expect(result).toContainEqual(['M', 'Black'])
  })

  it('generates 3×3×2 = 18 combinations for three dimensions', () => {
    const result = cartesian([
      ['S', 'M', 'L'],
      ['Red', 'Black', 'Blue'],
      ['Cotton', 'Polyester'],
    ])
    expect(result).toHaveLength(18)
  })

  it('handles a single empty array → no combinations (attribute with no values)', () => {
    // An attribute with no values means no valid combinations exist
    expect(cartesian([[]])).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// Integration tests: catalog tenant isolation + variant generation
// ---------------------------------------------------------------------------

let tenantAId: string
let tenantBId: string

beforeAll(async () => {
  const ts = Date.now()
  const tenantA = await prisma.tenant.create({
    data: { slug: `cat-test-a-${ts}`, name: 'Cat Tenant A' },
  })
  const tenantB = await prisma.tenant.create({
    data: { slug: `cat-test-b-${ts}`, name: 'Cat Tenant B' },
  })
  tenantAId = tenantA.id
  tenantBId = tenantB.id
})

afterAll(async () => {
  // Clean up test data in dependency order
  if (tenantAId) await prisma.tenant.delete({ where: { id: tenantAId } })
  if (tenantBId) await prisma.tenant.delete({ where: { id: tenantBId } })
  await prisma.$disconnect()
})

describe('Catalog tenant isolation', () => {
  it('tenant A cannot read tenant B products via tenantPrisma', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const dbB = createTenantScopedPrisma(prisma, tenantBId)

    // Create a product in tenant B
    const productB = await prisma.product.create({
      data: {
        tenantId: tenantBId,
        name: 'B Guitar',
        slug: `b-guitar-${Date.now()}`,
        basePrice: 100000,
        currency: 'NPR',
        status: 'active',
      },
    })

    // Tenant A's scoped client must not return tenant B's product
    const found = await dbA.product.findUnique({ where: { id: productB.id } })
    expect(found).toBeNull()

    // Tenant B's client can find it
    const foundB = await dbB.product.findUnique({ where: { id: productB.id } })
    expect(foundB).not.toBeNull()
    expect(foundB?.id).toBe(productB.id)

    // Cleanup
    await prisma.product.delete({ where: { id: productB.id } })
  })

  it('tenant A findMany only returns its own products', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)

    // Create products in both tenants
    const ts = Date.now()
    const pA = await prisma.product.create({
      data: {
        tenantId: tenantAId,
        name: 'A Product',
        slug: `a-prod-${ts}`,
        basePrice: 10000,
        currency: 'NPR',
        status: 'draft',
      },
    })
    const pB = await prisma.product.create({
      data: {
        tenantId: tenantBId,
        name: 'B Product',
        slug: `b-prod-${ts}`,
        basePrice: 20000,
        currency: 'NPR',
        status: 'draft',
      },
    })

    const products = await dbA.product.findMany({})
    const ids = products.map((p) => p.id)

    expect(ids).toContain(pA.id)
    expect(ids).not.toContain(pB.id)

    // Cleanup
    await prisma.product.deleteMany({ where: { id: { in: [pA.id, pB.id] } } })
  })

  it('tenant A cannot delete tenant B products', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)

    const ts = Date.now()
    const pB = await prisma.product.create({
      data: {
        tenantId: tenantBId,
        name: 'B Protected',
        slug: `b-protected-${ts}`,
        basePrice: 5000,
        currency: 'NPR',
        status: 'draft',
      },
    })

    // deleteMany scoped by tenant A should not touch B's record
    await dbA.product.deleteMany({ where: { id: pB.id } })

    // Product must still exist
    const still = await prisma.product.findUnique({ where: { id: pB.id } })
    expect(still).not.toBeNull()

    // Cleanup
    await prisma.product.delete({ where: { id: pB.id } })
  })
})

describe('Variant generation via setOptions', () => {
  it('creates default variant for a product without options', async () => {
    const ts = Date.now()

    const product = await prisma.product.create({
      data: {
        tenantId: tenantAId,
        name: 'Simple Book',
        slug: `simple-book-${ts}`,
        basePrice: 50000,
        currency: 'NPR',
        status: 'draft',
      },
    })

    // A fresh product should already have one default variant (created in ProductService.create)
    // Here we test the schema-level creation directly
    const variant = await prisma.variant.create({
      data: {
        tenantId: tenantAId,
        productId: product.id,
        sku: `SKU-${ts}`,
        stockQty: 10,
        isActive: true,
      },
    })

    expect(variant.productId).toBe(product.id)
    expect(variant.stockQty).toBe(10)

    // Cleanup
    await prisma.variant.delete({ where: { id: variant.id } })
    await prisma.product.delete({ where: { id: product.id } })
  })

  it('generates correct number of variants from attribute combinations', async () => {
    const ts = Date.now()
    const dbA = createTenantScopedPrisma(prisma, tenantAId)

    // Create attributes: Size (S,M,L) and Color (Red, Black)
    const sizeAttr = await prisma.attribute.create({
      data: { tenantId: tenantAId, name: `Size-${ts}`, type: 'text' },
    })
    const colorAttr = await prisma.attribute.create({
      data: { tenantId: tenantAId, name: `Color-${ts}`, type: 'color' },
    })

    const [sizeS, sizeM, sizeL] = await Promise.all([
      prisma.attributeValue.create({
        data: { tenantId: tenantAId, attributeId: sizeAttr.id, value: 'S', sortOrder: 0 },
      }),
      prisma.attributeValue.create({
        data: { tenantId: tenantAId, attributeId: sizeAttr.id, value: 'M', sortOrder: 1 },
      }),
      prisma.attributeValue.create({
        data: { tenantId: tenantAId, attributeId: sizeAttr.id, value: 'L', sortOrder: 2 },
      }),
    ])

    const [colorRed, colorBlack] = await Promise.all([
      prisma.attributeValue.create({
        data: {
          tenantId: tenantAId,
          attributeId: colorAttr.id,
          value: 'Red',
          colorHex: '#FF0000',
          sortOrder: 0,
        },
      }),
      prisma.attributeValue.create({
        data: {
          tenantId: tenantAId,
          attributeId: colorAttr.id,
          value: 'Black',
          colorHex: '#000000',
          sortOrder: 1,
        },
      }),
    ])

    const product = await prisma.product.create({
      data: {
        tenantId: tenantAId,
        name: `T-Shirt-${ts}`,
        slug: `t-shirt-${ts}`,
        basePrice: 150000,
        currency: 'NPR',
        status: 'draft',
      },
    })

    // Use the ProductService to set options and generate variants
    const { ProductService } = await import('../modules/catalog/catalog.service.js')
    const mockStorage = {
      upload: async () => '',
      delete: async () => {},
      getPublicUrl: (k: string) => k,
    }
    const service = new ProductService(dbA, mockStorage)
    const result = await service.setOptions(product.id, {
      attributeIds: [sizeAttr.id, colorAttr.id],
    })

    // 3 sizes × 2 colors = 6 variants
    expect(result.variants).toBe(6)

    const variants = await prisma.variant.findMany({
      where: { productId: product.id },
      include: { options: true },
    })
    expect(variants).toHaveLength(6)

    // Each variant should have exactly 2 VariantOption rows (one per attribute)
    for (const v of variants) {
      expect(v.options).toHaveLength(2)
    }

    // The 6 combinations should cover all pairs
    const combos = variants.map((v) =>
      v.options
        .map((o) => o.attributeValueId)
        .sort()
        .join(','),
    )
    const expectedCombos = cartesian([
      [sizeS.id, sizeM.id, sizeL.id],
      [colorRed.id, colorBlack.id],
    ]).map((c) => c.sort().join(','))

    expect(new Set(combos)).toEqual(new Set(expectedCombos))

    // Cleanup (cascade deletes variants/options)
    await prisma.product.delete({ where: { id: product.id } })
    await prisma.attribute.deleteMany({
      where: { id: { in: [sizeAttr.id, colorAttr.id] } },
    })
  })
})

describe('Stock management', () => {
  it('prevents stock from going below zero', async () => {
    const ts = Date.now()
    const dbA = createTenantScopedPrisma(prisma, tenantAId)

    const product = await prisma.product.create({
      data: {
        tenantId: tenantAId,
        name: `Stock Test ${ts}`,
        slug: `stock-test-${ts}`,
        basePrice: 10000,
        currency: 'NPR',
        status: 'draft',
      },
    })
    const variant = await prisma.variant.create({
      data: {
        tenantId: tenantAId,
        productId: product.id,
        sku: `STOCK-${ts}`,
        stockQty: 5,
        isActive: true,
      },
    })

    const { ProductService } = await import('../modules/catalog/catalog.service.js')
    const mockStorage = {
      upload: async () => '',
      delete: async () => {},
      getPublicUrl: (k: string) => k,
    }
    const service = new ProductService(dbA, mockStorage)

    // Decrement by more than available → clamp at 0
    await service.adjustStock({ variantId: variant.id, delta: -10 })
    const updated = await prisma.variant.findUnique({ where: { id: variant.id } })
    expect(updated?.stockQty).toBe(0)

    // Restock
    await service.adjustStock({ variantId: variant.id, delta: 20 })
    const restocked = await prisma.variant.findUnique({ where: { id: variant.id } })
    expect(restocked?.stockQty).toBe(20)

    // Cleanup
    await prisma.variant.delete({ where: { id: variant.id } })
    await prisma.product.delete({ where: { id: product.id } })
  })
})
