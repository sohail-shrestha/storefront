import { z } from 'zod'
import { tenantSlugSchema, createTenantSchema } from '@storefront/shared'

export const signupSchema = z.object({
  tenantName: z.string().min(2).max(100),
  tenantSlug: tenantSlugSchema,
  ownerName: z.string().min(1).max(100),
  ownerEmail: z.string().email(),
  password: z.string().min(8).max(128),
})

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

export const verifyEmailSchema = z.object({
  token: z.string().min(1),
})

export const refreshSchema = z.object({
  refreshToken: z.string().optional(),
})

export const passwordResetRequestSchema = z.object({
  email: z.string().email(),
})

export const passwordResetSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(128),
})

export type SignupInput = z.infer<typeof signupSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>

// Re-export for use in tenant service
export { createTenantSchema }
