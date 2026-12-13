import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import {
  buildExcelFilename,
  exportBookkeepingXlsxBuffer,
} from '../excelExport';
import { computeBookkeepingSummary } from '../../domain/bookkeeping';
import type { Expense, StoreSettings, Transaction } from '../../domain/types';

const settings: StoreSettings = {
  storeName: 'Warung Maju Jaya',
  storeAddress: 'Jl. Sudirman No. 5',
  storePhone: '0813-9999-0000',
  receiptFooter: 'Terima kasih',
  paperWidth: 58,
  autoPrintAfterCheckout: false,
  printerMode: 'AUTO',
};

const transactions: Transaction[] = [
  {
    id: 't1',
    receiptNo: 'TRX-20261213-0001',
    createdAt: '2026-12-13T09:00:00.000Z',
    dateKey: '2026-12-13',
    items: [
      {
        productId: 'p1',
        name: 'Nasi Goreng Spesial',
        category: 'Makanan',
        unit: 'porsi',
        price: 25000,
        cost: 12000,
        qty: 2,
        lineTotal: 50000,
        lineCost: 24000,
        lineProfit: 26000,
      },
    ],
    subtotal: 50000,
    discountAmount: 5000,
    total: 45000,
    totalCost: 24000,
    profit: 21000,
    paymentMethod: 'TUNAI',
    paidAmount: 50000,
    changeAmount: 5000,
    status: 'COMPLETED',
  },
  {
    id: 't2',
    receiptNo: 'TRX-20261213-0002',
    createdAt: '2026-12-13T10:00:00.000Z',
    dateKey: '2026-12-13',
    items: [
      {
        productId: 'p2',
        name: 'Es Teh Manis',
        category: 'Minuman',
        unit: 'gelas',
        price: 5000,
        cost: 1500,
        qty: 2,
        lineTotal: 10000,
        lineCost: 3000,
        lineProfit: 7000,
      },
    ],
    subtotal: 10000,
    discountAmount: 0,
    total: 10000,
    totalCost: 3000,
    profit: 7000,
    paymentMethod: 'QRIS',
    paidAmount: 10000,
    changeAmount: 0,
    status: 'VOID',
    voidedAt: '2026-12-13T10:05:00.000Z',
  },
];

const expenses: Expense[] = [
  {
    id: 'e1',
    dateKey: '2026-12-13',
    createdAt: '2026-12-13T07:00:00.000Z',
    category: 'Bahan Baku',
    description: 'Beras & telur',
    amount: 15000,
  },
];

describe('buildExcelFilename', () => {
  it('sanitizes store name and includes date range', () => {
    expect(
      buildExcelFilename('Warung Maju / Jaya!', {
        startDate: '2026-12-01',
        endDate: '2026-12-13',
      })
    ).toBe('Pembukuan_Warung_Maju_Jaya_2026-12-01_sd_2026-12-13.xlsx');
  });
});

describe('exportBookkeepingXlsxBuffer', () => {
  it('creates a valid 4-sheet workbook with formatted totals, SUMIF excluding VOID, and frozen headers', async () => {
    const range = { startDate: '2026-12-13', endDate: '2026-12-13' };
    const summary = computeBookkeepingSummary(transactions, expenses, range);

    const buffer = await exportBookkeepingXlsxBuffer({
      summary,
      settings,
      range,
    });

    expect(buffer.byteLength).toBeGreaterThan(2000);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));

    expect(wb.worksheets.map((ws) => ws.name)).toEqual([
      'Ringkasan',
      'Transaksi',
      'Detail Item',
      'Pengeluaran',
    ]);

    const summarySheet = wb.getWorksheet('Ringkasan')!;
    expect(summarySheet.getCell('A1').value).toContain('Warung Maju Jaya');
    // Omzet & Laba Bersih values present with Rupiah numFmt
    const values = summarySheet.getSheetValues();
    const flatText = JSON.stringify(values);
    expect(flatText).toContain('45000');
    expect(flatText).toContain('6000'); // netProfit = 21000 - 15000

    const txSheet = wb.getWorksheet('Transaksi')!;
    expect(txSheet.views?.[0]).toMatchObject({ state: 'frozen', ySplit: 4 });
    expect(txSheet.getCell('B5').value).toBe('TRX-20261213-0002');
    expect(txSheet.getCell('N5').value).toBe('VOID');
    expect(txSheet.getCell('B6').value).toBe('TRX-20261213-0001');
    expect(txSheet.getCell('N6').value).toBe('Selesai');

    // Row 7 is TOTAL using SUMIF that excludes VOID
    const totalCell = txSheet.getCell('I7').value as { formula?: string; result?: number };
    expect(totalCell.formula).toBe('SUMIF(N5:N6,"Selesai",I5:I6)');
    expect(totalCell.result).toBe(45000);
    expect(txSheet.getCell('I7').numFmt).toContain('#,##0');

    const detailSheet = wb.getWorksheet('Detail Item')!;
    expect(detailSheet.getCell('E5').value).toBe('Es Teh Manis');
    expect(detailSheet.getCell('E6').value).toBe('Nasi Goreng Spesial');

    const expSheet = wb.getWorksheet('Pengeluaran')!;
    expect(expSheet.getCell('D5').value).toBe('Beras & telur');
    const expTotal = expSheet.getCell('E6').value as { formula?: string; result?: number };
    expect(expTotal.formula).toBe('SUM(E5:E5)');
    expect(expTotal.result).toBe(15000);
  });

  it('handles empty periods cleanly without broken Excel formula ranges', async () => {
    const range = { startDate: '2026-01-01', endDate: '2026-01-31' };
    const summary = computeBookkeepingSummary([], [], range);

    const buffer = await exportBookkeepingXlsxBuffer({
      summary,
      settings,
      range,
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));

    const txSheet = wb.getWorksheet('Transaksi')!;
    expect(txSheet.getCell('I5').value).toBe(0);
    const expSheet = wb.getWorksheet('Pengeluaran')!;
    expect(expSheet.getCell('E5').value).toBe(0);
  });
});
