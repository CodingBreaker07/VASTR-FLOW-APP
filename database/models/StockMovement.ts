import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export type StockMovementType =
  | 'STOCK_IN'
  | 'SALE_DEDUCTION'
  | 'RETURN_RESTORE'
  | 'ADJUSTMENT'
  | 'DAMAGE_WRITE_OFF';

export interface IStockMovement extends Document {
  garmentId: Types.ObjectId;
  sku: string;
  type: StockMovementType;
  quantityDelta: number;
  previousQty: number;
  newQty: number;
  unitCost?: number;
  referenceId?: Types.ObjectId | null;
  reason?: string;
  performedBy: Types.ObjectId;
  createdAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    garmentId: { type: Schema.Types.ObjectId, ref: 'Garment', required: true },
    sku: { type: String, required: true, uppercase: true, trim: true },
    type: {
      type: String,
      enum: ['STOCK_IN', 'SALE_DEDUCTION', 'RETURN_RESTORE', 'ADJUSTMENT', 'DAMAGE_WRITE_OFF'],
      required: true,
    },
    quantityDelta: { type: Number, required: true },
    previousQty: { type: Number, required: true, min: 0 },
    newQty: { type: Number, required: true, min: 0 },
    unitCost: { type: Number, min: 0 },
    referenceId: { type: Schema.Types.ObjectId, default: null },
    reason: { type: String, trim: true, maxlength: 250 },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

StockMovementSchema.index({ garmentId: 1, createdAt: -1 });
StockMovementSchema.index({ type: 1, createdAt: -1 });

export const StockMovementModel: Model<IStockMovement> =
  mongoose.models.StockMovement || mongoose.model<IStockMovement>('StockMovement', StockMovementSchema);
