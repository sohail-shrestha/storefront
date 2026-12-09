/**
 * M8 — Super-Admin tests
 *
 * Tests:
 *   - SuperAdminService: login (HTTP), dashboard stats, listTenants
 *   - AuditService: log + list
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { buildServer } from '../server.js'
import { AuditService } from '../modules/superadmin/audit.service.js'
import { SuperAdminService } from '../modules/superadmin/superadmin.service.js'

type Server = Awaited<ReturnType<typeof buildServer>>

let server: Server
const TEST_ADMIN_EMAIL = `sa-test-${Date.now()}@test.local`
const TEST_ADMIN_PASSWORD = 'TestPass123!'
let adminId: string
let accessToken: string

beforeAll(async () => {
  server = await buildServer()
  await server.ready()

  // Seed test super-admin
  const svc = new SuperAdminService(server.prisma, server.redis, server.jwt.sign.bind(server.jwt))
  await svc.seedSuperAdmin({
    email: TEST_ADMIN_EMAIL,
    name: 'Test Admin',
    password: TEST_ADMIN_PASSWORD,
  })

  const admin = await server.prisma.platformStaff.findUniqueOrThrow({
    where: { email: TEST_ADMIN_EMAIL },
  })
  adminId = admin.id
})

afterAll(async () => {
  await server.prisma.auditLog.deleteMany({ where: { adminId } })
  await server.prisma.platformStaff.deleteMany({ where: { email: TEST_ADMIN_EMAIL } })
  await server.close()
})

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

describe('Super-admin auth (HTTP)', () => {
  it('POST /superadmin/auth/login returns accessToken', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/superadmin/auth/login',
      payload: { email: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASSWORD },
    })
    expect(res.statusCode).toBe(200)
    const body = res.json() as { accessToken: string }
    expect(body.accessToken).toBeTruthy()
    accessToken = body.accessToken
  })

  it('GET /superadmin/dashboard returns 401 without token', async () => {
    const res = await server.inject({ method: 'GET', url: '/superadmin/dashboard' })
    expect(res.statusCode).toBe(401)
  })

  it('GET /superadmin/dashboard returns 403 with staff token', async () => {
    // Use a fake token with type 'staff' — should be rejected
    const staffToken = server.jwt.sign({
      sub: 'fake',
      tenantId: 't1',
      type: 'staff',
      permissions: [],
    })
    const res = await server.inject({
      method: 'GET',
      url: '/superadmin/dashboard',
      headers: { Authorization: `Bearer ${staffToken}` },
    })
    expect(res.statusCode).toBe(403)
  })

  it('GET /superadmin/dashboard returns stats for superadmin', async () => {
    const res = await server.inject({
      method: 'GET',
      url: '/superadmin/dashboard',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(res.statusCode).toBe(200)
    const body = res.json() as { tenants: { total: number } }
    expect(typeof body.tenants.total).toBe('number')
  })

  it('POST /superadmin/auth/login rejects wrong password', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/superadmin/auth/login',
      payload: { email: TEST_ADMIN_EMAIL, password: 'wrong' },
    })
    expect(res.statusCode).toBe(401)
  })
})

// ---------------------------------------------------------------------------
// SuperAdminService.getDashboardStats
// ---------------------------------------------------------------------------

describe('SuperAdminService.getDashboardStats', () => {
  it('returns tenant counts, MRR, unpaid invoices, traffic', async () => {
    const svc = new SuperAdminService(server.prisma, server.redis, server.jwt.sign.bind(server.jwt))
    const stats = await svc.getDashboardStats()

    expect(stats.tenants).toHaveProperty('active')
    expect(stats.tenants).toHaveProperty('suspended')
    expect(stats.tenants).toHaveProperty('total')
    expect(typeof stats.mrrNPR).toBe('number')
    expect(typeof stats.unpaidInvoices).toBe('number')
    expect(stats.traffic.last30Days).toHaveProperty('uniqueVisitors')
    expect(stats.traffic.thisMonth).toHaveProperty('pageViews')
  })
})

// ---------------------------------------------------------------------------
// SuperAdminService.listTenants
// ---------------------------------------------------------------------------

describe('SuperAdminService.listTenants', () => {
  it('returns paginated tenants with subscription info', async () => {
    const svc = new SuperAdminService(server.prisma, server.redis, server.jwt.sign.bind(server.jwt))
    const result = await svc.listTenants({ page: 1, limit: 10 })

    expect(result.tenants).toBeInstanceOf(Array)
    expect(typeof result.total).toBe('number')
    expect(result.page).toBe(1)
    // Each tenant has the hasUnpaidInvoice flag
    if (result.tenants.length > 0) {
      expect(result.tenants[0]).toHaveProperty('hasUnpaidInvoice')
    }
  })

  it('filters by status = suspended (all results match)', async () => {
    const svc = new SuperAdminService(server.prisma, server.redis, server.jwt.sign.bind(server.jwt))
    const result = await svc.listTenants({ page: 1, limit: 50, status: 'suspended' })
    for (const t of result.tenants) {
      expect(t.status).toBe('suspended')
    }
  })

  it('searches by tenant name', async () => {
    // The test tenants created in other test files include "billing-test" etc.
    const svc = new SuperAdminService(server.prisma, server.redis, server.jwt.sign.bind(server.jwt))
    const result = await svc.listTenants({ page: 1, limit: 10, search: 'billing' })
    // May be 0 if cleanup already ran — just ensure no crash
    expect(result.tenants).toBeInstanceOf(Array)
  })
})

// ---------------------------------------------------------------------------
// AuditService
// ---------------------------------------------------------------------------

describe('AuditService', () => {
  const uniqueAction = `test.action.${Date.now()}`
  const testEntityId = `entity-${Date.now()}`

  it('logs an action and retrieves it', async () => {
    const svc = new AuditService(server.prisma)
    await svc.log({
      adminId,
      action: uniqueAction,
      entityType: 'tenant',
      entityId: testEntityId,
      metadata: { reason: 'unit test' },
    })

    const result = await svc.list({ page: 1, limit: 10, entityId: testEntityId })
    expect(result.logs.length).toBeGreaterThanOrEqual(1)
    const found = result.logs.find((l) => l.action === uniqueAction)
    expect(found).toBeTruthy()
    expect(found!.admin.email).toBe(TEST_ADMIN_EMAIL)
  })

  it('filters by entityType', async () => {
    const svc = new AuditService(server.prisma)
    // Log a 'plan' type entry
    await svc.log({ adminId, action: 'plan.test', entityType: 'plan' })

    const result = await svc.list({ page: 1, limit: 50, entityType: 'plan' })
    for (const entry of result.logs) {
      expect(entry.entityType).toBe('plan')
    }
  })

  it('GET /superadmin/audit-log returns paginated results', async () => {
    const res = await server.inject({
      method: 'GET',
      url: '/superadmin/audit-log',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(res.statusCode).toBe(200)
    const body = res.json() as { logs: unknown[]; total: number }
    expect(Array.isArray(body.logs)).toBe(true)
    expect(typeof body.total).toBe('number')
  })
})
