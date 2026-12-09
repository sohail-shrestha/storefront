import { z } from 'zod'

// ---------------------------------------------------------------------------
// Attributes
// ---------------------------------------------------------------------------

export const createAttributeSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(['text', 'color', 'number']).default('text'),
})

export const updateAttributeSchema = createAttributeSchema.partial()

export const createAttributeValueSchema = z.object({
  value: z.string().min(1).max(100),
  colorHex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
  sortOrder: z.number().int().default(0),
})

export const updateAttributeValueSchema = createAttributeValueSchema.partial()

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export const createCategorySchema = z.object({
  name: z.string().min(1).max(200),
  slug: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9-]+$/),
  description: z.string().optional(),
  parentId: z.string().uuid().optional(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
})

export const updateCategorySchema = createCategorySchema.partial()

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export const createProductSchema = z.object({
  name: z.string().min(1).max(300),
  slug: z
    .string()
    .min(1)
    .max(300)
    .regex(/^[a-z0-9-]+$/),
  description: z.string().optional(),
  categoryId: z.string().uuid().optional(),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  basePrice: z.number().int().min(0),
  currency: z.string().default('NPR'),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(320).optional(),
  seoKeywords: z.string().max(500).optional(),
  tags: z.array(z.string()).default([]),
})

export const updateProductSchema = createProductSchema.partial()

export const bulkStatusSchema = z.object({
  ids: z.array(z.string().uuid()).min(1),
  status: z.enum(['draft', 'active', 'archived']),
})

export const productListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['draft', 'active', 'archived']).optional(),
  categoryId: z.string().uuid().optional(),
  search: z.string().optional(),
})

// ---------------------------------------------------------------------------
// Product options + variants
// ---------------------------------------------------------------------------

export const setProductOptionsSchema = z.object({
  /** Ordered list of attribute IDs the product uses. Setting this triggers variant generation. */
  attributeIds: z.array(z.string().uuid()),
})

export const updateVariantSchema = z.object({
  sku: z.string().min(1).max(100).optional(),
  price: z.number().int().min(0).nullable().optional(),
  compareAtPrice: z.number().int().min(0).nullable().optional(),
  stockQty: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
})

export const adjustStockSchema = z.object({
  variantId: z.string().uuid(),
  delta: z.number().int(), // positive = restock, negative = decrement
})

// ---------------------------------------------------------------------------
// URL params
// ---------------------------------------------------------------------------

export const idParamSchema = z.object({ id: z.string().uuid() })
export const attributeValueParamSchema = z.object({
  id: z.string().uuid(),
  valueId: z.string().uuid(),
})
export const productVariantParamSchema = z.object({
  id: z.string().uuid(),
  variantId: z.string().uuid(),
})
