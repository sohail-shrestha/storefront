import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { SuperAdminService } from './superadmin.service.js'
import { AuditService } from './audit.service.js'
import { requireAuth } from '../../plugins/auth.plugin.js'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

const refreshSchema = z.object({
  refreshToken: z.string().optional(),
})

/** Guard: request.jwtUser must have type 'superadmin'. */
async function requireSuperAdmin(
  request: Parameters<typeof requireAuth>[0],
  reply: Parameters<typeof requireAuth>[1],
) {
  await requireAuth(request, reply)
  const user = request.jwtUser
  if (!user || user.type !== 'superadmin') {
    return reply.status(403).send({ error: 'Forbidden' })
  }
}

export async function superAdminRoutes(server: FastifyInstance): Promise<void> {
  const getService = () =>
    new SuperAdminService(server.prisma, server.redis, server.jwt.sign.bind(server.jwt))
  const getAudit = () => new AuditService(server.prisma)

  // ---------------------------------------------------------------------------
  // Auth
  // ---------------------------------------------------------------------------

  server.post(
    '/superadmin/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const body = loginSchema.safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
      }

      const { accessToken, refreshToken } = await getService().login(
        body.data.email,
        body.data.password,
      )

      reply.setCookie('saRefreshToken', refreshToken, {
        httpOnly: true,
        path: '/superadmin',
        sameSite: 'lax',
        secure: process.env['NODE_ENV'] === 'production',
        maxAge: 7 * 24 * 60 * 60,
      })

      return reply.send({ accessToken })
    },
  )

  server.post('/superadmin/auth/refresh', async (request, reply) => {
    const cookieToken = request.cookies['saRefreshToken']
    const bodyToken = refreshSchema.safeParse(request.body).data?.refreshToken
    const token = cookieToken ?? bodyToken

    if (!token) return reply.status(401).send({ error: 'No refresh token provided' })

    const { accessToken, refreshToken } = await getService().refresh(token)

    reply.setCookie('saRefreshToken', refreshToken, {
      httpOnly: true,
      path: '/superadmin',
      sameSite: 'lax',
      secure: process.env['NODE_ENV'] === 'production',
      maxAge: 7 * 24 * 60 * 60,
    })

    return reply.send({ accessToken })
  })

  server.post(
    '/superadmin/auth/logout',
    { preHandler: [requireSuperAdmin] },
    async (request, reply) => {
      await getService().logout(request.jwtUser!.sub)
      reply.clearCookie('saRefreshToken', { path: '/superadmin' })
      return reply.send({ message: 'Logged out' })
    },
  )

  // ---------------------------------------------------------------------------
  // Dashboard
  // ---------------------------------------------------------------------------

  server.get(
    '/superadmin/dashboard',
    { preHandler: [requireSuperAdmin] },
    async (_request, reply) => {
      const stats = await getService().getDashboardStats()
      return reply.send(stats)
    },
  )

  // ---------------------------------------------------------------------------
  // Tenants
  // ---------------------------------------------------------------------------

  server.get('/superadmin/tenants', { preHandler: [requireSuperAdmin] }, async (request, reply) => {
    const q = request.query as {
      page?: string
      limit?: string
      status?: string
      planId?: string
      search?: string
    }
    const page = Math.max(1, parseInt(q.page ?? '1', 10))
    const limit = Math.min(100, Math.max(1, parseInt(q.limit ?? '20', 10)))
    const result = await getService().listTenants({
      page,
      limit,
      ...(q.status ? { status: q.status } : {}),
      ...(q.planId ? { planId: q.planId } : {}),
      ...(q.search ? { search: q.search } : {}),
    })
    return reply.send(result)
  })

  server.get(
    '/superadmin/tenants/:id',
    { preHandler: [requireSuperAdmin] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const detail = await getService().getTenantDetail(id)
      if (!detail) return reply.code(404).send({ error: 'Tenant not found' })
      return reply.send(detail)
    },
  )

  // ---------------------------------------------------------------------------
  // Audit log
  // ---------------------------------------------------------------------------

  server.get(
    '/superadmin/audit-log',
    { preHandler: [requireSuperAdmin] },
    async (request, reply) => {
      const q = request.query as {
        page?: string
        limit?: string
        entityType?: string
        entityId?: string
      }
      const page = Math.max(1, parseInt(q.page ?? '1', 10))
      const limit = Math.min(100, Math.max(1, parseInt(q.limit ?? '50', 10)))
      const result = await getAudit().list({
        page,
        limit,
        ...(q.entityType ? { entityType: q.entityType } : {}),
        ...(q.entityId ? { entityId: q.entityId } : {}),
      })
      return reply.send(result)
    },
  )

  // ---------------------------------------------------------------------------
  // Plan actions (with audit logging)
  // ---------------------------------------------------------------------------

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

  server.get('/superadmin/plans', { preHandler: [requireSuperAdmin] }, async (_request, reply) => {
    const plans = await server.prisma.plan.findMany({ orderBy: { displayOrder: 'asc' } })
    return reply.send(plans)
  })

  server.post('/superadmin/plans', { preHandler: [requireSuperAdmin] }, async (request, reply) => {
    const body = planCreateBody.parse(request.body)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const plan = await server.prisma.plan.create({ data: body as any })
    await getAudit().log({
      adminId: request.jwtUser!.sub,
      action: 'plan.create',
      entityType: 'plan',
      entityId: plan.id,
      metadata: { name: plan.name, priceNPR: plan.priceNPR },
    })
    return reply.code(201).send(plan)
  })

  server.patch(
    '/superadmin/plans/:id',
    { preHandler: [requireSuperAdmin] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const body = planUpdateBody.parse(request.body)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const plan = await server.prisma.plan.update({ where: { id }, data: body as any })
      await getAudit().log({
        adminId: request.jwtUser!.sub,
        action: 'plan.update',
        entityType: 'plan',
        entityId: plan.id,
        metadata: body as Record<string, unknown>,
      })
      return reply.send(plan)
    },
  )

  // ---------------------------------------------------------------------------
  // Tenant billing actions (with audit logging)
  // ---------------------------------------------------------------------------

  const { BillingService } = await import('../billing/billing.service.js')
  const { InvoiceService } = await import('../billing/invoice.service.js')

  server.patch(
    '/superadmin/tenants/:id/plan',
    { preHandler: [requireSuperAdmin] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const { planId } = z.object({ planId: z.string().uuid() }).parse(request.body)
      const billingService = new BillingService(server.prisma, server.notify)
      await billingService.assignPlan(id, planId)
      await getAudit().log({
        adminId: request.jwtUser!.sub,
        action: 'tenant.plan_assign',
        entityType: 'tenant',
        entityId: id,
        metadata: { planId },
      })
      return reply.code(204).send()
    },
  )

  server.post(
    '/superadmin/tenants/:id/suspend',
    { preHandler: [requireSuperAdmin] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const { reason } = z
        .object({ reason: z.string().default('Suspended by admin') })
        .parse(request.body)
      const billingService = new BillingService(server.prisma, server.notify)
      await billingService.suspendTenant(id, reason)
      await getAudit().log({
        adminId: request.jwtUser!.sub,
        action: 'tenant.suspend',
        entityType: 'tenant',
        entityId: id,
        metadata: { reason },
      })
      return reply.code(204).send()
    },
  )

  server.post(
    '/superadmin/tenants/:id/reactivate',
    { preHandler: [requireSuperAdmin] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const billingService = new BillingService(server.prisma, server.notify)
      await billingService.reactivateTenant(id)
      await getAudit().log({
        adminId: request.jwtUser!.sub,
        action: 'tenant.reactivate',
        entityType: 'tenant',
        entityId: id,
      })
      return reply.code(204).send()
    },
  )

  server.post(
    '/superadmin/invoices/:id/mark-paid',
    { preHandler: [requireSuperAdmin] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const { tenantId, notes } = z
        .object({ tenantId: z.string().uuid(), notes: z.string().optional() })
        .parse(request.body)
      const svc = new InvoiceService(server.prisma)
      await svc.markPaid(id, tenantId, 'manual', 'admin-manual', request.jwtUser!.sub)
      if (notes) {
        await server.prisma.invoice.update({ where: { id }, data: { notes } })
      }
      const billingService = new BillingService(server.prisma, server.notify)
      const tenant = await server.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { status: true },
      })
      if (tenant?.status === 'suspended') {
        await billingService.reactivateTenant(tenantId)
        await getAudit().log({
          adminId: request.jwtUser!.sub,
          action: 'tenant.reactivate',
          entityType: 'tenant',
          entityId: tenantId,
          metadata: { reason: 'invoice_paid' },
        })
      }
      await getAudit().log({
        adminId: request.jwtUser!.sub,
        action: 'invoice.mark_paid',
        entityType: 'invoice',
        entityId: id,
        metadata: { tenantId, notes },
      })
      return reply.code(204).send()
    },
  )

  // ---------------------------------------------------------------------------
  // Platform settings
  // ---------------------------------------------------------------------------

  const { PlatformSettingService } = await import('../billing/billing.service.js')

  server.get(
    '/superadmin/settings',
    { preHandler: [requireSuperAdmin] },
    async (_request, reply) => {
      const svc = new PlatformSettingService(server.prisma)
      return reply.send(await svc.getAll())
    },
  )

  server.patch(
    '/superadmin/settings',
    { preHandler: [requireSuperAdmin] },
    async (request, reply) => {
      const body = z.record(z.string(), z.string()).parse(request.body)
      const svc = new PlatformSettingService(server.prisma)
      for (const [key, value] of Object.entries(body)) {
        await svc.set(key, value)
      }
      await getAudit().log({
        adminId: request.jwtUser!.sub,
        action: 'settings.update',
        entityType: 'settings',
        metadata: body,
      })
      return reply.code(204).send()
    },
  )
}
