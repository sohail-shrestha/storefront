import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { AnalyticsService } from './analytics.service.js'
import { isBot, hashVisitorId, toDateStr } from './analytics.utils.js'
import { requireAuth, requirePermissions } from '../../plugins/auth.plugin.js'

const pageViewBody = z.object({
  path: z.string().min(1).max(2000),
  visitorId: z.string().max(128).optional(),
  referrer: z.string().max(2000).optional(),
})

const statsQuery = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
})

// eslint-disable-next-line @typescript-eslint/require-await
export async function analyticsRoutes(server: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------------------
  // Public storefront — record a page view
  // -------------------------------------------------------------------------

  server.post(
    '/sf/pageview',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (request, reply) => {
      if (!request.tenant || !request.tenantPrisma) {
        return reply.code(404).send({ error: 'Tenant not found' })
      }

      const ua = (request.headers['user-agent'] as string | undefined) ?? ''
      if (isBot(ua)) return reply.code(204).send()

      const body = pageViewBody.parse(request.body)

      // Resolve visitor ID: use cookie value from body, else derive a fallback hash
      const dateStr = toDateStr(new Date())
      const ip = request.ip
      const visitorId = body.visitorId ?? hashVisitorId(ip, ua, request.tenant.id, dateStr)

      const svc = new AnalyticsService(request.tenant.id, request.tenantPrisma, server.redis)
      await svc.trackPageView(visitorId, body.path, body.referrer)

      return reply.code(204).send()
    },
  )

  // -------------------------------------------------------------------------
  // Staff — analytics dashboard
  // -------------------------------------------------------------------------

  server.get(
    '/staff/analytics',
    { preHandler: [requireAuth, requirePermissions('analytics:read')] },
    async (request, reply) => {
      if (!request.tenant || !request.tenantPrisma) {
        return reply.code(400).send({ error: 'Tenant context required' })
      }
      const query = statsQuery.parse(request.query)
      const svc = new AnalyticsService(request.tenant.id, request.tenantPrisma, server.redis)
      return svc.getStats(query.days)
    },
  )

  server.get(
    '/staff/analytics/top-pages',
    { preHandler: [requireAuth, requirePermissions('analytics:read')] },
    async (request, reply) => {
      if (!request.tenant || !request.tenantPrisma) {
        return reply.code(400).send({ error: 'Tenant context required' })
      }
      const query = statsQuery.parse(request.query)
      const svc = new AnalyticsService(request.tenant.id, request.tenantPrisma, server.redis)
      return svc.getTopPages(query.days)
    },
  )

  server.get(
    '/staff/analytics/usage',
    { preHandler: [requireAuth, requirePermissions('analytics:read')] },
    async (request, reply) => {
      if (!request.tenant || !request.tenantPrisma) {
        return reply.code(400).send({ error: 'Tenant context required' })
      }
      const svc = new AnalyticsService(request.tenant.id, request.tenantPrisma, server.redis)
      return svc.getCurrentUsage()
    },
  )

  // -------------------------------------------------------------------------
  // Staff — manual rollup trigger (for testing / ops)
  // -------------------------------------------------------------------------

  server.post(
    '/staff/analytics/rollup',
    { preHandler: [requireAuth, requirePermissions('analytics:read')] },
    async (request, reply) => {
      if (!request.tenant || !request.tenantPrisma) {
        return reply.code(400).send({ error: 'Tenant context required' })
      }
      const query = request.query as Record<string, string>
      const dateStr = query['date'] ?? toDateStr(new Date(Date.now() - 86400000)) // yesterday
      const svc = new AnalyticsService(request.tenant.id, request.tenantPrisma, server.redis)
      const result = await svc.rollupDay(dateStr)
      return result
    },
  )
}
