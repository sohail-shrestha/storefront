import fp from 'fastify-plugin'
import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify'
import fastifyJwt from '@fastify/jwt'
import fastifyCookie from '@fastify/cookie'
import type { TokenUserType } from '../lib/tokens.js'

export interface JwtPayload {
  sub: string // userId
  tenantId: string | null
  type: TokenUserType
  permissions?: string[]
  iat?: number
  exp?: number
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtPayload
    user: JwtPayload
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    jwtUser: JwtPayload | null
  }
}

const authPlugin: FastifyPluginAsync = async (server) => {
  const secret = process.env['JWT_SECRET']
  if (!secret) throw new Error('JWT_SECRET env var is required')

  await server.register(fastifyCookie)
  await server.register(fastifyJwt, {
    secret,
    sign: { expiresIn: '15m' },
  })

  // Decorate request with jwtUser (null by default; set by requireAuth hooks)
  server.decorateRequest('jwtUser', null)
}

/**
 * Verifies the JWT from Authorization header or the access_token cookie.
 * Sets request.jwtUser on success. Throws 401 on failure.
 */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await request.jwtVerify()
    request.jwtUser = request.user as JwtPayload
  } catch {
    await reply.status(401).send({ error: 'Unauthorized' })
  }
}

/**
 * Builds a preHandler that checks the authenticated user has ALL of the given
 * permissions. Must be used after requireAuth.
 */
export function requirePermissions(...permissions: string[]) {
  return async function (request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const user = request.jwtUser
    if (!user) {
      await reply.status(401).send({ error: 'Unauthorized' })
      return
    }
    const userPerms = new Set(user.permissions ?? [])
    const missing = permissions.filter((p) => !userPerms.has(p))
    if (missing.length > 0) {
      await reply.status(403).send({ error: 'Forbidden', missing })
    }
  }
}

export default fp(authPlugin, { name: 'auth' })
