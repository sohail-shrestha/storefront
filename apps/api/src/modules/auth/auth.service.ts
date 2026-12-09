import type { PrismaClient } from '../../lib/prisma.js'
import type { Redis } from '../../lib/redis.js'
import type { FastifyInstance } from 'fastify'
import { hashPassword, verifyPassword, generateToken } from '../../lib/crypto.js'
import {
  createTrackedRefreshToken,
  rotateTrackedRefreshToken,
  revokeAllRefreshTokensForUser,
} from '../../lib/tokens.js'
import type { NotificationService } from '../../services/notification/index.js'
import { RESERVED_SLUGS } from '@storefront/shared'

// Permission sets for default roles
const OWNER_PERMISSIONS = [
  'products:read',
  'products:write',
  'orders:read',
  'orders:update_status',
  'theme:read',
  'theme:publish',
  'billing:manage',
  'staff:manage',
  'analytics:read',
  'customers:read',
  'settings:manage',
]

const MANAGER_PERMISSIONS = [
  'products:read',
  'products:write',
  'orders:read',
  'orders:update_status',
  'theme:read',
  'analytics:read',
  'customers:read',
]

const STAFF_PERMISSIONS = ['products:read', 'orders:read', 'orders:update_status']

export interface SignupParams {
  tenantName: string
  tenantSlug: string
  ownerName: string
  ownerEmail: string
  password: string
}

export class AuthService {
  constructor(
    private prisma: PrismaClient,
    private redis: Redis,
    private notify: NotificationService,
    private jwtSign: FastifyInstance['jwt']['sign'],
  ) {}

  // ---------------------------------------------------------------------------
  // Tenant signup
  // ---------------------------------------------------------------------------

  async signup(params: SignupParams): Promise<{ message: string }> {
    const { tenantName, tenantSlug, ownerName, ownerEmail, password } = params

    if ((RESERVED_SLUGS as readonly string[]).includes(tenantSlug)) {
      throw Object.assign(new Error('Slug is reserved'), { statusCode: 400 })
    }

    // Check slug uniqueness
    const existing = await this.prisma.tenant.findUnique({ where: { slug: tenantSlug } })
    if (existing) {
      throw Object.assign(new Error('Slug already taken'), { statusCode: 409 })
    }

    const passwordHash = await hashPassword(password)
    const verificationToken = generateToken(32)
    const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24h

    // Create tenant + owner + default roles in a single transaction
    await this.prisma.$transaction(async (tx) => {
      // 1. Create the tenant
      const tenant = await tx.tenant.create({
        data: { slug: tenantSlug, name: tenantName },
      })

      // 2. Seed default roles with permissions
      const ownerRole = await tx.role.create({
        data: {
          tenantId: tenant.id,
          name: 'Owner',
          isSystem: true,
          permissions: { create: OWNER_PERMISSIONS.map((p) => ({ permission: p })) },
        },
      })

      await tx.role.create({
        data: {
          tenantId: tenant.id,
          name: 'Manager',
          isSystem: true,
          permissions: { create: MANAGER_PERMISSIONS.map((p) => ({ permission: p })) },
        },
      })

      await tx.role.create({
        data: {
          tenantId: tenant.id,
          name: 'Staff',
          isSystem: true,
          permissions: { create: STAFF_PERMISSIONS.map((p) => ({ permission: p })) },
        },
      })

      // 3. Create the owner staff user
      await tx.staffUser.create({
        data: {
          tenantId: tenant.id,
          email: ownerEmail,
          passwordHash,
          name: ownerName,
          roleId: ownerRole.id,
          emailVerificationToken: verificationToken,
          emailVerificationExpiresAt: verificationExpiry,
        },
      })

      // 4. Create primary tenant domain entry
      await tx.tenantDomain.create({
        data: {
          tenantId: tenant.id,
          hostname: `${tenantSlug}.${process.env['PLATFORM_BASE_DOMAIN'] ?? 'localhost'}`,
          isPrimary: true,
          verifiedAt: new Date(),
        },
      })
    })

    const verifyUrl = `${process.env['API_BASE_URL'] ?? 'http://localhost:3001'}/auth/staff/verify-email?token=${verificationToken}`

    await this.notify.send({
      channel: 'email',
      to: ownerEmail,
      template: 'email_verification',
      data: { name: ownerName, verifyUrl },
    })

    return { message: 'Verification email sent. Please check your inbox.' }
  }

  // ---------------------------------------------------------------------------
  // Email verification
  // ---------------------------------------------------------------------------

  async verifyEmail(token: string): Promise<{ message: string }> {
    const user = await this.prisma.staffUser.findFirst({
      where: {
        emailVerificationToken: token,
        emailVerificationExpiresAt: { gt: new Date() },
        emailVerifiedAt: null,
      },
    })

    if (!user) {
      throw Object.assign(new Error('Invalid or expired verification token'), { statusCode: 400 })
    }

    await this.prisma.staffUser.update({
      where: { id: user.id },
      data: {
        emailVerifiedAt: new Date(),
        emailVerificationToken: null,
        emailVerificationExpiresAt: null,
      },
    })

    return { message: 'Email verified successfully.' }
  }

  // ---------------------------------------------------------------------------
  // Staff login (requires tenant context via TenantResolver)
  // ---------------------------------------------------------------------------

  async login(
    tenantId: string,
    email: string,
    password: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const user = await this.prisma.staffUser.findFirst({
      where: { tenantId, email, isActive: true },
      include: { role: { include: { permissions: true } } },
    })

    if (!user || !user.passwordHash) {
      throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 })
    }

    if (!user.emailVerifiedAt) {
      throw Object.assign(new Error('Email not verified'), { statusCode: 403 })
    }

    const valid = await verifyPassword(user.passwordHash, password)
    if (!valid) {
      throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 })
    }

    const permissions = user.role.permissions.map((p) => p.permission)

    const accessToken = this.jwtSign({
      sub: user.id,
      tenantId,
      type: 'staff',
      permissions,
    })

    const refreshToken = await createTrackedRefreshToken(this.redis, {
      userId: user.id,
      tenantId,
      type: 'staff',
    })

    return { accessToken, refreshToken }
  }

  // ---------------------------------------------------------------------------
  // Token refresh
  // ---------------------------------------------------------------------------

  async refresh(oldRefreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const result = await rotateTrackedRefreshToken(this.redis, oldRefreshToken)
    if (!result) {
      throw Object.assign(new Error('Invalid or expired refresh token'), { statusCode: 401 })
    }

    const { payload, newToken } = result

    // Re-fetch user to get current permissions
    const user = await this.prisma.staffUser.findFirst({
      where: { id: payload.userId, isActive: true },
      include: { role: { include: { permissions: true } } },
    })

    if (!user) {
      throw Object.assign(new Error('User no longer active'), { statusCode: 401 })
    }

    const permissions = user.role.permissions.map((p) => p.permission)

    const accessToken = this.jwtSign({
      sub: payload.userId,
      tenantId: payload.tenantId,
      type: payload.type,
      permissions,
    })

    return { accessToken, refreshToken: newToken }
  }

  // ---------------------------------------------------------------------------
  // Logout
  // ---------------------------------------------------------------------------

  async logout(userId: string): Promise<void> {
    await revokeAllRefreshTokensForUser(this.redis, userId)
  }
}
