/**
 * Route middleware — redirects unauthenticated users to the login page.
 * Apply to pages that require a logged-in customer:
 *   definePageMeta({ middleware: 'auth' })
 */
export default defineNuxtRouteMiddleware(() => {
  if (!import.meta.client) return // skip on SSR — redirect handled client-side
  const customerStore = useCustomerStore()
  if (!customerStore.isLoggedIn) {
    return navigateTo('/account/login')
  }
})
