import { useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  Download,
  ImagePlus,
  Printer,
  RotateCcw,
  Save,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import { toLocalDateKey } from '../domain/format';
import type {
  PaperWidth,
  PrinterTransportMode,
  StoreSettings,
} from '../domain/types';
import {
  connectWebBluetoothPrinter,
  getConnectedBleDeviceName,
  isNativeAndroid,
  isWebBluetoothSupported,
  listPairedBluetoothPrinters,
  printTestReceipt,
  type PairedBluetoothDevice,
} from '../services/printerBridge';
import { saveAndShareJson } from '../services/fileExportBridge';
import { processStoreLogo } from '../services/logoRaster';
import { exportBackupJson, importBackupJson } from '../services/storage';

interface SettingsViewProps {
  settings: StoreSettings;
  onSaveSettings: (next: StoreSettings) => Promise<void>;
  onReloadAll: () => Promise<void>;
  onResetAll: () => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onReloadAll,
  onResetAll,
  onNotify,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<StoreSettings>(settings);
  const [pairedDevices, setPairedDevices] = useState<PairedBluetoothDevice[]>([]);
  const [scanningBt, setScanningBt] = useState(false);
  const [testingPrint, setTestingPrint] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [processingLogo, setProcessingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const nativeAndroid = isNativeAndroid();
  const webBtSupported = isWebBluetoothSupported();
  const connectedBle = getConnectedBleDeviceName();

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    await onSaveSettings(draft);
    onNotify('Pengaturan toko dan printer tersimpan.', 'success');
  }

  async function handleScanNativeBt() {
    setScanningBt(true);
    try {
      const devices = await listPairedBluetoothPrinters();
      setPairedDevices(devices);
      if (devices.length === 0) {
        onNotify(
          'Belum ada printer yang di-pair. Buka Bluetooth HP Android lalu pasangkan printer terlebih dahulu.',
          'error'
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal membaca perangkat Bluetooth.',
        'error'
      );
    } finally {
      setScanningBt(false);
    }
  }

  async function handleConnectWebBt() {
    try {
      const name = await connectWebBluetoothPrinter();
      onNotify(`Terhubung ke ${name} via Web Bluetooth.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menghubungkan Web Bluetooth.',
        'error'
      );
    }
  }

  async function handleTestPrint() {
    setTestingPrint(true);
    try {
      await onSaveSettings(draft);
      const outcome = await printTestReceipt(draft);
      onNotify(outcome.message, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mencetak struk tes.',
        'error'
      );
    } finally {
      setTestingPrint(false);
    }
  }

  async function handleDownloadBackup() {
    try {
      const json = await exportBackupJson();
      const filename = `Backup_KasirKu_${toLocalDateKey(new Date())}.json`;
      const result = await saveAndShareJson(filename, json);
      onNotify(
        result.method === 'native-share'
          ? `Backup JSON siap disimpan/dibagikan: ${filename}`
          : 'File backup JSON berhasil diunduh.',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal membuat file backup JSON.',
        'error'
      );
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingLogo(true);
    try {
      const threshold = draft.storeLogoThreshold ?? 160;
      const processed = await processStoreLogo(file, draft.paperWidth, threshold);
      const next: StoreSettings = {
        ...draft,
        storeLogoSourceDataUrl: processed.storeLogoSourceDataUrl,
        storeLogoDataUrl: processed.storeLogoDataUrl,
        storeLogoRasterBase64: processed.storeLogoRasterBase64,
        storeLogoThreshold: threshold,
      };
      setDraft(next);
      await onSaveSettings(next);
      onNotify(
        `Logo toko siap dicetak (${processed.width}x${processed.height} px).`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memproses gambar logo.',
        'error'
      );
    } finally {
      setProcessingLogo(false);
      e.target.value = '';
    }
  }

  async function handleReprocessLogo(
    paperWidth: PaperWidth,
    threshold: number
  ) {
    if (!draft.storeLogoSourceDataUrl) {
      setDraft((prev) => ({
        ...prev,
        paperWidth,
        storeLogoThreshold: threshold,
      }));
      return;
    }
    setProcessingLogo(true);
    try {
      const processed = await processStoreLogo(
        draft.storeLogoSourceDataUrl,
        paperWidth,
        threshold
      );
      const next: StoreSettings = {
        ...draft,
        paperWidth,
        storeLogoThreshold: threshold,
        storeLogoDataUrl: processed.storeLogoDataUrl,
        storeLogoRasterBase64: processed.storeLogoRasterBase64,
      };
      setDraft(next);
      await onSaveSettings(next);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memperbarui logo.',
        'error'
      );
    } finally {
      setProcessingLogo(false);
    }
  }

  async function handleRemoveLogo() {
    const next: StoreSettings = {
      ...draft,
      storeLogoSourceDataUrl: undefined,
      storeLogoDataUrl: undefined,
      storeLogoRasterBase64: undefined,
    };
    setDraft(next);
    await onSaveSettings(next);
    onNotify('Logo toko dihapus dari struk.', 'success');
  }

  async function handleRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importBackupJson(text);
      await onReloadAll();
      onNotify('Data berhasil dipulihkan dari file backup.', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memulihkan file backup.',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-4 px-4 pt-3 pb-24">
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <Store className="h-5 w-5 text-teal-700" />
          <h2 className="text-base font-bold text-slate-900">
            Profil Toko & Struk
          </h2>
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Usaha / Toko
            </label>
            <input
              type="text"
              required
              value={draft.storeName}
              onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Alamat Toko (tampil di struk)
            </label>
            <input
              type="text"
              placeholder="Jl. Contoh No. 123"
              value={draft.storeAddress}
              onChange={(e) =>
                setDraft({ ...draft, storeAddress: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              No. Telepon / WA
            </label>
            <input
              type="tel"
              placeholder="0812-xxxx-xxxx"
              value={draft.storePhone}
              onChange={(e) =>
                setDraft({ ...draft, storePhone: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Catatan Kaki Struk
            </label>
            <input
              type="text"
              value={draft.receiptFooter}
              onChange={(e) =>
                setDraft({ ...draft, receiptFooter: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-teal-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Printer Termal ESC/POS
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {([58, 80] as PaperWidth[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() =>
                  void handleReprocessLogo(w, draft.storeLogoThreshold ?? 160)
                }
                className={`rounded-xl border py-2.5 text-xs font-bold ${
                  draft.paperWidth === w
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Kertas {w}mm ({w === 58 ? '32' : '48'} kolom)
              </button>
            ))}
          </div>

          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-800">
                  Logo Toko di Atas Struk
                </p>
                <p className="text-[11px] text-slate-500">
                  Otomatis diubah hitam-putih agar tajam di printer termal.
                </p>
              </div>
              <button
                type="button"
                disabled={processingLogo}
                onClick={() => logoInputRef.current?.click()}
                className="flex shrink-0 items-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {processingLogo
                  ? 'Memproses...'
                  : draft.storeLogoDataUrl
                  ? 'Ganti Logo'
                  : 'Pilih Logo'}
              </button>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                aria-label="Upload Logo Toko"
                onChange={(e) => void handleLogoUpload(e)}
                className="hidden"
              />
            </div>

            {draft.storeLogoDataUrl && (
              <div className="space-y-2 rounded-xl border border-dashed border-slate-300 bg-white p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Preview Hitam-Putih Struk
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveLogo()}
                    className="flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                  >
                    <Trash2 className="h-3 w-3" />
                    Hapus Logo
                  </button>
                </div>
                <div className="flex justify-center py-1">
                  <img
                    src={draft.storeLogoDataUrl}
                    alt="Preview Logo Struk"
                    className="max-h-24 max-w-[200px] object-contain"
                  />
                </div>
                {draft.storeLogoSourceDataUrl && (
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Kepekatan:
                    </span>
                    <div className="flex gap-1.5">
                      {(
                        [
                          [120, 'Tipis'],
                          [160, 'Normal'],
                          [195, 'Pekat'],
                        ] as Array<[number, string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            void handleReprocessLogo(draft.paperWidth, val)
                          }
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            (draft.storeLogoThreshold ?? 160) === val
                              ? 'bg-teal-700 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Jalur Cetak
            </label>
            <select
              value={draft.printerMode}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  printerMode: e.target.value as PrinterTransportMode,
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="AUTO">Otomatis (APK Bluetooth / RawBT / Sistem)</option>
              <option value="NATIVE_BT">Bluetooth Android Bawaan (APK)</option>
              <option value="RAWBT">RawBT App (Browser Chrome Android)</option>
              <option value="WEB_BT">Web Bluetooth (Printer BLE)</option>
              <option value="SYSTEM_PRINT">Dialog Print Sistem / Simpan PDF</option>
            </select>
          </div>

          <label className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700">
            <span>Cetak otomatis setelah simpan transaksi</span>
            <input
              type="checkbox"
              checked={draft.autoPrintAfterCheckout}
              onChange={(e) =>
                setDraft({ ...draft, autoPrintAfterCheckout: e.target.checked })
              }
              className="h-4 w-4 accent-teal-700"
            />
          </label>

          {nativeAndroid ? (
            <div className="space-y-2 rounded-2xl bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Printer Tersimpan:{' '}
                  {draft.pairedPrinterName || 'Belum dipilih'}
                </span>
                <button
                  type="button"
                  disabled={scanningBt}
                  onClick={() => void handleScanNativeBt()}
                  className="flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Bluetooth className="h-3.5 w-3.5" />
                  {scanningBt ? 'Memindai...' : 'Pilih Printer'}
                </button>
              </div>
              {pairedDevices.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {pairedDevices.map((dev) => (
                    <button
                      key={dev.address}
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          pairedPrinterName: dev.name,
                          pairedPrinterAddress: dev.address,
                        })
                      }
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs ${
                        draft.pairedPrinterAddress === dev.address
                          ? 'border-teal-700 bg-teal-50 font-bold text-teal-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span>{dev.name}</span>
                      <span className="text-[10px] text-slate-500">
                        {dev.address}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
              <p className="leading-relaxed">
                <strong>Tips Cetak di Browser HP Android:</strong> gunakan mode{' '}
                <strong>RawBT</strong> (install aplikasi gratis RawBT di Play
                Store & pasangkan printer Bluetooth sekali saja) atau pakai APK
                native dari folder <code className="font-mono">android/</code>.
              </p>
              {webBtSupported && (
                <button
                  type="button"
                  onClick={() => void handleConnectWebBt()}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <Bluetooth className="h-3.5 w-3.5 text-teal-700" />
                  {connectedBle
                    ? `BLE Terhubung: ${connectedBle}`
                    : 'Hubungkan Printer BLE (Web Bluetooth)'}
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={testingPrint}
              onClick={() => void handleTestPrint()}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-teal-700 py-2.5 text-xs font-bold text-teal-800 hover:bg-teal-50"
            >
              <Printer className="h-4 w-4" />
              {testingPrint ? 'Mencetak...' : 'Tes Cetak Struk'}
            </button>
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-teal-700 py-2.5 text-xs font-bold text-white hover:bg-teal-800"
            >
              <Save className="h-4 w-4" />
              Simpan Pengaturan
            </button>
          </div>
        </div>
      </form>

      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900">
          Cadangan Data (Backup & Restore)
        </h3>
        <p className="text-xs text-slate-500">
          Simpan cadangan produk, riwayat penjualan, dan pengeluaran secara
          berkala agar aman saat ganti HP.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleDownloadBackup()}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Backup JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            Pulihkan Data
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleRestoreFile(e)}
            className="hidden"
          />
        </div>

        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-200 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50"
        >
          <RotateCcw className="h-4 w-4" />
          Reset Semua Data Lokal
        </button>
      </div>

      {confirmReset && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Hapus Semua Data?
            </h3>
            <p className="text-sm text-slate-600">
              Seluruh katalog produk, transaksi, pengeluaran, dan pengaturan
              toko akan dikosongkan. Pastikan Anda sudah membuat backup terlebih
              dahulu.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  void onResetAll();
                }}
                className="rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white"
              >
                Ya, Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
