import { defineStore } from 'pinia'
import type { CookieRef } from 'nuxt/app'

export interface CartItem {
  variantId: string
  productId: string
  productSlug: string
  productName: string
  variantLabel: string
  imageUrl: string | null
  price: number
  currency: string
  qty: number
  stockQty: number
}

/**
 * Cart store with two modes:
 * - Guest: cart is persisted in a cookie (JSON array).
 * - Customer: cart is backed by the API (Redis). The cookie acts as a staging
 *   area that is merged into the server cart on login.
 */
export const useCartStore = defineStore('cart', () => {
  const items = ref<CartItem[]>([])
  let cookie: CookieRef<CartItem[]> | null = null

  function getCookie() {
    if (!cookie) {
      cookie = useCookie<CartItem[]>('sf_cart', {
        default: () => [],
        maxAge: 60 * 60 * 24 * 30,
        sameSite: 'lax',
      })
    }
    return cookie
  }

  const totalQty = computed(() => items.value.reduce((s, i) => s + i.qty, 0))
  const subtotal = computed(() => items.value.reduce((s, i) => s + i.price * i.qty, 0))

  // --- Persistence helpers ---

  function loadFromCookie() {
    items.value = getCookie().value ?? []
  }

  function saveToCookie() {
    getCookie().value = [...items.value]
  }

  // --- Customer API cart ---

  async function loadFromApi() {
    const { apiFetch } = useApi()
    try {
      const cart = await apiFetch<CartItem[]>('/sf/cart')
      items.value = cart
    } catch {
      // Fall back to cookie if request fails
      loadFromCookie()
    }
  }

  async function mergeGuestCart() {
    const guestItems = getCookie().value ?? []
    if (guestItems.length === 0) return
    const { apiFetch } = useApi()
    try {
      const cart = await apiFetch<CartItem[]>('/sf/cart/merge', {
        method: 'POST',
        body: { items: guestItems.map((i) => ({ variantId: i.variantId, qty: i.qty })) },
      })
      items.value = cart
      // Clear guest cookie
      getCookie().value = []
    } catch {
      // Keep guest cart on error
    }
  }

  // --- Mutation actions ---

  async function addItem(item: CartItem) {
    const { isLoggedIn } = useCustomerStore()

    if (isLoggedIn) {
      const { apiFetch } = useApi()
      try {
        const cart = await apiFetch<CartItem[]>('/sf/cart/items', {
          method: 'POST',
          body: { variantId: item.variantId, qty: item.qty },
        })
        items.value = cart
        return
      } catch {
        // Fall through to local add
      }
    }

    // Guest / fallback: mutate in-memory + save to cookie
    const existing = items.value.find((i) => i.variantId === item.variantId)
    if (existing) {
      existing.qty = Math.min(existing.qty + item.qty, item.stockQty)
    } else {
      items.value.push({ ...item })
    }
    saveToCookie()
  }

  async function removeItem(variantId: string) {
    const { isLoggedIn } = useCustomerStore()

    if (isLoggedIn) {
      const { apiFetch } = useApi()
      try {
        const cart = await apiFetch<CartItem[]>(`/sf/cart/items/${variantId}`, {
          method: 'DELETE',
        })
        items.value = cart
        return
      } catch {
        // Fall through
      }
    }

    items.value = items.value.filter((i) => i.variantId !== variantId)
    saveToCookie()
  }

  function updateQty(variantId: string, qty: number) {
    const item = items.value.find((i) => i.variantId === variantId)
    if (!item) return
    if (qty <= 0) {
      void removeItem(variantId)
    } else {
      item.qty = Math.min(qty, item.stockQty)
      saveToCookie()
    }
  }

  function clear() {
    items.value = []
    getCookie().value = []
  }

  // --- Initialisation (call once per app load) ---

  async function init() {
    if (!import.meta.client) return
    const { isLoggedIn } = useCustomerStore()
    if (isLoggedIn) {
      await loadFromApi()
    } else {
      loadFromCookie()
    }
  }

  return {
    items,
    totalQty,
    subtotal,
    init,
    loadFromCookie,
    loadFromApi,
    mergeGuestCart,
    addItem,
    removeItem,
    updateQty,
    clear,
  }
})
