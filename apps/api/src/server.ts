import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import sensible from '@fastify/sensible'

import prismaPlugin from './plugins/prisma.plugin.js'
import redisPlugin from './plugins/redis.plugin.js'
import notificationPlugin from './plugins/notification.plugin.js'
import authPlugin from './plugins/auth.plugin.js'
import tenantPlugin from './plugins/tenant.plugin.js'
import storagePlugin from './plugins/storage.plugin.js'
import analyticsPlugin from './plugins/analytics.plugin.js'
import billingPlugin from './plugins/billing.plugin.js'

import { authRoutes } from './modules/auth/auth.routes.js'
import { staffRoutes } from './modules/staff/staff.routes.js'
import { superAdminRoutes } from './modules/superadmin/superadmin.routes.js'
import { customerRoutes } from './modules/customer/customer.routes.js'
import { catalogRoutes } from './modules/catalog/catalog.routes.js'
import { storefrontRoutes } from './modules/storefront/storefront.routes.js'
import { checkoutRoutes } from './modules/orders/checkout.routes.js'
import { ordersAdminRoutes } from './modules/orders/orders-admin.routes.js'
import { themeRoutes } from './modules/theme/theme.routes.js'
import { analyticsRoutes } from './modules/analytics/analytics.routes.js'
import { billingRoutes } from './modules/billing/billing.routes.js'

export async function buildServer() {
  const server = Fastify({
    logger: {
      level: process.env['LOG_LEVEL'] ?? 'info',
    },
    requestIdHeader: 'x-request-id',
  })

  // ---- Security ----
  await server.register(helmet, {
    contentSecurityPolicy: false,
  })

  await server.register(cors, {
    origin: process.env['CORS_ORIGINS']?.split(',') ?? true,
    credentials: true,
  })

  await server.register(rateLimit, {
    global: false, // applied per-route where needed
    max: 100,
    timeWindow: '1 minute',
  })

  await server.register(sensible)

  // ---- Infrastructure plugins ----
  await server.register(prismaPlugin)
  await server.register(redisPlugin)
  await server.register(notificationPlugin)
  await server.register(storagePlugin)
  await server.register(analyticsPlugin)
  await server.register(billingPlugin)

  // ---- Auth + tenant context ----
  await server.register(authPlugin)
  await server.register(tenantPlugin)

  // ---- Routes ----
  await server.register(authRoutes)
  await server.register(staffRoutes)
  await server.register(superAdminRoutes)
  await server.register(customerRoutes)
  await server.register(catalogRoutes)
  await server.register(storefrontRoutes)
  await server.register(checkoutRoutes)
  await server.register(ordersAdminRoutes)
  await server.register(themeRoutes)
  await server.register(analyticsRoutes)
  await server.register(billingRoutes)

  // ---- Health checks ----
  server.get('/health', async () => ({
    status: 'ok',
    service: 'api',
    timestamp: new Date().toISOString(),
  }))

  server.get('/ready', async (_request, reply) => {
    try {
      await server.prisma.$queryRaw`SELECT 1`
      await server.redis.ping()
      return await reply.send({ status: 'ok', db: 'connected', redis: 'connected' })
    } catch (err) {
      return reply.status(503).send({ status: 'error', message: String(err) })
    }
  })

  // ---- Global error handler ----
  server.setErrorHandler(
    async (error: Error & { statusCode?: number; status?: number }, _request, reply) => {
      const statusCode = error.statusCode ?? error.status ?? 500

      // Don't expose internal errors in production
      const message =
        statusCode < 500 || process.env['NODE_ENV'] !== 'production'
          ? error.message
          : 'Internal server error'

      server.log.error({ err: error, statusCode }, 'Request error')
      return reply.status(statusCode).send({ error: message })
    },
  )

  return server
}
