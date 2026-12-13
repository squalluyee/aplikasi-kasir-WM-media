# KasirKu — Aplikasi Kasir Android, Pembukuan Otomatis & Export Excel

Aplikasi kasir (*Point of Sale*) khusus HP Android berbasis **React + TypeScript + Vite + Capacitor Android** dengan penyimpanan offline **IndexedDB**, pencetak struk termal **ESC/POS (58mm / 80mm)**, dan ekspor laporan keuangan **Excel (`.xlsx`)** berformat rapi.

## Fitur Utama (Standar Umum)
- **Kasir Cepat (POS):** Pencarian produk, filter kategori, item manual (non-katalog), keranjang mengambang, diskon nominal (`Rp`) atau persen (`%`), metode bayar **Tunai / QRIS / Transfer**, tombol uang pas, dan hitung kembalian otomatis.
- **Pembukuan Otomatis:** Setiap transaksi otomatis menambah rekap omzet, HPP/modal, laba kotor, rekap per metode pembayaran, produk terlaris, dan mengurangi stok produk. Mendukung pencatatan pengeluaran operasional untuk menghitung **Laba Bersih** serta pembatalan (`VOID`) yang mengembalikan stok secara atomik.
- **Cetak Struk Printer Termal (58mm & 80mm):**
  - **APK Android (Bluetooth Classic SPP):** Plugin native Java `ThermalPrinterPlugin` (`00001101-0000-1000-8000-00805F9B34FB`) untuk printer termal Bluetooth 58mm/80mm populer di Indonesia.
  - **Browser Chrome Android (PWA):** Mendukung kirim langsung ke aplikasi **RawBT** (`rawbt:base64,...`), **Web Bluetooth (BLE)**, maupun dialog cetak sistem / simpan PDF.
- **Export Excel (`.xlsx`) Rapi:** Menghasilkan 4 sheet (`Ringkasan`, `Transaksi`, `Detail Item`, `Pengeluaran`) lengkap dengan format Rupiah, rumus `=SUM` dan `=SUMIF` (mengecualikan transaksi `VOID`), *freeze header*, *auto-filter*, border tabel, dan lebar kolom otomatis.
- **Backup & Restore JSON:** Cadangkan dan pulihkan data lokal kapan saja.

## Cara Menjalankan di Komputer (Mode Preview / Pengembangan)

```bash
npm install
npm test
npm run dev
```

Setelah `npm run dev` berjalan, Anda juga bisa membukanya langsung dari Chrome HP Android selama laptop dan HP berada di jaringan Wi-Fi yang sama (buka alamat `Network` yang ditampilkan Vite).

## Cara Menghasilkan APK Android

Perangkat ini belum memiliki Android Studio / Android SDK, sehingga untuk menghasilkan file `.apk` Anda dapat memilih salah satu dari dua cara berikut:

1. **Via Android Studio (Lokal):**
   - Pasang Android Studio & Android SDK.
   - Jalankan `npm run cap:sync` lalu buka folder `android/` di Android Studio (`Build > Build Bundle(s) / APK(s) > Build APK(s)`).
2. **Otomatis via GitHub Actions (Tanpa Install Android Studio):**
   - Push repositori ini ke GitHub.
   - Workflow `.github/workflows/android-apk.yml` akan otomatis menguji, membuild bundle web, menjalankan `npx cap sync android`, dan menghasilkan artifact `KasirKu-debug-apk` (`app-debug.apk`).
