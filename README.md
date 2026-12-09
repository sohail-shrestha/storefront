# Storefront Platform

A multi-tenant e-commerce SaaS that lets small businesses launch their own online store. Each business gets an isolated storefront at their own subdomain, their own product catalog, branding, and billing — all managed from a single platform.

---

## What the platform does

| Who                              | What they can do                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Business owner (tenant)**      | Signs up, sets up their store, manages products, processes orders, customises theme, tracks analytics, pays their subscription |
| **Business staff**               | Manages products and orders under RBAC roles (Owner / Manager / Staff)                                                         |
| **Customer (shopper)**           | Browses the storefront, adds to cart, checks out with eSewa or Cash on Delivery, tracks orders                                 |
| **Platform owner (super-admin)** | Manages all tenants, billing plans, platform settings, audit log                                                               |

---

## Running the app

### Prerequisites

- **Node.js** ≥ 20
- **pnpm** ≥ 9 (`npm install -g pnpm`)
- **Docker** (for Postgres, Redis, S3-mock, Mailpit)

### 1. Install dependencies

```bash
pnpm install
```

### 2. Start infrastructure services

```bash
docker compose up -d
```

This starts:

- **PostgreSQL** on `localhost:5432`
- **Redis** on `localhost:6379`
- **S3Mock** (S3-compatible object storage) on `localhost:9090`
- **Mailpit** (email catcher) on `localhost:1025` (SMTP) / `localhost:8025` (web UI)

### 3. Configure environment

```bash
cp .env.example .env
```

The defaults in `.env.example` work for local development without changes. Key variables to know:

| Variable               | Default                                                            | Purpose                                                    |
| ---------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| `DATABASE_URL`         | `postgresql://storefront:storefront@localhost:5432/storefront_dev` | Postgres connection                                        |
| `REDIS_URL`            | `redis://:storefront@localhost:6379`                               | Redis connection                                           |
| `JWT_SECRET`           | `change-me-...`                                                    | JWT signing key — change before production                 |
| `APP_ENCRYPTION_KEY`   | `change-me-...`                                                    | AES-256 key for secrets at rest — change before production |
| `PLATFORM_BASE_DOMAIN` | `localhost`                                                        | Tenant subdomains resolve as `{slug}.localhost`            |
| `STORAGE_DRIVER`       | `s3`                                                               | `s3` for S3Mock/AWS, `azure` for Azure Blob                |

### 4. Run database migrations

```bash
pnpm --filter @storefront/api db:migrate
```

### 5. Seed initial data

```bash
# Super-admin account: admin@storefront.local / changeme123
pnpm --filter @storefront/api db:seed

# Plans (Free / Basic / Pro) + platform settings
pnpm --filter @storefront/api db:seed:plans

# Optional: demo tenant with sample products
# Login: demo@storefront.local / demo123  (tenant slug: demo)
pnpm --filter @storefront/api db:seed:demo
```

### 6. Start all apps

```bash
pnpm dev
```

| App                   | URL                                                                               |
| --------------------- | --------------------------------------------------------------------------------- |
| API                   | `http://localhost:3001`                                                           |
| Storefront (Nuxt SSR) | `http://localhost:3000` — use `http://demo.localhost:3000` to see the demo tenant |
| Tenant Admin SPA      | `http://localhost:3002`                                                           |
| Super-Admin SPA       | `http://localhost:3003`                                                           |
| Mailpit (email UI)    | `http://localhost:8025`                                                           |

---

## Checks and tests

```bash
# Lint (0 errors expected)
pnpm --filter @storefront/api lint

# TypeScript typecheck
pnpm --filter @storefront/api typecheck
pnpm --filter @storefront/admin typecheck

# Unit + integration tests (122 tests)
pnpm --filter @storefront/api test

# E2E tests (requires the API to be running)
pnpm e2e
```

---

## Production deployment

```bash
# Single VM (Caddy + Redis + API + Nuxt) with external managed PostgreSQL
docker compose -f docker-compose.prod.yml up -d
```

See [`infra/docs/azure-mvp-deployment.md`](infra/docs/azure-mvp-deployment.md) for the full Azure MVP setup.
See [`infra/docs/aws-migration.md`](infra/docs/aws-migration.md) for the AWS migration path.

---

## Folder structure

```
storefront/
├── apps/
│   ├── api/              # Fastify backend API (port 3001)
│   ├── storefront/       # Nuxt 3 SSR storefront (port 3000)
│   ├── admin/            # Vue 3 SPA — tenant admin (port 3002)
│   └── superadmin/       # Vue 3 SPA — platform owner (port 3003)
├── packages/
│   ├── config/           # Shared ESLint / tsconfig / Tailwind presets
│   ├── shared/           # Shared TypeScript types, Zod schemas, money utils
│   ├── theme-engine/     # Section schemas, template presets, CSS token helpers
│   └── ui/               # Shared Vue component stubs (extended in future)
├── infra/
│   ├── docker/           # Production Dockerfiles (one per app)
│   ├── docs/             # Deployment and extension guides
│   └── Caddyfile         # Caddy reverse-proxy config for production
├── e2e/                  # Playwright end-to-end tests
├── docker-compose.yml    # Local dev infrastructure (Postgres, Redis, S3Mock, Mailpit)
├── docker-compose.prod.yml # Production compose (API, Nuxt, Redis, Caddy)
├── playwright.config.ts  # Playwright configuration
├── .env.example          # Environment variable reference
└── BUILD_PROMT.md        # Full product specification
```

---

## apps/api — Fastify backend

The single API server that handles all four surfaces (storefront, tenant admin, super-admin, customer).

```
apps/api/src/
├── index.ts              # Entry point — creates and starts the Fastify server
├── server.ts             # buildServer() — registers plugins and routes
├── lib/
│   ├── prisma.ts         # Prisma client singleton
│   ├── tenant-prisma.ts  # Tenant-scoped Prisma client (injects tenantId on every query)
│   ├── redis.ts          # IORedis singleton
│   └── crypto.ts         # Password hashing (argon2)
├── plugins/
│   ├── auth.plugin.ts    # JWT + cookie setup; requireAuth / requirePermissions helpers
│   ├── tenant.plugin.ts  # Resolves tenant from subdomain or X-Tenant-Slug header
│   ├── prisma.plugin.ts  # Decorates Fastify with server.prisma
│   ├── redis.plugin.ts   # Decorates Fastify with server.redis
│   ├── storage.plugin.ts # Registers StorageService (S3 or Azure Blob)
│   ├── notification.plugin.ts # Registers NotificationService (email + console)
│   ├── analytics.plugin.ts    # BullMQ worker for daily analytics rollup
│   └── billing.plugin.ts      # BullMQ workers for billing daily/monthly checks
├── modules/
│   ├── auth/             # Tenant staff signup, login, email verification, password reset
│   ├── customer/         # Customer signup, login, addresses, order history
│   ├── staff/            # Staff invites, role management
│   ├── tenant/           # Tenant domain management, TenantResolver
│   ├── catalog/          # Attributes, categories, products, variants, image upload
│   ├── storefront/       # Public storefront reads (products, categories, cart)
│   ├── orders/           # Checkout, order state machine, admin order management, shipments
│   ├── theme/            # Theme tokens, templates, page builder, draft/publish/versioning
│   ├── analytics/        # Page view tracking, Redis HyperLogLog, stats API
│   ├── billing/          # Plans, subscriptions, invoices, eSewa billing, suspension logic
│   └── superadmin/       # Platform-owner API: dashboard, tenant management, audit log
├── services/
│   ├── crypto.service.ts # AES-256-GCM encryption for secrets at rest
│   ├── payment/          # PaymentProvider interface + EsewaProvider, COD, Stripe stubs
│   ├── storage/          # StorageService interface + S3Storage, AzureBlobStorage
│   └── notification/     # NotificationService interface + EmailNotifier, ConsoleNotifier
├── scripts/
│   ├── seed-superadmin.ts # Creates the first super-admin account
│   ├── seed-plans.ts      # Seeds Free / Basic / Pro plans + platform settings
│   └── seed-demo.ts       # Seeds a demo tenant with clothing + guitar products
└── tests/                 # Vitest integration tests (122 tests across 10 files)
```

**Route prefixes:**

| Prefix             | Used by                                                                  |
| ------------------ | ------------------------------------------------------------------------ |
| `/auth/staff/*`    | Tenant staff authentication                                              |
| `/auth/customer/*` | Shopper authentication                                                   |
| `/sf/*`            | Public storefront (product reads, cart, checkout, pageview beacon)       |
| `/customer/*`      | Authenticated customer actions (order history)                           |
| `/staff/*`         | Authenticated tenant staff actions (catalog, orders, analytics, billing) |
| `/superadmin/*`    | Super-admin actions (tenant management, plans, settings)                 |

---

## apps/storefront — Nuxt 3 SSR storefront

Server-side rendered public-facing shop. Each request resolves the tenant from the hostname and renders with that tenant's published theme and products.

```
apps/storefront/
├── pages/
│   ├── index.vue          # Home page (hero, category grid, newest products)
│   ├── category/[slug].vue # Category listing with filters and sorting
│   ├── product/[slug].vue  # Product detail with variant selector
│   ├── search.vue          # Full-text product search
│   ├── cart.vue            # Cart page
│   ├── checkout.vue        # Checkout (COD or eSewa)
│   ├── checkout/esewa-return.vue # eSewa payment verification
│   ├── order/[id].vue      # Order confirmation and status
│   └── account/            # Login, register, profile, addresses, order history
├── components/
│   ├── ProductCard.vue     # Reusable product card
│   └── VariantSelector.vue # Attribute combination picker with availability check
├── layouts/
│   ├── default.vue         # Header (logo, search, cart badge), footer
│   ├── boutique.vue        # Boutique template layout
│   └── bold.vue            # Bold template layout
├── composables/
│   ├── useApi.ts           # Wraps fetch with tenant header + auth token
│   └── useTheme.ts         # Exposes CSS variables, font URL, template ID
├── stores/
│   ├── customer.ts         # Auth state (login/register/logout/refresh)
│   └── cart.ts             # Cart state (cookie guest / Redis logged-in, merge on login)
├── plugins/
│   ├── 01.tenant.server.ts # SSR: fetches tenant data and populates useState('tenant')
│   ├── 02.customer.server.ts # SSR: initialises customer auth
│   ├── 03.theme.server.ts  # SSR: fetches published theme and populates useState('theme')
│   └── 04.analytics.client.ts # Client: fires pageview beacon on navigation
├── server/
│   ├── middleware/tenant.ts # Nitro middleware — resolves tenant from hostname/header
│   └── routes/             # robots.txt, sitemap.xml (live from API per tenant)
├── middleware/
│   └── auth.ts             # Route middleware — redirects unauthenticated to login
└── assets/css/main.css     # Tailwind directives + component classes
```

---

## apps/admin — Tenant Admin SPA

Vue 3 single-page app used by the store owner and staff to manage their store.

```
apps/admin/src/
├── main.ts                # Vue app entry — router setup + beforeEach auth/suspension guard
├── App.vue                # Root component with sidebar layout
├── stores/
│   └── auth.ts            # Pinia store — access token (localStorage), login/logout
├── composables/
│   └── useApi.ts          # apiFetch() — attaches Bearer token and X-Tenant-Slug header
└── pages/
    ├── catalog/
    │   ├── AttributesPage.vue   # Manage product attributes and their values
    │   ├── CategoriesPage.vue   # Manage category tree
    │   ├── ProductsPage.vue     # Product list with search, bulk status change
    │   └── ProductEditPage.vue  # Create/edit product, set options, generate variants
    ├── theme/
    │   ├── ThemePage.vue        # Color pickers, fonts, templates, draft/publish, version history
    │   └── PageBuilderPage.vue  # Page list, create/delete/publish (Pro plan only)
    ├── analytics/
    │   └── AnalyticsPage.vue    # Visitor/pageview charts, top pages, usage vs plan limit
    └── billing/
        ├── BillingPage.vue      # Current plan, usage bars, invoice list, eSewa pay button
        └── EsewaReturnPage.vue  # Verifies eSewa payment on return and shows result
```

**Navigation guard:** on every route change the guard checks `/staff/billing`; if the tenant is suspended it redirects all routes to `/billing` so the owner can pay. The check is cached for 60 seconds.

---

## apps/superadmin — Super-Admin SPA

Separate Vue 3 SPA with separate authentication (cookie path `/superadmin`, localStorage key `sa_access_token`).

```
apps/superadmin/src/
├── main.ts                # Router + beforeEach auth guard
├── App.vue                # Sidebar layout (Dashboard, Tenants, Plans, Settings, Audit Log)
├── stores/
│   └── auth.ts            # Pinia store — sa_access_token
├── composables/
│   └── useApi.ts          # saApiFetch() — reads sa_access_token
└── pages/
    ├── LoginPage.vue        # Login form → POST /superadmin/auth/login
    ├── DashboardPage.vue    # Stats cards (tenants by status, MRR, unpaid, over-limit), platform traffic
    ├── TenantsListPage.vue  # Paginated tenant list, search, status filter
    ├── TenantDetailPage.vue # Owner, plan, usage, invoices, suspend/reactivate/change-plan, audit log
    ├── PlansPage.vue        # Plans table + create/edit modal
    ├── SettingsPage.vue     # Grace days, platform eSewa credentials
    └── AuditLogPage.vue     # Paginated audit log, filter by entity type/id
```

---

## packages/

Shared code consumed by the apps.

| Package                 | Purpose                                                                                                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/config`       | Shared ESLint flat config, tsconfig base, Tailwind preset — imported by each app's config files                                                                                                |
| `packages/shared`       | TypeScript types, Zod schemas, and money utility functions shared across apps                                                                                                                  |
| `packages/theme-engine` | Section schema definitions (hero, featured products, banner, etc.), 3 template presets (default/boutique/bold), `tokensToCssVars()` helper that converts theme tokens to CSS custom properties |
| `packages/ui`           | Shared Vue component stubs — currently minimal; intended to hold reusable components as the platform grows                                                                                     |

---

## infra/

Production infrastructure configuration and documentation.

| Path                                 | Purpose                                                                             |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| `infra/docker/api.Dockerfile`        | Multi-stage Dockerfile for the Fastify API (Node 20 Alpine, 256 MB limit)           |
| `infra/docker/storefront.Dockerfile` | Multi-stage Dockerfile for Nuxt SSR (384 MB limit)                                  |
| `infra/docker/admin.Dockerfile`      | Builds admin SPA to static files, served by nginx                                   |
| `infra/docker/superadmin.Dockerfile` | Builds superadmin SPA to static files, served by nginx                              |
| `infra/Caddyfile`                    | Caddy reverse-proxy: wildcard tenant subdomains + automatic HTTPS via Let's Encrypt |
| `infra/docs/azure-mvp-deployment.md` | Step-by-step Azure MVP deployment guide                                             |
| `infra/docs/aws-migration.md`        | Azure → AWS migration playbook                                                      |
| `infra/docs/delivery-extension.md`   | How to add new delivery providers (rider app, third-party couriers)                 |

---

## e2e/

Playwright end-to-end tests using the HTTP request context against the live API.

```
e2e/
└── flows/
    └── signup-to-delivery.spec.ts   # 12-step flow: signup → product → COD order → delivered
```

Run with `pnpm e2e` after starting the API. Email verification tokens are fetched automatically from Mailpit when it is running.

---

## Key design decisions

| Decision         | Choice                                                               | Why                                                                             |
| ---------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Tenant isolation | Prisma `$extends` injects `tenantId` on all queries                  | Enforced centrally — no per-handler mistakes possible                           |
| Money            | Integer paisa (NPR minor units) + `currency` column                  | No floating-point errors; multi-currency ready                                  |
| Secrets at rest  | AES-256-GCM via `CryptoService`                                      | Tenant eSewa keys and platform keys encrypted in DB                             |
| Auth             | JWT (15 min) + opaque refresh tokens in Redis (7 days) with rotation | Stateless and horizontally scalable                                             |
| File storage     | `StorageService` interface; only object keys in DB                   | Swap S3 ↔ Azure Blob or add a CDN with no data migration                        |
| Analytics        | Redis HyperLogLog for real-time UV counting; daily BullMQ rollup     | ~±0.81% error acceptable; avoids write amplification                            |
| Billing          | eSewa "pay now" links; BullMQ daily over-limit and unpaid checks     | eSewa has no native recurring billing API                                       |
| Tenant URLs      | Subdomain (`{slug}.{domain}`) or `X-Tenant-Slug` header              | Pluggable `TenantResolver`; custom domains supported via `tenant_domains` table |
