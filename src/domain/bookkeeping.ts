import type {
  BookkeepingSummary,
  DateRange,
  Expense,
  PaymentBreakdownEntry,
  PaymentMethod,
  TopProductEntry,
  Transaction,
} from './types';

function isInDateRange(dateKey: string, range?: DateRange): boolean {
  if (!range) return true;
  return dateKey >= range.startDate && dateKey <= range.endDate;
}

/**
 * Menghitung rekap pembukuan otomatis dari transaksi dan pengeluaran pada rentang tanggal.
 * Transaksi berstatus VOID tetap tercatat di daftar filter & voidCount, tetapi tidak masuk omzet/laba.
 */
export function computeBookkeepingSummary(
  transactions: Transaction[],
  expenses: Expense[],
  range?: DateRange
): BookkeepingSummary {
  const filteredTransactions = transactions
    .filter((tx) => isInDateRange(tx.dateKey, range))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const filteredExpenses = expenses
    .filter((exp) => isInDateRange(exp.dateKey, range))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const paymentBreakdown: Record<PaymentMethod, PaymentBreakdownEntry> = {
    TUNAI: { count: 0, total: 0 },
    QRIS: { count: 0, total: 0 },
    TRANSFER: { count: 0, total: 0 },
  };

  const productStats = new Map<string, TopProductEntry>();

  let completedCount = 0;
  let voidCount = 0;
  let totalRevenue = 0;
  let totalCost = 0;
  let grossProfit = 0;

  for (const tx of filteredTransactions) {
    if (tx.status === 'VOID') {
      voidCount += 1;
      continue;
    }

    completedCount += 1;
    totalRevenue += tx.total;
    totalCost += tx.totalCost;
    grossProfit += tx.profit;

    const bucket = paymentBreakdown[tx.paymentMethod];
    bucket.count += 1;
    bucket.total += tx.total;

    for (const item of tx.items) {
      const existing = productStats.get(item.name);
      if (existing) {
        existing.qty += item.qty;
        existing.revenue += item.lineTotal;
        existing.profit += item.lineProfit;
      } else {
        productStats.set(item.name, {
          name: item.name,
          qty: item.qty,
          revenue: item.lineTotal,
          profit: item.lineProfit,
        });
      }
    }
  }

  let totalExpenses = 0;
  for (const exp of filteredExpenses) {
    totalExpenses += exp.amount;
  }

  const netProfit = grossProfit - totalExpenses;
  const averageTicket =
    completedCount > 0 ? Math.round(totalRevenue / completedCount) : 0;

  const topProducts = Array.from(productStats.values()).sort(
    (a, b) => b.qty - a.qty || b.revenue - a.revenue
  );

  return {
    completedCount,
    voidCount,
    totalRevenue,
    totalCost,
    grossProfit,
    totalExpenses,
    netProfit,
    averageTicket,
    paymentBreakdown,
    topProducts,
    filteredTransactions,
    filteredExpenses,
  };
}
