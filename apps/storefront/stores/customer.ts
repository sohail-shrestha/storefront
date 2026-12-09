import { defineStore } from 'pinia'

export interface CustomerProfile {
  id: string
  email: string
  name: string
  emailVerifiedAt: string | null
  createdAt: string
  addresses: CustomerAddress[]
}

export interface CustomerAddress {
  id: string
  label: string | null
  line1: string
  line2: string | null
  city: string
  state: string
  postalCode: string
  country: string
  isDefault: boolean
}

export const useCustomerStore = defineStore('customer', () => {
  const accessToken = ref<string | null>(null)
  const profile = ref<CustomerProfile | null>(null)
  const isLoggedIn = computed(() => !!accessToken.value)

  // --- Token persistence (localStorage, client only) ---

  function loadToken() {
    if (import.meta.client) {
      accessToken.value = localStorage.getItem('customerToken')
    }
  }

  function saveToken(token: string) {
    accessToken.value = token
    if (import.meta.client) {
      localStorage.setItem('customerToken', token)
    }
  }

  function clearToken() {
    accessToken.value = null
    if (import.meta.client) {
      localStorage.removeItem('customerToken')
    }
  }

  // --- API calls ---

  async function fetchProfile() {
    if (!accessToken.value) return
    const config = useRuntimeConfig()
    const tenant = useTenant()
    const data = await $fetch<CustomerProfile>(`${config.public.apiBaseUrl}/customer/profile`, {
      headers: {
        Authorization: `Bearer ${accessToken.value}`,
        'X-Tenant-Slug': tenant.value?.slug ?? '',
      },
    })
    profile.value = data
  }

  async function refresh() {
    const config = useRuntimeConfig()
    const tenant = useTenant()
    const data = await $fetch<{ accessToken: string }>(
      `${config.public.apiBaseUrl}/auth/customer/refresh`,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Tenant-Slug': tenant.value?.slug ?? '' },
      },
    )
    saveToken(data.accessToken)
  }

  async function init() {
    if (!import.meta.client) return
    loadToken()
    if (!accessToken.value) return
    try {
      await fetchProfile()
    } catch {
      // Token expired — try refresh
      try {
        await refresh()
        await fetchProfile()
      } catch {
        clearToken()
      }
    }
  }

  async function login(email: string, password: string) {
    const config = useRuntimeConfig()
    const tenant = useTenant()
    const data = await $fetch<{ accessToken: string }>(
      `${config.public.apiBaseUrl}/auth/customer/login`,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Tenant-Slug': tenant.value?.slug ?? '' },
        body: { email, password },
      },
    )
    saveToken(data.accessToken)
    await fetchProfile()
  }

  async function register(name: string, email: string, password: string) {
    const config = useRuntimeConfig()
    const tenant = useTenant()
    await $fetch(`${config.public.apiBaseUrl}/auth/customer/signup`, {
      method: 'POST',
      headers: { 'X-Tenant-Slug': tenant.value?.slug ?? '' },
      body: { name, email, password },
    })
  }

  async function logout() {
    const config = useRuntimeConfig()
    const tenant = useTenant()
    try {
      await $fetch(`${config.public.apiBaseUrl}/auth/customer/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${accessToken.value}`,
          'X-Tenant-Slug': tenant.value?.slug ?? '',
        },
      })
    } catch {
      // Ignore errors — clear local state regardless
    }
    profile.value = null
    clearToken()
  }

  return {
    accessToken,
    profile,
    isLoggedIn,
    init,
    login,
    register,
    logout,
    fetchProfile,
  }
})
