Build Prompt: Multi-Tenant E-Commerce SaaS Platform


1. How you must work (read first)

You are building a large production-grade system across many sessions. Credits or context may run out at any moment, so:

Before writing any code, create PROGRESS.md at the repo root using the template in Section 14. Also copy this prompt into the repo as BUILD_PROMPT.md if it is not already there.
Work milestone by milestone (Section 13). Within a milestone, work task by task.
After every completed task, update PROGRESS.md: tick the task, note files touched, and write the exact next step. Then make a git commit with a clear message (M2: add variant generation).
At the end of each milestone: make sure the tests pass and the app runs via Docker Compose, update PROGRESS.md (status, decisions, known issues), commit, then stop and summarize for review. Do not start the next milestone until told to continue.
Record every non-obvious decision in the Decisions section of PROGRESS.md (what you chose and why), so future sessions don't re-decide.
If you are about to run out of context, stop new work, update PROGRESS.md with exactly where you are (including half-finished work), and commit.
When unsure about a product decision not covered here, choose the simplest option that keeps the extension points in Section 9 intact, record it under Decisions, and flag it in your milestone summary.
Verify third-party API details (eSewa, Stripe) against their current official documentation before implementing; do not rely on memory.
1. Product summary

A multi-tenant SaaS that lets small businesses launch their own online store.

Each business is a tenant with an isolated store, its own branding and its own URL.
Four surfaces:
Storefront: the public shop customers browse and buy from (one per tenant).
Tenant Admin app: where the business owner and their staff manage products, orders, theme, analytics and billing.
Super-Admin panel: where the platform owner manages tenants, plans and subscriptions.
Rider/Delivery app: future. Do not build it, but design for it (Section 9).
Language: English only for now, but keep all UI strings in i18n files so Nepali can be added later.
Currency: NPR only for now. Store money as integer minor units (paisa) and include a currency field anyway.
2. Tech stack (fixed)
Area	Choice
Language	TypeScript everywhere (strict mode)
Backend API	Fastify (with @fastify/* plugins), Zod or TypeBox for request/response schemas
Storefront	Nuxt 3 (SSR, for SEO)
Tenant Admin + Super-Admin	Vue 3 SPAs with Vite, Pinia, Vue Router
UI	Tailwind CSS; a shared component package
Database	PostgreSQL, shared schema with a tenant_id column on every tenant-owned table
ORM	Prisma (or Drizzle; record the choice in Decisions)
Cache / queues	Redis + BullMQ (sessions, analytics counters, scheduled jobs)
File storage	Behind a StorageService interface with two backends: Azure Blob Storage (MVP hosting) and S3-compatible (MinIO in dev, AWS S3 later). Selected by env var.
Auth	Session- or JWT-based with refresh tokens; passwords hashed with argon2
Monorepo	pnpm workspaces + Turborepo
Testing	Vitest (unit), Fastify inject (API integration), Playwright (a few key e2e flows)
Local dev	Docker Compose (Postgres, Redis, MinIO, Mailpit, all apps)
Target hosting	Cloud-agnostic. MVP on Azure (free tier), with a planned later move to AWS. Infra setup will be done by someone else; your job is to make the app easy to deploy on either (see Section 13).
Suggested repo layout
apps/
  api/            # Fastify backend (single API serving all surfaces)
  storefront/     # Nuxt 3
  admin/          # Vue 3 SPA – tenant admin
  superadmin/     # Vue 3 SPA – platform owner
packages/
  shared/         # shared TS types, Zod schemas, constants, money utils
  ui/             # shared Vue components
  theme-engine/   # theme tokens + page-section schemas + renderer helpers
  config/         # eslint, tsconfig, tailwind presets
infra/
  docker/         # Dockerfiles
  docs/           # deployment notes for AWS (for the infra engineer)
docker-compose.yml
PROGRESS.md
BUILD_PROMPT.md
3. Multi-tenancy
Tenant isolation is the most important security property of this system. Every query on tenant-owned data must be scoped by tenant_id. Enforce this centrally (e.g. a Prisma extension/middleware or repository layer that injects tenant_id), not by remembering it in each handler. Write tests proving tenant A cannot read or modify tenant B's data through any endpoint.
Tenant resolution must go through one module, TenantResolver, that maps an incoming request to a tenant. The final URL scheme (subdomain vs custom domain vs path) is not decided yet, so:
Implement the resolver behind an interface with pluggable strategies.
For local development, use subdomains on localhost: {slug}.localhost:3000 for storefronts (browsers resolve *.localhost with no setup). Also support a fallback header or query param (X-Tenant-Slug / ?tenant=) for testing.
Keep a tenant_domains table (hostname → tenant, is_primary, verified_at) so custom domains can be added later without schema changes.
Never hardcode the platform domain; read it from env (PLATFORM_BASE_DOMAIN).
Tenant slug: unique, lowercase, URL-safe, chosen at signup, with a reserved-words list (admin, api, www, superadmin, app, mail, etc.).
4. Users and authentication

There are three separate user populations. Keep them in separate tables with separate auth flows.

Platform staff (super-admins). Seeded via a CLI script; no public signup.
Tenant staff (people who run a store).
Tenant signup by email + password with email verification (send through the NotificationService, Section 9).
The person who signs up becomes Owner.
A tenant can have multiple staff users invited by email.
Roles with permissions (RBAC): Owner, Manager, Staff seeded by default. Implement permissions as granular strings (products:write, orders:read, orders:update_status, theme:publish, billing:manage, staff:manage, analytics:read, …) mapped to roles so custom roles can be added later. Only the Owner can manage billing and delete the store.
Customers (shoppers).
Customer accounts are per store: an account on Shop A does not exist on Shop B. Unique constraint on (tenant_id, email).
Signup, login, logout, password reset, profile, saved addresses and order history.

Common: rate-limited login, password reset via token, secure HTTP-only cookies, CSRF protection where cookies are used.

5. Product catalog (flexible attributes and variants)

Must support any kind of product: clothes (size × color), guitars (color × finish × handedness), and anything else.

Tenant-defined attributes: a tenant creates attributes (e.g. Size, Color, Finish) with their values (S, M, L; Red, Black). Attribute types: text, color (with hex swatch), number.
Categories: nested tree per tenant.
Product: name, slug, description (rich text), category, status (draft/active/archived), images, SEO fields, base price, tags.
Product options: a product picks which attributes it uses (e.g. this T-shirt uses Size and Color).
Variants: generated from combinations of the chosen attribute values (with the ability to disable specific combinations). Each variant has its own SKU, price (override), compare-at price, stock quantity, images and active flag.
Products without options get one default variant.
Stock decrements when an order is confirmed; restocks on cancellation. Prevent overselling with a transactional stock check.
Storefront product page: variant selector that updates price, stock and images; disables unavailable combinations.
Admin: product list with search/filter, bulk status change, image upload with reordering.
6. Storefront (Nuxt, SSR)
Resolves the tenant from the request (Section 3) and renders with the tenant's published theme.
Pages: home, category listing (filters by attribute, price; sorting), search, product detail, cart, checkout, customer account pages, order confirmation, static pages (about, contact, policies).
Cart: persisted for logged-in customers; cookie-based for guests, merged on login.
Checkout requires a customer account (customers can create one during checkout).
Payment methods at checkout:
eSewa, using the tenant's own eSewa merchant credentials, so money goes directly to the tenant. Implement the eSewa ePay flow with signature generation, success/failure redirects, and server-side verification via eSewa's status-check API before marking an order paid. Never trust the redirect alone.
Cash on Delivery (COD): order is created as unpaid, payment marked when delivered.
Tenants can enable/disable each method in admin.
If the tenant is suspended, every storefront route returns a simple branded "Temporarily unavailable" page (HTTP 503). No browsing or checkout.
Emit analytics events (Section 10) on every page view.
Good SEO: per-page meta, Open Graph, sitemap.xml and robots.txt per tenant.
7. Themes, templates and page builder

Two tiers of customization:

7.1 Templates + theme settings (all plans)
The platform ships several templates (at least 3 visually distinct ones). A template defines layout and a default set of page sections.
Tenants customize theme tokens: logo, favicon, primary/secondary/accent colors, background color or image, font family (from a curated Google Fonts list), border radius, button style.
Implement theme tokens as CSS variables so templates consume them consistently.
7.2 Drag-and-drop page builder (paid plans only)
Pages are stored as JSON: an ordered list of sections, each with a type and validated props (hero, featured products, category grid, banner, image+text, testimonials, rich text, newsletter, etc.).
Each section type has a schema (in packages/theme-engine) used both to render the editor form and to validate saved data.
Editor in the admin app: add, remove, reorder (drag-and-drop), and configure sections.
Gate this feature by the plan's feature flags (Section 8). Free-plan tenants see the builder as locked with an upgrade prompt.
7.3 Draft, live preview, publish (all plans)
Every theme and page has a draft and a published version.
Edits go to draft. A live preview shows the storefront with the draft applied (e.g. an iframe of the storefront with a signed, short-lived preview token).
Publish copies draft → published. Keep a version history so the last few published versions can be restored.
8. Plans, billing and subscriptions
8.1 Plans (configured by super-admin)

Plans are fully configurable from the Super-Admin panel. No hardcoded prices or limits. A plan has:

name, description, active flag, display order
monthly price in NPR (and a separate price field for Stripe if the Stripe account cannot charge in NPR; verify and record in Decisions)
monthly unique-visitor limit (the main billing metric)
monthly sales limit in NPR, optional (null = no limit). If set, exceeding it is treated the same as exceeding traffic.
feature flags: page_builder, max_staff_users, max_products, custom_domain (future), etc.

Seed placeholder plans: Free, Basic, Pro (page builder only in Pro), with obviously-placeholder numbers.

Super-admin can change a tenant's plan at any time (upgrade/downgrade).

8.2 Usage metering
Billing metric: monthly unique visitors to the tenant's storefront (see Section 10 for how they are counted). Page views are also recorded and shown, but are not billed on.
Sales volume: sum of paid/delivered order totals in the period.
Usage is calculated per billing period and stored in a usage_periods table (tenant, period start/end, unique visitors, page views, sales total).
8.3 Over-limit rule
When a tenant first goes over any plan limit in a period: record over_limit_since, show a warning banner in the tenant admin, and send a notification.
Show a countdown: "Upgrade within N days to avoid suspension."
If they are still over the limit for more than 14 days (configurable in super-admin settings) without upgrading → suspend the tenant.
Upgrading (and paying) clears the warning and lifts the suspension.
8.4 Subscription payments
Monthly invoices are generated automatically for each tenant (scheduled job).
Payment methods for tenants:
eSewa (tenants in Nepal), using the platform's eSewa merchant account. Since eSewa has no native recurring billing: generate the invoice, send a "Pay now" link, verify payment server-side.
Stripe (tenants outside Nepal): Stripe Checkout or Billing, with webhook-verified payment confirmation.
Put both behind a PaymentProvider interface (Section 9).
Unpaid invoice rule: 7-day grace period (configurable), then suspension. Paying lifts the suspension.
Billing page in tenant admin (Owner only): current plan, current usage vs limits (visitors, sales), over-limit warnings, full invoice/billing history with amounts and status, download invoice (PDF or printable page), pay now, upgrade plan.
8.5 Suspension behavior

When a tenant is suspended (over-limit or unpaid):

Storefront shows "Temporarily unavailable" (Section 6).
Tenant admin is locked except for the billing page, so they can upgrade and pay.
No data is ever deleted because of suspension.
Every suspension/reactivation is logged with a reason.
9. Extension points (design for the future, implement minimal versions now)

Define these as TypeScript interfaces with a registry/factory so new implementations can be added without touching callers.

NotificationService: send({ channel, to, template, data }).
Implement ConsoleNotifier: logs the full notification with console.log (clearly prefixed, e.g. [NOTIFY:SMS]).
Implement a basic email channel using SMTP (Mailpit locally) for verification and password reset emails; everything else can go to the console for now.
SMS will be added later. All SMS call sites must already call NotificationService with channel: 'sms', which currently routes to ConsoleNotifier.
Notify on: order placed, order status changed, staff invite, over-limit warning, invoice issued, suspension.
DeliveryProvider: delivery is tracked manually for now.
Implement ManualDeliveryProvider: admin staff update shipment status by hand.
Model a Shipment entity (order, provider, status, tracking number, assigned rider id (nullable), status history with timestamps and actor).
Design so that a future rider app (riders as a user type assigned to shipments, updating status from a phone) and third-party courier integrations plug in as new providers. Include a short design note in infra/docs/delivery-extension.md.
PaymentProvider: createPayment, verifyPayment, handleWebhook, refund (refund can be a stub). Implementations: EsewaProvider, StripeProvider, CashOnDeliveryProvider.
StorageService: two implementations, AzureBlobStorage and S3Storage (MinIO locally), chosen by STORAGE_DRIVER=azure|s3. Store only object keys in the database (never full provider URLs), and build public URLs from a configurable ASSET_BASE_URL, so switching clouds or adding a CDN needs no data migration.
TenantResolver: Section 3.
10. Analytics (traffic tracking)
The storefront records a page view event for every page load (server-side in Nuxt, plus a lightweight client beacon for client-side navigations).
Unique visitor identification: a first-party anonymous visitor ID cookie (per tenant), with a fallback hash of (IP + user agent + tenant + day) when cookies are unavailable. Do not store raw IPs long-term.
Exclude bots (user-agent filtering at minimum) and tenant staff in preview mode.
Use Redis for real-time counting (e.g. HyperLogLog for unique visitors per tenant per day/month) and a scheduled job that rolls up into Postgres daily.
Tenant analytics dashboard: unique visitors and page views over time (day/week/month), top pages, top products viewed, orders and revenue over time, conversion rate. Also show current-period usage vs plan limit.
The super-admin sees the same metrics per tenant plus platform totals.
11. Orders and fulfillment
Order lifecycle: placed → confirmed → processing → shipped → delivered, plus cancelled and refunded. Enforce valid transitions in one state machine module.
Payment status tracked separately: unpaid, paid, refunded, failed. COD orders become paid when marked delivered.
Orders snapshot product name, variant attributes, SKU and price at purchase time (later product edits must not change past orders).
Order numbers are human-readable and sequential per tenant (e.g. #1001).
Admin order views:
All orders with filters (status, payment status, payment method, date range) and search.
A "To fulfill / pending delivery" view showing what still needs to be packed and delivered.
Order detail with customer info, items, address, payment info, status history and internal notes.
Update status (via the state machine), add tracking info, print a packing slip.
Every status change goes through NotificationService (customer notified, currently via console for SMS).
Customers see their order history and status in their account.
12. Super-Admin panel
Dashboard: number of tenants by status, MRR, unpaid invoices, tenants over their limit, platform traffic.
Tenants list: search/filter by plan, status (active, over-limit warning, suspended, cancelled), payment status.
Tenant detail: owner info, plan, usage, invoices, payment history, suspension log; actions to change plan, suspend, reactivate, cancel subscription, extend grace period, mark an invoice as paid manually (with a note).
Plans management: create/edit/archive plans, set prices, visitor limits, optional sales limits and feature flags (Section 8.1).
Platform settings: over-limit grace days (default 14), unpaid grace days (default 7), platform eSewa and Stripe credentials (encrypted), email settings.
Audit log of all super-admin actions.
Must be a separate app and separate auth from tenant admin.
13. Security, quality and operations
Encrypt secrets at rest (tenants' eSewa merchant secrets, platform payment keys) with an app-level encryption key from env.
Validate all input with schemas; consistent error format; no stack traces in production responses.
Rate limiting on auth, checkout and analytics endpoints.
Idempotency for payment verification and webhook handling (no double-marking as paid).
Structured logging (pino) with tenant_id and request ID on every log line.
Health check endpoints for each app.
All config via environment variables, with a documented .env.example.
Database migrations and a seed script (super-admin user, placeholder plans, 3 templates, a demo tenant with sample clothing and guitar products).
Tests: tenant isolation, auth, variant generation, stock, order state machine, billing/over-limit/suspension rules, payment verification (mocked providers).
Cloud readiness (do not provision infrastructure)

Someone else will set up hosting and domains. The plan is Azure for the MVP (to use its free tier), then a move to AWS later. Make both easy:

No cloud-specific code outside adapters. Only StorageService (and later, optionally, secrets/email adapters) may know which cloud is in use. Everything else uses standard PostgreSQL, Redis and env vars.
A production Dockerfile per app; Docker Compose for local development.
A docker-compose.prod.yml that can run the API, storefront and Redis on a single small Linux VM behind a reverse proxy (Caddy) that handles HTTPS. The database is external (managed PostgreSQL). Keep memory usage low: the MVP VM may have only ~1 GB RAM, so document the memory footprint of each container and set Node memory limits.
The Tenant Admin and Super-Admin SPAs must build to static files that can be hosted on any static host (e.g. Azure Static Web Apps, S3 + CloudFront) and talk to the API by a configurable API_BASE_URL.
The app must be stateless (sessions in Redis, files in object storage) so it can scale horizontally later.
Write infra/docs/azure-mvp-deployment.md for the infra engineer: e.g. one Linux VM running docker-compose.prod.yml, Azure Database for PostgreSQL Flexible Server, Azure Blob Storage for uploads, Azure Static Web Apps for the admin SPAs, Redis as a container on the VM, how to set a budget alert, the full env var list, and backup steps.
Write infra/docs/aws-migration.md: the target AWS setup (e.g. ECS Fargate or EC2, RDS PostgreSQL, ElastiCache Redis, S3 + CloudFront, Route 53 + ACM, Secrets Manager) and a step-by-step move from Azure: pg_dump/restore, copy blobs to S3, switch STORAGE_DRIVER, update env vars and DNS.
The store URL scheme is not decided yet. Both docs must explain how TenantResolver would be configured for each option (subdomains with a wildcard DNS record and wildcard certificate, or per-tenant custom domains), so the decision can be made later without code changes.
14. Milestones

Complete in order. Stop for review at the end of each. Every milestone ends with: tests passing, docker compose up working, PROGRESS.md updated, commit.

M0 — Project setup Monorepo, TypeScript/ESLint/Prettier config, Docker Compose (Postgres, Redis, MinIO, Mailpit), empty apps that start, shared packages, CI-ready scripts (lint, typecheck, test, build), PROGRESS.md, .env.example.

M1 — Foundation: tenancy and auth Database schema core (tenants, tenant_domains, staff users, roles/permissions, customers, platform staff), TenantResolver, tenant-scoped data access with isolation tests, tenant signup + email verification, staff login/invites/RBAC, super-admin seed + login, NotificationService with console + email channels.

M2 — Catalog Attributes, categories, products, options, variant generation, stock, image uploads via StorageService, admin UI for all of it.

M3 — Storefront basics Nuxt storefront with tenant resolution, one template, home/category/search/product pages, variant selector, cart, customer accounts.

M4 — Checkout and orders Checkout, PaymentProvider with COD and tenant eSewa (with server-side verification), order creation with stock handling, order state machine, admin order management and "to fulfill" view, ManualDeliveryProvider + Shipment, customer order history, notifications on status changes.

M5 — Theming and page builder Theme tokens, 3 templates, draft/preview/publish with version history, drag-and-drop page builder gated by plan feature flag.

M6 — Analytics Page view and unique visitor tracking, bot filtering, Redis counters + daily rollups, tenant analytics dashboard.

M7 — Plans, billing and suspension Configurable plans, usage periods, over-limit warning → 14-day → suspension flow, monthly invoices, eSewa "pay now" and Stripe subscription payments with webhooks, unpaid grace → suspension, billing page with full history, suspended storefront and admin lockout behavior.

M8 — Super-Admin panel Dashboard, tenants list/detail with all actions, plans management, platform settings, audit log.

M9 — Hardening and handover Security review pass, e2e tests for key flows (signup → add product → customer buys with COD → admin delivers), performance and memory check (the stack must run on a ~1 GB VM), docker-compose.prod.yml, seed demo data, README.md, infra/docs/azure-mvp-deployment.md, infra/docs/aws-migration.md, infra/docs/delivery-extension.md.

Explicitly out of scope for now

Custom domains and production DNS/SSL setup, SMS sending (console only), the rider app, multi-language, multi-currency, discount codes/coupons, product reviews, shipping rate calculation, tax rules. Keep the design open for all of these.

15. PROGRESS.md template

Create this file in M0 and keep it current.

markdown
# PROGRESS

## Current status
- Current milestone: M0 — Project setup
- Status: in progress | waiting for review | done
- Last updated: <date/time>

## Next step (exact)
<The single next concrete action, specific enough that a fresh session can start immediately.>

## Work in progress
<Anything half-done: which files, what's left, any broken state.>

## Milestones
- [ ] M0 — Project setup
- [ ] M1 — Foundation: tenancy and auth
- [ ] M2 — Catalog
- [ ] M3 — Storefront basics
- [ ] M4 — Checkout and orders
- [ ] M5 — Theming and page builder
- [ ] M6 — Analytics
- [ ] M7 — Plans, billing and suspension
- [ ] M8 — Super-Admin panel
- [ ] M9 — Hardening and handover

## Task log (current milestone)
- [x] Task — files touched — commit hash
- [ ] Task

## Decisions
- <date> — <decision> — <reason>

## Known issues / TODO later
- ...

## How to run
<commands to start everything locally and run tests>
16. Resume Prompt (for new sessions)

Paste this into a new Claude Code session in the same repo:

Read BUILD_PROMPT.md and PROGRESS.md in this repository.
BUILD_PROMPT.md is the full specification; PROGRESS.md records where the last session stopped.
Check the git log and the current state of the code to confirm PROGRESS.md is accurate.
If there is half-finished work, finish or safely revert it first.
Then continue from the "Next step" in PROGRESS.md, following the working rules in Section 0 of BUILD_PROMPT.md:
update PROGRESS.md and commit after every task, and stop for review at the end of the current milestone.

Start now with M0. First create PROGRESS.md, then set up the project.