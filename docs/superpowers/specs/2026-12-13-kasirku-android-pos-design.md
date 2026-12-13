# KasirKu — Aplikasi Kasir Android, Pembukuan Otomatis, Struk Termal & Export Excel

**Tanggal:** 2026-12-13  
**Status:** Disetujui (Standar umum, siap disesuaikan bertahap)

## 1. Tujuan & Alasan
Membangun aplikasi kasir HP Android untuk pelaku usaha harian/UMKM yang menggabungkan transaksi kasir cepat, pencatatan pembukuan otomatis (omzet, modal/HPP, laba kotor, pengeluaran, laba bersih, rekap metode bayar, dan stok barang), cetak struk ke printer termal (58mm/80mm), serta ekspor laporan keuangan yang rapi ke file Excel (`.xlsx`).

## 2. Pilihan Teknologi (Approaches)
- **Pendekatan terpilih:** **React + TypeScript + Vite + Tailwind CSS + Capacitor Android** (dengan penyimpanan offline IndexedDB, `exceljs` untuk `.xlsx` berformat rapi, dan mesin ESC/POS terpadu dengan bridge Kotlin Bluetooth SPP + RawBT + Web Bluetooth + Print CSS).
  - *Alasan:* Berjalan offline langsung di Android sebagai aplikasi native via Capacitor (`android/`), sekaligus dapat langsung dijalankan dan diverifikasi secara penuh di perangkat ini (yang saat ini memiliki Node.js v24 & Git tanpa Android SDK/JDK) maupun dibuka langsung sebagai PWA di HP Android.
- **Alternatif yang tidak dipilih sekarang:**
  - *Kotlin Native (Jetpack Compose)* — tidak bisa dikompilasi/dites di perangkat saat ini karena Android SDK & JDK belum terpasang.
  - *React Native (Expo)* — modul Bluetooth Classic SPP tetap membutuhkan native prebuild/EAS Build dan preview web lebih terbatas untuk penyimpanan SQLite offline.

## 3. Ruang Lingkup Standar Umum
### Termasuk (In-Scope)
1. **Kasir (POS):**
   - Katalog produk dengan pencarian, filter kategori, harga jual, indikator stok, dan tombol tambah item manual (non-katalog).
   - Keranjang & Checkout: atur qty, diskon transaksi (nominal Rp / persen), metode bayar (`Tunai`, `QRIS`, `Transfer`), tombol uang pas & nominal cepat, hitung kembalian otomatis.
   - Simpan transaksi otomatis mencatat pembukuan dan mengurangi stok produk.
   - Modal Struk Sukses: preview struk termal dan cetak instan / cetak ulang.
2. **Produk & Stok:**
   - CRUD produk (nama, kategori, harga jual, harga modal/HPP, stok, satuan).
   - Tombol muat contoh produk (sekali klik agar mudah dicoba tanpa mengotori data nyata).
   - Restock cepat dan indikator stok menipis (`<= 5`).
3. **Pembukuan Otomatis & Rekap:**
   - Filter periode: Hari Ini, Minggu Ini, Bulan Ini, Semua, dan Rentang Tanggal kustom.
   - Ringkasan otomatis: Omzet, Modal/HPP, Laba Kotor, Pengeluaran Operasional, Laba Bersih, Jumlah Transaksi, Rata-rata Struk, Rekap per Metode Bayar, Produk Terlaris.
   - Catat pengeluaran operasional (bahan baku, listrik, kemasan, dll).
   - Riwayat transaksi: detail struk, cetak ulang, dan pembatalan (`VOID`) yang mengembalikan stok dan menjaga jejak audit.
4. **Cetak Struk Termal (58mm & 80mm):**
   - Generator byte ESC/POS standar (init, align, bold, double-height total, line wrapping 32/48 kolom, feed & cut).
   - Jalur cetak: Native Bluetooth Classic SPP (Capacitor Kotlin plugin di APK Android), RawBT (`rawbt:base64,...`) untuk browser Android, Web Bluetooth (BLE), dan cetak sistem (`window.print()` CSS 58mm/80mm).
5. **Export Excel (`.xlsx`) Rapi:**
   - 4 sheet terformat (`Ringkasan`, `Transaksi`, `Detail Item`, `Pengeluaran`) dengan format Rupiah (`"Rp "#,##0`), rumus `=SUM(...)` / `=SUMIF(...)`, header beku (freeze panes), auto-filter, border tabel, dan lebar kolom otomatis.
6. **Pengaturan & Cadangan Data:**
   - Profil toko (nama, alamat, no. HP, footer struk), ukuran kertas (`58mm`/`80mm`), mode printer, backup & restore JSON.

### Non-Goals (Tahap Awal)
- Sinkronisasi multi-cabang/cloud real-time dan manajemen multi-kasir/login PIN (dapat ditambahkan pada iterasi berikutnya).

## 4. Batasan & Risiko
- Kompilasi file `.apk` membutuhkan Android Studio / Android SDK + JDK (disediakan konfigurasi GitHub Actions CI + panduan build APK di Android Studio).
- Beberapa printer termal lama memakai Bluetooth Classic SPP (hanya bisa diakses langsung dari APK Capacitor Kotlin plugin atau app pendamping seperti RawBT, bukan Web Bluetooth BLE browser).
