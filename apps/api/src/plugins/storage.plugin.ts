import fp from 'fastify-plugin'
import multipart from '@fastify/multipart'
import type { FastifyPluginAsync } from 'fastify'
import { createStorageService, type StorageService } from '../services/storage/index.js'

declare module 'fastify' {
  interface FastifyInstance {
    storage: StorageService
  }
}

const storagePlugin: FastifyPluginAsync = async (server) => {
  await server.register(multipart, {
    limits: {
      fileSize: 10 * 1024 * 1024, // 10 MB per file
      files: 10,
    },
  })

  const storage = createStorageService()
  server.decorate('storage', storage)
}

export default fp(storagePlugin, { name: 'storage' })
