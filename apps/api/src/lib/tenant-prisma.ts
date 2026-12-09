import type { PrismaClient } from '@prisma/client'

/**
 * Prisma model names (capitalized, as Prisma uses internally) that are owned by
 * a tenant and must always be filtered by tenantId.
 *
 * Add more here as new tenant-owned models are created in M2+.
 */
const TENANT_OWNED_MODELS = new Set([
  // M1
  'StaffUser',
  'Role',
  'Customer',
  'Address',
  // M2 — catalog
  'Attribute',
  'AttributeValue',
  'Category',
  'Product',
  'ProductImage',
  'ProductOption',
  'Variant',
  'VariantImage',
  'VariantOption',
  // M4 — orders
  'Order',
  'OrderItem',
  'OrderAddress',
  'OrderEvent',
  'Shipment',
  'ShipmentEvent',
  'TenantPaymentConfig',
  // M5 — theme + page builder
  'ThemeSettings',
  'ThemeVersion',
  'ThemePage',
  // M6 — analytics
  'PageView',
  'DailyAnalytics',
  'UsagePeriod',
])

/**
 * Returns a Prisma client extended with a query middleware that automatically
 * injects `tenantId` into every read, write, and delete operation on
 * tenant-owned models.
 *
 * Security guarantee: even if a handler omits the tenantId filter, the
 * extension enforces it, preventing cross-tenant data leakage.
 */
export function createTenantScopedPrisma(basePrisma: PrismaClient, tenantId: string) {
  return basePrisma.$extends({
    query: {
      $allModels: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        async $allOperations({ model, operation, args, query }: any) {
          if (!TENANT_OWNED_MODELS.has(model as string)) {
            return query(args)
          }

          switch (operation) {
            // ---- read operations: inject where.tenantId ----
            case 'findMany':
            case 'findFirst':
            case 'findFirstOrThrow':
            case 'count':
            case 'aggregate':
            case 'groupBy':
              args.where = { ...(args.where ?? {}), tenantId }
              break

            // ---- create: inject data.tenantId ----
            case 'create':
              args.data = { ...args.data, tenantId }
              break

            case 'createMany':
              if (Array.isArray(args.data)) {
                args.data = (args.data as object[]).map((d) => ({ ...d, tenantId }))
              } else {
                args.data = { ...args.data, tenantId }
              }
              break

            // ---- update / delete: inject where.tenantId ----
            case 'update':
            case 'updateMany':
            case 'delete':
            case 'deleteMany':
              args.where = { ...(args.where ?? {}), tenantId }
              break

            case 'upsert':
              args.where = { ...(args.where ?? {}), tenantId }
              args.create = { ...args.create, tenantId }
              break

            // ---- findUnique: post-query tenantId guard ----
            case 'findUnique':
            case 'findUniqueOrThrow': {
              const result = await query(args)
              if (result !== null && (result as Record<string, unknown>)['tenantId'] !== tenantId) {
                if (operation === 'findUniqueOrThrow') {
                  throw new Error('Record not found')
                }
                return null
              }
              return result
            }

            default:
              break
          }

          return query(args)
        },
      },
    },
  })
}

export type TenantScopedPrisma = ReturnType<typeof createTenantScopedPrisma>
