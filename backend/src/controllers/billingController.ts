import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { InvoiceModel } from '../../../database/models/Invoice.js';
import { AppError } from '../middlewares/errorHandler.js';
import { createInvoiceWithTransaction, processInvoiceReturnOrExchange } from '../services/gstBillingService.js';
import { buildInvoicePdfBuffer } from '../services/reportService.js';

export const createInvoiceSchema = z
  .object({
    customerId: z.string().optional(),
    customerName: z.string().max(100).optional(),
    customerPhone: z.string().max(20).optional(),
    customerGstin: z.string().max(20).optional(),
    taxType: z.enum(['INTRA_STATE', 'INTER_STATE']).default('INTRA_STATE'),
    taxInclusive: z.boolean().default(true),
    items: z
      .array(
        z
          .object({
            garmentId: z.string().min(10),
            quantity: z.number().int().min(1).max(1000),
            itemDiscount: z.number().min(0).default(0),
          })
          .strict()
      )
      .min(1)
      .max(100),
    billDiscount: z.number().min(0).default(0),
    paymentMode: z.enum(['CASH', 'UPI', 'CARD', 'SPLIT', 'UDHARI']),
    paymentBreakdown: z
      .object({
        cash: z.number().min(0).default(0),
        upi: z.number().min(0).default(0),
        card: z.number().min(0).default(0),
        udhari: z.number().min(0).default(0),
      })
      .strict(),
    udhariDueDays: z.number().int().min(1).max(180).optional(),
    notes: z.string().max(300).optional(),
  })
  .strict();

export const returnInvoiceSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            garmentId: z.string().min(10),
            quantity: z.number().int().min(1),
          })
          .strict()
      )
      .min(1),
    reason: z.string().min(3).max(250),
  })
  .strict();

export async function createInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as z.infer<typeof createInvoiceSchema>;
    const invoice = await createInvoiceWithTransaction(
      body,
      { id: req.user!.id, role: req.user!.role },
      { ipAddress: req.ip, userAgent: req.headers['user-agent'] }
    );
    res.status(201).json({ invoice });
  } catch (err) {
    next(err);
  }
}

export async function listInvoices(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;

    const invoices = await InvoiceModel.find(filter).sort({ createdAt: -1 }).limit(50).lean();
    res.json({ invoices });
  } catch (err) {
    next(err);
  }
}

export async function getInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw new AppError('Invalid invoice ID', 400);

    const invoice = await InvoiceModel.findById(id).lean();
    if (!invoice) throw new AppError('Invoice not found', 404);
    res.json({ invoice });
  } catch (err) {
    next(err);
  }
}

export async function downloadInvoicePdf(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw new AppError('Invalid invoice ID', 400);

    const invoice = await InvoiceModel.findById(id);
    if (!invoice) throw new AppError('Invoice not found', 404);

    const pdf = await buildInvoicePdfBuffer(invoice);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${invoice.invoiceNumber}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
}

export async function returnInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id ?? '');
    const body = req.body as z.infer<typeof returnInvoiceSchema>;
    const invoice = await processInvoiceReturnOrExchange(
      id,
      body.items,
      body.reason,
      { id: req.user!.id, role: req.user!.role },
      { ipAddress: req.ip, userAgent: req.headers['user-agent'] }
    );
    res.json({ invoice });
  } catch (err) {
    next(err);
  }
}
