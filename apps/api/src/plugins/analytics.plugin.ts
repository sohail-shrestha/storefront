import fp from 'fastify-plugin'
import type { FastifyPluginAsync } from 'fastify'
import { Queue, Worker } from 'bullmq'
import { getRedisConnectionOptions } from '../lib/redis.js'
import { rollupAllTenants } from '../modules/analytics/analytics.service.js'
import { toDateStr } from '../modules/analytics/analytics.utils.js'

const QUEUE_NAME = 'analytics-rollup'

// eslint-disable-next-line @typescript-eslint/require-await
const analyticsPlugin: FastifyPluginAsync = async (server) => {
  const connection = getRedisConnectionOptions()

  const queue = new Queue(QUEUE_NAME, { connection })

  // Schedule a repeatable daily rollup at 00:05 UTC
  await queue.upsertJobScheduler('daily-rollup', { pattern: '5 0 * * *' }, { name: 'rollup' })

  const worker = new Worker(
    QUEUE_NAME,
    async () => {
      // Roll up yesterday (UTC)
      const yesterday = new Date()
      yesterday.setUTCDate(yesterday.getUTCDate() - 1)
      server.log.info({ date: toDateStr(yesterday) }, 'analytics rollup started')
      await rollupAllTenants(server.prisma, server.redis, yesterday)
      server.log.info({ date: toDateStr(yesterday) }, 'analytics rollup complete')
    },
    { connection },
  )

  server.addHook('onClose', async () => {
    await worker.close()
    await queue.close()
  })
}

export default fp(analyticsPlugin, { name: 'analytics', dependencies: ['redis', 'prisma'] })
