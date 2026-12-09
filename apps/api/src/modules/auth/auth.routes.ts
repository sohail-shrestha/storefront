import type { FastifyInstance } from 'fastify'
import { AuthService } from './auth.service.js'
import { signupSchema, loginSchema, verifyEmailSchema, refreshSchema } from './auth.schemas.js'
import { requireAuth } from '../../plugins/auth.plugin.js'

export async function authRoutes(server: FastifyInstance): Promise<void> {
  const getService = () =>
    new AuthService(server.prisma, server.redis, server.notify, server.jwt.sign.bind(server.jwt))

  // POST /auth/staff/signup — tenant owner signs up
  server.post(
    '/auth/staff/signup',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const body = signupSchema.safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
      }
      const result = await getService().signup(body.data)
      return reply.status(201).send(result)
    },
  )

  // GET /auth/staff/verify-email?token=...
  server.get('/auth/staff/verify-email', async (request, reply) => {
    const query = verifyEmailSchema.safeParse(request.query)
    if (!query.success) {
      return reply.status(400).send({ error: 'Missing token' })
    }
    const result = await getService().verifyEmail(query.data.token)
    return reply.send(result)
  })

  // POST /auth/staff/login — requires tenant context
  server.post(
    '/auth/staff/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const tenant = request.tenant
      if (!tenant) {
        return reply.status(400).send({ error: 'Tenant not found' })
      }
      if (tenant.status === 'suspended') {
        return reply.status(503).send({ error: 'Store temporarily unavailable' })
      }

      const body = loginSchema.safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
      }

      const { accessToken, refreshToken } = await getService().login(
        tenant.id,
        body.data.email,
        body.data.password,
      )

      reply.setCookie('refreshToken', refreshToken, {
        httpOnly: true,
        path: '/',
        sameSite: 'lax',
        secure: process.env['NODE_ENV'] === 'production',
        maxAge: 7 * 24 * 60 * 60,
      })

      return reply.send({ accessToken })
    },
  )

  // POST /auth/staff/refresh
  server.post('/auth/staff/refresh', async (request, reply) => {
    const cookieToken = request.cookies['refreshToken']
    const bodyToken = refreshSchema.safeParse(request.body).data?.refreshToken
    const token = cookieToken ?? bodyToken

    if (!token) {
      return reply.status(401).send({ error: 'No refresh token provided' })
    }

    const { accessToken, refreshToken } = await getService().refresh(token)

    reply.setCookie('refreshToken', refreshToken, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: process.env['NODE_ENV'] === 'production',
      maxAge: 7 * 24 * 60 * 60,
    })

    return reply.send({ accessToken })
  })

  // POST /auth/staff/logout — requires auth
  server.post('/auth/staff/logout', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    await getService().logout(user.sub)
    reply.clearCookie('refreshToken', { path: '/' })
    return reply.send({ message: 'Logged out' })
  })
}
