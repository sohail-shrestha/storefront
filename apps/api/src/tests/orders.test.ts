/**
 * M4 order tests: state machine, checkout (COD + eSewa mock), stock handling.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { getPrismaClient } from '../lib/prisma.js'
import { createTenantScopedPrisma } from '../lib/tenant-prisma.js'
import {
  canTransition,
  assertTransition,
  isTerminal,
} from '../modules/orders/order-state-machine.js'
import { CheckoutService } from '../modules/orders/checkout.service.js'
import { CashOnDeliveryProvider } from '../services/payment/cod.provider.js'
import { EsewaProvider } from '../services/payment/esewa.provider.js'
import type { OrderStatus } from '../modules/orders/order-state-machine.js'

const prisma = getPrismaClient()

// ---------------------------------------------------------------------------
// Minimal Redis mock
// ---------------------------------------------------------------------------
function makeRedisMock(initial?: Record<string, string>) {
  const store = new Map<string, string>(Object.entries(initial ?? {}))
  return {
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, value: string) => {
      store.set(key, value)
      return 'OK'
    }),
    del: vi.fn(async (key: string) => {
      store.delete(key)
      return 1
    }),
  }
}

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------
let tenantId: string
let customerId: string
let variantId: string
let variantPrice: number

beforeAll(async () => {
  const ts = Date.now()

  const tenant = await prisma.tenant.create({
    data: { slug: `order-test-${ts}`, name: 'Order Tenant' },
  })
  tenantId = tenant.id

  const customer = await prisma.customer.create({
    data: {
      tenantId,
      email: `buyer-${ts}@example.com`,
      name: 'Test Buyer',
      passwordHash: 'x',
      emailVerifiedAt: new Date(),
    },
  })
  customerId = customer.id

  const product = await prisma.product.create({
    data: {
      tenantId,
      name: 'Test Widget',
      slug: `widget-${ts}`,
      basePrice: 50000,
      currency: 'NPR',
      status: 'active',
    },
  })

  const variant = await prisma.variant.create({
    data: {
      tenantId,
      productId: product.id,
      sku: `WIDGET-${ts}`,
      price: 50000,
      currency: 'NPR',
      stockQty: 5,
      isActive: true,
    },
  })
  variantId = variant.id
  variantPrice = 50000
})

afterAll(async () => {
  if (tenantId) await prisma.tenant.delete({ where: { id: tenantId } })
  await prisma.$disconnect()
})

// ---------------------------------------------------------------------------
// State machine tests
// ---------------------------------------------------------------------------
describe('Order state machine', () => {
  it('allows valid transitions', () => {
    expect(canTransition('placed', 'confirmed')).toBe(true)
    expect(canTransition('confirmed', 'processing')).toBe(true)
    expect(canTransition('processing', 'shipped')).toBe(true)
    expect(canTransition('shipped', 'delivered')).toBe(true)
    expect(canTransition('delivered', 'refunded')).toBe(true)
    expect(canTransition('placed', 'cancelled')).toBe(true)
  })

  it('rejects invalid transitions', () => {
    expect(canTransition('placed', 'shipped')).toBe(false)
    expect(canTransition('placed', 'delivered')).toBe(false)
    expect(canTransition('delivered', 'placed')).toBe(false)
    expect(canTransition('cancelled', 'confirmed')).toBe(false)
    expect(canTransition('refunded', 'placed')).toBe(false)
  })

  it('assertTransition throws with 422 on invalid transition', () => {
    expect(() => {
      assertTransition('placed' as OrderStatus, 'delivered')
    }).toThrow()
    try {
      assertTransition('placed' as OrderStatus, 'delivered')
    } catch (err: unknown) {
      expect((err as { statusCode?: number }).statusCode).toBe(422)
    }
  })

  it('identifies terminal states', () => {
    expect(isTerminal('cancelled')).toBe(true)
    expect(isTerminal('refunded')).toBe(true)
    expect(isTerminal('placed')).toBe(false)
    expect(isTerminal('delivered')).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// CashOnDeliveryProvider tests
// ---------------------------------------------------------------------------
describe('CashOnDeliveryProvider', () => {
  it('createPayment returns immediate: true', async () => {
    const provider = new CashOnDeliveryProvider()
    const result = await provider.createPayment({
      orderId: 'test-order',
      transactionUuid: 'test-uuid',
      amount: 50000,
      currency: 'NPR',
      successUrl: 'http://example.com/success',
      failureUrl: 'http://example.com/failure',
    })
    expect(result.immediate).toBe(true)
    expect(result.formFields).toBeUndefined()
  })

  it('verifyPayment returns success: true', async () => {
    const provider = new CashOnDeliveryProvider()
    const result = await provider.verifyPayment({ transactionUuid: 'x', amount: 100 })
    expect(result.success).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// EsewaProvider signature tests
// ---------------------------------------------------------------------------
describe('EsewaProvider', () => {
  it('createPayment returns formFields with correct signed_field_names', async () => {
    const provider = new EsewaProvider('TEST_MERCHANT', 'test_secret')
    const result = await provider.createPayment({
      orderId: 'order-1',
      transactionUuid: 'uuid-1',
      amount: 150000, // 1500.00 NPR
      currency: 'NPR',
      successUrl: 'http://example.com/success',
      failureUrl: 'http://example.com/failure',
    })
    expect(result.formFields).toBeDefined()
    expect(result.formFields!['signed_field_names']).toBe(
      'total_amount,transaction_uuid,product_code',
    )
    expect(result.formFields!['product_code']).toBe('TEST_MERCHANT')
    expect(result.formFields!['total_amount']).toBe('1500.00')
    expect(result.formFields!['transaction_uuid']).toBe('uuid-1')
    expect(result.formFields!['signature']).toBeDefined()
    expect(result.actionUrl).toContain('esewa.com')
  })

  it('verifyPayment fails on bad rawData signature', async () => {
    const provider = new EsewaProvider('TEST_MERCHANT', 'test_secret')
    // Malformed Base64 JSON
    const result = await provider.verifyPayment({
      transactionUuid: 'uuid-1',
      amount: 150000,
      rawData: btoa(
        JSON.stringify({
          transaction_code: 'TX123',
          status: 'COMPLETE',
          total_amount: '1500.00',
          transaction_uuid: 'uuid-1',
          product_code: 'TEST_MERCHANT',
          signed_field_names: 'transaction_code,status,total_amount,transaction_uuid,product_code',
          signature: 'BAD_SIGNATURE',
        }),
      ),
    })
    // Should fail at signature check before attempting network status check
    expect(result.success).toBe(false)
    expect(result.message).toMatch(/signature/i)
  })
})

// ---------------------------------------------------------------------------
// CheckoutService — COD order creation
// ---------------------------------------------------------------------------
describe('CheckoutService — COD order', () => {
  it('creates order and decrements stock', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)

    // Seed cart in mock Redis
    const cartItems = [
      {
        variantId,
        productId: 'p1',
        productSlug: 'widget',
        productName: 'Test Widget',
        variantLabel: 'Default',
        imageUrl: null,
        price: variantPrice,
        currency: 'NPR',
        qty: 2,
        stockQty: 5,
      },
    ]
    const redisMock = makeRedisMock({
      [`cart:${tenantId}:${customerId}`]: JSON.stringify(cartItems),
    })

    // Enable COD for this tenant
    await prisma.tenantPaymentConfig.upsert({
      where: { tenantId_method: { tenantId, method: 'cod' } },
      create: { tenantId, method: 'cod', isEnabled: true },
      update: { isEnabled: true },
    })

    const svc = new CheckoutService(tenantId, db, prisma, redisMock as never)

    const result = await svc.createOrder({
      customerId,
      customerName: 'Test Buyer',
      paymentMethod: 'cod',
      address: { name: 'Test Buyer', line1: '123 Main St', city: 'Kathmandu' },
      successUrl: 'http://example.com/success',
      failureUrl: 'http://example.com/failure',
    })

    expect(result.orderId).toBeDefined()
    expect(result.orderNumber).toBeGreaterThanOrEqual(1001)
    expect(result.paymentInit.immediate).toBe(true)

    // Verify stock was decremented
    const variant = await prisma.variant.findUnique({ where: { id: variantId } })
    expect(variant!.stockQty).toBe(3) // 5 - 2

    // Verify cart was cleared
    expect(redisMock.del).toHaveBeenCalledWith(`cart:${tenantId}:${customerId}`)

    // Verify order in DB
    const order = await prisma.order.findUnique({ where: { id: result.orderId } })
    expect(order!.status).toBe('placed')
    expect(order!.paymentStatus).toBe('unpaid')
    expect(order!.paymentMethod).toBe('cod')
    expect(order!.total).toBe(variantPrice * 2)
  })

  it('rejects checkout when cart is empty', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const redisMock = makeRedisMock() // empty cart

    const svc = new CheckoutService(tenantId, db, prisma, redisMock as never)
    await expect(
      svc.createOrder({
        customerId,
        customerName: 'Test Buyer',
        paymentMethod: 'cod',
        address: { name: 'Test Buyer', line1: '123 Main St', city: 'Kathmandu' },
        successUrl: 'http://example.com/success',
        failureUrl: 'http://example.com/failure',
      }),
    ).rejects.toMatchObject({ statusCode: 400 })
  })

  it('rejects checkout when stock is insufficient', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const cartItems = [
      {
        variantId,
        productId: 'p1',
        productSlug: 'widget',
        productName: 'Test Widget',
        variantLabel: 'Default',
        imageUrl: null,
        price: variantPrice,
        currency: 'NPR',
        qty: 999, // exceeds stock
        stockQty: 3,
      },
    ]
    const redisMock = makeRedisMock({
      [`cart:${tenantId}:${customerId}`]: JSON.stringify(cartItems),
    })

    const svc = new CheckoutService(tenantId, db, prisma, redisMock as never)
    await expect(
      svc.createOrder({
        customerId,
        customerName: 'Test Buyer',
        paymentMethod: 'cod',
        address: { name: 'Test Buyer', line1: '123 Main St', city: 'Kathmandu' },
        successUrl: 'http://example.com/success',
        failureUrl: 'http://example.com/failure',
      }),
    ).rejects.toMatchObject({ statusCode: 409 })
  })
})
