import fp from 'fastify-plugin'
import type { FastifyPluginAsync } from 'fastify'
import { getPrismaClient } from '../lib/prisma.js'

declare module 'fastify' {
  interface FastifyInstance {
    prisma: ReturnType<typeof getPrismaClient>
  }
}

const prismaPlugin: FastifyPluginAsync = async (server) => {
  const prisma = getPrismaClient()

  await prisma.$connect()

  server.decorate('prisma', prisma)

  server.addHook('onClose', async () => {
    await prisma.$disconnect()
  })
}

export default fp(prismaPlugin, { name: 'prisma' })
