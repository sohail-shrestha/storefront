# Storefront

A multi-tenant e-commerce SaaS platform that lets small businesses launch their own online store.

## Milestones — 100% (10 / 10)

- [x] M0 — Project setup
- [x] M1 — Foundation: tenancy and auth
- [x] M2 — Catalog
- [x] M3 — Storefront basics
- [x] M4 — Checkout and orders
- [x] M5 — Theming and page builder
- [x] M6 — Analytics
- [x] M7 — Plans, billing and suspension
- [x] M8 — Super-Admin panel
- [x] M9 — Hardening and handover

## Architecture

| Surface          | Tech                                 | Port |
| ---------------- | ------------------------------------ | ---- |
| API              | Fastify 5, Prisma, PostgreSQL, Redis | 3001 |
| Storefront       | Nuxt 3 (SSR)                         | 3000 |
| Tenant Admin SPA | Vue 3, Vite, Pinia                   | 3002 |
| Super-Admin SPA  | Vue 3, Vite, Pinia                   | 3003 |

## Quick start (local dev)

```bash
# Prerequisites: pnpm >= 9, Node >= 20, Docker

pnpm install
docker compose up -d
cp .env.example .env   # then edit with your values

# Run all apps
pnpm dev

# Run checks
pnpm --filter @storefront/api lint
pnpm --filter @storefront/api typecheck
pnpm --filter @storefront/api test     # 122 tests
pnpm --filter @storefront/admin typecheck
```

## Seed

```bash
# Create the super-admin account (admin@storefront.local / changeme123)
pnpm --filter @storefront/api db:seed

# Seed placeholder plans (Free, Basic, Pro) + platform settings
pnpm --filter @storefront/api db:seed:plans

# Seed a demo tenant with clothing + guitar products
pnpm --filter @storefront/api db:seed:demo
# Demo login: demo@storefront.local / demo123  (tenant slug: demo)
```

## E2E tests

```bash
# Start the API first, then:
pnpm e2e
```

## Production deployment

See [infra/docs/azure-mvp-deployment.md](infra/docs/azure-mvp-deployment.md) for Azure MVP setup.
See [infra/docs/aws-migration.md](infra/docs/aws-migration.md) for the planned AWS migration.
See [infra/docs/delivery-extension.md](infra/docs/delivery-extension.md) for adding delivery providers.

```bash
# Production — single VM with Caddy + Redis + API + Nuxt
docker compose -f docker-compose.prod.yml up -d
```

## Key design decisions

- **Tenant isolation**: Prisma `$extends` injects `tenantId` on every query for tenant-owned models.
- **Money**: integer paisa (NPR minor units); `currency` field on every money column.
- **Secrets at rest**: AES-256-GCM via `CryptoService`; `APP_ENCRYPTION_KEY` env var.
- **Auth**: JWT access tokens (15 min) + opaque refresh tokens in Redis (7 days) with rotation.
- **Storage**: `StorageService` interface — S3 or Azure Blob chosen by `STORAGE_DRIVER` env var; only object keys stored in DB.
- **Analytics**: Redis HyperLogLog for real-time unique visitor counting; daily BullMQ rollup to Postgres.
- **Billing**: monthly invoices + eSewa "pay now"; configurable grace periods; BullMQ daily over-limit and unpaid checks.
