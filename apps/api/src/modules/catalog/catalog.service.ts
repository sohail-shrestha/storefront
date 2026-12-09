import type { TenantScopedPrisma } from '../../lib/tenant-prisma.js'
import type { StorageService } from '../../services/storage/index.js'
import type {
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
} from './catalog.schemas.js'
import type { z } from 'zod'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Cartesian product of arrays.
 * cartesian([[1,2],[3,4]]) → [[1,3],[1,4],[2,3],[2,4]]
 */
export function cartesian<T>(arrays: T[][]): T[][] {
  if (arrays.length === 0) return [[]]
  return arrays.reduce<T[][]>((acc, curr) => acc.flatMap((a) => curr.map((b) => [...a, b])), [[]])
}

/** Build a default SKU from product id + variant index */
function defaultSku(productId: string, index: number): string {
  return `${productId.slice(0, 8).toUpperCase()}-${String(index + 1).padStart(3, '0')}`
}

/**
 * Remove undefined values from an object so Prisma update does not set them.
 * Required because exactOptionalPropertyTypes blocks passing `undefined` to
 * Prisma update `data` fields.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function compact<T extends Record<string, unknown>>(obj: T): any {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined))
}

// ---------------------------------------------------------------------------
// AttributeService
// ---------------------------------------------------------------------------

export class AttributeService {
  constructor(private db: TenantScopedPrisma) {}

  async list() {
    return this.db.attribute.findMany({
      orderBy: { name: 'asc' },
      include: { values: { orderBy: { sortOrder: 'asc' } } },
    })
  }

  async create(data: z.infer<typeof createAttributeSchema>) {
    return this.db.attribute.create({
      // tenantId injected at runtime by TenantScopedPrisma extension
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: { name: data.name, type: data.type } as any,
      include: { values: true },
    })
  }

  async update(id: string, data: z.infer<typeof updateAttributeSchema>) {
    return this.db.attribute.update({
      where: { id },
      data: compact({ name: data.name, type: data.type }),
      include: { values: true },
    })
  }

  async delete(id: string) {
    await this.db.attribute.delete({ where: { id } })
  }

  async createValue(attributeId: string, data: z.infer<typeof createAttributeValueSchema>) {
    return this.db.attributeValue.create({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: compact({
        attributeId,
        value: data.value,
        colorHex: data.colorHex,
        sortOrder: data.sortOrder,
      }) as any,
    })
  }

  async updateValue(id: string, data: z.infer<typeof updateAttributeValueSchema>) {
    return this.db.attributeValue.update({
      where: { id },
      data: compact({ value: data.value, colorHex: data.colorHex, sortOrder: data.sortOrder }),
    })
  }

  async deleteValue(id: string) {
    await this.db.attributeValue.delete({ where: { id } })
  }
}

// ---------------------------------------------------------------------------
// CategoryService
// ---------------------------------------------------------------------------

export class CategoryService {
  constructor(private db: TenantScopedPrisma) {}

  async list() {
    return this.db.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { children: { orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] } },
    })
  }

  async getById(id: string) {
    return this.db.category.findUnique({ where: { id } })
  }

  async create(data: z.infer<typeof createCategorySchema>) {
    return this.db.category.create({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: compact({
        name: data.name,
        slug: data.slug,
        description: data.description,
        parentId: data.parentId,
        sortOrder: data.sortOrder,
        isActive: data.isActive,
      }) as any,
    })
  }

  async update(id: string, data: z.infer<typeof updateCategorySchema>) {
    return this.db.category.update({
      where: { id },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: compact(data) as any,
    })
  }

  async delete(id: string) {
    await this.db.category.delete({ where: { id } })
  }
}

// ---------------------------------------------------------------------------
// ProductService
// ---------------------------------------------------------------------------

export class ProductService {
  constructor(
    private db: TenantScopedPrisma,
    private storage: StorageService,
  ) {}

  async list(query: z.infer<typeof productListQuerySchema>) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: Record<string, any> = {}
    if (query.status) where['status'] = query.status
    if (query.categoryId) where['categoryId'] = query.categoryId
    if (query.search) {
      where['OR'] = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { tags: { has: query.search } },
      ]
    }

    const [items, total] = await Promise.all([
      this.db.product.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { createdAt: 'desc' },
        include: {
          category: { select: { id: true, name: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
          _count: { select: { variants: true } },
        },
      }),
      this.db.product.count({ where }),
    ])

    return {
      items: items.map((p) => this._withImageUrls(p)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize),
    }
  }

  async getById(id: string) {
    const product = await this.db.product.findUnique({
      where: { id },
      include: {
        category: { select: { id: true, name: true } },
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
            options: { include: { attributeValue: true } },
          },
        },
      },
    })
    if (!product) return null
    return this._withImageUrls(product)
  }

  async create(data: z.infer<typeof createProductSchema>) {
    const product = await this.db.product.create({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: compact({
        name: data.name,
        slug: data.slug,
        description: data.description,
        categoryId: data.categoryId,
        status: data.status,
        basePrice: data.basePrice,
        currency: data.currency,
        seoTitle: data.seoTitle,
        seoDescription: data.seoDescription,
        seoKeywords: data.seoKeywords,
        tags: data.tags,
      }) as any,
    })

    // Every new product gets one default variant
    await this.db.variant.create({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: {
        productId: product.id,
        sku: defaultSku(product.id, 0),
        price: data.basePrice,
        currency: data.currency,
        stockQty: 0,
        isActive: true,
      } as any,
    })

    return product
  }

  async update(id: string, data: z.infer<typeof updateProductSchema>) {
    return this.db.product.update({
      where: { id },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: compact(data) as any,
    })
  }

  async delete(id: string) {
    await this.db.product.delete({ where: { id } })
  }

  async bulkUpdateStatus(data: z.infer<typeof bulkStatusSchema>) {
    return this.db.product.updateMany({
      where: { id: { in: data.ids } },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: { status: data.status } as any,
    })
  }

  /**
   * Set the product's options (which attributes it uses) and regenerate all
   * variants from the cartesian product of attribute values.
   *
   * Existing variants are deleted and replaced. Variant merge/preserve can
   * be added in a later milestone when needed.
   */
  async setOptions(productId: string, data: z.infer<typeof setProductOptionsSchema>) {
    const { attributeIds } = data

    // Fetch attribute values for each selected attribute
    const attributes = await this.db.attribute.findMany({
      where: { id: { in: attributeIds } },
      include: { values: { orderBy: { sortOrder: 'asc' } } },
    })

    // Order attributes by the caller's requested order
    const orderedAttributes = attributeIds
      .map((aid) => attributes.find((a) => a.id === aid))
      .filter(Boolean) as typeof attributes

    return this.db.$transaction(async (tx) => {
      // 1. Delete existing options and variants (tenant-scoped via extension)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const txd = tx as any

      await txd.variantOption.deleteMany({ where: { variant: { productId } } })
      await txd.variantImage.deleteMany({ where: { variant: { productId } } })
      await txd.variant.deleteMany({ where: { productId } })
      await txd.productOption.deleteMany({ where: { productId } })

      if (attributeIds.length === 0) {
        // No options → one default variant
        await txd.variant.create({
          data: { productId, sku: defaultSku(productId, 0), stockQty: 0, isActive: true },
        })
        return { variants: 1 }
      }

      // 2. Create product options
      for (let i = 0; i < orderedAttributes.length; i++) {
        await txd.productOption.create({
          data: { productId, attributeId: orderedAttributes[i]!.id, sortOrder: i },
        })
      }

      // 3. Generate variants from cartesian product
      const valueSets = orderedAttributes.map((a) => a.values)
      const combinations = cartesian(valueSets)

      let created = 0
      for (const combo of combinations) {
        const variant = await txd.variant.create({
          data: { productId, sku: defaultSku(productId, created), stockQty: 0, isActive: true },
        })
        for (const attrValue of combo) {
          await txd.variantOption.create({
            data: { variantId: variant.id, attributeValueId: attrValue.id },
          })
        }
        created++
      }

      return { variants: created }
    })
  }

  // ---- Image uploads ----

  async uploadProductImage(
    productId: string,
    fileBuffer: Buffer,
    contentType: string,
    altText?: string,
  ) {
    const ext = contentType.split('/')[1] ?? 'jpg'
    const key = `products/${productId}/${Date.now()}.${ext}`
    await this.storage.upload(key, fileBuffer, { contentType })

    const count = await this.db.productImage.count({ where: { productId } })
    return this.db.productImage.create({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: compact({ productId, storageKey: key, altText, sortOrder: count }) as any,
    })
  }

  async deleteProductImage(imageId: string) {
    const image = await this.db.productImage.findUnique({ where: { id: imageId } })
    if (!image) return
    await this.storage.delete(image.storageKey)
    await this.db.productImage.delete({ where: { id: imageId } })
  }

  async reorderProductImages(productId: string, orderedIds: string[]) {
    await this.db.$transaction(
      orderedIds.map((id, i) =>
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (this.db as any).productImage.update({ where: { id, productId }, data: { sortOrder: i } }),
      ),
    )
  }

  async uploadVariantImage(
    variantId: string,
    fileBuffer: Buffer,
    contentType: string,
    altText?: string,
  ) {
    const ext = contentType.split('/')[1] ?? 'jpg'
    const key = `variants/${variantId}/${Date.now()}.${ext}`
    await this.storage.upload(key, fileBuffer, { contentType })

    const count = await this.db.variantImage.count({ where: { variantId } })
    return this.db.variantImage.create({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: compact({ variantId, storageKey: key, altText, sortOrder: count }) as any,
    })
  }

  // ---- Variant management ----

  async updateVariant(variantId: string, data: z.infer<typeof updateVariantSchema>) {
    return this.db.variant.update({
      where: { id: variantId },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: compact(data) as any,
    })
  }

  /**
   * Adjust stock by delta. Prevents going below zero.
   * Used for direct admin adjustments (order flow uses stock in M4).
   */
  async adjustStock(data: z.infer<typeof adjustStockSchema>) {
    return this.db.$transaction(async (tx) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const txd = tx as any
      const variant = await txd.variant.findUnique({ where: { id: data.variantId } })
      if (!variant) throw Object.assign(new Error('Variant not found'), { statusCode: 404 })
      const newQty = Math.max(0, variant.stockQty + data.delta)
      return txd.variant.update({
        where: { id: data.variantId },
        data: { stockQty: newQty },
      })
    })
  }

  // ---- Helpers ----

  private _withImageUrls<T extends { images?: { storageKey: string }[] }>(item: T): T {
    if (!item.images) return item
    return {
      ...item,
      images: item.images.map((img) => ({
        ...img,
        url: this.storage.getPublicUrl(img.storageKey),
      })),
    }
  }
}
