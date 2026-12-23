import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import './style.css'
import { useAuthStore } from './stores/auth'
import { apiFetch } from './composables/useApi'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      component: () => import('./pages/DashboardPage.vue'),
    },
    {
      path: '/login',
      component: () => import('./pages/LoginPage.vue'),
    },
    {
      path: '/orders',
      component: () => import('./pages/orders/OrdersPage.vue'),
    },
    {
      path: '/orders/:id',
      component: () => import('./pages/orders/OrderDetailPage.vue'),
    },
    {
      path: '/catalog/attributes',
      component: () => import('./pages/catalog/AttributesPage.vue'),
    },
    {
      path: '/catalog/categories',
      component: () => import('./pages/catalog/CategoriesPage.vue'),
    },
    {
      path: '/catalog/products',
      component: () => import('./pages/catalog/ProductsPage.vue'),
    },
    {
      path: '/catalog/products/:id',
      component: () => import('./pages/catalog/ProductEditPage.vue'),
    },
    {
      path: '/theme',
      component: () => import('./pages/theme/ThemePage.vue'),
    },
    {
      path: '/theme/pages',
      component: () => import('./pages/theme/PageBuilderPage.vue'),
    },
    {
      path: '/analytics',
      component: () => import('./pages/analytics/AnalyticsPage.vue'),
    },
    {
      path: '/billing',
      component: () => import('./pages/billing/BillingPage.vue'),
    },
    {
      path: '/billing/esewa-return',
      component: () => import('./pages/billing/EsewaReturnPage.vue'),
    },
    {
      path: '/settings/payment-methods',
      component: () => import('./pages/settings/PaymentMethodsPage.vue'),
    },
  ],
})

// Redirect suspended tenants to billing page (allow billing routes through)
const BILLING_PATHS = ['/billing', '/login']
let suspensionCache: { suspended: boolean; ts: number } | null = null

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (!auth.accessToken) {
    if (to.path !== '/login') return '/login'
    return
  }
  if (BILLING_PATHS.some((p) => to.path.startsWith(p))) return

  const now = Date.now()
  if (!suspensionCache || now - suspensionCache.ts > 60_000) {
    try {
      const summary = await apiFetch<{ tenant: { status: string } }>('/staff/billing')
      suspensionCache = { suspended: summary.tenant.status === 'suspended', ts: now }
    } catch {
      return // don't block navigation on API errors
    }
  }
  if (suspensionCache?.suspended) return '/billing'
})

const pinia = createPinia()
const app = createApp(App)

app.use(pinia)
app.use(router)
app.mount('#app')
