import { Camera, Download, QrCode, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useRef, useState } from 'react';
import type { BusinessProfile, InvoiceTheme, StoreState } from '../types/billing';
import { compressImageFile } from '../utils/imageHelpers';
import { buildUpiUri, INDIAN_STATES } from '../utils/indianFormat';
import { triggerFileDownload } from '../utils/invoiceExporter';
import { SignaturePad } from './SignaturePad';

interface BusinessSettingsViewProps {
  state: StoreState;
  onUpdateBusiness: (business: BusinessProfile) => void;
  onImportBackup: (state: StoreState) => void;
  onResetDemoData: () => void;
}

export const BusinessSettingsView: React.FC<BusinessSettingsViewProps> = ({
  state,
  onUpdateBusiness,
  onImportBackup,
  onResetDemoData,
}) => {
  const [form, setForm] = useState<BusinessProfile>(state.business);
  const [dynamicQrPreview, setDynamicQrPreview] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const upiQrInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    if (!form.upiId.trim()) {
      setDynamicQrPreview(null);
      return;
    }
    QRCode.toDataURL(
      buildUpiUri(form.upiId.trim(), form.businessName || 'Shop', 0, 'PAYMENT'),
      { margin: 1, width: 200, color: { dark: '#0F172A', light: '#FFFFFF' } }
    )
      .then((url) => {
        if (active) setDynamicQrPreview(url);
      })
      .catch(() => {
        if (active) setDynamicQrPreview(null);
      });
    return () => {
      active = false;
    };
  }, [form.upiId, form.businessName]);

  const handleImageUpload = async (
    file: File | undefined,
    target: 'logoImage' | 'upiQrImage'
  ) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await compressImageFile(file, {
        maxDim: target === 'logoImage' ? 420 : 520,
        quality: 0.82,
        outputPng: target === 'logoImage',
      });
      setForm((prev) => ({
        ...prev,
        [target]: dataUrl,
        ...(target === 'upiQrImage' ? { useCustomUpiQr: true } : {}),
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload image.');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const st = INDIAN_STATES.find((s) => s.code === form.stateCode);
    onUpdateBusiness({
      ...form,
      state: st?.name || form.state,
      gstin: form.gstin.trim().toUpperCase(),
      panNumber: form.panNumber?.trim().toUpperCase() || '',
      udyamNumber: form.udyamNumber?.trim().toUpperCase() || '',
      ifsc: form.ifsc.trim().toUpperCase(),
      invoicePrefix: form.invoicePrefix.trim().toUpperCase() || 'VF',
    });
    setSavedNotice('All business details, UPI QR, logo, and signature saved for bills & Girvi receipts.');
    setTimeout(() => setSavedNotice(null), 3500);
  };

  const handleDownloadBackup = () => {
    const json = JSON.stringify(state, null, 2);
    triggerFileDownload(
      new Blob([json], { type: 'application/json' }),
      `vastraflow-backup-${new Date().toISOString().slice(0, 10)}.json`
    );
  };

  const handleRestoreBackup = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as StoreState;
      if (!parsed || !parsed.business || !Array.isArray(parsed.invoices)) {
        throw new Error('Invalid backup file format.');
      }
      onImportBackup(parsed);
      setForm(parsed.business);
      setSavedNotice('Backup restored successfully.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not restore backup.');
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 max-w-4xl">
      {errorMsg ? (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
          {errorMsg}
        </p>
      ) : null}

      {/* Section 1: Business Identity & Shop Logo / Photo */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
        <h2 className="text-base font-bold text-slate-900">Shop Logo & Business Details</h2>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="w-20 h-20 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
            {form.logoImage ? (
              <img
                src={form.logoImage}
                alt="Shop Logo"
                className="w-full h-full object-contain p-1"
              />
            ) : (
              <span className="text-xs font-bold text-slate-400 text-center px-2">Shop Logo</span>
            )}
          </div>

          <div className="flex-1 space-y-2">
            <p className="text-xs font-semibold text-slate-900">Shop Logo or Business Picture</p>
            <p className="text-[11px] text-slate-500">
              Printed on top of every GST E-Invoice (PNG & PDF) and Girvi Parchi receipt.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  handleImageUpload(e.target.files?.[0], 'logoImage');
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="h-9 px-3.5 text-xs font-semibold bg-slate-900 text-white rounded-lg inline-flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                {form.logoImage ? 'Change Logo / Photo' : 'Add Logo / Photo'}
              </button>
              {form.logoImage ? (
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, logoImage: undefined }))}
                  className="h-9 px-3 text-xs font-semibold text-red-600 bg-red-50 rounded-lg inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Business / Shop Name *</label>
            <input
              type="text"
              required
              value={form.businessName}
              onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))}
              className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Owner / Proprietor Name *</label>
            <input
              type="text"
              required
              value={form.ownerName}
              onChange={(e) => setForm((p) => ({ ...p, ownerName: e.target.value }))}
              className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tagline / Subtitle</label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => setForm((p) => ({ ...p, tagline: e.target.value }))}
              placeholder="e.g. Wholesale & Retail Garments"
              className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Business Category</label>
            <input
              type="text"
              value={form.businessCategory || ''}
              onChange={(e) => setForm((p) => ({ ...p, businessCategory: e.target.value }))}
              placeholder="Garments, Jewellery, Girvi..."
              className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Primary Mobile / WhatsApp</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Alternate Phone</label>
            <input
              type="tel"
              value={form.alternatePhone || ''}
              onChange={(e) => setForm((p) => ({ ...p, alternatePhone: e.target.value }))}
              className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email Address</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Home State (for CGST/SGST vs IGST)</label>
            <select
              value={form.stateCode}
              onChange={(e) => setForm((p) => ({ ...p, stateCode: e.target.value }))}
              className="w-full h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
            >
              {INDIAN_STATES.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.name} ({st.code})
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Complete Shop Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
        </div>
      </div>

      {/* Section 2: Tax & Registration Details */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900">GST, PAN & Registration Details</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">GSTIN</label>
            <input
              type="text"
              value={form.gstin}
              onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
              className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">PAN Number</label>
            <input
              type="text"
              value={form.panNumber || ''}
              onChange={(e) => setForm((p) => ({ ...p, panNumber: e.target.value.toUpperCase() }))}
              placeholder="ABCDE1234F"
              className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Udyam / MSME No. (Optional)</label>
            <input
              type="text"
              value={form.udyamNumber || ''}
              onChange={(e) => setForm((p) => ({ ...p, udyamNumber: e.target.value.toUpperCase() }))}
              placeholder="UDYAM-XX-00-0000000"
              className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
        </div>
      </div>

      {/* Section 3: UPI QR Code & Bank Details */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
            <QrCode className="w-4 h-4 text-blue-700" />
            UPI QR Code & Bank Account
          </h2>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, useCustomUpiQr: false }))}
              className={`px-3 py-1 text-xs font-semibold rounded-md ${
                !form.useCustomUpiQr ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Auto UPI QR
            </button>
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, useCustomUpiQr: true }))}
              className={`px-3 py-1 text-xs font-semibold rounded-md ${
                form.useCustomUpiQr ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Uploaded QR Photo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* QR Preview & Upload */}
          <div className="md:col-span-5 p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col items-center text-center space-y-3">
            <div className="w-40 h-40 bg-white border border-slate-200 rounded-xl p-2 flex items-center justify-center overflow-hidden">
              {form.useCustomUpiQr && form.upiQrImage ? (
                <img
                  src={form.upiQrImage}
                  alt="Custom UPI QR Code"
                  className="w-full h-full object-contain"
                />
              ) : dynamicQrPreview ? (
                <img
                  src={dynamicQrPreview}
                  alt="Auto-generated UPI QR"
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">Enter UPI ID or upload QR</span>
              )}
            </div>
            <p className="text-[11px] text-slate-600">
              {form.useCustomUpiQr && form.upiQrImage
                ? 'Using your uploaded PhonePe / GPay / Paytm QR image'
                : 'Auto-generates dynamic QR with exact invoice amount'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <input
                ref={upiQrInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  handleImageUpload(e.target.files?.[0], 'upiQrImage');
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => upiQrInputRef.current?.click()}
                className="h-9 px-3 text-xs font-semibold bg-slate-900 text-white rounded-lg inline-flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                {form.upiQrImage ? 'Replace QR Photo' : 'Upload UPI QR Photo'}
              </button>
              {form.upiQrImage ? (
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({ ...p, upiQrImage: undefined, useCustomUpiQr: false }))
                  }
                  className="h-9 px-2.5 text-xs font-semibold text-red-600 bg-red-50 rounded-lg"
                >
                  Remove
                </button>
              ) : null}
            </div>
          </div>

          {/* UPI ID + Bank Fields */}
          <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">UPI ID</label>
              <input
                type="text"
                value={form.upiId}
                onChange={(e) => setForm((p) => ({ ...p, upiId: e.target.value }))}
                placeholder="yourshop@okaxis / yourshop@ybl"
                className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Account Holder Name</label>
              <input
                type="text"
                value={form.bankAccountHolder || ''}
                onChange={(e) => setForm((p) => ({ ...p, bankAccountHolder: e.target.value }))}
                className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Bank & Branch Name</label>
              <input
                type="text"
                value={form.bankName}
                onChange={(e) => setForm((p) => ({ ...p, bankName: e.target.value }))}
                className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Account Number</label>
              <input
                type="text"
                value={form.accountNo}
                onChange={(e) => setForm((p) => ({ ...p, accountNo: e.target.value }))}
                className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">IFSC Code</label>
              <input
                type="text"
                value={form.ifsc}
                onChange={(e) => setForm((p) => ({ ...p, ifsc: e.target.value.toUpperCase() }))}
                className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Section 4: Owner Digital Signature (Draw on Screen OR Upload Photo) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <SignaturePad
          label="Owner Signature (Draw on Phone or Upload Photo)"
          helperText="Printed automatically on all GST E-Invoices, PNG bills, PDFs, and Girvi Parchi receipts."
          value={form.signatureImage}
          onChange={(sig) => setForm((p) => ({ ...p, signatureImage: sig }))}
          cameraLabel="Photo of Sign"
          inkColor="#1E3A8A"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Signature Label</label>
            <input
              type="text"
              value={form.signatureLabel}
              onChange={(e) => setForm((p) => ({ ...p, signatureLabel: e.target.value }))}
              placeholder="Authorized Signatory / Proprietor"
              className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Invoice Prefix</label>
            <input
              type="text"
              value={form.invoicePrefix}
              onChange={(e) => setForm((p) => ({ ...p, invoicePrefix: e.target.value.toUpperCase() }))}
              className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Default Due Days</label>
            <input
              type="number"
              min={0}
              max={180}
              value={form.defaultDueDays ?? 7}
              onChange={(e) => setForm((p) => ({ ...p, defaultDueDays: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Default Invoice Template</label>
            <select
              value={form.defaultTheme}
              onChange={(e) => setForm((p) => ({ ...p, defaultTheme: e.target.value as InvoiceTheme }))}
              className="w-full h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
            >
              <option value="classic">Classic GST (A4 Bordered)</option>
              <option value="modern">Modern Minimal (A4)</option>
              <option value="thermal">80mm Thermal Receipt</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Default Terms & Conditions</label>
            <textarea
              rows={3}
              value={form.defaultTerms}
              onChange={(e) => setForm((p) => ({ ...p, defaultTerms: e.target.value }))}
              className="w-full p-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
        </div>
      </div>

      {savedNotice ? (
        <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">
          {savedNotice}
        </p>
      ) : null}

      {/* Footer Actions: Backup, Restore, Reset, Save */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="h-11 px-3.5 bg-white border border-slate-200 text-slate-800 text-xs font-semibold rounded-xl hover:bg-slate-50 inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Backup JSON
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => {
              handleRestoreBackup(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="h-11 px-3.5 bg-white border border-slate-200 text-slate-800 text-xs font-semibold rounded-xl hover:bg-slate-50 inline-flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            Restore
          </button>

          <button
            type="button"
            onClick={onResetDemoData}
            className="h-11 px-3.5 bg-white border border-slate-200 text-red-600 text-xs font-semibold rounded-xl hover:bg-red-50 inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
        </div>

        <button
          type="submit"
          className="h-12 px-6 bg-blue-700 text-white text-sm font-bold rounded-xl hover:bg-blue-800 inline-flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          Save All Settings
        </button>
      </div>
    </form>
  );
};
