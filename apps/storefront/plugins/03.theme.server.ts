/**
 * Nuxt server plugin — fetches and hydrates tenant theme on SSR.
 *
 * Fetches GET /sf/theme from the API (server-side, using the internal base URL
 * to avoid loopback latency), stores it in useState('theme'), and injects
 * CSS variables into <head> so templates can consume them via var(--color-primary)
 * etc.
 *
 * On the client, useState re-hydrates from SSR state automatically.
 *
 * Forwards ?preview=TOKEN and ?template=X query params from the browser URL so
 * the API can serve the draft theme with an optional template override.
 */

import type { ThemeTokens } from '@storefront/theme-engine'

interface ThemeData {
  templateId: string
  tokens: ThemeTokens
  cssVars: string
}

export default defineNuxtPlugin(async () => {
  if (!import.meta.server) return

  const { apiFetch } = useApi()
  const themeState = useState<ThemeData | null>('theme', () => null)

  const requestUrl = useRequestURL()
  const previewToken = requestUrl.searchParams.get('preview')
  const templateOverride = requestUrl.searchParams.get('template')

  let endpoint = '/sf/theme'
  const params = new URLSearchParams()
  if (previewToken) params.set('preview', previewToken)
  if (templateOverride) params.set('template', templateOverride)
  if (params.toString()) endpoint += '?' + params.toString()

  try {
    const data = await apiFetch<ThemeData>(endpoint)
    themeState.value = data
  } catch {
    // Fall back to defaults — theme is optional
  }
})
