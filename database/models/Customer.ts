import mongoose, { Document, Model, Schema } from 'mongoose';

export interface ICustomer extends Document {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  stateCode?: string;
  udhariBalance: number;
  creditLimit: number;
  totalSpend: number;
  totalOrders: number;
  lastPurchaseAt?: Date | null;
  notes?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema = new Schema<ICustomer>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    phone: { type: String, required: true, unique: true, trim: true, maxlength: 20 },
    email: { type: String, lowercase: true, trim: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 250 },
    gstin: {
      type: String,
      uppercase: true,
      trim: true,
      match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format'],
    },
    stateCode: { type: String, trim: true, maxlength: 4, default: '27' },
    udhariBalance: { type: Number, default: 0, min: 0 },
    creditLimit: { type: Number, default: 25000, min: 0 },
    totalSpend: { type: Number, default: 0, min: 0 },
    totalOrders: { type: Number, default: 0, min: 0 },
    lastPurchaseAt: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 300 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

CustomerSchema.index({ name: 'text', phone: 'text' });
CustomerSchema.index({ udhariBalance: -1 });

export const CustomerModel: Model<ICustomer> =
  mongoose.models.Customer || mongoose.model<ICustomer>('Customer', CustomerSchema);
