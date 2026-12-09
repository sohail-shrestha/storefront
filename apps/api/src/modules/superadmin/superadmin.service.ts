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
  // Dashboard stats
  // ---------------------------------------------------------------------------

  async getDashboardStats() {
    const now = new Date()
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    const thisMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

    const [
      activeCount,
      suspendedCount,
      cancelledCount,
      overLimitCount,
      unpaidCount,
      mrrAgg,
      trafficAgg,
    ] = await Promise.all([
      this.prisma.tenant.count({ where: { status: 'active' } }),
      this.prisma.tenant.count({ where: { status: 'suspended' } }),
      this.prisma.tenant.count({ where: { status: 'cancelled' } }),
      this.prisma.tenant.count({ where: { overLimitSince: { not: null }, status: 'active' } }),
      this.prisma.invoice.count({ where: { status: 'open' } }),
      // MRR = sum of plan prices for active subscriptions
      this.prisma.tenantSubscription.findMany({
        where: { status: 'active' },
        include: { plan: { select: { priceNPR: true } } },
      }),
      // Platform traffic last 30 days
      this.prisma.dailyAnalytics.aggregate({
        where: { date: { gte: thirtyDaysAgo } },
        _sum: { uniqueVisitors: true, pageViews: true },
      }),
    ])

    const mrr = mrrAgg.reduce((sum, sub) => sum + sub.plan.priceNPR, 0)

    // This month's platform traffic
    const thisMonthTraffic = await this.prisma.dailyAnalytics.aggregate({
      where: { date: { gte: thisMonthStart } },
      _sum: { uniqueVisitors: true, pageViews: true },
    })

    return {
      tenants: {
        active: activeCount,
        suspended: suspendedCount,
        cancelled: cancelledCount,
        overLimit: overLimitCount,
        total: activeCount + suspendedCount + cancelledCount,
      },
      mrrNPR: mrr,
      unpaidInvoices: unpaidCount,
      traffic: {
        last30Days: {
          uniqueVisitors: trafficAgg._sum.uniqueVisitors ?? 0,
          pageViews: trafficAgg._sum.pageViews ?? 0,
        },
        thisMonth: {
          uniqueVisitors: thisMonthTraffic._sum.uniqueVisitors ?? 0,
          pageViews: thisMonthTraffic._sum.pageViews ?? 0,
        },
      },
    }
  }

  // ---------------------------------------------------------------------------
  // Tenants list (enhanced)
  // ---------------------------------------------------------------------------

  async listTenants(params: {
    page: number
    limit: number
    status?: string
    planId?: string
    search?: string
  }) {
    const { page, limit, status, planId, search } = params

    const where = {
      ...(status ? { status: status as 'active' | 'suspended' | 'cancelled' } : {}),
      ...(planId ? { subscription: { planId } } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { slug: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    }

    const [tenants, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          slug: true,
          name: true,
          status: true,
          overLimitSince: true,
          createdAt: true,
          subscription: {
            select: {
              status: true,
              plan: { select: { id: true, name: true, priceNPR: true } },
            },
          },
        },
      }),
      this.prisma.tenant.count({ where }),
    ])

    // Attach unpaid invoice flag
    const tenantIds = tenants.map((t) => t.id)
    const unpaidInvoices = await this.prisma.invoice.findMany({
      where: { tenantId: { in: tenantIds }, status: 'open' },
      select: { tenantId: true },
    })
    const unpaidSet = new Set(unpaidInvoices.map((i) => i.tenantId))

    return {
      tenants: tenants.map((t) => ({ ...t, hasUnpaidInvoice: unpaidSet.has(t.id) })),
      total,
      page,
      limit,
    }
  }

  // ---------------------------------------------------------------------------
  // Tenant detail
  // ---------------------------------------------------------------------------

  async getTenantDetail(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        slug: true,
        name: true,
        status: true,
        overLimitSince: true,
        suspendedAt: true,
        suspensionReason: true,
        pageBuilderEnabled: true,
        createdAt: true,
        subscription: {
          include: { plan: true },
        },
        invoices: {
          orderBy: { createdAt: 'desc' },
          take: 24,
        },
      },
    })
    if (!tenant) return null

    // Owner: first StaffUser with Owner role
    const ownerRole = await this.prisma.role.findFirst({
      where: { tenantId, name: 'Owner' },
    })
    const owner = ownerRole
      ? await this.prisma.staffUser.findFirst({
          where: {
            tenantId,
            roles: { some: { roleId: ownerRole.id } },
          },
          select: { id: true, email: true, name: true, createdAt: true },
        })
      : null

    // Current month usage
    const now = new Date()
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    const usageAgg = await this.prisma.dailyAnalytics.aggregate({
      where: { tenantId, date: { gte: periodStart } },
      _sum: { uniqueVisitors: true, pageViews: true },
    })

    // Audit log for this tenant
    const auditEntries = await this.prisma.auditLog.findMany({
      where: { entityId: tenantId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { admin: { select: { name: true, email: true } } },
    })

    return {
      ...tenant,
      owner,
      usage: {
        uniqueVisitors: usageAgg._sum.uniqueVisitors ?? 0,
        pageViews: usageAgg._sum.pageViews ?? 0,
        periodStart,
      },
      auditLog: auditEntries,
    }
  }

  // ---------------------------------------------------------------------------
  // Seed
  // ---------------------------------------------------------------------------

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
