import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export type TaxType = 'INTRA_STATE' | 'INTER_STATE';
export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'SPLIT' | 'UDHARI';
export type InvoiceStatus = 'PAID' | 'PARTIAL' | 'UDHARI' | 'VOIDED' | 'RETURNED' | 'EXCHANGED';

export interface IInvoiceItem {
  garmentId: Types.ObjectId;
  sku: string;
  name: string;
  category: string;
  size: string;
  color: string;
  hsnCode: string;
  quantity: number;
  purchasePrice: number;
  unitPrice: number;
  itemDiscount: number;
  taxableValue: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
}

export interface IPaymentBreakdown {
  cash: number;
  upi: number;
  card: number;
  udhari: number;
}

export interface IInvoice extends Document {
  invoiceNumber: string;
  type: 'SALE' | 'RETURN' | 'EXCHANGE';
  originalInvoiceId?: Types.ObjectId | null;
  customerId?: Types.ObjectId | null;
  customerName: string;
  customerPhone?: string;
  customerGstin?: string;
  taxType: TaxType;
  items: IInvoiceItem[];
  subtotal: number;
  itemDiscountTotal: number;
  billDiscount: number;
  taxableTotal: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  roundOff: number;
  grandTotal: number;
  estimatedProfit: number;
  paymentMode: PaymentMode;
  paymentBreakdown: IPaymentBreakdown;
  paidAmount: number;
  udhariAmount: number;
  udhariDueDate?: Date | null;
  status: InvoiceStatus;
  cashierId: Types.ObjectId;
  voidReason?: string;
  voidedBy?: Types.ObjectId | null;
  voidedAt?: Date | null;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const InvoiceItemSchema = new Schema<IInvoiceItem>(
  {
    garmentId: { type: Schema.Types.ObjectId, ref: 'Garment', required: true },
    sku: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, required: true },
    size: { type: String, required: true },
    color: { type: String, required: true },
    hsnCode: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    purchasePrice: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    itemDiscount: { type: Number, default: 0, min: 0 },
    taxableValue: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true, min: 0 },
    cgstAmount: { type: Number, default: 0, min: 0 },
    sgstAmount: { type: Number, default: 0, min: 0 },
    igstAmount: { type: Number, default: 0, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const InvoiceSchema = new Schema<IInvoice>(
  {
    invoiceNumber: { type: String, required: true, unique: true, trim: true },
    type: { type: String, enum: ['SALE', 'RETURN', 'EXCHANGE'], default: 'SALE', required: true },
    originalInvoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice', default: null },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null },
    customerName: { type: String, default: 'Walk-in Customer', trim: true, maxlength: 100 },
    customerPhone: { type: String, trim: true, maxlength: 20 },
    customerGstin: { type: String, trim: true, maxlength: 20 },
    taxType: { type: String, enum: ['INTRA_STATE', 'INTER_STATE'], default: 'INTRA_STATE', required: true },
    items: { type: [InvoiceItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    itemDiscountTotal: { type: Number, default: 0, min: 0 },
    billDiscount: { type: Number, default: 0, min: 0 },
    taxableTotal: { type: Number, required: true, min: 0 },
    totalCgst: { type: Number, default: 0, min: 0 },
    totalSgst: { type: Number, default: 0, min: 0 },
    totalIgst: { type: Number, default: 0, min: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    estimatedProfit: { type: Number, default: 0 },
    paymentMode: { type: String, enum: ['CASH', 'UPI', 'CARD', 'SPLIT', 'UDHARI'], required: true },
    paymentBreakdown: {
      cash: { type: Number, default: 0, min: 0 },
      upi: { type: Number, default: 0, min: 0 },
      card: { type: Number, default: 0, min: 0 },
      udhari: { type: Number, default: 0, min: 0 },
    },
    paidAmount: { type: Number, required: true, min: 0 },
    udhariAmount: { type: Number, default: 0, min: 0 },
    udhariDueDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['PAID', 'PARTIAL', 'UDHARI', 'VOIDED', 'RETURNED', 'EXCHANGED'],
      required: true,
    },
    cashierId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    voidReason: { type: String, trim: true, maxlength: 250 },
    voidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    voidedAt: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

InvoiceSchema.index({ createdAt: -1, status: 1 });
InvoiceSchema.index({ customerId: 1, createdAt: -1 });
InvoiceSchema.index({ paymentMode: 1, createdAt: -1 });

export const InvoiceModel: Model<IInvoice> =
  mongoose.models.Invoice || mongoose.model<IInvoice>('Invoice', InvoiceSchema);
