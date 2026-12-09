/**
 * Nuxt server plugin — fetches and hydrates tenant theme on SSR.
 *
 * Fetches GET /sf/theme from the API (server-side, using the internal base URL
 * to avoid loopback latency), stores it in useState('theme'), and injects
 * CSS variables into <head> so templates can consume them via var(--color-primary)
 * etc.
 *
 * On the client, useState re-hydrates from SSR state automatically.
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

  try {
    const data = await apiFetch<ThemeData>('/sf/theme')
    themeState.value = data
  } catch {
    // Fall back to defaults — theme is optional
  }
})
