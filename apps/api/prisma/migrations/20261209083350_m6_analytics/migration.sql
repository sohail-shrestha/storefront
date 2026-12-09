-- CreateTable
CREATE TABLE "page_views" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "visitor_id" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "referrer" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_views_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_analytics" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "unique_visitors" INTEGER NOT NULL DEFAULT 0,
    "page_views" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "daily_analytics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_periods" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "period_start" TIMESTAMPTZ NOT NULL,
    "period_end" TIMESTAMPTZ NOT NULL,
    "unique_visitors" INTEGER NOT NULL DEFAULT 0,
    "page_views" INTEGER NOT NULL DEFAULT 0,
    "sales_total" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usage_periods_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "page_views_tenant_id_created_at_idx" ON "page_views"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "page_views_tenant_id_path_created_at_idx" ON "page_views"("tenant_id", "path", "created_at");

-- CreateIndex
CREATE INDEX "daily_analytics_tenant_id_date_idx" ON "daily_analytics"("tenant_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "daily_analytics_tenant_id_date_key" ON "daily_analytics"("tenant_id", "date");

-- CreateIndex
CREATE INDEX "usage_periods_tenant_id_idx" ON "usage_periods"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "usage_periods_tenant_id_period_start_key" ON "usage_periods"("tenant_id", "period_start");

-- AddForeignKey
ALTER TABLE "page_views" ADD CONSTRAINT "page_views_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_analytics" ADD CONSTRAINT "daily_analytics_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usage_periods" ADD CONSTRAINT "usage_periods_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
