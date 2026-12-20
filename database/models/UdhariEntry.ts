import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export type UdhariEntryType = 'DEBIT_SALE' | 'CREDIT_PAYMENT' | 'ADJUSTMENT' | 'RETURN_CREDIT';
export type UdhariStatus = 'OPEN' | 'PARTIAL' | 'SETTLED' | 'OVERDUE' | 'VOIDED';

export interface IReminderLog {
  sentAt: Date;
  channel: 'WHATSAPP' | 'SMS' | 'PUSH' | 'CALL';
  message: string;
  sentBy: Types.ObjectId;
}

export interface IUdhariEntry extends Document {
  customerId: Types.ObjectId;
  invoiceId?: Types.ObjectId | null;
  type: UdhariEntryType;
  amount: number;
  remainingDue: number;
  dueDate?: Date | null;
  status: UdhariStatus;
  paymentMode?: 'CASH' | 'UPI' | 'CARD' | 'ADJUSTMENT';
  referenceNo?: string;
  note?: string;
  reminderLogs: IReminderLog[];
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ReminderLogSchema = new Schema<IReminderLog>(
  {
    sentAt: { type: Date, default: Date.now },
    channel: { type: String, enum: ['WHATSAPP', 'SMS', 'PUSH', 'CALL'], required: true },
    message: { type: String, required: true, maxlength: 400 },
    sentBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { _id: false }
);

const UdhariEntrySchema = new Schema<IUdhariEntry>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice', default: null },
    type: {
      type: String,
      enum: ['DEBIT_SALE', 'CREDIT_PAYMENT', 'ADJUSTMENT', 'RETURN_CREDIT'],
      required: true,
    },
    amount: { type: Number, required: true, min: 0 },
    remainingDue: { type: Number, default: 0, min: 0 },
    dueDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['OPEN', 'PARTIAL', 'SETTLED', 'OVERDUE', 'VOIDED'],
      default: 'OPEN',
      required: true,
    },
    paymentMode: { type: String, enum: ['CASH', 'UPI', 'CARD', 'ADJUSTMENT'] },
    referenceNo: { type: String, trim: true, maxlength: 80 },
    note: { type: String, trim: true, maxlength: 300 },
    reminderLogs: { type: [ReminderLogSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

UdhariEntrySchema.index({ customerId: 1, createdAt: -1 });
UdhariEntrySchema.index({ status: 1, dueDate: 1 });

export const UdhariEntryModel: Model<IUdhariEntry> =
  mongoose.models.UdhariEntry || mongoose.model<IUdhariEntry>('UdhariEntry', UdhariEntrySchema);
