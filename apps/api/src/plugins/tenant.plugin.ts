import fp from 'fastify-plugin'
import type { FastifyPluginAsync } from 'fastify'
import {
  TenantResolver,
  SubdomainStrategy,
  HeaderFallbackStrategy,
  type ResolvedTenant,
} from '../modules/tenant/tenant-resolver.js'
import { createTenantScopedPrisma, type TenantScopedPrisma } from '../lib/tenant-prisma.js'

declare module 'fastify' {
  interface FastifyRequest {
    tenant: ResolvedTenant | null
    tenantPrisma: TenantScopedPrisma | null
  }
}

const tenantPlugin: FastifyPluginAsync = async (server) => {
  const baseDomain = process.env['PLATFORM_BASE_DOMAIN'] ?? 'localhost'

  const resolver = new TenantResolver(server.prisma, [
    new SubdomainStrategy(baseDomain),
    new HeaderFallbackStrategy(),
  ])

  server.decorateRequest('tenant', null)
  server.decorateRequest('tenantPrisma', null)

  server.addHook('onRequest', async (request) => {
    const tenant = await resolver.resolve(request)
    request.tenant = tenant ?? null
    request.tenantPrisma = tenant ? createTenantScopedPrisma(server.prisma, tenant.id) : null
  })
}

export default fp(tenantPlugin, { name: 'tenant', dependencies: ['prisma'] })
