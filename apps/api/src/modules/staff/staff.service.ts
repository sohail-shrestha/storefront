import type { PrismaClient } from '../../lib/prisma.js'
import type { Redis } from '../../lib/redis.js'
import type { FastifyInstance } from 'fastify'
import { hashPassword, generateToken } from '../../lib/crypto.js'
import { createTrackedRefreshToken } from '../../lib/tokens.js'
import type { NotificationService } from '../../services/notification/index.js'

export class StaffService {
  constructor(
    private prisma: PrismaClient,
    private redis: Redis,
    private notify: NotificationService,
    private jwtSign: FastifyInstance['jwt']['sign'],
  ) {}

  async invite(params: {
    tenantId: string
    inviterName: string
    tenantName: string
    email: string
    name: string
    roleId: string
  }): Promise<{ message: string }> {
    // Verify role belongs to tenant
    const role = await this.prisma.role.findFirst({
      where: { id: params.roleId, tenantId: params.tenantId },
    })
    if (!role) {
      throw Object.assign(new Error('Role not found'), { statusCode: 404 })
    }

    // Check no active user with this email
    const existing = await this.prisma.staffUser.findFirst({
      where: { tenantId: params.tenantId, email: params.email },
    })
    if (existing) {
      throw Object.assign(new Error('User with this email already exists'), { statusCode: 409 })
    }

    const inviteToken = generateToken(32)
    const inviteExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days

    await this.prisma.staffUser.create({
      data: {
        tenantId: params.tenantId,
        email: params.email,
        name: params.name,
        roleId: params.roleId,
        inviteToken,
        inviteExpiresAt: inviteExpiry,
        // No password yet — set when invite is accepted
      },
    })

    const inviteUrl = `${process.env['API_BASE_URL'] ?? 'http://localhost:3001'}/auth/staff/accept-invite?token=${inviteToken}`

    await this.notify.send({
      channel: 'email',
      to: params.email,
      template: 'staff_invite',
      data: {
        name: params.name,
        tenantName: params.tenantName,
        role: role.name,
        inviteUrl,
      },
    })

    return { message: 'Invitation sent.' }
  }

  async acceptInvite(params: {
    token: string
    password: string
    name?: string | undefined
  }): Promise<{
    accessToken: string
    refreshToken: string
  }> {
    const user = await this.prisma.staffUser.findFirst({
      where: {
        inviteToken: params.token,
        inviteExpiresAt: { gt: new Date() },
      },
      include: { role: { include: { permissions: true } } },
    })

    if (!user) {
      throw Object.assign(new Error('Invalid or expired invite token'), { statusCode: 400 })
    }

    const passwordHash = await hashPassword(params.password)

    await this.prisma.staffUser.update({
      where: { id: user.id },
      data: {
        passwordHash,
        name: params.name ?? user.name,
        emailVerifiedAt: new Date(), // invite = implicit email verification
        inviteToken: null,
        inviteExpiresAt: null,
      },
    })

    const permissions = user.role.permissions.map((p) => p.permission)

    const accessToken = this.jwtSign({
      sub: user.id,
      tenantId: user.tenantId,
      type: 'staff',
      permissions,
    })

    const refreshToken = await createTrackedRefreshToken(this.redis, {
      userId: user.id,
      tenantId: user.tenantId,
      type: 'staff',
    })

    return { accessToken, refreshToken }
  }

  async listStaff(tenantId: string): Promise<object[]> {
    return this.prisma.staffUser.findMany({
      where: { tenantId },
      select: {
        id: true,
        email: true,
        name: true,
        isActive: true,
        emailVerifiedAt: true,
        createdAt: true,
        role: { select: { id: true, name: true } },
      },
    })
  }

  async listRoles(tenantId: string): Promise<object[]> {
    return this.prisma.role.findMany({
      where: { tenantId },
      select: {
        id: true,
        name: true,
        isSystem: true,
        permissions: { select: { permission: true } },
      },
    })
  }

  async deactivateStaff(tenantId: string, staffId: string): Promise<void> {
    const user = await this.prisma.staffUser.findFirst({
      where: { id: staffId, tenantId },
      include: { role: true },
    })
    if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 })
    if (user.role.name === 'Owner') {
      throw Object.assign(new Error('Cannot deactivate the store owner'), { statusCode: 400 })
    }
    await this.prisma.staffUser.update({
      where: { id: staffId },
      data: { isActive: false },
    })
  }
}
