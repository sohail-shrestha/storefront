/**
 * Storefront tests: public catalog reads, cart operations, tenant isolation.
 *
 * Tests the StorefrontService directly (no HTTP layer). Requires DATABASE_URL
 * and REDIS_URL to be set.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { getPrismaClient } from '../lib/prisma.js'
import { createTenantScopedPrisma } from '../lib/tenant-prisma.js'
import { StorefrontService } from '../modules/storefront/storefront.service.js'

const prisma = getPrismaClient()

// ---------------------------------------------------------------------------
// Minimal Redis mock — avoids a live Redis in test environments that may not
// have one (CI). Cart tests that need real Redis are tagged separately.
// ---------------------------------------------------------------------------

function makeRedisMock() {
  const store = new Map<string, string>()
  return {
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, value: string) => {
      store.set(key, value)
      return 'OK'
    }),
  }
}

const mockStorage = {
  upload: vi.fn(async () => ''),
  delete: vi.fn(async () => undefined),
  getPublicUrl: (key: string) => `https://cdn.test/${key}`,
}

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------

let tenantAId: string
let tenantBId: string
let categoryId: string
let productId: string
let activeVariantId: string

beforeAll(async () => {
  const ts = Date.now()

  const tenantA = await prisma.tenant.create({
    data: { slug: `sf-test-a-${ts}`, name: 'SF Tenant A' },
  })
  const tenantB = await prisma.tenant.create({
    data: { slug: `sf-test-b-${ts}`, name: 'SF Tenant B' },
  })
  tenantAId = tenantA.id
  tenantBId = tenantB.id

  // Category for tenant A
  const cat = await prisma.category.create({
    data: {
      tenantId: tenantAId,
      name: 'Clothing',
      slug: `clothing-${ts}`,
      isActive: true,
    },
  })
  categoryId = cat.id

  // Active product for tenant A
  const prod = await prisma.product.create({
    data: {
      tenantId: tenantAId,
      name: 'Red T-Shirt',
      slug: `red-tshirt-${ts}`,
      basePrice: 150000,
      currency: 'NPR',
      status: 'active',
      categoryId: cat.id,
    },
  })
  productId = prod.id

  // Active variant with stock
  const variant = await prisma.variant.create({
    data: {
      tenantId: tenantAId,
      productId: prod.id,
      sku: `RED-${ts}`,
      price: 150000,
      currency: 'NPR',
      stockQty: 10,
      isActive: true,
    },
  })
  activeVariantId = variant.id
})

afterAll(async () => {
  if (tenantAId) await prisma.tenant.delete({ where: { id: tenantAId } })
  if (tenantBId) await prisma.tenant.delete({ where: { id: tenantBId } })
  await prisma.$disconnect()
})

// ---------------------------------------------------------------------------
// Catalog reads
// ---------------------------------------------------------------------------

describe('StorefrontService — catalog reads', () => {
  it('getCategories returns active categories with no parentId', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, makeRedisMock() as never)

    const cats = await svc.getCategories()
    // The category we created should be in the list
    expect(cats.some((c) => c.id === categoryId)).toBe(true)
    // All returned categories must have isActive: true
    expect(cats.every((c) => c.isActive)).toBe(true)
    // We should not get inactive categories — create one and check
    const ts = Date.now()
    const inactiveCat = await prisma.category.create({
      data: {
        tenantId: tenantAId,
        name: `Inactive-${ts}`,
        slug: `inactive-${ts}`,
        isActive: false,
      },
    })
    const catsAfter = await svc.getCategories()
    expect(catsAfter.some((c) => c.id === inactiveCat.id)).toBe(false)
    // Cleanup
    await prisma.category.delete({ where: { id: inactiveCat.id } })
  })

  it('getProducts only returns active products for the tenant', async () => {
    const ts = Date.now()
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, makeRedisMock() as never)

    // Create a draft product that should NOT appear
    const draft = await prisma.product.create({
      data: {
        tenantId: tenantAId,
        name: `Draft Product ${ts}`,
        slug: `draft-prod-${ts}`,
        basePrice: 10000,
        currency: 'NPR',
        status: 'draft',
      },
    })

    const result = await svc.getProducts({ page: 1, limit: 100, sort: 'newest' })
    const ids = result.items.map((p) => p.id)

    expect(ids).toContain(productId)
    expect(ids).not.toContain(draft.id)

    // Cleanup
    await prisma.product.delete({ where: { id: draft.id } })
  })

  it('getProducts filters by categorySlug', async () => {
    const ts = Date.now()
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, makeRedisMock() as never)

    // Product in a different category should not appear
    const otherCat = await prisma.category.create({
      data: { tenantId: tenantAId, name: `Other-${ts}`, slug: `other-${ts}`, isActive: true },
    })
    const otherProd = await prisma.product.create({
      data: {
        tenantId: tenantAId,
        name: `Other Prod ${ts}`,
        slug: `other-prod-${ts}`,
        basePrice: 50000,
        currency: 'NPR',
        status: 'active',
        categoryId: otherCat.id,
      },
    })

    const cat = await prisma.category.findUnique({ where: { id: categoryId } })
    const result = await svc.getProducts({
      page: 1,
      limit: 100,
      sort: 'newest',
      categorySlug: cat!.slug,
    })
    const ids = result.items.map((p) => p.id)

    expect(ids).toContain(productId)
    expect(ids).not.toContain(otherProd.id)

    // Cleanup
    await prisma.product.delete({ where: { id: otherProd.id } })
    await prisma.category.delete({ where: { id: otherCat.id } })
  })

  it('getProductBySlug returns full product with variants', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, makeRedisMock() as never)

    const product = await prisma.product.findUnique({ where: { id: productId } })
    const result = await svc.getProductBySlug(product!.slug)

    expect(result).not.toBeNull()
    expect(result!.id).toBe(productId)
    expect(Array.isArray(result!.variants)).toBe(true)
    expect(result!.variants.length).toBeGreaterThan(0)
  })

  it('getProductBySlug returns null for a draft product', async () => {
    const ts = Date.now()
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, makeRedisMock() as never)

    const draft = await prisma.product.create({
      data: {
        tenantId: tenantAId,
        name: `Draft ${ts}`,
        slug: `draft-slug-${ts}`,
        basePrice: 100,
        currency: 'NPR',
        status: 'draft',
      },
    })

    const result = await svc.getProductBySlug(draft.slug)
    expect(result).toBeNull()

    await prisma.product.delete({ where: { id: draft.id } })
  })

  it('storefront tenant isolation — tenant A cannot see tenant B products', async () => {
    const ts = Date.now()
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, makeRedisMock() as never)

    // Create an active product for tenant B
    const pB = await prisma.product.create({
      data: {
        tenantId: tenantBId,
        name: `B Public Product ${ts}`,
        slug: `b-public-${ts}`,
        basePrice: 10000,
        currency: 'NPR',
        status: 'active',
      },
    })

    const result = await svc.getProducts({ page: 1, limit: 100, sort: 'newest' })
    const ids = result.items.map((p) => p.id)
    expect(ids).not.toContain(pB.id)

    const bySlug = await svc.getProductBySlug(pB.slug)
    expect(bySlug).toBeNull()

    await prisma.product.delete({ where: { id: pB.id } })
  })
})

// ---------------------------------------------------------------------------
// Cart operations (uses mocked Redis)
// ---------------------------------------------------------------------------

describe('StorefrontService — cart operations', () => {
  it('getCart returns empty array for new customer', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const redis = makeRedisMock()
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, redis as never)

    const cart = await svc.getCart('cust-new-1')
    expect(cart).toEqual([])
  })

  it('addCartItem adds item to empty cart', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const redis = makeRedisMock()
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, redis as never)

    const cart = await svc.addCartItem('cust-1', { variantId: activeVariantId, qty: 2 })

    expect(cart).toHaveLength(1)
    expect(cart[0]!.variantId).toBe(activeVariantId)
    expect(cart[0]!.qty).toBe(2)
    expect(cart[0]!.productName).toBe('Red T-Shirt')
  })

  it('addCartItem increments qty when item already exists', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const redis = makeRedisMock()
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, redis as never)

    await svc.addCartItem('cust-2', { variantId: activeVariantId, qty: 3 })
    const cart = await svc.addCartItem('cust-2', { variantId: activeVariantId, qty: 2 })

    expect(cart).toHaveLength(1)
    expect(cart[0]!.qty).toBe(5)
  })

  it('addCartItem clamps qty at stockQty', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const redis = makeRedisMock()
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, redis as never)

    // Stock is 10; request 100
    const cart = await svc.addCartItem('cust-3', { variantId: activeVariantId, qty: 100 })
    expect(cart[0]!.qty).toBeLessThanOrEqual(10)
  })

  it('removeCartItem removes the item', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const redis = makeRedisMock()
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, redis as never)

    await svc.addCartItem('cust-4', { variantId: activeVariantId, qty: 1 })
    const cart = await svc.removeCartItem('cust-4', activeVariantId)
    expect(cart).toHaveLength(0)
  })

  it('mergeCart merges guest items into existing cart', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const redis = makeRedisMock()
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, redis as never)

    // Customer already has 1 item
    await svc.addCartItem('cust-5', { variantId: activeVariantId, qty: 1 })

    // Guest had 2 more
    const merged = await svc.mergeCart('cust-5', [{ variantId: activeVariantId, qty: 2 }])

    expect(merged).toHaveLength(1)
    expect(merged[0]!.qty).toBe(3)
  })

  it('addCartItem throws 404 for a non-existent variant', async () => {
    const dbA = createTenantScopedPrisma(prisma, tenantAId)
    const redis = makeRedisMock()
    const svc = new StorefrontService(tenantAId, dbA, mockStorage, redis as never)

    await expect(
      svc.addCartItem('cust-6', { variantId: 'nonexistent-variant-id', qty: 1 }),
    ).rejects.toMatchObject({ statusCode: 404 })
  })
})
