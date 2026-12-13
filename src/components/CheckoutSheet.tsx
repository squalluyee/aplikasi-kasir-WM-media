import { useState } from 'react';
import { Minus, Plus, Printer, Trash2, X } from 'lucide-react';
import { formatRupiah } from '../domain/format';
import { calculateCartTotals } from '../domain/pos';
import type { CartItem, DiscountInput, PaymentMethod } from '../domain/types';

interface CheckoutSheetProps {
  items: CartItem[];
  onUpdateQty: (index: number, nextQty: number) => void;
  onRemoveItem: (index: number) => void;
  onClose: () => void;
  onSubmit: (payload: {
    discount?: DiscountInput;
    paymentMethod: PaymentMethod;
    paidAmount: number;
    note?: string;
    autoPrint: boolean;
  }) => Promise<void>;
}

const QUICK_CASH_AMOUNTS = [10000, 20000, 50000, 100000];

export function CheckoutSheet({
  items,
  onUpdateQty,
  onRemoveItem,
  onClose,
  onSubmit,
}: CheckoutSheetProps) {
  const [discountType, setDiscountType] = useState<'FIXED' | 'PERCENT'>('FIXED');
  const [discountValueRaw, setDiscountValueRaw] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('TUNAI');
  const [paidRaw, setPaidRaw] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const parsedDiscount = Math.max(0, Number(discountValueRaw) || 0);
  const discount: DiscountInput | undefined =
    parsedDiscount > 0 ? { type: discountType, value: parsedDiscount } : undefined;

  const totals = calculateCartTotals(items, discount);
  const parsedPaid =
    paymentMethod === 'TUNAI' ? Math.max(0, Number(paidRaw) || 0) : totals.total;
  const changeAmount = parsedPaid - totals.total;
  const cashInsufficient = paymentMethod === 'TUNAI' && parsedPaid < totals.total;

  async function handleConfirm(autoPrint: boolean) {
    if (submitting || items.length === 0 || cashInsufficient) return;
    setSubmitting(true);
    try {
      await onSubmit({
        discount,
        paymentMethod,
        paidAmount: parsedPaid,
        note,
        autoPrint,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pembayaran Kasir"
      className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/55"
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Ringkasan Pesanan</h2>
            <p className="text-xs text-slate-500">
              {items.reduce((acc, i) => acc + i.qty, 0)} item di keranjang
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pembayaran"
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="space-y-2.5">
            {items.map((item, idx) => (
              <div
                key={`${item.productId ?? 'manual'}-${item.name}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {item.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatRupiah(item.price)} / {item.unit}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Kurangi ${item.name}`}
                    onClick={() => onUpdateQty(idx, item.qty - 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-7 text-center text-sm font-bold text-slate-900">
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    aria-label={`Tambah ${item.name}`}
                    onClick={() => onUpdateQty(idx, item.qty + 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Hapus ${item.name}`}
                    onClick={() => onRemoveItem(idx)}
                    className="ml-1 flex h-8 w-8 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">Diskon</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDiscountType('FIXED')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    discountType === 'FIXED'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Rp
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountType('PERCENT')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    discountType === 'PERCENT'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  %
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="0"
                  aria-label="Nilai Diskon"
                  value={discountValueRaw}
                  onChange={(e) => setDiscountValueRaw(e.target.value)}
                  className="w-24 rounded-xl border border-slate-200 px-2.5 py-1.5 text-right text-sm font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1 border-t border-slate-100 pt-2.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatRupiah(totals.subtotal)}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>Diskon</span>
                  <span>-{formatRupiah(totals.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-base font-bold text-slate-900">
                <span>Total Tagihan</span>
                <span className="text-teal-700">{formatRupiah(totals.total)}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-slate-700">
              Metode Pembayaran
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['TUNAI', 'QRIS', 'TRANSFER'] as PaymentMethod[]).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`rounded-xl border py-2.5 text-xs font-bold transition-colors ${
                    paymentMethod === method
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>

          {paymentMethod === 'TUNAI' && (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <label
                htmlFor="cash-paid-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Uang Tunai Diterima
              </label>
              <input
                id="cash-paid-input"
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="Masukkan nominal bayar"
                value={paidRaw}
                onChange={(e) => setPaidRaw(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base font-bold text-slate-900 focus:border-teal-600 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaidRaw(String(totals.total))}
                  className="rounded-xl bg-teal-100 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-200"
                >
                  Uang Pas
                </button>
                {QUICK_CASH_AMOUNTS.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => setPaidRaw(String(amount))}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {amount.toLocaleString('id-ID')}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1 text-sm font-semibold">
                <span className="text-slate-600">Kembalian</span>
                <span
                  className={
                    cashInsufficient ? 'text-rose-600' : 'text-emerald-700'
                  }
                >
                  {cashInsufficient
                    ? `Kurang ${formatRupiah(Math.abs(changeAmount))}`
                    : formatRupiah(changeAmount)}
                </span>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="tx-note-input"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Catatan Struk (Opsional)
            </label>
            <input
              id="tx-note-input"
              type="text"
              placeholder="Misal: Meja 3 / bungkus pisah"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 bg-white px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={submitting || cashInsufficient || items.length === 0}
            onClick={() => void handleConfirm(false)}
            className="rounded-2xl border border-teal-700 px-3 py-3.5 text-sm font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
          >
            Simpan Transaksi
          </button>
          <button
            type="button"
            disabled={submitting || cashInsufficient || items.length === 0}
            onClick={() => void handleConfirm(true)}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-teal-700 px-3 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            Simpan & Cetak
          </button>
        </div>
      </div>
    </div>
  );
}
