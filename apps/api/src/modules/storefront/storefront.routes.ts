import type { FastifyInstance, FastifyRequest } from 'fastify'
import { StorefrontService } from './storefront.service.js'
import {
  sfProductQuerySchema,
  slugParamSchema,
  variantIdParamSchema,
  addCartItemSchema,
  mergeCartSchema,
} from './storefront.schemas.js'
import { requireAuth } from '../../plugins/auth.plugin.js'

export async function storefrontRoutes(server: FastifyInstance): Promise<void> {
  // Helper — builds a StorefrontService for the current request.
  // All routes that use this will 400 if no tenant context is present.
  function svc(request: FastifyRequest) {
    if (!request.tenant || !request.tenantPrisma) {
      throw Object.assign(new Error('Tenant not found'), { statusCode: 400 })
    }
    return new StorefrontService(
      request.tenant.id,
      request.tenantPrisma,
      server.storage,
      server.redis,
    )
  }

  // ---- Tenant info -------------------------------------------------------

  /**
   * GET /sf/tenant
   * Returns the resolved tenant for the current request. Called by the Nuxt
   * server middleware to verify the store exists and get its metadata.
   */
  server.get('/sf/tenant', async (request, reply) => {
    const tenant = request.tenant
    if (!tenant) return reply.status(404).send({ error: 'Tenant not found' })
    return tenant
  })

  // ---- Categories --------------------------------------------------------

  /**
   * GET /sf/categories
   * Returns the active category tree (top-level categories with their children).
   */
  server.get('/sf/categories', async (request, _reply) => {
    const service = svc(request)
    return service.getCategories()
  })

  // ---- Products ----------------------------------------------------------

  /**
   * GET /sf/products
   * Paginated list of active products with optional filters:
   *   q, categorySlug, minPrice, maxPrice, sort, attributeValueIds (comma-sep)
   */
  server.get('/sf/products', async (request, reply) => {
    const query = sfProductQuerySchema.safeParse(request.query)
    if (!query.success) return reply.status(400).send({ error: query.error.flatten() })
    return svc(request).getProducts(query.data)
  })

  /**
   * GET /sf/products/:slug
   * Full product detail including variants, options, and images.
   */
  server.get('/sf/products/:slug', async (request, reply) => {
    const params = slugParamSchema.safeParse(request.params)
    if (!params.success) return reply.status(400).send({ error: 'Invalid slug' })

    const product = await svc(request).getProductBySlug(params.data.slug)
    if (!product) return reply.status(404).send({ error: 'Product not found' })
    return product
  })

  /**
   * GET /sf/search?q=...
   * Convenience alias — delegates to product list with text search.
   */
  server.get('/sf/search', async (request, reply) => {
    const query = sfProductQuerySchema.safeParse(request.query)
    if (!query.success) return reply.status(400).send({ error: query.error.flatten() })
    return svc(request).getProducts(query.data)
  })

  // ---- Cart (requires customer auth) -------------------------------------

  /**
   * GET /sf/cart
   * Returns the authenticated customer's server-side cart (Redis-backed).
   */
  server.get('/sf/cart', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })
    return svc(request).getCart(user.sub)
  })

  /**
   * POST /sf/cart/items
   * Adds an item to the customer's cart (or increments qty if already present).
   */
  server.post('/sf/cart/items', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })

    const body = addCartItemSchema.safeParse(request.body)
    if (!body.success) return reply.status(400).send({ error: body.error.flatten() })

    const cart = await svc(request).addCartItem(user.sub, body.data)
    return reply.status(200).send(cart)
  })

  /**
   * DELETE /sf/cart/items/:variantId
   * Removes an item from the customer's cart.
   */
  server.delete(
    '/sf/cart/items/:variantId',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const user = request.jwtUser!
      if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })

      const params = variantIdParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid variantId' })

      const cart = await svc(request).removeCartItem(user.sub, params.data.variantId)
      return reply.status(200).send(cart)
    },
  )

  /**
   * POST /sf/cart/merge
   * Merges a guest (cookie) cart into the customer's server-side cart.
   * Called immediately after customer login.
   */
  server.post('/sf/cart/merge', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })

    const body = mergeCartSchema.safeParse(request.body)
    if (!body.success) return reply.status(400).send({ error: body.error.flatten() })

    const cart = await svc(request).mergeCart(user.sub, body.data.items)
    return reply.status(200).send(cart)
  })
}
