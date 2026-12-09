import { defineConfig } from '@playwright/test'

/**
 * Playwright configuration for API-level e2e tests.
 *
 * Tests use Playwright's `request` context to exercise the full HTTP flow:
 * signup → add product → customer buys with COD → admin delivers.
 *
 * To run:
 *   # 1. Start infrastructure
 *   docker compose up -d
 *
 *   # 2. Set environment variables (or use .env)
 *   export DATABASE_URL=postgresql://storefront:storefront@localhost:5432/storefront_dev
 *   export REDIS_URL=redis://:storefront@localhost:6379
 *
 *   # 3. Start the API
 *   pnpm --filter @storefront/api dev &
 *
 *   # 4. Run e2e tests
 *   pnpm e2e
 */

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // flows are stateful; run sequentially
  retries: 0,
  timeout: 30_000,
  use: {
    baseURL: process.env['API_BASE_URL'] ?? 'http://localhost:3001',
    extraHTTPHeaders: {
      'Content-Type': 'application/json',
    },
  },
  reporter: [['list'], ['html', { open: 'never' }]],
})
