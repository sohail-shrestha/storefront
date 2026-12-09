import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { BillingService } from './billing.service.js'
import { InvoiceService } from './invoice.service.js'
import { requireAuth, requirePermissions } from '../../plugins/auth.plugin.js'

const esewaVerifyQuery = z.object({
  invoiceId: z.string().uuid(),
  transaction_uuid: z.string().min(1),
})

const esewaPayBody = z.object({
  successUrl: z.string().url(),
  failureUrl: z.string().url(),
})

// eslint-disable-next-line @typescript-eslint/require-await
export async function billingRoutes(server: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------------------
  // Staff — billing dashboard
  // -------------------------------------------------------------------------

  server.get(
    '/staff/billing',
    { preHandler: [requireAuth, requirePermissions('billing:manage')] },
    async (request, reply) => {
      if (!request.tenant) return reply.code(400).send({ error: 'Tenant context required' })
      const svc = new BillingService(server.prisma, server.notify)
      return svc.getBillingSummary(request.tenant.id)
    },
  )

  server.get(
    '/staff/billing/invoices',
    { preHandler: [requireAuth, requirePermissions('billing:manage')] },
    async (request, reply) => {
      if (!request.tenant) return reply.code(400).send({ error: 'Tenant context required' })
      const svc = new InvoiceService(server.prisma)
      return svc.listInvoices(request.tenant.id)
    },
  )

  server.get(
    '/staff/billing/invoices/:id',
    { preHandler: [requireAuth, requirePermissions('billing:manage')] },
    async (request, reply) => {
      if (!request.tenant) return reply.code(400).send({ error: 'Tenant context required' })
      const params = request.params as { id: string }
      const svc = new InvoiceService(server.prisma)
      const invoice = await svc.getInvoice(params.id, request.tenant.id)
      if (!invoice) return reply.code(404).send({ error: 'Invoice not found' })
      return invoice
    },
  )

  /**
   * Returns eSewa form parameters for the tenant to pay an invoice via
   * the platform's eSewa merchant account.
   */
  server.post(
    '/staff/billing/invoices/:id/pay/esewa',
    { preHandler: [requireAuth, requirePermissions('billing:manage')] },
    async (request, reply) => {
      if (!request.tenant) return reply.code(400).send({ error: 'Tenant context required' })
      const params = request.params as { id: string }
      const body = esewaPayBody.parse(request.body)
      const svc = new InvoiceService(server.prisma)
      return svc.createEsewaPayParams(
        params.id,
        request.tenant.id,
        body.successUrl,
        body.failureUrl,
      )
    },
  )

  /**
   * Called by the admin SPA after eSewa redirects back.
   * Verifies payment server-side and marks invoice as paid.
   */
  server.get(
    '/staff/billing/esewa/verify',
    { preHandler: [requireAuth, requirePermissions('billing:manage')] },
    async (request, reply) => {
      if (!request.tenant) return reply.code(400).send({ error: 'Tenant context required' })
      const query = esewaVerifyQuery.parse(request.query)
      const svc = new InvoiceService(server.prisma)
      const result = await svc.verifyEsewaPayment(
        query.invoiceId,
        request.tenant.id,
        query.transaction_uuid,
      )
      if (result.verified) {
        const billingService = new BillingService(server.prisma, server.notify)
        const tenant = await server.prisma.tenant.findUnique({
          where: { id: request.tenant.id },
          select: { status: true },
        })
        if (tenant?.status === 'suspended') {
          await billingService.reactivateTenant(request.tenant.id)
        }
      }
      return result
    },
  )
}
