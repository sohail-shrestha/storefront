import { useAuthStore } from '../stores/auth.js'

const BASE_URL = import.meta.env['VITE_API_BASE_URL'] ?? 'http://localhost:3001'
const TENANT_SLUG = import.meta.env['VITE_TENANT_SLUG'] as string | undefined

export async function apiFetch<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const auth = useAuthStore()
  const headers: Record<string, string> = {
    ...(options.body !== undefined && options.body !== null
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...(options.headers as Record<string, string>),
  }
  if (auth.accessToken) {
    headers['Authorization'] = `Bearer ${auth.accessToken}`
  }
  if (TENANT_SLUG) {
    headers['X-Tenant-Slug'] = TENANT_SLUG
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers })

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }))
    if (res.status === 401 && window.location.pathname !== '/login') {
      auth.clearToken()
      window.location.href = '/login'
    }
    throw Object.assign(new Error(body.error ?? 'API error'), { status: res.status, body })
  }

  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export function useApi() {
  return { apiFetch }
}
