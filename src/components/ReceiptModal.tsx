import { useState } from 'react';
import { CheckCircle2, Printer, X } from 'lucide-react';
import type { StoreSettings, Transaction } from '../domain/types';
import { formatReceiptLines } from '../services/escpos';
import { printTransactionReceipt } from '../services/printerBridge';

interface ReceiptModalProps {
  transaction: Transaction;
  settings: StoreSettings;
  onClose: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function ReceiptModal({
  transaction,
  settings,
  onClose,
  onNotify,
}: ReceiptModalProps) {
  const [printing, setPrinting] = useState(false);
  const receiptLines = formatReceiptLines(transaction, settings);

  async function handlePrint(forceMode?: 'SYSTEM_PRINT' | 'RAWBT') {
    setPrinting(true);
    try {
      const outcome = await printTransactionReceipt(transaction, settings, forceMode);
      onNotify(outcome.message, 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengirim struk ke printer.';
      onNotify(msg, 'error');
    } finally {
      setPrinting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Struk Transaksi"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {transaction.status === 'VOID'
                  ? 'Detail Struk (VOID)'
                  : 'Transaksi Berhasil'}
              </h2>
              <p className="text-xs text-slate-500">{transaction.receiptNo}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Struk"
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto overflow-x-auto bg-slate-100 px-4 py-4">
          <div
            data-testid="receipt-preview"
            className="mx-auto w-fit max-w-full overflow-x-auto rounded-xl border border-dashed border-slate-300 bg-white px-4 py-4 font-mono text-[11px] leading-relaxed text-slate-900 shadow-sm whitespace-pre"
          >
            {settings.storeLogoDataUrl && (
              <div className="mb-2 flex justify-center">
                <img
                  src={settings.storeLogoDataUrl}
                  alt="Logo Toko"
                  className="max-h-20 max-w-[160px] object-contain"
                />
              </div>
            )}
            {receiptLines.join('\n')}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-slate-100 bg-white px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={printing}
            onClick={() => void handlePrint()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 px-4 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60"
          >
            <Printer className="h-4 w-4" />
            {printing ? 'Mengirim ke Printer...' : `Cetak Struk (${settings.paperWidth}mm)`}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={printing}
              onClick={() => void handlePrint('RAWBT')}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Kirim via RawBT
            </button>
            <button
              type="button"
              disabled={printing}
              onClick={() => void handlePrint('SYSTEM_PRINT')}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Print Sistem / PDF
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-200"
          >
            Transaksi Baru
          </button>
        </div>
      </div>
    </div>
  );
}
