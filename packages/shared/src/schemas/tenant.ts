import { z } from 'zod'
import { SLUG_REGEX, RESERVED_SLUGS } from '../constants.js'

export const tenantSlugSchema = z
  .string()
  .min(3)
  .max(32)
  .regex(SLUG_REGEX, 'Slug must be lowercase alphanumeric with hyphens')
  .refine(
    (slug) => !RESERVED_SLUGS.includes(slug as (typeof RESERVED_SLUGS)[number]),
    { message: 'This slug is reserved and cannot be used' },
  )

export const createTenantSchema = z.object({
  name: z.string().min(1).max(100),
  slug: tenantSlugSchema,
  ownerEmail: z.string().email(),
  ownerPassword: z.string().min(8).max(128),
})

export type CreateTenantInput = z.infer<typeof createTenantSchema>
