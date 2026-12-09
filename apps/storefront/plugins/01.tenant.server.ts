/**
 * Nuxt server plugin — hydrates tenant state from Nitro event context.
 *
 * The Nitro middleware (server/middleware/tenant.ts) resolves the tenant and
 * stores it in event.context.tenant. This plugin reads it into Vue's useState
 * so the tenant data is available during SSR and hydrated to the client.
 */

interface ResolvedTenant {
  id: string
  slug: string
  name: string
  status: 'active' | 'suspended' | 'cancelled'
}

export default defineNuxtPlugin(() => {
  const event = useRequestEvent()
  const tenantState = useState<ResolvedTenant | null>('tenant', () => null)

  if (import.meta.server && event?.context?.['tenant']) {
    tenantState.value = event.context['tenant'] as ResolvedTenant
  }
})
