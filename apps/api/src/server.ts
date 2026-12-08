import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'

export async function buildServer() {
  const server = Fastify({
    logger: {
      level: process.env['LOG_LEVEL'] ?? 'info',
      // pino structured logging — tenant_id and request_id added per-request in M1
    },
    requestIdHeader: 'x-request-id',
  })

  // Security headers
  await server.register(helmet, {
    contentSecurityPolicy: false, // configured per-route in M3+
  })

  // CORS — tightened per-environment in M1+
  await server.register(cors, {
    origin: process.env['CORS_ORIGINS']?.split(',') ?? true,
    credentials: true,
  })

  // Health check — required by Docker Compose and load balancers
  server.get('/health', async () => ({
    status: 'ok',
    service: 'api',
    timestamp: new Date().toISOString(),
  }))

  return server
}
