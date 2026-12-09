import type { PrismaClient } from '@prisma/client'
import type { NotificationService } from '../../services/notification/index.js'
import { cryptoService } from '../../services/crypto.service.js'

// Keys whose values are encrypted at rest
const ENCRYPTED_SETTING_KEYS = new Set(['platform_esewa_secret_key', 'platform_stripe_secret_key'])

// ---------------------------------------------------------------------------
// PlatformSettingService — simple key/value store helper
// ---------------------------------------------------------------------------

export class PlatformSettingService {
  constructor(private prisma: PrismaClient) {}

  async get(key: string, fallback: string): Promise<string> {
    const row = await this.prisma.platformSetting.findUnique({ where: { key } })
    if (!row) return fallback
    return ENCRYPTED_SETTING_KEYS.has(key) ? cryptoService.decrypt(row.value) : row.value
  }

  async set(key: string, value: string): Promise<void> {
    const stored = ENCRYPTED_SETTING_KEYS.has(key) ? cryptoService.encrypt(value) : value
    await this.prisma.platformSetting.upsert({
      where: { key },
      create: { key, value: stored },
      update: { value: stored },
    })
  }

  async getAll(): Promise<Record<string, string>> {
    const rows = await this.prisma.platformSetting.findMany()
    return Object.fromEntries(
      rows.map((r) => [r.key, ENCRYPTED_SETTING_KEYS.has(r.key) ? '••••••••' : r.value]),
    )
  }
}

// ---------------------------------------------------------------------------
// BillingService
// ---------------------------------------------------------------------------

export class BillingService {
  constructor(
    private prisma: PrismaClient,
    private notifications: NotificationService,
  ) {}

  /** Get the active plan for a tenant, or null if no subscription. */
  async getPlanForTenant(tenantId: string) {
    const sub = await this.prisma.tenantSubscription.findUnique({
      where: { tenantId },
      include: { plan: true },
    })
    return sub ?? null
  }

  /** Assign or change a tenant's plan. Creates subscription if none exists. */
  async assignPlan(tenantId: string, planId: string): Promise<void> {
    const now = new Date()
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59))

    await this.prisma.tenantSubscription.upsert({
      where: { tenantId },
      create: { tenantId, planId, currentPeriodStart: periodStart, currentPeriodEnd: periodEnd },
      update: {
        planId,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        status: 'active',
        cancelledAt: null,
      },
    })

    // Sync pageBuilderEnabled to Tenant
    const plan = await this.prisma.plan.findUniqueOrThrow({ where: { id: planId } })
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { pageBuilderEnabled: plan.pageBuilderEnabled },
    })
  }

  /**
   * Check whether a tenant's current usage exceeds their plan limits.
   * - If newly over limit: set overLimitSince, send notification.
   * - If over limit for > graceDays: suspend the tenant.
   * - If under limit and overLimitSince is set: clear it.
   */
  async checkOverLimit(tenantId: string): Promise<{ overLimit: boolean; suspended: boolean }> {
    const sub = await this.getPlanForTenant(tenantId)
    if (!sub) return { overLimit: false, suspended: false }

    const { plan } = sub
    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })

    // Current month usage
    const now = new Date()
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

    const agg = await this.prisma.dailyAnalytics.aggregate({
      where: { tenantId, date: { gte: periodStart } },
      _sum: { uniqueVisitors: true, pageViews: true },
    })
    const visitors = agg._sum.uniqueVisitors ?? 0

    const salesAgg = await this.prisma.order.aggregate({
      where: {
        tenantId,
        createdAt: { gte: periodStart },
        paymentStatus: 'paid',
      },
      _sum: { total: true },
    })
    const sales = salesAgg._sum.total ?? 0

    const visitorOver = visitors > plan.visitorLimit
    const salesOver = plan.salesLimit !== null && sales > plan.salesLimit
    const isOver = visitorOver || salesOver

    const graceDaysStr = await new PlatformSettingService(this.prisma).get(
      'over_limit_grace_days',
      '14',
    )
    const graceDays = parseInt(graceDaysStr, 10)

    if (!isOver) {
      // Clear over-limit flag if usage dropped back
      if (tenant.overLimitSince) {
        await this.prisma.tenant.update({
          where: { id: tenantId },
          data: { overLimitSince: null },
        })
      }
      return { overLimit: false, suspended: false }
    }

    // Over limit
    if (!tenant.overLimitSince) {
      await this.prisma.tenant.update({
        where: { id: tenantId },
        data: { overLimitSince: now },
      })
      await this.notifications.send({
        channel: 'sms',
        to: tenantId,
        template: 'over_limit_warning',
        data: { tenantId, visitors, limit: plan.visitorLimit },
      })
    } else {
      const daysSince = (now.getTime() - tenant.overLimitSince.getTime()) / (1000 * 60 * 60 * 24)
      if (daysSince >= graceDays && tenant.status === 'active') {
        await this.suspendTenant(
          tenantId,
          'Usage over plan limit for more than ' + graceDays + ' days',
        )
        return { overLimit: true, suspended: true }
      }
    }

    return { overLimit: true, suspended: false }
  }

  /**
   * Check for unpaid invoices past their due date.
   * If past dueDate + unpaidGraceDays → suspend.
   */
  async checkUnpaidInvoices(tenantId: string): Promise<void> {
    const graceDaysStr = await new PlatformSettingService(this.prisma).get('unpaid_grace_days', '7')
    const graceDays = parseInt(graceDaysStr, 10)
    const now = new Date()
    const cutoff = new Date(now.getTime() - graceDays * 24 * 60 * 60 * 1000)

    const overdue = await this.prisma.invoice.findFirst({
      where: {
        tenantId,
        status: 'open',
        dueDate: { lt: cutoff },
      },
    })

    if (overdue) {
      const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
      if (tenant.status === 'active') {
        await this.suspendTenant(
          tenantId,
          `Unpaid invoice #${overdue.id.slice(0, 8)} past grace period`,
        )
      }
    }
  }

  async suspendTenant(tenantId: string, reason: string): Promise<void> {
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { status: 'suspended', suspendedAt: new Date(), suspensionReason: reason },
    })
    await this.notifications.send({
      channel: 'sms',
      to: tenantId,
      template: 'tenant_suspended',
      data: { tenantId, reason },
    })
  }

  async reactivateTenant(tenantId: string): Promise<void> {
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        status: 'active',
        suspendedAt: null,
        suspensionReason: null,
        overLimitSince: null,
      },
    })
  }

  /** Get summary for the billing dashboard (plan + current usage). */
  async getBillingSummary(tenantId: string) {
    const sub = await this.prisma.tenantSubscription.findUnique({
      where: { tenantId },
      include: { plan: true },
    })

    const now = new Date()
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

    const agg = await this.prisma.dailyAnalytics.aggregate({
      where: { tenantId, date: { gte: periodStart } },
      _sum: { uniqueVisitors: true, pageViews: true },
    })

    const salesAgg = await this.prisma.order.aggregate({
      where: { tenantId, createdAt: { gte: periodStart }, paymentStatus: 'paid' },
      _sum: { total: true },
    })

    const tenant = await this.prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { status: true, overLimitSince: true, suspendedAt: true, suspensionReason: true },
    })

    return {
      plan: sub?.plan ?? null,
      subscription: sub
        ? {
            id: sub.id,
            status: sub.status,
            currentPeriodStart: sub.currentPeriodStart,
            currentPeriodEnd: sub.currentPeriodEnd,
          }
        : null,
      usage: {
        uniqueVisitors: agg._sum.uniqueVisitors ?? 0,
        pageViews: agg._sum.pageViews ?? 0,
        salesTotal: salesAgg._sum.total ?? 0,
        periodStart,
      },
      tenant,
    }
  }
}
