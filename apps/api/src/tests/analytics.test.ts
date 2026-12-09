/**
 * M6 — Analytics tests
 *
 * Tests:
 *   - isBot / hashVisitorId utility functions
 *   - AnalyticsService: trackPageView, rollupDay, getStats, getTopPages, getCurrentUsage
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { getPrismaClient } from '../lib/prisma.js'
import { getRedisClient } from '../lib/redis.js'
import { createTenantScopedPrisma } from '../lib/tenant-prisma.js'
import {
  isBot,
  hashVisitorId,
  toDateStr,
  uvKey,
  pvKey,
} from '../modules/analytics/analytics.utils.js'
import { AnalyticsService } from '../modules/analytics/analytics.service.js'

const prisma = getPrismaClient()
const redis = getRedisClient()

// ---------------------------------------------------------------------------
// Utility function tests (pure, no DB/Redis)
// ---------------------------------------------------------------------------

describe('isBot', () => {
  it('detects common bots', () => {
    expect(isBot('Googlebot/2.1 (+http://www.google.com/bot.html)')).toBe(true)
    expect(isBot('Mozilla/5.0 (compatible; bingbot/2.0)')).toBe(true)
    expect(isBot('curl/7.68.0')).toBe(true)
    expect(isBot('python-requests/2.28.0')).toBe(true)
    expect(isBot('Yandex/1.01.001')).toBe(true)
  })

  it('allows real browsers', () => {
    expect(
      isBot(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0 Safari/537.36',
      ),
    ).toBe(false)
    expect(
      isBot(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1 Mobile/15E148',
      ),
    ).toBe(false)
  })

  it('returns false for empty string', () => {
    expect(isBot('')).toBe(false)
  })
})

describe('hashVisitorId', () => {
  it('returns a 32-char hex string', () => {
    const h = hashVisitorId('1.2.3.4', 'Mozilla/5.0', 'tenant-1', '2026-12-09')
    expect(h).toHaveLength(32)
    expect(h).toMatch(/^[0-9a-f]+$/)
  })

  it('is deterministic', () => {
    const a = hashVisitorId('1.2.3.4', 'Mozilla/5.0', 'tenant-1', '2026-12-09')
    const b = hashVisitorId('1.2.3.4', 'Mozilla/5.0', 'tenant-1', '2026-12-09')
    expect(a).toBe(b)
  })

  it('differs by tenant', () => {
    const a = hashVisitorId('1.2.3.4', 'Mozilla/5.0', 'tenant-1', '2026-12-09')
    const b = hashVisitorId('1.2.3.4', 'Mozilla/5.0', 'tenant-2', '2026-12-09')
    expect(a).not.toBe(b)
  })

  it('differs by date (IP not stored across days)', () => {
    const a = hashVisitorId('1.2.3.4', 'Mozilla/5.0', 'tenant-1', '2026-12-09')
    const b = hashVisitorId('1.2.3.4', 'Mozilla/5.0', 'tenant-1', '2026-12-10')
    expect(a).not.toBe(b)
  })
})

// ---------------------------------------------------------------------------
// AnalyticsService integration tests
// ---------------------------------------------------------------------------

let tenantId: string

beforeAll(async () => {
  const tenant = await prisma.tenant.create({
    data: {
      slug: `analytics-test-${Date.now()}`,
      name: 'Analytics Test Tenant',
    },
  })
  tenantId = tenant.id
})

afterAll(async () => {
  // Clean up Redis keys for this tenant
  const dateStr = toDateStr(new Date())
  await redis.del(uvKey(tenantId, dateStr))
  await redis.del(pvKey(tenantId, dateStr))

  await prisma.tenant.delete({ where: { id: tenantId } })
  await prisma.$disconnect()
})

function makeSvc() {
  const db = createTenantScopedPrisma(prisma, tenantId)
  return new AnalyticsService(tenantId, db, redis)
}

describe('AnalyticsService.trackPageView', () => {
  it('inserts a PageView row', async () => {
    const svc = makeSvc()
    await svc.trackPageView('visitor-abc', '/products', 'https://google.com')

    const db = createTenantScopedPrisma(prisma, tenantId)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await (db as any).pageView.findMany({ where: {} })
    expect(rows.length).toBeGreaterThanOrEqual(1)
    const row = rows.find((r: { path: string }) => r.path === '/products')
    expect(row).toBeTruthy()
    expect(row.referrer).toBe('https://google.com')
  })

  it('increments the Redis page-view counter', async () => {
    const svc = makeSvc()
    const dateStr = toDateStr(new Date())
    const before = parseInt((await redis.get(pvKey(tenantId, dateStr))) ?? '0', 10)
    await svc.trackPageView('visitor-def', '/home')
    const after = parseInt((await redis.get(pvKey(tenantId, dateStr))) ?? '0', 10)
    expect(after).toBe(before + 1)
  })

  it('adds to the HyperLogLog unique visitor counter', async () => {
    const svc = makeSvc()
    const dateStr = toDateStr(new Date())
    // Add a fresh visitor
    const freshId = `visitor-${Date.now()}`
    await svc.trackPageView(freshId, '/about')
    const count = await redis.pfcount(uvKey(tenantId, dateStr))
    expect(count).toBeGreaterThanOrEqual(1)
  })
})

describe('AnalyticsService.rollupDay', () => {
  it('upserts a DailyAnalytics row from Redis', async () => {
    const svc = makeSvc()
    const dateStr = toDateStr(new Date())

    const result = await svc.rollupDay(dateStr)
    expect(result.pageViews).toBeGreaterThanOrEqual(1)
    expect(result.uniqueVisitors).toBeGreaterThanOrEqual(1)

    const db = createTenantScopedPrisma(prisma, tenantId)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const row = await (db as any).dailyAnalytics.findFirst({ where: {} })
    expect(row).toBeTruthy()
    expect(row.pageViews).toBe(result.pageViews)
  })

  it('is idempotent — re-running does not duplicate rows', async () => {
    const svc = makeSvc()
    const dateStr = toDateStr(new Date())

    await svc.rollupDay(dateStr)
    await svc.rollupDay(dateStr)

    const db = createTenantScopedPrisma(prisma, tenantId)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const count = await (db as any).dailyAnalytics.count({ where: {} })
    expect(count).toBe(1)
  })
})

describe('AnalyticsService.getStats', () => {
  it('returns daily array with length equal to requested days', async () => {
    const svc = makeSvc()
    const result = await svc.getStats(7)
    expect(result.daily).toHaveLength(7)
    expect(typeof result.totals.uniqueVisitors).toBe('number')
    expect(typeof result.totals.pageViews).toBe('number')
  })

  it('totals are >= 0', async () => {
    const svc = makeSvc()
    const result = await svc.getStats(30)
    expect(result.totals.uniqueVisitors).toBeGreaterThanOrEqual(0)
    expect(result.totals.pageViews).toBeGreaterThanOrEqual(0)
  })

  it('today date is in the daily array', async () => {
    const svc = makeSvc()
    const result = await svc.getStats(7)
    const today = toDateStr(new Date())
    const todayRow = result.daily.find((r) => r.date === today)
    expect(todayRow).toBeTruthy()
  })
})

describe('AnalyticsService.getTopPages', () => {
  it('returns an array of path/views objects', async () => {
    const svc = makeSvc()
    const result = await svc.getTopPages(30)
    expect(Array.isArray(result)).toBe(true)
    if (result.length > 0) {
      expect(result[0]).toHaveProperty('path')
      expect(result[0]).toHaveProperty('views')
      expect(typeof result[0]!.views).toBe('number')
    }
  })

  it('limits results to requested count', async () => {
    const svc = makeSvc()
    const result = await svc.getTopPages(30, 2)
    expect(result.length).toBeLessThanOrEqual(2)
  })
})

describe('AnalyticsService.getCurrentUsage', () => {
  it('returns an object with uniqueVisitors and pageViews', async () => {
    const svc = makeSvc()
    const result = await svc.getCurrentUsage()
    expect(typeof result.uniqueVisitors).toBe('number')
    expect(typeof result.pageViews).toBe('number')
    expect(result.uniqueVisitors).toBeGreaterThanOrEqual(0)
    expect(result.pageViews).toBeGreaterThanOrEqual(0)
  })
})
