import { formatDateId, formatTimeId } from '../domain/format';
import type { PaperWidth, StoreSettings, Transaction } from '../domain/types';
import { base64ToUint8 } from './logoRaster';

const ESC = 0x1b;
const GS = 0x1d;

function getColumns(paperWidth: PaperWidth): number {
  return paperWidth === 80 ? 48 : 32;
}

function sanitizeAscii(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatNumber(amount: number): string {
  return Math.round(amount).toLocaleString('id-ID');
}

function wrapText(text: string, width: number): string[] {
  const clean = sanitizeAscii(text);
  if (!clean) return [''];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > width) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += width) {
        lines.push(word.slice(i, i + width));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= width) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }

  if (current) lines.push(current);
  return lines;
}

function centerText(text: string, width: number): string[] {
  return wrapText(text, width).map((line) => {
    const padLeft = Math.max(0, Math.floor((width - line.length) / 2));
    return `${' '.repeat(padLeft)}${line}`.slice(0, width);
  });
}

function formatKeyValue(left: string, right: string, width: number): string[] {
  const safeRight = sanitizeAscii(right);
  const safeLeft = sanitizeAscii(left);

  if (safeLeft.length + 1 + safeRight.length <= width) {
    const spaces = width - safeLeft.length - safeRight.length;
    return [`${safeLeft}${' '.repeat(spaces)}${safeRight}`];
  }

  const wrapped = wrapText(safeLeft, width);
  const last = wrapped[wrapped.length - 1];
  if (last.length + 1 + safeRight.length <= width) {
    const spaces = width - last.length - safeRight.length;
    wrapped[wrapped.length - 1] = `${last}${' '.repeat(spaces)}${safeRight}`;
    return wrapped;
  }

  return [...wrapped, `${' '.repeat(Math.max(0, width - safeRight.length))}${safeRight}`];
}

/**
 * Menghasilkan daftar baris teks struk untuk preview layar, cetak HTML, dan ESC/POS.
 */
export function formatReceiptLines(
  tx: Transaction,
  settings: StoreSettings
): string[] {
  const width = getColumns(settings.paperWidth);
  const divider = '-'.repeat(width);
  const lines: string[] = [];

  lines.push(...centerText(settings.storeName || 'KasirKu', width));
  if (settings.storeAddress?.trim()) {
    lines.push(...centerText(settings.storeAddress, width));
  }
  if (settings.storePhone?.trim()) {
    lines.push(...centerText(`Telp: ${settings.storePhone}`, width));
  }

  lines.push(divider);
  if (tx.status === 'VOID') {
    lines.push(...centerText('*** TRANSAKSI DIBATALKAN ***', width));
    lines.push(divider);
  }

  lines.push(...formatKeyValue('No', tx.receiptNo, width));
  lines.push(
    ...formatKeyValue(
      'Waktu',
      `${formatDateId(tx.dateKey)} ${formatTimeId(tx.createdAt)}`,
      width
    )
  );
  lines.push(...formatKeyValue('Bayar', tx.paymentMethod, width));
  lines.push(divider);

  for (const item of tx.items) {
    lines.push(...wrapText(item.name, width));
    const qtyLabel = `${item.qty} x ${formatNumber(item.price)}`;
    lines.push(...formatKeyValue(qtyLabel, formatNumber(item.lineTotal), width));
  }

  lines.push(divider);
  lines.push(...formatKeyValue('Subtotal', formatNumber(tx.subtotal), width));
  if (tx.discountAmount > 0) {
    lines.push(
      ...formatKeyValue('Diskon', `-${formatNumber(tx.discountAmount)}`, width)
    );
  }
  lines.push(...formatKeyValue('TOTAL', formatNumber(tx.total), width));
  lines.push(...formatKeyValue(tx.paymentMethod, formatNumber(tx.paidAmount), width));
  if (tx.paymentMethod === 'TUNAI') {
    lines.push(...formatKeyValue('Kembalian', formatNumber(tx.changeAmount), width));
  }

  if (tx.note?.trim()) {
    lines.push(divider);
    lines.push(...wrapText(`Catatan: ${tx.note}`, width));
  }

  lines.push(divider);
  if (settings.receiptFooter?.trim()) {
    lines.push(...centerText(settings.receiptFooter, width));
  }

  return lines;
}

function encodeAscii(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes.push(code >= 0x20 && code <= 0x7e ? code : 0x20);
  }
  return bytes;
}

/**
 * Mengonversi transaksi menjadi payload biner ESC/POS untuk printer termal 58mm/80mm.
 */
export function buildEscPosReceipt(
  tx: Transaction,
  settings: StoreSettings
): Uint8Array {
  const width = getColumns(settings.paperWidth);
  const divider = '-'.repeat(width);
  const bytes: number[] = [];

  const pushBytes = (...vals: number[]) => bytes.push(...vals);
  const pushLine = (line: string) => {
    bytes.push(...encodeAscii(line), 0x0a);
  };
  const setAlign = (align: 0 | 1 | 2) => pushBytes(ESC, 0x61, align);
  const setBold = (on: boolean) => pushBytes(ESC, 0x45, on ? 1 : 0);
  const setSize = (mode: number) => pushBytes(GS, 0x21, mode);

  // ESC @ - Initialize printer
  pushBytes(ESC, 0x40);

  // Logo toko di bagian paling atas struk (jika terpasang)
  if (settings.storeLogoRasterBase64) {
    try {
      const logoBytes = base64ToUint8(settings.storeLogoRasterBase64);
      if (logoBytes.length > 8) {
        setAlign(1);
        bytes.push(...logoBytes, 0x0a);
      }
    } catch {
      // Abaikan jika raster logo korup agar cetak teks tetap berjalan
    }
  }

  // Header toko
  setAlign(1);
  setBold(true);
  setSize(0x01); // Double height
  for (const line of wrapText(settings.storeName || 'KasirKu', width)) {
    pushLine(line);
  }
  setSize(0x00);
  setBold(false);

  if (settings.storeAddress?.trim()) {
    for (const line of wrapText(settings.storeAddress, width)) {
      pushLine(line);
    }
  }
  if (settings.storePhone?.trim()) {
    for (const line of wrapText(`Telp: ${settings.storePhone}`, width)) {
      pushLine(line);
    }
  }

  setAlign(0);
  pushLine(divider);
  if (tx.status === 'VOID') {
    setAlign(1);
    setBold(true);
    pushLine('*** TRANSAKSI DIBATALKAN ***');
    setBold(false);
    setAlign(0);
    pushLine(divider);
  }

  for (const line of formatKeyValue('No', tx.receiptNo, width)) pushLine(line);
  for (const line of formatKeyValue(
    'Waktu',
    `${formatDateId(tx.dateKey)} ${formatTimeId(tx.createdAt)}`,
    width
  )) {
    pushLine(line);
  }
  for (const line of formatKeyValue('Bayar', tx.paymentMethod, width)) pushLine(line);
  pushLine(divider);

  for (const item of tx.items) {
    for (const line of wrapText(item.name, width)) pushLine(line);
    const qtyLabel = `${item.qty} x ${formatNumber(item.price)}`;
    for (const line of formatKeyValue(qtyLabel, formatNumber(item.lineTotal), width)) {
      pushLine(line);
    }
  }

  pushLine(divider);
  for (const line of formatKeyValue('Subtotal', formatNumber(tx.subtotal), width)) {
    pushLine(line);
  }
  if (tx.discountAmount > 0) {
    for (const line of formatKeyValue(
      'Diskon',
      `-${formatNumber(tx.discountAmount)}`,
      width
    )) {
      pushLine(line);
    }
  }

  setBold(true);
  setSize(0x01);
  for (const line of formatKeyValue('TOTAL', `Rp ${formatNumber(tx.total)}`, width)) {
    pushLine(line);
  }
  setSize(0x00);
  setBold(false);

  for (const line of formatKeyValue(
    tx.paymentMethod,
    formatNumber(tx.paidAmount),
    width
  )) {
    pushLine(line);
  }
  if (tx.paymentMethod === 'TUNAI') {
    for (const line of formatKeyValue(
      'Kembalian',
      formatNumber(tx.changeAmount),
      width
    )) {
      pushLine(line);
    }
  }

  if (tx.note?.trim()) {
    pushLine(divider);
    for (const line of wrapText(`Catatan: ${tx.note}`, width)) pushLine(line);
  }

  pushLine(divider);
  setAlign(1);
  if (settings.receiptFooter?.trim()) {
    for (const line of wrapText(settings.receiptFooter, width)) pushLine(line);
  }

  // Feed 3 lines & partial cut (GS V 66 0)
  pushBytes(ESC, 0x64, 0x03);
  pushBytes(GS, 0x56, 0x42, 0x00);

  return new Uint8Array(bytes);
}

/**
 * Membentuk objek transaksi contoh untuk struk uji coba printer termal.
 */
export function createTestReceiptTransaction(settings: StoreSettings): Transaction {
  return {
    id: 'test-print',
    receiptNo: 'TES-PRINTER-001',
    createdAt: new Date().toISOString(),
    dateKey: new Date().toISOString().slice(0, 10),
    items: [
      {
        productId: null,
        name: 'Tes Koneksi Printer Termal',
        category: 'Tes',
        unit: 'pcs',
        price: 10000,
        cost: 5000,
        qty: 1,
        lineTotal: 10000,
        lineCost: 5000,
        lineProfit: 5000,
      },
    ],
    subtotal: 10000,
    discountAmount: 0,
    total: 10000,
    totalCost: 5000,
    profit: 5000,
    paymentMethod: 'TUNAI',
    paidAmount: 10000,
    changeAmount: 0,
    status: 'COMPLETED',
    note: `Lebar kertas ${settings.paperWidth}mm OK`,
  };
}

/**
 * Menghasilkan struk uji coba printer termal dari halaman Pengaturan.
 */
export function buildTestReceiptBytes(settings: StoreSettings): Uint8Array {
  return buildEscPosReceipt(createTestReceiptTransaction(settings), settings);
}

/**
 * Mengonversi Uint8Array menjadi Base64 standar di browser dan Node.
 */
export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Membuat URI RawBT agar browser Android bisa langsung mencetak ke printer Bluetooth/USB.
 */
export function buildRawBtUri(bytes: Uint8Array): string {
  return `rawbt:base64,${uint8ToBase64(bytes)}`;
}
