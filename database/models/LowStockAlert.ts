import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export interface ILowStockAlert extends Document {
  garmentId: Types.ObjectId;
  sku: string;
  garmentName: string;
  category: string;
  size: string;
  currentQty: number;
  threshold: number;
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';
  notifiedAt?: Date | null;
  acknowledgedBy?: Types.ObjectId | null;
  resolvedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const LowStockAlertSchema = new Schema<ILowStockAlert>(
  {
    garmentId: { type: Schema.Types.ObjectId, ref: 'Garment', required: true },
    sku: { type: String, required: true },
    garmentName: { type: String, required: true },
    category: { type: String, required: true },
    size: { type: String, required: true },
    currentQty: { type: Number, required: true, min: 0 },
    threshold: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED'],
      default: 'ACTIVE',
      required: true,
    },
    notifiedAt: { type: Date, default: null },
    acknowledgedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

LowStockAlertSchema.index({ garmentId: 1, status: 1 });

export const LowStockAlertModel: Model<ILowStockAlert> =
  mongoose.models.LowStockAlert || mongoose.model<ILowStockAlert>('LowStockAlert', LowStockAlertSchema);
