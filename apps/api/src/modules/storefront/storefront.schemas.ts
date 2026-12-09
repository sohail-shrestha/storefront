import { z } from 'zod'

// ---- Catalog query ----

export const sfProductQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().optional(),
  categorySlug: z.string().optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'name_asc']).default('newest'),
  // Comma-separated list of attributeValue IDs to filter by
  attributeValueIds: z.string().optional(),
})

// ---- URL params ----

export const slugParamSchema = z.object({ slug: z.string().min(1) })
export const variantIdParamSchema = z.object({ variantId: z.string().min(1) })

// ---- Cart ----

export const addCartItemSchema = z.object({
  variantId: z.string().min(1),
  qty: z.number().int().min(1).max(100),
})

export const updateCartItemSchema = z.object({
  qty: z.number().int().min(0).max(100),
})

export const mergeCartSchema = z.object({
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        qty: z.number().int().min(1).max(100),
      }),
    )
    .max(50),
})
