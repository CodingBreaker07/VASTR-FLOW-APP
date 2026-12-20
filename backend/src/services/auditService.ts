import type { ClientSession, Types } from 'mongoose';
import { AuditLogModel, type AuditAction } from '../../../database/models/AuditLog.js';

export interface AuditInput {
  actorId?: string | Types.ObjectId | null;
  actorRole?: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  ipAddress?: string;
  userAgent?: string;
}

export async function recordAuditLog(input: AuditInput, session?: ClientSession): Promise<void> {
  await AuditLogModel.create(
    [
      {
        actorId: input.actorId ?? null,
        actorRole: input.actorRole,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        beforeState: input.beforeState ?? null,
        afterState: input.afterState ?? null,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      },
    ],
    session ? { session } : undefined
  );
}
