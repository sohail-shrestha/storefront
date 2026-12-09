import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { CustomerService } from './customer.service.js'
import { requireAuth } from '../../plugins/auth.plugin.js'

const addressBodySchema = z.object({
  label: z.string().max(50).optional(),
  line1: z.string().min(1).max(200),
  line2: z.string().max(200).optional(),
  city: z.string().min(1).max(100),
  state: z.string().min(1).max(100),
  postalCode: z.string().min(1).max(20),
  country: z.string().length(2).toUpperCase().default('NP'),
  isDefault: z.boolean().optional(),
})

const updateAddressBodySchema = addressBodySchema.partial()
const addressIdParamSchema = z.object({ id: z.string().min(1) })

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  name: z.string().min(1).max(100),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

const resetRequestSchema = z.object({ email: z.string().email() })
const resetSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(128),
})
const verifySchema = z.object({ token: z.string().min(1) })
const refreshSchema = z.object({ refreshToken: z.string().optional() })

export async function customerRoutes(server: FastifyInstance): Promise<void> {
  const getService = () =>
    new CustomerService(
      server.prisma,
      server.redis,
      server.notify,
      server.jwt.sign.bind(server.jwt),
    )

  server.post(
    '/auth/customer/signup',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const tenant = request.tenant
      if (!tenant) return reply.status(400).send({ error: 'Tenant not found' })
      if (tenant.status === 'suspended') {
        return reply.status(503).send({ error: 'Store temporarily unavailable' })
      }

      const body = signupSchema.safeParse(request.body)
      if (!body.success)
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })

      const result = await getService().signup({ tenantId: tenant.id, ...body.data })
      return reply.status(201).send(result)
    },
  )

  server.get('/auth/customer/verify-email', async (request, reply) => {
    const query = verifySchema.safeParse(request.query)
    if (!query.success) return reply.status(400).send({ error: 'Missing token' })
    const result = await getService().verifyEmail(query.data.token)
    return reply.send(result)
  })

  server.post(
    '/auth/customer/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const tenant = request.tenant
      if (!tenant) return reply.status(400).send({ error: 'Tenant not found' })
      if (tenant.status === 'suspended') {
        return reply.status(503).send({ error: 'Store temporarily unavailable' })
      }

      const body = loginSchema.safeParse(request.body)
      if (!body.success)
        return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })

      const { accessToken, refreshToken } = await getService().login({
        tenantId: tenant.id,
        ...body.data,
      })

      reply.setCookie('customerRefreshToken', refreshToken, {
        httpOnly: true,
        path: '/',
        sameSite: 'lax',
        secure: process.env['NODE_ENV'] === 'production',
        maxAge: 7 * 24 * 60 * 60,
      })

      return reply.send({ accessToken })
    },
  )

  server.post('/auth/customer/refresh', async (request, reply) => {
    const cookieToken = request.cookies['customerRefreshToken']
    const bodyToken = refreshSchema.safeParse(request.body).data?.refreshToken
    const token = cookieToken ?? bodyToken
    if (!token) return reply.status(401).send({ error: 'No refresh token' })

    const { accessToken, refreshToken } = await getService().refresh(token)

    reply.setCookie('customerRefreshToken', refreshToken, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: process.env['NODE_ENV'] === 'production',
      maxAge: 7 * 24 * 60 * 60,
    })

    return reply.send({ accessToken })
  })

  server.post('/auth/customer/logout', { preHandler: [requireAuth] }, async (request, reply) => {
    await getService().logout(request.jwtUser!.sub)
    reply.clearCookie('customerRefreshToken', { path: '/' })
    return reply.send({ message: 'Logged out' })
  })

  server.post('/auth/customer/forgot-password', async (request, reply) => {
    const tenant = request.tenant
    if (!tenant) return reply.status(400).send({ error: 'Tenant not found' })
    const body = resetRequestSchema.safeParse(request.body)
    if (!body.success) return reply.status(400).send({ error: 'Validation error' })
    await getService().requestPasswordReset(tenant.id, body.data.email)
    return reply.send({ message: 'If that email exists, a reset link was sent.' })
  })

  server.post('/auth/customer/reset-password', async (request, reply) => {
    const body = resetSchema.safeParse(request.body)
    if (!body.success)
      return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
    const result = await getService().resetPassword(body.data.token, body.data.password)
    return reply.send(result)
  })

  server.get('/customer/profile', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })
    const profile = await getService().getProfile(user.sub, user.tenantId!)
    return reply.send(profile)
  })

  // ---- Address management ----

  server.get('/customer/addresses', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })
    return getService().listAddresses(user.sub, user.tenantId!)
  })

  server.post('/customer/addresses', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })
    const body = addressBodySchema.safeParse(request.body)
    if (!body.success)
      return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
    const d = body.data
    const address = await getService().createAddress(user.sub, user.tenantId!, {
      label: d.label ?? null,
      line1: d.line1,
      line2: d.line2 ?? null,
      city: d.city,
      state: d.state,
      postalCode: d.postalCode,
      country: d.country,
      isDefault: d.isDefault ?? false,
    })
    return reply.status(201).send(address)
  })

  server.patch('/customer/addresses/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = request.jwtUser!
    if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })
    const params = addressIdParamSchema.safeParse(request.params)
    if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
    const body = updateAddressBodySchema.safeParse(request.body)
    if (!body.success)
      return reply.status(400).send({ error: 'Validation error', details: body.error.flatten() })
    const d = body.data
    return getService().updateAddress(params.data.id, user.sub, user.tenantId!, {
      ...(d.label !== undefined ? { label: d.label ?? null } : {}),
      ...(d.line1 !== undefined ? { line1: d.line1 } : {}),
      ...(d.line2 !== undefined ? { line2: d.line2 ?? null } : {}),
      ...(d.city !== undefined ? { city: d.city } : {}),
      ...(d.state !== undefined ? { state: d.state } : {}),
      ...(d.postalCode !== undefined ? { postalCode: d.postalCode } : {}),
      ...(d.country !== undefined ? { country: d.country } : {}),
      ...(d.isDefault !== undefined ? { isDefault: d.isDefault } : {}),
    })
  })

  server.delete(
    '/customer/addresses/:id',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const user = request.jwtUser!
      if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })
      const params = addressIdParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      await getService().deleteAddress(params.data.id, user.sub, user.tenantId!)
      return reply.status(204).send()
    },
  )

  server.put(
    '/customer/addresses/:id/default',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const user = request.jwtUser!
      if (user.type !== 'customer') return reply.status(403).send({ error: 'Forbidden' })
      const params = addressIdParamSchema.safeParse(request.params)
      if (!params.success) return reply.status(400).send({ error: 'Invalid id' })
      return getService().setDefaultAddress(params.data.id, user.sub, user.tenantId!)
    },
  )
}
