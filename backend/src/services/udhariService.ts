import mongoose from 'mongoose';
import { CustomerModel } from '../../../database/models/Customer.js';
import { UdhariEntryModel, type IUdhariEntry } from '../../../database/models/UdhariEntry.js';
import { AppError } from '../middlewares/errorHandler.js';
import { recordAuditLog } from './auditService.js';

export interface AgingBucketSummary {
  currentNotDue: number;
  days1To15: number;
  days16To30: number;
  days30Plus: number;
  totalOverdue: number;
  totalOutstanding: number;
}

export interface OverdueCustomerRow {
  customerId: string;
  name: string;
  phone: string;
  udhariBalance: number;
  overdueAmount: number;
  maxDaysOverdue: number;
  bucket: 'CURRENT' | '1-15_DAYS' | '16-30_DAYS' | '30+_DAYS';
  oldestDueDate: Date | null;
}

export async function refreshOverdueStatuses(): Promise<void> {
  const now = new Date();
  await UdhariEntryModel.updateMany(
    {
      type: 'DEBIT_SALE',
      remainingDue: { $gt: 0 },
      dueDate: { $lt: now },
      status: { $in: ['OPEN', 'PARTIAL'] },
    },
    { $set: { status: 'OVERDUE' } }
  );
}

export async function getOverdueAgingReport(): Promise<{
  buckets: AgingBucketSummary;
  accounts: OverdueCustomerRow[];
}> {
  await refreshOverdueStatuses();
  const now = Date.now();

  const entries = await UdhariEntryModel.find({
    type: 'DEBIT_SALE',
    remainingDue: { $gt: 0 },
    status: { $in: ['OPEN', 'PARTIAL', 'OVERDUE'] },
  })
    .populate('customerId', 'name phone udhariBalance')
    .lean();

  const buckets: AgingBucketSummary = {
    currentNotDue: 0,
    days1To15: 0,
    days16To30: 0,
    days30Plus: 0,
    totalOverdue: 0,
    totalOutstanding: 0,
  };

  const byCustomer = new Map<string, OverdueCustomerRow>();

  for (const entry of entries) {
    const cust = entry.customerId as unknown as {
      _id: string;
      name: string;
      phone: string;
      udhariBalance: number;
    };
    if (!cust) continue;

    const dueMs = entry.dueDate ? new Date(entry.dueDate).getTime() : now;
    const daysOver = Math.floor((now - dueMs) / 86_400_000);
    const dueAmount = entry.remainingDue;

    buckets.totalOutstanding += dueAmount;

    if (daysOver <= 0) {
      buckets.currentNotDue += dueAmount;
    } else if (daysOver <= 15) {
      buckets.days1To15 += dueAmount;
      buckets.totalOverdue += dueAmount;
    } else if (daysOver <= 30) {
      buckets.days16To30 += dueAmount;
      buckets.totalOverdue += dueAmount;
    } else {
      buckets.days30Plus += dueAmount;
      buckets.totalOverdue += dueAmount;
    }

    const cid = String(cust._id);
    const existing = byCustomer.get(cid) || {
      customerId: cid,
      name: cust.name,
      phone: cust.phone,
      udhariBalance: cust.udhariBalance,
      overdueAmount: 0,
      maxDaysOverdue: 0,
      bucket: 'CURRENT' as const,
      oldestDueDate: null,
    };

    if (daysOver > 0) {
      existing.overdueAmount += dueAmount;
      if (daysOver > existing.maxDaysOverdue) {
        existing.maxDaysOverdue = daysOver;
        existing.oldestDueDate = entry.dueDate ? new Date(entry.dueDate) : null;
      }
    }

    if (existing.maxDaysOverdue > 30) existing.bucket = '30+_DAYS';
    else if (existing.maxDaysOverdue > 15) existing.bucket = '16-30_DAYS';
    else if (existing.maxDaysOverdue > 0) existing.bucket = '1-15_DAYS';

    byCustomer.set(cid, existing);
  }

  const accounts = Array.from(byCustomer.values()).sort((a, b) => b.maxDaysOverdue - a.maxDaysOverdue);
  return { buckets, accounts };
}

export async function recordUdhariPayment(
  input: {
    customerId: string;
    amount: number;
    paymentMode: 'CASH' | 'UPI' | 'CARD' | 'ADJUSTMENT';
    referenceNo?: string;
    note?: string;
  },
  actor: { id: string; role: string },
  meta: { ipAddress?: string; userAgent?: string }
): Promise<{ paymentEntry: IUdhariEntry; newBalance: number }> {
  if (!mongoose.isValidObjectId(input.customerId)) {
    throw new AppError('Invalid customer ID', 400);
  }

  const session = await mongoose.startSession();
  let paymentEntry: IUdhariEntry | null = null;
  let newBalance = 0;

  try {
    await session.withTransaction(async () => {
      const customer = await CustomerModel.findById(input.customerId).session(session);
      if (!customer) {
        throw new AppError('Customer not found', 404);
      }
      if (input.amount > customer.udhariBalance) {
        throw new AppError(`Payment ₹${input.amount} exceeds current udhari balance ₹${customer.udhariBalance}`, 400);
      }

      const openDebits = await UdhariEntryModel.find({
        customerId: customer._id,
        type: 'DEBIT_SALE',
        remainingDue: { $gt: 0 },
        status: { $in: ['OPEN', 'PARTIAL', 'OVERDUE'] },
      })
        .sort({ dueDate: 1, createdAt: 1 })
        .session(session);

      let remainingToAllocate = input.amount;
      for (const debit of openDebits) {
        if (remainingToAllocate <= 0) break;
        const applied = Math.min(debit.remainingDue, remainingToAllocate);
        debit.remainingDue -= applied;
        remainingToAllocate -= applied;
        debit.status = debit.remainingDue === 0 ? 'SETTLED' : 'PARTIAL';
        await debit.save({ session });
      }

      customer.udhariBalance -= input.amount;
      newBalance = customer.udhariBalance;
      await customer.save({ session });

      const [entry] = await UdhariEntryModel.create(
        [
          {
            customerId: customer._id,
            type: input.paymentMode === 'ADJUSTMENT' ? 'ADJUSTMENT' : 'CREDIT_PAYMENT',
            amount: input.amount,
            remainingDue: 0,
            status: 'SETTLED',
            paymentMode: input.paymentMode,
            referenceNo: input.referenceNo,
            note: input.note,
            createdBy: actor.id,
          },
        ],
        { session }
      );
      paymentEntry = entry;

      await recordAuditLog(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: input.paymentMode === 'ADJUSTMENT' ? 'UDHARI_ADJUST' : 'UDHARI_PAYMENT',
          entityType: 'Customer',
          entityId: String(customer._id),
          afterState: { paidAmount: input.amount, newBalance, paymentMode: input.paymentMode },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  if (!paymentEntry) {
    throw new AppError('Failed to record payment', 500, false);
  }
  return { paymentEntry, newBalance };
}
