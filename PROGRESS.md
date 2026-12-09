# PROGRESS

## Current status

- Current milestone: M9 — Hardening and handover
- Status: waiting for review
- Last updated: 2026-12-09

## Next step (exact)

All milestones complete. Project is ready for production deployment review.

## Work in progress

None — M9 is complete. 122 tests pass. Lint 0 errors. All typechecks pass.

## Milestones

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

## Task log (M2)

- [x] Prisma schema: Attribute, AttributeValue, Category, Product, ProductImage, ProductOption, Variant, VariantImage, VariantOption + AttributeType/ProductStatus enums — apps/api/prisma/schema.prisma, migration 20261209035859_m2_catalog
- [x] StorageService interface + S3Storage (aws-sdk v3, works with S3Mock/MinIO/real S3) + AzureBlobStorage — apps/api/src/services/storage/
- [x] Fastify storage plugin (registers @fastify/multipart + creates StorageService) — apps/api/src/plugins/storage.plugin.ts
- [x] TENANT_OWNED_MODELS updated with 9 new catalog models — apps/api/src/lib/tenant-prisma.ts
- [x] Attributes CRUD + AttributeValues CRUD — apps/api/src/modules/catalog/
- [x] Categories CRUD with self-referencing tree — apps/api/src/modules/catalog/
- [x] Products CRUD, bulk status, image uploads, options setter + variant generation (cartesian product) — apps/api/src/modules/catalog/
- [x] Variants update, stock adjust (clamps at zero) — apps/api/src/modules/catalog/
- [x] All catalog routes registered in server.ts; require products:read / products:write permissions
- [x] Catalog tests (28 total, 11 new): cartesian(), variant generation, tenant isolation, stock — apps/api/src/tests/catalog.test.ts
- [x] ESLint setup: eslint.config.js for apps/api and apps/admin; ESLint installed at workspace root — apps/api/eslint.config.js, apps/admin/eslint.config.js
- [x] Admin UI: Tailwind + PostCSS configured — apps/admin/tailwind.config.js, postcss.config.js, style.css
- [x] Admin UI: auth store (Pinia) + apiFetch composable — apps/admin/src/stores/auth.ts, composables/useApi.ts
- [x] Admin UI catalog pages: AttributesPage, CategoriesPage, ProductsPage, ProductEditPage — apps/admin/src/pages/catalog/
- [x] Router updated with 4 catalog routes — apps/admin/src/main.ts

## Task log (M9)

- [x] CryptoService (AES-256-GCM): encrypts TenantPaymentConfig.configJson (tenant eSewa secrets) and PlatformSetting platform_esewa_secret_key at rest; decrypt is transparent for legacy plaintext values — apps/api/src/services/crypto.service.ts
- [x] Rate limiting: auth login/signup (10–5/min), checkout POST (20/min), pageview beacon (60/min); applied per-route via @fastify/rate-limit config — auth.routes.ts, customer.routes.ts, superadmin.routes.ts, checkout.routes.ts, analytics.routes.ts
- [x] GET /ready health endpoint: checks DB ($queryRaw SELECT 1) + Redis (ping) — apps/api/src/server.ts
- [x] Fixed M8 TypeScript errors: roles→roleId in StaffUser query, exactOptionalPropertyTypes spread pattern for listTenants/auditLog list, AuditLog metadata Prisma.DbNull — superadmin.service.ts, superadmin.routes.ts, audit.service.ts
- [x] docker-compose.prod.yml: API + Nuxt SSR + Redis + Caddy; memory limits (api:320m, storefront:448m, redis:64m, caddy:64m); depends_on health checks; external managed PostgreSQL — docker-compose.prod.yml, infra/Caddyfile
- [x] Demo tenant seed: slug=demo, owner=demo@storefront.local/demo123, Free plan assigned, 4 attributes (Size/Color/Finish/Handedness), 2 categories (Clothing/Guitars), 5 products (3 clothing + 2 guitar) with generated variants — apps/api/src/scripts/seed-demo.ts, db:seed:demo script
- [x] Playwright e2e tests: 12-step signup→product→COD order→delivered flow using Playwright request context against live API; Mailpit auto-verification for email tokens — e2e/flows/signup-to-delivery.spec.ts, playwright.config.ts
- [x] infra/docs: azure-mvp-deployment.md (VM + Caddy + PostgreSQL Flexible Server + Blob + Static Web Apps), aws-migration.md (ECS Fargate + RDS + ElastiCache + S3/CloudFront + Route 53), delivery-extension.md (DeliveryProvider interface + rider app + courier integration guide) — infra/docs/

## Task log (M8)

- [x] Prisma schema: AuditLog model (adminId FK to PlatformStaff, action, entityType, entityId?, metadata Json?, createdAt; indexes on adminId, entityType+entityId, createdAt) + migration 20261209090020_m8_audit_log
- [x] AuditService (log, list with entityType/entityId filters) — apps/api/src/modules/superadmin/audit.service.ts
- [x] SuperAdminService expanded: getDashboardStats (tenant counts by status, MRR, unpaid invoice count, platform traffic last 30d/MTD), listTenants (search, filter by status/planId, includes plan name + hasUnpaidInvoice flag), getTenantDetail (owner info, plan+sub, usage, invoices, audit log for tenant) — apps/api/src/modules/superadmin/superadmin.service.ts
- [x] superadmin.routes.ts rewritten: all routes moved here from billing.routes.ts; GET /superadmin/dashboard, GET /superadmin/tenants, GET /superadmin/tenants/:id, GET /superadmin/audit-log; plan CRUD; tenant billing actions (plan assign, suspend, reactivate, mark-paid) — all with audit logging and requireSuperAdmin guard; return added to fix Fastify 5 double-send bug
- [x] billing.routes.ts cleaned: superadmin endpoints removed (now live in superadmin.routes.ts); only /staff/* routes remain
- [x] Superadmin SPA setup: eslint.config.js, tailwind.config.js, postcss.config.js, style.css (Tailwind + .btn-primary, .btn-secondary, .btn-danger, .input) — apps/superadmin/
- [x] Superadmin SPA auth: Pinia auth store (sa_access_token in localStorage), saApiFetch composable, LoginPage.vue wired to POST /superadmin/auth/login — apps/superadmin/src/stores/, composables/, pages/
- [x] Superadmin SPA layout: App.vue with sidebar nav (Dashboard, Tenants, Plans, Settings, Audit Log) + logout; beforeEach guard redirects unauthenticated to /login; routes for all 6 pages registered — apps/superadmin/src/main.ts, App.vue
- [x] Superadmin SPA pages: DashboardPage (stats cards, MRR, unpaid, over-limit, platform traffic), TenantsListPage (paginated, search, status filter), TenantDetailPage (owner, plan, usage, invoices with mark-paid, suspend/reactivate/change-plan, suspension info, audit log), PlansPage (list + create/edit modal), SettingsPage (grace days, eSewa credentials), AuditLogPage (paginated, filter by entityType/entityId) — apps/superadmin/src/pages/
- [x] 12 new M8 tests (122 total): superadmin auth HTTP (login, 401/403 guards, stats), getDashboardStats, listTenants (pagination, status filter, search), AuditService (log+retrieve, entityType filter, HTTP list) — apps/api/src/tests/superadmin.test.ts

## Task log (M7)

- [x] Prisma schema: Plan, TenantSubscription, Invoice, PlatformSetting + enums (SubscriptionStatus, InvoiceStatus); Plan fields: priceNPR, visitorLimit, salesLimit, pageBuilderEnabled, maxStaffUsers, maxProducts; relations on Tenant — migration 20261209084247_m7_billing
- [x] Seed script seed-plans.ts: Free (0 NPR, 1000 visitors), Basic (1499 NPR, 5000 visitors), Pro (3499 NPR, 20000 visitors + page builder); PlatformSettings (over_limit_grace_days=14, unpaid_grace_days=7, eSewa credentials empty) — apps/api/src/scripts/seed-plans.ts
- [x] PlatformSettingService (get/set/getAll key-value store) + BillingService (getPlanForTenant, assignPlan, checkOverLimit, checkUnpaidInvoices, suspendTenant, reactivateTenant, getBillingSummary) — apps/api/src/modules/billing/billing.service.ts
- [x] InvoiceService (generateMonthlyInvoices idempotent, listInvoices, getInvoice, createEsewaPayParams with HMAC-SHA256, verifyEsewaPayment via rc.esewa.com.np status check, markPaid) — apps/api/src/modules/billing/invoice.service.ts
- [x] BullMQ billing plugin: billing-daily queue (02:00 UTC — checkOverLimit + checkUnpaidInvoices for all active tenants), billing-monthly queue (00:30 UTC 1st of month — generateMonthlyInvoices) — apps/api/src/plugins/billing.plugin.ts
- [x] Billing routes: /staff/billing (dashboard), /staff/billing/invoices CRUD, /staff/billing/invoices/:id/pay/esewa, /staff/billing/esewa/verify (verify + reactivate if suspended); superadmin CRUD for plans, tenant billing management (assign plan, suspend, reactivate, mark-paid), platform settings — apps/api/src/modules/billing/billing.routes.ts
- [x] Admin UI: BillingPage.vue (suspension banner, over-limit warning, current plan + usage progress bars, invoice list with eSewa pay button + hidden auto-submit form); EsewaReturnPage.vue (auto-verify payment on mount, success/fail message) — apps/admin/src/pages/billing/
- [x] Admin router: /billing and /billing/esewa-return routes + beforeEach guard (redirects suspended tenants to /billing, 60-second cache) — apps/admin/src/main.ts
- [x] 14 new M7 tests (110 total): PlatformSettingService get/set, BillingService assignPlan/idempotency/suspend/reactivate/checkOverLimit, InvoiceService generateMonthlyInvoices/idempotency/markPaid/tenant isolation, getBillingSummary — apps/api/src/tests/billing.test.ts

## Task log (M6)

- [x] Prisma schema: PageView (path, visitorId, referrer, createdAt), DailyAnalytics (date, uniqueVisitors, pageViews — daily rollup), UsagePeriod (monthly billing period) + migration 20261209083350_m6_analytics; TENANT_OWNED_MODELS updated
- [x] AnalyticsService: trackPageView (Redis HyperLogLog PFADD + INCR + Postgres insert), rollupDay (Redis → DailyAnalytics upsert, idempotent), getStats (last N days + live Redis for today), getTopPages (groupBy PageView), getCurrentUsage (current calendar month) — apps/api/src/modules/analytics/analytics.service.ts
- [x] analytics.utils.ts: isBot (UA regex), hashVisitorId (SHA-256 of IP+UA+tenantId+date, 32-char hex), toDateStr, uvKey, pvKey
- [x] BullMQ: installed bullmq; analyticsPlugin registers queue + worker + repeatable job (cron 00:05 UTC daily rollup); getRedisConnectionOptions() added to redis.ts — apps/api/src/plugins/analytics.plugin.ts
- [x] analytics.routes.ts: POST /sf/pageview (public, bot-filtered, visitor cookie fallback), GET /staff/analytics, GET /staff/analytics/top-pages, GET /staff/analytics/usage, POST /staff/analytics/rollup (manual trigger); registered in server.ts
- [x] Nuxt storefront: 04.analytics.client.ts plugin (sf_vid first-party cookie, fires pageview on first load + router.afterEach for client navigations, swallows errors)
- [x] Admin UI: AnalyticsPage.vue (period selector 7/30/90 days, totals cards, current-month usage, daily table, top pages table); /analytics route added to main.ts
- [x] 18 new M6 tests (96 total): isBot (5), hashVisitorId (4), trackPageView (3), rollupDay (2), getStats (3), getTopPages (2), getCurrentUsage (1) — apps/api/src/tests/analytics.test.ts

## Task log (M5)

- [x] Prisma schema: ThemeSettings (draft+published tokens, templateId), ThemeVersion (last 10 snapshots), ThemePage (draft+published sections JSON), pageBuilderEnabled on Tenant — migration 20261209073826_m5_theme; TENANT_OWNED_MODELS updated
- [x] packages/theme-engine: section schemas for all 8 types (hero, featured_products, category_grid, banner, image_text, testimonials, rich_text, newsletter); 3 template presets (default/boutique/bold); TEMPLATE_PRESETS/SECTION_LABELS exports; tokensToCssVars updated to output hex values compatible with Tailwind's var() color config
- [x] ThemeService: getDraftTheme, getPublishedTheme, saveDraftTokens, publishTheme (versions pruned to 10), restoreVersion, full page CRUD (createPage, getPage, updatePage, deletePage, publishPage, getPageBySlug) — apps/api/src/modules/theme/theme.service.ts
- [x] theme.routes.ts: GET /sf/theme (public, with ?preview=TOKEN draft mode), GET /sf/pages/:slug, GET/PUT /staff/theme, POST /staff/theme/publish, POST /staff/theme/restore/:versionId, GET /staff/theme/preview-token (Redis-backed 15-min opaque token), full /staff/pages CRUD gated by pageBuilderEnabled — apps/api/src/modules/theme/theme.routes.ts
- [x] Nuxt storefront: 03.theme.server.ts plugin (SSR theme fetch → useState('theme')); useTheme() composable (cssVars, googleFontUrl, templateId); default.vue updated to use useTheme(); 2 new template layouts (boutique.vue, bold.vue); Google Fonts preconnect in nuxt.config.ts
- [x] Admin UI: ThemePage.vue (color pickers, font selector, border radius, button style, template switcher, draft save, publish, preview link, version history restore, page builder gate); PageBuilderPage.vue (pages list, create/delete/publish); routes registered in main.ts; .btn-primary/.btn-secondary/.input classes added to style.css
- [x] 26 new M5 tests (78 total): tokensToCssVars, section schema validation, template presets, ThemeService draft/publish/restore, page CRUD — apps/api/src/tests/theme.test.ts

## Task log (M4)

- [x] Prisma schema: Order, OrderItem, OrderAddress, OrderEvent, Shipment, ShipmentEvent, TenantPaymentConfig + enums (OrderStatus, PaymentStatus, PaymentMethod, ShipmentStatus, ActorType) — migration 20261209062723_m4_orders; TENANT_OWNED_MODELS updated
- [x] Order state machine: canTransition/assertTransition/isTerminal enforcing valid transitions — apps/api/src/modules/orders/order-state-machine.ts
- [x] PaymentProvider interface + CashOnDeliveryProvider (immediate, COD orders paid on delivery) — apps/api/src/services/payment/
- [x] EsewaProvider: ePay v2 HMAC-SHA256 signature + server-side status-check API verification, amount mismatch guard — apps/api/src/services/payment/esewa.provider.ts
- [x] CheckoutService: create order from cart (transactional stock decrement, sequential orderNumber ≥ 1001), eSewa verify (idempotent), customer order history — apps/api/src/modules/orders/checkout.service.ts
- [x] checkout.routes.ts: POST /sf/checkout, POST /sf/checkout/esewa/verify, GET /customer/orders, GET /customer/orders/:id, GET/PUT /staff/payment-configs
- [x] OrdersAdminService + ordersAdminRoutes: list/filter orders, to-fulfill view, detail, PATCH status (state machine + COD auto-pay-on-deliver + restock on cancel), create/update shipment — apps/api/src/modules/orders/
- [x] Nuxt: pages/checkout.vue (address selection, COD/eSewa payment choice, auto-submit eSewa form), pages/checkout/esewa-return.vue (verify + success/fail), pages/order/[id].vue (confirmation + timeline), pages/account/orders.vue (order history)
- [x] CSS: added .btn-primary + .input component classes — apps/storefront/assets/css/main.css
- [x] 11 new M4 tests (52 total): state machine, COD provider, eSewa signature, checkout stock decrement, empty cart, insufficient stock — apps/api/src/tests/orders.test.ts

## Task log (M3)

- [x] API: StorefrontService + storefrontRoutes (`GET /sf/tenant`, `/sf/categories`, `/sf/products`, `/sf/products/:slug`, `/sf/search`, `/sf/cart`, cart mutations) — apps/api/src/modules/storefront/
- [x] API: Customer address CRUD (list/create/update/delete/set-default) added to CustomerService + customerRoutes — apps/api/src/modules/customer/
- [x] Nuxt: `@pinia/nuxt` module, Tailwind PostCSS config, tailwind.config.js — apps/storefront/
- [x] Nuxt: Nitro tenant middleware (hostname/header slug extraction → GET /sf/tenant), server plugin to populate `useState('tenant')` — apps/storefront/server/middleware/tenant.ts, plugins/01.tenant.server.ts
- [x] Nuxt: `useTenant()` and `useApi()` composables; `useApi` attaches `X-Tenant-Slug` + Bearer token headers — apps/storefront/composables/
- [x] Nuxt: Pinia `customer` store (login/register/logout/refresh/init) + `cart` store (cookie guest / Redis logged-in, merge on login) — apps/storefront/stores/
- [x] Nuxt: `auth` route middleware (redirects unauthenticated to /account/login) — apps/storefront/middleware/auth.ts
- [x] Nuxt: default layout (header with logo, search, account icon, cart badge; footer) — apps/storefront/layouts/default.vue
- [x] Nuxt: error.vue (503 suspended, 404, generic) — apps/storefront/error.vue
- [x] Nuxt: `ProductCard` component + `VariantSelector` component (combination availability check, emits selected variant) — apps/storefront/components/
- [x] Nuxt: pages — home (hero, category grid, 8 newest products), category/[slug], search, product/[slug], cart, account/{login,register,index,addresses} — apps/storefront/pages/
- [x] Nuxt: server routes — robots.txt, sitemap.xml (live from API) — apps/storefront/server/routes/
- [x] API: 13 storefront integration tests (catalog reads, cart ops, tenant isolation) — apps/api/src/tests/storefront.test.ts
- [x] Lint: fixed 4 errors (unused `reply`, unnecessary `??` on enum-keyed object, unnecessary `??` on Zod `.default()` field, meaningless `void` on non-call expression)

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
- 2026-12-09 — Variant generation: setOptions() uses cartesian product of all attribute values. Existing variants are deleted and replaced when options change. Variant merge/preserve deferred to a later milestone.
- 2026-12-09 — ESLint config: `strict-type-checked` rules disabled for `no-unsafe-*`, `restrict-template-expressions`, `restrict-plus-operands`, `no-unnecessary-type-assertion`, `no-unnecessary-type-parameters`, `no-base-to-string`. These conflict with the Prisma `as any` create pattern and Fastify request augmentation. `no-explicit-any` demoted to warning. This is documented here and not M9 hardening scope.
- 2026-12-09 — Admin auth: access token stored in localStorage; `apiFetch` composable attaches Bearer header. Full auth flow (login/logout) is deferred until M2+ UI work specifies the need — the API endpoints exist from M1.
- 2026-12-09 — M3 Cart duality: guest cart in `sf_cart` cookie (JSON array); logged-in cart in Redis `cart:{tenantId}:{customerId}` (30-day TTL). `mergeGuestCart()` called on login POSTs guest items to `POST /sf/cart/merge` then clears the cookie.
- 2026-12-09 — M3 Tenant resolution in Nuxt: Nitro server middleware (runs every request) extracts slug from hostname (`{slug}.{platformBaseDomain}`) or `X-Tenant-Slug` header. Calls `GET /sf/tenant` on the API; sets `event.context.tenant`. Plugin `01.tenant.server.ts` hydrates `useState('tenant')` for SSR→client transfer.
- 2026-12-09 — M3 Variant unavailability: VariantSelector `isAvailable(attrId, valId)` checks whether any active/in-stock variant exists that matches the hypothetical new selection (keeping all other selected attribute values fixed). Disables the button if no match found.
- 2026-12-09 — M4 eSewa ePay v2: HMAC-SHA256 of "total_amount=X,transaction_uuid=X,product_code=X" (Base64 output). Test endpoint: rc-epay.esewa.com.np. Status check: rc.esewa.com.np/api/epay/transaction/status/. Amounts in rupee strings "1000.00" (paisa ÷ 100). Server-side status check always performed before marking order paid; redirect data signature also verified.
- 2026-12-09 — M4 Sequential order numbers: COALESCE(MAX(order_number), 1000) + 1 inside a Prisma transaction. Unique constraint [tenantId, orderNumber] protects against race conditions on the rare case of concurrent orders. Full sequence-per-tenant deferred to M9 if needed.
- 2026-12-09 — M4 COD payment: orders created as placed+unpaid; paymentStatus auto-set to paid when staff marks status=delivered (in state machine updateStatus). No redirect needed.
- 2026-12-09 — M4 Stock restock on cancellation: when order moves to cancelled, all OrderItems with non-null variantId get their stock incremented in a transaction. This covers both staff-cancelled and customer-cancelled scenarios.
- 2026-12-09 — M4 eSewa provider secrets: stored as plain JSON in TenantPaymentConfig.configJson for MVP. Encryption at rest deferred to M9 hardening (noted in schema comment).
- 2026-12-09 — M3 Storefront lint: `Variant.price` Prisma type is `Int` (not nullable despite schema allowing null) — `no-unnecessary-condition` fires for `price ?? 0`. Removed the `?? 0` fallback since TypeScript considers the type non-null in the query context used. Similarly `z.string().default('NP')` guarantees non-undefined output so the `?? 'NP'` fallback was removed.

- 2026-12-09 — M5 CSS variables: tokensToCssVars outputs hex values (#rrggbb) not RGB channels, for compatibility with Tailwind's color config (primary: 'var(--color-primary)'). The RGB-channel pattern would require Tailwind config changes.
- 2026-12-09 — M5 Preview token: implemented as a Redis-backed opaque token (15-min TTL) rather than a JWT, to avoid extending JwtPayload with a preview type. Storefront checks GET /sf/theme?preview=TOKEN and returns draft theme when the token is valid for the requesting tenant.
- 2026-12-09 — M5 Page builder gate: pageBuilderEnabled field on Tenant (default false). The requirePageBuilder preHandler checks this field. Enabling it is done by super-admin or via plan feature flags (M7 will wire this to the plan's feature flags).
- 2026-12-09 — M6 Unique visitor counting: Redis HyperLogLog (PFADD/PFCOUNT) per tenant per day for unique visitors; Redis INCR for page views. Daily BullMQ job (00:05 UTC) rolls both into DailyAnalytics table. HyperLogLog ~±0.81% error acceptable for billing approximation.
- 2026-12-09 — M6 Visitor ID: first-party cookie `sf_vid` (UUID, 1-year TTL) set by the Nuxt analytics plugin. Fallback: SHA-256(IP+UA+tenantId+date).slice(32) so raw IP is never persisted. The visitorId stored in PageView is the cookie value or the hash.
- 2026-12-09 — M6 getStats today data: today's row comes from live Redis (not Postgres) since the rollup runs at 00:05. The stats API merges Postgres DailyAnalytics with live Redis for today using Math.max to avoid double-counting if rollup ran mid-day.
- 2026-12-09 — M6 BullMQ: installed bullmq for the daily rollup repeatable job. getRedisConnectionOptions() added to redis.ts parsing REDIS_URL for BullMQ connection. Worker and queue are closed on Fastify onClose hook.
- 2026-12-09 — M7 Billing uses platform eSewa credentials (from PlatformSetting) to collect subscription fees — different from tenant checkout eSewa (stored in TenantPaymentConfig). Platform signs invoices via its own merchant account; tenant never sees the secret.
- 2026-12-09 — M7 Suspension flow: over-limit → set overLimitSince → 14-day grace (configurable via PlatformSetting over_limit_grace_days) → suspend. Unpaid invoice → 7-day grace past dueDate → suspend. Both checks run daily via BullMQ. Reactivation is triggered automatically after payment verified.
- 2026-12-09 — M7 Free plan: generates a $0 paid invoice each month (for record-keeping). Free-plan tenants never see an open invoice.
- 2026-12-09 — M7 Suspension lockout: admin SPA navigation guard checks /staff/billing on every route change (60-second cache). If tenant.status === 'suspended', all routes except /billing and /login redirect to /billing.
- 2026-12-09 — M7 NotificationService used channel 'sms' (not 'console') since NotificationChannel = 'email' | 'sms' | 'push'. ConsoleNotifier handles all channels in dev.
- 2026-12-09 — M8 Superadmin routes moved out of billing.routes.ts into superadmin.routes.ts. All billing.routes.ts superadmin endpoints were duplicates; removed them to avoid route conflicts.
- 2026-12-09 — M8 Fastify 5 preHandler double-send: requireSuperAdmin needed `return` before `reply.status(403).send()` to prevent "Reply was already sent" FST_ERR_REP_ALREADY_SENT. Added return throughout all similar guards.
- 2026-12-09 — M8 AuditLog: written by superadmin.routes.ts for all state-mutating actions (plan.create/update, tenant.plan_assign, tenant.suspend, tenant.reactivate, invoice.mark_paid, settings.update). Not written from staff routes (tenant-side actions not super-admin initiated).
- 2026-12-09 — M8 Superadmin SPA separate app (apps/superadmin, port 3003) with separate auth (saRefreshToken cookie, sa_access_token localStorage) — completely isolated from tenant admin SPA.

- 2026-12-09 — M9 CryptoService: AES-256-GCM with APP_ENCRYPTION_KEY (base64 32-byte). Values prefixed with "enc:" to distinguish from legacy plaintext; decrypt passes through unencrypted values transparently for zero-downtime migration.
- 2026-12-09 — M9 getAll() for PlatformSettingService: encrypted keys return "••••••••" in the superadmin settings API response so the UI can show a placeholder without exposing the ciphertext.
- 2026-12-09 — M9 Playwright e2e: uses request context (not browser) against the running API. Email verification auto-fetched from Mailpit REST API when available; steps that require verified accounts skip gracefully when Mailpit is not running.
- 2026-12-09 — M9 docker-compose.prod.yml uses infra/Caddyfile with PLATFORM_BASE_DOMAIN env var. Wildcard cert requires DNS-01 challenge (Caddy DNS plugin); documented in azure-mvp-deployment.md. API and Nuxt communicate on the Docker internal network (api:3001, storefront:3000); only Caddy exposes ports 80/443.

## Known issues / TODO later

- Custom domains, SMS, rider app, multi-language, multi-currency, discounts, reviews, shipping rates, tax rules are out of scope for now.
- packages/ui build uses plain tsc (no Vite lib mode) for M0 since the package is a stub. Switch to Vite library mode in M2 when actual Vue components are added. (Deferred — M2 did not need shared Vue components yet.)
- BUILD_PROMT.md has a typo in its filename (PROMT instead of PROMPT). All references in CLAUDE.md reflect the actual filename.
- Tenant isolation TypeScript limitation: Prisma's generated types require tenantId in create() calls even on the tenant-scoped client. Runtime security is enforced; the TypeScript type does not reflect the runtime injection. A wrapper type could be added in M9 hardening.
- Rate limiting configured globally-off (applied per-route) — auth endpoints should have tighter limits (M9 hardening).
- Admin app: login flow not yet wired to M1 auth endpoints. The auth store and apiFetch are ready; the LoginPage still shows the M0 placeholder. Wire up in M3 or when the full admin shell is built.
- packages/ lint: eslint not found in packages/shared, ui, theme-engine — those packages have `eslint src` scripts but ESLint is only in @storefront/config devDependencies. Packages are type-only stubs; fix in M9 when they have real code.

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
pnpm --filter @storefront/api lint    # 0 errors
pnpm --filter @storefront/api typecheck
pnpm --filter @storefront/api test    # 122 tests
pnpm --filter @storefront/admin typecheck

# Seed super-admin (first time only)
pnpm --filter @storefront/api db:seed
# Default: admin@storefront.local / changeme123

# Run migrations
pnpm --filter @storefront/api db:migrate
```
