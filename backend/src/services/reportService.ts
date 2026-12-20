import PDFDocument from 'pdfkit';
import { InvoiceModel, type IInvoice } from '../../../database/models/Invoice.js';
import { StoreSettingsModel } from '../../../database/models/StoreSettings.js';
import { getOverdueAgingReport, type AgingBucketSummary } from './udhariService.js';

export type ReportPeriod = 'daily' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

export interface StoreReportSummary {
  period: ReportPeriod;
  startDate: string;
  endDate: string;
  invoiceCount: number;
  returnCount: number;
  grossSales: number;
  discountsTotal: number;
  netSales: number;
  gstSummary: {
    taxableTotal: number;
    cgst: number;
    sgst: number;
    igst: number;
    totalTax: number;
  };
  paymentBreakdown: {
    cash: number;
    upi: number;
    card: number;
    udhari: number;
  };
  estimatedProfit: number;
  profitMarginPercent: number;
  topGarments: Array<{ sku: string; name: string; size: string; unitsSold: number; revenue: number }>;
  sizeBreakdown: Array<{ size: string; unitsSold: number; revenue: number }>;
  udhariAging: AgingBucketSummary;
}

export function resolveReportRange(params: {
  period: ReportPeriod;
  date?: string;
  month?: number;
  quarter?: number;
  year?: number;
  startDate?: string;
  endDate?: string;
}): { start: Date; end: Date } {
  const now = new Date();
  const year = params.year ?? now.getUTCFullYear();

  switch (params.period) {
    case 'daily': {
      const target = params.date ? new Date(params.date) : now;
      const start = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate(), 0, 0, 0));
      const end = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate(), 23, 59, 59, 999));
      return { start, end };
    }
    case 'monthly': {
      const monthIdx = (params.month ?? now.getUTCMonth() + 1) - 1;
      const start = new Date(Date.UTC(year, monthIdx, 1, 0, 0, 0));
      const end = new Date(Date.UTC(year, monthIdx + 1, 0, 23, 59, 59, 999));
      return { start, end };
    }
    case 'quarterly': {
      const q = params.quarter ?? Math.floor(now.getUTCMonth() / 3) + 1;
      const startMonth = (q - 1) * 3;
      const start = new Date(Date.UTC(year, startMonth, 1, 0, 0, 0));
      const end = new Date(Date.UTC(year, startMonth + 3, 0, 23, 59, 59, 999));
      return { start, end };
    }
    case 'yearly': {
      const start = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
      const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
      return { start, end };
    }
    case 'custom': {
      const start = params.startDate ? new Date(params.startDate) : new Date(Date.UTC(year, now.getUTCMonth(), 1));
      const end = params.endDate ? new Date(params.endDate) : now;
      end.setUTCHours(23, 59, 59, 999);
      return { start, end };
    }
  }
}

export async function generateStoreReport(params: {
  period: ReportPeriod;
  date?: string;
  month?: number;
  quarter?: number;
  year?: number;
  startDate?: string;
  endDate?: string;
}): Promise<StoreReportSummary> {
  const { start, end } = resolveReportRange(params);

  const invoices = await InvoiceModel.find({
    createdAt: { $gte: start, $lte: end },
    status: { $ne: 'VOIDED' },
  }).lean();

  let grossSales = 0;
  let discountsTotal = 0;
  let netSales = 0;
  let returnCount = 0;
  let taxableTotal = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  let estimatedProfit = 0;
  const paymentBreakdown = { cash: 0, upi: 0, card: 0, udhari: 0 };

  const garmentMap = new Map<string, { sku: string; name: string; size: string; unitsSold: number; revenue: number }>();
  const sizeMap = new Map<string, { size: string; unitsSold: number; revenue: number }>();

  for (const inv of invoices) {
    if (inv.status === 'RETURNED') {
      returnCount += 1;
      continue;
    }

    grossSales += inv.subtotal;
    discountsTotal += inv.itemDiscountTotal + inv.billDiscount;
    netSales += inv.grandTotal;
    taxableTotal += inv.taxableTotal;
    cgst += inv.totalCgst;
    sgst += inv.totalSgst;
    igst += inv.totalIgst;
    estimatedProfit += inv.estimatedProfit;

    paymentBreakdown.cash += inv.paymentBreakdown?.cash ?? 0;
    paymentBreakdown.upi += inv.paymentBreakdown?.upi ?? 0;
    paymentBreakdown.card += inv.paymentBreakdown?.card ?? 0;
    paymentBreakdown.udhari += inv.paymentBreakdown?.udhari ?? 0;

    for (const item of inv.items) {
      const gKey = `${item.sku}:${item.size}`;
      const gEntry = garmentMap.get(gKey) || {
        sku: item.sku,
        name: item.name,
        size: item.size,
        unitsSold: 0,
        revenue: 0,
      };
      gEntry.unitsSold += item.quantity;
      gEntry.revenue += item.lineTotal;
      garmentMap.set(gKey, gEntry);

      const sEntry = sizeMap.get(item.size) || { size: item.size, unitsSold: 0, revenue: 0 };
      sEntry.unitsSold += item.quantity;
      sEntry.revenue += item.lineTotal;
      sizeMap.set(item.size, sEntry);
    }
  }

  const aging = await getOverdueAgingReport();
  const profitMarginPercent = taxableTotal > 0 ? Math.round((estimatedProfit / taxableTotal) * 10000) / 100 : 0;

  return {
    period: params.period,
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    invoiceCount: invoices.filter((i) => i.status !== 'RETURNED').length,
    returnCount,
    grossSales: Math.round(grossSales * 100) / 100,
    discountsTotal: Math.round(discountsTotal * 100) / 100,
    netSales: Math.round(netSales * 100) / 100,
    gstSummary: {
      taxableTotal: Math.round(taxableTotal * 100) / 100,
      cgst: Math.round(cgst * 100) / 100,
      sgst: Math.round(sgst * 100) / 100,
      igst: Math.round(igst * 100) / 100,
      totalTax: Math.round((cgst + sgst + igst) * 100) / 100,
    },
    paymentBreakdown,
    estimatedProfit: Math.round(estimatedProfit * 100) / 100,
    profitMarginPercent,
    topGarments: Array.from(garmentMap.values()).sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 10),
    sizeBreakdown: Array.from(sizeMap.values()).sort((a, b) => b.unitsSold - a.unitsSold),
    udhariAging: aging.buckets,
  };
}

export function buildReportCsv(report: StoreReportSummary): string {
  const escapeCsv = (v: string | number) => {
    const s = String(v);
    // Prevent CSV formula injection in spreadsheet apps
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const lines = [
    ['Metric', 'Value'].map(escapeCsv).join(','),
    ['Period', report.period].map(escapeCsv).join(','),
    ['Start Date', report.startDate].map(escapeCsv).join(','),
    ['End Date', report.endDate].map(escapeCsv).join(','),
    ['Invoices', report.invoiceCount].map(escapeCsv).join(','),
    ['Returns', report.returnCount].map(escapeCsv).join(','),
    ['Gross Sales (INR)', report.grossSales].map(escapeCsv).join(','),
    ['Discounts (INR)', report.discountsTotal].map(escapeCsv).join(','),
    ['Net Sales (INR)', report.netSales].map(escapeCsv).join(','),
    ['Taxable Value (INR)', report.gstSummary.taxableTotal].map(escapeCsv).join(','),
    ['CGST (INR)', report.gstSummary.cgst].map(escapeCsv).join(','),
    ['SGST (INR)', report.gstSummary.sgst].map(escapeCsv).join(','),
    ['IGST (INR)', report.gstSummary.igst].map(escapeCsv).join(','),
    ['Estimated Profit (INR)', report.estimatedProfit].map(escapeCsv).join(','),
    ['Margin (%)', report.profitMarginPercent].map(escapeCsv).join(','),
    ['Cash (INR)', report.paymentBreakdown.cash].map(escapeCsv).join(','),
    ['UPI (INR)', report.paymentBreakdown.upi].map(escapeCsv).join(','),
    ['Card (INR)', report.paymentBreakdown.card].map(escapeCsv).join(','),
    ['Udhari Issued (INR)', report.paymentBreakdown.udhari].map(escapeCsv).join(','),
    ['Pending Udhari Total (INR)', report.udhariAging.totalOutstanding].map(escapeCsv).join(','),
    ['Overdue 1-15 Days (INR)', report.udhariAging.days1To15].map(escapeCsv).join(','),
    ['Overdue 16-30 Days (INR)', report.udhariAging.days16To30].map(escapeCsv).join(','),
    ['Overdue 30+ Days (INR)', report.udhariAging.days30Plus].map(escapeCsv).join(','),
    '',
    ['SKU', 'Garment', 'Size', 'Units Sold', 'Revenue (INR)'].map(escapeCsv).join(','),
    ...report.topGarments.map((g) => [g.sku, g.name, g.size, g.unitsSold, g.revenue].map(escapeCsv).join(',')),
  ];

  return lines.join('\n');
}

export async function buildReportPdfBuffer(report: StoreReportSummary): Promise<Buffer> {
  const settings = await StoreSettingsModel.findOne({ storeKey: 'PRIMARY' }).lean();
  const doc = new PDFDocument({ margin: 40, size: 'A4' });
  const chunks: Buffer[] = [];

  return new Promise((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).text(settings?.storeName || 'VastraFlow Garments & Apparel', { align: 'left' });
    doc.fontSize(10).text(`GSTIN: ${settings?.gstin || 'N/A'} | ${settings?.address || ''}`);
    doc.moveDown(0.6);
    doc.fontSize(13).text(`Store Performance Report (${report.period.toUpperCase()})`);
    doc.fontSize(9).text(`Range: ${report.startDate.slice(0, 10)} to ${report.endDate.slice(0, 10)}`);
    doc.moveDown(1);

    doc.fontSize(11).text('Sales & Tax Summary', { underline: true });
    doc.fontSize(10);
    doc.text(`Invoices: ${report.invoiceCount}   |   Returns: ${report.returnCount}`);
    doc.text(`Gross Sales: INR ${report.grossSales.toFixed(2)}   |   Discounts: INR ${report.discountsTotal.toFixed(2)}`);
    doc.text(`Net Sales: INR ${report.netSales.toFixed(2)}   |   Est. Profit: INR ${report.estimatedProfit.toFixed(2)} (${report.profitMarginPercent}%)`);
    doc.text(`CGST: INR ${report.gstSummary.cgst.toFixed(2)}   |   SGST: INR ${report.gstSummary.sgst.toFixed(2)}   |   IGST: INR ${report.gstSummary.igst.toFixed(2)}`);
    doc.moveDown(0.8);

    doc.fontSize(11).text('Payment Mode Breakdown', { underline: true });
    doc.fontSize(10).text(
      `Cash: INR ${report.paymentBreakdown.cash.toFixed(2)} | UPI: INR ${report.paymentBreakdown.upi.toFixed(2)} | Card: INR ${report.paymentBreakdown.card.toFixed(2)} | Udhari: INR ${report.paymentBreakdown.udhari.toFixed(2)}`
    );
    doc.moveDown(0.8);

    doc.fontSize(11).text('Udhari & Overdue Aging', { underline: true });
    doc.fontSize(10).text(
      `Total Pending: INR ${report.udhariAging.totalOutstanding.toFixed(2)} | 1-15d: INR ${report.udhariAging.days1To15.toFixed(2)} | 16-30d: INR ${report.udhariAging.days16To30.toFixed(2)} | 30+d: INR ${report.udhariAging.days30Plus.toFixed(2)}`
    );
    doc.moveDown(0.8);

    doc.fontSize(11).text('Top Moving Garments', { underline: true });
    doc.fontSize(9);
    for (const g of report.topGarments) {
      doc.text(`${g.sku} — ${g.name} (${g.size}) — ${g.unitsSold} pcs — INR ${g.revenue.toFixed(2)}`);
    }

    doc.end();
  });
}

export async function buildInvoicePdfBuffer(invoice: IInvoice): Promise<Buffer> {
  const settings = await StoreSettingsModel.findOne({ storeKey: 'PRIMARY' }).lean();
  const doc = new PDFDocument({ margin: 36, size: 'A5' });
  const chunks: Buffer[] = [];

  return new Promise((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(15).text(settings?.storeName || 'VastraFlow Retail');
    doc.fontSize(8).text(`GSTIN: ${settings?.gstin || ''} | ${settings?.phone || ''}`);
    doc.text(settings?.address || '');
    doc.moveDown(0.5);

    doc.fontSize(11).text(`TAX INVOICE: ${invoice.invoiceNumber}`);
    doc.fontSize(9).text(`Date: ${new Date(invoice.createdAt).toLocaleString('en-IN')}`);
    doc.text(`Customer: ${invoice.customerName}${invoice.customerPhone ? ' (' + invoice.customerPhone + ')' : ''}`);
    if (invoice.customerGstin) doc.text(`Customer GSTIN: ${invoice.customerGstin}`);
    doc.moveDown(0.6);

    doc.fontSize(9).text('Items:', { underline: true });
    for (const item of invoice.items) {
      doc.text(
        `${item.name} [${item.size}/${item.color}] x${item.quantity} @ ${item.unitPrice.toFixed(2)} (GST ${item.gstRate}%) = INR ${item.lineTotal.toFixed(2)}`
      );
    }
    doc.moveDown(0.6);
    doc.text(`Taxable: INR ${invoice.taxableTotal.toFixed(2)}`);
    doc.text(
      `CGST: INR ${invoice.totalCgst.toFixed(2)} | SGST: INR ${invoice.totalSgst.toFixed(2)} | IGST: INR ${invoice.totalIgst.toFixed(2)}`
    );
    if (invoice.billDiscount > 0) doc.text(`Bill Discount: -INR ${invoice.billDiscount.toFixed(2)}`);
    doc.fontSize(12).text(`Grand Total: INR ${invoice.grandTotal.toFixed(2)}`);
    doc.fontSize(9).text(`Paid: INR ${invoice.paidAmount.toFixed(2)} (${invoice.paymentMode}) | Udhari Due: INR ${invoice.udhariAmount.toFixed(2)}`);

    doc.end();
  });
}
