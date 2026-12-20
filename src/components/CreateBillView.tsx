import {
  Camera,
  Minus,
  PackagePlus,
  Plus,
  ScanBarcode,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  BusinessProfile,
  DocumentType,
  GstRate,
  InventoryItem,
  Invoice,
  InvoiceLineItem,
  InvoiceTheme,
  Party,
  PaymentMode,
  PaymentStatus,
} from '../types/billing';
import {
  formatINR,
  generateEInvoiceMeta,
  INDIAN_STATES,
  numberToIndianWords,
  round2,
} from '../utils/indianFormat';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface CreateBillViewProps {
  business: BusinessProfile;
  parties: Party[];
  items: InventoryItem[];
  nextInvoiceSeq: number;
  onQuickAddParty: (party: Omit<Party, 'id' | 'balance' | 'totalVolume' | 'lastActivityAt'>) => Party;
  onQuickAddItem: (item: Omit<InventoryItem, 'id'>) => InventoryItem;
  onSaveInvoice: (invoice: Invoice) => void;
}

interface DraftLine {
  key: string;
  itemId?: string;
  name: string;
  sku: string;
  size: string;
  hsnCode: string;
  unit: string;
  qty: number;
  rate: number;
  purchasePrice: number;
  discountPercent: number;
  gstRate: GstRate;
}

export const CreateBillView: React.FC<CreateBillViewProps> = ({
  business,
  parties,
  items,
  nextInvoiceSeq,
  onQuickAddParty,
  onQuickAddItem,
  onSaveInvoice,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const dueDays = Math.max(0, Number(business.defaultDueDays) || 7);
  const defaultDue = new Date(Date.now() + dueDays * 86_400_000).toISOString().slice(0, 10);

  const [docType, setDocType] = useState<DocumentType>('TAX_INVOICE');
  const [invoiceNumber, setInvoiceNumber] = useState(`${business.invoicePrefix}-${nextInvoiceSeq}`);
  const [invoiceDate, setInvoiceDate] = useState(today);
  const [dueDate, setDueDate] = useState(defaultDue);
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [placeOfSupplyCode, setPlaceOfSupplyCode] = useState(business.stateCode);
  const [taxInclusive, setTaxInclusive] = useState(true);
  const [eInvoiceEnabled, setEInvoiceEnabled] = useState(true);
  const [theme, setTheme] = useState<InvoiceTheme>(business.defaultTheme);

  const [showNewParty, setShowNewParty] = useState(false);
  const [newPartyForm, setNewPartyForm] = useState({
    name: '',
    phone: '',
    gstin: '',
    address: '',
    stateCode: business.stateCode,
  });

  const [itemQuery, setItemQuery] = useState('');
  const [scannerMode, setScannerMode] = useState<'invoice' | 'newItemBarcode' | null>(null);
  const [showNewProduct, setShowNewProduct] = useState(false);
  const [newProductForm, setNewProductForm] = useState({
    name: '',
    category: 'Garments',
    size: 'Free',
    color: '',
    sku: '',
    barcode: '',
    hsnCode: '6205',
    gstRate: 5 as GstRate,
    purchasePrice: '',
    salePrice: '',
    stock: '10',
  });
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [additionalChargeLabel, setAdditionalChargeLabel] = useState('Alteration / Packing');
  const [additionalChargeAmount, setAdditionalChargeAmount] = useState(0);
  const [overallDiscount, setOverallDiscount] = useState(0);

  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('PAID');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [partialReceived, setPartialReceived] = useState(0);
  const [notes, setNotes] = useState('Thank you for shopping with us!');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const customers = useMemo(() => parties.filter((p) => p.type === 'CUSTOMER'), [parties]);
  const selectedParty = useMemo(
    () => parties.find((p) => p.id === selectedPartyId) || null,
    [parties, selectedPartyId]
  );

  const taxMode = placeOfSupplyCode === business.stateCode ? 'INTRA_STATE' : 'INTER_STATE';

  const matchingItems = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    if (!q) return items.slice(0, 6);
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        i.barcode.includes(q) ||
        i.size.toLowerCase().includes(q) ||
        i.color.toLowerCase().includes(q)
    );
  }, [items, itemQuery]);

  const addInventoryItem = (item: InventoryItem) => {
    setErrorMsg(null);
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === item.id);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
      }
      return [
        ...prev,
        {
          key: `${item.id}-${Date.now()}`,
          itemId: item.id,
          name: item.name,
          sku: item.sku,
          size: item.size,
          hsnCode: item.hsnCode,
          unit: item.unit,
          qty: 1,
          rate: item.salePrice,
          purchasePrice: item.purchasePrice,
          discountPercent: 0,
          gstRate: docType === 'BILL_OF_SUPPLY' ? 0 : item.gstRate,
        },
      ];
    });
  };

  const addCustomLine = () => {
    setLines((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}`,
        name: 'Custom Garment / Alteration',
        sku: 'CUSTOM',
        size: 'Std',
        hsnCode: '6205',
        unit: 'PCS',
        qty: 1,
        rate: 500,
        purchasePrice: 250,
        discountPercent: 0,
        gstRate: docType === 'BILL_OF_SUPPLY' ? 0 : 5,
      },
    ]);
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = itemQuery.trim();
    if (!q) return;
    const exact = items.find(
      (i) => i.barcode === q || i.sku.toLowerCase() === q.toLowerCase()
    );
    if (exact) {
      addInventoryItem(exact);
      setItemQuery('');
      setScanNotice(`Added ${exact.name} (${exact.size})`);
    } else if (matchingItems.length === 1) {
      addInventoryItem(matchingItems[0]);
      setItemQuery('');
      setScanNotice(`Added ${matchingItems[0].name} (${matchingItems[0].size})`);
    } else {
      setScanNotice(`No product matched "${q}". You can tap + New Product to add it.`);
    }
  };

  const handleCameraScan = (code: string): { found: boolean; message: string } => {
    const clean = code.trim();
    if (scannerMode === 'newItemBarcode') {
      setNewProductForm((p) => ({ ...p, barcode: clean }));
      setScanNotice(`Captured barcode: ${clean}`);
      return { found: true, message: `Barcode filled: ${clean}` };
    }

    const match = items.find(
      (i) =>
        i.barcode.trim().toLowerCase() === clean.toLowerCase() ||
        i.sku.trim().toLowerCase() === clean.toLowerCase()
    );
    if (match) {
      addInventoryItem(match);
      setScanNotice(`Scanned & added: ${match.name} (${match.size})`);
      return { found: true, message: `Added ${match.name} (${match.size}) to bill` };
    }
    setScanNotice(`Barcode "${clean}" not in stock — tap Add New Product to create it.`);
    return {
      found: false,
      message: 'Barcode not found in your products.',
    };
  };

  const handleSaveNewProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newProductForm.name.trim();
    const salePrice = Number(newProductForm.salePrice);
    if (!name || !(salePrice >= 0)) return;

    const category = newProductForm.category.trim() || 'Garments';
    const sku =
      newProductForm.sku.trim().toUpperCase() ||
      `${business.invoicePrefix || 'VF'}-${category.slice(0, 3).toUpperCase()}-${Math.floor(
        100 + Math.random() * 900
      )}`;
    const barcode =
      newProductForm.barcode.trim() ||
      `890${Math.floor(1000000000 + Math.random() * 8999999999)}`;

    const created = onQuickAddItem({
      name,
      sku,
      barcode,
      category,
      brand: 'In-House',
      size: newProductForm.size.trim() || 'Free',
      color: newProductForm.color.trim() || 'Assorted',
      unit: 'PCS',
      hsnCode: newProductForm.hsnCode.trim() || '6205',
      gstRate: newProductForm.gstRate,
      purchasePrice: Math.max(0, Number(newProductForm.purchasePrice) || 0),
      salePrice: Math.max(0, salePrice),
      mrp: Math.max(0, salePrice),
      stock: Math.max(0, Number(newProductForm.stock) || 1),
      lowStockAlert: 3,
    });

    addInventoryItem(created);
    setScanNotice(`Created "${created.name}" & added to bill.`);
    setShowNewProduct(false);
    setNewProductForm({
      name: '',
      category: 'Garments',
      size: 'Free',
      color: '',
      sku: '',
      barcode: '',
      hsnCode: '6205',
      gstRate: 5,
      purchasePrice: '',
      salePrice: '',
      stock: '10',
    });
  };

  const handleSelectParty = (partyId: string) => {
    setSelectedPartyId(partyId);
    const p = parties.find((x) => x.id === partyId);
    if (p) {
      setPlaceOfSupplyCode(p.stateCode);
    } else {
      setPlaceOfSupplyCode(business.stateCode);
    }
  };

  const handleSaveNewParty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartyForm.name.trim() || !newPartyForm.phone.trim()) return;
    const st = INDIAN_STATES.find((s) => s.code === newPartyForm.stateCode) || INDIAN_STATES[0];
    const created = onQuickAddParty({
      name: newPartyForm.name.trim(),
      phone: newPartyForm.phone.trim(),
      type: 'CUSTOMER',
      gstin: newPartyForm.gstin.trim().toUpperCase() || undefined,
      address: newPartyForm.address.trim() || st.name,
      state: st.name,
      stateCode: st.code,
      creditLimit: 25000,
    });
    setSelectedPartyId(created.id);
    setPlaceOfSupplyCode(created.stateCode);
    setNewPartyForm({ name: '', phone: '', gstin: '', address: '', stateCode: business.stateCode });
    setShowNewParty(false);
  };

  const totals = useMemo(() => {
    const computedLines: InvoiceLineItem[] = lines.map((l) => {
      const effectiveGst: GstRate = docType === 'BILL_OF_SUPPLY' ? 0 : l.gstRate;
      const gross = round2(l.qty * l.rate);
      const discAmt = round2((gross * Math.min(100, Math.max(0, l.discountPercent))) / 100);
      const net = round2(gross - discAmt);

      let taxable = net;
      let gstAmt = 0;
      let amount = net;

      if (effectiveGst > 0) {
        if (taxInclusive) {
          taxable = round2(net / (1 + effectiveGst / 100));
          gstAmt = round2(net - taxable);
          amount = net;
        } else {
          taxable = net;
          gstAmt = round2((net * effectiveGst) / 100);
          amount = round2(net + gstAmt);
        }
      }

      const cgst = taxMode === 'INTRA_STATE' ? round2(gstAmt / 2) : 0;
      const sgst = taxMode === 'INTRA_STATE' ? round2(gstAmt - cgst) : 0;
      const igst = taxMode === 'INTER_STATE' ? gstAmt : 0;

      return {
        itemId: l.itemId,
        name: l.name,
        sku: l.sku,
        size: l.size,
        hsnCode: l.hsnCode,
        unit: l.unit,
        qty: l.qty,
        rate: l.rate,
        purchasePrice: l.purchasePrice,
        discountPercent: l.discountPercent,
        discountAmount: discAmt,
        taxableValue: taxable,
        gstRate: effectiveGst,
        cgst,
        sgst,
        igst,
        amount,
      };
    });

    const subtotal = round2(computedLines.reduce((s, l) => s + l.amount, 0));
    const appliedOverallDisc = Math.min(Math.max(0, overallDiscount), subtotal);
    const factor = subtotal > 0 ? (subtotal - appliedOverallDisc) / subtotal : 1;

    const adjustedLines = computedLines.map((l) => ({
      ...l,
      taxableValue: round2(l.taxableValue * factor),
      cgst: round2(l.cgst * factor),
      sgst: round2(l.sgst * factor),
      igst: round2(l.igst * factor),
      amount: round2(l.amount * factor),
    }));

    const taxableTotal = round2(adjustedLines.reduce((s, l) => s + l.taxableValue, 0));
    const cgstTotal = round2(adjustedLines.reduce((s, l) => s + l.cgst, 0));
    const sgstTotal = round2(adjustedLines.reduce((s, l) => s + l.sgst, 0));
    const igstTotal = round2(adjustedLines.reduce((s, l) => s + l.igst, 0));
    const exactGrand = round2(
      taxableTotal + cgstTotal + sgstTotal + igstTotal + Math.max(0, additionalChargeAmount)
    );
    const grandTotal = Math.round(exactGrand);
    const roundOff = round2(grandTotal - exactGrand);
    const totalCost = adjustedLines.reduce((s, l) => s + l.purchasePrice * l.qty, 0);
    const estimatedProfit = round2(taxableTotal - totalCost);

    return {
      lines: adjustedLines,
      subtotal,
      taxableTotal,
      cgstTotal,
      sgstTotal,
      igstTotal,
      roundOff,
      grandTotal,
      estimatedProfit,
      appliedOverallDisc,
    };
  }, [lines, docType, taxInclusive, taxMode, overallDiscount, additionalChargeAmount]);

  const handleSave = () => {
    if (totals.lines.length === 0) {
      setErrorMsg('Add at least one garment or line item to create the bill.');
      return;
    }

    const amountReceived =
      paymentStatus === 'PAID'
        ? totals.grandTotal
        : paymentStatus === 'UNPAID'
          ? 0
          : Math.min(totals.grandTotal, Math.max(0, partialReceived));
    const balanceDue = Math.max(0, round2(totals.grandTotal - amountReceived));

    if (balanceDue > 0 && !selectedParty && !walkInName.trim()) {
      setErrorMsg('Select a Party or enter Customer Name for unpaid / udhari bills.');
      return;
    }

    const stateObj =
      INDIAN_STATES.find((s) => s.code === placeOfSupplyCode) || {
        code: business.stateCode,
        name: business.state,
      };

    const resolvedNo = invoiceNumber.trim() || `${business.invoicePrefix}-${nextInvoiceSeq}`;
    const invoice: Invoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber: resolvedNo,
      docType,
      invoiceDate,
      dueDate,
      partyId: selectedParty?.id,
      partyName: selectedParty?.name || walkInName.trim() || 'Cash Sale Customer',
      partyPhone: selectedParty?.phone || walkInPhone.trim() || undefined,
      partyAddress: selectedParty?.address,
      partyGstin: selectedParty?.gstin,
      placeOfSupply: stateObj.name,
      placeOfSupplyCode: stateObj.code,
      taxMode,
      taxInclusive,
      items: totals.lines,
      additionalChargeLabel: additionalChargeAmount > 0 ? additionalChargeLabel : undefined,
      additionalChargeAmount: Math.max(0, additionalChargeAmount),
      overallDiscount: totals.appliedOverallDisc,
      subtotal: totals.subtotal,
      taxableTotal: totals.taxableTotal,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      roundOff: totals.roundOff,
      grandTotal: totals.grandTotal,
      estimatedProfit: totals.estimatedProfit,
      paymentStatus: balanceDue === 0 ? 'PAID' : amountReceived === 0 ? 'UNPAID' : 'PARTIAL',
      paymentMode,
      amountReceived,
      balanceDue,
      eInvoice:
        eInvoiceEnabled && docType !== 'ESTIMATE'
          ? generateEInvoiceMeta(business.gstin, resolvedNo, invoiceDate)
          : { enabled: false, irn: '', ackNo: '', ackDate: '' },
      notes: notes.trim() || undefined,
      terms: business.defaultTerms,
      theme,
      createdAt: new Date().toISOString(),
    };

    onSaveInvoice(invoice);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Column: Document Meta, Party, Item Picker & Line Items */}
      <div className="lg:col-span-7 space-y-5">
        {/* Document Type & Dates */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            {(
              [
                ['TAX_INVOICE', 'GST Invoice'],
                ['BILL_OF_SUPPLY', 'Non-GST Bill'],
                ['ESTIMATE', 'Estimate'],
                ['CREDIT_NOTE', 'Return / CN'],
              ] as const
            ).map(([type, label]) => (
              <button
                key={type}
                type="button"
                onClick={() => setDocType(type)}
                className={`flex-1 min-h-[38px] px-3 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  docType === type ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Invoice No.</label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-full h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Bill Date</label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full h-11 px-3 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-slate-600 mb-1">Place of Supply</label>
              <select
                value={placeOfSupplyCode}
                onChange={(e) => setPlaceOfSupplyCode(e.target.value)}
                className="w-full h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st.code} value={st.code}>
                    {st.name} ({st.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Party / Customer Selector */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Bill To (Party / Customer)</h2>
            <button
              type="button"
              onClick={() => setShowNewParty((v) => !v)}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {showNewParty ? 'Cancel' : 'New Party'}
            </button>
          </div>

          {showNewParty ? (
            <form
              onSubmit={handleSaveNewParty}
              className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              <input
                type="text"
                required
                placeholder="Customer / Business Name *"
                value={newPartyForm.name}
                onChange={(e) => setNewPartyForm((p) => ({ ...p, name: e.target.value }))}
                className="h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="tel"
                required
                placeholder="Phone (+91 ...) *"
                value={newPartyForm.phone}
                onChange={(e) => setNewPartyForm((p) => ({ ...p, phone: e.target.value }))}
                className="h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                placeholder="GSTIN (Optional)"
                value={newPartyForm.gstin}
                onChange={(e) => setNewPartyForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
                className="h-10 px-3 text-sm font-mono-num bg-white border border-slate-200 rounded-lg"
              />
              <select
                value={newPartyForm.stateCode}
                onChange={(e) => setNewPartyForm((p) => ({ ...p, stateCode: e.target.value }))}
                className="h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st.code} value={st.code}>
                    {st.name} ({st.code})
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Billing Address"
                value={newPartyForm.address}
                onChange={(e) => setNewPartyForm((p) => ({ ...p, address: e.target.value }))}
                className="sm:col-span-2 h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="sm:col-span-2 h-10 bg-blue-700 text-white text-xs font-semibold rounded-lg"
              >
                Save & Select Party
              </button>
            </form>
          ) : (
            <>
              <select
                value={selectedPartyId}
                onChange={(e) => handleSelectParty(e.target.value)}
                className="w-full h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
              >
                <option value="">Walk-in / Cash Sale Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone}) {c.balance > 0 ? `— Due ${formatINR(c.balance)}` : ''}
                  </option>
                ))}
              </select>

              {!selectedParty ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Customer Name (optional for WhatsApp bill)"
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    className="h-10 px-3 text-sm border border-slate-200 rounded-xl"
                  />
                  <input
                    type="tel"
                    placeholder="WhatsApp Phone (optional)"
                    value={walkInPhone}
                    onChange={(e) => setWalkInPhone(e.target.value)}
                    className="h-10 px-3 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {selectedParty.address}
                  {selectedParty.gstin ? ` · GSTIN ${selectedParty.gstin}` : ''}
                </p>
              )}
            </>
          )}
        </div>

        {/* Add Items & Garment Picker */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Items & Garments</h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTaxInclusive((v) => !v)}
                className="text-xs font-medium text-slate-600 underline"
              >
                {taxInclusive ? 'Tax Inclusive' : 'Tax Exclusive'}
              </button>
              <button
                type="button"
                onClick={() => setShowNewProduct((v) => !v)}
                className="h-9 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                {showNewProduct ? 'Close' : 'New Product'}
              </button>
              <button
                type="button"
                onClick={addCustomLine}
                className="h-9 px-2.5 text-xs font-semibold text-blue-700 bg-blue-50 rounded-lg whitespace-nowrap"
              >
                + Custom Line
              </button>
            </div>
          </div>

          {/* Search + Mobile Camera Barcode Scan */}
          <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={itemQuery}
                onChange={(e) => setItemQuery(e.target.value)}
                placeholder="Search item, SKU, or barcode..."
                className="w-full h-11 pl-9 pr-3 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerMode('invoice')}
              className="h-11 px-3.5 bg-blue-700 text-white text-xs font-semibold rounded-xl hover:bg-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              aria-label="Scan barcode with mobile camera"
            >
              <Camera className="w-4 h-4" />
              <span>Scan</span>
            </button>
            <button
              type="submit"
              className="hidden sm:inline-flex h-11 px-3.5 bg-slate-900 text-white text-xs font-semibold rounded-xl items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ScanBarcode className="w-4 h-4" />
              Add
            </button>
          </form>

          {scanNotice ? (
            <div className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
              <span>{scanNotice}</span>
              <button
                type="button"
                onClick={() => setScanNotice(null)}
                className="text-blue-700 font-semibold shrink-0"
              >
                OK
              </button>
            </div>
          ) : null}

          {/* Quick-Add New Product Directly From Invoice */}
          {showNewProduct ? (
            <form
              onSubmit={handleSaveNewProduct}
              className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-900">
                  Add New Product (Saves to Inventory & Adds to Bill)
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Product Name *"
                  value={newProductForm.name}
                  onChange={(e) => setNewProductForm((p) => ({ ...p, name: e.target.value }))}
                  className="col-span-2 sm:col-span-2 h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg"
                />
                <input
                  type="number"
                  required
                  min={0}
                  placeholder="Sale Price ₹ *"
                  value={newProductForm.salePrice}
                  onChange={(e) => setNewProductForm((p) => ({ ...p, salePrice: e.target.value }))}
                  className="h-10 px-3 text-sm font-mono-num bg-white border border-slate-200 rounded-lg"
                />
                <div className="col-span-2 flex gap-1.5">
                  <input
                    type="text"
                    placeholder="Barcode (Optional)"
                    value={newProductForm.barcode}
                    onChange={(e) => setNewProductForm((p) => ({ ...p, barcode: e.target.value }))}
                    className="flex-1 h-10 px-3 text-xs font-mono-num bg-white border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setScannerMode('newItemBarcode')}
                    className="h-10 px-3 bg-slate-900 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 shrink-0"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Scan
                  </button>
                </div>
                <select
                  value={newProductForm.gstRate}
                  onChange={(e) =>
                    setNewProductForm((p) => ({ ...p, gstRate: Number(e.target.value) as GstRate }))
                  }
                  className="h-10 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value={0}>GST 0%</option>
                  <option value={5}>GST 5%</option>
                  <option value={12}>GST 12%</option>
                  <option value={18}>GST 18%</option>
                </select>
                <input
                  type="text"
                  placeholder="Category"
                  value={newProductForm.category}
                  onChange={(e) => setNewProductForm((p) => ({ ...p, category: e.target.value }))}
                  className="h-10 px-3 text-xs bg-white border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Size (M, L, Free)"
                  value={newProductForm.size}
                  onChange={(e) => setNewProductForm((p) => ({ ...p, size: e.target.value }))}
                  className="h-10 px-3 text-xs bg-white border border-slate-200 rounded-lg"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Stock Qty"
                  value={newProductForm.stock}
                  onChange={(e) => setNewProductForm((p) => ({ ...p, stock: e.target.value }))}
                  className="h-10 px-3 text-xs font-mono-num bg-white border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="HSN (e.g. 6205)"
                  value={newProductForm.hsnCode}
                  onChange={(e) => setNewProductForm((p) => ({ ...p, hsnCode: e.target.value }))}
                  className="h-10 px-3 text-xs font-mono-num bg-white border border-slate-200 rounded-lg"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Cost Price ₹ (opt)"
                  value={newProductForm.purchasePrice}
                  onChange={(e) =>
                    setNewProductForm((p) => ({ ...p, purchasePrice: e.target.value }))
                  }
                  className="h-10 px-3 text-xs font-mono-num bg-white border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Color (opt)"
                  value={newProductForm.color}
                  onChange={(e) => setNewProductForm((p) => ({ ...p, color: e.target.value }))}
                  className="h-10 px-3 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewProduct(false)}
                  className="h-9 px-3 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 text-xs font-semibold text-white bg-blue-700 rounded-lg"
                >
                  Save & Add to Bill
                </button>
              </div>
            </form>
          ) : null}

          {/* Quick-tap catalog strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {matchingItems.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => addInventoryItem(it)}
                className="text-left p-3 rounded-xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 flex items-center justify-between gap-2 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {it.name} ({it.size})
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Stock {it.stock} · HSN {it.hsnCode} · GST {it.gstRate}%
                  </p>
                </div>
                <span className="text-xs font-bold text-slate-900 font-mono-num shrink-0">
                  {formatINR(it.salePrice)}
                </span>
              </button>
            ))}
          </div>

          {/* Active Bill Line Items */}
          {lines.length > 0 ? (
            <div className="border-t border-slate-200 pt-4 space-y-3">
              {lines.map((line, index) => (
                <div
                  key={line.key}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <input
                        type="text"
                        value={line.name}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) => (i === index ? { ...x, name: e.target.value } : x))
                          )
                        }
                        className="w-full text-sm font-semibold text-slate-900 bg-transparent focus:bg-white rounded px-1 -ml-1"
                      />
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {line.sku} · Size {line.size} · HSN {line.hsnCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-red-600"
                      aria-label="Remove line"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2 items-end">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Qty</label>
                      <div className="flex items-center border border-slate-200 bg-white rounded-lg h-9 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) =>
                              prev.map((x, i) =>
                                i === index ? { ...x, qty: Math.max(1, x.qty - 1) } : x
                              )
                            )
                          }
                          className="w-7 h-full inline-flex items-center justify-center hover:bg-slate-100"
                          aria-label="Decrease qty"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="flex-1 text-center text-xs font-mono-num font-semibold">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) =>
                              prev.map((x, i) => (i === index ? { ...x, qty: x.qty + 1 } : x))
                            )
                          }
                          className="w-7 h-full inline-flex items-center justify-center hover:bg-slate-100"
                          aria-label="Increase qty"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Rate (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={line.rate}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === index ? { ...x, rate: Math.max(0, Number(e.target.value) || 0) } : x
                            )
                          )
                        }
                        className="w-full h-9 px-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Disc %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={line.discountPercent}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === index
                                ? { ...x, discountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }
                                : x
                            )
                          )
                        }
                        className="w-full h-9 px-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">GST</label>
                      <select
                        value={line.gstRate}
                        disabled={docType === 'BILL_OF_SUPPLY'}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === index ? { ...x, gstRate: Number(e.target.value) as GstRate } : x
                            )
                          )
                        }
                        className="w-full h-9 px-1.5 text-xs font-mono-num bg-white border border-slate-200 rounded-lg"
                      >
                        <option value={0}>0%</option>
                        <option value={5}>5%</option>
                        <option value={12}>12%</option>
                        <option value={18}>18%</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* Right Column: Totals, E-Invoice Settings, Payment & Save */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-5">
        <h2 className="text-base font-bold text-slate-900">Bill Summary & E-Invoice</h2>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-600 mb-1">Overall Discount (₹)</label>
            <input
              type="number"
              min={0}
              value={overallDiscount}
              onChange={(e) => setOverallDiscount(Math.max(0, Number(e.target.value) || 0))}
              className="w-full h-10 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Extra Charge (₹)</label>
            <input
              type="number"
              min={0}
              value={additionalChargeAmount}
              onChange={(e) => setAdditionalChargeAmount(Math.max(0, Number(e.target.value) || 0))}
              className="w-full h-10 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        {additionalChargeAmount > 0 ? (
          <input
            type="text"
            value={additionalChargeLabel}
            onChange={(e) => setAdditionalChargeLabel(e.target.value)}
            placeholder="Charge label (e.g. Delivery / Alteration)"
            className="w-full h-10 px-3 text-xs border border-slate-200 rounded-xl"
          />
        ) : null}

        {/* Tax & Total Lines */}
        <div className="border-t border-b border-slate-200 py-3.5 space-y-2 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Taxable Amount</span>
            <span className="font-mono-num">{formatINR(totals.taxableTotal, true)}</span>
          </div>
          {taxMode === 'INTRA_STATE' ? (
            <>
              <div className="flex justify-between text-slate-600">
                <span>CGST</span>
                <span className="font-mono-num">{formatINR(totals.cgstTotal, true)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>SGST</span>
                <span className="font-mono-num">{formatINR(totals.sgstTotal, true)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between text-slate-600">
              <span>IGST (Inter-State)</span>
              <span className="font-mono-num">{formatINR(totals.igstTotal, true)}</span>
            </div>
          )}
          <div className="flex justify-between text-lg font-bold text-slate-900 pt-2 border-t border-slate-100">
            <span>Grand Total</span>
            <span className="font-mono-num">{formatINR(totals.grandTotal, true)}</span>
          </div>
          <p className="text-[11px] text-slate-500">{numberToIndianWords(totals.grandTotal)}</p>
        </div>

        {/* E-Invoice IRN & Theme Options */}
        <div className="space-y-3">
          {docType !== 'ESTIMATE' ? (
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-slate-900">Generate GST E-Invoice (IRN + QR)</p>
                <p className="text-[11px] text-slate-500">Embeds IRN, Ack No & signed QR on Image/PDF</p>
              </div>
              <input
                type="checkbox"
                checked={eInvoiceEnabled}
                onChange={(e) => setEInvoiceEnabled(e.target.checked)}
                className="w-5 h-5 accent-blue-700"
              />
            </label>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Bill Format / Theme</label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  ['classic', 'Classic GST'],
                  ['modern', 'Modern A4'],
                  ['thermal', '80mm Thermal'],
                ] as const
              ).map(([t, label]) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  className={`h-9 text-xs font-semibold rounded-lg whitespace-nowrap ${
                    theme === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Payment Received */}
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
            {(
              [
                ['PAID', 'Fully Paid'],
                ['PARTIAL', 'Partial'],
                ['UNPAID', 'Udhari'],
              ] as const
            ).map(([st, label]) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setPaymentStatus(st);
                  if (st === 'PARTIAL') setPartialReceived(Math.round(totals.grandTotal / 2));
                }}
                className={`h-10 text-xs font-semibold rounded-lg whitespace-nowrap ${
                  paymentStatus === st ? 'bg-slate-900 text-white' : 'text-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {paymentStatus !== 'UNPAID' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Payment Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-xl"
                >
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK">Bank Transfer</option>
                  <option value="CARD">Card</option>
                </select>
              </div>

              {paymentStatus === 'PARTIAL' ? (
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Amount Received (₹)</label>
                  <input
                    type="number"
                    min={0}
                    max={totals.grandTotal}
                    value={partialReceived}
                    onChange={(e) => setPartialReceived(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-xs text-slate-600 mb-1">Udhari Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          )}

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Invoice note (shown on bill)"
            className="w-full h-10 px-3 text-xs border border-slate-200 rounded-xl"
          />
        </div>

        {errorMsg ? (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
            {errorMsg}
          </p>
        ) : null}

        <button
          type="button"
          onClick={handleSave}
          className="w-full min-h-[50px] bg-blue-700 text-white text-sm font-bold rounded-xl hover:bg-blue-800 transition-colors"
        >
          Save & Share E-Invoice (Image / PDF)
        </button>
      </div>

      {scannerMode ? (
        <BarcodeScannerModal
          title={
            scannerMode === 'newItemBarcode'
              ? 'Scan New Product Barcode'
              : 'Scan Barcode to Add Item'
          }
          allowContinuous={scannerMode === 'invoice'}
          onScan={handleCameraScan}
          onCreateNewWithBarcode={
            scannerMode === 'invoice'
              ? (code) => {
                  setNewProductForm((p) => ({ ...p, barcode: code }));
                  setShowNewProduct(true);
                }
              : undefined
          }
          onClose={() => setScannerMode(null)}
        />
      ) : null}
    </div>
  );
};
