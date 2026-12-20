import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export type AuditAction =
  | 'INVOICE_CREATE'
  | 'INVOICE_VOID'
  | 'INVOICE_RETURN'
  | 'INVOICE_EXCHANGE'
  | 'UDHARI_PAYMENT'
  | 'UDHARI_ADJUST'
  | 'UDHARI_REMINDER'
  | 'STOCK_IN'
  | 'STOCK_ADJUST'
  | 'GARMENT_UPDATE'
  | 'USER_CREATE'
  | 'USER_ROLE_CHANGE'
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'TOKEN_REUSE_REVOKED'
  | 'REPORT_EXPORT';

export interface IAuditLog extends Document {
  actorId?: Types.ObjectId | null;
  actorRole?: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorRole: { type: String, trim: true },
    action: { type: String, required: true },
    entityType: { type: String, required: true, trim: true },
    entityId: { type: String, trim: true },
    beforeState: { type: Schema.Types.Mixed, default: null },
    afterState: { type: Schema.Types.Mixed, default: null },
    ipAddress: { type: String, trim: true, maxlength: 64 },
    userAgent: { type: String, trim: true, maxlength: 256 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ actorId: 1, createdAt: -1 });
AuditLogSchema.index({ entityType: 1, entityId: 1 });

export const AuditLogModel: Model<IAuditLog> =
  mongoose.models.AuditLog || mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
