<template>
  <div class="min-h-[60vh] flex items-center justify-center px-4 py-16">
    <div class="w-full max-w-md">
      <h1 class="text-2xl font-bold text-gray-900 mb-2">Create account</h1>
      <p class="text-gray-500 mb-8">
        Already have an account?
        <NuxtLink to="/account/login" class="text-primary hover:underline">Sign in</NuxtLink>
      </p>

      <div v-if="success" class="bg-green-50 border border-green-200 rounded-xl p-6 text-center">
        <svg
          class="w-10 h-10 text-green-500 mx-auto mb-3"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        <h2 class="font-semibold text-gray-900 mb-2">Check your email</h2>
        <p class="text-sm text-gray-600">
          We've sent a verification link to <strong>{{ email }}</strong>. Click the link to activate
          your account.
        </p>
      </div>

      <form v-else class="space-y-5" @submit.prevent="handleRegister">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1.5">Full name</label>
          <input
            v-model="name"
            type="text"
            required
            autocomplete="name"
            class="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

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
            minlength="8"
            autocomplete="new-password"
            class="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <p class="text-xs text-gray-400 mt-1">Minimum 8 characters.</p>
        </div>

        <p v-if="error" class="text-sm text-red-500 bg-red-50 px-3 py-2 rounded-lg">{{ error }}</p>

        <button
          type="submit"
          :disabled="loading"
          class="w-full bg-primary text-white py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors disabled:opacity-60"
        >
          {{ loading ? 'Creating account…' : 'Create account' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
const customerStore = useCustomerStore()

const name = ref('')
const email = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')
const success = ref(false)

async function handleRegister() {
  loading.value = true
  error.value = ''
  try {
    await customerStore.register(name.value, email.value, password.value)
    success.value = true
  } catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    error.value = e?.data?.error ?? e?.message ?? 'Registration failed. Please try again.'
  } finally {
    loading.value = false
  }
}

useHead({ title: 'Create Account' })
</script>
