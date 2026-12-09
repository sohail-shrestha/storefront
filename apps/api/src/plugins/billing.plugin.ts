import fp from 'fastify-plugin'
import type { FastifyPluginAsync } from 'fastify'
import { Queue, Worker } from 'bullmq'
import { getRedisConnectionOptions } from '../lib/redis.js'
import { BillingService } from '../modules/billing/billing.service.js'
import { InvoiceService } from '../modules/billing/invoice.service.js'

const DAILY_QUEUE = 'billing-daily'
const MONTHLY_QUEUE = 'billing-monthly'

// eslint-disable-next-line @typescript-eslint/require-await
const billingPlugin: FastifyPluginAsync = async (server) => {
  const connection = getRedisConnectionOptions()

  // ---- Daily queue: over-limit + unpaid invoice checks ----
  const dailyQueue = new Queue(DAILY_QUEUE, { connection })
  await dailyQueue.upsertJobScheduler(
    'daily-billing-check',
    { pattern: '0 2 * * *' }, // 02:00 UTC
    { name: 'check' },
  )

  const dailyWorker = new Worker(
    DAILY_QUEUE,
    async () => {
      server.log.info('billing daily check started')
      const billingService = new BillingService(server.prisma, server.notify)
      const tenants = await server.prisma.tenant.findMany({
        where: { status: 'active' },
        select: { id: true },
      })
      await Promise.allSettled(
        tenants.map(async (t) => {
          await billingService.checkOverLimit(t.id)
          await billingService.checkUnpaidInvoices(t.id)
        }),
      )
      server.log.info(`billing daily check complete — ${tenants.length} tenants checked`)
    },
    { connection },
  )

  // ---- Monthly queue: invoice generation ----
  const monthlyQueue = new Queue(MONTHLY_QUEUE, { connection })
  await monthlyQueue.upsertJobScheduler(
    'monthly-invoice-gen',
    { pattern: '30 0 1 * *' }, // 00:30 UTC on the 1st of each month
    { name: 'generate' },
  )

  const monthlyWorker = new Worker(
    MONTHLY_QUEUE,
    async () => {
      server.log.info('monthly invoice generation started')
      const invoiceService = new InvoiceService(server.prisma)
      const result = await invoiceService.generateMonthlyInvoices(new Date())
      server.log.info(result, 'monthly invoice generation complete')
    },
    { connection },
  )

  server.addHook('onClose', async () => {
    await dailyWorker.close()
    await monthlyWorker.close()
    await dailyQueue.close()
    await monthlyQueue.close()
  })
}

export default fp(billingPlugin, {
  name: 'billing',
  dependencies: ['redis', 'prisma', 'notification'],
})
