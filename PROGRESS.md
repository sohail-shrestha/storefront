# PROGRESS

## Current status

- Current milestone: M1 — Foundation: tenancy and auth
- Status: waiting for review
- Last updated: 2026-12-09

## Next step (exact)

Begin M2 — Catalog. First task: extend the Prisma schema with Attribute, AttributeValue, Category, Product, ProductOption, Variant, and VariantOption tables. Run migration. Then scaffold the admin UI for catalog management.

## Work in progress

None — M1 is complete. All 17 tests pass. Docker Compose verified.

## Milestones

- [x] M0 — Project setup
- [x] M1 — Foundation: tenancy and auth
- [ ] M2 — Catalog
- [ ] M3 — Storefront basics
- [ ] M4 — Checkout and orders
- [ ] M5 — Theming and page builder
- [ ] M6 — Analytics
- [ ] M7 — Plans, billing and suspension
- [ ] M8 — Super-Admin panel
- [ ] M9 — Hardening and handover

## Task log (M1)

- [x] Prisma schema (tenants, tenant_domains, platform_staff, roles, role_permissions, staff_users, customers, addresses) — apps/api/prisma/schema.prisma
- [x] Prisma migration `m1_foundation` — apps/api/prisma/migrations/
- [x] TenantResolver (SubdomainStrategy + HeaderFallbackStrategy) — apps/api/src/modules/tenant/tenant-resolver.ts
- [x] Tenant-scoped Prisma client extension — apps/api/src/lib/tenant-prisma.ts
- [x] Fastify plugins: prisma, redis, notification, auth (@fastify/jwt + @fastify/cookie), tenant — apps/api/src/plugins/
- [x] NotificationService (ConsoleNotifier + EmailNotifier via nodemailer) — apps/api/src/services/notification/
- [x] JWT auth core (access tokens 15min, refresh tokens 7d in Redis with rotation) — apps/api/src/lib/tokens.ts
- [x] Tenant staff signup + email verification + login + refresh + logout — apps/api/src/modules/auth/
- [x] Staff invites (invite by email, accept-invite flow) + RBAC (requirePermissions middleware) — apps/api/src/modules/staff/
- [x] Super-admin login + refresh + logout + tenant list — apps/api/src/modules/superadmin/
- [x] Customer auth (signup, verify, login, refresh, logout, forgot/reset password, profile) — apps/api/src/modules/customer/
- [x] Super-admin seed script — apps/api/src/scripts/seed-superadmin.ts
- [x] Tenant isolation tests (6 tests) — apps/api/src/tests/tenant-isolation.test.ts
- [x] Auth flow tests (10 tests) — apps/api/src/tests/auth.test.ts
- [x] vitest config with .env autoload — apps/api/vitest.config.ts + src/tests/setup.ts
- [x] Updated server.ts wiring all plugins + routes

## Decisions

- 2026-12-08 — ORM: Prisma chosen over Drizzle — better TypeScript ergonomics, mature migrations, built-in extension API for tenant isolation layer.
- 2026-12-08 — Auth: JWT access tokens (15 min) + opaque refresh tokens in Redis with rotation — stateless, horizontally scalable. HTTP-only cookies for browsers.
- 2026-12-08 — Storage keys only in DB, public URLs from ASSET_BASE_URL — zero-data-migration CDN/cloud swap.
- 2026-12-08 — Money: integer paisa (NPR minor units); currency field on every money column for future multi-currency.
- 2026-12-08 — Tenant URL local dev: {slug}.localhost:3000 with X-Tenant-Slug header fallback.
- 2026-12-08 — Stripe NPR: Stripe does not support NPR settlement. Tenant Stripe subscriptions use USD pricing. Document in M7 billing logic.
- 2026-12-08 — S3 local dev: adobe/s3mock instead of MinIO — MinIO Docker Hub images require auth on this machine; LocalStack requires a paid auth token. adobe/s3mock is license-free, runs on port 9090, full S3 API compatibility. StorageService interface means swapping is trivial.
- 2026-12-09 — Fastify plugin versions: @fastify/cookie@^11, @fastify/jwt@^10, @fastify/sensible@^6 required for Fastify 5 compatibility (v9 packages target Fastify 4).
- 2026-12-09 — Tenant isolation approach: Prisma $extends with $allModels.$allOperations injects tenantId on all CRUD ops for tenant-owned models (StaffUser, Role, Customer, Address). findUnique post-validates tenantId. TypeScript still requires tenantId in create; this is a known Prisma types limitation — runtime is secure.
- 2026-12-09 — Seed roles: Owner/Manager/Staff seeded in a single transaction with the tenant at signup. Permissions are granular strings stored in RolePermission table.
- 2026-12-09 — Refresh token tracking: Redis set `user_tokens:{userId}` maintains the set of active refresh tokens per user, enabling mass-revocation on logout.
- 2026-12-09 — apps/api/.env: local dev .env at package level (git-ignored) needed by Prisma CLI and vitest setup. Contains DATABASE_URL, REDIS_URL, JWT_SECRET, PLATFORM_BASE_DOMAIN, SMTP_*, NODE_ENV.

## Known issues / TODO later

- Custom domains, SMS, rider app, multi-language, multi-currency, discounts, reviews, shipping rates, tax rules are out of scope for now.
- packages/ui build uses plain tsc (no Vite lib mode) for M0 since the package is a stub. Switch to Vite library mode in M2 when actual Vue components are added.
- BUILD_PROMT.md has a typo in its filename (PROMT instead of PROMPT). All references in CLAUDE.md reflect the actual filename.
- Tenant isolation TypeScript limitation: Prisma's generated types require tenantId in create() calls even on the tenant-scoped client. Runtime security is enforced; the TypeScript type does not reflect the runtime injection. A wrapper type could be added in M9 hardening.
- Rate limiting configured globally-off (applied per-route) — auth endpoints should have tighter limits (M9 hardening).

## How to run

```bash
# Prerequisites: pnpm >= 9, Node >= 20, Docker

# Install all dependencies
pnpm install

# Start all infrastructure services (postgres:5432, redis:6379, s3mock:9090, mailpit:8025/1025)
docker compose up -d

# Copy and fill in .env
cp .env.example .env
# Edit .env with your values

# Create apps/api/.env for local dev (Prisma CLI + vitest)
echo "DATABASE_URL=postgresql://storefront:storefront@localhost:5432/storefront_dev
REDIS_URL=redis://:storefront@localhost:6379
JWT_SECRET=change-me-dev-only
PLATFORM_BASE_DOMAIN=localhost
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_SECURE=false
EMAIL_FROM=noreply@localhost
NODE_ENV=test" > apps/api/.env

# Run all apps in dev mode
pnpm dev

# Run checks (all must pass before committing)
pnpm lint
pnpm typecheck
pnpm test
pnpm build

# Seed super-admin (first time only)
pnpm --filter @storefront/api db:seed
# Default: admin@storefront.local / changeme123

# Run migrations
pnpm --filter @storefront/api db:migrate
```
