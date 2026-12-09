import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { StaffService } from './staff.service.js'
import { requireAuth, requirePermissions } from '../../plugins/auth.plugin.js'

const inviteSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
  roleId: z.string().uuid(),
})

const acceptInviteSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(128),
  name: z.string().min(1).max(100).optional(),
})

export async function staffRoutes(server: FastifyInstance): Promise<void> {
  const getService = () =>
    new StaffService(server.prisma, server.redis, server.notify, server.jwt.sign.bind(server.jwt))

  // POST /staff/invite — invite a new staff member (requires staff:manage permission)
  server.post(
    '/staff/invite',
    { preHandler: [requireAuth, requirePermissions('staff:manage')] },
    async (request, reply) => {
      const tenant = request.tenant
      if (!tenant) return reply.status(400).send({ error: 'Tenant required' })

      const body = inviteSchema.safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
      }

      const result = await getService().invite({
        tenantId: tenant.id,
        inviterName: request.jwtUser!.sub,
        tenantName: tenant.name,
        ...body.data,
      })
      return reply.status(201).send(result)
    },
  )

  // POST /auth/staff/accept-invite — accept invite and set password
  server.post('/auth/staff/accept-invite', async (request, reply) => {
    const body = acceptInviteSchema.safeParse(request.body)
    if (!body.success) {
      return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
    }

    const { accessToken, refreshToken } = await getService().acceptInvite(body.data)

    reply.setCookie('refreshToken', refreshToken, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: process.env['NODE_ENV'] === 'production',
      maxAge: 7 * 24 * 60 * 60,
    })

    return reply.send({ accessToken })
  })

  // GET /staff — list all staff for the tenant
  server.get(
    '/staff',
    { preHandler: [requireAuth, requirePermissions('staff:manage')] },
    async (request, reply) => {
      const tenant = request.tenant
      if (!tenant) return reply.status(400).send({ error: 'Tenant required' })

      const staff = await getService().listStaff(tenant.id)
      return reply.send({ staff })
    },
  )

  // GET /staff/roles — list roles for the tenant
  server.get('/staff/roles', { preHandler: [requireAuth] }, async (request, reply) => {
    const tenant = request.tenant
    if (!tenant) return reply.status(400).send({ error: 'Tenant required' })

    const roles = await getService().listRoles(tenant.id)
    return reply.send({ roles })
  })

  // DELETE /staff/:staffId — deactivate a staff member
  server.delete(
    '/staff/:staffId',
    { preHandler: [requireAuth, requirePermissions('staff:manage')] },
    async (request, reply) => {
      const tenant = request.tenant
      if (!tenant) return reply.status(400).send({ error: 'Tenant required' })

      const { staffId } = request.params as { staffId: string }
      await getService().deactivateStaff(tenant.id, staffId)
      return reply.status(204).send()
    },
  )
}
