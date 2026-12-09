import type { FastifyRequest } from 'fastify'
import type { PrismaClient } from '../../lib/prisma.js'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ResolvedTenant {
  id: string
  slug: string
  status: 'active' | 'suspended' | 'cancelled'
  name: string
}

export interface TenantResolutionStrategy {
  /**
   * Returns the tenant slug (or null if this strategy cannot resolve it from
   * the given request).
   */
  resolve(request: FastifyRequest): string | null
}

// ---------------------------------------------------------------------------
// Strategies
// ---------------------------------------------------------------------------

/**
 * SubdomainStrategy — extracts slug from {slug}.example.com.
 * Also handles {slug}.localhost for local development.
 */
export class SubdomainStrategy implements TenantResolutionStrategy {
  private platformBaseDomain: string

  constructor(platformBaseDomain: string) {
    this.platformBaseDomain = platformBaseDomain
  }

  resolve(request: FastifyRequest): string | null {
    const host = request.headers['host']
    if (!host) return null

    // Strip port if present
    const hostname = host.split(':')[0] ?? ''

    // Handle localhost (e.g. "acme.localhost")
    if (hostname.endsWith('.localhost')) {
      const slug = hostname.slice(0, -'.localhost'.length)
      return slug || null
    }

    // Handle platform domain (e.g. "acme.storefront.app")
    const domainSuffix = `.${this.platformBaseDomain}`
    if (hostname.endsWith(domainSuffix)) {
      const slug = hostname.slice(0, -domainSuffix.length)
      return slug || null
    }

    return null
  }
}

/**
 * HeaderFallbackStrategy — reads slug from X-Tenant-Slug header or ?tenant= query param.
 * Intended for internal testing and API clients.
 */
export class HeaderFallbackStrategy implements TenantResolutionStrategy {
  resolve(request: FastifyRequest): string | null {
    const header = request.headers['x-tenant-slug']
    if (typeof header === 'string' && header.length > 0) return header

    const query = (request.query as Record<string, unknown>)['tenant']
    if (typeof query === 'string' && query.length > 0) return query

    return null
  }
}

// ---------------------------------------------------------------------------
// TenantResolver
// ---------------------------------------------------------------------------

export class TenantResolver {
  private strategies: TenantResolutionStrategy[]
  private prisma: PrismaClient

  constructor(prisma: PrismaClient, strategies: TenantResolutionStrategy[]) {
    this.prisma = prisma
    this.strategies = strategies
  }

  async resolve(request: FastifyRequest): Promise<ResolvedTenant | null> {
    let slug: string | null = null

    for (const strategy of this.strategies) {
      slug = strategy.resolve(request)
      if (slug) break
    }

    if (!slug) return null

    const tenant = await this.prisma.tenant.findUnique({
      where: { slug },
      select: { id: true, slug: true, status: true, name: true },
    })

    return tenant as ResolvedTenant | null
  }
}
