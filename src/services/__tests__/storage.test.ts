import { describe, it, expect, beforeEach } from 'vitest';
import {
  loadAllData,
  saveProduct,
  deleteProduct,
  checkoutTransaction,
  voidTransaction,
  saveExpense,
  deleteExpense,
  saveSettings,
  exportBackupJson,
  importBackupJson,
  resetDatabaseForTests,
} from '../storage';
import type { Product } from '../../domain/types';

describe('IndexedDB storage service', () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
  });

  it('saves, loads, and deletes products with default settings on fresh DB', async () => {
    const initial = await loadAllData();
    expect(initial.products).toEqual([]);
    expect(initial.transactions).toEqual([]);
    expect(initial.settings.paperWidth).toBe(58);

    const prod: Product = {
      id: 'p-1',
      name: 'Teh Tarik',
      category: 'Minuman',
      price: 12000,
      cost: 5000,
      stock: 10,
      unit: 'cup',
      updatedAt: '2026-12-13T08:00:00.000Z',
    };
    await saveProduct(prod);

    let data = await loadAllData();
    expect(data.products).toHaveLength(1);
    expect(data.products[0].name).toBe('Teh Tarik');

    await deleteProduct('p-1');
    data = await loadAllData();
    expect(data.products).toHaveLength(0);
  });

  it('performs atomic checkout with sequential receipt numbers and deducts stock, then restores stock on void', async () => {
    await saveProduct({
      id: 'p-1',
      name: 'Bakso Urat',
      category: 'Makanan',
      price: 20000,
      cost: 10000,
      stock: 15,
      unit: 'porsi',
      updatedAt: '2026-12-13T08:00:00.000Z',
    });

    const now = new Date(2026, 11, 13, 12, 0, 0);
    const first = await checkoutTransaction({
      items: [
        {
          productId: 'p-1',
          name: 'Bakso Urat',
          category: 'Makanan',
          unit: 'porsi',
          price: 20000,
          cost: 10000,
          qty: 3,
        },
      ],
      paymentMethod: 'TUNAI',
      paidAmount: 100000,
      now,
    });

    expect(first.transaction.receiptNo).toBe('TRX-20261213-0001');
    expect(first.transaction.changeAmount).toBe(40000);
    expect(first.products.find((p) => p.id === 'p-1')?.stock).toBe(12);

    const second = await checkoutTransaction({
      items: [
        {
          productId: null,
          name: 'Kerupuk',
          category: 'Manual',
          unit: 'pcs',
          price: 3000,
          cost: 0,
          qty: 2,
        },
      ],
      paymentMethod: 'QRIS',
      paidAmount: 6000,
      now,
    });
    expect(second.transaction.receiptNo).toBe('TRX-20261213-0002');

    const voided = await voidTransaction(first.transaction.id);
    expect(voided.transaction.status).toBe('VOID');
    expect(voided.products.find((p) => p.id === 'p-1')?.stock).toBe(15);

    await expect(voidTransaction(first.transaction.id)).rejects.toThrow(/sudah dibatalkan/i);
  });

  it('saves expenses, settings, and round-trips backup JSON cleanly', async () => {
    await saveProduct({
      id: 'p-9',
      name: 'Air Mineral',
      category: 'Minuman',
      price: 4000,
      cost: 2000,
      stock: 24,
      unit: 'botol',
      updatedAt: '2026-12-13T08:00:00.000Z',
    });
    await saveExpense({
      id: 'exp-1',
      dateKey: '2026-12-13',
      createdAt: '2026-12-13T09:00:00.000Z',
      category: 'Listrik',
      description: 'Token listrik toko',
      amount: 50000,
    });
    await saveSettings({
      storeName: 'Kedai Nusantara',
      storeAddress: 'Jl. Asia Afrika 10',
      storePhone: '0811-2233-4455',
      receiptFooter: 'Sampai jumpa lagi',
      paperWidth: 80,
      autoPrintAfterCheckout: true,
      printerMode: 'RAWBT',
    });

    const json = await exportBackupJson();
    await resetDatabaseForTests();
    const emptyCheck = await loadAllData();
    expect(emptyCheck.products).toHaveLength(0);

    await importBackupJson(json);
    const restored = await loadAllData();
    expect(restored.products).toHaveLength(1);
    expect(restored.expenses).toHaveLength(1);
    expect(restored.settings.storeName).toBe('Kedai Nusantara');
    expect(restored.settings.paperWidth).toBe(80);

    await deleteExpense('exp-1');
    const afterDelete = await loadAllData();
    expect(afterDelete.expenses).toHaveLength(0);
  });

  it('rejects malformed backup JSON without wiping existing data', async () => {
    await saveProduct({
      id: 'p-keep',
      name: 'Jangan Hilang',
      category: 'Sembako',
      price: 10000,
      cost: 8000,
      stock: 5,
      unit: 'pcs',
      updatedAt: '2026-12-13T08:00:00.000Z',
    });

    await expect(importBackupJson('{"broken":true}')).rejects.toThrow(/format/i);

    const data = await loadAllData();
    expect(data.products).toHaveLength(1);
  });

  it('preserves and recomputes daily receipt sequence across backup and restore', async () => {
    const now = new Date(2026, 11, 13, 10, 0, 0);
    await checkoutTransaction({
      items: [
        {
          productId: null,
          name: 'Item A',
          category: 'Manual',
          unit: 'pcs',
          price: 5000,
          cost: 2000,
          qty: 1,
        },
      ],
      paymentMethod: 'TUNAI',
      paidAmount: 5000,
      now,
    });

    const json = await exportBackupJson();
    await resetDatabaseForTests();
    await importBackupJson(json);

    const next = await checkoutTransaction({
      items: [
        {
          productId: null,
          name: 'Item B',
          category: 'Manual',
          unit: 'pcs',
          price: 6000,
          cost: 2000,
          qty: 1,
        },
      ],
      paymentMethod: 'TUNAI',
      paidAmount: 6000,
      now,
    });

    expect(next.transaction.receiptNo).toBe('TRX-20261213-0002');
  });

  it('rejects backup JSON with malformed record elements before clearing stores', async () => {
    await saveProduct({
      id: 'p-safe',
      name: 'Produk Aman',
      category: 'Sembako',
      price: 10000,
      cost: 8000,
      stock: 5,
      unit: 'pcs',
      updatedAt: '2026-12-13T08:00:00.000Z',
    });

    const malformed = JSON.stringify({
      version: 1,
      products: [{ id: 'bad-prod' }],
      transactions: [],
      expenses: [],
    });

    await expect(importBackupJson(malformed)).rejects.toThrow(/tidak valid/i);
    const data = await loadAllData();
    expect(data.products).toHaveLength(1);
    expect(data.products[0].id).toBe('p-safe');
  });
});
