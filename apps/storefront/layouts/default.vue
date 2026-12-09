<template>
  <div class="min-h-screen flex flex-col bg-white" :style="themeVars">
    <!-- Header -->
    <header class="border-b border-gray-200 bg-white sticky top-0 z-40 shadow-sm">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex items-center justify-between h-16">
          <!-- Logo / Store name -->
          <NuxtLink to="/" class="text-xl font-bold text-primary truncate max-w-xs">
            {{ tenant?.name ?? 'Store' }}
          </NuxtLink>

          <!-- Search bar (desktop) -->
          <form class="hidden md:flex flex-1 mx-8 max-w-lg" @submit.prevent="submitSearch">
            <div class="relative w-full">
              <input
                v-model="searchQuery"
                type="search"
                placeholder="Search products…"
                class="w-full pl-4 pr-10 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
              <button
                type="submit"
                class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-primary"
                aria-label="Search"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </button>
            </div>
          </form>

          <!-- Nav actions -->
          <nav class="flex items-center gap-4">
            <!-- Account -->
            <NuxtLink
              :to="isLoggedIn ? '/account' : '/account/login'"
              class="text-gray-600 hover:text-primary transition-colors"
              aria-label="Account"
            >
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            </NuxtLink>

            <!-- Cart -->
            <NuxtLink
              to="/cart"
              class="relative text-gray-600 hover:text-primary transition-colors"
              aria-label="Cart"
            >
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
                />
              </svg>
              <span
                v-if="cartQty > 0"
                class="absolute -top-2 -right-2 bg-primary text-white text-xs rounded-full h-5 w-5 flex items-center justify-center font-medium"
              >
                {{ cartQty > 99 ? '99+' : cartQty }}
              </span>
            </NuxtLink>
          </nav>
        </div>
      </div>
    </header>

    <!-- Main content -->
    <main class="flex-1">
      <slot />
    </main>

    <!-- Footer -->
    <footer class="bg-gray-800 text-gray-400 py-10 mt-16">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="text-center">
          <p class="font-semibold text-white text-lg mb-1">{{ tenant?.name ?? 'Store' }}</p>
          <p class="text-sm">© {{ new Date().getFullYear() }} All rights reserved.</p>
        </div>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
const tenant = useTenant()
const customerStore = useCustomerStore()
const cartStore = useCartStore()
const router = useRouter()

const isLoggedIn = computed(() => customerStore.isLoggedIn)
const cartQty = computed(() => cartStore.totalQty)

const searchQuery = ref('')

function submitSearch() {
  if (!searchQuery.value.trim()) return
  void router.push({ path: '/search', query: { q: searchQuery.value.trim() } })
}

// Default theme CSS variables — M5 will override these from tenant settings
const themeVars = computed(() => ({
  '--color-primary': '#2563eb',
  '--color-primary-hover': '#1d4ed8',
  '--color-secondary': '#64748b',
  '--color-accent': '#f59e0b',
}))
</script>
