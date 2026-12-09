import type { FastifyInstance } from 'fastify'
import { AttributeService, CategoryService, ProductService } from './catalog.service.js'
import {
  createAttributeSchema,
  updateAttributeSchema,
  createAttributeValueSchema,
  updateAttributeValueSchema,
  createCategorySchema,
  updateCategorySchema,
  createProductSchema,
  updateProductSchema,
  bulkStatusSchema,
  productListQuerySchema,
  setProductOptionsSchema,
  updateVariantSchema,
  adjustStockSchema,
  idParamSchema,
  attributeValueParamSchema,
  productVariantParamSchema,
} from './catalog.schemas.js'
import { requireAuth, requirePermissions } from '../../plugins/auth.plugin.js'

export async function catalogRoutes(server: FastifyInstance): Promise<void> {
  // ---- Attribute routes (/catalog/attributes) ----

  server.get(
    '/catalog/attributes',
    { preHandler: [requireAuth, requirePermissions('products:read')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      return new AttributeService(tenantPrisma).list()
    },
  )

  server.post(
    '/catalog/attributes',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const body = createAttributeSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return reply.status(201).send(await new AttributeService(tenantPrisma).create(body.data))
    },
  )

  server.patch(
    '/catalog/attributes/:id',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = idParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      const body = updateAttributeSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return new AttributeService(tenantPrisma).update(params.data.id, body.data)
    },
  )

  server.delete(
    '/catalog/attributes/:id',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = idParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      await new AttributeService(tenantPrisma).delete(params.data.id)
      return reply.status(204).send()
    },
  )

  // ---- Attribute values ----

  server.post(
    '/catalog/attributes/:id/values',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = idParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      const body = createAttributeValueSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return reply
        .status(201)
        .send(await new AttributeService(tenantPrisma).createValue(params.data.id, body.data))
    },
  )

  server.patch(
    '/catalog/attributes/:id/values/:valueId',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = attributeValueParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid params' })
      const body = updateAttributeValueSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return new AttributeService(tenantPrisma).updateValue(params.data.valueId, body.data)
    },
  )

  server.delete(
    '/catalog/attributes/:id/values/:valueId',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = attributeValueParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid params' })
      await new AttributeService(tenantPrisma).deleteValue(params.data.valueId)
      return reply.status(204).send()
    },
  )

  // ---- Category routes (/catalog/categories) ----

  server.get(
    '/catalog/categories',
    { preHandler: [requireAuth, requirePermissions('products:read')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      return new CategoryService(tenantPrisma).list()
    },
  )

  server.post(
    '/catalog/categories',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const body = createCategorySchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return reply.status(201).send(await new CategoryService(tenantPrisma).create(body.data))
    },
  )

  server.patch(
    '/catalog/categories/:id',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = idParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      const body = updateCategorySchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return new CategoryService(tenantPrisma).update(params.data.id, body.data)
    },
  )

  server.delete(
    '/catalog/categories/:id',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = idParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      await new CategoryService(tenantPrisma).delete(params.data.id)
      return reply.status(204).send()
    },
  )

  // ---- Product routes (/catalog/products) ----

  server.get(
    '/catalog/products',
    { preHandler: [requireAuth, requirePermissions('products:read')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const query = productListQuerySchema.safeParse(request.query)
      if (!query.success) return reply.status(400).send({ error: query.error.flatten() })
      return new ProductService(tenantPrisma, server.storage).list(query.data)
    },
  )

  server.get(
    '/catalog/products/:id',
    { preHandler: [requireAuth, requirePermissions('products:read')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = idParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      const product = await new ProductService(tenantPrisma, server.storage).getById(params.data.id)
      if (!product) return reply.status(404).send({ error: 'Product not found' })
      return product
    },
  )

  server.post(
    '/catalog/products',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const body = createProductSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return reply
        .status(201)
        .send(await new ProductService(tenantPrisma, server.storage).create(body.data))
    },
  )

  server.patch(
    '/catalog/products/:id',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = idParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      const body = updateProductSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return new ProductService(tenantPrisma, server.storage).update(params.data.id, body.data)
    },
  )

  server.delete(
    '/catalog/products/:id',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = idParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      await new ProductService(tenantPrisma, server.storage).delete(params.data.id)
      return reply.status(204).send()
    },
  )

  server.post(
    '/catalog/products/bulk-status',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const body = bulkStatusSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      const result = await new ProductService(tenantPrisma, server.storage).bulkUpdateStatus(
        body.data,
      )
      return { count: result.count }
    },
  )

  // ---- Product options + variant generation ----

  server.put(
    '/catalog/products/:id/options',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = idParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      const body = setProductOptionsSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return new ProductService(tenantPrisma, server.storage).setOptions(params.data.id, body.data)
    },
  )

  server.patch(
    '/catalog/products/:id/variants/:variantId',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = productVariantParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid params' })
      const body = updateVariantSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return new ProductService(tenantPrisma, server.storage).updateVariant(
        params.data.variantId,
        body.data,
      )
    },
  )

  server.post(
    '/catalog/stock/adjust',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const body = adjustStockSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: body.error.flatten() })
      return new ProductService(tenantPrisma, server.storage).adjustStock(body.data)
    },
  )

  // ---- Image upload routes (multipart) ----

  server.post(
    '/catalog/products/:id/images',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = idParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })

      const data = await request.file()
      if (!data) return reply.status(400).send({ error: 'No file uploaded' })
      const buffer = await data.toBuffer()

      const image = await new ProductService(tenantPrisma, server.storage).uploadProductImage(
        params.data.id,
        buffer,
        data.mimetype,
        data.fields['altText'] as string | undefined,
      )
      return reply.status(201).send({
        ...image,
        url: server.storage.getPublicUrl(image.storageKey),
      })
    },
  )

  server.delete(
    '/catalog/products/:id/images/:imageId',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      await new ProductService(tenantPrisma, server.storage).deleteProductImage(
        (request.params as Record<string, string>)['imageId']!,
      )
      return reply.status(204).send()
    },
  )

  server.post(
    '/catalog/products/:id/variants/:variantId/images',
    { preHandler: [requireAuth, requirePermissions('products:write')] },
    async (request, reply) => {
      const tenantPrisma = request.tenantPrisma
      if (!tenantPrisma) return reply.status(400).send({ error: 'Tenant not found' })
      const params = productVariantParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid params' })

      const data = await request.file()
      if (!data) return reply.status(400).send({ error: 'No file uploaded' })
      const buffer = await data.toBuffer()

      const image = await new ProductService(tenantPrisma, server.storage).uploadVariantImage(
        params.data.variantId,
        buffer,
        data.mimetype,
        data.fields['altText'] as string | undefined,
      )
      return reply.status(201).send({
        ...image,
        url: server.storage.getPublicUrl(image.storageKey),
      })
    },
  )
}
