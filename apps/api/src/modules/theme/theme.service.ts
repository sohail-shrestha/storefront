import type { PrismaClient } from '@prisma/client'
import {
  themeTokensSchema,
  tokensToCssVars,
  type ThemeTokens,
  TEMPLATE_PRESETS,
  anySectionSchema,
  type AnySection,
} from '@storefront/theme-engine'
import { z } from 'zod'
import type { TenantScopedPrisma } from '../../lib/tenant-prisma.js'

const MAX_VERSIONS = 10

export interface PublishedTheme {
  templateId: string
  tokens: ThemeTokens
  cssVars: string
  pages: { slug: string; title: string; sections: AnySection[] }[]
}

export interface DraftTheme {
  templateId: string
  draftTokens: ThemeTokens
  publishedTokens: ThemeTokens
  versions: { id: string; templateId: string; publishedAt: string }[]
  pageBuilderEnabled: boolean
}

export class ThemeService {
  constructor(
    private readonly tenantId: string,
    private readonly db: TenantScopedPrisma,
    private readonly basePrisma: PrismaClient,
  ) {}

  // ---------------------------------------------------------------------------
  // Theme settings
  // ---------------------------------------------------------------------------

  async getPublishedTheme(): Promise<PublishedTheme> {
    const settings = await this.db.themeSettings.findFirst({})
    const publishedPages = await this.db.themePage.findMany({
      where: { isPublished: true },
      select: { slug: true, title: true, publishedSections: true },
    })

    const tokens = settings
      ? themeTokensSchema.parse(JSON.parse(settings.publishedTokens))
      : themeTokensSchema.parse({})

    const templateId = settings?.templateId ?? 'default'

    const pages = publishedPages.map((p) => ({
      slug: p.slug,
      title: p.title,
      sections: this.parseSections(p.publishedSections),
    }))

    return { templateId, tokens, cssVars: tokensToCssVars(tokens), pages }
  }

  async getDraftTheme(): Promise<DraftTheme> {
    const tenant = await this.basePrisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { pageBuilderEnabled: true },
    })

    const settings = await this.db.themeSettings.findFirst({
      include: { versions: { orderBy: { publishedAt: 'desc' }, take: MAX_VERSIONS } },
    })

    const draftTokens = settings
      ? themeTokensSchema.parse(JSON.parse(settings.draftTokens))
      : themeTokensSchema.parse({})
    const publishedTokens = settings
      ? themeTokensSchema.parse(JSON.parse(settings.publishedTokens))
      : themeTokensSchema.parse({})

    return {
      templateId: settings?.templateId ?? 'default',
      draftTokens,
      publishedTokens,
      versions: (settings?.versions ?? []).map((v) => ({
        id: v.id,
        templateId: v.templateId,
        publishedAt: v.publishedAt.toISOString(),
      })),
      pageBuilderEnabled: tenant?.pageBuilderEnabled ?? false,
    }
  }

  async saveDraftTokens(tokens: Record<string, unknown>, templateId: string): Promise<void> {
    const parsed = themeTokensSchema.parse(tokens)
    const existing = await this.db.themeSettings.findFirst({})
    if (existing) {
      await this.db.themeSettings.update({
        where: { id: existing.id },
        data: { draftTokens: JSON.stringify(parsed), templateId },
      })
    } else {
      await this.basePrisma.themeSettings.create({
        data: {
          tenantId: this.tenantId,
          templateId,
          draftTokens: JSON.stringify(parsed),
          publishedTokens: JSON.stringify(themeTokensSchema.parse({})),
        },
      })
    }
  }

  async publishTheme(): Promise<void> {
    const existing = await this.db.themeSettings.findFirst({})
    if (!existing) {
      // Nothing to publish — initialise defaults
      const defaultTokens = themeTokensSchema.parse({})
      await this.basePrisma.themeSettings.create({
        data: {
          tenantId: this.tenantId,
          templateId: 'default',
          draftTokens: JSON.stringify(defaultTokens),
          publishedTokens: JSON.stringify(defaultTokens),
        },
      })
      return
    }

    // Copy draft → published and snapshot the version
    await this.db.themeSettings.update({
      where: { id: existing.id },
      data: { publishedTokens: existing.draftTokens },
    })

    // Create version record
    await this.basePrisma.themeVersion.create({
      data: {
        tenantId: this.tenantId,
        themeId: existing.id,
        templateId: existing.templateId,
        tokens: existing.draftTokens,
      },
    })

    // Prune to keep only last MAX_VERSIONS
    const versions = await this.db.themeVersion.findMany({
      orderBy: { publishedAt: 'desc' },
      select: { id: true },
    })
    if (versions.length > MAX_VERSIONS) {
      const toDelete = versions.slice(MAX_VERSIONS).map((v) => v.id)
      await this.db.themeVersion.deleteMany({ where: { id: { in: toDelete } } })
    }
  }

  async restoreVersion(versionId: string): Promise<void> {
    const version = await this.db.themeVersion.findFirst({ where: { id: versionId } })
    if (!version) throw Object.assign(new Error('Version not found'), { statusCode: 404 })

    const settings = await this.db.themeSettings.findFirst({})
    if (!settings) throw Object.assign(new Error('Theme not initialised'), { statusCode: 404 })

    await this.db.themeSettings.update({
      where: { id: settings.id },
      data: { draftTokens: version.tokens, templateId: version.templateId },
    })
  }

  // ---------------------------------------------------------------------------
  // Pages
  // ---------------------------------------------------------------------------

  async listPages() {
    return this.db.themePage.findMany({
      select: { id: true, slug: true, title: true, isPublished: true, updatedAt: true },
      orderBy: { createdAt: 'asc' },
    })
  }

  async getPage(id: string) {
    const page = await this.db.themePage.findFirst({ where: { id } })
    if (!page) throw Object.assign(new Error('Page not found'), { statusCode: 404 })
    return {
      ...page,
      draftSections: this.parseSections(page.draftSections),
      publishedSections: this.parseSections(page.publishedSections),
    }
  }

  async createPage(slug: string, title: string, sections: unknown[]): Promise<{ id: string }> {
    const parsed = this.validateSections(sections)
    const page = await this.basePrisma.themePage.create({
      data: {
        tenantId: this.tenantId,
        slug,
        title,
        draftSections: JSON.stringify(parsed),
        publishedSections: '[]',
      },
    })
    return { id: page.id }
  }

  async updatePage(
    id: string,
    data: { title?: string | undefined; sections?: unknown[] | undefined },
  ): Promise<void> {
    const page = await this.db.themePage.findFirst({ where: { id } })
    if (!page) throw Object.assign(new Error('Page not found'), { statusCode: 404 })

    const updateData: { title?: string; draftSections?: string } = {}
    if (data.title !== undefined) updateData.title = data.title
    if (data.sections !== undefined) {
      updateData.draftSections = JSON.stringify(this.validateSections(data.sections))
    }

    await this.db.themePage.update({ where: { id }, data: updateData })
  }

  async deletePage(id: string): Promise<void> {
    const page = await this.db.themePage.findFirst({ where: { id } })
    if (!page) throw Object.assign(new Error('Page not found'), { statusCode: 404 })
    await this.db.themePage.delete({ where: { id } })
  }

  async publishPage(id: string): Promise<void> {
    const page = await this.db.themePage.findFirst({ where: { id } })
    if (!page) throw Object.assign(new Error('Page not found'), { statusCode: 404 })
    await this.db.themePage.update({
      where: { id },
      data: { publishedSections: page.draftSections, isPublished: true },
    })
  }

  async getPageBySlug(slug: string) {
    const page = await this.db.themePage.findFirst({ where: { slug, isPublished: true } })
    if (!page) throw Object.assign(new Error('Page not found'), { statusCode: 404 })
    return {
      slug: page.slug,
      title: page.title,
      sections: this.parseSections(page.publishedSections),
    }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private parseSections(raw: string): AnySection[] {
    try {
      const arr = z.array(z.unknown()).parse(JSON.parse(raw))
      return arr.flatMap((s) => {
        const result = anySectionSchema.safeParse(s)
        return result.success ? [result.data] : []
      })
    } catch {
      return []
    }
  }

  private validateSections(sections: unknown[]): AnySection[] {
    return sections.map((s) => {
      const result = anySectionSchema.safeParse(s)
      if (!result.success) throw Object.assign(new Error(result.error.message), { statusCode: 422 })
      return result.data
    })
  }

  /** Returns default sections for a given template (used when initialising a home page). */
  getTemplateSections(templateId: string): AnySection[] {
    return TEMPLATE_PRESETS[templateId] ?? TEMPLATE_PRESETS['default'] ?? []
  }
}
