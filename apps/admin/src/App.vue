<template>
  <header v-if="auth.isAuthenticated && route.path !== '/login'" class="app-header">
    <span class="app-header__brand">Store Admin</span>
    <button class="app-header__logout" :disabled="loggingOut" @click="logout">
      {{ loggingOut ? 'Signing out…' : 'Sign out' }}
    </button>
  </header>
  <RouterView />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RouterView, useRouter, useRoute } from 'vue-router'
import { useAuthStore } from './stores/auth'
import { apiFetch } from './composables/useApi'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const loggingOut = ref(false)

async function logout() {
  loggingOut.value = true
  try {
    await apiFetch('/auth/staff/logout', { method: 'POST' })
  } catch {
    // best-effort — clear locally regardless
  } finally {
    auth.clearToken()
    router.replace('/login')
  }
}
</script>

<style scoped>
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 1.5rem;
  height: 48px;
  border-bottom: 1px solid #e5e7eb;
  background: #fff;
}

.app-header__brand {
  font-weight: 600;
  font-size: 0.95rem;
  color: #111827;
}

.app-header__logout {
  font-size: 0.875rem;
  color: #6b7280;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
}

.app-header__logout:hover:not(:disabled) {
  color: #111827;
  background: #f3f4f6;
}

.app-header__logout:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
