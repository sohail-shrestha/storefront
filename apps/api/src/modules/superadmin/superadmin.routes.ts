import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { SuperAdminService } from './superadmin.service.js'
import { requireAuth } from '../../plugins/auth.plugin.js'
import type { JwtPayload } from '../../plugins/auth.plugin.js'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

const refreshSchema = z.object({
  refreshToken: z.string().optional(),
})

/** Guard: request.jwtUser must have type 'superadmin'. */
async function requireSuperAdmin(
  request: Parameters<typeof requireAuth>[0],
  reply: Parameters<typeof requireAuth>[1],
) {
  await requireAuth(request, reply)
  const user = request.jwtUser as JwtPayload | null
  if (!user || user.type !== 'superadmin') {
    await reply.status(403).send({ error: 'Forbidden' })
  }
}

export async function superAdminRoutes(server: FastifyInstance): Promise<void> {
  const getService = () =>
    new SuperAdminService(server.prisma, server.redis, server.jwt.sign.bind(server.jwt))

  // POST /superadmin/auth/login
  server.post('/superadmin/auth/login', async (request, reply) => {
    const body = loginSchema.safeParse(request.body)
    if (!body.success) {
      return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
    }

    const { accessToken, refreshToken } = await getService().login(
      body.data.email,
      body.data.password,
    )

    reply.setCookie('saRefreshToken', refreshToken, {
      httpOnly: true,
      path: '/superadmin',
      sameSite: 'lax',
      secure: process.env['NODE_ENV'] === 'production',
      maxAge: 7 * 24 * 60 * 60,
    })

    return reply.send({ accessToken })
  })

  // POST /superadmin/auth/refresh
  server.post('/superadmin/auth/refresh', async (request, reply) => {
    const cookieToken = request.cookies['saRefreshToken']
    const bodyToken = refreshSchema.safeParse(request.body).data?.refreshToken
    const token = cookieToken ?? bodyToken

    if (!token) return reply.status(401).send({ error: 'No refresh token provided' })

    const { accessToken, refreshToken } = await getService().refresh(token)

    reply.setCookie('saRefreshToken', refreshToken, {
      httpOnly: true,
      path: '/superadmin',
      sameSite: 'lax',
      secure: process.env['NODE_ENV'] === 'production',
      maxAge: 7 * 24 * 60 * 60,
    })

    return reply.send({ accessToken })
  })

  // POST /superadmin/auth/logout
  server.post(
    '/superadmin/auth/logout',
    { preHandler: [requireSuperAdmin] },
    async (request, reply) => {
      await getService().logout(request.jwtUser!.sub)
      reply.clearCookie('saRefreshToken', { path: '/superadmin' })
      return reply.send({ message: 'Logged out' })
    },
  )

  // GET /superadmin/tenants — list all tenants
  server.get('/superadmin/tenants', { preHandler: [requireSuperAdmin] }, async (request, reply) => {
    const query = request.query as { page?: string; limit?: string; status?: string }
    const page = Math.max(1, parseInt(query.page ?? '1', 10))
    const limit = Math.min(100, Math.max(1, parseInt(query.limit ?? '20', 10)))
    const result = await getService().listTenants({ page, limit, status: query.status })
    return reply.send(result)
  })
}
