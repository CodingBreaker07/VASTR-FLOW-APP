import { CheckCircle2, FileText, Plus, Search, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { Invoice } from '../types/billing';
import { formatINR, formatShortDate } from '../utils/indianFormat';

interface InvoicesViewProps {
  invoices: Invoice[];
  onOpenInvoice: (invoice: Invoice) => void;
  onCreateNew: () => void;
  onMarkPaid: (invoiceId: string) => void;
  onDeleteInvoice: (invoiceId: string) => void;
}

type FilterType = 'ALL' | 'PAID' | 'UNPAID' | 'ESTIMATE';

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  invoices,
  onOpenInvoice,
  onCreateNew,
  onMarkPaid,
  onDeleteInvoice,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (filter === 'PAID' && inv.paymentStatus !== 'PAID') return false;
      if (filter === 'UNPAID' && inv.balanceDue <= 0) return false;
      if (filter === 'ESTIMATE' && inv.docType !== 'ESTIMATE') return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.partyName.toLowerCase().includes(q) ||
        (inv.partyPhone || '').toLowerCase().includes(q) ||
        inv.eInvoice.irn.toLowerCase().includes(q)
      );
    });
  }, [invoices, query, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search invoice no, party, phone, or IRN..."
            className="w-full h-11 pl-10 pr-3 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            {(
              [
                ['ALL', 'All'],
                ['UNPAID', 'Due'],
                ['PAID', 'Paid'],
                ['ESTIMATE', 'Estimates'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                  filter === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onCreateNew}
            className="hidden sm:inline-flex h-11 px-4 bg-blue-700 text-white text-xs font-semibold rounded-xl hover:bg-blue-800 items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Bill
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">No matching bills found.</p>
          </div>
        ) : (
          filtered.map((inv) => (
            <div
              key={inv.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
            >
              <button
                type="button"
                onClick={() => onOpenInvoice(inv)}
                className="text-left flex-1 min-w-0"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 truncate">{inv.partyName}</span>
                  <span className="text-xs font-mono-num text-slate-500">{inv.invoiceNumber}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  <span>{formatShortDate(inv.invoiceDate)}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{inv.docType.replace(/_/g, ' ')}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{inv.items.length} item{inv.items.length === 1 ? '' : 's'}</span>
                  {inv.eInvoice.enabled ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="text-blue-700 font-medium">E-Invoice IRN</span>
                    </>
                  ) : null}
                </p>
              </button>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <div className="text-left sm:text-right">
                  <p className="text-sm font-bold text-slate-900 font-mono-num">
                    {formatINR(inv.grandTotal, true)}
                  </p>
                  <p
                    className={`text-xs font-medium ${
                      inv.balanceDue > 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {inv.balanceDue > 0 ? `Due ${formatINR(inv.balanceDue)}` : `Paid · ${inv.paymentMode}`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {inv.balanceDue > 0 ? (
                    <button
                      type="button"
                      onClick={() => onMarkPaid(inv.id)}
                      className="min-h-[40px] px-3 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Paid
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onOpenInvoice(inv)}
                    className="min-h-[40px] px-3.5 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Image / PDF
                  </button>

                  {confirmDeleteId === inv.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteInvoice(inv.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[40px] px-3 bg-red-600 text-white text-xs font-semibold rounded-xl hover:bg-red-700 whitespace-nowrap"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] px-2.5 bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(inv.id)}
                      className="min-h-[40px] min-w-[40px] border border-slate-200 text-slate-500 rounded-xl inline-flex items-center justify-center hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                      aria-label={`Remove bill ${inv.invoiceNumber}`}
                      title="Delete bill (restores stock & adjusts party balance)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
