import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { OrdersAdminService } from './orders-admin.service.js'
import { requireAuth } from '../../plugins/auth.plugin.js'
import type { OrderStatus, ShipmentStatus } from '@prisma/client'

const orderIdParamSchema = z.object({ id: z.string().min(1) })

const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().optional(),
  paymentStatus: z.string().optional(),
  paymentMethod: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  search: z.string().optional(),
})

const updateStatusBodySchema = z.object({
  status: z.enum([
    'placed',
    'confirmed',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
    'refunded',
  ]),
  note: z.string().max(500).optional(),
})

const createShipmentBodySchema = z.object({
  trackingNumber: z.string().max(200).optional(),
  note: z.string().max(500).optional(),
})

const updateShipmentBodySchema = z.object({
  status: z.enum(['pending', 'processing', 'shipped', 'delivered', 'failed']).optional(),
  trackingNumber: z.string().max(200).optional(),
  note: z.string().max(500).optional(),
})

export async function ordersAdminRoutes(server: FastifyInstance): Promise<void> {
  function svc(request: FastifyRequest) {
    if (!request.tenant || !request.tenantPrisma) {
      throw Object.assign(new Error('Tenant not found'), { statusCode: 400 })
    }
    return new OrdersAdminService(request.tenant.id, request.tenantPrisma, server.prisma)
  }

  function requireStaff(request: FastifyRequest) {
    if (!request.jwtUser || request.jwtUser.type !== 'staff') {
      throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
    }
    return request.jwtUser
  }

  // GET /staff/orders
  server.get('/staff/orders', { preHandler: [requireAuth] }, async (request, reply) => {
    requireStaff(request)
    const q = listOrdersQuerySchema.safeParse(request.query)
    if (!q.success) return reply.status(400).send({ error: 'Invalid query' })
    return svc(request).listOrders(q.data)
  })

  // GET /staff/orders/to-fulfill
  server.get('/staff/orders/to-fulfill', { preHandler: [requireAuth] }, async (request, _reply) => {
    requireStaff(request)
    return svc(request).listToFulfill()
  })

  // GET /staff/orders/:id
  server.get('/staff/orders/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    requireStaff(request)
    const params = orderIdParamSchema.safeParse(request.params)
    if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
    return svc(request).getOrder(params.data.id)
  })

  // PATCH /staff/orders/:id/status
  server.patch(
    '/staff/orders/:id/status',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const user = requireStaff(request)
      const params = orderIdParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      const body = updateStatusBodySchema.safeParse(request.body)
      if (!body.success)
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
      await svc(request).updateStatus(
        params.data.id,
        body.data.status as OrderStatus,
        user.sub,
        body.data.note,
      )
      return reply.send({ message: 'Status updated' })
    },
  )

  // POST /staff/orders/:id/shipment
  server.post(
    '/staff/orders/:id/shipment',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const user = requireStaff(request)
      const params = orderIdParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      const body = createShipmentBodySchema.safeParse(request.body)
      if (!body.success)
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
      const shipment = await svc(request).createShipment(params.data.id, user.sub, {
        ...(body.data.trackingNumber !== undefined
          ? { trackingNumber: body.data.trackingNumber }
          : {}),
        ...(body.data.note !== undefined ? { note: body.data.note } : {}),
      })
      return reply.status(201).send(shipment)
    },
  )

  // PATCH /staff/orders/:id/shipment
  server.patch(
    '/staff/orders/:id/shipment',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const user = requireStaff(request)
      const params = orderIdParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      const body = updateShipmentBodySchema.safeParse(request.body)
      if (!body.success)
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
      const updated = await svc(request).updateShipment(params.data.id, user.sub, {
        ...(body.data.status !== undefined ? { status: body.data.status as ShipmentStatus } : {}),
        ...(body.data.trackingNumber !== undefined
          ? { trackingNumber: body.data.trackingNumber }
          : {}),
        ...(body.data.note !== undefined ? { note: body.data.note } : {}),
      })
      return reply.send(updated)
    },
  )
}
