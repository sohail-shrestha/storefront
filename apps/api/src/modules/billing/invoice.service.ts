import type { PrismaClient } from '@prisma/client'
import { createHmac } from 'crypto'
import { PlatformSettingService } from './billing.service.js'

// ---------------------------------------------------------------------------
// InvoiceService
// ---------------------------------------------------------------------------

export class InvoiceService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Generate monthly invoices for all tenants with active subscriptions.
   * Called by BullMQ on 1st of each month.
   * Idempotent — skips if invoice for period already exists.
   */
  async generateMonthlyInvoices(month: Date): Promise<{ created: number; skipped: number }> {
    const periodStart = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1))
    const periodEnd = new Date(
      Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0, 23, 59, 59),
    )
    const dueDate = new Date(periodEnd.getTime() + 7 * 24 * 60 * 60 * 1000)

    const subs = await this.prisma.tenantSubscription.findMany({
      where: { status: 'active' },
      include: { plan: true },
    })

    let created = 0
    let skipped = 0

    for (const sub of subs) {
      // Check if invoice already exists for this period
      const existing = await this.prisma.invoice.findFirst({
        where: { tenantId: sub.tenantId, subscriptionId: sub.id, periodStart },
      })
      if (existing) {
        skipped++
        continue
      }

      // Free plans: generate a paid $0 invoice (for record-keeping)
      const status = sub.plan.priceNPR === 0 ? 'paid' : 'open'
      await this.prisma.invoice.create({
        data: {
          tenantId: sub.tenantId,
          subscriptionId: sub.id,
          amount: sub.plan.priceNPR,
          currency: 'NPR',
          status,
          periodStart,
          periodEnd,
          dueDate,
          paidAt: sub.plan.priceNPR === 0 ? new Date() : null,
          paymentMethod: sub.plan.priceNPR === 0 ? 'free' : null,
        },
      })
      created++
    }

    return { created, skipped }
  }

  async listInvoices(tenantId: string) {
    return this.prisma.invoice.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    })
  }

  async getInvoice(id: string, tenantId: string) {
    const invoice = await this.prisma.invoice.findUnique({ where: { id } })
    if (!invoice || invoice.tenantId !== tenantId) return null
    return invoice
  }

  /**
   * Generate eSewa form parameters for invoice payment.
   * Uses PLATFORM eSewa credentials from PlatformSetting.
   * Amount is in rupees (NPR), eSewa expects decimal strings.
   */
  async createEsewaPayParams(
    invoiceId: string,
    tenantId: string,
    successUrl: string,
    failureUrl: string,
  ) {
    const invoice = await this.getInvoice(invoiceId, tenantId)
    if (!invoice) throw Object.assign(new Error('Invoice not found'), { statusCode: 404 })
    if (invoice.status === 'paid') {
      throw Object.assign(new Error('Invoice already paid'), { statusCode: 400 })
    }

    const settings = new PlatformSettingService(this.prisma)
    const merchantCode = await settings.get('platform_esewa_merchant_code', '')
    const secretKey = await settings.get('platform_esewa_secret_key', '')

    if (!merchantCode || !secretKey) {
      throw Object.assign(new Error('Platform eSewa credentials not configured'), {
        statusCode: 503,
      })
    }

    const totalAmount = (invoice.amount / 100).toFixed(2) // paisa → rupees
    const transactionUuid = `inv-${invoiceId.slice(0, 8)}-${Date.now()}`

    const message = `total_amount=${totalAmount},transaction_uuid=${transactionUuid},product_code=${merchantCode}`
    const signature = createHmac('sha256', secretKey).update(message).digest('base64')

    return {
      amount: totalAmount,
      taxAmount: '0',
      totalAmount,
      transactionUuid,
      productCode: merchantCode,
      productServiceCharge: '0',
      productDeliveryCharge: '0',
      successUrl,
      failureUrl,
      signedFieldNames: 'total_amount,transaction_uuid,product_code',
      signature,
    }
  }

  /**
   * Verify eSewa payment for an invoice.
   * Calls eSewa's status-check API, then marks invoice as paid.
   */
  async verifyEsewaPayment(
    invoiceId: string,
    tenantId: string,
    transactionUuid: string,
  ): Promise<{ verified: boolean }> {
    const invoice = await this.getInvoice(invoiceId, tenantId)
    if (!invoice) throw Object.assign(new Error('Invoice not found'), { statusCode: 404 })
    if (invoice.status === 'paid') return { verified: true }

    const settings = new PlatformSettingService(this.prisma)
    const merchantCode = await settings.get('platform_esewa_merchant_code', '')
    const totalAmount = (invoice.amount / 100).toFixed(2)

    const url = new URL('https://rc.esewa.com.np/api/epay/transaction/status/')
    url.searchParams.set('product_code', merchantCode)
    url.searchParams.set('total_amount', totalAmount)
    url.searchParams.set('transaction_uuid', transactionUuid)

    const res = await fetch(url.toString())
    if (!res.ok) throw Object.assign(new Error('eSewa status check failed'), { statusCode: 502 })

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = (await res.json()) as any
    if (data.status !== 'COMPLETE') return { verified: false }

    await this.markPaid(invoiceId, tenantId, 'esewa', transactionUuid)
    return { verified: true }
  }

  /** Mark an invoice as paid (used by admin and by payment verification). */
  async markPaid(
    invoiceId: string,
    tenantId: string,
    method: string,
    ref: string,
    paidBy?: string,
  ): Promise<void> {
    const invoice = await this.getInvoice(invoiceId, tenantId)
    if (!invoice) throw Object.assign(new Error('Invoice not found'), { statusCode: 404 })

    await this.prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: 'paid',
        paidAt: new Date(),
        paymentMethod: method,
        paymentRef: ref,
        paidBy: paidBy ?? null,
      },
    })
  }
}
