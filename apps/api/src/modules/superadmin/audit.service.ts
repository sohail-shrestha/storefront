import type { PrismaClient } from '../../lib/prisma.js'
import { Prisma } from '@prisma/client'

export interface AuditAction {
  adminId: string
  action: string
  entityType: string
  entityId?: string
  metadata?: Record<string, unknown>
}

export class AuditService {
  constructor(private prisma: PrismaClient) {}

  async log(entry: AuditAction): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        adminId: entry.adminId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: (entry.metadata as Prisma.InputJsonValue | undefined) ?? Prisma.DbNull,
      },
    })
  }

  async list(params: { page: number; limit: number; entityType?: string; entityId?: string }) {
    const where = {
      ...(params.entityType ? { entityType: params.entityType } : {}),
      ...(params.entityId ? { entityId: params.entityId } : {}),
    }

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip: (params.page - 1) * params.limit,
        take: params.limit,
        orderBy: { createdAt: 'desc' },
        include: { admin: { select: { id: true, name: true, email: true } } },
      }),
      this.prisma.auditLog.count({ where }),
    ])

    return { logs, total, page: params.page, limit: params.limit }
  }
}
