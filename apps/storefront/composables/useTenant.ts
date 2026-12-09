interface ResolvedTenant {
  id: string
  slug: string
  name: string
  status: 'active' | 'suspended' | 'cancelled'
}

/**
 * Returns the reactive tenant state hydrated by the server plugin.
 * Always populated on pages (server middleware ensures it or throws 404/503).
 */
export function useTenant() {
  return useState<ResolvedTenant | null>('tenant', () => null)
}
