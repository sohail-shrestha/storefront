/**
 * Nitro server middleware — tenant resolution.
 *
 * Runs before every Nitro request. Skips static assets.
 * - Extracts tenant slug from hostname (subdomain) or X-Tenant-Slug header / ?tenant= query.
 * - Calls the API /sf/tenant endpoint to verify the store exists.
 * - Stores the resolved tenant in event.context.tenant.
 * - Throws 404 for unknown stores and 503 for suspended stores.
 */

interface ResolvedTenant {
  id: string
  slug: string
  name: string
  status: 'active' | 'suspended' | 'cancelled'
}

function extractSlug(host: string, platformBaseDomain: string): string | null {
  const hostname = host.split(':')[0] ?? ''

  // {slug}.localhost  — local dev
  if (hostname.endsWith('.localhost')) {
    const slug = hostname.slice(0, -'.localhost'.length)
    return slug || null
  }

  // {slug}.example.com  — production platform domain
  const domainSuffix = `.${platformBaseDomain}`
  if (hostname.endsWith(domainSuffix)) {
    const slug = hostname.slice(0, -domainSuffix.length)
    return slug || null
  }

  return null
}

export default defineEventHandler(async (event) => {
  const path = getRequestURL(event).pathname

  // Skip static assets, Nuxt internals, and special routes
  if (
    path.startsWith('/_nuxt/') ||
    path.startsWith('/__nuxt') ||
    path === '/favicon.ico' ||
    path.startsWith('/api/')
  ) {
    return
  }

  const config = useRuntimeConfig(event)
  const host = getHeader(event, 'host') ?? ''

  // Allow header / query param fallback for testing and internal calls
  const headerSlug = getHeader(event, 'x-tenant-slug')
  const querySlug = getQuery(event)['tenant'] as string | undefined
  const slug =
    headerSlug ??
    querySlug ??
    extractSlug(host, String(config.platformBaseDomain)) ??
    (String(config.defaultTenantSlug) || null)

  if (!slug) {
    throw createError({ statusCode: 404, statusMessage: 'Store not found' })
  }

  try {
    const tenant = await $fetch<ResolvedTenant>(`${String(config.apiBaseUrl)}/sf/tenant`, {
      headers: { 'X-Tenant-Slug': slug },
    })
    event.context['tenant'] = tenant
  } catch (err: unknown) {
    const fetchErr = err as { status?: number }
    if (fetchErr.status === 404) {
      throw createError({ statusCode: 404, statusMessage: 'Store not found' })
    }
    throw createError({ statusCode: 503, statusMessage: 'Store temporarily unavailable' })
  }

  const tenant = event.context['tenant'] as ResolvedTenant
  if (tenant.status === 'suspended' || tenant.status === 'cancelled') {
    throw createError({ statusCode: 503, statusMessage: 'Store temporarily unavailable' })
  }
})
