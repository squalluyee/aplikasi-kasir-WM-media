import { useMemo, useState } from 'react';
import { Edit3, Minus, Plus, Search, Trash2, X } from 'lucide-react';
import { createId, formatRupiah } from '../domain/format';
import type { Product } from '../domain/types';

interface ProductsViewProps {
  products: Product[];
  onSaveProduct: (product: Product) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
}

const DEFAULT_CATEGORIES = ['Makanan', 'Minuman', 'Snack', 'Sembako', 'Lainnya'];
const DEFAULT_UNITS = ['pcs', 'porsi', 'cup', 'botol', 'bungkus', 'kg'];

export function ProductsView({
  products,
  onSaveProduct,
  onDeleteProduct,
}: ProductsViewProps) {
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Makanan');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('10');
  const [unit, setUnit] = useState('pcs');

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= 5).length,
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchLow = !onlyLowStock || p.stock <= 5;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchLow && matchQ;
    });
  }, [products, search, onlyLowStock]);

  function openNewForm() {
    setEditing(null);
    setName('');
    setCategory('Makanan');
    setPrice('');
    setCost('');
    setStock('10');
    setUnit('pcs');
    setShowForm(true);
  }

  function openEditForm(prod: Product) {
    setEditing(prod);
    setName(prod.name);
    setCategory(prod.category);
    setPrice(String(prod.price));
    setCost(String(prod.cost));
    setStock(String(prod.stock));
    setUnit(prod.unit);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    const numPrice = Math.max(0, Math.round(Number(price) || 0));
    const numCost = Math.max(0, Math.round(Number(cost) || 0));
    const numStock = Math.max(0, Math.round(Number(stock) || 0));
    if (!cleanName || numPrice <= 0) return;

    const product: Product = {
      id: editing?.id ?? createId('prod'),
      name: cleanName,
      category: category.trim() || 'Lainnya',
      price: numPrice,
      cost: numCost,
      stock: numStock,
      unit: unit.trim() || 'pcs',
      ...(editing?.sku ? { sku: editing.sku } : {}),
      updatedAt: new Date().toISOString(),
    };
    await onSaveProduct(product);
    setShowForm(false);
  }

  async function handleQuickStock(prod: Product, delta: number) {
    const nextStock = Math.max(0, prod.stock + delta);
    await onSaveProduct({
      ...prod,
      stock: nextStock,
      updatedAt: new Date().toISOString(),
    });
  }

  return (
    <div className="space-y-3.5 px-4 pt-3 pb-24">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">Katalog & Stok</h2>
          <p className="text-xs text-slate-500">
            {products.length} produk • {lowStockCount} stok menipis
          </p>
        </div>
        <button
          type="button"
          onClick={openNewForm}
          className="flex items-center gap-1.5 rounded-2xl bg-teal-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" />
          Tambah Produk
        </button>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau kategori..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setOnlyLowStock((prev) => !prev)}
          className={`shrink-0 rounded-2xl border px-3 py-2.5 text-xs font-semibold ${
            onlyLowStock
              ? 'border-amber-500 bg-amber-50 text-amber-800'
              : 'border-slate-200 bg-white text-slate-600'
          }`}
        >
          Stok Tipis ({lowStockCount})
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          Belum ada produk yang sesuai. Tekan &ldquo;Tambah Produk&rdquo; untuk
          memulai.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((prod) => {
            const margin = prod.price - prod.cost;
            return (
              <div
                key={prod.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {prod.category}
                    </span>
                    <h3 className="mt-1 truncate text-sm font-bold text-slate-900">
                      {prod.name}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                      <span className="font-bold text-teal-700">
                        Jual: {formatRupiah(prod.price)}
                      </span>
                      <span className="text-slate-500">
                        Modal: {formatRupiah(prod.cost)}
                      </span>
                      <span className="font-medium text-emerald-700">
                        Laba: {formatRupiah(margin)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${prod.name}`}
                      onClick={() => openEditForm(prod)}
                      className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus ${prod.name}`}
                      onClick={() => setPendingDelete(prod)}
                      className="rounded-xl p-2 text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      prod.stock === 0
                        ? 'bg-rose-100 text-rose-700'
                        : prod.stock <= 5
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    Stok: {prod.stock} {prod.unit}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Kurangi stok ${prod.name}`}
                      onClick={() => void handleQuickStock(prod, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Tambah stok ${prod.name}`}
                      onClick={() => void handleQuickStock(prod, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Edit Produk' : 'Tambah Produk'}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 p-0 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="w-full max-w-md space-y-3.5 rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nama Produk
              </label>
              <input
                required
                type="text"
                placeholder="Misal: Kopi Susu Gula Aren"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Kategori
                </label>
                <input
                  list="kasirku-categories"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
                <datalist id="kasirku-categories">
                  {DEFAULT_CATEGORIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Satuan
                </label>
                <input
                  list="kasirku-units"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
                <datalist id="kasirku-units">
                  {DEFAULT_UNITS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Harga Jual
                </label>
                <input
                  required
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder="15000"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Modal (HPP)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="8000"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Stok
                </label>
                <input
                  required
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-2xl bg-teal-700 py-3 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Simpan Produk
            </button>
          </form>
        </div>
      )}

      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Hapus Produk?</h3>
            <p className="text-sm text-slate-600">
              Produk <strong>{pendingDelete.name}</strong> akan dihapus dari katalog.
              Riwayat transaksi lama tetap aman di pembukuan.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = pendingDelete.id;
                  setPendingDelete(null);
                  void onDeleteProduct(targetId);
                }}
                className="rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
