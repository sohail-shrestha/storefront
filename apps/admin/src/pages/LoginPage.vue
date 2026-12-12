<template>
  <div class="login-wrapper">
    <form class="login-form" @submit.prevent="submit">
      <h1>Admin Login</h1>

      <label>
        Email
        <input v-model="email" type="email" autocomplete="email" required />
      </label>

      <label>
        Password
        <input v-model="password" type="password" autocomplete="current-password" required />
      </label>

      <p v-if="error" class="error">{{ error }}</p>

      <button type="submit" :disabled="loading">
        {{ loading ? 'Signing in…' : 'Sign in' }}
      </button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { apiFetch } from '../composables/useApi'
import { useAuthStore } from '../stores/auth'

const router = useRouter()
const auth = useAuthStore()

const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  loading.value = true
  try {
    const { accessToken } = await apiFetch<{ accessToken: string }>('/auth/staff/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.value, password: password.value }),
    })
    auth.setToken(accessToken)
    router.replace('/')
  } catch (err: unknown) {
    const e = err as { status?: number }
    if (e.status === 401) {
      error.value = 'Invalid email or password.'
    } else if (e.status === 403) {
      error.value = 'Email not verified.'
    } else if (e.status === 503) {
      error.value = 'Store is suspended.'
    } else {
      error.value = 'Something went wrong. Please try again.'
    }
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-wrapper {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  width: 100%;
  max-width: 360px;
  padding: 2rem;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

h1 {
  margin: 0 0 0.5rem;
  font-size: 1.25rem;
}

label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.875rem;
}

input {
  padding: 0.5rem 0.75rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 1rem;
}

input:focus {
  outline: 2px solid #6366f1;
  outline-offset: 1px;
}

button {
  padding: 0.6rem;
  background: #6366f1;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-size: 1rem;
  cursor: pointer;
}

button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.error {
  color: #dc2626;
  font-size: 0.875rem;
  margin: 0;
}
</style>
