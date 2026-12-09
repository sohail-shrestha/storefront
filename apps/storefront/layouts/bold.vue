<template>
  <!-- Bold template: dark header, prominent branding, high-energy feel -->
  <div class="min-h-screen flex flex-col" :style="themeVars">
    <!-- Header: dark background, white text -->
    <header class="bg-gray-900 text-white sticky top-0 z-40 shadow-lg">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex items-center justify-between h-16">
          <NuxtLink to="/" class="text-xl font-extrabold text-white truncate max-w-xs">
            {{ tenant?.name ?? 'Store' }}
          </NuxtLink>

          <!-- Search -->
          <form class="hidden md:flex flex-1 mx-8 max-w-lg" @submit.prevent="submitSearch">
            <div class="relative w-full">
              <input
                v-model="searchQuery"
                type="search"
                placeholder="Search…"
                class="w-full pl-4 pr-10 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
              <button
                type="submit"
                class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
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

          <nav class="flex items-center gap-4">
            <NuxtLink v-if="isLoggedIn" to="/account" class="text-gray-300 hover:text-white text-sm"
              >Account</NuxtLink
            >
            <NuxtLink v-else to="/account/login" class="text-gray-300 hover:text-white text-sm"
              >Login</NuxtLink
            >
            <NuxtLink to="/cart" class="relative text-white">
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
                class="absolute -top-2 -right-2 bg-primary text-white text-xs rounded-full h-5 w-5 flex items-center justify-center font-bold"
              >
                {{ cartQty > 99 ? '99+' : cartQty }}
              </span>
            </NuxtLink>
          </nav>
        </div>
      </div>
    </header>

    <main class="flex-1 bg-gray-50">
      <slot />
    </main>

    <footer class="bg-gray-900 text-gray-400 py-10 mt-0">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <p class="font-bold text-white text-lg mb-1">{{ tenant?.name ?? 'Store' }}</p>
        <p class="text-sm">© {{ new Date().getFullYear() }} All rights reserved.</p>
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

const { cssVars: themeVars, googleFontUrl } = useTheme()

useHead({
  link: computed(() => [{ rel: 'stylesheet', href: googleFontUrl.value }]),
})
</script>
