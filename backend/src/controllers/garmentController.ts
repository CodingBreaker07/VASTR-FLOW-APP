import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { GARMENT_SIZES, GarmentModel } from '../../../database/models/Garment.js';
import { LowStockAlertModel } from '../../../database/models/LowStockAlert.js';
import { StockMovementModel } from '../../../database/models/StockMovement.js';
import { AppError } from '../middlewares/errorHandler.js';
import { recordAuditLog } from '../services/auditService.js';
import { notifyLowStock } from '../services/notificationService.js';

export const createGarmentSchema = z
  .object({
    sku: z.string().min(2).max(40),
    barcode: z.string().min(4).max(64).optional(),
    name: z.string().min(2).max(140),
    category: z.string().min(2).max(60),
    brand: z.string().min(1).max(60),
    lotNumber: z.string().min(1).max(40),
    size: z.enum(GARMENT_SIZES),
    color: z.string().min(1).max(40),
    design: z.string().min(1).max(80),
    fabric: z.string().max(60).optional(),
    hsnCode: z.string().min(4).max(12).default('6205'),
    gstRate: z.union([z.literal(0), z.literal(5), z.literal(12), z.literal(18)]),
    purchasePrice: z.number().min(0),
    sellingPrice: z.number().min(0),
    mrp: z.number().min(0),
    quantity: z.number().int().min(0).default(0),
    lowStockThreshold: z.number().int().min(0).default(5),
  })
  .strict();

export const adjustStockSchema = z
  .object({
    type: z.enum(['STOCK_IN', 'ADJUSTMENT', 'DAMAGE_WRITE_OFF']),
    quantityDelta: z.number().int().refine((n) => n !== 0, 'Quantity delta cannot be zero'),
    unitCost: z.number().min(0).optional(),
    reason: z.string().min(2).max(250),
  })
  .strict();

export async function listGarments(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const size = typeof req.query.size === 'string' ? req.query.size.trim() : '';
    const lowStockOnly = req.query.lowStockOnly === 'true';

    const filter: Record<string, unknown> = { isActive: true };
    if (category) filter.category = category;
    if (size) filter.size = size;
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ sku: regex }, { barcode: regex }, { name: regex }, { brand: regex }, { color: regex }, { design: regex }];
    }
    if (lowStockOnly) {
      filter.$expr = { $lte: ['$quantity', '$lowStockThreshold'] };
    }

    const items = await GarmentModel.find(filter).sort({ updatedAt: -1 }).limit(100).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function lookupByBarcodeOrSku(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const code = String(req.params.code || '').trim();
    if (!code) throw new AppError('Code parameter required', 400);

    const garment = await GarmentModel.findOne({
      isActive: true,
      $or: [{ barcode: code }, { sku: code.toUpperCase() }],
    }).lean();

    if (!garment) throw new AppError('Garment SKU or barcode not found', 404);
    res.json({ garment });
  } catch (err) {
    next(err);
  }
}

export async function createGarment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = req.body as z.infer<typeof createGarmentSchema>;
    const garment = await GarmentModel.create({
      ...data,
      sku: data.sku.toUpperCase(),
    });

    if (garment.quantity > 0) {
      await StockMovementModel.create({
        garmentId: garment._id,
        sku: garment.sku,
        type: 'STOCK_IN',
        quantityDelta: garment.quantity,
        previousQty: 0,
        newQty: garment.quantity,
        unitCost: garment.purchasePrice,
        reason: 'Initial stock creation',
        performedBy: req.user!.id,
      });
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'GARMENT_UPDATE',
      entityType: 'Garment',
      entityId: String(garment._id),
      afterState: { sku: garment.sku, quantity: garment.quantity, sellingPrice: garment.sellingPrice },
      ipAddress: req.ip,
    });

    res.status(201).json({ garment });
  } catch (err) {
    next(err);
  }
}

export async function adjustGarmentStock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw new AppError('Invalid garment ID', 400);

    const data = req.body as z.infer<typeof adjustStockSchema>;
    const garment = await GarmentModel.findById(id);
    if (!garment || !garment.isActive) throw new AppError('Garment not found', 404);

    const prevQty = garment.quantity;
    const newQty = prevQty + data.quantityDelta;
    if (newQty < 0) throw new AppError('Stock quantity cannot become negative', 400);

    garment.quantity = newQty;
    await garment.save();

    await StockMovementModel.create({
      garmentId: garment._id,
      sku: garment.sku,
      type: data.type,
      quantityDelta: data.quantityDelta,
      previousQty: prevQty,
      newQty,
      unitCost: data.unitCost ?? garment.purchasePrice,
      reason: data.reason,
      performedBy: req.user!.id,
    });

    if (newQty <= garment.lowStockThreshold) {
      await LowStockAlertModel.findOneAndUpdate(
        { garmentId: garment._id, status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] } },
        {
          garmentId: garment._id,
          sku: garment.sku,
          garmentName: garment.name,
          category: garment.category,
          size: garment.size,
          currentQty: newQty,
          threshold: garment.lowStockThreshold,
          status: 'ACTIVE',
          notifiedAt: new Date(),
        },
        { upsert: true, new: true }
      );
      await notifyLowStock(garment.sku, garment.name, garment.size, newQty, garment.lowStockThreshold);
    } else {
      await LowStockAlertModel.updateMany(
        { garmentId: garment._id, status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] } },
        { $set: { status: 'RESOLVED', resolvedAt: new Date() } }
      );
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: data.type === 'STOCK_IN' ? 'STOCK_IN' : 'STOCK_ADJUST',
      entityType: 'Garment',
      entityId: String(garment._id),
      beforeState: { quantity: prevQty },
      afterState: { quantity: newQty, reason: data.reason },
      ipAddress: req.ip,
    });

    res.json({ garment });
  } catch (err) {
    next(err);
  }
}

export async function listLowStockAlerts(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const alerts = await LowStockAlertModel.find({ status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] } })
      .sort({ currentQty: 1, updatedAt: -1 })
      .lean();
    res.json({ alerts });
  } catch (err) {
    next(err);
  }
}
