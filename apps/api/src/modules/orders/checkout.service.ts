import type { PrismaClient } from '../../lib/prisma.js'
import type { TenantScopedPrisma } from '../../lib/tenant-prisma.js'
import type { Redis } from '../../lib/redis.js'
import type { StorefrontCartItem } from '../storefront/storefront.service.js'
import { CashOnDeliveryProvider } from '../../services/payment/cod.provider.js'
import { EsewaProvider } from '../../services/payment/esewa.provider.js'
import type { PaymentProvider, PaymentInitResult } from '../../services/payment/payment-provider.js'
import { assertTransition } from './order-state-machine.js'
import type { OrderStatus, PaymentStatus, PaymentMethod } from '@prisma/client'
import { cryptoService } from '../../services/crypto.service.js'

function cartKey(tenantId: string, customerId: string): string {
  return `cart:${tenantId}:${customerId}`
}

export interface CheckoutAddress {
  name: string
  phone?: string | undefined
  line1: string
  line2?: string | undefined
  city: string
  state?: string | undefined
  postalCode?: string | undefined
  country?: string | undefined
}

export interface CreateOrderParams {
  customerId: string
  customerName: string
  paymentMethod: 'cod' | 'esewa'
  address: CheckoutAddress
  notes?: string | undefined
  successUrl: string
  failureUrl: string
  variantIds?: string[] | undefined
}

export interface CreateOrderResult {
  orderId: string
  orderNumber: number
  paymentInit: PaymentInitResult
}

export class CheckoutService {
  constructor(
    private tenantId: string,
    private db: TenantScopedPrisma,
    private basePrisma: PrismaClient,
    private redis: Redis,
  ) {}

  private async getPaymentProvider(method: 'cod' | 'esewa'): Promise<PaymentProvider> {
    if (method === 'cod') {
      return new CashOnDeliveryProvider()
    }

    // Load eSewa config from TenantPaymentConfig
    const config = await this.db.tenantPaymentConfig.findFirst({
      where: { method: 'esewa', isEnabled: true },
    })
    if (!config || !config.configJson) {
      throw Object.assign(new Error('eSewa is not configured for this store'), { statusCode: 400 })
    }
    const { merchantCode, secretKey } = JSON.parse(cryptoService.decrypt(config.configJson)) as {
      merchantCode: string
      secretKey: string
    }
    return new EsewaProvider(merchantCode, secretKey)
  }

  async getAvailablePaymentMethods(): Promise<{ method: string; isEnabled: boolean }[]> {
    const configs = await this.db.tenantPaymentConfig.findMany({
      where: { isEnabled: true },
      select: { method: true, isEnabled: true },
    })
    return configs.map((c) => ({ method: c.method, isEnabled: c.isEnabled }))
  }

  async createOrder(params: CreateOrderParams): Promise<CreateOrderResult> {
    // 1. Load cart
    const raw = await this.redis.get(cartKey(this.tenantId, params.customerId))
    if (!raw) throw Object.assign(new Error('Cart is empty'), { statusCode: 400 })
    const allCartItems = JSON.parse(raw) as StorefrontCartItem[]
    if (!allCartItems.length) throw Object.assign(new Error('Cart is empty'), { statusCode: 400 })

    // If specific variantIds requested, only check out those items
    const selectedIds = params.variantIds ? new Set(params.variantIds) : null
    const cartItems = selectedIds
      ? allCartItems.filter((i) => selectedIds.has(i.variantId))
      : allCartItems
    if (!cartItems.length)
      throw Object.assign(new Error('None of the selected items are in the cart'), {
        statusCode: 400,
      })

    // 2. Validate payment method is enabled
    if (params.paymentMethod !== 'cod') {
      await this.getPaymentProvider(params.paymentMethod) // throws if disabled/unconfigured
    }

    // 3. Create order in a transaction with stock decrement
    const result = await this.basePrisma.$transaction(async (tx) => {
      // Lock and validate stock for each variant
      for (const item of cartItems) {
        const variant = await tx.variant.findFirst({
          where: { id: item.variantId, tenantId: this.tenantId, isActive: true },
        })
        if (!variant) {
          throw Object.assign(new Error(`Variant "${item.variantLabel}" is no longer available`), {
            statusCode: 409,
          })
        }
        if (variant.stockQty < item.qty) {
          throw Object.assign(
            new Error(
              `Insufficient stock for "${item.productName} — ${item.variantLabel}". ` +
                `Available: ${variant.stockQty}, requested: ${item.qty}`,
            ),
            { statusCode: 409 },
          )
        }
      }

      // Sequential order number per tenant
      const agg = await tx.order.aggregate({
        where: { tenantId: this.tenantId },
        _max: { orderNumber: true },
      })
      const orderNumber = (agg._max.orderNumber ?? 1000) + 1

      const subtotal = cartItems.reduce((s, i) => s + i.price * i.qty, 0)
      const total = subtotal

      // Create the order
      const order = await tx.order.create({
        data: {
          tenantId: this.tenantId,
          customerId: params.customerId,
          orderNumber,
          paymentMethod: params.paymentMethod as PaymentMethod,
          subtotal,
          total,
          currency: cartItems[0]?.currency ?? 'NPR',
          notes: params.notes ?? null,
          address: {
            create: {
              name: params.address.name,
              phone: params.address.phone ?? null,
              line1: params.address.line1,
              line2: params.address.line2 ?? null,
              city: params.address.city,
              state: params.address.state ?? null,
              postalCode: params.address.postalCode ?? null,
              country: params.address.country ?? 'NP',
            },
          },
          items: {
            create: cartItems.map((item) => ({
              tenantId: this.tenantId,
              variantId: item.variantId,
              productName: item.productName,
              productSlug: item.productSlug,
              variantSku: item.variantLabel, // best available snapshot
              variantLabel: item.variantLabel,
              imageUrl: item.imageUrl ?? null,
              unitPrice: item.price,
              qty: item.qty,
              total: item.price * item.qty,
              currency: item.currency,
            })),
          },
          events: {
            create: {
              tenantId: this.tenantId,
              status: 'placed' as OrderStatus,
              actorType: 'customer',
              actorId: params.customerId,
            },
          },
        },
      })

      // Decrement stock
      for (const item of cartItems) {
        await tx.variant.update({
          where: { id: item.variantId },
          data: { stockQty: { decrement: item.qty } },
        })
      }

      return { order, orderNumber }
    })

    // 4. Remove checked-out items from cart (preserve any unselected items)
    const orderedIds = new Set(cartItems.map((i) => i.variantId))
    const remaining = allCartItems.filter((i) => !orderedIds.has(i.variantId))
    if (remaining.length > 0) {
      await this.redis.set(
        cartKey(this.tenantId, params.customerId),
        JSON.stringify(remaining),
        'EX',
        60 * 60 * 24 * 30,
      )
    } else {
      await this.redis.del(cartKey(this.tenantId, params.customerId))
    }

    // 5. Generate payment init
    const provider = await this.getPaymentProvider(params.paymentMethod)
    const paymentInit = await provider.createPayment({
      orderId: result.order.id,
      transactionUuid: result.order.id,
      amount: result.order.total,
      currency: result.order.currency,
      successUrl: params.successUrl,
      failureUrl: params.failureUrl,
    })

    // 6. Store paymentRef for eSewa verification
    if (params.paymentMethod === 'esewa') {
      await this.basePrisma.order.update({
        where: { id: result.order.id },
        data: { paymentRef: result.order.id },
      })
    }

    return {
      orderId: result.order.id,
      orderNumber: result.orderNumber,
      paymentInit,
    }
  }

  async verifyEsewaPayment(orderId: string, customerId: string, rawData: string): Promise<void> {
    const order = await this.db.order.findFirst({
      where: { id: orderId, customerId, paymentMethod: 'esewa' },
    })
    if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 })
    if (order.paymentStatus === 'paid') return // idempotent

    const provider = await this.getPaymentProvider('esewa')
    const result = await provider.verifyPayment({
      transactionUuid: order.id,
      amount: order.total,
      rawData,
    })

    if (!result.success) {
      await this.basePrisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'failed' as PaymentStatus },
      })
      throw Object.assign(new Error(result.message ?? 'Payment verification failed'), {
        statusCode: 402,
      })
    }

    // Transition placed → confirmed + mark paid
    assertTransition(order.status as OrderStatus, 'confirmed')
    await this.basePrisma.$transaction([
      this.basePrisma.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: 'paid' as PaymentStatus,
          status: 'confirmed' as OrderStatus,
        },
      }),
      this.basePrisma.orderEvent.create({
        data: {
          orderId: order.id,
          tenantId: this.tenantId,
          status: 'confirmed' as OrderStatus,
          actorType: 'system',
          note: `eSewa payment verified. Ref: ${result.transactionId ?? 'n/a'}`,
        },
      }),
    ])
  }

  async getOrderForCustomer(orderId: string, customerId: string) {
    const order = await this.db.order.findFirst({
      where: { id: orderId, customerId },
      include: {
        items: true,
        address: true,
        events: { orderBy: { createdAt: 'asc' } },
        shipment: { include: { events: { orderBy: { createdAt: 'asc' } } } },
      },
    })
    if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 })
    return order
  }

  async listOrdersForCustomer(customerId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit
    const [items, total] = await Promise.all([
      this.db.order.findMany({
        where: { customerId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { items: { take: 3 } },
      }),
      this.db.order.count({ where: { customerId } }),
    ])
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) }
  }
}
