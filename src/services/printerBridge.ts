import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PrinterTransportMode, StoreSettings, Transaction } from '../domain/types';
import {
  buildEscPosReceipt,
  buildRawBtUri,
  createTestReceiptTransaction,
  formatReceiptLines,
  uint8ToBase64,
} from './escpos';

export interface PairedBluetoothDevice {
  name: string;
  address: string;
}

interface ThermalPrinterNativePlugin {
  listPairedPrinters(): Promise<{ devices: PairedBluetoothDevice[] }>;
  printEscPos(options: {
    address: string;
    dataBase64: string;
  }): Promise<{ printed: boolean }>;
}

const ThermalPrinterNative =
  registerPlugin<ThermalPrinterNativePlugin>('ThermalPrinter');

interface WebBluetoothRemoteGATTCharacteristic {
  writeValue(value: BufferSource): Promise<void>;
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
}

let activeBleCharacteristic: WebBluetoothRemoteGATTCharacteristic | null = null;
let activeBleDeviceName: string | null = null;

function clearBleConnection(): void {
  activeBleCharacteristic = null;
  activeBleDeviceName = null;
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

export function getConnectedBleDeviceName(): string | null {
  return activeBleDeviceName;
}

/**
 * Memindai printer Bluetooth yang sudah di-pair di HP Android (hanya mode APK native).
 */
export async function listPairedBluetoothPrinters(): Promise<
  PairedBluetoothDevice[]
> {
  if (!isNativeAndroid()) {
    throw new Error(
      'Daftar printer Bluetooth bawaan hanya tersedia di APK Android. Di browser, gunakan RawBT, Web Bluetooth, atau Cetak Sistem.'
    );
  }
  const result = await ThermalPrinterNative.listPairedPrinters();
  return result.devices ?? [];
}

/**
 * Menghubungkan printer BLE melalui Web Bluetooth di Chrome Android.
 */
export async function connectWebBluetoothPrinter(): Promise<string> {
  if (!isWebBluetoothSupported()) {
    throw new Error('Browser ini tidak mendukung Web Bluetooth.');
  }

  const bt = (
    navigator as unknown as {
      bluetooth: {
        requestDevice: (opts: {
          acceptAllDevices: boolean;
          optionalServices: string[];
        }) => Promise<{
          name?: string;
          addEventListener?: (event: string, listener: () => void) => void;
          gatt?: {
            connect: () => Promise<{
              getPrimaryServices: () => Promise<
                Array<{
                  getCharacteristics: () => Promise<
                    WebBluetoothRemoteGATTCharacteristic[]
                  >;
                }>
              >;
            }>;
          };
        }>;
      };
    }
  ).bluetooth;

  const commonPrinterServices = [
    '000018f0-0000-1000-8000-00805f9b34fb',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '0000ff00-0000-1000-8000-00805f9b34fb',
  ];

  const device = await bt.requestDevice({
    acceptAllDevices: true,
    optionalServices: commonPrinterServices,
  });

  if (!device.gatt) {
    throw new Error('Perangkat Bluetooth tidak mendukung koneksi GATT.');
  }

  device.addEventListener?.('gattserverdisconnected', clearBleConnection);

  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();

  for (const service of services) {
    const chars = await service.getCharacteristics();
    const writable = chars.find(
      (c) => c.properties?.write || c.properties?.writeWithoutResponse
    );
    if (writable) {
      activeBleCharacteristic = writable;
      activeBleDeviceName = device.name || 'Printer BLE';
      return activeBleDeviceName;
    }
  }

  throw new Error(
    'Karakteristik tulis printer tidak ditemukan. Gunakan APK Android (SPP) atau aplikasi RawBT untuk printer Bluetooth Classic.'
  );
}

async function writeEscPosOverBle(bytes: Uint8Array): Promise<void> {
  if (!activeBleCharacteristic) {
    throw new Error('Printer Web Bluetooth belum terhubung.');
  }
  const chunkSize = 20;
  try {
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.slice(i, i + chunkSize);
      await activeBleCharacteristic.writeValue(chunk);
    }
  } catch (err) {
    clearBleConnection();
    throw err;
  }
}

export interface PrintOutcome {
  channel: Exclude<PrinterTransportMode, 'AUTO'>;
  message: string;
}

function resolveTransportMode(
  settings: StoreSettings
): Exclude<PrinterTransportMode, 'AUTO'> {
  if (settings.printerMode !== 'AUTO') {
    return settings.printerMode;
  }
  if (isNativeAndroid() && settings.pairedPrinterAddress) {
    return 'NATIVE_BT';
  }
  if (activeBleCharacteristic) {
    return 'WEB_BT';
  }
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) {
    return 'RAWBT';
  }
  return 'SYSTEM_PRINT';
}

function triggerSystemHtmlPrint(tx: Transaction, settings: StoreSettings): void {
  const existing = document.getElementById('thermal-print-area');
  const printEl = existing ?? document.createElement('div');
  printEl.id = 'thermal-print-area';
  printEl.className = 'hidden print:block whitespace-pre font-mono';
  printEl.style.setProperty('--receipt-width', `${settings.paperWidth}mm`);
  printEl.replaceChildren();

  if (settings.storeLogoDataUrl) {
    const imgWrap = document.createElement('div');
    imgWrap.style.textAlign = 'center';
    imgWrap.style.marginBottom = '4px';
    const img = document.createElement('img');
    img.src = settings.storeLogoDataUrl;
    img.alt = 'Logo Toko';
    img.style.maxWidth = settings.paperWidth === 80 ? '62mm' : '44mm';
    img.style.maxHeight = '24mm';
    img.style.margin = '0 auto';
    imgWrap.appendChild(img);
    printEl.appendChild(imgWrap);
  }

  const textNode = document.createElement('div');
  textNode.textContent = formatReceiptLines(tx, settings).join('\n');
  printEl.appendChild(textNode);

  if (!existing) {
    document.body.appendChild(printEl);
  }

  const cleanup = () => {
    window.removeEventListener('afterprint', cleanup);
    printEl.remove();
  };
  window.addEventListener('afterprint', cleanup);

  window.print();
}

async function dispatchTransactionPrint(
  tx: Transaction,
  settings: StoreSettings,
  forceMode?: Exclude<PrinterTransportMode, 'AUTO'>
): Promise<PrintOutcome> {
  const mode = forceMode ?? resolveTransportMode(settings);
  const bytes = buildEscPosReceipt(tx, settings);

  if (mode === 'NATIVE_BT') {
    if (!isNativeAndroid()) {
      throw new Error('Mode Bluetooth Native hanya berjalan di APK Android.');
    }
    if (!settings.pairedPrinterAddress) {
      throw new Error('Pilih printer Bluetooth terlebih dahulu di menu Pengaturan.');
    }
    await ThermalPrinterNative.printEscPos({
      address: settings.pairedPrinterAddress,
      dataBase64: uint8ToBase64(bytes),
    });
    return {
      channel: 'NATIVE_BT',
      message: `Struk dikirim ke ${settings.pairedPrinterName || settings.pairedPrinterAddress}.`,
    };
  }

  if (mode === 'WEB_BT') {
    if (!activeBleCharacteristic) {
      await connectWebBluetoothPrinter();
    }
    await writeEscPosOverBle(bytes);
    return {
      channel: 'WEB_BT',
      message: `Struk dikirim via Web Bluetooth (${activeBleDeviceName}).`,
    };
  }

  if (mode === 'RAWBT') {
    const uri = buildRawBtUri(bytes);
    window.location.href = uri;
    return {
      channel: 'RAWBT',
      message: 'Struk dikirim ke aplikasi RawBT di HP Android.',
    };
  }

  triggerSystemHtmlPrint(tx, settings);
  return {
    channel: 'SYSTEM_PRINT',
    message: 'Dialog cetak sistem dibuka.',
  };
}

/**
 * Mencetak struk transaksi ke printer termal sesuai jalur yang dipilih atau otomatis.
 */
export async function printTransactionReceipt(
  tx: Transaction,
  settings: StoreSettings,
  forceMode?: Exclude<PrinterTransportMode, 'AUTO'>
): Promise<PrintOutcome> {
  return dispatchTransactionPrint(tx, settings, forceMode);
}

/**
 * Mengirim struk tes ke printer termal dari halaman Pengaturan.
 */
export async function printTestReceipt(
  settings: StoreSettings,
  forceMode?: Exclude<PrinterTransportMode, 'AUTO'>
): Promise<PrintOutcome> {
  const testTx = createTestReceiptTransaction(settings);
  return dispatchTransactionPrint(testTx, settings, forceMode);
}
