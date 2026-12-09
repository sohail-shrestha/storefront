import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { BillingService } from './billing.service.js'
import { InvoiceService } from './invoice.service.js'
import { requireAuth, requirePermissions } from '../../plugins/auth.plugin.js'

const esewaVerifyQuery = z.object({
  invoiceId: z.string().uuid(),
  transaction_uuid: z.string().min(1),
})

const esewaPayBody = z.object({
  successUrl: z.string().url(),
  failureUrl: z.string().url(),
})

// eslint-disable-next-line @typescript-eslint/require-await
export async function billingRoutes(server: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------------------
  // Staff — billing dashboard
  // -------------------------------------------------------------------------

  server.get(
    '/staff/billing',
    { preHandler: [requireAuth, requirePermissions('billing:manage')] },
    async (request, reply) => {
      if (!request.tenant) return reply.code(400).send({ error: 'Tenant context required' })
      const svc = new BillingService(server.prisma, server.notify)
      return svc.getBillingSummary(request.tenant.id)
    },
  )

  server.get(
    '/staff/billing/invoices',
    { preHandler: [requireAuth, requirePermissions('billing:manage')] },
    async (request, reply) => {
      if (!request.tenant) return reply.code(400).send({ error: 'Tenant context required' })
      const svc = new InvoiceService(server.prisma)
      return svc.listInvoices(request.tenant.id)
    },
  )

  server.get(
    '/staff/billing/invoices/:id',
    { preHandler: [requireAuth, requirePermissions('billing:manage')] },
    async (request, reply) => {
      if (!request.tenant) return reply.code(400).send({ error: 'Tenant context required' })
      const params = request.params as { id: string }
      const svc = new InvoiceService(server.prisma)
      const invoice = await svc.getInvoice(params.id, request.tenant.id)
      if (!invoice) return reply.code(404).send({ error: 'Invoice not found' })
      return invoice
    },
  )

  /**
   * Returns eSewa form parameters for the tenant to pay an invoice via
   * the platform's eSewa merchant account.
   */
  server.post(
    '/staff/billing/invoices/:id/pay/esewa',
    { preHandler: [requireAuth, requirePermissions('billing:manage')] },
    async (request, reply) => {
      if (!request.tenant) return reply.code(400).send({ error: 'Tenant context required' })
      const params = request.params as { id: string }
      const body = esewaPayBody.parse(request.body)
      const svc = new InvoiceService(server.prisma)
      return svc.createEsewaPayParams(
        params.id,
        request.tenant.id,
        body.successUrl,
        body.failureUrl,
      )
    },
  )

  /**
   * Called by the admin SPA after eSewa redirects back.
   * Verifies payment server-side and marks invoice as paid.
   */
  server.get(
    '/staff/billing/esewa/verify',
    { preHandler: [requireAuth, requirePermissions('billing:manage')] },
    async (request, reply) => {
      if (!request.tenant) return reply.code(400).send({ error: 'Tenant context required' })
      const query = esewaVerifyQuery.parse(request.query)
      const svc = new InvoiceService(server.prisma)
      const result = await svc.verifyEsewaPayment(
        query.invoiceId,
        request.tenant.id,
        query.transaction_uuid,
      )
      if (result.verified) {
        // Reactivate tenant if suspended due to unpaid invoice
        const billingService = new BillingService(server.prisma, server.notify)
        const tenant = await server.prisma.tenant.findUnique({
          where: { id: request.tenant.id },
          select: { status: true },
        })
        if (tenant?.status === 'suspended') {
          await billingService.reactivateTenant(request.tenant.id)
        }
      }
      return result
    },
  )

  // -------------------------------------------------------------------------
  // Super-admin — plans
  // -------------------------------------------------------------------------

  const planCreateBody = z.object({
    name: z.string().min(1).max(50),
    description: z.string().max(500).optional(),
    priceNPR: z.number().int().min(0),
    priceUSD: z.number().int().min(0).default(0),
    visitorLimit: z.number().int().min(1),
    salesLimit: z.number().int().min(0).nullable().default(null),
    pageBuilderEnabled: z.boolean().default(false),
    maxStaffUsers: z.number().int().min(1).default(3),
    maxProducts: z.number().int().min(1).default(100),
    displayOrder: z.number().int().default(0),
  })

  const planUpdateBody = planCreateBody.partial()

  server.get('/superadmin/plans', async (request, reply) => {
    if (!request.jwtUser || request.jwtUser.type !== 'superadmin') {
      return reply.code(403).send({ error: 'Superadmin required' })
    }
    return server.prisma.plan.findMany({ orderBy: { displayOrder: 'asc' } })
  })

  server.post('/superadmin/plans', async (request, reply) => {
    if (!request.jwtUser || request.jwtUser.type !== 'superadmin') {
      return reply.code(403).send({ error: 'Superadmin required' })
    }
    const body = planCreateBody.parse(request.body)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const plan = await server.prisma.plan.create({ data: body as any })
    return reply.code(201).send(plan)
  })

  server.patch('/superadmin/plans/:id', async (request, reply) => {
    if (!request.jwtUser || request.jwtUser.type !== 'superadmin') {
      return reply.code(403).send({ error: 'Superadmin required' })
    }
    const params = request.params as { id: string }
    const body = planUpdateBody.parse(request.body)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const plan = await server.prisma.plan.update({ where: { id: params.id }, data: body as any })
    return plan
  })

  // -------------------------------------------------------------------------
  // Super-admin — tenant billing management
  // -------------------------------------------------------------------------

  server.patch('/superadmin/tenants/:id/plan', async (request, reply) => {
    if (!request.jwtUser || request.jwtUser.type !== 'superadmin') {
      return reply.code(403).send({ error: 'Superadmin required' })
    }
    const params = request.params as { id: string }
    const { planId } = z.object({ planId: z.string().uuid() }).parse(request.body)
    const billingService = new BillingService(server.prisma, server.notify)
    await billingService.assignPlan(params.id, planId)
    return reply.code(204).send()
  })

  server.post('/superadmin/tenants/:id/suspend', async (request, reply) => {
    if (!request.jwtUser || request.jwtUser.type !== 'superadmin') {
      return reply.code(403).send({ error: 'Superadmin required' })
    }
    const params = request.params as { id: string }
    const { reason } = z
      .object({ reason: z.string().default('Suspended by admin') })
      .parse(request.body)
    const billingService = new BillingService(server.prisma, server.notify)
    await billingService.suspendTenant(params.id, reason)
    return reply.code(204).send()
  })

  server.post('/superadmin/tenants/:id/reactivate', async (request, reply) => {
    if (!request.jwtUser || request.jwtUser.type !== 'superadmin') {
      return reply.code(403).send({ error: 'Superadmin required' })
    }
    const params = request.params as { id: string }
    const billingService = new BillingService(server.prisma, server.notify)
    await billingService.reactivateTenant(params.id)
    return reply.code(204).send()
  })

  server.post('/superadmin/invoices/:id/mark-paid', async (request, reply) => {
    if (!request.jwtUser || request.jwtUser.type !== 'superadmin') {
      return reply.code(403).send({ error: 'Superadmin required' })
    }
    const params = request.params as { id: string }
    const { tenantId, notes } = z
      .object({ tenantId: z.string().uuid(), notes: z.string().optional() })
      .parse(request.body)
    const svc = new InvoiceService(server.prisma)
    await svc.markPaid(params.id, tenantId, 'manual', 'admin-manual', request.jwtUser.sub)
    if (notes) {
      await server.prisma.invoice.update({
        where: { id: params.id },
        data: { notes },
      })
    }
    // Reactivate tenant if suspended due to unpaid invoice
    const billingService = new BillingService(server.prisma, server.notify)
    const tenant = await server.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { status: true },
    })
    if (tenant?.status === 'suspended') {
      await billingService.reactivateTenant(tenantId)
    }
    return reply.code(204).send()
  })

  // -------------------------------------------------------------------------
  // Super-admin — platform settings
  // -------------------------------------------------------------------------

  const { PlatformSettingService } = await import('./billing.service.js')

  server.get('/superadmin/settings', async (request, reply) => {
    if (!request.jwtUser || request.jwtUser.type !== 'superadmin') {
      return reply.code(403).send({ error: 'Superadmin required' })
    }
    const svc = new PlatformSettingService(server.prisma)
    return svc.getAll()
  })

  server.patch('/superadmin/settings', async (request, reply) => {
    if (!request.jwtUser || request.jwtUser.type !== 'superadmin') {
      return reply.code(403).send({ error: 'Superadmin required' })
    }
    const body = z.record(z.string(), z.string()).parse(request.body)
    const svc = new PlatformSettingService(server.prisma)
    for (const [key, value] of Object.entries(body)) {
      await svc.set(key, value)
    }
    return reply.code(204).send()
  })
}
