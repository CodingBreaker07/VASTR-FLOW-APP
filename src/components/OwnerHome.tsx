import {
  AlertTriangle,
  ArrowDownLeft,
  BarChart3,
  ChevronRight,
  FilePlus2,
  Landmark,
  PackagePlus,
  Receipt,
  Settings,
  UserPlus,
  Wallet,
} from 'lucide-react';
import React, { useMemo } from 'react';
import type { Invoice, StoreState } from '../types/billing';
import { calculateGirviInterest } from '../utils/imageHelpers';
import { formatINR, formatShortDate } from '../utils/indianFormat';

export type NavTab =
  | 'home'
  | 'invoices'
  | 'create'
  | 'girvi'
  | 'parties'
  | 'items'
  | 'reports'
  | 'settings';

interface OwnerHomeProps {
  state: StoreState;
  onNavigate: (tab: NavTab) => void;
  onOpenInvoice: (invoice: Invoice) => void;
  onOpenQuickPayment: () => void;
}

export const OwnerHome: React.FC<OwnerHomeProps> = ({
  state,
  onNavigate,
  onOpenInvoice,
  onOpenQuickPayment,
}) => {
  const metrics = useMemo(() => {
    const toCollect = state.parties
      .filter((p) => p.balance > 0)
      .reduce((s, p) => s + p.balance, 0);
    const toPay = state.parties
      .filter((p) => p.balance < 0)
      .reduce((s, p) => s + Math.abs(p.balance), 0);

    const now = new Date();
    const monthInvoices = state.invoices.filter((inv) => {
      if (inv.docType === 'ESTIMATE') return false;
      const d = new Date(inv.invoiceDate);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });

    const monthSales = monthInvoices.reduce(
      (s, i) => s + (i.docType === 'CREDIT_NOTE' ? -i.grandTotal : i.grandTotal),
      0
    );
    const todayStr = now.toISOString().slice(0, 10);
    const todaySales = state.invoices
      .filter((inv) => inv.invoiceDate === todayStr && inv.docType !== 'ESTIMATE')
      .reduce((s, i) => s + (i.docType === 'CREDIT_NOTE' ? -i.grandTotal : i.grandTotal), 0);

    const lowStockCount = state.items.filter((it) => it.stock <= it.lowStockAlert).length;
    const activeGirvi = (state.girviRecords || []).filter((g) => g.status !== 'RELEASED');
    const girviPrincipal = activeGirvi.reduce(
      (s, g) => s + calculateGirviInterest(g).remainingPrincipal,
      0
    );

    return {
      toCollect,
      toPay,
      monthSales,
      monthCount: monthInvoices.length,
      todaySales,
      lowStockCount,
      girviPrincipal,
      girviCount: activeGirvi.length,
    };
  }, [state]);

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Summary Cards (2x2 on Mobile, 4-col on Desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('parties')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>To Collect</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-emerald-700 font-mono-num mt-1.5">
            {formatINR(metrics.toCollect)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Customer udhari due</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('girvi')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Girvi Lent</span>
            <Landmark className="w-4 h-4 text-blue-700" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-blue-700 font-mono-num mt-1.5">
            {formatINR(metrics.girviPrincipal)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{metrics.girviCount} active pledges</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Monthly Sales</span>
            <Receipt className="w-4 h-4 text-slate-700" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-num mt-1.5">
            {formatINR(metrics.monthSales)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Today: <span className="font-mono-num">{formatINR(metrics.todaySales)}</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('items')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Low Stock / To Pay</span>
            <AlertTriangle
              className={`w-4 h-4 ${metrics.lowStockCount > 0 ? 'text-amber-600' : 'text-slate-400'}`}
            />
          </div>
          <p
            className={`text-xl sm:text-2xl font-bold font-mono-num mt-1.5 ${
              metrics.lowStockCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {metrics.lowStockCount} SKUs
          </p>
          <p className="text-xs text-slate-500 mt-1">
            To Pay: <span className="font-mono-num text-red-600">{formatINR(metrics.toPay)}</span>
          </p>
        </button>
      </div>

      {/* Quick Owner Actions */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Quick Actions</h2>
        <div className="grid grid-cols-3 sm:grid-cols-7 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('create')}
            className="min-h-[72px] p-3 rounded-xl bg-blue-700 text-white hover:bg-blue-800 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <FilePlus2 className="w-5 h-5" />
            <span className="text-xs font-semibold whitespace-nowrap">Create Bill</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('girvi')}
            className="min-h-[72px] p-3 rounded-xl bg-slate-900 text-white hover:bg-slate-800 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <Landmark className="w-5 h-5" />
            <span className="text-xs font-semibold whitespace-nowrap">Girvi / Loan</span>
          </button>

          <button
            type="button"
            onClick={onOpenQuickPayment}
            className="min-h-[72px] p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 hover:bg-slate-100 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <Wallet className="w-5 h-5 text-emerald-700" />
            <span className="text-xs font-semibold whitespace-nowrap">Payment In</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('parties')}
            className="min-h-[72px] p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 hover:bg-slate-100 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <UserPlus className="w-5 h-5 text-blue-700" />
            <span className="text-xs font-semibold whitespace-nowrap">Parties</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('items')}
            className="min-h-[72px] p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 hover:bg-slate-100 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <PackagePlus className="w-5 h-5 text-slate-700" />
            <span className="text-xs font-semibold whitespace-nowrap">Items</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="min-h-[72px] p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 hover:bg-slate-100 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <BarChart3 className="w-5 h-5 text-slate-700" />
            <span className="text-xs font-semibold whitespace-nowrap">GST Reports</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="col-span-3 sm:col-span-1 min-h-[56px] sm:min-h-[72px] p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 hover:bg-slate-100 flex flex-row sm:flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <Settings className="w-5 h-5 text-slate-700" />
            <span className="text-xs font-semibold whitespace-nowrap">Shop & Sign</span>
          </button>
        </div>
      </div>

      {/* Recent Invoices & E-Invoices */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Bills & E-Invoices</h2>
            <p className="text-xs text-slate-500 mt-0.5">Tap any bill to share as PNG Image or PDF</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            View All
          </button>
        </div>

        {state.invoices.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-500">No invoices yet. Create your first GST e-invoice.</p>
            <button
              type="button"
              onClick={() => onNavigate('create')}
              className="mt-3 h-11 px-5 bg-blue-700 text-white text-sm font-semibold rounded-xl"
            >
              Create First Bill
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {state.invoices.slice(0, 6).map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => onOpenInvoice(inv)}
                className="w-full text-left px-5 py-3.5 hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{inv.partyName}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    <span className="font-mono-num">{inv.invoiceNumber}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{formatShortDate(inv.invoiceDate)}</span>
                    <span aria-hidden="true"> · </span>
                    <span
                      className={
                        inv.paymentStatus === 'PAID'
                          ? 'text-emerald-700 font-medium'
                          : inv.paymentStatus === 'PARTIAL'
                            ? 'text-amber-700 font-medium'
                            : 'text-red-600 font-medium'
                      }
                    >
                      {inv.paymentStatus === 'PAID'
                        ? `Paid (${inv.paymentMode})`
                        : `Due ${formatINR(inv.balanceDue)}`}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold text-slate-900 font-mono-num">
                    {formatINR(inv.grandTotal)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
