import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import './style.css'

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
  ],
})

const pinia = createPinia()
const app = createApp(App)

app.use(pinia)
app.use(router)
app.mount('#app')
