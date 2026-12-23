import type { FastifyInstance } from 'fastify'
import { generateToken, hashPassword, verifyPassword } from '../../lib/crypto.js'
import type { PrismaClient } from '../../lib/prisma.js'
import type { Redis } from '../../lib/redis.js'
import {
  createTrackedRefreshToken,
  revokeAllRefreshTokensForUser,
  rotateTrackedRefreshToken,
} from '../../lib/tokens.js'
import type { NotificationService } from '../../services/notification/index.js'

export class CustomerService {
  constructor(
    private prisma: PrismaClient,
    private redis: Redis,
    private notify: NotificationService,
    private jwtSign: FastifyInstance['jwt']['sign'],
  ) {}

  async signup(params: {
    tenantId: string
    email: string
    password: string
    name: string
  }): Promise<{ message: string }> {
    const existing = await this.prisma.customer.findFirst({
      where: { tenantId: params.tenantId, email: params.email },
    })
    if (existing) {
      throw Object.assign(new Error('Email already registered'), { statusCode: 409 })
    }

    const passwordHash = await hashPassword(params.password)
    const verificationToken = generateToken(32)

    await this.prisma.customer.create({
      data: {
        tenantId: params.tenantId,
        email: params.email,
        name: params.name,
        passwordHash,
        emailVerificationToken: verificationToken,
        emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    })

    const verifyUrl = `${process.env['API_BASE_URL'] ?? 'http://localhost:3001'}/auth/customer/verify-email?token=${verificationToken}`

    await this.notify.send({
      channel: 'email',
      to: params.email,
      template: 'email_verification',
      data: { name: params.name, verifyUrl },
    })

    return { message: 'Verification email sent.' }
  }

  async verifyEmail(token: string): Promise<{ message: string }> {
    const customer = await this.prisma.customer.findFirst({
      where: {
        emailVerificationToken: token,
        emailVerificationExpiresAt: { gt: new Date() },
        emailVerifiedAt: null,
      },
    })
    if (!customer) {
      throw Object.assign(new Error('Invalid or expired token'), { statusCode: 400 })
    }
    await this.prisma.customer.update({
      where: { id: customer.id },
      data: {
        emailVerifiedAt: new Date(),
        emailVerificationToken: null,
        emailVerificationExpiresAt: null,
      },
    })
    return { message: 'Email verified.' }
  }

  async login(params: {
    tenantId: string
    email: string
    password: string
  }): Promise<{ accessToken: string; refreshToken: string }> {
    const customer = await this.prisma.customer.findFirst({
      where: { tenantId: params.tenantId, email: params.email, isActive: true },
    })

    if (!customer || !customer.passwordHash) {
      throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 })
    }
    // NOTE: Disable email verification check for now, as it may cause issues with existing users who haven't verified their email yet.
    // if (!customer.emailVerifiedAt) {
    //   throw Object.assign(new Error('Email not verified'), { statusCode: 403 })
    // }

    const valid = await verifyPassword(customer.passwordHash, params.password)
    if (!valid) {
      throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 })
    }

    const accessToken = this.jwtSign({
      sub: customer.id,
      tenantId: params.tenantId,
      type: 'customer',
    })
    const refreshToken = await createTrackedRefreshToken(this.redis, {
      userId: customer.id,
      tenantId: params.tenantId,
      type: 'customer',
    })

    return { accessToken, refreshToken }
  }

  async refresh(oldToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const result = await rotateTrackedRefreshToken(this.redis, oldToken)
    if (!result || result.payload.type !== 'customer') {
      throw Object.assign(new Error('Invalid refresh token'), { statusCode: 401 })
    }
    const { payload, newToken } = result
    const accessToken = this.jwtSign({
      sub: payload.userId,
      tenantId: payload.tenantId,
      type: 'customer',
    })
    return { accessToken, refreshToken: newToken }
  }

  async logout(customerId: string): Promise<void> {
    await revokeAllRefreshTokensForUser(this.redis, customerId)
  }

  async requestPasswordReset(tenantId: string, email: string): Promise<void> {
    const customer = await this.prisma.customer.findFirst({
      where: { tenantId, email },
    })
    // Always return success to prevent email enumeration
    if (!customer) return

    const resetToken = generateToken(32)
    await this.prisma.customer.update({
      where: { id: customer.id },
      data: {
        passwordResetToken: resetToken,
        passwordResetExpiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
      },
    })

    const resetUrl = `${process.env['API_BASE_URL'] ?? 'http://localhost:3001'}/auth/customer/reset-password?token=${resetToken}`
    await this.notify.send({
      channel: 'email',
      to: email,
      template: 'password_reset',
      data: { name: customer.name, resetUrl },
    })
  }

  async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
    const customer = await this.prisma.customer.findFirst({
      where: { passwordResetToken: token, passwordResetExpiresAt: { gt: new Date() } },
    })
    if (!customer) {
      throw Object.assign(new Error('Invalid or expired token'), { statusCode: 400 })
    }

    const passwordHash = await hashPassword(newPassword)
    await this.prisma.customer.update({
      where: { id: customer.id },
      data: { passwordHash, passwordResetToken: null, passwordResetExpiresAt: null },
    })

    // Revoke all existing sessions
    await revokeAllRefreshTokensForUser(this.redis, customer.id)

    return { message: 'Password reset successfully.' }
  }

  // ---- Address management ----

  async listAddresses(customerId: string, tenantId: string) {
    return this.prisma.address.findMany({
      where: { customerId, tenantId },
      select: {
        id: true,
        label: true,
        line1: true,
        line2: true,
        city: true,
        state: true,
        postalCode: true,
        country: true,
        isDefault: true,
      },
      orderBy: [{ isDefault: 'desc' }, { id: 'asc' }],
    })
  }

  async createAddress(
    customerId: string,
    tenantId: string,
    data: {
      label?: string | null
      line1: string
      line2?: string | null
      city: string
      state: string
      postalCode: string
      country?: string | null
      isDefault?: boolean | null
    },
  ) {
    if (data.isDefault) {
      // Clear existing default
      await this.prisma.address.updateMany({
        where: { customerId, tenantId },
        data: { isDefault: false },
      })
    }
    return this.prisma.address.create({
      data: {
        customerId,
        tenantId,
        label: data.label ?? null,
        line1: data.line1,
        line2: data.line2 ?? null,
        city: data.city,
        state: data.state,
        postalCode: data.postalCode,
        country: data.country ?? 'NP',
        isDefault: data.isDefault ?? false,
      },
    })
  }

  async updateAddress(
    addressId: string,
    customerId: string,
    tenantId: string,
    data: {
      label?: string | null
      line1?: string
      line2?: string | null
      city?: string
      state?: string
      postalCode?: string
      country?: string
      isDefault?: boolean
    },
  ) {
    if (data.isDefault) {
      await this.prisma.address.updateMany({
        where: { customerId, tenantId },
        data: { isDefault: false },
      })
    }
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, customerId, tenantId },
    })
    if (!address) throw Object.assign(new Error('Address not found'), { statusCode: 404 })
    return this.prisma.address.update({
      where: { id: addressId },
      data: {
        ...(data.label !== undefined ? { label: data.label } : {}),
        ...(data.line1 !== undefined ? { line1: data.line1 } : {}),
        ...(data.line2 !== undefined ? { line2: data.line2 } : {}),
        ...(data.city !== undefined ? { city: data.city } : {}),
        ...(data.state !== undefined ? { state: data.state } : {}),
        ...(data.postalCode !== undefined ? { postalCode: data.postalCode } : {}),
        ...(data.country !== undefined ? { country: data.country } : {}),
        ...(data.isDefault !== undefined ? { isDefault: data.isDefault } : {}),
      },
    })
  }

  async deleteAddress(addressId: string, customerId: string, tenantId: string) {
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, customerId, tenantId },
    })
    if (!address) throw Object.assign(new Error('Address not found'), { statusCode: 404 })
    await this.prisma.address.delete({ where: { id: addressId } })
  }

  async setDefaultAddress(addressId: string, customerId: string, tenantId: string) {
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, customerId, tenantId },
    })
    if (!address) throw Object.assign(new Error('Address not found'), { statusCode: 404 })
    await this.prisma.address.updateMany({
      where: { customerId, tenantId },
      data: { isDefault: false },
    })
    return this.prisma.address.update({
      where: { id: addressId },
      data: { isDefault: true },
    })
  }

  async getProfile(customerId: string, tenantId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, tenantId },
      select: {
        id: true,
        email: true,
        name: true,
        emailVerifiedAt: true,
        createdAt: true,
        addresses: {
          select: {
            id: true,
            label: true,
            line1: true,
            line2: true,
            city: true,
            state: true,
            postalCode: true,
            country: true,
            isDefault: true,
          },
        },
      },
    })
    if (!customer) throw Object.assign(new Error('Customer not found'), { statusCode: 404 })
    return customer
  }
}
