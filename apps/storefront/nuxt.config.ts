// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  devtools: { enabled: false },
  ssr: true,

  modules: [],

  runtimeConfig: {
    // Server-only
    apiBaseUrl: process.env['API_BASE_URL'] ?? 'http://localhost:3001',
    platformBaseDomain: process.env['PLATFORM_BASE_DOMAIN'] ?? 'localhost',
    // Public (exposed to client)
    public: {
      assetBaseUrl: process.env['ASSET_BASE_URL'] ?? 'http://localhost:9000',
    },
  },

  typescript: {
    strict: true,
    typeCheck: false, // run via `nuxt typecheck` separately
  },

  css: ['~/assets/css/main.css'],
})
