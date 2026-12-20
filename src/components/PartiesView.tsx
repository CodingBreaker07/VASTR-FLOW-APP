import { MessageCircle, Plus, Search, Trash2, Wallet } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { BusinessProfile, Invoice, Party, PartyType, PaymentMode } from '../types/billing';
import {
  buildWhatsAppLink,
  daysPastDue,
  formatINR,
  INDIAN_STATES,
} from '../utils/indianFormat';

interface PartiesViewProps {
  business: BusinessProfile;
  parties: Party[];
  invoices: Invoice[];
  initialPaymentModal?: boolean;
  onAddParty: (party: Omit<Party, 'id' | 'balance' | 'totalVolume' | 'lastActivityAt'>) => void;
  onDeleteParty: (partyId: string) => void;
  onRecordPayment: (input: {
    partyId: string;
    type: 'PAYMENT_IN' | 'PAYMENT_OUT';
    amount: number;
    mode: Exclude<PaymentMode, 'SPLIT'>;
    note?: string;
  }) => void;
}

export const PartiesView: React.FC<PartiesViewProps> = ({
  business,
  parties,
  invoices,
  initialPaymentModal = false,
  onAddParty,
  onDeleteParty,
  onRecordPayment,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'TO_COLLECT' | 'TO_PAY'>('ALL');
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [payPartyId, setPayPartyId] = useState<string>(
    initialPaymentModal ? parties.find((p) => p.balance > 0)?.id || '' : ''
  );

  useEffect(() => {
    if (payPartyId && !parties.some((p) => p.id === payPartyId)) {
      setPayPartyId('');
    }
  }, [parties, payPartyId]);
  const [payType, setPayType] = useState<'PAYMENT_IN' | 'PAYMENT_OUT'>('PAYMENT_IN');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<Exclude<PaymentMode, 'SPLIT'>>('UPI');
  const [payNote, setPayNote] = useState('');

  const [form, setForm] = useState({
    name: '',
    phone: '',
    type: 'CUSTOMER' as PartyType,
    gstin: '',
    address: '',
    stateCode: business.stateCode,
    creditLimit: 25000,
  });

  const aging = useMemo(() => {
    const out = { d1to15: 0, d16to30: 0, d30plus: 0 };
    for (const inv of invoices) {
      if (inv.balanceDue <= 0 || inv.docType === 'ESTIMATE') continue;
      const d = daysPastDue(inv.dueDate);
      if (d >= 1 && d <= 15) out.d1to15 += inv.balanceDue;
      else if (d >= 16 && d <= 30) out.d16to30 += inv.balanceDue;
      else if (d > 30) out.d30plus += inv.balanceDue;
    }
    return out;
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parties.filter((p) => {
      if (filter === 'TO_COLLECT' && p.balance <= 0) return false;
      if (filter === 'TO_PAY' && p.balance >= 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        (p.gstin || '').toLowerCase().includes(q)
      );
    });
  }, [parties, filter, query]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) return;
    const st = INDIAN_STATES.find((s) => s.code === form.stateCode) || INDIAN_STATES[0];
    onAddParty({
      name: form.name.trim(),
      phone: form.phone.trim(),
      type: form.type,
      gstin: form.gstin.trim().toUpperCase() || undefined,
      address: form.address.trim() || st.name,
      state: st.name,
      stateCode: st.code,
      creditLimit: form.creditLimit,
    });
    setForm({
      name: '',
      phone: '',
      type: 'CUSTOMER',
      gstin: '',
      address: '',
      stateCode: business.stateCode,
      creditLimit: 25000,
    });
    setShowAdd(false);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!payPartyId || amt <= 0) return;
    onRecordPayment({
      partyId: payPartyId,
      type: payType,
      amount: amt,
      mode: payMode,
      note: payNote.trim() || undefined,
    });
    setPayAmount('');
    setPayNote('');
    setPayPartyId('');
  };

  const toCollectTotal = parties.filter((p) => p.balance > 0).reduce((s, p) => s + p.balance, 0);
  const toPayTotal = parties.filter((p) => p.balance < 0).reduce((s, p) => s + Math.abs(p.balance), 0);

  return (
    <div className="space-y-5">
      {/* Top Receivable / Aging Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">To Collect</p>
          <p className="text-xl font-bold text-emerald-700 font-mono-num mt-1">
            {formatINR(toCollectTotal)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">To Pay</p>
          <p className="text-xl font-bold text-red-600 font-mono-num mt-1">
            {formatINR(toPayTotal)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Overdue 1–15d</p>
          <p className="text-xl font-bold text-slate-900 font-mono-num mt-1">
            {formatINR(aging.d1to15)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Overdue 16–30d</p>
          <p className="text-xl font-bold text-amber-700 font-mono-num mt-1">
            {formatINR(aging.d16to30)}
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Overdue 30+d</p>
          <p className="text-xl font-bold text-red-600 font-mono-num mt-1">
            {formatINR(aging.d30plus)}
          </p>
        </div>
      </div>

      {/* Record Payment In / Out Panel */}
      <form
        onSubmit={handlePaymentSubmit}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
            <Wallet className="w-4 h-4 text-blue-700" />
            Record Payment In / Out
          </h2>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setPayType('PAYMENT_IN')}
              className={`px-3 py-1 text-xs font-semibold rounded-md ${
                payType === 'PAYMENT_IN' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              Payment In (Collect)
            </button>
            <button
              type="button"
              onClick={() => setPayType('PAYMENT_OUT')}
              className={`px-3 py-1 text-xs font-semibold rounded-md ${
                payType === 'PAYMENT_OUT' ? 'bg-white text-red-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              Payment Out (Supplier)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select
            value={payPartyId}
            onChange={(e) => setPayPartyId(e.target.value)}
            className="h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
          >
            <option value="">Select Party...</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.balance >= 0 ? `Collect ${formatINR(p.balance)}` : `Pay ${formatINR(Math.abs(p.balance))}`})
              </option>
            ))}
          </select>

          <input
            type="number"
            min={1}
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            placeholder="Amount (₹)"
            className="h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
          />

          <select
            value={payMode}
            onChange={(e) => setPayMode(e.target.value as Exclude<PaymentMode, 'SPLIT'>)}
            className="h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
          >
            <option value="UPI">UPI</option>
            <option value="CASH">Cash</option>
            <option value="BANK">Bank Transfer</option>
            <option value="CARD">Card</option>
          </select>

          <button
            type="submit"
            disabled={!payPartyId || !Number(payAmount)}
            className="h-11 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 disabled:opacity-40"
          >
            Save Receipt
          </button>
        </div>

        <input
          type="text"
          value={payNote}
          onChange={(e) => setPayNote(e.target.value)}
          placeholder="Optional note or UPI Ref No."
          className="w-full h-10 px-3 text-xs border border-slate-200 rounded-xl"
        />
      </form>

      {/* Search + Filters + Add Party */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search party name, phone, or GSTIN..."
            className="w-full h-11 pl-10 pr-3 text-sm bg-white border border-slate-200 rounded-xl"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            {(
              [
                ['ALL', 'All'],
                ['TO_COLLECT', 'To Collect'],
                ['TO_PAY', 'To Pay'],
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
            onClick={() => setShowAdd((v) => !v)}
            className="h-11 px-4 bg-blue-700 text-white text-xs font-semibold rounded-xl hover:bg-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Party
          </button>
        </div>
      </div>

      {showAdd ? (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          <input
            type="text"
            required
            placeholder="Party Name *"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
          />
          <input
            type="tel"
            required
            placeholder="Phone Number *"
            value={form.phone}
            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
          />
          <select
            value={form.type}
            onChange={(e) => setForm((p) => ({ ...p, type: e.target.value as PartyType }))}
            className="h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
          >
            <option value="CUSTOMER">Customer</option>
            <option value="SUPPLIER">Supplier</option>
          </select>
          <input
            type="text"
            placeholder="GSTIN (Optional)"
            value={form.gstin}
            onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
            className="h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
          />
          <select
            value={form.stateCode}
            onChange={(e) => setForm((p) => ({ ...p, stateCode: e.target.value }))}
            className="h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
          >
            {INDIAN_STATES.map((st) => (
              <option key={st.code} value={st.code}>
                {st.name} ({st.code})
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Address"
            value={form.address}
            onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
            className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
          />
          <div className="sm:col-span-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="h-10 px-4 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 px-5 text-xs font-semibold text-white bg-blue-700 rounded-xl"
            >
              Save Party
            </button>
          </div>
        </form>
      ) : null}

      {/* Parties List */}
      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
        {filtered.map((p) => {
          const reminderText = `नमस्ते ${p.name} जी,\n*${business.businessName}* की ओर से विनम्र स्मरण।\nआपका बकाया भुगतान *${formatINR(p.balance, true)}* लंबित है।\nकृपया जल्द से जल्द भुगतान करने की कृपा करें।${business.upiId ? `\nUPI द्वारा भुगतान करें: ${business.upiId}` : ''}\nधन्यवाद!\n— ${business.ownerName}`;
          return (
            <div
              key={p.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">{p.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  <span>{p.type === 'CUSTOMER' ? 'Customer' : 'Supplier'}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{p.phone}</span>
                  {p.gstin ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-num">{p.gstin}</span>
                    </>
                  ) : null}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 shrink-0">
                <div className="text-left sm:text-right">
                  <p
                    className={`text-sm font-bold font-mono-num ${
                      p.balance > 0
                        ? 'text-emerald-700'
                        : p.balance < 0
                          ? 'text-red-600'
                          : 'text-slate-600'
                    }`}
                  >
                    {formatINR(Math.abs(p.balance))}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {p.balance > 0 ? 'To Collect' : p.balance < 0 ? 'To Pay' : 'Settled'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {p.balance > 0 ? (
                    <>
                      <a
                        href={buildWhatsAppLink(p.phone, reminderText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        याद दिलाएं
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setPayPartyId(p.id);
                          setPayType('PAYMENT_IN');
                          setPayAmount(String(p.balance));
                        }}
                        className="min-h-[40px] px-3 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800 whitespace-nowrap"
                      >
                        Collect
                      </button>
                    </>
                  ) : null}

                  {confirmDeleteId === p.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteParty(p.id);
                          if (payPartyId === p.id) setPayPartyId('');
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
                      onClick={() => setConfirmDeleteId(p.id)}
                      className="min-h-[40px] min-w-[40px] border border-slate-200 text-slate-500 rounded-xl inline-flex items-center justify-center hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                      aria-label={`Remove ${p.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No parties found.</div>
        ) : null}
      </div>
    </div>
  );
};
