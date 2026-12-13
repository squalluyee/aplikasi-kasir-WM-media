import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { toLocalDateKey } from '../domain/format';
import { applyTransactionStock, buildTransaction } from '../domain/pos';
import type {
  CartItem,
  DiscountInput,
  Expense,
  PaymentMethod,
  Product,
  StoreSettings,
  Transaction,
} from '../domain/types';

interface KasirKuDB extends DBSchema {
  products: {
    key: string;
    value: Product;
  };
  transactions: {
    key: string;
    value: Transaction;
  };
  expenses: {
    key: string;
    value: Expense;
  };
  meta: {
    key: string;
    value: unknown;
  };
}

const DB_NAME = 'kasirku_db';
const DB_VERSION = 1;

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Toko Berkah',
  storeAddress: '',
  storePhone: '',
  receiptFooter: 'Terima kasih atas kunjungan Anda!',
  paperWidth: 58,
  autoPrintAfterCheckout: false,
  printerMode: 'AUTO',
};

let dbPromise: Promise<IDBPDatabase<KasirKuDB>> | null = null;

function getDb(): Promise<IDBPDatabase<KasirKuDB>> {
  if (!dbPromise) {
    dbPromise = openDB<KasirKuDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('products')) {
          db.createObjectStore('products', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('transactions')) {
          db.createObjectStore('transactions', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('expenses')) {
          db.createObjectStore('expenses', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export interface LoadedAppData {
  products: Product[];
  transactions: Transaction[];
  expenses: Expense[];
  settings: StoreSettings;
}

/**
 * Memuat seluruh data lokal (produk, transaksi, pengeluaran, pengaturan).
 */
export async function loadAllData(): Promise<LoadedAppData> {
  const db = await getDb();
  const [products, transactions, expenses, savedSettings] = await Promise.all([
    db.getAll('products'),
    db.getAll('transactions'),
    db.getAll('expenses'),
    db.get('meta', 'settings'),
  ]);

  const settings: StoreSettings = {
    ...DEFAULT_SETTINGS,
    ...(typeof savedSettings === 'object' && savedSettings !== null
      ? (savedSettings as Partial<StoreSettings>)
      : {}),
  };

  return {
    products: products.sort((a, b) => a.name.localeCompare(b.name, 'id')),
    transactions: transactions.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    expenses: expenses.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    settings,
  };
}

export async function saveProduct(product: Product): Promise<void> {
  const db = await getDb();
  await db.put('products', product);
}

export async function saveProductsBulk(products: Product[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('products', 'readwrite');
  for (const product of products) {
    await tx.store.put(product);
  }
  await tx.done;
}

export async function deleteProduct(productId: string): Promise<void> {
  const db = await getDb();
  await db.delete('products', productId);
}

export async function saveExpense(expense: Expense): Promise<void> {
  const db = await getDb();
  await db.put('expenses', expense);
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const db = await getDb();
  await db.delete('expenses', expenseId);
}

export async function saveSettings(settings: StoreSettings): Promise<void> {
  const db = await getDb();
  await db.put('meta', settings, 'settings');
}

export interface CheckoutInput {
  items: CartItem[];
  discount?: DiscountInput;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  note?: string;
  now?: Date;
}

/**
 * Menyimpan transaksi penjualan, menambah nomor urut struk harian,
 * dan mengurangi stok produk secara atomik dalam satu transaksi IndexedDB.
 */
export async function checkoutTransaction(
  input: CheckoutInput
): Promise<{ transaction: Transaction; products: Product[] }> {
  const db = await getDb();
  const now = input.now ?? new Date();
  const dateKey = toLocalDateKey(now);

  const idbTx = db.transaction(['products', 'transactions', 'meta'], 'readwrite');
  const seqMapRaw = await idbTx.objectStore('meta').get('receiptSeqByDate');
  const seqMap =
    typeof seqMapRaw === 'object' && seqMapRaw !== null
      ? ({ ...(seqMapRaw as Record<string, number>) } as Record<string, number>)
      : {};

  const nextSeq = (seqMap[dateKey] ?? 0) + 1;
  seqMap[dateKey] = nextSeq;

  const transaction = buildTransaction({
    ...input,
    now,
    sequenceNumber: nextSeq,
  });

  const allProducts = await idbTx.objectStore('products').getAll();
  const updatedProducts = applyTransactionStock(
    allProducts,
    transaction.items,
    'deduct'
  );

  await idbTx.objectStore('transactions').put(transaction);
  await idbTx.objectStore('meta').put(seqMap, 'receiptSeqByDate');
  for (const product of updatedProducts) {
    await idbTx.objectStore('products').put(product);
  }
  await idbTx.done;

  return {
    transaction,
    products: updatedProducts.sort((a, b) => a.name.localeCompare(b.name, 'id')),
  };
}

/**
 * Membatalkan (VOID) transaksi dan mengembalikan stok produk yang terkait secara atomik.
 */
export async function voidTransaction(
  txId: string
): Promise<{ transaction: Transaction; products: Product[] }> {
  const db = await getDb();
  const idbTx = db.transaction(['products', 'transactions'], 'readwrite');
  const existing = await idbTx.objectStore('transactions').get(txId);
  if (!existing) {
    throw new Error('Transaksi tidak ditemukan.');
  }
  if (existing.status === 'VOID') {
    throw new Error('Transaksi ini sudah dibatalkan sebelumnya.');
  }

  const voidedTx: Transaction = {
    ...existing,
    status: 'VOID',
    voidedAt: new Date().toISOString(),
  };

  const allProducts = await idbTx.objectStore('products').getAll();
  const updatedProducts = applyTransactionStock(
    allProducts,
    existing.items,
    'restore'
  );

  await idbTx.objectStore('transactions').put(voidedTx);
  for (const product of updatedProducts) {
    await idbTx.objectStore('products').put(product);
  }
  await idbTx.done;

  return {
    transaction: voidedTx,
    products: updatedProducts.sort((a, b) => a.name.localeCompare(b.name, 'id')),
  };
}

interface BackupPayloadV1 {
  version: 1;
  exportedAt: string;
  products: Product[];
  transactions: Transaction[];
  expenses: Expense[];
  settings: StoreSettings;
  receiptSeqByDate?: Record<string, number>;
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function isValidProductRecord(item: unknown): item is Product {
  if (typeof item !== 'object' || item === null) return false;
  const p = item as Partial<Product>;
  return (
    typeof p.id === 'string' &&
    p.id.length > 0 &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    typeof p.category === 'string' &&
    isFiniteNumber(p.price) &&
    isFiniteNumber(p.cost) &&
    isFiniteNumber(p.stock) &&
    typeof p.unit === 'string'
  );
}

function isValidTransactionRecord(item: unknown): item is Transaction {
  if (typeof item !== 'object' || item === null) return false;
  const t = item as Partial<Transaction>;
  return (
    typeof t.id === 'string' &&
    t.id.length > 0 &&
    typeof t.receiptNo === 'string' &&
    typeof t.createdAt === 'string' &&
    typeof t.dateKey === 'string' &&
    Array.isArray(t.items) &&
    isFiniteNumber(t.total) &&
    (t.status === 'COMPLETED' || t.status === 'VOID')
  );
}

function isValidExpenseRecord(item: unknown): item is Expense {
  if (typeof item !== 'object' || item === null) return false;
  const e = item as Partial<Expense>;
  return (
    typeof e.id === 'string' &&
    e.id.length > 0 &&
    typeof e.dateKey === 'string' &&
    typeof e.category === 'string' &&
    typeof e.description === 'string' &&
    isFiniteNumber(e.amount)
  );
}

function computeReceiptSeqMap(
  transactions: Transaction[],
  savedMap?: Record<string, number>
): Record<string, number> {
  const merged: Record<string, number> = {};
  if (savedMap && typeof savedMap === 'object') {
    for (const [k, v] of Object.entries(savedMap)) {
      if (isFiniteNumber(v) && v > 0) merged[k] = Math.floor(v);
    }
  }
  for (const tx of transactions) {
    const match = /^TRX-(\d{8})-(\d+)$/.exec(tx.receiptNo);
    const seq = match ? Number(match[2]) : 0;
    if (Number.isFinite(seq) && seq > (merged[tx.dateKey] ?? 0)) {
      merged[tx.dateKey] = seq;
    }
  }
  return merged;
}

/**
 * Mengekspor seluruh data kasir & pembukuan menjadi string JSON cadangan.
 */
export async function exportBackupJson(): Promise<string> {
  const db = await getDb();
  const [data, seqMapRaw] = await Promise.all([
    loadAllData(),
    db.get('meta', 'receiptSeqByDate'),
  ]);
  const payload: BackupPayloadV1 = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...data,
    receiptSeqByDate:
      typeof seqMapRaw === 'object' && seqMapRaw !== null
        ? (seqMapRaw as Record<string, number>)
        : {},
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Memulihkan seluruh data dari string JSON cadangan setelah memvalidasi struktur dan setiap elemennya.
 */
export async function importBackupJson(rawJson: string): Promise<void> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Format file backup bukan JSON yang valid.');
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !Array.isArray((parsed as Partial<BackupPayloadV1>).products) ||
    !Array.isArray((parsed as Partial<BackupPayloadV1>).transactions) ||
    !Array.isArray((parsed as Partial<BackupPayloadV1>).expenses)
  ) {
    throw new Error('Format isi backup tidak sesuai dengan struktur KasirKu.');
  }

  const payload = parsed as Partial<BackupPayloadV1>;
  const products = payload.products ?? [];
  const transactions = payload.transactions ?? [];
  const expenses = payload.expenses ?? [];

  if (
    !products.every(isValidProductRecord) ||
    !transactions.every(isValidTransactionRecord) ||
    !expenses.every(isValidExpenseRecord)
  ) {
    throw new Error('Data di dalam file backup tidak valid atau rusak.');
  }

  const nextSeqMap = computeReceiptSeqMap(transactions, payload.receiptSeqByDate);

  const db = await getDb();
  const idbTx = db.transaction(
    ['products', 'transactions', 'expenses', 'meta'],
    'readwrite'
  );

  await Promise.all([
    idbTx.objectStore('products').clear(),
    idbTx.objectStore('transactions').clear(),
    idbTx.objectStore('expenses').clear(),
    idbTx.objectStore('meta').clear(),
  ]);

  for (const p of products) {
    await idbTx.objectStore('products').put(p);
  }
  for (const t of transactions) {
    await idbTx.objectStore('transactions').put(t);
  }
  for (const e of expenses) {
    await idbTx.objectStore('expenses').put(e);
  }
  await idbTx.objectStore('meta').put(nextSeqMap, 'receiptSeqByDate');
  if (payload.settings) {
    await idbTx.objectStore('meta').put(
      { ...DEFAULT_SETTINGS, ...payload.settings },
      'settings'
    );
  }
  await idbTx.done;
}

/**
 * Menghapus semua data lokal (dipakai di Pengaturan atau reset antar-unit-test).
 */
export async function resetDatabaseForTests(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(
    ['products', 'transactions', 'expenses', 'meta'],
    'readwrite'
  );
  await Promise.all([
    tx.objectStore('products').clear(),
    tx.objectStore('transactions').clear(),
    tx.objectStore('expenses').clear(),
    tx.objectStore('meta').clear(),
  ]);
  await tx.done;
}
