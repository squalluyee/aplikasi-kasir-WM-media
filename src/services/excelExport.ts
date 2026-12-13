import ExcelJS from 'exceljs';
import { formatDateId, formatTimeId } from '../domain/format';
import type {
  BookkeepingSummary,
  DateRange,
  PaymentMethod,
  StoreSettings,
} from '../domain/types';

const RUPIAH_FMT = '"Rp "#,##0;-"Rp "#,##0;"Rp "0';
const QTY_FMT = '#,##0';

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F766E' },
};

const TITLE_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF0FDFA' },
};

const ZEBRA_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};

const TOTAL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE2E8F0' },
};

const VOID_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFEF2F2' },
};

const NET_PROFIT_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFCCFBF1' },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

export interface ExcelExportParams {
  summary: BookkeepingSummary;
  settings: StoreSettings;
  range: DateRange;
}

/**
 * Membersihkan nama toko untuk nama file .xlsx yang valid di Android & Windows.
 */
export function buildExcelFilename(storeName: string, range: DateRange): string {
  const safeStore =
    storeName
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'KasirKu';
  return `Pembukuan_${safeStore}_${range.startDate}_sd_${range.endDate}.xlsx`;
}

function addBanner(
  ws: ExcelJS.Worksheet,
  title: string,
  subtitle: string,
  colCount: number
): void {
  const lastColLetter = ws.getColumn(colCount).letter;
  ws.mergeCells(`A1:${lastColLetter}1`);
  ws.mergeCells(`A2:${lastColLetter}2`);

  const titleCell = ws.getCell('A1');
  titleCell.value = title;
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.fill = TITLE_FILL;
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(1).height = 26;

  const subCell = ws.getCell('A2');
  subCell.value = subtitle;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(2).height = 18;
}

function styleHeaderRow(row: ExcelJS.Row, colCount: number): void {
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = HEADER_FILL;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function styleTableRow(
  row: ExcelJS.Row,
  colCount: number,
  options: {
    zebra?: boolean;
    isVoid?: boolean;
    isTotal?: boolean;
    currencyCols?: number[];
    integerCols?: number[];
    centerCols?: number[];
  } = {}
): void {
  row.height = 20;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.border = THIN_BORDER;
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: Boolean(options.isTotal),
      strike: Boolean(options.isVoid),
      color: { argb: options.isVoid ? 'FF991B1B' : 'FF0F172A' },
    };

    if (options.isTotal) {
      cell.fill = TOTAL_FILL;
    } else if (options.isVoid) {
      cell.fill = VOID_FILL;
    } else if (options.zebra) {
      cell.fill = ZEBRA_FILL;
    }

    if (options.currencyCols?.includes(c)) {
      cell.numFmt = RUPIAH_FMT;
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
    } else if (options.integerCols?.includes(c)) {
      cell.numFmt = QTY_FMT;
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
    } else if (options.centerCols?.includes(c)) {
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    } else {
      cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    }
  }
}

function autoFitColumns(ws: ExcelJS.Worksheet, minWidth = 8, maxWidth = 42): void {
  ws.columns.forEach((column) => {
    let maxLen = minWidth;
    column.eachCell?.({ includeEmpty: false }, (cell, rowNumber) => {
      if (rowNumber <= 2) return; // Abaikan banner judul yang di-merge
      const val = cell.value;
      let len = 0;
      if (val && typeof val === 'object' && 'result' in val) {
        len = String(val.result ?? '').length + 4;
      } else if (val !== null && val !== undefined) {
        len = String(val).length;
      }
      if (cell.numFmt === RUPIAH_FMT) {
        len = Math.max(len + 4, 15);
      }
      if (len > maxLen) maxLen = len;
    });
    column.width = Math.min(maxWidth, Math.max(minWidth, maxLen + 3));
  });
}

function populateSummarySheet(
  wb: ExcelJS.Workbook,
  { summary, settings, range }: ExcelExportParams
): void {
  const ws = wb.addWorksheet('Ringkasan');
  const periodLabel = `Periode: ${formatDateId(range.startDate)} s/d ${formatDateId(range.endDate)}`;
  addBanner(ws, `LAPORAN PEMBUKUAN PENJUALAN - ${settings.storeName || 'KasirKu'}`, periodLabel, 5);

  // Bagian 1: Ringkasan Keuangan
  const sec1Header = ws.getRow(4);
  sec1Header.values = ['Ringkasan Keuangan', 'Nilai'];
  styleHeaderRow(sec1Header, 2);

  const kpiRows: Array<{ label: string; value: number; isCurrency: boolean; highlight?: boolean }> = [
    { label: 'Transaksi Selesai', value: summary.completedCount, isCurrency: false },
    { label: 'Transaksi Dibatalkan (VOID)', value: summary.voidCount, isCurrency: false },
    { label: 'Total Omzet Penjualan', value: summary.totalRevenue, isCurrency: true },
    { label: 'Total Modal (HPP)', value: summary.totalCost, isCurrency: true },
    { label: 'Laba Kotor', value: summary.grossProfit, isCurrency: true },
    { label: 'Total Pengeluaran Operasional', value: summary.totalExpenses, isCurrency: true },
    { label: 'Laba Bersih', value: summary.netProfit, isCurrency: true, highlight: true },
    { label: 'Rata-rata Nilai Transaksi', value: summary.averageTicket, isCurrency: true },
  ];

  kpiRows.forEach((item, idx) => {
    const r = ws.getRow(5 + idx);
    r.values = [item.label, item.value];
    styleTableRow(r, 2, {
      zebra: idx % 2 === 1,
      isTotal: item.highlight,
      currencyCols: item.isCurrency ? [2] : [],
      integerCols: item.isCurrency ? [] : [2],
    });
    if (item.highlight) {
      r.getCell(1).fill = NET_PROFIT_FILL;
      r.getCell(2).fill = NET_PROFIT_FILL;
    }
  });

  // Bagian 2: Rekap Metode Pembayaran
  const payStartRow = 15;
  const payHeader = ws.getRow(payStartRow);
  payHeader.values = ['Metode Bayar', 'Jumlah Transaksi', 'Total Nominal'];
  styleHeaderRow(payHeader, 3);

  const methods: PaymentMethod[] = ['TUNAI', 'QRIS', 'TRANSFER'];
  methods.forEach((method, idx) => {
    const entry = summary.paymentBreakdown[method];
    const r = ws.getRow(payStartRow + 1 + idx);
    r.values = [method, entry.count, entry.total];
    styleTableRow(r, 3, {
      zebra: idx % 2 === 1,
      integerCols: [2],
      currencyCols: [3],
    });
  });

  const payTotalRow = ws.getRow(payStartRow + 4);
  const firstPayRow = payStartRow + 1;
  const lastPayRow = payStartRow + 3;
  payTotalRow.values = [
    'TOTAL',
    {
      formula: `SUM(B${firstPayRow}:B${lastPayRow})`,
      result: summary.completedCount,
    },
    {
      formula: `SUM(C${firstPayRow}:C${lastPayRow})`,
      result: summary.totalRevenue,
    },
  ];
  styleTableRow(payTotalRow, 3, { isTotal: true, integerCols: [2], currencyCols: [3] });

  // Bagian 3: Produk Terlaris
  const topStartRow = 21;
  const topHeader = ws.getRow(topStartRow);
  topHeader.values = ['No', 'Nama Produk', 'Qty Terjual', 'Total Omzet', 'Estimasi Laba'];
  styleHeaderRow(topHeader, 5);

  if (summary.topProducts.length === 0) {
    const emptyRow = ws.getRow(topStartRow + 1);
    emptyRow.values = ['-', 'Belum ada penjualan pada periode ini', 0, 0, 0];
    styleTableRow(emptyRow, 5, { centerCols: [1], integerCols: [3], currencyCols: [4, 5] });
  } else {
    summary.topProducts.forEach((prod, idx) => {
      const r = ws.getRow(topStartRow + 1 + idx);
      r.values = [idx + 1, prod.name, prod.qty, prod.revenue, prod.profit];
      styleTableRow(r, 5, {
        zebra: idx % 2 === 1,
        centerCols: [1],
        integerCols: [3],
        currencyCols: [4, 5],
      });
    });
  }

  autoFitColumns(ws, 10, 36);
}

function populateTransactionsSheet(
  wb: ExcelJS.Workbook,
  { summary, settings, range }: ExcelExportParams
): void {
  const ws = wb.addWorksheet('Transaksi');
  const colCount = 14;
  addBanner(
    ws,
    `RIWAYAT TRANSAKSI - ${settings.storeName || 'KasirKu'}`,
    `Periode: ${formatDateId(range.startDate)} s/d ${formatDateId(range.endDate)}`,
    colCount
  );

  const headerRow = ws.getRow(4);
  headerRow.values = [
    'No',
    'No. Struk',
    'Tanggal',
    'Waktu',
    'Metode Bayar',
    'Daftar Item',
    'Subtotal',
    'Diskon',
    'Total Penjualan',
    'Total Modal',
    'Laba Kotor',
    'Uang Bayar',
    'Kembalian',
    'Status',
  ];
  styleHeaderRow(headerRow, colCount);
  ws.views = [{ state: 'frozen', ySplit: 4 }];
  ws.autoFilter = { from: 'A4', to: 'N4' };

  const startDataRow = 5;
  const rows = summary.filteredTransactions;

  rows.forEach((tx, idx) => {
    const r = ws.getRow(startDataRow + idx);
    const itemsText = tx.items.map((i) => `${i.name} (${i.qty}x)`).join(', ');
    r.values = [
      idx + 1,
      tx.receiptNo,
      formatDateId(tx.dateKey),
      formatTimeId(tx.createdAt),
      tx.paymentMethod,
      itemsText,
      tx.subtotal,
      tx.discountAmount,
      tx.total,
      tx.totalCost,
      tx.profit,
      tx.paidAmount,
      tx.changeAmount,
      tx.status === 'VOID' ? 'VOID' : 'Selesai',
    ];
    styleTableRow(r, colCount, {
      zebra: idx % 2 === 1,
      isVoid: tx.status === 'VOID',
      centerCols: [1, 3, 4, 5, 14],
      currencyCols: [7, 8, 9, 10, 11, 12, 13],
    });
  });

  const totalRowNum = startDataRow + rows.length;
  const totalRow = ws.getRow(totalRowNum);
  const completedRows = rows.filter((t) => t.status === 'COMPLETED');
  const sumResult = (pick: (t: (typeof rows)[number]) => number) =>
    completedRows.reduce((acc, t) => acc + pick(t), 0);

  if (rows.length === 0) {
    totalRow.values = [
      '',
      'TOTAL (Transaksi Selesai)',
      '',
      '',
      '',
      '',
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      '',
    ];
  } else {
    const endDataRow = startDataRow + rows.length - 1;
    const sumIf = (colLetter: string, result: number) => ({
      formula: `SUMIF(N${startDataRow}:N${endDataRow},"Selesai",${colLetter}${startDataRow}:${colLetter}${endDataRow})`,
      result,
    });
    totalRow.values = [
      '',
      'TOTAL (Transaksi Selesai)',
      '',
      '',
      '',
      '',
      sumIf('G', sumResult((t) => t.subtotal)),
      sumIf('H', sumResult((t) => t.discountAmount)),
      sumIf('I', sumResult((t) => t.total)),
      sumIf('J', sumResult((t) => t.totalCost)),
      sumIf('K', sumResult((t) => t.profit)),
      sumIf('L', sumResult((t) => t.paidAmount)),
      sumIf('M', sumResult((t) => t.changeAmount)),
      '',
    ];
  }

  styleTableRow(totalRow, colCount, {
    isTotal: true,
    currencyCols: [7, 8, 9, 10, 11, 12, 13],
  });

  autoFitColumns(ws, 8, 44);
}

function populateItemDetailsSheet(
  wb: ExcelJS.Workbook,
  { summary, settings, range }: ExcelExportParams
): void {
  const ws = wb.addWorksheet('Detail Item');
  const colCount = 12;
  addBanner(
    ws,
    `DETAIL ITEM TERJUAL - ${settings.storeName || 'KasirKu'}`,
    `Periode: ${formatDateId(range.startDate)} s/d ${formatDateId(range.endDate)}`,
    colCount
  );

  const headerRow = ws.getRow(4);
  headerRow.values = [
    'No',
    'No. Struk',
    'Tanggal',
    'Status',
    'Nama Produk',
    'Kategori',
    'Qty',
    'Satuan',
    'Harga Jual',
    'Harga Modal',
    'Subtotal',
    'Laba Item',
  ];
  styleHeaderRow(headerRow, colCount);
  ws.views = [{ state: 'frozen', ySplit: 4 }];
  ws.autoFilter = { from: 'A4', to: 'L4' };

  const flatRows = summary.filteredTransactions.flatMap((tx) =>
    tx.items.map((item) => ({ tx, item }))
  );

  const startDataRow = 5;
  flatRows.forEach(({ tx, item }, idx) => {
    const r = ws.getRow(startDataRow + idx);
    r.values = [
      idx + 1,
      tx.receiptNo,
      formatDateId(tx.dateKey),
      tx.status === 'VOID' ? 'VOID' : 'Selesai',
      item.name,
      item.category,
      item.qty,
      item.unit,
      item.price,
      item.cost,
      item.lineTotal,
      item.lineProfit,
    ];
    styleTableRow(r, colCount, {
      zebra: idx % 2 === 1,
      isVoid: tx.status === 'VOID',
      centerCols: [1, 3, 4, 8],
      integerCols: [7],
      currencyCols: [9, 10, 11, 12],
    });
  });

  const totalRow = ws.getRow(startDataRow + flatRows.length);
  const completedItems = flatRows.filter((x) => x.tx.status === 'COMPLETED');
  const totalQty = completedItems.reduce((acc, x) => acc + x.item.qty, 0);
  const totalSales = completedItems.reduce((acc, x) => acc + x.item.lineTotal, 0);
  const totalProfit = completedItems.reduce((acc, x) => acc + x.item.lineProfit, 0);

  if (flatRows.length === 0) {
    totalRow.values = ['', 'TOTAL (Selesai)', '', '', '', '', 0, '', '', '', 0, 0];
  } else {
    const endDataRow = startDataRow + flatRows.length - 1;
    const sumIf = (col: string, result: number) => ({
      formula: `SUMIF(D${startDataRow}:D${endDataRow},"Selesai",${col}${startDataRow}:${col}${endDataRow})`,
      result,
    });
    totalRow.values = [
      '',
      'TOTAL (Selesai)',
      '',
      '',
      '',
      '',
      sumIf('G', totalQty),
      '',
      '',
      '',
      sumIf('K', totalSales),
      sumIf('L', totalProfit),
    ];
  }
  styleTableRow(totalRow, colCount, {
    isTotal: true,
    integerCols: [7],
    currencyCols: [11, 12],
  });

  autoFitColumns(ws, 8, 38);
}

function populateExpensesSheet(
  wb: ExcelJS.Workbook,
  { summary, settings, range }: ExcelExportParams
): void {
  const ws = wb.addWorksheet('Pengeluaran');
  const colCount = 5;
  addBanner(
    ws,
    `CATATAN PENGELUARAN - ${settings.storeName || 'KasirKu'}`,
    `Periode: ${formatDateId(range.startDate)} s/d ${formatDateId(range.endDate)}`,
    colCount
  );

  const headerRow = ws.getRow(4);
  headerRow.values = ['No', 'Tanggal', 'Kategori', 'Keterangan', 'Nominal'];
  styleHeaderRow(headerRow, colCount);
  ws.views = [{ state: 'frozen', ySplit: 4 }];
  ws.autoFilter = { from: 'A4', to: 'E4' };

  const startDataRow = 5;
  const rows = summary.filteredExpenses;

  rows.forEach((exp, idx) => {
    const r = ws.getRow(startDataRow + idx);
    r.values = [
      idx + 1,
      formatDateId(exp.dateKey),
      exp.category,
      exp.description,
      exp.amount,
    ];
    styleTableRow(r, colCount, {
      zebra: idx % 2 === 1,
      centerCols: [1, 2],
      currencyCols: [5],
    });
  });

  const totalRow = ws.getRow(startDataRow + rows.length);
  if (rows.length === 0) {
    totalRow.values = ['', 'TOTAL PENGELUARAN', '', '', 0];
  } else {
    const endDataRow = startDataRow + rows.length - 1;
    totalRow.values = [
      '',
      'TOTAL PENGELUARAN',
      '',
      '',
      {
        formula: `SUM(E${startDataRow}:E${endDataRow})`,
        result: summary.totalExpenses,
      },
    ];
  }
  styleTableRow(totalRow, colCount, { isTotal: true, currencyCols: [5] });

  autoFitColumns(ws, 8, 40);
}

/**
 * Membangun Workbook Excel 4 sheet dengan format tabel, rumus, dan styling rapi.
 */
export async function createBookkeepingWorkbook(
  params: ExcelExportParams
): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = params.settings.storeName || 'KasirKu';
  wb.created = new Date();

  populateSummarySheet(wb, params);
  populateTransactionsSheet(wb, params);
  populateItemDetailsSheet(wb, params);
  populateExpensesSheet(wb, params);

  return wb;
}

/**
 * Mengekspor pembukuan menjadi byte buffer .xlsx yang siap diunduh atau dibagikan di Android.
 */
export async function exportBookkeepingXlsxBuffer(
  params: ExcelExportParams
): Promise<Uint8Array> {
  const wb = await createBookkeepingWorkbook(params);
  const rawBuffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(rawBuffer);
}
