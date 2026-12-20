import { jsPDF } from 'jspdf';
import { Download, FileText } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { BusinessProfile, Invoice, Party, PaymentEntry } from '../types/billing';
import { formatINR, formatShortDate } from '../utils/indianFormat';
import { triggerFileDownload } from '../utils/invoiceExporter';

interface GstReportsViewProps {
  business: BusinessProfile;
  invoices: Invoice[];
  parties: Party[];
  payments: PaymentEntry[];
}

type Period = 'daily' | 'monthly' | 'quarterly' | 'yearly';

export const GstReportsView: React.FC<GstReportsViewProps> = ({
  business,
  invoices,
  parties,
  payments,
}) => {
  const [period, setPeriod] = useState<Period>('monthly');

  const stats = useMemo(() => {
    const now = new Date();
    const filtered = invoices.filter((inv) => {
      if (inv.docType === 'ESTIMATE') return false;
      const d = new Date(inv.invoiceDate);
      if (period === 'daily') return inv.invoiceDate === now.toISOString().slice(0, 10);
      if (period === 'monthly') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      if (period === 'quarterly') {
        return (
          Math.floor(d.getMonth() / 3) === Math.floor(now.getMonth() / 3) &&
          d.getFullYear() === now.getFullYear()
        );
      }
      return d.getFullYear() === now.getFullYear();
    });

    const netSales = filtered.reduce(
      (s, i) => s + (i.docType === 'CREDIT_NOTE' ? -i.grandTotal : i.grandTotal),
      0
    );
    const taxableTotal = filtered.reduce(
      (s, i) => s + (i.docType === 'CREDIT_NOTE' ? -i.taxableTotal : i.taxableTotal),
      0
    );
    const cgst = filtered.reduce(
      (s, i) => s + (i.docType === 'CREDIT_NOTE' ? -i.cgstTotal : i.cgstTotal),
      0
    );
    const sgst = filtered.reduce(
      (s, i) => s + (i.docType === 'CREDIT_NOTE' ? -i.sgstTotal : i.sgstTotal),
      0
    );
    const igst = filtered.reduce(
      (s, i) => s + (i.docType === 'CREDIT_NOTE' ? -i.igstTotal : i.igstTotal),
      0
    );
    const profit = filtered.reduce(
      (s, i) => s + (i.docType === 'CREDIT_NOTE' ? -i.estimatedProfit : i.estimatedProfit),
      0
    );
    const margin = taxableTotal > 0 ? (profit / taxableTotal) * 100 : 0;

    // HSN-wise GST Summary (for GSTR-1 filing)
    const hsnMap = new Map<
      string,
      { hsn: string; qty: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }
    >();
    for (const inv of filtered) {
      const sign = inv.docType === 'CREDIT_NOTE' ? -1 : 1;
      for (const item of inv.items) {
        const cur = hsnMap.get(item.hsnCode) || {
          hsn: item.hsnCode,
          qty: 0,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          total: 0,
        };
        cur.qty += sign * item.qty;
        cur.taxable += sign * item.taxableValue;
        cur.cgst += sign * item.cgst;
        cur.sgst += sign * item.sgst;
        cur.igst += sign * item.igst;
        cur.total += sign * item.amount;
        hsnMap.set(item.hsnCode, cur);
      }
    }

    const totalCollect = parties.filter((p) => p.balance > 0).reduce((s, p) => s + p.balance, 0);

    return {
      invoices: filtered,
      netSales,
      taxableTotal,
      cgst,
      sgst,
      igst,
      totalGst: cgst + sgst + igst,
      profit,
      margin,
      hsnRows: Array.from(hsnMap.values()),
      totalCollect,
    };
  }, [invoices, parties, period]);

  const exportCsv = () => {
    const safeCell = (v: string | number) => {
      const s = String(v);
      const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const rows = [
      ['GSTR-1 & Sales Report', `${business.businessName} (${business.gstin})`],
      ['Period', period.toUpperCase()],
      ['Net Sales', stats.netSales.toFixed(2)],
      ['Taxable Value', stats.taxableTotal.toFixed(2)],
      ['CGST', stats.cgst.toFixed(2)],
      ['SGST', stats.sgst.toFixed(2)],
      ['IGST', stats.igst.toFixed(2)],
      ['Estimated Profit', stats.profit.toFixed(2)],
      [],
      ['Invoice No', 'Date', 'Party', 'Party GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Grand Total', 'Status'],
      ...stats.invoices.map((i) => [
        i.invoiceNumber,
        i.invoiceDate,
        i.partyName,
        i.partyGstin || 'URP',
        i.taxableTotal.toFixed(2),
        i.cgstTotal.toFixed(2),
        i.sgstTotal.toFixed(2),
        i.igstTotal.toFixed(2),
        i.grandTotal.toFixed(2),
        i.paymentStatus,
      ]),
    ];
    const csv = rows.map((r) => r.map(safeCell).join(',')).join('\n');
    triggerFileDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      `${business.invoicePrefix}-${period}-gstr1-report.csv`
    );
  };

  const exportPdf = () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    doc.setFontSize(16);
    doc.text(business.businessName, 14, 18);
    doc.setFontSize(10);
    doc.text(`GSTIN: ${business.gstin} | Owner: ${business.ownerName}`, 14, 24);
    doc.text(`GST & Profit Report (${period.toUpperCase()})`, 14, 32);

    doc.text(`Net Sales: INR ${stats.netSales.toFixed(2)}`, 14, 42);
    doc.text(`Taxable Value: INR ${stats.taxableTotal.toFixed(2)}`, 14, 48);
    doc.text(
      `CGST: INR ${stats.cgst.toFixed(2)} | SGST: INR ${stats.sgst.toFixed(2)} | IGST: INR ${stats.igst.toFixed(2)}`,
      14,
      54
    );
    doc.text(
      `Est. Profit: INR ${stats.profit.toFixed(2)} (${stats.margin.toFixed(1)}%) | Receivable: INR ${stats.totalCollect.toFixed(2)}`,
      14,
      60
    );

    let y = 74;
    doc.setFontSize(11);
    doc.text('HSN-Wise GST Summary (GSTR-1)', 14, y);
    y += 7;
    doc.setFontSize(9);
    for (const row of stats.hsnRows) {
      doc.text(
        `HSN ${row.hsn} | Qty: ${row.qty} | Taxable: ${row.taxable.toFixed(2)} | CGST: ${row.cgst.toFixed(2)} | SGST: ${row.sgst.toFixed(2)} | IGST: ${row.igst.toFixed(2)}`,
        14,
        y
      );
      y += 6;
    }

    const blob = doc.output('blob');
    triggerFileDownload(blob, `${business.invoicePrefix}-${period}-gst-report.pdf`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          {(['daily', 'monthly', 'quarterly', 'yearly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg capitalize whitespace-nowrap ${
                period === p ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="h-10 px-4 bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-xl hover:bg-slate-50 inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            GSTR-1 CSV
          </button>
          <button
            type="button"
            onClick={exportPdf}
            className="h-10 px-4 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Net Sales ({period})</p>
          <p className="text-xl font-bold text-slate-900 font-mono-num mt-1">
            {formatINR(stats.netSales)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">{stats.invoices.length} invoices</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Total GST Output</p>
          <p className="text-xl font-bold text-blue-700 font-mono-num mt-1">
            {formatINR(stats.totalGst, true)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
            C {stats.cgst.toFixed(0)} · S {stats.sgst.toFixed(0)} · I {stats.igst.toFixed(0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Estimated Profit</p>
          <p className="text-xl font-bold text-emerald-700 font-mono-num mt-1">
            {formatINR(stats.profit)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 font-mono-num">{stats.margin.toFixed(1)}% margin</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Pending Udhari</p>
          <p className="text-xl font-bold text-red-600 font-mono-num mt-1">
            {formatINR(stats.totalCollect)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Active receivables</p>
        </div>
      </div>

      {/* HSN Summary Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">HSN-Wise GST Summary (GSTR-1)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">HSN Code</th>
                <th className="py-3 px-4 text-right">Qty</th>
                <th className="py-3 px-4 text-right">Taxable</th>
                <th className="py-3 px-4 text-right">CGST</th>
                <th className="py-3 px-4 text-right">SGST</th>
                <th className="py-3 px-4 text-right">IGST</th>
                <th className="py-3 px-4 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-num">
              {stats.hsnRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 font-sans">
                    No GST invoices recorded in this period.
                  </td>
                </tr>
              ) : (
                stats.hsnRows.map((row) => (
                  <tr key={row.hsn}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{row.hsn}</td>
                    <td className="py-3 px-4 text-right">{row.qty}</td>
                    <td className="py-3 px-4 text-right">{formatINR(row.taxable, true)}</td>
                    <td className="py-3 px-4 text-right">{formatINR(row.cgst, true)}</td>
                    <td className="py-3 px-4 text-right">{formatINR(row.sgst, true)}</td>
                    <td className="py-3 px-4 text-right">{formatINR(row.igst, true)}</td>
                    <td className="py-3 px-4 text-right font-bold">{formatINR(row.total, true)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daybook / Payment Receipts */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Daybook — Recent Payments</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {payments.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No payments recorded yet.</div>
          ) : (
            payments.slice(0, 8).map((p) => (
              <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{p.partyName}</p>
                  <p className="text-xs text-slate-500">
                    <span className="font-mono-num">{p.receiptNo}</span> · {formatShortDate(p.date)} · {p.mode}
                    {p.note ? ` · ${p.note}` : ''}
                  </p>
                </div>
                <span
                  className={`text-sm font-bold font-mono-num ${
                    p.type === 'PAYMENT_IN' ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {p.type === 'PAYMENT_IN' ? '+' : '-'}
                  {formatINR(p.amount)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
