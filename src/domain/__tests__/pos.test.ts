import { describe, it, expect } from 'vitest';
import {
  calculateCartTotals,
  buildTransaction,
  applyTransactionStock,
} from '../pos';
import { formatRupiah, toLocalDateKey } from '../format';
import type { Product, CartItem } from '../types';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    name: 'Kopi Susu Gula Aren',
    category: 'Minuman',
    price: 18000,
    cost: 8000,
    stock: 20,
    unit: 'cup',
    updatedAt: '2026-12-13T08:00:00.000Z',
  },
  {
    id: 'p2',
    name: 'Roti Bakar Cokelat',
    category: 'Makanan',
    price: 15000,
    cost: 7000,
    stock: 5,
    unit: 'porsi',
    updatedAt: '2026-12-13T08:00:00.000Z',
  },
];

describe('format helpers', () => {
  it('formats Rupiah integers cleanly in Indonesian format', () => {
    expect(formatRupiah(0)).toBe('Rp 0');
    expect(formatRupiah(18500)).toBe('Rp 18.500');
    expect(formatRupiah(-5000)).toBe('-Rp 5.000');
  });

  it('extracts local YYYY-MM-DD date key accurately', () => {
    const dt = new Date(2026, 11, 13, 23, 45, 0);
    expect(toLocalDateKey(dt)).toBe('2026-12-13');
  });
});

describe('calculateCartTotals', () => {
  const cart: CartItem[] = [
    {
      productId: 'p1',
      name: 'Kopi Susu Gula Aren',
      category: 'Minuman',
      unit: 'cup',
      price: 18000,
      cost: 8000,
      qty: 2,
    },
    {
      productId: null,
      name: 'Es Batu Tambahan',
      category: 'Manual',
      unit: 'pcs',
      price: 2000,
      cost: 0,
      qty: 1,
    },
  ];

  it('computes subtotal, totalCost, and estimatedProfit without discount', () => {
    const totals = calculateCartTotals(cart);
    expect(totals).toEqual({
      subtotal: 38000,
      discountAmount: 0,
      total: 38000,
      totalCost: 16000,
      estimatedProfit: 22000,
    });
  });

  it('applies percentage discount rounded to nearest Rupiah', () => {
    const totals = calculateCartTotals(cart, { type: 'PERCENT', value: 10 });
    expect(totals).toEqual({
      subtotal: 38000,
      discountAmount: 3800,
      total: 34200,
      totalCost: 16000,
      estimatedProfit: 18200,
    });
  });

  it('clamps oversized fixed or percentage discount so total never goes below zero', () => {
    const oversizedFixed = calculateCartTotals(cart, { type: 'FIXED', value: 999999 });
    expect(oversizedFixed.discountAmount).toBe(38000);
    expect(oversizedFixed.total).toBe(0);
    expect(oversizedFixed.estimatedProfit).toBe(-16000);

    const oversizedPercent = calculateCartTotals(cart, { type: 'PERCENT', value: 150 });
    expect(oversizedPercent.discountAmount).toBe(38000);
    expect(oversizedPercent.total).toBe(0);
  });
});

describe('buildTransaction', () => {
  const cart: CartItem[] = [
    {
      productId: 'p1',
      name: 'Kopi Susu Gula Aren',
      category: 'Minuman',
      unit: 'cup',
      price: 18000,
      cost: 8000,
      qty: 2,
    },
  ];

  it('rejects empty cart', () => {
    expect(() =>
      buildTransaction({
        items: [],
        paymentMethod: 'TUNAI',
        paidAmount: 0,
        now: new Date(2026, 11, 13, 10, 0, 0),
        sequenceNumber: 1,
      })
    ).toThrow(/keranjang/i);
  });

  it('rejects cash payment smaller than total', () => {
    expect(() =>
      buildTransaction({
        items: cart,
        paymentMethod: 'TUNAI',
        paidAmount: 30000,
        now: new Date(2026, 11, 13, 10, 0, 0),
        sequenceNumber: 1,
      })
    ).toThrow(/kurang/i);
  });

  it('builds a completed cash transaction with receipt number and change', () => {
    const tx = buildTransaction({
      items: cart,
      discount: { type: 'FIXED', value: 1000 },
      paymentMethod: 'TUNAI',
      paidAmount: 50000,
      note: 'Tanpa sedotan',
      now: new Date(2026, 11, 13, 14, 30, 0),
      sequenceNumber: 7,
    });

    expect(tx.receiptNo).toBe('TRX-20261213-0007');
    expect(tx.dateKey).toBe('2026-12-13');
    expect(tx.subtotal).toBe(36000);
    expect(tx.discountAmount).toBe(1000);
    expect(tx.total).toBe(35000);
    expect(tx.totalCost).toBe(16000);
    expect(tx.profit).toBe(19000);
    expect(tx.paidAmount).toBe(50000);
    expect(tx.changeAmount).toBe(15000);
    expect(tx.status).toBe('COMPLETED');
    expect(tx.note).toBe('Tanpa sedotan');
  });

  it('forces exact paidAmount and zero change for non-cash payments (QRIS/TRANSFER)', () => {
    const tx = buildTransaction({
      items: cart,
      paymentMethod: 'QRIS',
      paidAmount: 0,
      now: new Date(2026, 11, 13, 14, 30, 0),
      sequenceNumber: 8,
    });

    expect(tx.paidAmount).toBe(36000);
    expect(tx.changeAmount).toBe(0);
  });
});

describe('applyTransactionStock', () => {
  it('deducts stock for catalog products, ignores manual and deleted items, and restores on void', () => {
    const items = [
      {
        productId: 'p1',
        name: 'Kopi Susu Gula Aren',
        category: 'Minuman',
        unit: 'cup',
        price: 18000,
        cost: 8000,
        qty: 3,
        lineTotal: 54000,
        lineCost: 24000,
        lineProfit: 30000,
      },
      {
        productId: null,
        name: 'Jasa Bungkus',
        category: 'Manual',
        unit: 'pcs',
        price: 2000,
        cost: 0,
        qty: 2,
        lineTotal: 4000,
        lineCost: 0,
        lineProfit: 4000,
      },
      {
        productId: 'deleted-id',
        name: 'Produk Terhapus',
        category: 'Lainnya',
        unit: 'pcs',
        price: 5000,
        cost: 3000,
        qty: 1,
        lineTotal: 5000,
        lineCost: 3000,
        lineProfit: 2000,
      },
    ];

    const deducted = applyTransactionStock(sampleProducts, items, 'deduct');
    expect(deducted.find((p) => p.id === 'p1')?.stock).toBe(17);
    expect(deducted.find((p) => p.id === 'p2')?.stock).toBe(5);

    const restored = applyTransactionStock(deducted, items, 'restore');
    expect(restored.find((p) => p.id === 'p1')?.stock).toBe(20);
  });

  it('never drops stock below zero on deduction', () => {
    const items = [
      {
        productId: 'p2',
        name: 'Roti Bakar Cokelat',
        category: 'Makanan',
        unit: 'porsi',
        price: 15000,
        cost: 7000,
        qty: 9,
        lineTotal: 135000,
        lineCost: 63000,
        lineProfit: 72000,
      },
    ];
    const deducted = applyTransactionStock(sampleProducts, items, 'deduct');
    expect(deducted.find((p) => p.id === 'p2')?.stock).toBe(0);
  });
});
