<template>
  <div class="min-h-screen flex items-center justify-center bg-gray-50 px-4">
    <div class="w-full max-w-sm">
      <div class="text-center mb-8">
        <h1 class="text-2xl font-bold text-gray-900">Super Admin</h1>
        <p class="text-sm text-gray-500 mt-1">Platform management console</p>
      </div>

      <form
        class="bg-white rounded-xl border border-gray-200 p-6 space-y-4"
        @submit.prevent="login"
      >
        <div
          v-if="error"
          class="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700"
        >
          {{ error }}
        </div>

        <div>
          <label class="block text-xs font-medium text-gray-700 mb-1">Email</label>
          <input
            v-model="email"
            type="email"
            class="input"
            placeholder="admin@storefront.local"
            required
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-gray-700 mb-1">Password</label>
          <input v-model="password" type="password" class="input" placeholder="••••••••" required />
        </div>

        <button type="submit" class="btn-primary w-full" :disabled="loading">
          {{ loading ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const BASE_URL = import.meta.env['VITE_API_BASE_URL'] ?? 'http://localhost:3001'

const router = useRouter()
const auth = useAuthStore()

const email = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')

async function login() {
  loading.value = true
  error.value = ''
  try {
    const res = await fetch(`${BASE_URL}/superadmin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email: email.value, password: password.value }),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      error.value = (body.error as string | undefined) ?? 'Invalid credentials'
      return
    }
    const data = (await res.json()) as { accessToken: string }
    auth.setToken(data.accessToken)
    await router.push('/')
  } catch {
    error.value = 'Network error — is the API running?'
  } finally {
    loading.value = false
  }
}
</script>
