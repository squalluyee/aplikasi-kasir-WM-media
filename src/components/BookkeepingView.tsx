import { useMemo, useState } from 'react';
import {
  Ban,
  FileSpreadsheet,
  Plus,
  Receipt,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { computeBookkeepingSummary } from '../domain/bookkeeping';
import {
  createId,
  formatDateId,
  formatRupiah,
  formatTimeId,
  toLocalDateKey,
} from '../domain/format';
import type {
  DateRange,
  Expense,
  PaymentMethod,
  StoreSettings,
  Transaction,
} from '../domain/types';
import { saveAndShareXlsx } from '../services/fileExportBridge';

type PeriodPreset = 'TODAY' | 'WEEK' | 'MONTH' | 'ALL' | 'CUSTOM';
type BookkeepingSubTab = 'sales' | 'expenses' | 'top';

interface BookkeepingViewProps {
  transactions: Transaction[];
  expenses: Expense[];
  settings: StoreSettings;
  onSelectTransaction: (tx: Transaction) => void;
  onVoidTransaction: (txId: string) => Promise<void>;
  onSaveExpense: (expense: Expense) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

const EXPENSE_CATEGORIES = [
  'Bahan Baku',
  'Kemasan & Plastik',
  'Listrik & Air',
  'Transport',
  'Gaji / Operasional',
  'Lainnya',
];

function computePresetRange(preset: PeriodPreset, customStart: string, customEnd: string): DateRange | undefined {
  const now = new Date();
  const today = toLocalDateKey(now);

  if (preset === 'TODAY') {
    return { startDate: today, endDate: today };
  }
  if (preset === 'WEEK') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { startDate: toLocalDateKey(start), endDate: today };
  }
  if (preset === 'MONTH') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startDate: toLocalDateKey(start), endDate: today };
  }
  if (preset === 'CUSTOM') {
    return {
      startDate: customStart <= customEnd ? customStart : customEnd,
      endDate: customStart <= customEnd ? customEnd : customStart,
    };
  }
  return undefined;
}

export function BookkeepingView({
  transactions,
  expenses,
  settings,
  onSelectTransaction,
  onVoidTransaction,
  onSaveExpense,
  onDeleteExpense,
  onNotify,
}: BookkeepingViewProps) {
  const todayKey = toLocalDateKey(new Date());
  const [preset, setPreset] = useState<PeriodPreset>('TODAY');
  const [customStart, setCustomStart] = useState(todayKey);
  const [customEnd, setCustomEnd] = useState(todayKey);
  const [subTab, setSubTab] = useState<BookkeepingSubTab>('sales');
  const [exporting, setExporting] = useState(false);

  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [expCategory, setExpCategory] = useState('Bahan Baku');
  const [expDescription, setExpDescription] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(todayKey);

  const [pendingVoidTx, setPendingVoidTx] = useState<Transaction | null>(null);

  const activeRange = useMemo(
    () => computePresetRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const summary = useMemo(
    () => computeBookkeepingSummary(transactions, expenses, activeRange),
    [transactions, expenses, activeRange]
  );

  const exportRange = useMemo<DateRange>(() => {
    if (activeRange) return activeRange;
    const allDates = [
      ...transactions.map((t) => t.dateKey),
      ...expenses.map((e) => e.dateKey),
    ].sort();
    if (allDates.length === 0) {
      return { startDate: todayKey, endDate: todayKey };
    }
    return {
      startDate: allDates[0],
      endDate: allDates[allDates.length - 1],
    };
  }, [activeRange, transactions, expenses, todayKey]);

  async function handleExportExcel() {
    setExporting(true);
    try {
      const { buildExcelFilename, exportBookkeepingXlsxBuffer } = await import(
        '../services/excelExport'
      );
      const filename = buildExcelFilename(settings.storeName, exportRange);
      const buffer = await exportBookkeepingXlsxBuffer({
        summary,
        settings,
        range: exportRange,
      });
      const result = await saveAndShareXlsx(filename, buffer);
      onNotify(
        result.method === 'native-share'
          ? `File Excel siap disimpan/dibagikan: ${filename}`
          : `File Excel berhasil diunduh: ${filename}`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membuat file Excel.';
      onNotify(msg, 'error');
    } finally {
      setExporting(false);
    }
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    const amount = Math.max(0, Math.round(Number(expAmount) || 0));
    const description = expDescription.trim();
    if (!description || amount <= 0) return;

    await onSaveExpense({
      id: createId('exp'),
      dateKey: expDate || todayKey,
      createdAt: new Date().toISOString(),
      category: expCategory,
      description,
      amount,
    });
    setExpDescription('');
    setExpAmount('');
    setShowExpenseForm(false);
  }

  return (
    <div className="space-y-4 px-4 pt-3 pb-24">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Pembukuan Otomatis
          </h2>
          <p className="text-xs text-slate-500">
            {formatDateId(exportRange.startDate)} – {formatDateId(exportRange.endDate)}
          </p>
        </div>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExportExcel()}
          className="flex items-center gap-1.5 rounded-2xl bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-60"
        >
          <FileSpreadsheet className="h-4 w-4" />
          {exporting ? 'Menyiapkan...' : 'Export Excel'}
        </button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['TODAY', 'Hari Ini'],
            ['WEEK', '7 Hari'],
            ['MONTH', 'Bulan Ini'],
            ['ALL', 'Semua'],
            ['CUSTOM', 'Pilih Tanggal'],
          ] as Array<[PeriodPreset, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setPreset(id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
              preset === id
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 bg-white text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {preset === 'CUSTOM' && (
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Dari Tanggal
            </label>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Sampai Tanggal
            </label>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>
      )}

      <div className="rounded-3xl bg-gradient-to-br from-teal-700 to-teal-800 p-4 text-white shadow-md">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[11px] font-medium text-teal-100">
              Omzet Penjualan
            </p>
            <p
              data-testid="kpi-revenue"
              className="mt-0.5 text-lg font-extrabold tracking-tight"
            >
              {formatRupiah(summary.totalRevenue)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-teal-100">Laba Bersih</p>
            <p
              data-testid="kpi-net-profit"
              className="mt-0.5 text-lg font-extrabold tracking-tight text-emerald-200"
            >
              {formatRupiah(summary.netProfit)}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-teal-600/60 pt-3 text-xs">
          <div>
            <p className="text-teal-200 text-[10px]">Modal (HPP)</p>
            <p className="font-bold">{formatRupiah(summary.totalCost)}</p>
          </div>
          <div>
            <p className="text-teal-200 text-[10px]">Pengeluaran</p>
            <p className="font-bold">{formatRupiah(summary.totalExpenses)}</p>
          </div>
          <div>
            <p className="text-teal-200 text-[10px]">Transaksi Sah</p>
            <p className="font-bold">
              {summary.completedCount}
              {summary.voidCount > 0 ? ` (${summary.voidCount} void)` : ''}
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800">
            Rekap Metode Pembayaran
          </span>
          <span className="text-[11px] text-slate-500">
            Rata-rata: {formatRupiah(summary.averageTicket)}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(['TUNAI', 'QRIS', 'TRANSFER'] as PaymentMethod[]).map((method) => {
            const entry = summary.paymentBreakdown[method];
            return (
              <div
                key={method}
                className="rounded-xl bg-slate-50 px-2.5 py-2 text-center"
              >
                <p className="text-[10px] font-bold text-slate-500">{method}</p>
                <p className="mt-0.5 text-xs font-extrabold text-slate-900">
                  {formatRupiah(entry.total)}
                </p>
                <p className="text-[10px] text-slate-500">{entry.count} trx</p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-3 rounded-2xl bg-slate-200/70 p-1">
        {(
          [
            ['sales', `Penjualan (${summary.filteredTransactions.length})`],
            ['expenses', `Biaya (${summary.filteredExpenses.length})`],
            ['top', 'Terlaris'],
          ] as Array<[BookkeepingSubTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`rounded-xl py-2 text-xs font-bold transition-colors ${
              subTab === id
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'sales' && (
        <div className="space-y-2.5">
          {summary.filteredTransactions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
              Belum ada transaksi penjualan pada periode ini.
            </div>
          ) : (
            summary.filteredTransactions.map((tx) => {
              const isVoid = tx.status === 'VOID';
              return (
                <div
                  key={tx.id}
                  className={`rounded-2xl border p-3.5 shadow-xs ${
                    isVoid
                      ? 'border-rose-200 bg-rose-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900">
                          {tx.receiptNo}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            isVoid
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-teal-50 text-teal-800'
                          }`}
                        >
                          {isVoid ? 'VOID' : tx.paymentMethod}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatDateId(tx.dateKey)} • {formatTimeId(tx.createdAt)} •{' '}
                        {tx.items.reduce((acc, i) => acc + i.qty, 0)} item
                      </p>
                    </div>
                    <div className="text-right">
                      <p
                        className={`text-sm font-extrabold ${
                          isVoid
                            ? 'text-rose-600 line-through'
                            : 'text-slate-900'
                        }`}
                      >
                        {formatRupiah(tx.total)}
                      </p>
                      <p className="text-[11px] font-medium text-emerald-700">
                        {isVoid ? 'Dibatalkan' : `Laba ${formatRupiah(tx.profit)}`}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2 line-clamp-1 text-xs text-slate-600">
                    {tx.items.map((i) => `${i.name} (${i.qty}x)`).join(', ')}
                  </p>

                  <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-slate-100 pt-2">
                    <button
                      type="button"
                      onClick={() => onSelectTransaction(tx)}
                      className="flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      Struk
                    </button>
                    {!isVoid && (
                      <button
                        type="button"
                        onClick={() => setPendingVoidTx(tx)}
                        className="flex items-center gap-1 rounded-xl border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Batalkan
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'expenses' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowExpenseForm(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-teal-700 bg-teal-50 py-2.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
          >
            <Plus className="h-4 w-4" />
            Catat Pengeluaran Operasional
          </button>

          {summary.filteredExpenses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
              Belum ada catatan pengeluaran pada periode ini.
            </div>
          ) : (
            summary.filteredExpenses.map((exp) => (
              <div
                key={exp.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <Wallet className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {exp.description}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {exp.category} • {formatDateId(exp.dateKey)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-extrabold text-rose-600">
                    -{formatRupiah(exp.amount)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Hapus pengeluaran ${exp.description}`}
                    onClick={() => void onDeleteExpense(exp.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'top' && (
        <div className="space-y-2">
          {summary.topProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
              Belum ada data produk terjual pada periode ini.
            </div>
          ) : (
            summary.topProducts.map((item, idx) => (
              <div
                key={item.name}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-xs font-extrabold text-teal-800">
                    #{idx + 1}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      Terjual {item.qty} • Laba {formatRupiah(item.profit)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-right shrink-0">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-sm font-extrabold text-slate-900">
                    {formatRupiah(item.revenue)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {showExpenseForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Catat Pengeluaran"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 p-0 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleAddExpense(e)}
            className="w-full max-w-md space-y-3.5 rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Catat Pengeluaran
              </h3>
              <button
                type="button"
                onClick={() => setShowExpenseForm(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Kategori
                </label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tanggal
                </label>
                <input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Keterangan
              </label>
              <input
                required
                type="text"
                placeholder="Misal: Beli es batu & cup plastik"
                value={expDescription}
                onChange={(e) => setExpDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nominal (Rp)
              </label>
              <input
                required
                type="number"
                inputMode="numeric"
                min={1}
                placeholder="25000"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-2xl bg-teal-700 py-3 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Simpan Pengeluaran
            </button>
          </form>
        </div>
      )}

      {pendingVoidTx && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Batalkan Transaksi {pendingVoidTx.receiptNo}?
            </h3>
            <p className="text-sm text-slate-600">
              Transaksi akan ditandai <strong>VOID</strong>, tidak dihitung di
              omzet/laba, dan stok produk akan dikembalikan otomatis.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPendingVoidTx(null)}
                className="rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = pendingVoidTx.id;
                  setPendingVoidTx(null);
                  void onVoidTransaction(id);
                }}
                className="rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white"
              >
                Ya, Batalkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
