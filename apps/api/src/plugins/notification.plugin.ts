import fp from 'fastify-plugin'
import type { FastifyPluginAsync } from 'fastify'
import { createNotificationService } from '../services/notification/index.js'
import type { NotificationService } from '../services/notification/index.js'

declare module 'fastify' {
  interface FastifyInstance {
    notify: NotificationService
  }
}

const notificationPlugin: FastifyPluginAsync = async (server) => {
  server.decorate('notify', createNotificationService())
}

export default fp(notificationPlugin, { name: 'notification' })
