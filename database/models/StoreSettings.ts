import mongoose, { Document, Model, Schema } from 'mongoose';

export interface IStoreSettings extends Document {
  storeKey: string;
  storeName: string;
  gstin: string;
  stateCode: string;
  address: string;
  phone: string;
  defaultLowStockThreshold: number;
  categoryThresholds: Record<string, number>;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  defaultUdhariDueDays: number;
  updatedAt: Date;
}

const StoreSettingsSchema = new Schema<IStoreSettings>(
  {
    storeKey: { type: String, unique: true, default: 'PRIMARY' },
    storeName: { type: String, required: true, trim: true, maxlength: 120 },
    gstin: { type: String, required: true, uppercase: true, trim: true, maxlength: 15 },
    stateCode: { type: String, required: true, trim: true, maxlength: 4, default: '27' },
    address: { type: String, required: true, trim: true, maxlength: 250 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    defaultLowStockThreshold: { type: Number, default: 5, min: 0 },
    categoryThresholds: { type: Schema.Types.Mixed, default: {} },
    invoicePrefix: { type: String, default: 'VF', maxlength: 10 },
    nextInvoiceSeq: { type: Number, default: 1001, min: 1 },
    defaultUdhariDueDays: { type: Number, default: 15, min: 1 },
  },
  { timestamps: true }
);

export const StoreSettingsModel: Model<IStoreSettings> =
  mongoose.models.StoreSettings || mongoose.model<IStoreSettings>('StoreSettings', StoreSettingsSchema);
