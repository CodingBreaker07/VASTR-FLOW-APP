import { AlertTriangle, Minus, Plus, Search, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { GstRate, InventoryItem } from '../types/billing';
import { formatINR } from '../utils/indianFormat';

interface ItemsStockViewProps {
  items: InventoryItem[];
  onAddItem: (item: Omit<InventoryItem, 'id'>) => void;
  onDeleteItem: (itemId: string) => void;
  onAdjustStock: (itemId: string, delta: number) => void;
}

export const ItemsStockView: React.FC<ItemsStockViewProps> = ({
  items,
  onAddItem,
  onDeleteItem,
  onAdjustStock,
}) => {
  const [query, setQuery] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    category: 'Shirts',
    brand: '',
    size: 'L',
    color: '',
    unit: 'PCS' as InventoryItem['unit'],
    hsnCode: '6205',
    gstRate: 5 as GstRate,
    purchasePrice: 500,
    salePrice: 999,
    mrp: 1199,
    stock: 10,
    lowStockAlert: 4,
  });

  const lowCount = useMemo(
    () => items.filter((i) => i.stock <= i.lowStockAlert).length,
    [items]
  );

  const stockValue = useMemo(
    () => items.reduce((s, i) => s + i.purchasePrice * i.stock, 0),
    [items]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      if (lowOnly && i.stock > i.lowStockAlert) return false;
      if (!q) return true;
      return (
        i.name.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        i.barcode.includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.size.toLowerCase().includes(q)
      );
    });
  }, [items, query, lowOnly]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const sku =
      form.sku.trim().toUpperCase() ||
      `VF-${form.category.slice(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    onAddItem({
      ...form,
      name: form.name.trim(),
      sku,
      barcode: form.barcode.trim() || `890${Math.floor(1000000000 + Math.random() * 8999999999)}`,
      brand: form.brand.trim() || 'In-House',
      color: form.color.trim() || 'Assorted',
    });
    setShowForm(false);
    setForm({
      name: '',
      sku: '',
      barcode: '',
      category: 'Shirts',
      brand: '',
      size: 'L',
      color: '',
      unit: 'PCS',
      hsnCode: '6205',
      gstRate: 5,
      purchasePrice: 500,
      salePrice: 999,
      mrp: 1199,
      stock: 10,
      lowStockAlert: 4,
    });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Total Stock Value</p>
          <p className="text-xl font-bold text-slate-900 font-mono-num mt-1">
            {formatINR(stockValue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Low Stock Alerts</p>
          <p className="text-xl font-bold text-amber-700 font-mono-num mt-1">
            {lowCount} SKUs
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Total Units Available</p>
          <p className="text-xl font-bold text-slate-900 font-mono-num mt-1">
            {items.reduce((s, i) => s + i.stock, 0)} pcs
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search item, SKU, barcode, size..."
            className="w-full h-11 pl-10 pr-3 text-sm bg-white border border-slate-200 rounded-xl"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setLowOnly(false)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                !lowOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setLowOnly(true)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap inline-flex items-center gap-1 ${
                lowOnly ? 'bg-white text-amber-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Low ({lowCount})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="h-11 px-4 bg-blue-700 text-white text-xs font-semibold rounded-xl hover:bg-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Item
          </button>
        </div>
      </div>

      {showForm ? (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-3"
        >
          <input
            type="text"
            required
            placeholder="Garment / Item Name *"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            className="col-span-2 h-11 px-3 text-sm border border-slate-200 rounded-xl"
          />
          <input
            type="text"
            placeholder="Category (Shirts, Kurtis...)"
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
          />
          <input
            type="text"
            placeholder="Size (M, L, XL, 32, Free)"
            value={form.size}
            onChange={(e) => setForm((p) => ({ ...p, size: e.target.value }))}
            className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
          />
          <input
            type="text"
            placeholder="Color / Design"
            value={form.color}
            onChange={(e) => setForm((p) => ({ ...p, color: e.target.value }))}
            className="h-11 px-3 text-sm border border-slate-200 rounded-xl"
          />
          <input
            type="text"
            placeholder="HSN Code (e.g. 6205)"
            value={form.hsnCode}
            onChange={(e) => setForm((p) => ({ ...p, hsnCode: e.target.value }))}
            className="h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
          />
          <select
            value={form.gstRate}
            onChange={(e) => setForm((p) => ({ ...p, gstRate: Number(e.target.value) as GstRate }))}
            className="h-11 px-3 text-sm bg-white border border-slate-200 rounded-xl"
          >
            <option value={0}>GST 0%</option>
            <option value={5}>GST 5%</option>
            <option value={12}>GST 12%</option>
            <option value={18}>GST 18%</option>
          </select>
          <input
            type="text"
            placeholder="SKU (Auto if blank)"
            value={form.sku}
            onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value }))}
            className="h-11 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
          />
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Purchase Price (₹)</label>
            <input
              type="number"
              min={0}
              value={form.purchasePrice}
              onChange={(e) => setForm((p) => ({ ...p, purchasePrice: Number(e.target.value) || 0 }))}
              className="w-full h-10 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Sale Price (₹)</label>
            <input
              type="number"
              min={0}
              value={form.salePrice}
              onChange={(e) => setForm((p) => ({ ...p, salePrice: Number(e.target.value) || 0 }))}
              className="w-full h-10 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Opening Stock</label>
            <input
              type="number"
              min={0}
              value={form.stock}
              onChange={(e) => setForm((p) => ({ ...p, stock: Number(e.target.value) || 0 }))}
              className="w-full h-10 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Low Alert Qty</label>
            <input
              type="number"
              min={0}
              value={form.lowStockAlert}
              onChange={(e) => setForm((p) => ({ ...p, lowStockAlert: Number(e.target.value) || 0 }))}
              className="w-full h-10 px-3 text-sm font-mono-num border border-slate-200 rounded-xl"
            />
          </div>
          <div className="col-span-2 sm:col-span-4 flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="h-10 px-4 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 px-5 text-xs font-semibold text-white bg-blue-700 rounded-xl"
            >
              Save Item
            </button>
          </div>
        </form>
      ) : null}

      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
        {filtered.map((item) => {
          const isLow = item.stock <= item.lowStockAlert;
          return (
            <div
              key={item.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {item.name} ({item.size})
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  <span className="font-mono-num">{item.sku}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{item.color}</span>
                  <span aria-hidden="true"> · </span>
                  <span>HSN {item.hsnCode}</span>
                  <span aria-hidden="true"> · </span>
                  <span>GST {item.gstRate}%</span>
                </p>
                <p className="text-xs text-slate-600 mt-1 font-mono-num">
                  Sale {formatINR(item.salePrice)} · Cost {formatINR(item.purchasePrice)} · Alert ≤ {item.lowStockAlert}
                </p>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <div className="text-left sm:text-right">
                  <p
                    className={`text-base font-bold font-mono-num ${
                      isLow ? 'text-red-600' : 'text-slate-900'
                    }`}
                  >
                    {item.stock} {item.unit}
                  </p>
                  <p className="text-[11px] text-slate-500">{isLow ? 'Low stock' : 'In stock'}</p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onAdjustStock(item.id, -1)}
                    disabled={item.stock <= 0}
                    className="min-h-[40px] min-w-[40px] border border-slate-200 rounded-xl inline-flex items-center justify-center hover:bg-slate-50 disabled:opacity-40"
                    aria-label="Reduce stock by 1"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAdjustStock(item.id, 5)}
                    className="min-h-[40px] px-3 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Stock +5
                  </button>

                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteItem(item.id);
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
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="min-h-[40px] min-w-[40px] border border-slate-200 text-slate-500 rounded-xl inline-flex items-center justify-center hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                      aria-label={`Remove ${item.name}`}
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
          <div className="p-8 text-center text-sm text-slate-500">No items found.</div>
        ) : null}
      </div>
    </div>
  );
};
