export default defineEventHandler(() => ({
  status: 'ok',
  service: 'storefront',
  timestamp: new Date().toISOString(),
}))
