import mongoose, { Types } from 'mongoose';
import { CustomerModel } from '../../../database/models/Customer.js';
import { GarmentModel } from '../../../database/models/Garment.js';
import {
  InvoiceModel,
  type IInvoice,
  type IInvoiceItem,
  type IPaymentBreakdown,
  type PaymentMode,
  type TaxType,
} from '../../../database/models/Invoice.js';
import { LowStockAlertModel } from '../../../database/models/LowStockAlert.js';
import { StockMovementModel } from '../../../database/models/StockMovement.js';
import { StoreSettingsModel } from '../../../database/models/StoreSettings.js';
import { UdhariEntryModel } from '../../../database/models/UdhariEntry.js';
import { AppError } from '../middlewares/errorHandler.js';
import { recordAuditLog } from './auditService.js';
import { notifyLowStock } from './notificationService.js';

export interface CreateInvoiceLineInput {
  garmentId: string;
  quantity: number;
  itemDiscount?: number;
}

export interface CreateInvoiceInput {
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerGstin?: string;
  taxType: TaxType;
  taxInclusive?: boolean;
  items: CreateInvoiceLineInput[];
  billDiscount?: number;
  paymentMode: PaymentMode;
  paymentBreakdown: IPaymentBreakdown;
  udhariDueDays?: number;
  notes?: string;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function createInvoiceWithTransaction(
  input: CreateInvoiceInput,
  actor: { id: string; role: string },
  meta: { ipAddress?: string; userAgent?: string }
): Promise<IInvoice> {
  const session = await mongoose.startSession();
  const lowStockQueue: Array<{ sku: string; name: string; size: string; qty: number; threshold: number }> = [];
  let createdInvoice: IInvoice | null = null;

  try {
    await session.withTransaction(async () => {
      const settings = await StoreSettingsModel.findOneAndUpdate(
        { storeKey: 'PRIMARY' },
        { $inc: { nextInvoiceSeq: 1 } },
        { new: false, upsert: true, session }
      );

      const seq = settings?.nextInvoiceSeq ?? 1001;
      const prefix = settings?.invoicePrefix ?? 'VF';
      const invoiceNumber = `${prefix}-${seq}`;
      const defaultDueDays = input.udhariDueDays ?? settings?.defaultUdhariDueDays ?? 15;
      const taxInclusive = input.taxInclusive ?? true;

      let customer = null;
      if (input.customerId) {
        customer = await CustomerModel.findById(input.customerId).session(session);
        if (!customer || !customer.isActive) {
          throw new AppError('Customer not found or inactive', 404);
        }
      }

      const invoiceItems: IInvoiceItem[] = [];
      let subtotal = 0;
      let itemDiscountTotal = 0;

      for (const line of input.items) {
        if (!mongoose.isValidObjectId(line.garmentId)) {
          throw new AppError('Invalid garment ID', 400);
        }

        const updatedGarment = await GarmentModel.findOneAndUpdate(
          {
            _id: line.garmentId,
            isActive: true,
            quantity: { $gte: line.quantity },
          },
          { $inc: { quantity: -line.quantity } },
          { new: true, session }
        );

        if (!updatedGarment) {
          throw new AppError('Insufficient stock or inactive garment SKU', 409);
        }

        const previousQty = updatedGarment.quantity + line.quantity;
        const grossLine = round2(updatedGarment.sellingPrice * line.quantity);
        const itemDiscount = round2(Math.min(line.itemDiscount ?? 0, grossLine));
        const netBeforeBillDisc = round2(grossLine - itemDiscount);

        subtotal += grossLine;
        itemDiscountTotal += itemDiscount;

        const rate = updatedGarment.gstRate;
        let taxableValue = 0;
        let gstAmount = 0;
        let lineTotal = netBeforeBillDisc;

        if (taxInclusive) {
          taxableValue = round2(netBeforeBillDisc / (1 + rate / 100));
          gstAmount = round2(netBeforeBillDisc - taxableValue);
        } else {
          taxableValue = netBeforeBillDisc;
          gstAmount = round2((taxableValue * rate) / 100);
          lineTotal = round2(taxableValue + gstAmount);
        }

        const cgstAmount = input.taxType === 'INTRA_STATE' ? round2(gstAmount / 2) : 0;
        const sgstAmount = input.taxType === 'INTRA_STATE' ? round2(gstAmount - cgstAmount) : 0;
        const igstAmount = input.taxType === 'INTER_STATE' ? gstAmount : 0;

        invoiceItems.push({
          garmentId: updatedGarment._id as Types.ObjectId,
          sku: updatedGarment.sku,
          name: updatedGarment.name,
          category: updatedGarment.category,
          size: updatedGarment.size,
          color: updatedGarment.color,
          hsnCode: updatedGarment.hsnCode,
          quantity: line.quantity,
          purchasePrice: updatedGarment.purchasePrice,
          unitPrice: updatedGarment.sellingPrice,
          itemDiscount,
          taxableValue,
          gstRate: rate,
          cgstAmount,
          sgstAmount,
          igstAmount,
          lineTotal,
        });

        await StockMovementModel.create(
          [
            {
              garmentId: updatedGarment._id,
              sku: updatedGarment.sku,
              type: 'SALE_DEDUCTION',
              quantityDelta: -line.quantity,
              previousQty,
              newQty: updatedGarment.quantity,
              unitCost: updatedGarment.purchasePrice,
              reason: `POS Sale ${invoiceNumber}`,
              performedBy: actor.id,
            },
          ],
          { session }
        );

        const categoryThreshold = settings?.categoryThresholds?.[updatedGarment.category];
        const effectiveThreshold = updatedGarment.lowStockThreshold ?? categoryThreshold ?? settings?.defaultLowStockThreshold ?? 5;

        if (updatedGarment.quantity <= effectiveThreshold) {
          await LowStockAlertModel.findOneAndUpdate(
            { garmentId: updatedGarment._id, status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] } },
            {
              garmentId: updatedGarment._id,
              sku: updatedGarment.sku,
              garmentName: updatedGarment.name,
              category: updatedGarment.category,
              size: updatedGarment.size,
              currentQty: updatedGarment.quantity,
              threshold: effectiveThreshold,
              status: 'ACTIVE',
              notifiedAt: new Date(),
            },
            { upsert: true, new: true, session }
          );
          lowStockQueue.push({
            sku: updatedGarment.sku,
            name: updatedGarment.name,
            size: updatedGarment.size,
            qty: updatedGarment.quantity,
            threshold: effectiveThreshold,
          });
        }
      }

      const rawLineTotalSum = invoiceItems.reduce((acc, item) => acc + item.lineTotal, 0);
      const billDiscount = round2(Math.min(input.billDiscount ?? 0, rawLineTotalSum));
      const discountFactor = rawLineTotalSum > 0 ? (rawLineTotalSum - billDiscount) / rawLineTotalSum : 1;

      let taxableTotal = 0;
      let totalCgst = 0;
      let totalSgst = 0;
      let totalIgst = 0;
      let totalCost = 0;

      for (const item of invoiceItems) {
        item.taxableValue = round2(item.taxableValue * discountFactor);
        item.cgstAmount = round2(item.cgstAmount * discountFactor);
        item.sgstAmount = round2(item.sgstAmount * discountFactor);
        item.igstAmount = round2(item.igstAmount * discountFactor);
        item.lineTotal = round2(item.lineTotal * discountFactor);

        taxableTotal += item.taxableValue;
        totalCgst += item.cgstAmount;
        totalSgst += item.sgstAmount;
        totalIgst += item.igstAmount;
        totalCost += item.purchasePrice * item.quantity;
      }

      const exactGrandTotal = round2(taxableTotal + totalCgst + totalSgst + totalIgst);
      const grandTotal = Math.round(exactGrandTotal);
      const roundOff = round2(grandTotal - exactGrandTotal);
      const estimatedProfit = round2(taxableTotal - totalCost);

      const { cash = 0, upi = 0, card = 0, udhari = 0 } = input.paymentBreakdown;
      const paidAmount = round2(cash + upi + card);
      const udhariAmount = round2(udhari);

      if (Math.abs(paidAmount + udhariAmount - grandTotal) > 1) {
        throw new AppError(
          `Payment total (${paidAmount + udhariAmount}) does not match invoice grand total (${grandTotal})`,
          400
        );
      }

      if (udhariAmount > 0 && !customer) {
        throw new AppError('A registered customer must be selected for udhari (credit) billing', 400);
      }

      if (customer && udhariAmount > 0 && customer.udhariBalance + udhariAmount > customer.creditLimit) {
        throw new AppError(
          `Credit limit exceeded. Available credit: ₹${Math.max(0, customer.creditLimit - customer.udhariBalance)}`,
          400
        );
      }

      const status = udhariAmount === 0 ? 'PAID' : paidAmount === 0 ? 'UDHARI' : 'PARTIAL';
      const udhariDueDate = udhariAmount > 0 ? new Date(Date.now() + defaultDueDays * 86_400_000) : null;

      const [inv] = await InvoiceModel.create(
        [
          {
            invoiceNumber,
            type: 'SALE',
            customerId: customer?._id ?? null,
            customerName: customer?.name ?? input.customerName ?? 'Walk-in Customer',
            customerPhone: customer?.phone ?? input.customerPhone,
            customerGstin: customer?.gstin ?? input.customerGstin,
            taxType: input.taxType,
            items: invoiceItems,
            subtotal: round2(subtotal),
            itemDiscountTotal: round2(itemDiscountTotal),
            billDiscount,
            taxableTotal: round2(taxableTotal),
            totalCgst: round2(totalCgst),
            totalSgst: round2(totalSgst),
            totalIgst: round2(totalIgst),
            roundOff,
            grandTotal,
            estimatedProfit,
            paymentMode: input.paymentMode,
            paymentBreakdown: { cash, upi, card, udhari: udhariAmount },
            paidAmount,
            udhariAmount,
            udhariDueDate,
            status,
            cashierId: actor.id,
            notes: input.notes,
          },
        ],
        { session }
      );

      if (customer) {
        await CustomerModel.updateOne(
          { _id: customer._id },
          {
            $inc: {
              totalSpend: grandTotal,
              totalOrders: 1,
              udhariBalance: udhariAmount,
            },
            $set: { lastPurchaseAt: new Date() },
          },
          { session }
        );

        if (udhariAmount > 0) {
          await UdhariEntryModel.create(
            [
              {
                customerId: customer._id,
                invoiceId: inv._id,
                type: 'DEBIT_SALE',
                amount: udhariAmount,
                remainingDue: udhariAmount,
                dueDate: udhariDueDate,
                status: 'OPEN',
                note: `Credit bill ${invoiceNumber}`,
                createdBy: actor.id,
              },
            ],
            { session }
          );
        }
      }

      await recordAuditLog(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'INVOICE_CREATE',
          entityType: 'Invoice',
          entityId: String(inv._id),
          afterState: { invoiceNumber, grandTotal, udhariAmount, paymentMode: input.paymentMode },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        session
      );

      createdInvoice = inv;
    });
  } finally {
    await session.endSession();
  }

  for (const item of lowStockQueue) {
    await notifyLowStock(item.sku, item.name, item.size, item.qty, item.threshold);
  }

  if (!createdInvoice) {
    throw new AppError('Invoice transaction failed', 500, false);
  }
  return createdInvoice;
}

export async function processInvoiceReturnOrExchange(
  invoiceId: string,
  returnItems: Array<{ garmentId: string; quantity: number }>,
  reason: string,
  actor: { id: string; role: string },
  meta: { ipAddress?: string; userAgent?: string }
): Promise<IInvoice> {
  if (!mongoose.isValidObjectId(invoiceId)) {
    throw new AppError('Invalid invoice ID', 400);
  }

  const session = await mongoose.startSession();
  let updatedInvoice: IInvoice | null = null;

  try {
    await session.withTransaction(async () => {
      const invoice = await InvoiceModel.findById(invoiceId).session(session);
      if (!invoice) {
        throw new AppError('Invoice not found', 404);
      }
      if (invoice.status === 'VOIDED' || invoice.status === 'RETURNED') {
        throw new AppError(`Invoice is already ${invoice.status}`, 409);
      }

      let totalRefundValue = 0;

      for (const ret of returnItems) {
        const line = invoice.items.find((i) => String(i.garmentId) === ret.garmentId);
        if (!line || ret.quantity > line.quantity) {
          throw new AppError('Invalid return quantity for item', 400);
        }

        const updatedGarment = await GarmentModel.findOneAndUpdate(
          { _id: line.garmentId },
          { $inc: { quantity: ret.quantity } },
          { new: true, session }
        );

        if (updatedGarment) {
          const prevQty = updatedGarment.quantity - ret.quantity;
          await StockMovementModel.create(
            [
              {
                garmentId: updatedGarment._id,
                sku: updatedGarment.sku,
                type: 'RETURN_RESTORE',
                quantityDelta: ret.quantity,
                previousQty: prevQty,
                newQty: updatedGarment.quantity,
                referenceId: invoice._id,
                reason: `Return against ${invoice.invoiceNumber}: ${reason}`,
                performedBy: actor.id,
              },
            ],
            { session }
          );

          if (updatedGarment.quantity > updatedGarment.lowStockThreshold) {
            await LowStockAlertModel.updateMany(
              { garmentId: updatedGarment._id, status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] } },
              { $set: { status: 'RESOLVED', resolvedAt: new Date() } },
              { session }
            );
          }
        }

        const perUnitLineTotal = line.lineTotal / line.quantity;
        totalRefundValue += round2(perUnitLineTotal * ret.quantity);
      }

      invoice.status = 'RETURNED';
      invoice.notes = `${invoice.notes ? invoice.notes + ' | ' : ''}Returned: ${reason}`;
      await invoice.save({ session });

      if (invoice.customerId) {
        const udhariReduction = Math.min(invoice.udhariAmount, Math.round(totalRefundValue));
        if (udhariReduction > 0) {
          await CustomerModel.updateOne(
            { _id: invoice.customerId },
            { $inc: { udhariBalance: -udhariReduction } },
            { session }
          );
          await UdhariEntryModel.create(
            [
              {
                customerId: invoice.customerId,
                invoiceId: invoice._id,
                type: 'RETURN_CREDIT',
                amount: udhariReduction,
                remainingDue: 0,
                status: 'SETTLED',
                note: `Sales return credit for ${invoice.invoiceNumber}`,
                createdBy: actor.id,
              },
            ],
            { session }
          );
        }
      }

      await recordAuditLog(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'INVOICE_RETURN',
          entityType: 'Invoice',
          entityId: String(invoice._id),
          afterState: { reason, totalRefundValue },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        session
      );

      updatedInvoice = invoice;
    });
  } finally {
    await session.endSession();
  }

  if (!updatedInvoice) {
    throw new AppError('Return processing failed', 500, false);
  }
  return updatedInvoice;
}
