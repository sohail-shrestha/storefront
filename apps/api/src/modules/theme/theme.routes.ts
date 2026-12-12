import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { themeTokensSchema, tokensToCssVars } from '@storefront/theme-engine'
import { ThemeService } from './theme.service.js'
import { requireAuth, requirePermissions } from '../../plugins/auth.plugin.js'
import { generateToken } from '../../lib/crypto.js'

const PREVIEW_TOKEN_TTL = 15 * 60 // 15 minutes in seconds

// ---------------------------------------------------------------------------
// Zod schemas
// ---------------------------------------------------------------------------

const saveTokensBody = z.object({
  templateId: z.string().min(1).max(50).default('default'),
  tokens: themeTokensSchema.partial(),
})

const createPageBody = z.object({
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/),
  title: z.string().min(1).max(200),
  sections: z.array(z.unknown()).default([]),
})

const updatePageBody = z.object({
  title: z.string().min(1).max(200).optional(),
  sections: z.array(z.unknown()).optional(),
})

// ---------------------------------------------------------------------------
// Route plugin
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/require-await
export async function themeRoutes(server: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------------------
  // Public storefront — returns published theme + pages
  // -------------------------------------------------------------------------

  server.get('/sf/theme', async (request, reply) => {
    if (!request.tenant || !request.tenantPrisma) {
      return reply.code(404).send({ error: 'Tenant not found' })
    }
    const svc = new ThemeService(request.tenant.id, request.tenantPrisma, server.prisma)

    // If a valid preview token is supplied, return the draft theme instead
    const query = request.query as Record<string, string>
    const previewToken = query['preview']
    if (previewToken) {
      const storedTenantId = await server.redis.get(`preview:${previewToken}`)
      if (storedTenantId === request.tenant.id) {
        const draft = await svc.getDraftTheme()
        const VALID_TEMPLATES = ['default', 'boutique', 'bold']
        const templateOverride = query['template']
        const templateId =
          templateOverride && VALID_TEMPLATES.includes(templateOverride)
            ? templateOverride
            : draft.templateId
        return {
          templateId,
          tokens: draft.draftTokens,
          cssVars: tokensToCssVars(draft.draftTokens),
          pages: [],
          isDraft: true,
        }
      }
    }

    return svc.getPublishedTheme()
  })

  server.get('/sf/pages/:slug', async (request, reply) => {
    if (!request.tenant || !request.tenantPrisma) {
      return reply.code(404).send({ error: 'Tenant not found' })
    }
    const params = request.params as { slug: string }
    const svc = new ThemeService(request.tenant.id, request.tenantPrisma, server.prisma)
    return svc.getPageBySlug(params.slug)
  })

  // -------------------------------------------------------------------------
  // Staff — theme settings
  // -------------------------------------------------------------------------

  server.get(
    '/staff/theme',
    { preHandler: [requireAuth, requirePermissions('theme:read')] },
    async (request, reply) => {
      if (!request.tenant || !request.tenantPrisma) {
        return reply.code(400).send({ error: 'Tenant context required' })
      }
      const svc = new ThemeService(request.tenant.id, request.tenantPrisma, server.prisma)
      return svc.getDraftTheme()
    },
  )

  server.put(
    '/staff/theme',
    { preHandler: [requireAuth, requirePermissions('theme:publish')] },
    async (request, reply) => {
      if (!request.tenant || !request.tenantPrisma) {
        return reply.code(400).send({ error: 'Tenant context required' })
      }
      const body = saveTokensBody.parse(request.body)
      const svc = new ThemeService(request.tenant.id, request.tenantPrisma, server.prisma)
      await svc.saveDraftTokens(body.tokens, body.templateId)
      return reply.code(204).send()
    },
  )

  server.post(
    '/staff/theme/publish',
    { preHandler: [requireAuth, requirePermissions('theme:publish')] },
    async (request, reply) => {
      if (!request.tenant || !request.tenantPrisma) {
        return reply.code(400).send({ error: 'Tenant context required' })
      }
      const svc = new ThemeService(request.tenant.id, request.tenantPrisma, server.prisma)
      await svc.publishTheme()
      return reply.code(204).send()
    },
  )

  server.post(
    '/staff/theme/restore/:versionId',
    { preHandler: [requireAuth, requirePermissions('theme:publish')] },
    async (request, reply) => {
      if (!request.tenant || !request.tenantPrisma) {
        return reply.code(400).send({ error: 'Tenant context required' })
      }
      const params = request.params as { versionId: string }
      const svc = new ThemeService(request.tenant.id, request.tenantPrisma, server.prisma)
      await svc.restoreVersion(params.versionId)
      return reply.code(204).send()
    },
  )

  /**
   * Returns a short-lived (15 min) preview token stored in Redis.
   * The storefront checks for ?preview=TOKEN and loads draft theme when valid.
   */
  server.get(
    '/staff/theme/preview-token',
    { preHandler: [requireAuth, requirePermissions('theme:read')] },
    async (request, reply) => {
      if (!request.tenant || !request.tenantPrisma) {
        return reply.code(400).send({ error: 'Tenant context required' })
      }
      const token = generateToken(32)
      await server.redis.set(`preview:${token}`, request.tenant.id, 'EX', PREVIEW_TOKEN_TTL)
      return { previewToken: token }
    },
  )

  // -------------------------------------------------------------------------
  // Staff — pages (gated by pageBuilderEnabled feature flag)
  // -------------------------------------------------------------------------

  async function requirePageBuilder(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    if (!request.tenant) {
      return reply.code(400).send({ error: 'Tenant context required' })
    }
    const tenant = await server.prisma.tenant.findUnique({
      where: { id: request.tenant.id },
      select: { pageBuilderEnabled: true },
    })
    if (!tenant?.pageBuilderEnabled) {
      return reply
        .code(403)
        .send({ error: 'Page builder not available on your plan. Upgrade to access this feature.' })
    }
  }

  server.get(
    '/staff/pages',
    { preHandler: [requireAuth, requirePermissions('theme:read'), requirePageBuilder] },
    async (request, reply) => {
      if (!request.tenantPrisma) return reply.code(400).send({ error: 'Tenant context required' })
      const svc = new ThemeService(request.tenant!.id, request.tenantPrisma, server.prisma)
      return svc.listPages()
    },
  )

  server.post(
    '/staff/pages',
    { preHandler: [requireAuth, requirePermissions('theme:publish'), requirePageBuilder] },
    async (request, reply) => {
      if (!request.tenantPrisma) return reply.code(400).send({ error: 'Tenant context required' })
      const body = createPageBody.parse(request.body)
      const svc = new ThemeService(request.tenant!.id, request.tenantPrisma, server.prisma)
      const result = await svc.createPage(body.slug, body.title, body.sections)
      return reply.code(201).send(result)
    },
  )

  server.get(
    '/staff/pages/:id',
    { preHandler: [requireAuth, requirePermissions('theme:read'), requirePageBuilder] },
    async (request, reply) => {
      if (!request.tenantPrisma) return reply.code(400).send({ error: 'Tenant context required' })
      const params = request.params as { id: string }
      const svc = new ThemeService(request.tenant!.id, request.tenantPrisma, server.prisma)
      return svc.getPage(params.id)
    },
  )

  server.put(
    '/staff/pages/:id',
    { preHandler: [requireAuth, requirePermissions('theme:publish'), requirePageBuilder] },
    async (request, reply) => {
      if (!request.tenantPrisma) return reply.code(400).send({ error: 'Tenant context required' })
      const params = request.params as { id: string }
      const body = updatePageBody.parse(request.body)
      const svc = new ThemeService(request.tenant!.id, request.tenantPrisma, server.prisma)
      await svc.updatePage(params.id, body)
      return reply.code(204).send()
    },
  )

  server.delete(
    '/staff/pages/:id',
    { preHandler: [requireAuth, requirePermissions('theme:publish'), requirePageBuilder] },
    async (request, reply) => {
      if (!request.tenantPrisma) return reply.code(400).send({ error: 'Tenant context required' })
      const params = request.params as { id: string }
      const svc = new ThemeService(request.tenant!.id, request.tenantPrisma, server.prisma)
      await svc.deletePage(params.id)
      return reply.code(204).send()
    },
  )

  server.post(
    '/staff/pages/:id/publish',
    { preHandler: [requireAuth, requirePermissions('theme:publish'), requirePageBuilder] },
    async (request, reply) => {
      if (!request.tenantPrisma) return reply.code(400).send({ error: 'Tenant context required' })
      const params = request.params as { id: string }
      const svc = new ThemeService(request.tenant!.id, request.tenantPrisma, server.prisma)
      await svc.publishPage(params.id)
      return reply.code(204).send()
    },
  )
}
