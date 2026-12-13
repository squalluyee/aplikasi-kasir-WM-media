import { createId, toLocalDateKey } from './format';
import type {
  CartItem,
  DiscountInput,
  PaymentMethod,
  Product,
  Transaction,
  TransactionItem,
} from './types';

export interface CartTotals {
  subtotal: number;
  discountAmount: number;
  total: number;
  totalCost: number;
  estimatedProfit: number;
}

/**
 * Menghitung subtotal, diskon, total bayar, HPP/modal, dan estimasi laba kotor keranjang.
 */
export function calculateCartTotals(
  items: CartItem[],
  discount?: DiscountInput
): CartTotals {
  let subtotal = 0;
  let totalCost = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.round(item.qty));
    subtotal += Math.round(item.price) * qty;
    totalCost += Math.round(item.cost) * qty;
  }

  let rawDiscount = 0;
  if (discount && discount.value > 0) {
    rawDiscount =
      discount.type === 'PERCENT'
        ? Math.round((subtotal * discount.value) / 100)
        : Math.round(discount.value);
  }

  const discountAmount = Math.max(0, Math.min(subtotal, rawDiscount));
  const total = Math.max(0, subtotal - discountAmount);
  const estimatedProfit = total - totalCost;

  return {
    subtotal,
    discountAmount,
    total,
    totalCost,
    estimatedProfit,
  };
}

export interface BuildTransactionParams {
  items: CartItem[];
  discount?: DiscountInput;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  note?: string;
  now?: Date;
  sequenceNumber: number;
}

/**
 * Memvalidasi pembayaran dan membentuk entitas Transaksi yang siap disimpan & dicetak.
 */
export function buildTransaction(params: BuildTransactionParams): Transaction {
  const validItems = params.items.filter((item) => item.qty > 0);
  if (validItems.length === 0) {
    throw new Error('Keranjang belanja masih kosong.');
  }

  const totals = calculateCartTotals(validItems, params.discount);
  const roundedPaid = Math.round(params.paidAmount);

  if (params.paymentMethod === 'TUNAI' && roundedPaid < totals.total) {
    throw new Error('Uang pembayaran tunai kurang dari total tagihan.');
  }

  const paidAmount = params.paymentMethod === 'TUNAI' ? roundedPaid : totals.total;
  const changeAmount = params.paymentMethod === 'TUNAI' ? paidAmount - totals.total : 0;

  const now = params.now ?? new Date();
  const dateKey = toLocalDateKey(now);
  const compactDate = dateKey.replace(/-/g, '');
  const seq = String(Math.max(1, Math.round(params.sequenceNumber))).padStart(4, '0');

  const txItems: TransactionItem[] = validItems.map((item) => {
    const qty = Math.round(item.qty);
    const price = Math.round(item.price);
    const cost = Math.round(item.cost);
    const lineTotal = price * qty;
    const lineCost = cost * qty;
    return {
      ...item,
      qty,
      price,
      cost,
      lineTotal,
      lineCost,
      lineProfit: lineTotal - lineCost,
    };
  });

  const cleanNote = params.note?.trim();

  return {
    id: createId('tx'),
    receiptNo: `TRX-${compactDate}-${seq}`,
    createdAt: now.toISOString(),
    dateKey,
    items: txItems,
    subtotal: totals.subtotal,
    discountAmount: totals.discountAmount,
    total: totals.total,
    totalCost: totals.totalCost,
    profit: totals.estimatedProfit,
    paymentMethod: params.paymentMethod,
    paidAmount,
    changeAmount,
    status: 'COMPLETED',
    ...(cleanNote ? { note: cleanNote } : {}),
  };
}

/**
 * Memperbarui stok produk saat transaksi selesai ('deduct') atau dibatalkan ('restore').
 * Item manual (productId null) atau produk yang sudah dihapus dilewati dengan aman.
 */
export function applyTransactionStock(
  products: Product[],
  items: TransactionItem[],
  direction: 'deduct' | 'restore'
): Product[] {
  const deltaById = new Map<string, number>();
  for (const item of items) {
    if (!item.productId) continue;
    const current = deltaById.get(item.productId) ?? 0;
    deltaById.set(item.productId, current + Math.round(item.qty));
  }

  if (deltaById.size === 0) return products;

  const nowIso = new Date().toISOString();
  return products.map((product) => {
    const qtyDelta = deltaById.get(product.id);
    if (!qtyDelta) return product;
    const nextStock =
      direction === 'deduct'
        ? Math.max(0, product.stock - qtyDelta)
        : product.stock + qtyDelta;
    return {
      ...product,
      stock: nextStock,
      updatedAt: nowIso,
    };
  });
}
