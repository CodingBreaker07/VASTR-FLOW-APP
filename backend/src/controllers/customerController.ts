import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { CustomerModel } from '../../../database/models/Customer.js';
import { InvoiceModel } from '../../../database/models/Invoice.js';
import { UdhariEntryModel } from '../../../database/models/UdhariEntry.js';
import { AppError } from '../middlewares/errorHandler.js';

export const upsertCustomerSchema = z
  .object({
    name: z.string().min(2).max(100),
    phone: z.string().min(8).max(20),
    email: z.string().email().max(120).optional().or(z.literal('')),
    address: z.string().max(250).optional(),
    gstin: z
      .string()
      .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format')
      .optional()
      .or(z.literal('')),
    stateCode: z.string().max(4).optional(),
    creditLimit: z.number().min(0).max(500000).optional(),
    notes: z.string().max(300).optional(),
  })
  .strict();

export async function listCustomers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const withUdhariOnly = req.query.withUdhariOnly === 'true';

    const filter: Record<string, unknown> = { isActive: true };
    if (withUdhariOnly) filter.udhariBalance = { $gt: 0 };
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { phone: regex }];
    }

    const customers = await CustomerModel.find(filter).sort({ udhariBalance: -1, updatedAt: -1 }).limit(100).lean();
    res.json({ customers });
  } catch (err) {
    next(err);
  }
}

export async function createCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = req.body as z.infer<typeof upsertCustomerSchema>;
    const existing = await CustomerModel.findOne({ phone: data.phone }).lean();
    if (existing) throw new AppError('Customer with this phone number already exists', 409);

    const customer = await CustomerModel.create({
      ...data,
      email: data.email || undefined,
      gstin: data.gstin || undefined,
    });
    res.status(201).json({ customer });
  } catch (err) {
    next(err);
  }
}

export async function getCustomerDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw new AppError('Invalid customer ID', 400);

    const customer = await CustomerModel.findById(id).lean();
    if (!customer) throw new AppError('Customer not found', 404);

    const [invoices, udhariLedger] = await Promise.all([
      InvoiceModel.find({ customerId: id }).sort({ createdAt: -1 }).limit(25).lean(),
      UdhariEntryModel.find({ customerId: id }).sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    res.json({ customer, invoices, udhariLedger });
  } catch (err) {
    next(err);
  }
}
