import {
  Camera,
  CheckCircle2,
  FileText,
  Fingerprint,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import type {
  BusinessProfile,
  GirviItemCategory,
  GirviRecord,
  PaymentMode,
} from '../types/billing';
import { calculateGirviInterest, compressImageFile } from '../utils/imageHelpers';
import {
  verifyMobileFingerprint,
  type BiometricThumbResult,
} from '../utils/biometricHelper';
import { buildWhatsAppLink, formatINR, formatShortDate } from '../utils/indianFormat';
import { SignaturePad } from './SignaturePad';

interface GirviViewProps {
  business: BusinessProfile;
  records: GirviRecord[];
  nextGirviSeq: number;
  onCreateGirvi: (record: GirviRecord) => void;
  onRecordGirviPayment: (input: {
    girviId: string;
    amount: number;
    paymentFor: 'INTEREST' | 'PRINCIPAL' | 'FULL_SETTLEMENT';
    mode: Exclude<PaymentMode, 'SPLIT'>;
    note?: string;
  }) => void;
  onOpenReceipt: (record: GirviRecord) => void;
}

const ITEM_CATEGORIES: GirviItemCategory[] = [
  'Gold Jewellery',
  'Silver Jewellery',
  'Mobile / Electronics',
  'Watch / Accessories',
  'Vehicle / Papers',
  'Utensils / Metal',
  'Other',
];

export const GirviView: React.FC<GirviViewProps> = ({
  business,
  records,
  nextGirviSeq,
  onCreateGirvi,
  onRecordGirviPayment,
  onOpenReceipt,
}) => {
  const [filter, setFilter] = useState<'ACTIVE' | 'OVERDUE' | 'RELEASED' | 'ALL'>('ACTIVE');
  const [query, setQuery] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);

  // Payment / Release drawer state for a specific record
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payFor, setPayFor] = useState<'INTEREST' | 'PRINCIPAL' | 'FULL_SETTLEMENT'>('INTEREST');
  const [payMode, setPayMode] = useState<Exclude<PaymentMode, 'SPLIT'>>('CASH');
  const [payNote, setPayNote] = useState('');

  // New Girvi entry form state
  const today = new Date().toISOString().slice(0, 10);
  const defaultDue = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    startDate: today,
    dueDate: defaultDue,
    borrowerName: '',
    guardianName: '',
    borrowerPhone: '',
    borrowerAddress: '',
    idProofType: 'Aadhaar' as GirviRecord['idProofType'],
    idProofNumber: '',
    witnessName: '',
    witnessPhone: '',
    itemCategory: 'Gold Jewellery' as GirviItemCategory,
    itemName: '',
    itemDescription: '',
    purityOrModel: '',
    grossWeightGrams: '',
    netWeightGrams: '',
    estimatedValue: '',
    packetLocation: '',
    principalAmount: '',
    monthlyInterestRate: '2',
    notes: '',
  });

  const [itemPhotos, setItemPhotos] = useState<string[]>([]);
  const [borrowerPhoto, setBorrowerPhoto] = useState<string | undefined>(undefined);
  const [thumbImprintImage, setThumbImprintImage] = useState<string | undefined>(undefined);
  const [biometricThumb, setBiometricThumb] = useState<BiometricThumbResult | undefined>(undefined);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [biometricMsg, setBiometricMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [borrowerSignatureImage, setBorrowerSignatureImage] = useState<string | undefined>(
    undefined
  );
  const [formError, setFormError] = useState<string | null>(null);

  const itemPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const borrowerPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const thumbPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const summary = useMemo(() => {
    let activePrincipal = 0;
    let accruedInterestDue = 0;
    let activeCount = 0;
    let overdueCount = 0;

    for (const r of records) {
      if (r.status === 'RELEASED') continue;
      const calc = calculateGirviInterest(r);
      activeCount += 1;
      if (calc.isOverdue) overdueCount += 1;
      activePrincipal += calc.remainingPrincipal;
      accruedInterestDue += calc.netInterestDue;
    }

    return { activePrincipal, accruedInterestDue, activeCount, overdueCount };
  }, [records]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      const calc = calculateGirviInterest(r);
      if (filter === 'ACTIVE' && r.status === 'RELEASED') return false;
      if (filter === 'OVERDUE' && !calc.isOverdue) return false;
      if (filter === 'RELEASED' && r.status !== 'RELEASED') return false;
      if (!q) return true;
      return (
        r.girviNumber.toLowerCase().includes(q) ||
        r.borrowerName.toLowerCase().includes(q) ||
        r.borrowerPhone.toLowerCase().includes(q) ||
        r.itemName.toLowerCase().includes(q) ||
        (r.packetLocation || '').toLowerCase().includes(q)
      );
    });
  }, [records, filter, query]);

  const handleCaptureItemPhoto = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFormError(null);
    try {
      const added: string[] = [];
      for (const file of Array.from(files).slice(0, 3 - itemPhotos.length)) {
        const compressed = await compressImageFile(file, { maxDim: 600, quality: 0.72 });
        added.push(compressed);
      }
      setItemPhotos((prev) => [...prev, ...added].slice(0, 3));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to capture item photo.');
    }
  };

  const handleCaptureSingle = async (
    file: File | undefined,
    setter: (val: string | undefined) => void
  ) => {
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressImageFile(file, { maxDim: 520, quality: 0.75 });
      setter(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleMobileFingerprint = async () => {
    setBiometricBusy(true);
    setBiometricMsg(null);
    try {
      const result = await verifyMobileFingerprint(form.borrowerName || `GRV-${nextGirviSeq}`);
      setBiometricThumb(result);
      setBiometricMsg({
        ok: true,
        text: `Mobile fingerprint verified (${result.credentialId}).`,
      });
    } catch (err) {
      setBiometricMsg({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : 'Fingerprint verification unavailable. You can skip this optional step.',
      });
    } finally {
      setBiometricBusy(false);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const principal = Number(form.principalAmount);
    if (!Number.isFinite(principal) || principal <= 0) {
      setFormError('Enter loan principal amount greater than ₹0.');
      return;
    }

    const cleanBorrowerName = form.borrowerName.trim() || 'Walk-in Borrower';
    const cleanItemName = form.itemName.trim() || 'Pledged Item';

    const record: GirviRecord = {
      id: `grv-${Date.now()}`,
      girviNumber: `GRV-${nextGirviSeq}`,
      startDate: form.startDate || today,
      dueDate: form.dueDate || defaultDue,
      borrowerName: cleanBorrowerName,
      guardianName: form.guardianName.trim() || undefined,
      borrowerPhone: form.borrowerPhone.trim(),
      borrowerAddress: form.borrowerAddress.trim(),
      idProofType: form.idProofType,
      idProofNumber: form.idProofNumber.trim() || undefined,
      witnessName: form.witnessName.trim() || undefined,
      witnessPhone: form.witnessPhone.trim() || undefined,
      itemCategory: form.itemCategory,
      itemName: cleanItemName,
      itemDescription: form.itemDescription.trim() || `${cleanItemName} pledged as collateral`,
      purityOrModel: form.purityOrModel.trim() || undefined,
      grossWeightGrams: form.grossWeightGrams ? Number(form.grossWeightGrams) : undefined,
      netWeightGrams: form.netWeightGrams ? Number(form.netWeightGrams) : undefined,
      estimatedValue: Number(form.estimatedValue) || 0,
      packetLocation: form.packetLocation.trim() || undefined,
      principalAmount: principal,
      monthlyInterestRate: Math.max(0, Number(form.monthlyInterestRate) || 0),
      principalRepaid: 0,
      interestPaid: 0,
      status: 'ACTIVE',
      itemPhotos,
      borrowerPhoto,
      thumbImprintImage,
      biometricThumb,
      borrowerSignatureImage,
      payments: [],
      notes: form.notes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    onCreateGirvi(record);
    setShowNewForm(false);
    setFormError(null);
    setBiometricMsg(null);
    setForm({
      startDate: today,
      dueDate: defaultDue,
      borrowerName: '',
      guardianName: '',
      borrowerPhone: '',
      borrowerAddress: '',
      idProofType: 'Aadhaar',
      idProofNumber: '',
      witnessName: '',
      witnessPhone: '',
      itemCategory: 'Gold Jewellery',
      itemName: '',
      itemDescription: '',
      purityOrModel: '',
      grossWeightGrams: '',
      netWeightGrams: '',
      estimatedValue: '',
      packetLocation: '',
      principalAmount: '',
      monthlyInterestRate: '2',
      notes: '',
    });
    setItemPhotos([]);
    setBorrowerPhoto(undefined);
    setThumbImprintImage(undefined);
    setBiometricThumb(undefined);
    setBorrowerSignatureImage(undefined);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!payingId || amt <= 0) return;
    onRecordGirviPayment({
      girviId: payingId,
      amount: amt,
      paymentFor: payFor,
      mode: payMode,
      note: payNote.trim() || undefined,
    });
    setPayingId(null);
    setPayAmount('');
    setPayNote('');
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Active Principal Lent</p>
          <p className="text-xl font-bold text-slate-900 font-mono-num mt-1">
            {formatINR(summary.activePrincipal)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Interest Accrued Due</p>
          <p className="text-xl font-bold text-emerald-700 font-mono-num mt-1">
            {formatINR(summary.accruedInterestDue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Active Girvi Items</p>
          <p className="text-xl font-bold text-blue-700 font-mono-num mt-1">
            {summary.activeCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Overdue Pledges</p>
          <p className="text-xl font-bold text-red-600 font-mono-num mt-1">
            {summary.overdueCount}
          </p>
        </div>
      </div>

      {/* Search + Filter + New Girvi Button */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Girvi no, borrower, item, locker..."
            className="w-full h-11 pl-10 pr-3 text-sm bg-white border border-slate-200 rounded-xl"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            {(
              [
                ['ACTIVE', 'Active'],
                ['OVERDUE', 'Overdue'],
                ['RELEASED', 'Released'],
                ['ALL', 'All'],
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
            onClick={() => setShowNewForm((v) => !v)}
            className="h-11 px-4 bg-blue-700 text-white text-xs font-semibold rounded-xl hover:bg-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showNewForm ? 'Close Form' : 'New Girvi'}
          </button>
        </div>
      </div>

      {/* New Girvi Lending & Collateral Capture Form */}
      {showNewForm ? (
        <form
          onSubmit={handleCreateSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-6"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                New Girvi Entry (GRV-{nextGirviSeq})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Only loan amount is required — photo, item details, fingerprint, and signature are all optional.
              </p>
            </div>
          </div>

          {formError ? (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              {formError}
            </p>
          ) : null}

          {/* 1. Borrower Details + Photo */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              1. Borrower Details & Photo <span className="font-normal text-slate-500 text-xs">(Optional)</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Borrower Full Name (Optional)"
                value={form.borrowerName}
                onChange={(e) => setForm((p) => ({ ...p, borrowerName: e.target.value }))}
                className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
              <input
                type="text"
                placeholder="S/o, W/o, D/o (Optional)"
                value={form.guardianName}
                onChange={(e) => setForm((p) => ({ ...p, guardianName: e.target.value }))}
                className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
              <input
                type="tel"
                placeholder="Mobile Number (Optional)"
                value={form.borrowerPhone}
                onChange={(e) => setForm((p) => ({ ...p, borrowerPhone: e.target.value }))}
                className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
              <input
                type="text"
                placeholder="Full Residential Address (Optional)"
                value={form.borrowerAddress}
                onChange={(e) => setForm((p) => ({ ...p, borrowerAddress: e.target.value }))}
                className="sm:col-span-3 h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
              <select
                value={form.idProofType}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    idProofType: e.target.value as GirviRecord['idProofType'],
                  }))
                }
                className="h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
              >
                <option value="Aadhaar">Aadhaar Card</option>
                <option value="PAN">PAN Card</option>
                <option value="Voter ID">Voter ID</option>
                <option value="Driving License">Driving License</option>
                <option value="Other">Other ID</option>
              </select>
              <input
                type="text"
                placeholder="ID Number (e.g. XXXX-XXXX-1234)"
                value={form.idProofNumber}
                onChange={(e) => setForm((p) => ({ ...p, idProofNumber: e.target.value }))}
                className="h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
              />
              <input
                type="text"
                placeholder="Witness / Guarantor Name (Optional)"
                value={form.witnessName}
                onChange={(e) => setForm((p) => ({ ...p, witnessName: e.target.value }))}
                className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            {/* Borrower Photo Capture */}
            <div className="flex flex-wrap items-center gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                {borrowerPhoto ? (
                  <img
                    src={borrowerPhoto}
                    alt="Borrower"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Camera className="w-5 h-5 text-slate-400" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900">Borrower Photo</p>
                <p className="text-[11px] text-slate-500">Take live photo or upload from mobile</p>
              </div>
              <input
                ref={borrowerPhotoInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={(e) => {
                  handleCaptureSingle(e.target.files?.[0], setBorrowerPhoto);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => borrowerPhotoInputRef.current?.click()}
                className="h-10 px-3.5 bg-slate-900 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                {borrowerPhoto ? 'Retake Photo' : 'Take Borrower Photo'}
              </button>
            </div>
          </div>

          {/* 2. Pledged Item(s) & Photos */}
          <div className="space-y-3 border-t border-slate-200 pt-5">
            <h3 className="text-sm font-bold text-slate-900">
              2. Pledged Item Details & Photos <span className="font-normal text-slate-500 text-xs">(Optional)</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <select
                value={form.itemCategory}
                onChange={(e) =>
                  setForm((p) => ({ ...p, itemCategory: e.target.value as GirviItemCategory }))
                }
                className="h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
              >
                {ITEM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Item Name (Optional, e.g. Gold Chain)"
                value={form.itemName}
                onChange={(e) => setForm((p) => ({ ...p, itemName: e.target.value }))}
                className="col-span-1 sm:col-span-2 h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
              <input
                type="text"
                placeholder="Purity / Carat / Model (e.g. 22K / 916)"
                value={form.purityOrModel}
                onChange={(e) => setForm((p) => ({ ...p, purityOrModel: e.target.value }))}
                className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Gross Weight (grams)"
                value={form.grossWeightGrams}
                onChange={(e) => setForm((p) => ({ ...p, grossWeightGrams: e.target.value }))}
                className="h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Net Weight (grams)"
                value={form.netWeightGrams}
                onChange={(e) => setForm((p) => ({ ...p, netWeightGrams: e.target.value }))}
                className="h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
              />
              <input
                type="number"
                placeholder="Estimated Market Value (₹)"
                value={form.estimatedValue}
                onChange={(e) => setForm((p) => ({ ...p, estimatedValue: e.target.value }))}
                className="h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
              />
              <input
                type="text"
                placeholder="Locker / Packet No. (e.g. A-08)"
                value={form.packetLocation}
                onChange={(e) => setForm((p) => ({ ...p, packetLocation: e.target.value }))}
                className="h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
              />
              <input
                type="text"
                placeholder="Full Item Description, Marks, Stones, Condition..."
                value={form.itemDescription}
                onChange={(e) => setForm((p) => ({ ...p, itemDescription: e.target.value }))}
                className="col-span-2 sm:col-span-3 h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            {/* Pledged Item Photos (up to 3) */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Pledged Item Photos ({itemPhotos.length}/3)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Photograph the jewellery, gadget, or item being kept as Girvi.
                  </p>
                </div>
                <input
                  ref={itemPhotoInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  onChange={(e) => {
                    handleCaptureItemPhoto(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={itemPhotos.length >= 3}
                  onClick={() => itemPhotoInputRef.current?.click()}
                  className="h-10 px-3.5 bg-slate-900 text-white text-xs font-semibold rounded-xl disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Take Item Photo
                </button>
              </div>

              {itemPhotos.length > 0 ? (
                <div className="grid grid-cols-3 gap-2.5">
                  {itemPhotos.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-square bg-white border border-slate-200 rounded-xl overflow-hidden"
                    >
                      <img src={src} alt={`Pledged item ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setItemPhotos((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute top-1.5 right-1.5 w-7 h-7 bg-slate-900/80 text-white rounded-lg inline-flex items-center justify-center"
                        aria-label="Delete item photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {/* 3. Loan & Interest Terms */}
          <div className="space-y-3 border-t border-slate-200 pt-5">
            <h3 className="text-sm font-bold text-slate-900">3. Money Given & Interest Terms</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Principal Given (₹) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="e.g. 25000"
                  value={form.principalAmount}
                  onChange={(e) => setForm((p) => ({ ...p, principalAmount: e.target.value }))}
                  className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Interest (% / Month)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={form.monthlyInterestRate}
                  onChange={(e) => setForm((p) => ({ ...p, monthlyInterestRate: e.target.value }))}
                  className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Start Date</label>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                  className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Due / Release Date</label>
                <input
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
                  className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
                />
              </div>
            </div>
          </div>

          {/* 4. Mobile Fingerprint, Thumb Imprint & Borrower Signature (All Optional) */}
          <div className="space-y-4 border-t border-slate-200 pt-5">
            <h3 className="text-sm font-bold text-slate-900">
              4. Fingerprint / Thumb Proof & Signature{' '}
              <span className="font-normal text-slate-500 text-xs">(All Optional)</span>
            </h3>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Mobile Fingerprint Sensor + Optional Ink Photo / Touch Pad */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                      <Fingerprint className="w-4 h-4 text-blue-700" />
                      Mobile Fingerprint / Thumb Imprint
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Verify using phone fingerprint sensor, capture ink thumb photo, or skip.
                    </p>
                  </div>
                </div>

                {/* Primary: Mobile Hardware Fingerprint Verification */}
                <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={biometricBusy}
                      onClick={handleMobileFingerprint}
                      className="min-h-[42px] px-3.5 bg-blue-700 text-white text-xs font-semibold rounded-xl hover:bg-blue-800 disabled:opacity-50 inline-flex items-center gap-1.5"
                    >
                      <Fingerprint className="w-4 h-4" />
                      {biometricBusy
                        ? 'Scanning Sensor...'
                        : biometricThumb
                          ? 'Re-verify Fingerprint'
                          : 'Use Mobile Fingerprint Sensor'}
                    </button>

                    {biometricThumb ? (
                      <button
                        type="button"
                        onClick={() => {
                          setBiometricThumb(undefined);
                          setBiometricMsg(null);
                        }}
                        className="text-[11px] font-semibold text-red-600 hover:underline"
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>

                  {biometricThumb ? (
                    <p className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Verified · {biometricThumb.credentialId} ·{' '}
                      {new Date(biometricThumb.verifiedAt).toLocaleString('en-IN')}
                    </p>
                  ) : null}

                  {biometricMsg && !biometricMsg.ok ? (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      {biometricMsg.text}
                    </p>
                  ) : null}

                  <p className="text-[10px] text-slate-400 leading-snug">
                    For OS privacy, mobile browsers record biometric verification status & timestamp rather than raw fingerprint image pixels.
                  </p>
                </div>

                {/* Secondary Optional: Ink Thumb Photo */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-medium text-slate-600">
                    Or capture ink thumbprint photo (optional)
                  </span>
                  <input
                    ref={thumbPhotoInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      handleCaptureSingle(e.target.files?.[0], setThumbImprintImage);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => thumbPhotoInputRef.current?.click()}
                    className="h-9 px-3 bg-slate-900 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Ink Thumb Photo
                  </button>
                </div>

                <SignaturePad
                  label="Or Mark Thumb on Pad (Optional)"
                  value={thumbImprintImage}
                  onChange={setThumbImprintImage}
                  allowCameraUpload={false}
                  inkColor="#1E3A8A"
                />
              </div>

              {/* Borrower Signature Pad */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <SignaturePad
                  label="Borrower Signature (Optional)"
                  helperText="Borrower signs directly on mobile screen or upload photo."
                  value={borrowerSignatureImage}
                  onChange={setBorrowerSignatureImage}
                  cameraLabel="Photo of Sign"
                  inkColor="#0F172A"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="h-11 px-4 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-12 px-6 bg-blue-700 text-white text-sm font-bold rounded-xl hover:bg-blue-800"
            >
              Save Girvi & Generate Parchi (Image / PDF)
            </button>
          </div>
        </form>
      ) : null}

      {/* Girvi Records List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
            <p className="text-sm text-slate-500">No Girvi records in this view.</p>
          </div>
        ) : (
          filtered.map((rec) => {
            const calc = calculateGirviInterest(rec);
            const isPaying = payingId === rec.id;
            const reminderText = `नमस्ते ${rec.borrowerName} जी,\n*${business.businessName}* की ओर से गिरवी (पर्ची सं. ${rec.girviNumber}) का स्मरण।\nवस्तु: ${rec.itemName}\nमूलधन: ${formatINR(calc.remainingPrincipal)}\nब्याज (${calc.elapsedDays} दिन @ ${rec.monthlyInterestRate}% माह): ${formatINR(calc.netInterestDue)}\nआज कुल देय राशि: *${formatINR(calc.totalPayableNow)}*\nकृपया समय पर ब्याज / भुगतान जमा करने की कृपा करें।${business.upiId ? `\nUPI: ${business.upiId}` : ''}\nधन्यवाद!\n— ${business.ownerName}`;
            const reminderHref = rec.borrowerPhone
              ? buildWhatsAppLink(rec.borrowerPhone, reminderText)
              : `https://wa.me/?text=${encodeURIComponent(reminderText)}`;

            return (
              <div
                key={rec.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {rec.itemPhotos[0] || rec.borrowerPhoto ? (
                      <img
                        src={rec.itemPhotos[0] || rec.borrowerPhoto}
                        alt={rec.itemName}
                        className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : null}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {rec.borrowerName}
                        </span>
                        <span className="text-xs font-mono-num text-slate-500">
                          {rec.girviNumber}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            rec.status === 'RELEASED'
                              ? 'text-emerald-700'
                              : calc.isOverdue
                                ? 'text-red-600'
                                : 'text-blue-700'
                          }`}
                        >
                          · {rec.status === 'RELEASED' ? 'Released' : calc.isOverdue ? 'Overdue' : 'Active'}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-700 mt-1">
                        {rec.itemName} ({rec.itemCategory})
                        {rec.purityOrModel ? ` · ${rec.purityOrModel}` : ''}
                        {rec.netWeightGrams ? ` · ${rec.netWeightGrams}g net` : ''}
                        {rec.packetLocation ? ` · ${rec.packetLocation}` : ''}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Since {formatShortDate(rec.startDate)} ({calc.elapsedDays}d) · Rate {rec.monthlyInterestRate}%/mo
                        {rec.borrowerPhone ? ` · ${rec.borrowerPhone}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Proofs: {rec.itemPhotos.length} item photo{rec.itemPhotos.length === 1 ? '' : 's'}
                        {rec.borrowerPhoto ? ' · Borrower Photo' : ''}
                        {rec.biometricThumb?.verified ? ' · Fingerprint Verified' : ''}
                        {rec.thumbImprintImage ? ' · Thumb Imprint' : ''}
                        {rec.borrowerSignatureImage ? ' · Signature' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-xs text-slate-500">
                      Principal <span className="font-mono-num font-semibold text-slate-900">{formatINR(calc.remainingPrincipal)}</span>
                    </p>
                    {rec.status !== 'RELEASED' ? (
                      <>
                        <p className="text-xs text-amber-700 font-mono-num mt-0.5">
                          + Interest Due {formatINR(calc.netInterestDue)}
                        </p>
                        <p className="text-base font-bold text-slate-900 font-mono-num mt-0.5">
                          Payable: {formatINR(calc.totalPayableNow)}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-emerald-700 font-semibold mt-1 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Released {rec.releasedDate ? formatShortDate(rec.releasedDate) : ''}
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onOpenReceipt(rec)}
                    className="min-h-[40px] px-3.5 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Parchi (Image / PDF)
                  </button>

                  {rec.status !== 'RELEASED' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setPayingId(isPaying ? null : rec.id);
                          setPayFor('INTEREST');
                          setPayAmount(String(Math.round(calc.netInterestDue) || 500));
                        }}
                        className="min-h-[40px] px-3.5 bg-blue-50 text-blue-800 border border-blue-200 text-xs font-semibold rounded-xl hover:bg-blue-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        Interest / Release
                      </button>

                      <a
                        href={reminderHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold rounded-xl hover:bg-emerald-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        याद दिलाएं
                      </a>
                    </>
                  ) : null}
                </div>

                {/* Inline Payment / Release Form */}
                {isPaying ? (
                  <form
                    onSubmit={handlePaymentSubmit}
                    className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          ['INTEREST', 'Interest Payment', Math.round(calc.netInterestDue)],
                          ['PRINCIPAL', 'Part Principal', Math.round(calc.remainingPrincipal / 2)],
                          ['FULL_SETTLEMENT', 'Full Release (Chhudana)', calc.totalPayableNow],
                        ] as const
                      ).map(([type, label, suggested]) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => {
                            setPayFor(type);
                            setPayAmount(String(suggested));
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                            payFor === type
                              ? 'bg-slate-900 text-white'
                              : 'bg-white border border-slate-200 text-slate-700'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="number"
                        min={1}
                        required
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder="Amount ₹"
                        className="h-10 px-3 text-sm font-mono-num bg-white border border-slate-200 rounded-xl"
                      />
                      <select
                        value={payMode}
                        onChange={(e) =>
                          setPayMode(e.target.value as Exclude<PaymentMode, 'SPLIT'>)
                        }
                        className="h-10 px-3 text-sm bg-white border border-slate-200 rounded-xl"
                      >
                        <option value="CASH">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="BANK">Bank Transfer</option>
                        <option value="CARD">Card</option>
                      </select>
                      <input
                        type="text"
                        value={payNote}
                        onChange={(e) => setPayNote(e.target.value)}
                        placeholder="Note (optional)"
                        className="h-10 px-3 text-xs bg-white border border-slate-200 rounded-xl"
                      />
                      <button
                        type="submit"
                        className="h-10 bg-emerald-700 text-white text-xs font-bold rounded-xl hover:bg-emerald-800"
                      >
                        {payFor === 'FULL_SETTLEMENT' ? 'Release Item' : 'Save Payment'}
                      </button>
                    </div>
                  </form>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
