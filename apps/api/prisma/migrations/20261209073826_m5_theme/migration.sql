-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "page_builder_enabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "theme_settings" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL DEFAULT 'default',
    "draft_tokens" TEXT NOT NULL DEFAULT '{}',
    "published_tokens" TEXT NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "theme_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "theme_versions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "theme_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "tokens" TEXT NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "theme_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "theme_pages" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "draft_sections" TEXT NOT NULL DEFAULT '[]',
    "published_sections" TEXT NOT NULL DEFAULT '[]',
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "theme_pages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "theme_settings_tenant_id_key" ON "theme_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "theme_versions_theme_id_idx" ON "theme_versions"("theme_id");

-- CreateIndex
CREATE INDEX "theme_versions_tenant_id_idx" ON "theme_versions"("tenant_id");

-- CreateIndex
CREATE INDEX "theme_pages_tenant_id_idx" ON "theme_pages"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "theme_pages_tenant_id_slug_key" ON "theme_pages"("tenant_id", "slug");

-- AddForeignKey
ALTER TABLE "theme_settings" ADD CONSTRAINT "theme_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "theme_versions" ADD CONSTRAINT "theme_versions_theme_id_fkey" FOREIGN KEY ("theme_id") REFERENCES "theme_settings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "theme_pages" ADD CONSTRAINT "theme_pages_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
