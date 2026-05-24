import { Injectable } from '@nestjs/common';
import { PrismaMigrateService } from '../../prisma/prisma.service';

export interface AuditLogEntry {
  professionalId?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditLogRepository {
  constructor(private readonly prisma: PrismaMigrateService) {}

  async record(entry: AuditLogEntry): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        professionalId: entry.professionalId ?? null,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId ?? null,
        ipAddress: entry.ipAddress ?? null,
        metadata: (entry.metadata ?? {}) as object,
      },
    });
  }
}
