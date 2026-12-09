import type { PrismaClient } from '../../lib/prisma.js'
import type { Redis } from '../../lib/redis.js'
import type { FastifyInstance } from 'fastify'
import { hashPassword, verifyPassword } from '../../lib/crypto.js'
import {
  createTrackedRefreshToken,
  rotateTrackedRefreshToken,
  revokeAllRefreshTokensForUser,
} from '../../lib/tokens.js'

export class SuperAdminService {
  constructor(
    private prisma: PrismaClient,
    private redis: Redis,
    private jwtSign: FastifyInstance['jwt']['sign'],
  ) {}

  async login(
    email: string,
    password: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const admin = await this.prisma.platformStaff.findUnique({ where: { email } })
    if (!admin || !admin.isActive) {
      throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 })
    }

    const valid = await verifyPassword(admin.passwordHash, password)
    if (!valid) {
      throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 })
    }

    const accessToken = this.jwtSign({
      sub: admin.id,
      tenantId: null,
      type: 'superadmin',
      permissions: ['superadmin:*'],
    })

    const refreshToken = await createTrackedRefreshToken(this.redis, {
      userId: admin.id,
      tenantId: null,
      type: 'superadmin',
    })

    return { accessToken, refreshToken }
  }

  async refresh(oldToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const result = await rotateTrackedRefreshToken(this.redis, oldToken)
    if (!result || result.payload.type !== 'superadmin') {
      throw Object.assign(new Error('Invalid or expired refresh token'), { statusCode: 401 })
    }

    const admin = await this.prisma.platformStaff.findUnique({
      where: { id: result.payload.userId },
    })
    if (!admin?.isActive) {
      throw Object.assign(new Error('Account inactive'), { statusCode: 401 })
    }

    const accessToken = this.jwtSign({
      sub: admin.id,
      tenantId: null,
      type: 'superadmin',
      permissions: ['superadmin:*'],
    })

    return { accessToken, refreshToken: result.newToken }
  }

  async logout(adminId: string): Promise<void> {
    await revokeAllRefreshTokensForUser(this.redis, adminId)
  }

  // ---------------------------------------------------------------------------
  // Platform management (M8 will expand these significantly)
  // ---------------------------------------------------------------------------

  async listTenants(params: { page: number; limit: number; status?: string | undefined }) {
    const { page, limit, status } = params
    const where = status ? { status: status as 'active' | 'suspended' | 'cancelled' } : {}

    const [tenants, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: { id: true, slug: true, name: true, status: true, createdAt: true },
      }),
      this.prisma.tenant.count({ where }),
    ])

    return { tenants, total, page, limit }
  }

  async seedSuperAdmin(params: { email: string; name: string; password: string }): Promise<void> {
    const existing = await this.prisma.platformStaff.findUnique({ where: { email: params.email } })
    if (existing) {
      console.log(`Super-admin with email ${params.email} already exists, skipping.`)
      return
    }

    const passwordHash = await hashPassword(params.password)
    await this.prisma.platformStaff.create({
      data: { email: params.email, name: params.name, passwordHash },
    })

    console.log(`Super-admin created: ${params.email}`)
  }
}
