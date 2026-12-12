// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  devtools: { enabled: false },
  ssr: true,

  modules: ['@pinia/nuxt'],

  runtimeConfig: {
    // Server-only (used by Nitro server middleware)
    apiBaseUrl: process.env['API_BASE_URL'] ?? 'http://localhost:3001',
    platformBaseDomain: process.env['PLATFORM_BASE_DOMAIN'] ?? 'localhost',
    defaultTenantSlug: process.env['DEFAULT_TENANT_SLUG'] ?? '',
    // Public (exposed to Vue app on client and server)
    public: {
      apiBaseUrl: process.env['API_BASE_URL'] ?? 'http://localhost:3001',
      assetBaseUrl: process.env['ASSET_BASE_URL'] ?? 'http://localhost:9000',
    },
  },

  typescript: {
    strict: true,
    typeCheck: false, // run via `nuxt typecheck` separately
  },

  css: ['~/assets/css/main.css'],

  app: {
    head: {
      link: [{ rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    },
  },

  postcss: {
    plugins: {
      tailwindcss: {},
      autoprefixer: {},
    },
  },
})
