import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { UdhariEntryModel } from '../../../database/models/UdhariEntry.js';
import { AppError } from '../middlewares/errorHandler.js';
import { recordAuditLog } from '../services/auditService.js';
import { getOverdueAgingReport, recordUdhariPayment } from '../services/udhariService.js';

export const udhariPaymentSchema = z
  .object({
    customerId: z.string().min(10),
    amount: z.number().positive(),
    paymentMode: z.enum(['CASH', 'UPI', 'CARD', 'ADJUSTMENT']),
    referenceNo: z.string().max(80).optional(),
    note: z.string().max(300).optional(),
  })
  .strict();

export const logReminderSchema = z
  .object({
    channel: z.enum(['WHATSAPP', 'SMS', 'PUSH', 'CALL']),
    message: z.string().min(3).max(400),
  })
  .strict();

export async function getAgingSummary(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const report = await getOverdueAgingReport();
    res.json(report);
  } catch (err) {
    next(err);
  }
}

export async function postUdhariPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as z.infer<typeof udhariPaymentSchema>;
    if (body.paymentMode === 'ADJUSTMENT' && req.user!.role === 'CASHIER') {
      throw new AppError('Only Owner or Manager can record manual udhari adjustments', 403);
    }

    const result = await recordUdhariPayment(
      body,
      { id: req.user!.id, role: req.user!.role },
      { ipAddress: req.ip, userAgent: req.headers['user-agent'] }
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function logPaymentReminder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { entryId } = req.params;
    if (!mongoose.isValidObjectId(entryId)) throw new AppError('Invalid udhari entry ID', 400);

    const { channel, message } = req.body as z.infer<typeof logReminderSchema>;
    const updated = await UdhariEntryModel.findByIdAndUpdate(
      entryId,
      {
        $push: {
          reminderLogs: {
            sentAt: new Date(),
            channel,
            message,
            sentBy: req.user!.id,
          },
        },
      },
      { new: true }
    );

    if (!updated) throw new AppError('Udhari entry not found', 404);

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'UDHARI_REMINDER',
      entityType: 'UdhariEntry',
      entityId: String(updated._id),
      afterState: { channel },
      ipAddress: req.ip,
    });

    res.json({ entry: updated });
  } catch (err) {
    next(err);
  }
}
