import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { CheckoutService } from './checkout.service.js'
import { requireAuth } from '../../plugins/auth.plugin.js'
import { cryptoService } from '../../services/crypto.service.js'

const checkoutBodySchema = z.object({
  paymentMethod: z.enum(['cod', 'esewa']),
  address: z.object({
    name: z.string().min(1).max(200),
    phone: z.string().max(20).optional(),
    line1: z.string().min(1).max(200),
    line2: z.string().max(200).optional(),
    city: z.string().min(1).max(100),
    state: z.string().max(100).optional(),
    postalCode: z.string().max(20).optional(),
    country: z.string().length(2).toUpperCase().default('NP'),
  }),
  notes: z.string().max(500).optional(),
  successUrl: z.string().url(),
  failureUrl: z.string().url(),
  variantIds: z.array(z.string().min(1)).min(1).optional(),
})

const verifyEsewaBodySchema = z.object({
  orderId: z.string().min(1),
  data: z.string().min(1), // Base64 JSON from eSewa success redirect
})

const paymentConfigBodySchema = z.object({
  method: z.enum(['cod', 'esewa']),
  isEnabled: z.boolean(),
  config: z
    .object({
      merchantCode: z.string().min(1),
      secretKey: z.string().min(1),
    })
    .optional(),
})

export async function checkoutRoutes(server: FastifyInstance): Promise<void> {
  function svc(request: FastifyRequest) {
    if (!request.tenant || !request.tenantPrisma) {
      throw Object.assign(new Error('Tenant not found'), { statusCode: 400 })
    }
    return new CheckoutService(request.tenant.id, request.tenantPrisma, server.prisma, server.redis)
  }

  // ---- Storefront: payment methods available to customers ----------------

  server.get('/sf/payment-methods', async (request, _reply) => {
    return svc(request).getAvailablePaymentMethods()
  })

  // ---- Storefront: checkout (customer) -----------------------------------

  server.post(
    '/sf/checkout',
    { preHandler: [requireAuth], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = request.jwtUser!
      if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })

      const body = checkoutBodySchema.safeParse(request.body)
      if (!body.success)
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })

      const result = await svc(request).createOrder({
        customerId: user.sub,
        customerName: user.sub, // name resolved at order creation from customer record
        paymentMethod: body.data.paymentMethod,
        address: {
          name: body.data.address.name,
          phone: body.data.address.phone,
          line1: body.data.address.line1,
          line2: body.data.address.line2,
          city: body.data.address.city,
          state: body.data.address.state,
          postalCode: body.data.address.postalCode,
          country: body.data.address.country,
        },
        notes: body.data.notes,
        successUrl: body.data.successUrl,
        failureUrl: body.data.failureUrl,
        variantIds: body.data.variantIds,
      })

      return reply.status(201).send(result)
    },
  )

  server.post(
    '/sf/checkout/esewa/verify',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const user = request.jwtUser!
      if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })

      const body = verifyEsewaBodySchema.safeParse(request.body)
      if (!body.success)
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })

      await svc(request).verifyEsewaPayment(body.data.orderId, user.sub, body.data.data)
      return reply.send({ message: 'Payment verified' })
    },
  )

  // ---- Storefront: customer order history --------------------------------

  server.get('/customer/orders', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })
    const q = z.object({ page: z.coerce.number().int().min(1).default(1) }).safeParse(request.query)
    return svc(request).listOrdersForCustomer(user.sub, q.data?.page ?? 1)
  })

  server.get('/customer/orders/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })
    const params = z.object({ id: z.string().min(1) }).safeParse(request.params)
    if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
    return svc(request).getOrderForCustomer(params.data.id, user.sub)
  })

  // ---- Staff: payment config management ----------------------------------

  server.get('/staff/payment-configs', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'staff') return reply.status(403).send({ error: 'Forbidden' })
    const configs = await svc(request).getAvailablePaymentMethods()
    // Return all methods (including disabled) for admin view
    const allMethods = ['cod', 'esewa'] as const
    const configMap = new Map(configs.map((c) => [c.method, c]))
    return allMethods.map((method) => ({
      method,
      isEnabled: configMap.get(method)?.isEnabled ?? false,
    }))
  })

  server.put('/staff/payment-configs', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'staff') return reply.status(403).send({ error: 'Forbidden' })

    const body = paymentConfigBodySchema.safeParse(request.body)
    if (!body.success)
      return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })

    const { method, isEnabled, config } = body.data
    if (method === 'esewa' && isEnabled && !config) {
      return reply.status(400).send({ error: 'eSewa merchant credentials are required' })
    }

    const service = svc(request)
    // Use upsert via raw prisma for the unique [tenantId, method] pair
    const existing = await service['db'].tenantPaymentConfig.findFirst({
      where: { method },
    })

    if (existing) {
      await service['db'].tenantPaymentConfig.update({
        where: { id: existing.id },
        data: {
          isEnabled,
          configJson: config ? cryptoService.encrypt(JSON.stringify(config)) : existing.configJson,
        },
      })
    } else {
      await service['db'].tenantPaymentConfig.create({
        data: {
          tenantId: request.tenant!.id,
          method,
          isEnabled,
          configJson: config ? cryptoService.encrypt(JSON.stringify(config)) : null,
        },
      })
    }

    return reply.send({ message: 'Payment config updated' })
  })
}
