import type { Redis } from '../../lib/redis.js'
import type { PrismaClient } from '@prisma/client'
import type { TenantScopedPrisma } from '../../lib/tenant-prisma.js'
import { toDateStr, uvKey, pvKey } from './analytics.utils.js'

// ---------------------------------------------------------------------------
// AnalyticsService
// ---------------------------------------------------------------------------

export class AnalyticsService {
  constructor(
    private tenantId: string,
    private db: TenantScopedPrisma,
    private redis: Redis,
  ) {}

  /**
   * Record a page view.
   * - Increments the Redis HyperLogLog for unique visitors.
   * - Increments the Redis page-view counter.
   * - Inserts a PageView row in Postgres.
   * TTL on Redis keys: 8 days (safe buffer for the nightly rollup job).
   */
  async trackPageView(visitorId: string, path: string, referrer?: string): Promise<void> {
    const dateStr = toDateStr(new Date())
    const uv = uvKey(this.tenantId, dateStr)
    const pv = pvKey(this.tenantId, dateStr)
    const TTL = 8 * 24 * 60 * 60 // 8 days

    await Promise.all([
      this.redis.pfadd(uv, visitorId).then(() => this.redis.expire(uv, TTL)),
      this.redis.incr(pv).then(() => this.redis.expire(pv, TTL)),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (this.db as any).pageView.create({
        data: { visitorId, path, referrer: referrer ?? null },
      }),
    ])
  }

  /**
   * Roll up one calendar day (UTC) from Redis into a DailyAnalytics row.
   * Idempotent — upserts the row so re-runs are safe.
   */
  async rollupDay(dateStr: string): Promise<{ uniqueVisitors: number; pageViews: number }> {
    const uv = uvKey(this.tenantId, dateStr)
    const pv = pvKey(this.tenantId, dateStr)

    const [uniqueVisitors, pvRaw] = await Promise.all([this.redis.pfcount(uv), this.redis.get(pv)])
    const pageViews = pvRaw ? parseInt(pvRaw, 10) : 0

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (this.db as any).dailyAnalytics.upsert({
      where: { tenantId_date: { tenantId: this.tenantId, date: new Date(dateStr) } },
      create: { date: new Date(dateStr), uniqueVisitors, pageViews },
      update: { uniqueVisitors, pageViews },
    })

    return { uniqueVisitors, pageViews }
  }

  /**
   * Returns daily analytics for the last N days (from Postgres DailyAnalytics).
   * Today's data comes from live Redis counters.
   */
  async getStats(days = 30): Promise<{
    daily: Array<{ date: string; uniqueVisitors: number; pageViews: number }>
    totals: { uniqueVisitors: number; pageViews: number }
  }> {
    const today = new Date()
    today.setUTCHours(0, 0, 0, 0)
    const from = new Date(today)
    from.setUTCDate(from.getUTCDate() - (days - 1))

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await (this.db as any).dailyAnalytics.findMany({
      where: { createdAt: undefined, date: { gte: from } },
      orderBy: { date: 'asc' },
    })

    // Replace today's row with live Redis data
    const todayStr = toDateStr(today)
    const [liveUv, livePvRaw] = await Promise.all([
      this.redis.pfcount(uvKey(this.tenantId, todayStr)),
      this.redis.get(pvKey(this.tenantId, todayStr)),
    ])
    const livePv = livePvRaw ? parseInt(livePvRaw, 10) : 0

    // Build date map from Postgres rows
    const map = new Map<string, { uniqueVisitors: number; pageViews: number }>()
    for (const row of rows as Array<{ date: Date; uniqueVisitors: number; pageViews: number }>) {
      map.set(toDateStr(row.date), { uniqueVisitors: row.uniqueVisitors, pageViews: row.pageViews })
    }
    // Override today with live data
    map.set(todayStr, { uniqueVisitors: liveUv, pageViews: livePv })

    // Build the full day-by-day array
    const daily: Array<{ date: string; uniqueVisitors: number; pageViews: number }> = []
    let totalUv = 0
    let totalPv = 0
    for (let i = 0; i < days; i++) {
      const d = new Date(from)
      d.setUTCDate(d.getUTCDate() + i)
      const ds = toDateStr(d)
      const entry = map.get(ds) ?? { uniqueVisitors: 0, pageViews: 0 }
      daily.push({ date: ds, ...entry })
      totalUv += entry.uniqueVisitors
      totalPv += entry.pageViews
    }

    return { daily, totals: { uniqueVisitors: totalUv, pageViews: totalPv } }
  }

  /**
   * Returns the top N most-visited pages in the last N days (from PageView table).
   */
  async getTopPages(days = 30, limit = 10): Promise<Array<{ path: string; views: number }>> {
    const from = new Date()
    from.setUTCDate(from.getUTCDate() - days)
    from.setUTCHours(0, 0, 0, 0)

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const groups = await (this.db as any).pageView.groupBy({
      by: ['path'],
      where: { createdAt: { gte: from } },
      _count: { path: true },
      orderBy: { _count: { path: 'desc' } },
      take: limit,
    })

    return (groups as Array<{ path: string; _count: { path: number } }>).map((g) => ({
      path: g.path,
      views: g._count.path,
    }))
  }

  /**
   * Returns the current calendar month's usage by summing DailyAnalytics rows
   * plus today's live Redis data.
   */
  async getCurrentUsage(): Promise<{ uniqueVisitors: number; pageViews: number }> {
    const now = new Date()
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const agg = await (this.db as any).dailyAnalytics.aggregate({
      where: { date: { gte: periodStart } },
      _sum: { uniqueVisitors: true, pageViews: true },
    })

    const todayStr = toDateStr(now)
    const [liveUv, livePvRaw] = await Promise.all([
      this.redis.pfcount(uvKey(this.tenantId, todayStr)),
      this.redis.get(pvKey(this.tenantId, todayStr)),
    ])
    const livePv = livePvRaw ? parseInt(livePvRaw, 10) : 0

    // today may already be in the aggregate if the rollup ran today; use max to avoid double-count
    const dbUv = (agg._sum.uniqueVisitors as number | null) ?? 0
    const dbPv = (agg._sum.pageViews as number | null) ?? 0

    return {
      uniqueVisitors: Math.max(dbUv, liveUv),
      pageViews: Math.max(dbPv, livePv),
    }
  }
}

// ---------------------------------------------------------------------------
// Platform-level rollup helper (used by the BullMQ job)
// ---------------------------------------------------------------------------

/**
 * Roll up yesterday's analytics for all active tenants.
 * Called by the BullMQ daily job.
 */
export async function rollupAllTenants(
  prisma: PrismaClient,
  redis: Redis,
  date: Date,
): Promise<void> {
  const dateStr = toDateStr(date)
  const tenants = await prisma.tenant.findMany({ select: { id: true } })

  await Promise.all(
    tenants.map(async (t) => {
      const uv = uvKey(t.id, dateStr)
      const pv = pvKey(t.id, dateStr)

      const [uniqueVisitors, pvRaw] = await Promise.all([redis.pfcount(uv), redis.get(pv)])
      const pageViews = pvRaw ? parseInt(pvRaw, 10) : 0

      if (uniqueVisitors === 0 && pageViews === 0) return

      await prisma.dailyAnalytics.upsert({
        where: { tenantId_date: { tenantId: t.id, date: new Date(dateStr) } },
        create: { tenantId: t.id, date: new Date(dateStr), uniqueVisitors, pageViews },
        update: { uniqueVisitors, pageViews },
      })
    }),
  )
}
