/**
 * Auth flow tests — tenant staff signup → verify → login → refresh → logout.
 * Integration tests against real DB and Redis.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { buildServer } from '../server.js'

type Server = Awaited<ReturnType<typeof buildServer>>
let server: Server
const slug = `test-auth-${Date.now()}`

beforeAll(async () => {
  server = await buildServer()
  await server.ready()
})

afterAll(async () => {
  // Clean up test tenant
  await server.prisma.tenant.deleteMany({ where: { slug } })
  await server.close()
})

describe('Tenant staff auth flow', () => {
  let verificationToken: string
  let accessToken: string
  let refreshToken: string

  it('POST /auth/staff/signup creates tenant and sends verification', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/auth/staff/signup',
      body: {
        tenantName: 'Auth Test Store',
        tenantSlug: slug,
        ownerName: 'Test Owner',
        ownerEmail: 'owner@auth-test.local',
        password: 'password123',
      },
    })
    expect(res.statusCode).toBe(201)
    expect(res.json<{ message: string }>().message).toContain('Verification')

    // Grab token from DB for the next step
    const user = await server.prisma.staffUser.findFirst({
      where: { email: 'owner@auth-test.local' },
    })
    expect(user).not.toBeNull()
    expect(user!.emailVerificationToken).not.toBeNull()
    verificationToken = user!.emailVerificationToken!
  })

  it('GET /auth/staff/verify-email verifies the token', async () => {
    const res = await server.inject({
      method: 'GET',
      url: `/auth/staff/verify-email?token=${verificationToken}`,
    })
    expect(res.statusCode).toBe(200)
    expect(res.json<{ message: string }>().message).toContain('verified')
  })

  it('POST /auth/staff/login succeeds for verified user (via X-Tenant-Slug header)', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/auth/staff/login',
      headers: { 'x-tenant-slug': slug },
      body: { email: 'owner@auth-test.local', password: 'password123' },
    })
    expect(res.statusCode).toBe(200)
    const body = res.json<{ accessToken: string }>()
    expect(body.accessToken).toBeTruthy()
    accessToken = body.accessToken

    // Grab refreshToken from cookie
    const setCookie = res.headers['set-cookie']
    const cookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : (setCookie ?? '')
    const match = /refreshToken=([^;]+)/.exec(cookieStr)
    expect(match).not.toBeNull()
    refreshToken = match![1]!
  })

  it('POST /auth/staff/refresh issues a new access token', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/auth/staff/refresh',
      body: { refreshToken },
    })
    expect(res.statusCode).toBe(200)
    const body = res.json<{ accessToken: string }>()
    expect(body.accessToken).toBeTruthy()

    // Update tokens for logout test
    accessToken = body.accessToken
    const setCookie = res.headers['set-cookie']
    const cookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : (setCookie ?? '')
    const match = /refreshToken=([^;]+)/.exec(cookieStr)
    if (match) refreshToken = match[1]!
  })

  it('POST /auth/staff/logout invalidates the session', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/auth/staff/logout',
      headers: { authorization: `Bearer ${accessToken}` },
    })
    expect(res.statusCode).toBe(200)
  })

  it('POST /auth/staff/refresh fails after logout', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/auth/staff/refresh',
      body: { refreshToken },
    })
    expect(res.statusCode).toBe(401)
  })
})

describe('Signup validation', () => {
  it('rejects reserved slug', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/auth/staff/signup',
      body: {
        tenantName: 'Admin Store',
        tenantSlug: 'admin',
        ownerName: 'Owner',
        ownerEmail: 'owner@test.local',
        password: 'password123',
      },
    })
    expect(res.statusCode).toBe(400)
  })

  it('rejects duplicate slug', async () => {
    // The slug was created in the first test suite
    const res = await server.inject({
      method: 'POST',
      url: '/auth/staff/signup',
      body: {
        tenantName: 'Duplicate',
        tenantSlug: slug,
        ownerName: 'Owner',
        ownerEmail: 'owner2@test.local',
        password: 'password123',
      },
    })
    expect(res.statusCode).toBe(409)
  })
})

describe('Login before email verification', () => {
  const unverifiedSlug = `unverified-${Date.now()}`

  afterAll(async () => {
    await server.prisma.tenant.deleteMany({ where: { slug: unverifiedSlug } })
  })

  it('signup succeeds', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/auth/staff/signup',
      body: {
        tenantName: 'Unverified Store',
        tenantSlug: unverifiedSlug,
        ownerName: 'Unverified Owner',
        ownerEmail: 'unverified@test.local',
        password: 'password123',
      },
    })
    expect(res.statusCode).toBe(201)
  })

  it('login fails with 403 before email verification', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/auth/staff/login',
      headers: { 'x-tenant-slug': unverifiedSlug },
      body: { email: 'unverified@test.local', password: 'password123' },
    })
    expect(res.statusCode).toBe(403)
  })
})
