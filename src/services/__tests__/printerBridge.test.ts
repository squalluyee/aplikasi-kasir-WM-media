import { describe, it, expect, vi, beforeEach } from 'vitest';
import { printTestReceipt, printTransactionReceipt } from '../printerBridge';
import type { StoreSettings, Transaction } from '../../domain/types';

const settings: StoreSettings = {
  storeName: 'Kedai Uji Print',
  storeAddress: 'Jl. Melati No. 1',
  storePhone: '0812-0000-1111',
  receiptFooter: 'Terima kasih!',
  paperWidth: 58,
  autoPrintAfterCheckout: false,
  printerMode: 'SYSTEM_PRINT',
};

const sampleTx: Transaction = {
  id: 'tx-print-1',
  receiptNo: 'TRX-20261213-0009',
  createdAt: '2026-12-13T10:00:00.000Z',
  dateKey: '2026-12-13',
  items: [
    {
      productId: null,
      name: 'Kopitiam Panas',
      category: 'Minuman',
      unit: 'cup',
      price: 12000,
      cost: 5000,
      qty: 1,
      lineTotal: 12000,
      lineCost: 5000,
      lineProfit: 7000,
    },
  ],
  subtotal: 12000,
  discountAmount: 0,
  total: 12000,
  totalCost: 5000,
  profit: 7000,
  paymentMethod: 'TUNAI',
  paidAmount: 15000,
  changeAmount: 3000,
  status: 'COMPLETED',
};

describe('printerBridge SYSTEM_PRINT area injection', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('populates #thermal-print-area with receipt lines before calling window.print for test print', async () => {
    let capturedText = '';
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {
      capturedText = document.getElementById('thermal-print-area')?.textContent ?? '';
    });

    await printTestReceipt(settings, 'SYSTEM_PRINT');

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(capturedText).toContain('Kedai Uji Print');
    expect(capturedText).toContain('TES-PRINTER-001');
  });

  it('populates #thermal-print-area with transaction receipt before calling window.print', async () => {
    let capturedText = '';
    let capturedWidth = '';
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {
      const el = document.getElementById('thermal-print-area');
      capturedText = el?.textContent ?? '';
      capturedWidth = el?.style.getPropertyValue('--receipt-width') ?? '';
    });

    await printTransactionReceipt(sampleTx, { ...settings, paperWidth: 80 }, 'SYSTEM_PRINT');

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(capturedText).toContain('TRX-20261213-0009');
    expect(capturedText).toContain('Kopitiam Panas');
    expect(capturedWidth).toBe('80mm');
  });

  it('renders store logo image above receipt lines in #thermal-print-area during SYSTEM_PRINT', async () => {
    let logoSrc = '';
    vi.spyOn(window, 'print').mockImplementation(() => {
      const img = document.querySelector('#thermal-print-area img') as HTMLImageElement | null;
      logoSrc = img?.getAttribute('src') ?? '';
    });

    await printTransactionReceipt(
      sampleTx,
      {
        ...settings,
        storeLogoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
      'SYSTEM_PRINT'
    );

    expect(logoSrc).toBe('data:image/png;base64,iVBORw0KGgo=');
  });
});
