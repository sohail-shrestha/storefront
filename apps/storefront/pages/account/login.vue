<template>
  <div class="min-h-[60vh] flex items-center justify-center px-4 py-16">
    <div class="w-full max-w-md">
      <h1 class="text-2xl font-bold text-gray-900 mb-2">Sign in</h1>
      <p class="text-gray-500 mb-8">
        New customer?
        <NuxtLink to="/account/register" class="text-primary hover:underline"
          >Create an account</NuxtLink
        >
      </p>

      <form class="space-y-5" @submit.prevent="handleLogin">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
          <input
            v-model="email"
            type="email"
            required
            autocomplete="email"
            class="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
          <input
            v-model="password"
            type="password"
            required
            autocomplete="current-password"
            class="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <div class="mt-1 text-right">
            <NuxtLink
              to="/account/forgot-password"
              class="text-xs text-gray-400 hover:text-primary"
            >
              Forgot password?
            </NuxtLink>
          </div>
        </div>

        <p v-if="error" class="text-sm text-red-500 bg-red-50 px-3 py-2 rounded-lg">{{ error }}</p>

        <button
          type="submit"
          :disabled="loading"
          class="w-full bg-primary text-white py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors disabled:opacity-60"
        >
          {{ loading ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
const customerStore = useCustomerStore()
const cartStore = useCartStore()
const router = useRouter()
const route = useRoute()

// Redirect if already logged in
if (customerStore.isLoggedIn) {
  await navigateTo('/account')
}

const email = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')

async function handleLogin() {
  loading.value = true
  error.value = ''
  try {
    await customerStore.login(email.value, password.value)
    // Merge guest cart into server cart
    await cartStore.mergeGuestCart()
    const redirectTo = (route.query.redirect as string) || '/account'
    await navigateTo(redirectTo)
  } catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    error.value = e?.data?.error ?? e?.message ?? 'Login failed. Please check your credentials.'
  } finally {
    loading.value = false
  }
}

useHead({ title: 'Sign in — Account' })
</script>
