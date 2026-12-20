import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { recordAuditLog } from '../services/auditService.js';
import {
  buildReportCsv,
  buildReportPdfBuffer,
  generateStoreReport,
  type ReportPeriod,
} from '../services/reportService.js';

export const reportQuerySchema = z.object({
  period: z.enum(['daily', 'monthly', 'quarterly', 'yearly', 'custom']).default('monthly'),
  date: z.string().optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  quarter: z.coerce.number().int().min(1).max(4).optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  format: z.enum(['json', 'csv', 'pdf']).default('json'),
});

export async function getStoreReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const q = req.query as unknown as z.infer<typeof reportQuerySchema>;
    const report = await generateStoreReport({
      period: q.period as ReportPeriod,
      date: q.date,
      month: q.month,
      quarter: q.quarter,
      year: q.year,
      startDate: q.startDate,
      endDate: q.endDate,
    });

    if (q.format === 'csv') {
      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'REPORT_EXPORT',
        entityType: 'Report',
        afterState: { period: q.period, format: 'csv' },
        ipAddress: req.ip,
      });
      const csv = buildReportCsv(report);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="vastraflow-${q.period}-report.csv"`);
      res.send(csv);
      return;
    }

    if (q.format === 'pdf') {
      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'REPORT_EXPORT',
        entityType: 'Report',
        afterState: { period: q.period, format: 'pdf' },
        ipAddress: req.ip,
      });
      const pdf = await buildReportPdfBuffer(report);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="vastraflow-${q.period}-report.pdf"`);
      res.send(pdf);
      return;
    }

    res.json({ report });
  } catch (err) {
    next(err);
  }
}
