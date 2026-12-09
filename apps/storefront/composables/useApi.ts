import type { FetchOptions } from 'ofetch'

/**
 * Composable that wraps $fetch with the correct base URL, tenant slug header,
 * and optional customer Bearer token. Works on both server and client.
 */
export function useApi() {
  const config = useRuntimeConfig()
  const tenant = useTenant()
  const baseUrl = config.public.apiBaseUrl as string

  function headers(extra?: Record<string, string>): Record<string, string> {
    const h: Record<string, string> = {
      'X-Tenant-Slug': tenant.value?.slug ?? '',
      ...extra,
    }
    // Attach customer access token if present (client-side store)
    if (import.meta.client) {
      const token = localStorage.getItem('customerToken')
      if (token) h['Authorization'] = `Bearer ${token}`
    }
    return h
  }

  async function apiFetch<T = unknown>(path: string, options: FetchOptions = {}): Promise<T> {
    return $fetch<T>(`${baseUrl}${path}`, {
      ...options,
      headers: headers(options.headers as Record<string, string> | undefined),
    })
  }

  return { apiFetch, baseUrl }
}
