<template>
  <!-- Login page: no sidebar -->
  <div v-if="route.path === '/login'" class="min-h-screen bg-gray-50">
    <RouterView />
  </div>

  <!-- Main layout: sidebar + content -->
  <div v-else class="flex h-screen bg-gray-50">
    <!-- Sidebar -->
    <aside class="w-56 flex-shrink-0 bg-white border-r border-gray-200 flex flex-col">
      <div class="px-5 py-4 border-b border-gray-100">
        <p class="text-xs font-bold text-indigo-600 uppercase tracking-widest">Super Admin</p>
      </div>

      <nav class="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        <RouterLink
          v-for="item in navItems"
          :key="item.path"
          :to="item.path"
          class="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
          :class="
            route.path.startsWith(item.path)
              ? 'bg-indigo-50 text-indigo-700'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          "
        >
          <span class="text-base">{{ item.icon }}</span>
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="px-3 py-4 border-t border-gray-100">
        <button
          class="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-500 hover:bg-gray-100 w-full"
          @click="logout"
        >
          <span>🚪</span> Sign out
        </button>
      </div>
    </aside>

    <!-- Main content -->
    <main class="flex-1 overflow-y-auto">
      <RouterView />
    </main>
  </div>
</template>

<script setup lang="ts">
import { RouterView, RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from './stores/auth'

const BASE_URL = import.meta.env['VITE_API_BASE_URL'] ?? 'http://localhost:3001'
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const navItems = [
  { path: '/dashboard', icon: '📊', label: 'Dashboard' },
  { path: '/tenants', icon: '🏪', label: 'Tenants' },
  { path: '/plans', icon: '📋', label: 'Plans' },
  { path: '/settings', icon: '⚙️', label: 'Settings' },
  { path: '/audit-log', icon: '📜', label: 'Audit Log' },
]

async function logout() {
  try {
    await fetch(`${BASE_URL}/superadmin/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${auth.accessToken ?? ''}` },
      credentials: 'include',
    })
  } catch {
    // ignore
  }
  auth.clearToken()
  await router.push('/login')
}
</script>
