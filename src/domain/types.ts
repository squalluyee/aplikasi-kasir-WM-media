export type PaymentMethod = 'TUNAI' | 'QRIS' | 'TRANSFER';

export type TransactionStatus = 'COMPLETED' | 'VOID';

export type PaperWidth = 58 | 80;

export type PrinterTransportMode = 'AUTO' | 'NATIVE_BT' | 'RAWBT' | 'WEB_BT' | 'SYSTEM_PRINT';

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  unit: string;
  sku?: string;
  updatedAt: string;
}

export interface CartItem {
  productId: string | null;
  name: string;
  category: string;
  unit: string;
  price: number;
  cost: number;
  qty: number;
}

export interface DiscountInput {
  type: 'FIXED' | 'PERCENT';
  value: number;
}

export interface TransactionItem extends CartItem {
  lineTotal: number;
  lineCost: number;
  lineProfit: number;
}

export interface Transaction {
  id: string;
  receiptNo: string;
  createdAt: string;
  dateKey: string;
  items: TransactionItem[];
  subtotal: number;
  discountAmount: number;
  total: number;
  totalCost: number;
  profit: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  changeAmount: number;
  status: TransactionStatus;
  note?: string;
  voidedAt?: string;
}

export interface Expense {
  id: string;
  dateKey: string;
  createdAt: string;
  category: string;
  description: string;
  amount: number;
}

export interface StoreSettings {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  receiptFooter: string;
  paperWidth: PaperWidth;
  autoPrintAfterCheckout: boolean;
  printerMode: PrinterTransportMode;
  pairedPrinterName?: string;
  pairedPrinterAddress?: string;
  storeLogoSourceDataUrl?: string;
  storeLogoDataUrl?: string;
  storeLogoRasterBase64?: string;
  storeLogoThreshold?: number;
}

export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface PaymentBreakdownEntry {
  count: number;
  total: number;
}

export interface TopProductEntry {
  name: string;
  qty: number;
  revenue: number;
  profit: number;
}

export interface BookkeepingSummary {
  completedCount: number;
  voidCount: number;
  totalRevenue: number;
  totalCost: number;
  grossProfit: number;
  totalExpenses: number;
  netProfit: number;
  averageTicket: number;
  paymentBreakdown: Record<PaymentMethod, PaymentBreakdownEntry>;
  topProducts: TopProductEntry[];
  filteredTransactions: Transaction[];
  filteredExpenses: Expense[];
}
