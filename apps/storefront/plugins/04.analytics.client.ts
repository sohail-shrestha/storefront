/**
 * Analytics plugin — fires POST /sf/pageview on every route navigation.
 *
 * Visitor ID strategy:
 *   1. Read/create a first-party anonymous cookie `sf_vid` (1-year TTL).
 *   2. Send it with the pageview so the API can use it for unique visitor counting.
 *   3. The API falls back to a hash of IP+UA+tenant+date if no cookie is present.
 *
 * Bot filtering is handled server-side in the API; this plugin fires for all navigations.
 * Tenant staff in preview mode are excluded (presence of ?preview= query param).
 */
export default defineNuxtPlugin(() => {
  const { apiFetch } = useApi()

  // First-party visitor ID cookie (1 year, same-site lax)
  const visitorId = useCookie('sf_vid', {
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    path: '/',
  })

  if (!visitorId.value) {
    visitorId.value = crypto.randomUUID()
  }

  const send = (path: string, referrer?: string) => {
    // Exclude preview mode (tenant staff previewing theme)
    if (path.includes('preview=')) return

    apiFetch('/sf/pageview', {
      method: 'POST',
      body: {
        path,
        visitorId: visitorId.value,
        referrer,
      },
    }).catch(() => {
      // Silently swallow — analytics failures must never break the storefront
    })
  }

  // Fire on first SSR page load (runs client-side after hydration)
  if (import.meta.client) {
    const route = useRoute()
    send(route.fullPath, document.referrer || undefined)
  }

  // Fire on every subsequent client-side navigation
  const router = useRouter()
  router.afterEach((to, from) => {
    // Skip initial navigation (already handled above) and same-path navigations
    if (!from.name) return
    if (to.fullPath === from.fullPath) return
    send(to.fullPath)
  })
})
