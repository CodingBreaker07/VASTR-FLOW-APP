import mongoose, { Document, Model, Schema } from 'mongoose';

export const GARMENT_SIZES = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  '3XL',
  'Free Size',
  '28',
  '30',
  '32',
  '34',
  '36',
  '38',
  '40',
  '42',
] as const;

export type GarmentSize = (typeof GARMENT_SIZES)[number];

export interface IGarment extends Document {
  sku: string;
  barcode?: string;
  name: string;
  category: string;
  brand: string;
  lotNumber: string;
  size: GarmentSize;
  color: string;
  design: string;
  fabric?: string;
  hsnCode: string;
  gstRate: 0 | 5 | 12 | 18;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number;
  quantity: number;
  lowStockThreshold: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const GarmentSchema = new Schema<IGarment>(
  {
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 40 },
    barcode: { type: String, unique: true, sparse: true, trim: true, maxlength: 64 },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    brand: { type: String, required: true, trim: true, maxlength: 60 },
    lotNumber: { type: String, required: true, trim: true, maxlength: 40 },
    size: { type: String, enum: GARMENT_SIZES, required: true },
    color: { type: String, required: true, trim: true, maxlength: 40 },
    design: { type: String, required: true, trim: true, maxlength: 80 },
    fabric: { type: String, trim: true, maxlength: 60 },
    hsnCode: { type: String, default: '6205', trim: true, maxlength: 12 },
    gstRate: { type: Number, enum: [0, 5, 12, 18], default: 5, required: true },
    purchasePrice: { type: Number, required: true, min: 0 },
    sellingPrice: { type: Number, required: true, min: 0 },
    mrp: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, required: true, min: 0, default: 5 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

GarmentSchema.index({ name: 'text', sku: 'text', brand: 'text', category: 'text', color: 'text', design: 'text' });
GarmentSchema.index({ category: 1, size: 1, isActive: 1 });
GarmentSchema.index({ quantity: 1, lowStockThreshold: 1 });

export const GarmentModel: Model<IGarment> =
  mongoose.models.Garment || mongoose.model<IGarment>('Garment', GarmentSchema);
