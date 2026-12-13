import { describe, it, expect } from 'vitest';
import { computeBookkeepingSummary } from '../bookkeeping';
import type { Expense, Transaction } from '../types';

const transactions: Transaction[] = [
  {
    id: 't1',
    receiptNo: 'TRX-20261212-0001',
    createdAt: '2026-12-12T09:00:00.000Z',
    dateKey: '2026-12-12',
    items: [
      {
        productId: 'p1',
        name: 'Kopi Susu',
        category: 'Minuman',
        unit: 'cup',
        price: 18000,
        cost: 8000,
        qty: 2,
        lineTotal: 36000,
        lineCost: 16000,
        lineProfit: 20000,
      },
    ],
    subtotal: 36000,
    discountAmount: 0,
    total: 36000,
    totalCost: 16000,
    profit: 20000,
    paymentMethod: 'TUNAI',
    paidAmount: 50000,
    changeAmount: 14000,
    status: 'COMPLETED',
  },
  {
    id: 't2',
    receiptNo: 'TRX-20261213-0001',
    createdAt: '2026-12-13T10:15:00.000Z',
    dateKey: '2026-12-13',
    items: [
      {
        productId: 'p1',
        name: 'Kopi Susu',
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
        productId: 'p2',
        name: 'Roti Bakar',
        category: 'Makanan',
        unit: 'porsi',
        price: 15000,
        cost: 7000,
        qty: 1,
        lineTotal: 15000,
        lineCost: 7000,
        lineProfit: 8000,
      },
    ],
    subtotal: 69000,
    discountAmount: 4000,
    total: 65000,
    totalCost: 31000,
    profit: 34000,
    paymentMethod: 'QRIS',
    paidAmount: 65000,
    changeAmount: 0,
    status: 'COMPLETED',
  },
  {
    id: 't3',
    receiptNo: 'TRX-20261213-0002',
    createdAt: '2026-12-13T11:00:00.000Z',
    dateKey: '2026-12-13',
    items: [
      {
        productId: 'p2',
        name: 'Roti Bakar',
        category: 'Makanan',
        unit: 'porsi',
        price: 15000,
        cost: 7000,
        qty: 4,
        lineTotal: 60000,
        lineCost: 28000,
        lineProfit: 32000,
      },
    ],
    subtotal: 60000,
    discountAmount: 0,
    total: 60000,
    totalCost: 28000,
    profit: 32000,
    paymentMethod: 'TRANSFER',
    paidAmount: 60000,
    changeAmount: 0,
    status: 'VOID',
    voidedAt: '2026-12-13T11:05:00.000Z',
  },
];

const expenses: Expense[] = [
  {
    id: 'e1',
    dateKey: '2026-12-12',
    createdAt: '2026-12-12T08:00:00.000Z',
    category: 'Bahan Baku',
    description: 'Es batu kristal',
    amount: 10000,
  },
  {
    id: 'e2',
    dateKey: '2026-12-13',
    createdAt: '2026-12-13T08:30:00.000Z',
    category: 'Kemasan',
    description: 'Plastik cup & sedotan',
    amount: 12000,
  },
];

describe('computeBookkeepingSummary', () => {
  it('filters by inclusive date range and excludes VOID transactions from revenue and profit', () => {
    const summary = computeBookkeepingSummary(transactions, expenses, {
      startDate: '2026-12-13',
      endDate: '2026-12-13',
    });

    expect(summary.completedCount).toBe(1);
    expect(summary.voidCount).toBe(1);
    expect(summary.totalRevenue).toBe(65000);
    expect(summary.totalCost).toBe(31000);
    expect(summary.grossProfit).toBe(34000);
    expect(summary.totalExpenses).toBe(12000);
    expect(summary.netProfit).toBe(22000);
    expect(summary.averageTicket).toBe(65000);
    expect(summary.paymentBreakdown).toEqual({
      TUNAI: { count: 0, total: 0 },
      QRIS: { count: 1, total: 65000 },
      TRANSFER: { count: 0, total: 0 },
    });
    expect(summary.topProducts).toEqual([
      {
        name: 'Kopi Susu',
        qty: 3,
        revenue: 54000,
        profit: 30000,
      },
      {
        name: 'Roti Bakar',
        qty: 1,
        revenue: 15000,
        profit: 8000,
      },
    ]);
  });

  it('aggregates all dates when range is omitted', () => {
    const summary = computeBookkeepingSummary(transactions, expenses);
    expect(summary.completedCount).toBe(2);
    expect(summary.voidCount).toBe(1);
    expect(summary.totalRevenue).toBe(101000);
    expect(summary.totalCost).toBe(47000);
    expect(summary.grossProfit).toBe(54000);
    expect(summary.totalExpenses).toBe(22000);
    expect(summary.netProfit).toBe(32000);
    expect(summary.averageTicket).toBe(50500);
    expect(summary.paymentBreakdown.TUNAI).toEqual({ count: 1, total: 36000 });
    expect(summary.paymentBreakdown.QRIS).toEqual({ count: 1, total: 65000 });
  });
});
