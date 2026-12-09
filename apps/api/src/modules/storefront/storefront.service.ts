import type { TenantScopedPrisma } from '../../lib/tenant-prisma.js'
import type { StorageService } from '../../services/storage/index.js'
import type { Redis } from '../../lib/redis.js'
import type { z } from 'zod'
import type {
  sfProductQuerySchema,
  addCartItemSchema,
  mergeCartSchema,
} from './storefront.schemas.js'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface StorefrontCartItem {
  variantId: string
  productId: string
  productSlug: string
  productName: string
  variantLabel: string
  imageUrl: string | null
  price: number
  currency: string
  qty: number
  stockQty: number
}

function cartKey(tenantId: string, customerId: string): string {
  return `cart:${tenantId}:${customerId}`
}

const CART_TTL_SECONDS = 60 * 60 * 24 * 30 // 30 days

// ---------------------------------------------------------------------------
// StorefrontService
// ---------------------------------------------------------------------------

export class StorefrontService {
  constructor(
    private tenantId: string,
    private db: TenantScopedPrisma,
    private storage: StorageService,
    private redis: Redis,
  ) {}

  // ---- Catalog reads --------------------------------------------------- //

  async getCategories() {
    return this.db.category.findMany({
      where: { isActive: true, parentId: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        children: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
      },
    })
  }

  async getProducts(query: z.infer<typeof sfProductQuerySchema>) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: Record<string, any> = { status: 'active' }

    if (query.q) {
      where['OR'] = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { tags: { has: query.q } },
      ]
    }

    if (query.categorySlug) {
      const cat = await this.db.category.findFirst({ where: { slug: query.categorySlug } })
      if (cat) {
        where['categoryId'] = cat.id
      } else {
        return { items: [], total: 0, page: query.page, limit: query.limit, totalPages: 0 }
      }
    }

    if (query.minPrice !== undefined) {
      where['basePrice'] = { ...(where['basePrice'] ?? {}), gte: query.minPrice }
    }
    if (query.maxPrice !== undefined) {
      where['basePrice'] = { ...(where['basePrice'] ?? {}), lte: query.maxPrice }
    }

    if (query.attributeValueIds) {
      const ids = query.attributeValueIds.split(',').filter(Boolean)
      if (ids.length > 0) {
        where['variants'] = {
          some: {
            isActive: true,
            options: { some: { attributeValueId: { in: ids } } },
          },
        }
      }
    }

    const orderBy = {
      newest: { createdAt: 'desc' as const },
      price_asc: { basePrice: 'asc' as const },
      price_desc: { basePrice: 'desc' as const },
      name_asc: { name: 'asc' as const },
    }[query.sort]

    const [items, total] = await Promise.all([
      this.db.product.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
          variants: {
            where: { isActive: true },
            orderBy: { price: 'asc' },
            take: 1,
            select: { price: true, currency: true, stockQty: true },
          },
        },
      }),
      this.db.product.count({ where }),
    ])

    return {
      items: items.map((p) => ({
        ...p,
        images: p.images.map((img) => ({
          ...img,
          url: this.storage.getPublicUrl(img.storageKey),
        })),
      })),
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    }
  }

  async getProductBySlug(slug: string) {
    const product = await this.db.product.findFirst({
      where: { slug, status: 'active' },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        options: {
          orderBy: { sortOrder: 'asc' },
          include: {
            attribute: {
              include: { values: { orderBy: { sortOrder: 'asc' } } },
            },
          },
        },
        variants: {
          orderBy: { createdAt: 'asc' },
          include: {
            images: { orderBy: { sortOrder: 'asc' } },
            options: {
              include: {
                attributeValue: {
                  select: { id: true, value: true, colorHex: true, attributeId: true },
                },
              },
            },
          },
        },
      },
    })

    if (!product) return null

    return {
      ...product,
      images: product.images.map((img) => ({
        ...img,
        url: this.storage.getPublicUrl(img.storageKey),
      })),
      variants: product.variants.map((v) => ({
        ...v,
        images: v.images.map((img) => ({
          ...img,
          url: this.storage.getPublicUrl(img.storageKey),
        })),
      })),
    }
  }

  // ---- Cart (Redis-backed, customer only) -------------------------------- //

  async getCart(customerId: string): Promise<StorefrontCartItem[]> {
    const raw = await this.redis.get(cartKey(this.tenantId, customerId))
    if (!raw) return []
    try {
      return JSON.parse(raw) as StorefrontCartItem[]
    } catch {
      return []
    }
  }

  async addCartItem(
    customerId: string,
    item: z.infer<typeof addCartItemSchema>,
  ): Promise<StorefrontCartItem[]> {
    const variant = await this.db.variant.findFirst({
      where: { id: item.variantId, isActive: true },
      include: {
        product: { select: { id: true, slug: true, name: true } },
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        options: {
          include: { attributeValue: { select: { value: true } } },
        },
      },
    })
    if (!variant) throw Object.assign(new Error('Variant not found'), { statusCode: 404 })

    const variantLabel = variant.options.map((o) => o.attributeValue.value).join(' / ') || 'Default'
    const imageUrl = variant.images[0]
      ? this.storage.getPublicUrl(variant.images[0]!.storageKey)
      : null

    const cart = await this.getCart(customerId)
    const existing = cart.find((i) => i.variantId === item.variantId)

    if (existing) {
      existing.qty = Math.min(existing.qty + item.qty, variant.stockQty)
    } else {
      cart.push({
        variantId: variant.id,
        productId: variant.product.id,
        productSlug: variant.product.slug,
        productName: variant.product.name,
        variantLabel,
        imageUrl,
        price: variant.price ?? 0,
        currency: variant.currency,
        qty: Math.min(item.qty, variant.stockQty),
        stockQty: variant.stockQty,
      })
    }

    await this.redis.set(
      cartKey(this.tenantId, customerId),
      JSON.stringify(cart),
      'EX',
      CART_TTL_SECONDS,
    )
    return cart
  }

  async removeCartItem(customerId: string, variantId: string): Promise<StorefrontCartItem[]> {
    const cart = await this.getCart(customerId)
    const updated = cart.filter((i) => i.variantId !== variantId)
    await this.redis.set(
      cartKey(this.tenantId, customerId),
      JSON.stringify(updated),
      'EX',
      CART_TTL_SECONDS,
    )
    return updated
  }

  async mergeCart(
    customerId: string,
    guestItems: z.infer<typeof mergeCartSchema>['items'],
  ): Promise<StorefrontCartItem[]> {
    const existing = await this.getCart(customerId)
    const existingMap = new Map(existing.map((i) => [i.variantId, i]))

    for (const guestItem of guestItems) {
      if (existingMap.has(guestItem.variantId)) {
        const item = existingMap.get(guestItem.variantId)!
        item.qty = Math.min(item.qty + guestItem.qty, item.stockQty)
      } else {
        const variant = await this.db.variant.findFirst({
          where: { id: guestItem.variantId, isActive: true },
          include: {
            product: { select: { id: true, slug: true, name: true } },
            images: { orderBy: { sortOrder: 'asc' }, take: 1 },
            options: { include: { attributeValue: { select: { value: true } } } },
          },
        })
        if (!variant) continue

        const variantLabel =
          variant.options.map((o) => o.attributeValue.value).join(' / ') || 'Default'
        const imageUrl = variant.images[0]
          ? this.storage.getPublicUrl(variant.images[0]!.storageKey)
          : null

        existingMap.set(guestItem.variantId, {
          variantId: variant.id,
          productId: variant.product.id,
          productSlug: variant.product.slug,
          productName: variant.product.name,
          variantLabel,
          imageUrl,
          price: variant.price ?? 0,
          currency: variant.currency,
          qty: Math.min(guestItem.qty, variant.stockQty),
          stockQty: variant.stockQty,
        })
      }
    }

    const merged = Array.from(existingMap.values())
    await this.redis.set(
      cartKey(this.tenantId, customerId),
      JSON.stringify(merged),
      'EX',
      CART_TTL_SECONDS,
    )
    return merged
  }
}
