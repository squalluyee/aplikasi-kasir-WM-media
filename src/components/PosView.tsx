import { useMemo, useState } from 'react';
import { PackagePlus, Plus, Search, ShoppingCart, Sparkles, X } from 'lucide-react';
import { formatRupiah } from '../domain/format';
import { calculateCartTotals } from '../domain/pos';
import type { CartItem, Product } from '../domain/types';

interface PosViewProps {
  products: Product[];
  cart: CartItem[];
  onAddProduct: (product: Product) => void;
  onAddManualItem: (item: CartItem) => void;
  onOpenCheckout: () => void;
  onLoadSampleCatalog: () => Promise<void>;
  onGoToProducts: () => void;
}

export function PosView({
  products,
  cart,
  onAddProduct,
  onAddManualItem,
  onOpenCheckout,
  onLoadSampleCatalog,
  onGoToProducts,
}: PosViewProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [showManualModal, setShowManualModal] = useState(false);

  const [manualName, setManualName] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualCost, setManualCost] = useState('');
  const [manualQty, setManualQty] = useState('1');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCategory === 'Semua' || p.category === selectedCategory;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.sku?.toLowerCase().includes(q) ?? false);
      return matchCat && matchSearch;
    });
  }, [products, search, selectedCategory]);

  const cartQtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      if (!item.productId) continue;
      map.set(item.productId, (map.get(item.productId) ?? 0) + item.qty);
    }
    return map;
  }, [cart]);

  const cartTotals = useMemo(() => calculateCartTotals(cart), [cart]);
  const totalCartItems = useMemo(
    () => cart.reduce((acc, item) => acc + item.qty, 0),
    [cart]
  );

  function handleSaveManualItem(e: React.FormEvent) {
    e.preventDefault();
    const price = Math.max(0, Math.round(Number(manualPrice) || 0));
    const cost = Math.max(0, Math.round(Number(manualCost) || 0));
    const qty = Math.max(1, Math.round(Number(manualQty) || 1));
    const name = manualName.trim();
    if (!name || price <= 0) return;

    onAddManualItem({
      productId: null,
      name,
      category: 'Manual',
      unit: 'pcs',
      price,
      cost,
      qty,
    });
    setManualName('');
    setManualPrice('');
    setManualCost('');
    setManualQty('1');
    setShowManualModal(false);
  }

  return (
    <div className="space-y-3.5 px-4 pt-3 pb-36">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari menu atau barang..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowManualModal(true)}
          className="flex shrink-0 items-center gap-1 rounded-2xl border border-teal-700 bg-teal-50 px-3 py-2.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
        >
          <Plus className="h-4 w-4" />
          Manual
        </button>
      </div>

      {products.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === cat
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {products.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <PackagePlus className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            Belum Ada Produk di Katalog
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Tambahkan barang jualan Anda di menu Produk, atau muat contoh produk
            untuk langsung mencoba kasir dan cetak struk.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void onLoadSampleCatalog()}
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Sparkles className="h-4 w-4" />
              Muat Contoh Produk
            </button>
            <button
              type="button"
              onClick={onGoToProducts}
              className="rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Tambah Produk Sendiri
            </button>
          </div>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Produk tidak ditemukan untuk kata kunci tersebut.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {filteredProducts.map((product) => {
            const qtyInCart = cartQtyByProductId.get(product.id) ?? 0;
            const outOfStock = product.stock <= 0;
            const reachedStockLimit = qtyInCart >= product.stock;

            return (
              <button
                key={product.id}
                type="button"
                disabled={outOfStock || reachedStockLimit}
                onClick={() => onAddProduct(product)}
                className={`relative flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98] ${
                  outOfStock
                    ? 'border-slate-200 bg-slate-100 opacity-60'
                    : qtyInCart > 0
                    ? 'border-teal-600 bg-teal-50/40 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-teal-400 shadow-xs'
                }`}
              >
                {qtyInCart > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-teal-700 px-1.5 text-xs font-bold text-white shadow">
                    {qtyInCart}
                  </span>
                )}
                <div>
                  <span className="inline-block rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {product.category}
                  </span>
                  <h3 className="mt-1.5 line-clamp-2 text-sm font-bold text-slate-900">
                    {product.name}
                  </h3>
                </div>

                <div className="mt-3 flex items-end justify-between gap-1">
                  <span className="text-sm font-extrabold text-teal-700">
                    {formatRupiah(product.price)}
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                      outOfStock
                        ? 'bg-rose-100 text-rose-700'
                        : product.stock <= 5
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {outOfStock ? 'Habis' : `${product.stock} ${product.unit}`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {totalCartItems > 0 && (
        <div className="fixed bottom-[68px] left-0 right-0 z-20 mx-auto max-w-md px-4 pb-2">
          <button
            type="button"
            onClick={onOpenCheckout}
            className="flex w-full items-center justify-between rounded-2xl bg-teal-700 px-4 py-3.5 text-white shadow-lg shadow-teal-900/20 hover:bg-teal-800 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600">
                <ShoppingCart className="h-5 w-5" />
              </div>
              <div className="text-left">
                <p className="text-xs font-medium text-teal-100">
                  {totalCartItems} item dipilih
                </p>
                <p className="text-base font-extrabold">
                  {formatRupiah(cartTotals.total)}
                </p>
              </div>
            </div>
            <span className="rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-teal-800">
              Bayar →
            </span>
          </button>
        </div>
      )}

      {showManualModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tambah Item Manual"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveManualItem}
            className="w-full max-w-md space-y-3.5 rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Tambah Item Manual
              </h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nama Barang / Jasa
              </label>
              <input
                required
                type="text"
                placeholder="Misal: Ongkir / Es Batu / Jasa"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
              />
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
                  placeholder="10000"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Modal (Ops)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="0"
                  value={manualCost}
                  onChange={(e) => setManualCost(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Qty
                </label>
                <input
                  required
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={manualQty}
                  onChange={(e) => setManualQty(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full rounded-2xl bg-teal-700 py-3 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Masukkan ke Keranjang
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
