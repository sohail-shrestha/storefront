import type { TenantScopedPrisma } from '../../lib/tenant-prisma.js'
import type { PrismaClient } from '../../lib/prisma.js'
import { assertTransition } from './order-state-machine.js'
import type { OrderStatus, PaymentStatus, ShipmentStatus } from '@prisma/client'

export interface ListOrdersQuery {
  page?: number | undefined
  limit?: number | undefined
  status?: string | undefined
  paymentStatus?: string | undefined
  paymentMethod?: string | undefined
  dateFrom?: string | undefined
  dateTo?: string | undefined
  search?: string | undefined
}

export class OrdersAdminService {
  constructor(
    private tenantId: string,
    private db: TenantScopedPrisma,
    private basePrisma: PrismaClient,
  ) {}

  async listOrders(query: ListOrdersQuery) {
    const page = query.page ?? 1
    const limit = query.limit ?? 20
    const skip = (page - 1) * limit

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: Record<string, any> = {}

    if (query.status) where['status'] = query.status
    if (query.paymentStatus) where['paymentStatus'] = query.paymentStatus
    if (query.paymentMethod) where['paymentMethod'] = query.paymentMethod
    if (query.dateFrom || query.dateTo) {
      where['createdAt'] = {}
      if (query.dateFrom) where['createdAt']['gte'] = new Date(query.dateFrom)
      if (query.dateTo) where['createdAt']['lte'] = new Date(query.dateTo)
    }
    if (query.search) {
      where['OR'] = [
        { customer: { name: { contains: query.search, mode: 'insensitive' } } },
        { customer: { email: { contains: query.search, mode: 'insensitive' } } },
      ]
    }

    const [items, total] = await Promise.all([
      this.db.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          customer: { select: { id: true, name: true, email: true } },
          items: { take: 3 },
          address: true,
          shipment: { select: { status: true, trackingNumber: true } },
        },
      }),
      this.db.order.count({ where }),
    ])

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) }
  }

  async listToFulfill() {
    return this.db.order.findMany({
      where: {
        status: { in: ['confirmed', 'processing'] },
        paymentStatus: { in: ['paid', 'unpaid'] }, // include COD (unpaid) + paid orders
      },
      orderBy: { createdAt: 'asc' },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        items: true,
        address: true,
        shipment: { select: { id: true, status: true, trackingNumber: true } },
      },
    })
  }

  async getOrder(orderId: string) {
    const order = await this.db.order.findFirst({
      where: { id: orderId },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        items: true,
        address: true,
        events: { orderBy: { createdAt: 'asc' } },
        shipment: { include: { events: { orderBy: { createdAt: 'asc' } } } },
      },
    })
    if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 })
    return order
  }

  async updateStatus(orderId: string, newStatus: OrderStatus, actorId: string, note?: string) {
    const order = await this.db.order.findFirst({ where: { id: orderId } })
    if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 })

    assertTransition(order.status as OrderStatus, newStatus)

    // COD orders become paid when delivered
    const paymentStatusUpdate: Partial<{ paymentStatus: PaymentStatus }> =
      newStatus === 'delivered' && order.paymentMethod === 'cod'
        ? { paymentStatus: 'paid' as PaymentStatus }
        : {}

    // Stock restock on cancellation
    if (newStatus === 'cancelled') {
      const items = await this.db.orderItem.findMany({ where: { orderId } })
      await this.basePrisma.$transaction(
        items
          .filter((i) => i.variantId !== null)
          .map((i) =>
            this.basePrisma.variant.updateMany({
              where: { id: i.variantId!, tenantId: this.tenantId },
              data: { stockQty: { increment: i.qty } },
            }),
          ),
      )
    }

    return this.basePrisma.$transaction([
      this.basePrisma.order.update({
        where: { id: orderId },
        data: {
          status: newStatus,
          ...paymentStatusUpdate,
          cancelledAt: newStatus === 'cancelled' ? new Date() : null,
          cancelReason: newStatus === 'cancelled' ? (note ?? null) : null,
        },
      }),
      this.basePrisma.orderEvent.create({
        data: {
          orderId,
          tenantId: this.tenantId,
          status: newStatus,
          actorType: 'staff',
          actorId,
          note: note ?? null,
        },
      }),
    ])
  }

  async createShipment(
    orderId: string,
    actorId: string,
    data: { trackingNumber?: string | undefined; note?: string | undefined },
  ) {
    const order = await this.db.order.findFirst({ where: { id: orderId } })
    if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 })
    if (order.status !== 'confirmed' && order.status !== 'processing') {
      throw Object.assign(new Error('Order must be confirmed or processing to create a shipment'), {
        statusCode: 422,
      })
    }

    const existing = await this.db.shipment.findFirst({ where: { orderId } })
    if (existing)
      throw Object.assign(new Error('Shipment already exists for this order'), { statusCode: 409 })

    return this.basePrisma.$transaction(async (tx) => {
      const shipment = await tx.shipment.create({
        data: {
          orderId,
          tenantId: this.tenantId,
          trackingNumber: data.trackingNumber ?? null,
          status: 'processing' as ShipmentStatus,
          events: {
            create: {
              status: 'processing' as ShipmentStatus,
              actorType: 'staff',
              actorId,
              note: data.note ?? null,
            },
          },
        },
      })
      // Transition order to processing
      if (order.status === 'confirmed') {
        assertTransition(order.status as OrderStatus, 'processing')
        await tx.order.update({
          where: { id: orderId },
          data: { status: 'processing' as OrderStatus },
        })
        await tx.orderEvent.create({
          data: {
            orderId,
            tenantId: this.tenantId,
            status: 'processing' as OrderStatus,
            actorType: 'staff',
            actorId,
            note: 'Shipment created',
          },
        })
      }
      return shipment
    })
  }

  async updateShipment(
    orderId: string,
    actorId: string,
    data: {
      status?: ShipmentStatus | undefined
      trackingNumber?: string | undefined
      note?: string | undefined
    },
  ) {
    const shipment = await this.db.shipment.findFirst({ where: { orderId } })
    if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })

    return this.basePrisma.$transaction(async (tx) => {
      const updated = await tx.shipment.update({
        where: { id: shipment.id },
        data: {
          ...(data.status ? { status: data.status } : {}),
          ...(data.trackingNumber !== undefined ? { trackingNumber: data.trackingNumber } : {}),
        },
      })
      if (data.status) {
        await tx.shipmentEvent.create({
          data: {
            shipmentId: shipment.id,
            status: data.status,
            actorType: 'staff',
            actorId,
            note: data.note ?? null,
          },
        })

        // If shipment is delivered, transition order to shipped then delivered
        if (data.status === 'shipped') {
          const order = await tx.order.findFirst({ where: { id: orderId } })
          if (order && order.status === 'processing') {
            assertTransition(order.status as OrderStatus, 'shipped')
            await tx.order.update({
              where: { id: orderId },
              data: { status: 'shipped' as OrderStatus },
            })
            await tx.orderEvent.create({
              data: {
                orderId,
                tenantId: this.tenantId,
                status: 'shipped' as OrderStatus,
                actorType: 'staff',
                actorId,
              },
            })
          }
        }
      }
      return updated
    })
  }
}
