import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import './style.css'
import { useAuthStore } from './stores/auth'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', redirect: '/dashboard' },
    { path: '/login', component: () => import('./pages/LoginPage.vue') },
    { path: '/dashboard', component: () => import('./pages/DashboardPage.vue') },
    { path: '/tenants', component: () => import('./pages/TenantsListPage.vue') },
    { path: '/tenants/:id', component: () => import('./pages/TenantDetailPage.vue') },
    { path: '/plans', component: () => import('./pages/PlansPage.vue') },
    { path: '/settings', component: () => import('./pages/SettingsPage.vue') },
    { path: '/audit-log', component: () => import('./pages/AuditLogPage.vue') },
  ],
})

// Redirect unauthenticated users to /login
router.beforeEach((to) => {
  const auth = useAuthStore()
  if (to.path !== '/login' && !auth.isAuthenticated) return '/login'
})

const pinia = createPinia()
const app = createApp(App)

app.use(pinia)
app.use(router)
app.mount('#app')
