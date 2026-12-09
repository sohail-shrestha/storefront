<template>
  <!-- Boutique template: minimal, centered logo, thin top bar -->
  <div class="min-h-screen flex flex-col" :style="themeVars">
    <!-- Announcement bar -->
    <div class="bg-primary text-white text-xs text-center py-2 px-4 tracking-widest uppercase">
      {{ tenant?.name ?? 'Store' }}
    </div>

    <!-- Header: centered logo + nav below -->
    <header class="border-b border-gray-100 bg-white py-5">
      <div class="max-w-5xl mx-auto px-4 text-center">
        <NuxtLink to="/" class="text-3xl font-light tracking-widest uppercase text-gray-900">
          {{ tenant?.name ?? 'Boutique' }}
        </NuxtLink>
        <nav
          class="flex items-center justify-center gap-8 mt-4 text-xs tracking-widest uppercase text-gray-600"
        >
          <NuxtLink to="/search" class="hover:text-primary transition-colors">Shop</NuxtLink>
          <NuxtLink to="/cart" class="hover:text-primary transition-colors relative">
            Cart
            <span
              v-if="cartQty > 0"
              class="ml-1 inline-flex items-center justify-center rounded-full bg-primary text-white text-xs w-4 h-4"
              >{{ cartQty }}</span
            >
          </NuxtLink>
          <NuxtLink v-if="isLoggedIn" to="/account" class="hover:text-primary transition-colors"
            >Account</NuxtLink
          >
          <NuxtLink v-else to="/account/login" class="hover:text-primary transition-colors"
            >Login</NuxtLink
          >
        </nav>
      </div>
    </header>

    <main class="flex-1">
      <slot />
    </main>

    <footer
      class="border-t border-gray-100 py-12 text-center text-xs text-gray-400 tracking-widest uppercase"
    >
      <p>© {{ new Date().getFullYear() }} {{ tenant?.name ?? 'Store' }}</p>
    </footer>
  </div>
</template>

<script setup lang="ts">
const tenant = useTenant()
const customerStore = useCustomerStore()
const cartStore = useCartStore()

const isLoggedIn = computed(() => customerStore.isLoggedIn)
const cartQty = computed(() => cartStore.totalQty)

const { cssVars: themeVars, googleFontUrl } = useTheme()

useHead({
  link: computed(() => [{ rel: 'stylesheet', href: googleFontUrl.value }]),
})
</script>
