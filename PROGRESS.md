# PROGRESS

## Current status

- Current milestone: M0 — Project setup
- Status: waiting for review
- Last updated: 2026-12-08

## Next step (exact)

Begin M1 — Foundation: tenancy and auth. First task: define the Prisma schema core (tenants, tenant_domains, staff_users, roles/permissions, customers, platform_staff tables) and run the initial migration.

## Work in progress

None — M0 is complete. All CI checks pass. Docker Compose verified.

## Milestones

- [x] M0 — Project setup
- [ ] M1 — Foundation: tenancy and auth
- [ ] M2 — Catalog
- [ ] M3 — Storefront basics
- [ ] M4 — Checkout and orders
- [ ] M5 — Theming and page builder
- [ ] M6 — Analytics
- [ ] M7 — Plans, billing and suspension
- [ ] M8 — Super-Admin panel
- [ ] M9 — Hardening and handover

## Task log (M0)

- [x] Create CLAUDE.md — CLAUDE.md
- [x] Populate PROGRESS.md — PROGRESS.md
- [x] Initialize pnpm workspace monorepo with Turborepo — package.json, pnpm-workspace.yaml, turbo.json, .prettierrc.json, .gitignore
- [x] Create packages/config — packages/config/package.json, tsconfig*.json, eslint.js, tailwind.js
- [x] Create packages/shared — packages/shared/src/{constants,money,schemas}/**
- [x] Create packages/ui and packages/theme-engine stubs — packages/ui/**, packages/theme-engine/**
- [x] Scaffold apps/api (Fastify) — apps/api/src/{index,server,server.test}.ts
- [x] Scaffold apps/storefront, apps/admin, apps/superadmin — apps/storefront/**, apps/admin/**, apps/superadmin/**
- [x] Create Docker Compose + Dockerfiles + .env.example — docker-compose.yml, infra/docker/*.Dockerfile, .env.example
- [x] Wire Turborepo pipeline + verify all pass — pnpm typecheck (10/10), pnpm test (8/8), pnpm build (7/7) all green
- [x] Final verification — docker compose up: postgres healthy, redis healthy, mailpit healthy, s3mock healthy
- [x] Integrate Husky + lint-staged — package.json, .husky/pre-commit

## Decisions

- 2026-12-08 — ORM: Prisma chosen over Drizzle — better TypeScript ergonomics, mature migrations, built-in middleware for tenant isolation layer.
- 2026-12-08 — Auth: JWT access tokens (15 min) + opaque refresh tokens in Redis — stateless, horizontally scalable. HTTP-only cookies for browsers.
- 2026-12-08 — Storage keys only in DB, public URLs from ASSET_BASE_URL — zero-data-migration CDN/cloud swap.
- 2026-12-08 — Money: integer paisa (NPR minor units); currency field on every money column for future multi-currency.
- 2026-12-08 — Tenant URL local dev: {slug}.localhost:3000 with X-Tenant-Slug header fallback.
- 2026-12-08 — Stripe NPR: Stripe does not support NPR settlement. Tenant Stripe subscriptions use USD pricing. Document in M7 billing logic.
- 2026-12-08 — S3 local dev: adobe/s3mock instead of MinIO — MinIO Docker Hub images require auth on this machine; LocalStack requires a paid auth token. adobe/s3mock is license-free, runs on port 9090, full S3 API compatibility. StorageService interface means swapping is trivial.

## Known issues / TODO later

- Custom domains, SMS, rider app, multi-language, multi-currency, discounts, reviews, shipping rates, tax rules are out of scope for now.
- packages/ui build uses plain tsc (no Vite lib mode) for M0 since the package is a stub. Switch to Vite library mode in M2 when actual Vue components are added.
- BUILD_PROMT.md has a typo in its filename (PROMT instead of PROMPT). All references in CLAUDE.md reflect the actual filename.

## How to run

```bash
# Prerequisites: pnpm >= 9, Node >= 20, Docker

# Install all dependencies
pnpm install

# Start all infrastructure services (postgres:5432, redis:6379, s3mock:9090, mailpit:8025/1025)
docker compose up -d

# Run all apps in dev mode
pnpm dev

# Run checks (all must pass before committing)
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```
