import { useCallback, useEffect, useMemo, useState } from 'react';
import { Store } from 'lucide-react';
import { BottomNav, type AppTab } from './components/BottomNav';
import { BookkeepingView } from './components/BookkeepingView';
import { CheckoutSheet } from './components/CheckoutSheet';
import { PosView } from './components/PosView';
import { ProductsView } from './components/ProductsView';
import { ReceiptModal } from './components/ReceiptModal';
import { SettingsView } from './components/SettingsView';
import { buildSampleProducts } from './data/sampleCatalog';
import { formatDateId, toLocalDateKey } from './domain/format';
import type {
  CartItem,
  DiscountInput,
  Expense,
  PaymentMethod,
  Product,
  StoreSettings,
  Transaction,
} from './domain/types';
import { printTransactionReceipt } from './services/printerBridge';
import {
  checkoutTransaction,
  DEFAULT_SETTINGS,
  deleteExpense,
  deleteProduct,
  loadAllData,
  resetDatabaseForTests,
  saveExpense,
  saveProduct,
  saveProductsBulk,
  saveSettings,
  voidTransaction,
} from './services/storage';

interface ToastMessage {
  text: string;
  tone: 'success' | 'error';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('pos');
  const [products, setProducts] = useState<Product[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<Transaction | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const reloadAll = useCallback(async () => {
    try {
      const data = await loadAllData();
      setProducts(data.products);
      setTransactions(data.transactions);
      setExpenses(data.expenses);
      setSettings(data.settings);
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data lokal dari penyimpanan.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void reloadAll();
  }, [reloadAll]);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= 5).length,
    [products]
  );

  function handleAddProductToCart(product: Product) {
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.productId === product.id);
      if (idx >= 0) {
        const current = prev[idx];
        if (current.qty >= product.stock) return prev;
        return prev.map((item, i) =>
          i === idx ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          category: product.category,
          unit: product.unit,
          price: product.price,
          cost: product.cost,
          qty: 1,
        },
      ];
    });
  }

  function handleAddManualItem(item: CartItem) {
    setCart((prev) => [...prev, item]);
  }

  function handleUpdateCartQty(index: number, nextQty: number) {
    setCart((prev) => {
      if (nextQty <= 0) {
        return prev.filter((_, i) => i !== index);
      }
      const target = prev[index];
      if (!target) return prev;
      if (target.productId) {
        const prod = products.find((p) => p.id === target.productId);
        if (prod && nextQty > prod.stock) {
          notify(`Stok ${prod.name} hanya tersisa ${prod.stock} ${prod.unit}.`, 'error');
          return prev;
        }
      }
      return prev.map((item, i) =>
        i === index ? { ...item, qty: nextQty } : item
      );
    });
  }

  function handleRemoveCartItem(index: number) {
    setCart((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleCheckoutSubmit(payload: {
    discount?: DiscountInput;
    paymentMethod: PaymentMethod;
    paidAmount: number;
    note?: string;
    autoPrint: boolean;
  }) {
    try {
      const result = await checkoutTransaction({
        items: cart,
        discount: payload.discount,
        paymentMethod: payload.paymentMethod,
        paidAmount: payload.paidAmount,
        note: payload.note,
      });

      setProducts(result.products);
      setTransactions((prev) => [result.transaction, ...prev]);
      setCart([]);
      setShowCheckout(false);
      setActiveReceipt(result.transaction);

      if (payload.autoPrint || settings.autoPrintAfterCheckout) {
        try {
          const outcome = await printTransactionReceipt(
            result.transaction,
            settings
          );
          notify(outcome.message, 'success');
        } catch (printErr) {
          notify(
            printErr instanceof Error
              ? printErr.message
              : 'Transaksi tersimpan, tetapi gagal cetak otomatis.',
            'error'
          );
        }
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Gagal menyimpan transaksi.',
        'error'
      );
    }
  }

  async function handleLoadSampleCatalog() {
    const samples = buildSampleProducts();
    await saveProductsBulk(samples);
    await reloadAll();
    notify('6 contoh produk berhasil dimuat.', 'success');
  }

  async function handleSaveProduct(product: Product) {
    await saveProduct(product);
    await reloadAll();
    notify(`Produk "${product.name}" disimpan.`, 'success');
  }

  async function handleDeleteProduct(productId: string) {
    await deleteProduct(productId);
    setCart((prev) => prev.filter((item) => item.productId !== productId));
    await reloadAll();
    notify('Produk dihapus dari katalog.', 'success');
  }

  async function handleVoidTransaction(txId: string) {
    try {
      const res = await voidTransaction(txId);
      setProducts(res.products);
      setTransactions((prev) =>
        prev.map((tx) => (tx.id === txId ? res.transaction : tx))
      );
      notify(`Transaksi ${res.transaction.receiptNo} dibatalkan.`, 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Gagal membatalkan transaksi.',
        'error'
      );
    }
  }

  async function handleSaveExpense(expense: Expense) {
    await saveExpense(expense);
    await reloadAll();
    notify('Pengeluaran berhasil dicatat.', 'success');
  }

  async function handleDeleteExpense(expenseId: string) {
    await deleteExpense(expenseId);
    await reloadAll();
    notify('Catatan pengeluaran dihapus.', 'success');
  }

  async function handleSaveSettings(next: StoreSettings) {
    await saveSettings(next);
    setSettings(next);
  }

  async function handleResetAll() {
    await resetDatabaseForTests();
    setCart([]);
    await reloadAll();
    notify('Semua data lokal telah dikosongkan.', 'success');
  }

  return (
    <div className="mx-auto min-h-dvh max-w-md bg-slate-50 shadow-sm relative">
      <header className="sticky top-0 z-20 bg-teal-700 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 text-white shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600">
              <Store className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold leading-tight">
                {settings.storeName}
              </h1>
              <p className="text-[11px] text-teal-100">
                <span>KasirKu</span> • {formatDateId(toLocalDateKey(new Date()))}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-teal-800/80 px-2.5 py-1 text-[10px] font-bold text-teal-100">
            {settings.paperWidth}mm
          </span>
        </div>
      </header>

      {toast && (
        <div
          role="status"
          className={`pointer-events-none fixed top-16 left-0 right-0 z-50 mx-auto max-w-[calc(28rem-2rem)] rounded-2xl px-4 py-2.5 text-xs font-semibold text-white shadow-lg ${
            toast.tone === 'error' ? 'bg-rose-600' : 'bg-slate-900'
          }`}
        >
          {toast.text}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">
          Memuat data KasirKu...
        </div>
      ) : (
        <main>
          {activeTab === 'pos' && (
            <PosView
              products={products}
              cart={cart}
              onAddProduct={handleAddProductToCart}
              onAddManualItem={handleAddManualItem}
              onOpenCheckout={() => setShowCheckout(true)}
              onLoadSampleCatalog={handleLoadSampleCatalog}
              onGoToProducts={() => setActiveTab('products')}
            />
          )}

          {activeTab === 'products' && (
            <ProductsView
              products={products}
              onSaveProduct={handleSaveProduct}
              onDeleteProduct={handleDeleteProduct}
            />
          )}

          {activeTab === 'bookkeeping' && (
            <BookkeepingView
              transactions={transactions}
              expenses={expenses}
              settings={settings}
              onSelectTransaction={(tx) => setActiveReceipt(tx)}
              onVoidTransaction={handleVoidTransaction}
              onSaveExpense={handleSaveExpense}
              onDeleteExpense={handleDeleteExpense}
              onNotify={notify}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onSaveSettings={handleSaveSettings}
              onReloadAll={reloadAll}
              onResetAll={handleResetAll}
              onNotify={notify}
            />
          )}
        </main>
      )}

      <BottomNav
        activeTab={activeTab}
        onSelect={setActiveTab}
        lowStockCount={lowStockCount}
      />

      {showCheckout && (
        <CheckoutSheet
          items={cart}
          onUpdateQty={handleUpdateCartQty}
          onRemoveItem={handleRemoveCartItem}
          onClose={() => setShowCheckout(false)}
          onSubmit={handleCheckoutSubmit}
        />
      )}

      {activeReceipt && (
        <ReceiptModal
          transaction={activeReceipt}
          settings={settings}
          onClose={() => setActiveReceipt(null)}
          onNotify={notify}
        />
      )}
    </div>
  );
}
