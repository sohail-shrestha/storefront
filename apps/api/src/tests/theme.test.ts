/**
 * M5 — Theme and page builder tests
 *
 * Tests:
 *   - tokensToCssVars: correct hex output format
 *   - Section schemas: valid + invalid data
 *   - Template presets
 *   - ThemeService: draft save, publish, preview token, version history
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import {
  themeTokensSchema,
  tokensToCssVars,
  anySectionSchema,
  heroSectionSchema,
  TEMPLATE_PRESETS,
  type ThemeTokens,
} from '@storefront/theme-engine'
import { getPrismaClient } from '../lib/prisma.js'
import { createTenantScopedPrisma } from '../lib/tenant-prisma.js'
import { ThemeService } from '../modules/theme/theme.service.js'

const prisma = getPrismaClient()

// ---------------------------------------------------------------------------
// tokensToCssVars — pure function tests (no DB)
// ---------------------------------------------------------------------------

describe('tokensToCssVars', () => {
  const defaults = themeTokensSchema.parse({}) as ThemeTokens

  it('outputs hex color variables', () => {
    const css = tokensToCssVars(defaults)
    expect(css).toContain('--color-primary: #1a73e8;')
    expect(css).toContain('--color-background: #ffffff;')
    expect(css).toContain('--color-text: #111827;')
  })

  it('includes font and radius variables', () => {
    const css = tokensToCssVars(defaults)
    expect(css).toContain('--font-sans:')
    expect(css).toContain('Inter')
    expect(css).toContain('--radius-button:')
  })

  it('reflects custom colors', () => {
    const tokens = themeTokensSchema.parse({ colorPrimary: '#ff0000' }) as ThemeTokens
    const css = tokensToCssVars(tokens)
    expect(css).toContain('--color-primary: #ff0000;')
  })

  it('rejects invalid hex in schema', () => {
    const result = themeTokensSchema.safeParse({ colorPrimary: 'not-a-hex' })
    expect(result.success).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Section schemas — pure function tests (no DB)
// ---------------------------------------------------------------------------

describe('anySectionSchema', () => {
  it('parses a valid hero section', () => {
    const result = anySectionSchema.safeParse({
      type: 'hero',
      id: 'hero-1',
      heading: 'Welcome',
    })
    expect(result.success).toBe(true)
  })

  it('rejects unknown section type', () => {
    const result = anySectionSchema.safeParse({ type: 'unknown', id: 'x' })
    expect(result.success).toBe(false)
  })

  it('parses featured_products section with defaults', () => {
    const result = anySectionSchema.safeParse({ type: 'featured_products', id: 'fp-1' })
    expect(result.success).toBe(true)
    if (result.success && result.data.type === 'featured_products') {
      expect(result.data.limit).toBe(4)
    }
  })

  it('rejects newsletter section missing id', () => {
    // id is required (no default)
    const result = anySectionSchema.safeParse({ type: 'newsletter' })
    expect(result.success).toBe(false)
  })

  it('parses testimonials with nested item defaults', () => {
    const result = anySectionSchema.safeParse({ type: 'testimonials', id: 'tst-1' })
    expect(result.success).toBe(true)
    if (result.success && result.data.type === 'testimonials') {
      expect(result.data.items).toEqual([])
    }
  })
})

describe('heroSectionSchema', () => {
  it('provides defaults for all optional fields', () => {
    const hero = heroSectionSchema.parse({ type: 'hero', id: 'h' })
    expect(hero.heading).toBe('Welcome to our store')
    expect(hero.layout).toBe('centered')
    expect(hero.overlay).toBe(true)
    expect(hero.imageKey).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// Template presets
// ---------------------------------------------------------------------------

describe('TEMPLATE_PRESETS', () => {
  it('has sections for all 3 templates', () => {
    expect(TEMPLATE_PRESETS['default']!.length).toBeGreaterThan(0)
    expect(TEMPLATE_PRESETS['boutique']!.length).toBeGreaterThan(0)
    expect(TEMPLATE_PRESETS['bold']!.length).toBeGreaterThan(0)
  })

  it('default template starts with a hero section', () => {
    expect(TEMPLATE_PRESETS['default']![0]!.type).toBe('hero')
  })

  it('bold template starts with a banner section', () => {
    expect(TEMPLATE_PRESETS['bold']![0]!.type).toBe('banner')
  })

  it('boutique template starts with a hero section', () => {
    expect(TEMPLATE_PRESETS['boutique']![0]!.type).toBe('hero')
  })
})

// ---------------------------------------------------------------------------
// ThemeService integration — draft / publish cycle
// ---------------------------------------------------------------------------

let tenantId: string

beforeAll(async () => {
  const ts = Date.now()
  const tenant = await prisma.tenant.create({
    data: { slug: `theme-test-${ts}`, name: 'Theme Test Store' },
  })
  tenantId = tenant.id
})

afterAll(async () => {
  if (tenantId) await prisma.tenant.delete({ where: { id: tenantId } })
  await prisma.$disconnect()
})

describe('ThemeService — draft/publish cycle', () => {
  it('getDraftTheme returns defaults when no settings exist', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)
    const draft = await svc.getDraftTheme()
    expect(draft.templateId).toBe('default')
    expect(draft.draftTokens.colorPrimary).toBe('#1a73e8')
    expect(draft.versions).toEqual([])
  })

  it('saveDraftTokens creates ThemeSettings on first save', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)
    await svc.saveDraftTokens({ colorPrimary: '#123456' }, 'boutique')

    const draft = await svc.getDraftTheme()
    expect(draft.templateId).toBe('boutique')
    expect(draft.draftTokens.colorPrimary).toBe('#123456')
  })

  it('getPublishedTheme returns empty tokens before first publish', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)
    const published = await svc.getPublishedTheme()
    // publishedTokens is '{}' — parses to defaults
    expect(published.tokens.colorPrimary).toBe('#1a73e8')
  })

  it('publishTheme copies draft → published and creates a version', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)
    await svc.publishTheme()

    const published = await svc.getPublishedTheme()
    expect(published.tokens.colorPrimary).toBe('#123456')
    expect(published.cssVars).toContain('--color-primary: #123456;')

    const draft = await svc.getDraftTheme()
    expect(draft.versions.length).toBe(1)
  })

  it('restoreVersion reverts draft to a previous version', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)

    // Save a new draft and publish to create a second version
    await svc.saveDraftTokens({ colorPrimary: '#abcdef' }, 'bold')
    await svc.publishTheme()

    const draft1 = await svc.getDraftTheme()
    expect(draft1.versions.length).toBe(2)

    // Restore the older version
    const oldVersionId = draft1.versions[1]!.id
    await svc.restoreVersion(oldVersionId)

    const draft2 = await svc.getDraftTheme()
    expect(draft2.draftTokens.colorPrimary).toBe('#123456')
  })

  it('restoreVersion throws 404 for unknown versionId', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)
    await expect(svc.restoreVersion('nonexistent-id')).rejects.toMatchObject({
      statusCode: 404,
    })
  })
})

describe('ThemeService — pages', () => {
  let pageId: string

  it('listPages returns empty array initially', async () => {
    // Use a fresh tenant for pages tests
    const ts = Date.now()
    const tenant2 = await prisma.tenant.create({
      data: { slug: `theme-pages-test-${ts}`, name: 'Pages Test' },
    })

    const db = createTenantScopedPrisma(prisma, tenant2.id)
    const svc = new ThemeService(tenant2.id, db, prisma)
    const pages = await svc.listPages()
    expect(pages).toEqual([])

    // Clean up
    await prisma.tenant.delete({ where: { id: tenant2.id } })
  })

  it('createPage creates a page with draft sections', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)
    const result = await svc.createPage('about', 'About Us', [])
    expect(typeof result.id).toBe('string')
    pageId = result.id
  })

  it('getPage returns draft sections', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)
    const page = await svc.getPage(pageId)
    expect(page.slug).toBe('about')
    expect(page.title).toBe('About Us')
    expect(page.draftSections).toEqual([])
    expect(page.isPublished).toBe(false)
  })

  it('publishPage marks page as published', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)
    await svc.publishPage(pageId)

    const page = await svc.getPage(pageId)
    expect(page.isPublished).toBe(true)
  })

  it('getPageBySlug returns published page', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)
    const page = await svc.getPageBySlug('about')
    expect(page.slug).toBe('about')
  })

  it('deletePage removes the page', async () => {
    const db = createTenantScopedPrisma(prisma, tenantId)
    const svc = new ThemeService(tenantId, db, prisma)
    await svc.deletePage(pageId)
    await expect(svc.getPage(pageId)).rejects.toMatchObject({ statusCode: 404 })
  })
})
