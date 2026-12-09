import { Redis } from 'ioredis'

let _redis: Redis | null = null

export function getRedisClient(): Redis {
  if (!_redis) {
    const url = process.env['REDIS_URL'] ?? 'redis://localhost:6379'
    _redis = new Redis(url, {
      maxRetriesPerRequest: 3,
      lazyConnect: false,
      enableReadyCheck: true,
    })
    _redis.on('error', (err: unknown) => {
      // Log but do not crash — Fastify logger picks this up in the plugin
      console.error('[Redis] connection error', err)
    })
  }
  return _redis
}

export { Redis }
