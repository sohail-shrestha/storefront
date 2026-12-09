/**
 * M7 — Billing tests
 *
 * Tests:
 *   - PlatformSettingService: get / set
 *   - BillingService: assignPlan, suspendTenant, reactivateTenant,
 *                     checkOverLimit, getBillingSummary
 *   - InvoiceService: generateMonthlyInvoices (idempotent), markPaid
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { getPrismaClient } from '../lib/prisma.js'
import { PlatformSettingService, BillingService } from '../modules/billing/billing.service.js'
import { InvoiceService } from '../modules/billing/invoice.service.js'
import type { NotificationService } from '../services/notification/index.js'

const prisma = getPrismaClient()

// Stub notification service so we don't need a live SMS/email gateway
const mockNotify: NotificationService = { send: vi.fn().mockResolvedValue(undefined) }

// ---------------------------------------------------------------------------
// Test setup — shared tenant + plan
// ---------------------------------------------------------------------------

let tenantId: string
let planId: string

beforeAll(async () => {
  const tenant = await prisma.tenant.create({
    data: { slug: `billing-test-${Date.now()}`, name: 'Billing Test Tenant' },
  })
  tenantId = tenant.id

  const plan = await prisma.plan.create({
    data: {
      name: `Test Plan ${Date.now()}`,
      priceNPR: 149900,
      visitorLimit: 1000,
      pageBuilderEnabled: false,
      maxStaffUsers: 3,
      maxProducts: 100,
    },
  })
  planId = plan.id
})

afterAll(async () => {
  // cascade deletes subscription + invoices via foreign keys
  await prisma.tenant.delete({ where: { id: tenantId } })
  await prisma.plan.delete({ where: { id: planId } })
  await prisma.$disconnect()
})

// ---------------------------------------------------------------------------
// PlatformSettingService
// ---------------------------------------------------------------------------

describe('PlatformSettingService', () => {
  const key = `test-setting-${Date.now()}`

  it('returns fallback for unknown key', async () => {
    const svc = new PlatformSettingService(prisma)
    const val = await svc.get(key, 'default-value')
    expect(val).toBe('default-value')
  })

  it('stores and retrieves a value', async () => {
    const svc = new PlatformSettingService(prisma)
    await svc.set(key, 'hello-world')
    const val = await svc.get(key, 'fallback')
    expect(val).toBe('hello-world')

    // cleanup
    await prisma.platformSetting.delete({ where: { key } })
  })
})

// ---------------------------------------------------------------------------
// BillingService.assignPlan
// ---------------------------------------------------------------------------

describe('BillingService.assignPlan', () => {
  it('creates a subscription and syncs pageBuilderEnabled', async () => {
    const svc = new BillingService(prisma, mockNotify)
    await svc.assignPlan(tenantId, planId)

    const sub = await prisma.tenantSubscription.findUnique({
      where: { tenantId },
      include: { plan: true },
    })
    expect(sub).not.toBeNull()
    expect(sub!.planId).toBe(planId)
    expect(sub!.status).toBe('active')

    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
    expect(tenant.pageBuilderEnabled).toBe(false)
  })

  it('is idempotent — re-assigning same plan keeps subscription active', async () => {
    const svc = new BillingService(prisma, mockNotify)
    await svc.assignPlan(tenantId, planId)
    await svc.assignPlan(tenantId, planId)

    const count = await prisma.tenantSubscription.count({ where: { tenantId } })
    expect(count).toBe(1)
  })
})

// ---------------------------------------------------------------------------
// BillingService.suspendTenant / reactivateTenant
// ---------------------------------------------------------------------------

describe('BillingService suspend / reactivate', () => {
  it('suspends a tenant with a reason', async () => {
    const svc = new BillingService(prisma, mockNotify)
    await svc.suspendTenant(tenantId, 'Non-payment')

    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
    expect(tenant.status).toBe('suspended')
    expect(tenant.suspensionReason).toBe('Non-payment')
    expect(tenant.suspendedAt).not.toBeNull()
  })

  it('reactivates a suspended tenant and clears all flags', async () => {
    const svc = new BillingService(prisma, mockNotify)
    await svc.reactivateTenant(tenantId)

    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
    expect(tenant.status).toBe('active')
    expect(tenant.suspendedAt).toBeNull()
    expect(tenant.suspensionReason).toBeNull()
    expect(tenant.overLimitSince).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// BillingService.checkOverLimit
// ---------------------------------------------------------------------------

describe('BillingService.checkOverLimit', () => {
  it('returns overLimit: false when no subscription exists', async () => {
    // Create a tenant with no subscription
    const bare = await prisma.tenant.create({
      data: { slug: `billing-nopkan-${Date.now()}`, name: 'No Plan Tenant' },
    })
    const svc = new BillingService(prisma, mockNotify)
    const result = await svc.checkOverLimit(bare.id)
    expect(result).toEqual({ overLimit: false, suspended: false })
    await prisma.tenant.delete({ where: { id: bare.id } })
  })

  it('sets overLimitSince when usage exceeds visitor limit', async () => {
    // The test tenant has visitorLimit=1000. We'll insert a DailyAnalytics row
    // with uniqueVisitors=1500 to simulate being over limit.
    const dateStr = new Date().toISOString().slice(0, 10)
    await prisma.dailyAnalytics.upsert({
      where: { tenantId_date: { tenantId, date: new Date(dateStr) } },
      create: { tenantId, date: new Date(dateStr), uniqueVisitors: 1500, pageViews: 5000 },
      update: { uniqueVisitors: 1500, pageViews: 5000 },
    })

    const svc = new BillingService(prisma, mockNotify)
    const result = await svc.checkOverLimit(tenantId)
    expect(result.overLimit).toBe(true)
    expect(result.suspended).toBe(false) // just went over — still in grace period

    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
    expect(tenant.overLimitSince).not.toBeNull()

    // Cleanup daily analytics row
    await prisma.dailyAnalytics.delete({
      where: { tenantId_date: { tenantId, date: new Date(dateStr) } },
    })
  })

  it('clears overLimitSince when usage drops back under limit', async () => {
    // Reset daily analytics so usage is 0 (under the 1000 limit)
    const svc = new BillingService(prisma, mockNotify)
    const result = await svc.checkOverLimit(tenantId)
    expect(result.overLimit).toBe(false)

    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
    expect(tenant.overLimitSince).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// InvoiceService.generateMonthlyInvoices
// ---------------------------------------------------------------------------

describe('InvoiceService.generateMonthlyInvoices', () => {
  it('creates an invoice for each active subscription', async () => {
    const svc = new InvoiceService(prisma)
    const result = await svc.generateMonthlyInvoices(new Date())
    expect(result.created).toBeGreaterThanOrEqual(1)

    const invoices = await prisma.invoice.findMany({ where: { tenantId } })
    expect(invoices.length).toBeGreaterThanOrEqual(1)
    expect(invoices[0]!.amount).toBe(149900)
    expect(invoices[0]!.status).toBe('open')
    expect(invoices[0]!.currency).toBe('NPR')
  })

  it('is idempotent — running again skips existing invoices', async () => {
    const svc = new InvoiceService(prisma)
    const result = await svc.generateMonthlyInvoices(new Date())
    // The invoice for this tenant's subscription this month already exists
    expect(result.skipped).toBeGreaterThanOrEqual(1)
  })
})

// ---------------------------------------------------------------------------
// InvoiceService.markPaid
// ---------------------------------------------------------------------------

describe('InvoiceService.markPaid', () => {
  it('marks an open invoice as paid', async () => {
    const svc = new InvoiceService(prisma)
    const invoices = await svc.listInvoices(tenantId)
    expect(invoices.length).toBeGreaterThanOrEqual(1)

    const inv = invoices[0]!
    await svc.markPaid(inv.id, tenantId, 'manual', 'test-ref-001', 'admin-user')

    const updated = await svc.getInvoice(inv.id, tenantId)
    expect(updated).not.toBeNull()
    expect(updated!.status).toBe('paid')
    expect(updated!.paymentMethod).toBe('manual')
    expect(updated!.paymentRef).toBe('test-ref-001')
    expect(updated!.paidAt).not.toBeNull()
  })

  it('throws 404 for invoice belonging to a different tenant', async () => {
    const svc = new InvoiceService(prisma)
    const invoices = await svc.listInvoices(tenantId)
    const inv = invoices[0]!

    await expect(svc.markPaid(inv.id, 'wrong-tenant-id', 'manual', 'ref')).rejects.toThrow(
      'Invoice not found',
    )
  })
})

// ---------------------------------------------------------------------------
// BillingService.getBillingSummary
// ---------------------------------------------------------------------------

describe('BillingService.getBillingSummary', () => {
  it('returns plan, subscription, usage, and tenant status', async () => {
    const svc = new BillingService(prisma, mockNotify)
    const summary = await svc.getBillingSummary(tenantId)

    expect(summary.plan).not.toBeNull()
    expect(summary.plan!.id).toBe(planId)
    expect(summary.subscription).not.toBeNull()
    expect(summary.subscription!.status).toBe('active')
    expect(summary.usage.uniqueVisitors).toBeGreaterThanOrEqual(0)
    expect(summary.tenant.status).toBe('active')
  })
})
