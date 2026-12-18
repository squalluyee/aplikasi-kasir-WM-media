import { describe, it, expect } from 'vitest';
import {
  formatReceiptLines,
  buildEscPosReceipt,
  uint8ToBase64,
  buildRawBtUri,
  buildTestReceiptBytes,
} from '../escpos';
import type { StoreSettings, Transaction } from '../../domain/types';

const settings58: StoreSettings = {
  storeName: 'Toko Berkah Jaya',
  storeAddress: 'Jl. Merdeka No. 12',
  storePhone: '0812-3456-7890',
  receiptFooter: 'Terima kasih sudah berbelanja!',
  paperWidth: 58,
  autoPrintAfterCheckout: false,
  printerMode: 'AUTO',
};

const sampleTx: Transaction = {
  id: 'tx-1',
  receiptNo: 'TRX-20261213-0001',
  createdAt: '2026-12-13T07:15:00.000Z',
  dateKey: '2026-12-13',
  items: [
    {
      productId: 'p1',
      name: 'Kopi Susu Gula Aren Spesial Ukuran Jumbo',
      category: 'Minuman',
      unit: 'cup',
      price: 22000,
      cost: 10000,
      qty: 2,
      lineTotal: 44000,
      lineCost: 20000,
      lineProfit: 24000,
    },
  ],
  subtotal: 44000,
  discountAmount: 4000,
  total: 40000,
  totalCost: 20000,
  profit: 20000,
  paymentMethod: 'TUNAI',
  paidAmount: 50000,
  changeAmount: 10000,
  status: 'COMPLETED',
  note: 'Less ice',
};

describe('formatReceiptLines', () => {
  it('wraps long product names cleanly to 32 columns for 58mm paper and right-aligns amounts', () => {
    const lines = formatReceiptLines(sampleTx, settings58);
    expect(lines.every((l) => l.length <= 32)).toBe(true);

    const joined = lines.join('\n');
    expect(joined).toContain('Toko Berkah Jaya');
    expect(joined).toContain('TRX-20261213-0001');
    expect(joined).toContain('Kopi Susu Gula Aren Spesial');
    expect(joined).toContain('Ukuran Jumbo');
    expect(joined).toContain('2 x 22.000');
    expect(joined).toContain('44.000');
    expect(joined).toContain('Diskon');
    expect(joined).toContain('-4.000');
    expect(joined).toContain('TOTAL');
    expect(joined).toContain('40.000');
    expect(joined).toContain('Kembalian');
    expect(joined).toContain('10.000');
    expect(joined).toContain('Catatan: Less ice');
  });

  it('uses 48 columns when configured for 80mm thermal paper', () => {
    const lines = formatReceiptLines(sampleTx, { ...settings58, paperWidth: 80 });
    expect(lines.some((l) => l === '-'.repeat(48))).toBe(true);
    expect(lines.every((l) => l.length <= 48)).toBe(true);
  });
});

describe('buildEscPosReceipt & RawBT', () => {
  it('starts with ESC @ init command and ends with feed + partial cut', () => {
    const bytes = buildEscPosReceipt(sampleTx, settings58);
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x40);

    // Ends with GS V 0x42 0x00 (partial cut)
    const len = bytes.length;
    expect(Array.from(bytes.slice(len - 4))).toEqual([0x1d, 0x56, 0x42, 0x00]);

    const decodedText = new TextDecoder('ascii').decode(bytes);
    expect(decodedText).toContain('Toko Berkah Jaya');
    expect(decodedText).toContain('TRX-20261213-0001');
  });

  it('encodes ESC/POS bytes to valid base64 and builds rawbt URI', () => {
    const bytes = buildTestReceiptBytes(settings58);
    const b64 = uint8ToBase64(bytes);
    const uri = buildRawBtUri(bytes);

    expect(uri).toBe(`rawbt:base64,${b64}`);
    const decoded = atob(b64);
    expect(decoded.charCodeAt(0)).toBe(0x1b);
    expect(decoded.charCodeAt(1)).toBe(0x40);
  });

  it('embeds store logo GS v 0 raster bytes before store name when storeLogoRasterBase64 is set', () => {
    const fakeRaster = new Uint8Array([0x1d, 0x76, 0x30, 0x00, 1, 0, 1, 0, 0xff]);
    const rasterB64 = uint8ToBase64(fakeRaster);
    const bytes = buildEscPosReceipt(sampleTx, {
      ...settings58,
      storeLogoRasterBase64: rasterB64,
    });

    const headerIdx = Array.from(bytes).findIndex(
      (_, i, arr) =>
        arr[i] === 0x1d &&
        arr[i + 1] === 0x76 &&
        arr[i + 2] === 0x30 &&
        arr[i + 3] === 0x00
    );
    const storeNameIdx = new TextDecoder('ascii').decode(bytes).indexOf('Toko Berkah Jaya');

    expect(headerIdx).toBeGreaterThan(1);
    expect(storeNameIdx).toBeGreaterThan(headerIdx);
  });
});
