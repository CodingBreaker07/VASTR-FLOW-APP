import {
  BarChart3,
  FilePlus2,
  Home,
  Landmark,
  Package,
  ReceiptText,
  Settings,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { BusinessSettingsView } from './components/BusinessSettingsView';
import { CreateBillView } from './components/CreateBillView';
import { GirviReceiptModal } from './components/GirviReceiptModal';
import { GirviView } from './components/GirviView';
import { GstReportsView } from './components/GstReportsView';
import { InvoiceShareModal } from './components/InvoiceShareModal';
import { InvoicesView } from './components/InvoicesView';
import { ItemsStockView } from './components/ItemsStockView';
import { OwnerHome, type NavTab } from './components/OwnerHome';
import { PartiesView } from './components/PartiesView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SEED_STORE_STATE } from './data/seedBusinessData';
import type {
  BusinessProfile,
  GirviRecord,
  InventoryItem,
  Invoice,
  Party,
  PaymentMode,
  StoreState,
} from './types/billing';

const STORAGE_KEY = 'vastraflow_owner_billing_v1';

function loadInitialState(): StoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoreState>;
      if (parsed && parsed.business && Array.isArray(parsed.invoices)) {
        return {
          ...SEED_STORE_STATE,
          ...parsed,
          business: { ...SEED_STORE_STATE.business, ...parsed.business },
          girviRecords: Array.isArray(parsed.girviRecords)
            ? parsed.girviRecords
            : SEED_STORE_STATE.girviRecords,
          nextGirviSeq: parsed.nextGirviSeq ?? SEED_STORE_STATE.nextGirviSeq,
        };
      }
    }
  } catch {
    // Fallback cleanly to seed data
  }
  return SEED_STORE_STATE;
}

export default function App() {
  const [state, setState] = useState<StoreState>(loadInitialState);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [previewGirviId, setPreviewGirviId] = useState<string | null>(null);
  const [openPaymentOnParties, setOpenPaymentOnParties] = useState(false);

  const previewInvoice = previewInvoiceId
    ? state.invoices.find((i) => i.id === previewInvoiceId) || null
    : null;
  const previewGirvi = previewGirviId
    ? state.girviRecords.find((g) => g.id === previewGirviId) || null
    : null;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [state]);

  const handleQuickAddParty = (
    input: Omit<Party, 'id' | 'balance' | 'totalVolume' | 'lastActivityAt'>
  ): Party => {
    const created: Party = {
      ...input,
      id: `p-${Date.now()}`,
      balance: 0,
      totalVolume: 0,
      lastActivityAt: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({ ...prev, parties: [created, ...prev.parties] }));
    return created;
  };

  const handleSaveInvoice = (invoice: Invoice) => {
    setState((prev) => {
      const isEstimate = invoice.docType === 'ESTIMATE';
      const isReturn = invoice.docType === 'CREDIT_NOTE';

      const updatedItems = isEstimate
        ? prev.items
        : prev.items.map((it) => {
            const matched = invoice.items.find((li) => li.itemId === it.id);
            if (!matched) return it;
            const delta = isReturn ? matched.qty : -matched.qty;
            return { ...it, stock: Math.max(0, it.stock + delta) };
          });

      const updatedParties =
        !isEstimate && invoice.partyId
          ? prev.parties.map((p) => {
              if (p.id !== invoice.partyId) return p;
              const balDelta = isReturn ? -invoice.grandTotal : invoice.balanceDue;
              return {
                ...p,
                balance: Math.max(0, p.balance + balDelta),
                totalVolume: p.totalVolume + invoice.grandTotal,
                lastActivityAt: invoice.invoiceDate,
              };
            })
          : prev.parties;

      const newPayments =
        !isEstimate && !isReturn && invoice.amountReceived > 0
          ? [
              {
                id: `pay-${Date.now()}`,
                receiptNo: `RCP-${prev.nextReceiptSeq}`,
                date: invoice.invoiceDate,
                type: 'PAYMENT_IN' as const,
                partyId: invoice.partyId || 'walkin',
                partyName: invoice.partyName,
                amount: invoice.amountReceived,
                mode: invoice.paymentMode === 'SPLIT' ? 'UPI' : invoice.paymentMode,
                linkedInvoiceNo: invoice.invoiceNumber,
                note: `Against ${invoice.invoiceNumber}`,
              },
              ...prev.payments,
            ]
          : prev.payments;

      return {
        ...prev,
        items: updatedItems,
        parties: updatedParties,
        invoices: [invoice, ...prev.invoices],
        payments: newPayments,
        nextInvoiceSeq: prev.nextInvoiceSeq + 1,
        nextReceiptSeq:
          !isEstimate && !isReturn && invoice.amountReceived > 0
            ? prev.nextReceiptSeq + 1
            : prev.nextReceiptSeq,
      };
    });

    setPreviewInvoiceId(invoice.id);
    setActiveTab('invoices');
  };

  const handleDeleteInvoice = (invoiceId: string) => {
    setState((prev) => {
      const target = prev.invoices.find((i) => i.id === invoiceId);
      if (!target) return prev;

      const isEstimate = target.docType === 'ESTIMATE';
      const isReturn = target.docType === 'CREDIT_NOTE';

      // Reverse inventory stock impact
      const updatedItems = isEstimate
        ? prev.items
        : prev.items.map((it) => {
            const matched = target.items.find((li) => li.itemId === it.id);
            if (!matched) return it;
            const restoreDelta = isReturn ? -matched.qty : matched.qty;
            return { ...it, stock: Math.max(0, it.stock + restoreDelta) };
          });

      // Reverse party balance & volume impact
      const updatedParties =
        !isEstimate && target.partyId
          ? prev.parties.map((p) => {
              if (p.id !== target.partyId) return p;
              const balReverse = isReturn ? target.grandTotal : -target.balanceDue;
              const nextBal = p.balance + balReverse;
              return {
                ...p,
                balance: Math.abs(nextBal) < 0.01 ? 0 : Math.max(0, nextBal),
                totalVolume: Math.max(0, p.totalVolume - target.grandTotal),
              };
            })
          : prev.parties;

      // Remove linked daybook payment entries for this invoice
      const updatedPayments = prev.payments.filter(
        (pay) => pay.linkedInvoiceNo !== target.invoiceNumber
      );

      return {
        ...prev,
        items: updatedItems,
        parties: updatedParties,
        invoices: prev.invoices.filter((i) => i.id !== invoiceId),
        payments: updatedPayments,
      };
    });

    setPreviewInvoiceId((cur) => (cur === invoiceId ? null : cur));
  };

  const handleMarkInvoicePaid = (invoiceId: string) => {
    setState((prev) => {
      const target = prev.invoices.find((i) => i.id === invoiceId);
      if (!target || target.balanceDue <= 0) return prev;
      const dueCleared = target.balanceDue;

      const updatedInvoices = prev.invoices.map((i) =>
        i.id === invoiceId
          ? {
              ...i,
              paymentStatus: 'PAID' as const,
              amountReceived: i.grandTotal,
              balanceDue: 0,
            }
          : i
      );

      const updatedParties = target.partyId
        ? prev.parties.map((p) =>
            p.id === target.partyId
              ? { ...p, balance: Math.max(0, p.balance - dueCleared) }
              : p
          )
        : prev.parties;

      const paymentEntry = {
        id: `pay-${Date.now()}`,
        receiptNo: `RCP-${prev.nextReceiptSeq}`,
        date: new Date().toISOString().slice(0, 10),
        type: 'PAYMENT_IN' as const,
        partyId: target.partyId || 'walkin',
        partyName: target.partyName,
        amount: dueCleared,
        mode: 'UPI' as const,
        linkedInvoiceNo: target.invoiceNumber,
        note: `Balance settled for ${target.invoiceNumber}`,
      };

      return {
        ...prev,
        invoices: updatedInvoices,
        parties: updatedParties,
        payments: [paymentEntry, ...prev.payments],
        nextReceiptSeq: prev.nextReceiptSeq + 1,
      };
    });
  };

  const handleRecordPayment = (input: {
    partyId: string;
    type: 'PAYMENT_IN' | 'PAYMENT_OUT';
    amount: number;
    mode: Exclude<PaymentMode, 'SPLIT'>;
    note?: string;
  }) => {
    setState((prev) => {
      const party = prev.parties.find((p) => p.id === input.partyId);
      if (!party) return prev;

      const updatedParties = prev.parties.map((p) => {
        if (p.id !== input.partyId) return p;
        const nextBalance =
          input.type === 'PAYMENT_IN' ? p.balance - input.amount : p.balance + input.amount;
        return {
          ...p,
          balance: Math.abs(nextBalance) < 0.01 ? 0 : nextBalance,
          lastActivityAt: new Date().toISOString().slice(0, 10),
        };
      });

      let left = input.type === 'PAYMENT_IN' ? input.amount : 0;
      const updatedInvoices = prev.invoices.map((inv) => {
        if (inv.partyId !== input.partyId || inv.balanceDue <= 0 || left <= 0) return inv;
        const applied = Math.min(inv.balanceDue, left);
        left -= applied;
        const newDue = Math.max(0, inv.balanceDue - applied);
        return {
          ...inv,
          amountReceived: inv.amountReceived + applied,
          balanceDue: newDue,
          paymentStatus: newDue === 0 ? ('PAID' as const) : ('PARTIAL' as const),
        };
      });

      return {
        ...prev,
        parties: updatedParties,
        invoices: updatedInvoices,
        payments: [
          {
            id: `pay-${Date.now()}`,
            receiptNo: `RCP-${prev.nextReceiptSeq}`,
            date: new Date().toISOString().slice(0, 10),
            type: input.type,
            partyId: party.id,
            partyName: party.name,
            amount: input.amount,
            mode: input.mode,
            note: input.note,
          },
          ...prev.payments,
        ],
        nextReceiptSeq: prev.nextReceiptSeq + 1,
      };
    });
  };

  const handleCreateGirvi = (record: GirviRecord) => {
    setState((prev) => ({
      ...prev,
      girviRecords: [record, ...prev.girviRecords],
      nextGirviSeq: prev.nextGirviSeq + 1,
    }));
    setPreviewGirviId(record.id);
  };

  const handleRecordGirviPayment = (input: {
    girviId: string;
    amount: number;
    paymentFor: 'INTEREST' | 'PRINCIPAL' | 'FULL_SETTLEMENT';
    mode: Exclude<PaymentMode, 'SPLIT'>;
    note?: string;
  }) => {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const updatedGirvi = prev.girviRecords.map((rec) => {
        if (rec.id !== input.girviId) return rec;
        const payment = {
          id: `gp-${Date.now()}`,
          date: today,
          amount: input.amount,
          paymentFor: input.paymentFor,
          mode: input.mode,
          note: input.note,
        };
        if (input.paymentFor === 'FULL_SETTLEMENT') {
          return {
            ...rec,
            principalRepaid: rec.principalAmount,
            interestPaid: rec.interestPaid + Math.max(0, input.amount - (rec.principalAmount - rec.principalRepaid)),
            status: 'RELEASED' as const,
            releasedDate: today,
            payments: [payment, ...rec.payments],
          };
        }
        if (input.paymentFor === 'PRINCIPAL') {
          const nextRepaid = Math.min(rec.principalAmount, rec.principalRepaid + input.amount);
          return {
            ...rec,
            principalRepaid: nextRepaid,
            payments: [payment, ...rec.payments],
          };
        }
        return {
          ...rec,
          interestPaid: rec.interestPaid + input.amount,
          payments: [payment, ...rec.payments],
        };
      });

      const target = prev.girviRecords.find((r) => r.id === input.girviId);
      const daybookPayment = target
        ? [
            {
              id: `pay-${Date.now()}`,
              receiptNo: `RCP-${prev.nextReceiptSeq}`,
              date: today,
              type: 'PAYMENT_IN' as const,
              partyId: target.id,
              partyName: `${target.borrowerName} (${target.girviNumber})`,
              amount: input.amount,
              mode: input.mode,
              note: input.note || `Girvi ${input.paymentFor.toLowerCase().replace('_', ' ')}`,
            },
            ...prev.payments,
          ]
        : prev.payments;

      return {
        ...prev,
        girviRecords: updatedGirvi,
        payments: daybookPayment,
        nextReceiptSeq: target ? prev.nextReceiptSeq + 1 : prev.nextReceiptSeq,
      };
    });
  };

  const handleAddItem = (item: Omit<InventoryItem, 'id'>): InventoryItem => {
    const created: InventoryItem = { ...item, id: `it-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      items: [created, ...prev.items],
    }));
    return created;
  };

  const handleDeleteItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== itemId),
    }));
  };

  const handleDeleteParty = (partyId: string) => {
    setState((prev) => ({
      ...prev,
      parties: prev.parties.filter((p) => p.id !== partyId),
    }));
  };

  const handleAdjustStock = (itemId: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.id === itemId ? { ...it, stock: Math.max(0, it.stock + delta) } : it
      ),
    }));
  };

  const handleUpdateBusiness = (business: BusinessProfile) => {
    setState((prev) => ({ ...prev, business }));
  };

  const handleImportBackup = (restored: StoreState) => {
    setState({
      ...SEED_STORE_STATE,
      ...restored,
      business: { ...SEED_STORE_STATE.business, ...restored.business },
      girviRecords: Array.isArray(restored.girviRecords) ? restored.girviRecords : [],
    });
  };

  const handleResetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(SEED_STORE_STATE);
  };

  const pageTitle: Record<NavTab, string> = {
    home: state.business.businessName,
    invoices: 'Bills & E-Invoices',
    create: 'Create GST E-Invoice',
    girvi: 'Girvi / Pledge Lending',
    parties: 'Parties & Udhari',
    items: 'Items & Stock',
    reports: 'GST & Sales Reports',
    settings: 'Shop Profile, QR & Signature',
  };

  const desktopNav: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Dashboard', icon: Home },
    { id: 'create', label: 'Create Bill', icon: FilePlus2 },
    { id: 'invoices', label: 'Bills & E-Invoices', icon: ReceiptText },
    { id: 'girvi', label: 'Girvi / Lending', icon: Landmark },
    { id: 'parties', label: 'Parties & Udhari', icon: Users },
    { id: 'items', label: 'Items & Stock', icon: Package },
    { id: 'reports', label: 'GST Reports', icon: BarChart3 },
    { id: 'settings', label: 'Shop, QR & Sign', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden md:flex md:flex-col md:w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        <div className="px-5 h-16 border-b border-slate-200 flex items-center gap-2.5">
          {state.business.logoImage ? (
            <img
              src={state.business.logoImage}
              alt={state.business.businessName}
              className="w-8 h-8 rounded-lg object-contain border border-slate-200 shrink-0"
            />
          ) : null}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-left font-display text-lg font-bold tracking-tight text-slate-900 truncate"
          >
            {state.business.businessName}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {desktopNav.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setOpenPaymentOnParties(false);
                  setActiveTab(id);
                }}
                className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  id === 'create'
                    ? 'bg-blue-700 text-white hover:bg-blue-800 my-2'
                    : active
                      ? 'bg-slate-100 text-slate-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500">
          <p className="font-semibold text-slate-800 truncate">{state.business.ownerName}</p>
          <p className="font-mono-num truncate mt-0.5">{state.business.gstin}</p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-8">
        {/* Compact Mobile & Desktop Top Bar (56px height on mobile) */}
        <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {state.business.logoImage && activeTab === 'home' ? (
              <img
                src={state.business.logoImage}
                alt={state.business.businessName}
                className="md:hidden w-8 h-8 rounded-lg object-contain border border-slate-200 shrink-0"
              />
            ) : null}
            <h1 className="text-base md:text-lg font-bold text-slate-900 font-display truncate">
              {pageTitle[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setActiveTab('items')}
              className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
              aria-label="Items & Stock"
            >
              <Package className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
              aria-label="GST Reports"
            >
              <BarChart3 className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
              aria-label="Business Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
            {activeTab !== 'create' ? (
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="hidden md:inline-flex h-10 px-4 bg-blue-700 text-white text-xs font-semibold rounded-xl hover:bg-blue-800 items-center gap-1.5 whitespace-nowrap"
              >
                <FilePlus2 className="w-4 h-4" />
                Create E-Invoice
              </button>
            ) : null}
          </div>
        </header>

        {/* Active Screen Content */}
        <main className="w-full max-w-6xl mx-auto px-4 md:px-6 py-5">
          {activeTab === 'home' ? (
            <OwnerHome
              state={state}
              onNavigate={(tab) => {
                setOpenPaymentOnParties(false);
                setActiveTab(tab);
              }}
              onOpenInvoice={(inv) => setPreviewInvoiceId(inv.id)}
              onOpenQuickPayment={() => {
                setOpenPaymentOnParties(true);
                setActiveTab('parties');
              }}
            />
          ) : null}

          {activeTab === 'invoices' ? (
            <InvoicesView
              invoices={state.invoices}
              onOpenInvoice={(inv) => setPreviewInvoiceId(inv.id)}
              onCreateNew={() => setActiveTab('create')}
              onMarkPaid={handleMarkInvoicePaid}
              onDeleteInvoice={handleDeleteInvoice}
            />
          ) : null}

          {activeTab === 'create' ? (
            <CreateBillView
              business={state.business}
              parties={state.parties}
              items={state.items}
              nextInvoiceSeq={state.nextInvoiceSeq}
              onQuickAddParty={handleQuickAddParty}
              onQuickAddItem={handleAddItem}
              onSaveInvoice={handleSaveInvoice}
            />
          ) : null}

          {activeTab === 'girvi' ? (
            <GirviView
              business={state.business}
              records={state.girviRecords}
              nextGirviSeq={state.nextGirviSeq}
              onCreateGirvi={handleCreateGirvi}
              onRecordGirviPayment={handleRecordGirviPayment}
              onOpenReceipt={(rec) => setPreviewGirviId(rec.id)}
            />
          ) : null}

          {activeTab === 'parties' ? (
            <PartiesView
              business={state.business}
              parties={state.parties}
              invoices={state.invoices}
              initialPaymentModal={openPaymentOnParties}
              onAddParty={handleQuickAddParty}
              onDeleteParty={handleDeleteParty}
              onRecordPayment={handleRecordPayment}
            />
          ) : null}

          {activeTab === 'items' ? (
            <ItemsStockView
              items={state.items}
              onAddItem={handleAddItem}
              onDeleteItem={handleDeleteItem}
              onAdjustStock={handleAdjustStock}
            />
          ) : null}

          {activeTab === 'reports' ? (
            <GstReportsView
              business={state.business}
              invoices={state.invoices}
              parties={state.parties}
              payments={state.payments}
            />
          ) : null}

          {activeTab === 'settings' ? (
            <BusinessSettingsView
              state={state}
              onUpdateBusiness={handleUpdateBusiness}
              onImportBackup={handleImportBackup}
              onResetDemoData={handleResetDemoData}
            />
          ) : null}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (64px height, natural thumb zone) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center px-1"
        aria-label="Mobile navigation"
      >
        {(
          [
            ['home', 'Home', Home],
            ['invoices', 'Bills', ReceiptText],
            ['create', 'New Bill', FilePlus2],
            ['girvi', 'Girvi', Landmark],
            ['parties', 'Parties', Users],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = activeTab === id;
          const isCreate = id === 'create';
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setOpenPaymentOnParties(false);
                setActiveTab(id);
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isCreate
                  ? 'text-blue-700'
                  : active
                    ? 'text-slate-900'
                    : 'text-slate-500'
              }`}
            >
              {isCreate ? (
                <span className="w-10 h-10 -mt-3 rounded-2xl bg-blue-700 text-white shadow-md flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </span>
              ) : (
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
              )}
              <span className={`text-[10px] font-semibold tracking-tight ${isCreate ? 'mt-0.5' : ''}`}>
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Live E-Invoice Preview + Send PNG Image / PDF / WhatsApp Sheet */}
      {previewInvoice ? (
        <InvoiceShareModal
          invoice={previewInvoice}
          business={state.business}
          onClose={() => setPreviewInvoiceId(null)}
          onMarkPaid={handleMarkInvoicePaid}
        />
      ) : null}

      {/* Live Girvi Parchi Preview + Send PNG Image / PDF / WhatsApp Sheet */}
      {previewGirvi ? (
        <GirviReceiptModal
          record={previewGirvi}
          business={state.business}
          onClose={() => setPreviewGirviId(null)}
        />
      ) : null}

      <OfflineIndicator />
    </div>
  );
}
