# KasirKu Android POS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build KasirKu, an offline-first Android POS & automatic bookkeeping app with thermal receipt printing (58mm/80mm) and multi-sheet formatted Excel (`.xlsx`) export.

**Architecture:** React + TypeScript + Vite SPA/PWA wrapped with `@capacitor/android` and a custom Kotlin `ThermalPrinterPlugin` for Bluetooth Classic SPP ESC/POS printing, plus IndexedDB local persistence and `exceljs` client-side workbook generation. Pure domain logic (money/cart/bookkeeping/ESC-POS/Excel) lives in tested TypeScript modules decoupled from UI and Capacitor plugins.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Vitest, Testing Library, `idb`, `exceljs`, `lucide-react`, `@capacitor/core`, `@capacitor/android`, `@capacitor/filesystem`, `@capacitor/share`.

**Spec:** `docs/superpowers/specs/2026-12-13-kasirku-android-pos-design.md`

## Global Constraints
- Bahasa UI dan label laporan: Bahasa Indonesia (format tanggal lokal `DD/MM/YYYY`, mata uang Rupiah `Rp` tanpa desimal untuk nominal standar).
- Perhitungan uang dan laba memakai bilangan bulat Rupiah (`Math.round`), diskon tidak pernah melebihi subtotal, pembayaran tunai wajib `>= total`.
- Transaksi `VOID` tetap tersimpan untuk jejak audit, mengembalikan stok produk, namun dikecualikan dari omzet, laba, dan total `=SUMIF` di Excel.
- Generator ESC/POS wajib mendukung lebar `58mm` (32 karakter) dan `80mm` (48 karakter) dengan pemotongan teks rapi tanpa memutus kata tengah jika memungkinkan.
- File `.xlsx` wajib memiliki 4 sheet (`Ringkasan`, `Transaksi`, `Detail Item`, `Pengeluaran`) dengan rumus Excel asli, border, format mata uang, dan lebar kolom otomatis.

## Review Focus
- Diskon persen atau nominal lebih besar dari subtotal -> total harus di-clamp ke `0`, kembalian dihitung terhadap `0`, bukan negatif.
- Pembatalan (`VOID`) transaksi yang berisi item manual (tanpa `productId`) maupun produk katalog yang sudah dihapus -> stok hanya dikembalikan untuk `productId` yang masih ada tanpa crash.
- Nama produk atau catatan panjang pada struk termal 58mm (32 kolom) -> teks terbungkus rapi per baris dan harga rata kanan tetap sejajar.
- Periode tanpa transaksi atau hanya berisi transaksi `VOID` saat Export Excel -> sheet `Transaksi` tetap punya struktur valid dan total `0` tanpa rumus error (`#REF!` / `#VALUE!`).
- Cetak melalui browser Android tanpa native APK -> tersedia jalur RawBT (`rawbt:base64,...`) dan print CSS 58mm/80mm tanpa error runtime saat `Capacitor.isNativePlatform()` bernilai `false`.

---

### Task 1: Project Scaffolding & Test Harness

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.tsx`, `src/index.css`
- Create: `capacitor.config.ts`
- Test: `src/domain/__tests__/smoke.test.ts`

- [ ] **Step 1:** Initialize `package.json` and install dependencies (`react`, `react-dom`, `lucide-react`, `idb`, `exceljs`, `@capacitor/core`, `@capacitor/filesystem`, `@capacitor/share`) and dev dependencies (`typescript`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `fake-indexeddb`, `@capacitor/cli`, `@capacitor/android`).
- [ ] **Step 2:** Configure TypeScript, Vite, Tailwind CSS v4, Vitest (`jsdom` + `fake-indexeddb`), and PWA manifest/icons.
- [ ] **Step 3:** Run smoke test and `npm run build` to verify toolchain.
- [ ] **Step 4:** Commit scaffold.

### Task 2: Bookkeeping & POS Domain Core (TDD)

**Files:**
- Create: `src/domain/types.ts`
- Create: `src/domain/format.ts`
- Create: `src/domain/pos.ts`
- Create: `src/domain/bookkeeping.ts`
- Test: `src/domain/__tests__/pos.test.ts`
- Test: `src/domain/__tests__/bookkeeping.test.ts`

**Interfaces:**
- Produces:
  - Types: `Product`, `CartItem`, `DiscountInput`, `PaymentMethod` (`'TUNAI' | 'QRIS' | 'TRANSFER'`), `Transaction`, `TransactionItem`, `Expense`, `StoreSettings`, `PaperWidth` (`58 | 80`), `DateRange`
  - `formatRupiah(amount: number): string`
  - `calculateCartTotals(items: CartItem[], discount?: DiscountInput): { subtotal: number; discountAmount: number; total: number; totalCost: number; estimatedProfit: number }`
  - `buildTransaction(params): Transaction` (validates paidAmount >= total for TUNAI, generates receipt number `TRX-YYYYMMDD-XXXX`)
  - `applyTransactionStock(products: Product[], items: TransactionItem[], direction: 'deduct' | 'restore'): Product[]`
  - `computeBookkeepingSummary(transactions: Transaction[], expenses: Expense[], range?: DateRange): BookkeepingSummary`

- [ ] **Step 1:** Write failing unit tests in `src/domain/__tests__/pos.test.ts` covering subtotal, Rp & % discounts, clamped zero floor, change calculation, insufficient cash error, stock deduction/restoration (including manual items & deleted products).
- [ ] **Step 2:** Run Vitest and confirm FAIL.
- [ ] **Step 3:** Implement `types.ts`, `format.ts`, and `pos.ts`.
- [ ] **Step 4:** Run Vitest and confirm PASS.
- [ ] **Step 5:** Write failing unit tests in `src/domain/__tests__/bookkeeping.test.ts` covering date range filtering, active vs `VOID` exclusion, payment method breakdown, top selling products, gross & net profit after expenses.
- [ ] **Step 6:** Run Vitest and confirm FAIL.
- [ ] **Step 7:** Implement `bookkeeping.ts` and confirm PASS.
- [ ] **Step 8:** Commit domain core.

### Task 3: ESC/POS Thermal Receipt Engine (TDD)

**Files:**
- Create: `src/services/escpos.ts`
- Test: `src/services/__tests__/escpos.test.ts`

**Interfaces:**
- Consumes: `Transaction`, `StoreSettings`, `PaperWidth`
- Produces:
  - `formatReceiptLines(tx: Transaction, settings: StoreSettings): string[]`
  - `buildEscPosReceipt(tx: Transaction, settings: StoreSettings): Uint8Array`
  - `uint8ToBase64(bytes: Uint8Array): string`
  - `buildRawBtUri(bytes: Uint8Array): string`

- [ ] **Step 1:** Write failing tests for 58mm (32 cols) and 80mm (48 cols) line formatting, long product name wrapping, right-aligned prices, ESC/POS init (`0x1B 0x40`), bold/double-height total, paper cut (`0x1D 0x56`), and `rawbt:base64,...` URI generation.
- [ ] **Step 2:** Run Vitest and confirm FAIL.
- [ ] **Step 3:** Implement `src/services/escpos.ts` with ASCII-safe sanitization for Indonesian thermal printers.
- [ ] **Step 4:** Run Vitest and confirm PASS.
- [ ] **Step 5:** Commit ESC/POS engine.

### Task 4: Styled Excel (`.xlsx`) Exporter (TDD)

**Files:**
- Create: `src/services/excelExport.ts`
- Test: `src/services/__tests__/excelExport.test.ts`

**Interfaces:**
- Consumes: `Transaction[]`, `Expense[]`, `BookkeepingSummary`, `StoreSettings`, `DateRange`
- Produces:
  - `createBookkeepingWorkbook(params): Promise<ExcelJS.Workbook>`
  - `exportBookkeepingXlsxBuffer(params): Promise<Uint8Array>`
  - `buildExcelFilename(storeName: string, range: DateRange): string`

- [ ] **Step 1:** Write failing tests in `src/services/__tests__/excelExport.test.ts` verifying all 4 sheets (`Ringkasan`, `Transaksi`, `Detail Item`, `Pengeluaran`), `SUMIF` formula excluding `VOID` rows, Rupiah currency format, frozen header row, auto-filter, column widths, and empty/VOID-only period handling.
- [ ] **Step 2:** Run Vitest and confirm FAIL.
- [ ] **Step 3:** Implement `src/services/excelExport.ts` using `exceljs`, round-trip read back buffer in test to verify real `.xlsx` validity.
- [ ] **Step 4:** Run Vitest and confirm PASS.
- [ ] **Step 5:** Commit Excel exporter.

### Task 5: Offline IndexedDB Repository & Android Native Bridges

**Files:**
- Create: `src/services/storage.ts`
- Create: `src/services/printerBridge.ts`
- Create: `src/services/fileExportBridge.ts`
- Create: `src/data/sampleCatalog.ts`
- Test: `src/services/__tests__/storage.test.ts`

**Interfaces:**
- Produces:
  - `StorageService` (products, transactions, expenses, settings, atomic checkout & void, JSON backup/restore)
  - `PrinterBridge` (Capacitor native `ThermalPrinter` plugin wrapper, Web Bluetooth BLE GATT, RawBT URI, browser print fallback)
  - `saveAndShareXlsx(filename: string, data: Uint8Array): Promise<{ method: 'native-share' | 'web-share' | 'download' }>`

- [ ] **Step 1:** Write failing tests in `src/services/__tests__/storage.test.ts` (using `fake-indexeddb`) for saving products, atomic transaction checkout + stock deduction, void + stock restore, expense CRUD, and backup/restore round-trip.
- [ ] **Step 2:** Run Vitest and confirm FAIL.
- [ ] **Step 3:** Implement `storage.ts`, `printerBridge.ts`, `fileExportBridge.ts`, `sampleCatalog.ts`.
- [ ] **Step 4:** Run Vitest and confirm PASS.
- [ ] **Step 5:** Commit storage and bridges.

### Task 6: Capacitor Android Native Project & Kotlin Thermal Printer Plugin

**Files:**
- Create/Update: `android/` via `npx cap add android`
- Create: `android/app/src/main/java/com/kasirku/pos/ThermalPrinterPlugin.kt`
- Modify: `android/app/src/main/java/com/kasirku/pos/MainActivity.kt`
- Modify: `android/app/src/main/AndroidManifest.xml`
- Create: `.github/workflows/android-apk.yml`

- [ ] **Step 1:** Build web bundle (`npm run build`) and run `npx cap add android` + `npx cap sync android`.
- [ ] **Step 2:** Add Bluetooth Classic & Android 12+ (`BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN`) permissions to `AndroidManifest.xml`.
- [ ] **Step 3:** Implement `ThermalPrinterPlugin.kt` (bonded device scan + RFCOMM SPP `00001101-0000-1000-8000-00805F9B34FB` ESC/POS print) and register it in `MainActivity.kt`.
- [ ] **Step 4:** Add GitHub Actions APK build workflow (`.github/workflows/android-apk.yml`) and verify `npx cap sync android` succeeds.
- [ ] **Step 5:** Commit Android project and native plugin.

### Task 7: Mobile-First POS, Bookkeeping, Receipt & Settings UI

**Files:**
- Create: `src/components/BottomNav.tsx`
- Create: `src/components/PosView.tsx`
- Create: `src/components/CheckoutSheet.tsx`
- Create: `src/components/ReceiptModal.tsx`
- Create: `src/components/ProductsView.tsx`
- Create: `src/components/BookkeepingView.tsx`
- Create: `src/components/SettingsView.tsx`
- Create: `src/App.tsx`
- Create: `src/index.css` (including `@media print` 58mm/80mm thermal layout)
- Test: `src/components/__tests__/AppFlow.test.tsx`

- [ ] **Step 1:** Write failing UI integration tests in `src/components/__tests__/AppFlow.test.tsx` covering loading sample products, adding to cart, checking out with cash + change, seeing transaction reflected in Pembukuan, voiding transaction, and triggering Excel export.
- [ ] **Step 2:** Run Vitest and confirm FAIL.
- [ ] **Step 3:** Build clean, high-contrast mobile-first Indonesian POS components with responsive bottom navigation, thumb-friendly buttons, thermal receipt visual preview, and clear empty/feedback states.
- [ ] **Step 4:** Run full Vitest suite and confirm PASS.
- [ ] **Step 5:** Commit UI.

### Task 8: End-to-End Verification & Visual Browser Check

- [ ] **Step 1:** Run `npx tsc --noEmit`, `npm test` (full suite), `npm run build`, and `npx cap sync android`.
- [ ] **Step 2:** Verify live running app in mobile viewport using browser / dev server (check layout, checkout, receipt modal, bookkeeping recap, and Excel export trigger).
- [ ] **Step 3:** Update `README.md` with clear Indonesian instructions for immediate HP Android usage (PWA / RawBT) and APK compilation (Android Studio or GitHub Actions).
- [ ] **Step 4:** Final commit and clean report.
