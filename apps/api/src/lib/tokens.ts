import type { Redis } from 'ioredis'
import { generateToken } from './crypto.js'

const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60 // 7 days

export type TokenUserType = 'staff' | 'customer' | 'superadmin'

export interface RefreshTokenPayload {
  userId: string
  tenantId: string | null
  type: TokenUserType
}

/** Stores a refresh token in Redis and returns the opaque token string. */
export async function createRefreshToken(
  redis: Redis,
  payload: RefreshTokenPayload,
): Promise<string> {
  const token = generateToken(40)
  const key = `refresh:${token}`
  await redis.set(key, JSON.stringify(payload), 'EX', REFRESH_TOKEN_TTL_SECONDS)
  return token
}

/** Validates and consumes a refresh token (single-use rotation). */
export async function consumeRefreshToken(
  redis: Redis,
  token: string,
): Promise<RefreshTokenPayload | null> {
  const key = `refresh:${token}`
  const raw = await redis.get(key)
  if (!raw) return null
  await redis.del(key)
  return JSON.parse(raw) as RefreshTokenPayload
}

/** Revokes a refresh token without consuming it (used on logout). */
export async function revokeRefreshToken(redis: Redis, token: string): Promise<void> {
  await redis.del(`refresh:${token}`)
}

/** Revokes all refresh tokens for a user (all sessions). */
export async function revokeAllRefreshTokensForUser(redis: Redis, userId: string): Promise<void> {
  // We track user → tokens via a Redis set for mass revocation
  const setKey = `user_tokens:${userId}`
  const tokens = await redis.smembers(setKey)
  if (tokens.length > 0) {
    const pipeline = redis.pipeline()
    for (const token of tokens) {
      pipeline.del(`refresh:${token}`)
    }
    pipeline.del(setKey)
    await pipeline.exec()
  }
}

/** Stores a refresh token and links it to the user for mass-revocation support. */
export async function createTrackedRefreshToken(
  redis: Redis,
  payload: RefreshTokenPayload,
): Promise<string> {
  const token = generateToken(40)
  const key = `refresh:${token}`
  const setKey = `user_tokens:${payload.userId}`

  const pipeline = redis.pipeline()
  pipeline.set(key, JSON.stringify(payload), 'EX', REFRESH_TOKEN_TTL_SECONDS)
  pipeline.sadd(setKey, token)
  pipeline.expire(setKey, REFRESH_TOKEN_TTL_SECONDS)
  await pipeline.exec()

  return token
}

/** Validates and rotates a tracked refresh token. */
export async function rotateTrackedRefreshToken(
  redis: Redis,
  oldToken: string,
): Promise<{ payload: RefreshTokenPayload; newToken: string } | null> {
  const key = `refresh:${oldToken}`
  const raw = await redis.get(key)
  if (!raw) return null

  const payload = JSON.parse(raw) as RefreshTokenPayload
  await redis.del(key)

  // Remove old token from user set
  await redis.srem(`user_tokens:${payload.userId}`, oldToken)

  // Issue new token
  const newToken = await createTrackedRefreshToken(redis, payload)
  return { payload, newToken }
}
