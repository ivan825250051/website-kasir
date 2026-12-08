# Rock Pizza — Website (Next.js + TypeScript + Tailwind CSS)

Aplikasi Point of Sale (POS) & Member Loyalty System **Rock Pizza** versi web responsif yang dibangun menggunakan **Next.js (App Router + React + TypeScript)** dan **Tailwind CSS**, terhubung langsung ke database PostgreSQL (Supabase).

## Perilaku Otomatis Berdasarkan Perangkat

- **Dibuka di HP / Smartphone (Mobile Browser)**:
  - Secara otomatis hanya menampilkan opsi **Masuk sebagai Member** (Login & Pendaftaran Member Baru) beserta seluruh fitur Dashboard Member (`Tukar Poin`, `Riwayat Voucher`, `Riwayat Pesanan`, `Daftar Menu`).
  - Opsi login maupun halaman Kasir dan Pengelola disembunyikan dan diblokir oleh backend API.
- **Dibuka di Browser PC / Laptop**:
  - Menampilkan seluruh fitur lengkap persis seperti aplikasi desktop sebelumnya:
    1. **Member**: Tukar Poin ke Voucher + Barcode Code 39 (Salin / Simpan PNG), Riwayat Voucher, Riwayat Pesanan + Cetak Struk, Daftar Menu Restoran.
    2. **Kasir**: Transaksi Kasir (Dine In / Takeaway, Member lookup, Scan Barcode Kamera/PNG, Keranjang, QRIS Checkout, Cetak & Invoice HTML), **Layar Pelanggan** (`/customer-display` tersinkronisasi real-time), Riwayat Struk (Panggil suara Bahasa Indonesia + status Diambil), Buat Member Baru, Daftar Menu.
    3. **Pengelola**: Kelola Menu (Satuan & Paket), Kelola Member, Kelola Kasir (termasuk status Online/Offline), Kelola Voucher, Kelola Transaksi (dikelompokkan per Kasir), lengkap dengan **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`) dan backup/restore database.
  - Mendukung tema **Light Mode / Dark Mode** yang tersimpan di browser.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.

## Deploy ke Vercel

1. Push repository ke GitHub.
2. Import project di Vercel (Framework Preset: **Next.js**).
3. Variabel environment opsional tercantum pada `.env.example`.
4. Deploy — wilayah server dikonfigurasi ke `sin1` (Singapore) pada `vercel.json` agar sesuai dengan region database Supabase.
